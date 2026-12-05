/**
 * LLM CLIENT — 9router (API OpenAI-compatible `/chat/completions`).
 *
 * Menggantikan klien Gemini. Antarmuka (args/result "interaction") sengaja
 * dipertahankan agar route (chat agent, ekstraksi, generator narasi) tetap
 * memakai alur yang sama:
 * - `input` berupa part {type:'text'|'image'|'document'|'function_result'}.
 *   PDF ('document') dikonversi ke teks server-side (unpdf); gambar dikirim
 *   sebagai image_url data-URI; function_result → pesan role "tool".
 * - Hasil berupa `steps`: {type:'function_call', name, arguments, id, call_id}
 *   dan {type:'model_output', content:[{type:'text', text}]}.
 * - "Interaction chaining" diemulasikan dengan penyimpanan percakapan di
 *   memori proses (TTL 15 menit). ID yang tidak ditemukan (instance serverless
 *   lain/kedaluwarsa) → status 404 "Interaction ... not found" sehingga caller
 *   membangun ulang konteks dari riwayat sendiri.
 *
 * Keamanan: API key hanya dari env server (config.ts); tidak pernah dicatat,
 * dikirim ke client, atau dimasukkan ke pesan error.
 */

import { randomUUID } from 'node:crypto';
import { getLlmApiKey, getLlmBaseUrl, isLoopbackBaseUrl, missingLlmConfigMessage } from './config';

export interface InteractionStep {
  type?: string;
  name?: string;
  id?: string;
  call_id?: string;
  arguments?: unknown;
  text?: string;
  content?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface InteractionUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface InteractionCallResult {
  ok: boolean;
  /** HTTP status (200 saat ok; 0 saat jaringan/timeout). */
  status: number;
  /** TimeoutError/AbortError untuk timeout. */
  errorName?: string;
  /** ID percakapan tersimpan (untuk previousInteractionId putaran berikutnya). */
  interactionId: string | null;
  model?: string;
  steps: InteractionStep[];
  /** Teks jawaban model (tanpa blok <think>). */
  text: string;
  errorMessage?: string;
  suggestedRetryDelayMs?: number | null;
  usage?: InteractionUsage;
}

export interface InteractionCallArgs {
  model: string;
  input: Array<Record<string, unknown>> | string;
  systemInstruction?: string;
  /** Deklarasi tool {type?:'function', name, description, parameters}. */
  tools?: Array<Record<string, unknown>>;
  /** {temperature?, max_output_tokens?, tool_choice?: 'any'|'auto'|'none'} */
  generationConfig?: Record<string, unknown>;
  /** Minta keluaran JSON; `schema` (opsional) disertakan di instruksi sistem. */
  responseFormat?: Record<string, unknown>;
  /** Lanjutkan percakapan tersimpan (mis. setelah function_result). */
  previousInteractionId?: string;
  /** Dipertahankan untuk kompatibilitas; percakapan selalu disimpan sementara. */
  store?: boolean;
  timeoutMs: number;
}

/** Error bila konfigurasi 9router belum lengkap — pesan aman untuk pengguna. */
export class LlmConfigMissingError extends Error {
  constructor(message: string = missingLlmConfigMessage()) {
    super(message);
    this.name = 'LlmConfigMissingError';
  }
}

// ── Validasi & normalisasi deklarasi tool ───────────────────────────────────

const VALID_SCHEMA_TYPES = new Set(['object', 'string', 'number', 'integer', 'boolean', 'array']);

export interface ToolValidationIssue {
  index: number;
  toolName: string;
  issue: string;
}

/** Normalisasi rekursif `type` skema ke JSON Schema lowercase. Idempoten. */
export function normalizeJsonSchemaTypes(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeJsonSchemaTypes);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, child]) => [
    key,
    key === 'type' && typeof child === 'string' ? child.toLowerCase() : normalizeJsonSchemaTypes(child),
  ]));
}

/** Validasi deklarasi function tool sebelum dikirim (tolak dini, pesan jelas). */
export function validateToolDeclarations(tools: Array<Record<string, unknown>>): ToolValidationIssue[] {
  const issues: ToolValidationIssue[] = [];
  const seenNames = new Set<string>();
  const inspectSchema = (path: string, schema: unknown, toolName: string, index: number): void => {
    if (!schema || typeof schema !== 'object' || Array.isArray(schema)) {
      if (schema !== undefined) issues.push({ index, toolName, issue: `${path}: schema bukan objek.` });
      return;
    }
    const record = schema as Record<string, unknown>;
    const type = typeof record['type'] === 'string' ? record['type'].toLowerCase() : undefined;
    if (type !== undefined && !VALID_SCHEMA_TYPES.has(type)) {
      issues.push({ index, toolName, issue: `${path}: tipe "${String(record['type'])}" bukan JSON Schema valid.` });
    }
    if (type === 'object' && record['properties'] && typeof record['properties'] === 'object' && !Array.isArray(record['properties'])) {
      const props = record['properties'] as Record<string, unknown>;
      for (const [childKey, child] of Object.entries(props)) inspectSchema(`${path}.properties.${childKey}`, child, toolName, index);
      const required = record['required'];
      if (required !== undefined) {
        if (!Array.isArray(required) || required.some((entry) => typeof entry !== 'string')) {
          issues.push({ index, toolName, issue: `${path}.required: harus array string.` });
        } else {
          for (const reqKey of required as string[]) {
            if (!(reqKey in props)) issues.push({ index, toolName, issue: `${path}.required: "${reqKey}" tidak ada di properties.` });
          }
        }
      }
    } else if (type === 'array' && record['items'] !== undefined) {
      inspectSchema(`${path}.items`, record['items'], toolName, index);
    } else if (type === 'string' && record['enum'] !== undefined) {
      const enumValues = record['enum'];
      if (!Array.isArray(enumValues) || enumValues.length === 0) {
        issues.push({ index, toolName, issue: `${path}.enum: harus array tidak kosong.` });
      }
    }
  };
  tools.forEach((tool, index) => {
    if (!tool || typeof tool !== 'object' || Array.isArray(tool)) {
      issues.push({ index, toolName: '(bukan objek)', issue: 'Deklarasi tool bukan objek.' });
      return;
    }
    const name = tool['name'];
    if (typeof name !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{1,63}$/.test(name)) {
      issues.push({ index, toolName: String(name ?? '?'), issue: `Nama tool "${String(name ?? '')}" tidak valid.` });
    } else if (seenNames.has(name)) {
      issues.push({ index, toolName: name, issue: 'Nama tool duplikat.' });
    }
    seenNames.add(typeof name === 'string' ? name : '?');
    if (typeof tool['description'] !== 'string' || (tool['description'] as string).trim() === '') {
      issues.push({ index, toolName: String(name ?? '?'), issue: 'Description wajib non-kosong.' });
    }
    if (tool['parameters'] !== undefined) inspectSchema('parameters', tool['parameters'], String(name ?? '?'), index);
  });
  return issues;
}

// ── Konversi input → messages OpenAI ────────────────────────────────────────

type ChatContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };
type ChatMessage = Record<string, unknown> & { role: 'system' | 'user' | 'assistant' | 'tool' };

async function pdfPartToText(data: string): Promise<string> {
  try {
    const { extractPdfTextFromBase64 } = await import('./pdfText');
    const text = (await extractPdfTextFromBase64(data)).replace(/\r/g, '').trim();
    return text
      ? `[Isi dokumen PDF terlampir]\n${text.slice(0, 60_000)}`
      : '[Dokumen PDF terlampir tidak memiliki lapisan teks (kemungkinan hasil scan) sehingga isinya tidak dapat dibaca. Minta pengguna menempelkan teks soal atau melampirkan PDF berteks.]';
  } catch {
    return '[Dokumen PDF terlampir gagal dibaca.]';
  }
}

/** Ubah input part → pesan user + pesan tool (function_result). */
async function inputToMessages(input: InteractionCallArgs['input']): Promise<ChatMessage[]> {
  if (typeof input === 'string') return [{ role: 'user', content: input }];
  const toolMessages: ChatMessage[] = [];
  const content: ChatContentPart[] = [];
  for (const part of input) {
    const type = typeof part['type'] === 'string' ? part['type'] : 'text';
    if (type === 'function_result') {
      const resultParts = Array.isArray(part['result']) ? part['result'] as Array<Record<string, unknown>> : [];
      const text = resultParts.map((r) => (typeof r['text'] === 'string' ? r['text'] : JSON.stringify(r))).join('\n')
        || (typeof part['result'] === 'string' ? part['result'] : JSON.stringify(part['result'] ?? {}));
      toolMessages.push({
        role: 'tool',
        tool_call_id: typeof part['call_id'] === 'string' ? part['call_id'] : String(part['name'] ?? 'tool'),
        name: typeof part['name'] === 'string' ? part['name'] : undefined,
        content: text,
      });
    } else if (type === 'image') {
      const mime = typeof part['mime_type'] === 'string' ? part['mime_type'] : 'image/png';
      if (typeof part['data'] === 'string' && part['data']) {
        content.push({ type: 'image_url', image_url: { url: `data:${mime};base64,${part['data']}` } });
      }
    } else if (type === 'document') {
      if (typeof part['data'] === 'string' && part['data']) content.push({ type: 'text', text: await pdfPartToText(part['data']) });
    } else if (typeof part['text'] === 'string' && part['text']) {
      content.push({ type: 'text', text: part['text'] });
    }
  }
  const messages: ChatMessage[] = [...toolMessages];
  if (content.length > 0) {
    const onlyText = content.every((c) => c.type === 'text');
    messages.push({
      role: 'user',
      content: onlyText ? content.map((c) => (c as { text: string }).text).join('\n\n') : content,
    });
  }
  return messages;
}

// ── Penyimpanan percakapan (emulasi previous_interaction_id) ────────────────

const CONVERSATION_TTL_MS = 15 * 60_000;
const MAX_CONVERSATIONS = 200;
const conversations = new Map<string, { messages: ChatMessage[]; expiresAt: number }>();

function saveConversation(messages: ChatMessage[]): string {
  const now = Date.now();
  for (const [key, value] of conversations) if (value.expiresAt < now) conversations.delete(key);
  while (conversations.size >= MAX_CONVERSATIONS) {
    const oldest = conversations.keys().next().value;
    if (oldest === undefined) break;
    conversations.delete(oldest);
  }
  const id = `ix_${randomUUID()}`;
  conversations.set(id, { messages, expiresAt: now + CONVERSATION_TTL_MS });
  return id;
}

// ── Payload ─────────────────────────────────────────────────────────────────

/** Bangun daftar tool format OpenAI (tervalidasi). Melempar Error bila cacat. */
export function buildOpenAiTools(tools: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const normalized = tools.map((tool) => ({
    name: tool['name'],
    description: tool['description'],
    parameters: tool['parameters'] !== undefined ? normalizeJsonSchemaTypes(tool['parameters']) : { type: 'object', properties: {} },
  }));
  const issues = validateToolDeclarations(normalized);
  if (issues.length > 0) {
    const summary = issues.slice(0, 6).map((issue) => `tools[${issue.index}] "${issue.toolName}": ${issue.issue}`).join('; ');
    throw new Error(`Deklarasi tools tidak valid (ditolak sebelum dikirim ke 9router): ${summary}`);
  }
  return normalized.map((fn) => ({ type: 'function', function: fn }));
}

/** Instruksi sistem final (+ instruksi JSON bila responseFormat diminta). */
export function buildSystemPrompt(systemInstruction: string | undefined, responseFormat?: Record<string, unknown>): string {
  const parts: string[] = [];
  if (systemInstruction) parts.push(systemInstruction);
  if (responseFormat) {
    const schema = responseFormat['schema'];
    parts.push([
      'FORMAT KELUARAN WAJIB: balas HANYA dengan SATU objek JSON valid (tanpa markdown fence, tanpa teks lain).',
      schema ? `Objek JSON harus mengikuti JSON Schema berikut:\n${JSON.stringify(schema)}` : '',
    ].filter(Boolean).join('\n'));
  }
  return parts.join('\n\n');
}

function mapToolChoice(value: unknown): unknown {
  if (value === 'any' || value === 'required') return 'required';
  if (value === 'none') return 'none';
  if (value === 'auto') return 'auto';
  return undefined;
}

// ── Util respons ────────────────────────────────────────────────────────────

function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim();
}

function extractUsage(usage: unknown): InteractionUsage | undefined {
  if (!usage || typeof usage !== 'object') return undefined;
  const u = usage as Record<string, unknown>;
  const num = (key: string): number | undefined => (typeof u[key] === 'number' && Number.isFinite(u[key] as number) ? u[key] as number : undefined);
  const inputTokens = num('prompt_tokens') ?? num('input_tokens');
  const outputTokens = num('completion_tokens') ?? num('output_tokens');
  const totalTokens = num('total_tokens');
  if (inputTokens === undefined && outputTokens === undefined && totalTokens === undefined) return undefined;
  return { inputTokens, outputTokens, totalTokens };
}

function parseArguments(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw ?? {};
  const trimmed = raw.trim();
  if (!trimmed) return {};
  try {
    return JSON.parse(trimmed);
  } catch {
    const cleaned = trimmed.replace(/^```(?:json)?\s*|\s*```$/g, '');
    try { return JSON.parse(cleaned); } catch { return {}; }
  }
}

function sanitizeError(message: string): string {
  return message.replace(/sk-[\w-]{8,}/g, '[REDACTED]').replace(/Bearer\s+[\w.-]+/gi, 'Bearer [REDACTED]').slice(0, 600);
}

function logSafe(event: string, data: Record<string, unknown>): void {
  const safe = { ...data };
  if (typeof safe['errorMessage'] === 'string') safe['errorMessage'] = sanitizeError(safe['errorMessage'] as string).slice(0, 300);
  console.info(`[LLM ${event}]`, safe);
}

// ── Panggilan utama ─────────────────────────────────────────────────────────

/** Satu panggilan /chat/completions ke 9router. Tidak melempar untuk error HTTP
 *  (hasil terstruktur); melempar LlmConfigMissingError bila env belum lengkap,
 *  dan Error validasi bila deklarasi tool cacat. */
export async function callLlm(args: InteractionCallArgs): Promise<InteractionCallResult> {
  const baseUrl = getLlmBaseUrl();
  const apiKey = getLlmApiKey();
  if (!baseUrl || !apiKey) throw new LlmConfigMissingError();
  if (process.env.VERCEL && isLoopbackBaseUrl(baseUrl)) {
    throw new LlmConfigMissingError('NINEROUTER_BASE_URL menunjuk localhost — server Vercel tidak bisa menjangkau localhost VPS. Ganti dengan alamat publik VPS (mis. http://IP-PUBLIK:20128/v1 atau domain HTTPS) lalu redeploy.');
  }

  // Riwayat percakapan tersimpan (bila melanjutkan).
  let history: ChatMessage[] = [];
  if (args.previousInteractionId) {
    const stored = conversations.get(args.previousInteractionId);
    if (!stored || stored.expiresAt < Date.now()) {
      return {
        ok: false,
        status: 404,
        interactionId: null,
        model: args.model,
        steps: [],
        text: '',
        errorMessage: `Interaction ${args.previousInteractionId} not found or expired`,
      };
    }
    history = stored.messages;
  }

  const systemPrompt = buildSystemPrompt(args.systemInstruction, args.responseFormat);
  const newMessages = await inputToMessages(args.input);
  const messages: ChatMessage[] = history.length > 0
    ? [...history, ...newMessages]
    : [...(systemPrompt ? [{ role: 'system' as const, content: systemPrompt }] : []), ...newMessages];

  const gc = args.generationConfig ?? {};
  const tools = args.tools && args.tools.length > 0 ? buildOpenAiTools(args.tools) : undefined;
  const toolChoice = tools ? mapToolChoice(gc['tool_choice']) : undefined;
  const basePayload: Record<string, unknown> = {
    model: args.model,
    messages,
    stream: false,
    ...(typeof gc['temperature'] === 'number' ? { temperature: gc['temperature'] } : {}),
    ...(typeof gc['max_output_tokens'] === 'number' ? { max_tokens: gc['max_output_tokens'] } : {}),
    ...(tools ? { tools } : {}),
    ...(toolChoice ? { tool_choice: toolChoice } : {}),
  };

  logSafe('request', {
    model: args.model,
    messages: messages.length,
    tools: tools?.length ?? 0,
    toolChoice: toolChoice ?? 'auto',
    json: Boolean(args.responseFormat),
    continued: Boolean(args.previousInteractionId),
    timeoutMs: args.timeoutMs,
  });

  const send = async (payload: Record<string, unknown>) => fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(Math.max(1_000, args.timeoutMs)),
  });

  try {
    let response = await send(args.responseFormat ? { ...basePayload, response_format: { type: 'json_object' } } : basePayload);
    // Sebagian model/provider di balik router tidak mendukung response_format
    // → ulang sekali tanpa parameter itu (instruksi JSON tetap di prompt sistem).
    if (args.responseFormat && response.status === 400) {
      response = await send(basePayload);
    }
    // Sebagian model tidak mendukung tool_choice "required" → ulang dengan "auto".
    if (toolChoice === 'required' && response.status === 400) {
      response = await send({ ...basePayload, tool_choice: 'auto' });
    }

    const rawText = await response.text();
    let body: Record<string, unknown> = {};
    try { body = rawText ? JSON.parse(rawText) as Record<string, unknown> : {}; } catch { /* non-JSON */ }

    if (!response.ok) {
      const errObj = body['error'];
      const message = typeof errObj === 'object' && errObj && typeof (errObj as Record<string, unknown>)['message'] === 'string'
        ? (errObj as Record<string, unknown>)['message'] as string
        : typeof errObj === 'string' ? errObj : (rawText.slice(0, 300) || `HTTP ${response.status}`);
      const retryAfter = Number(response.headers.get('retry-after'));
      const errorMessage = sanitizeError(`9router HTTP ${response.status}: ${message}`);
      logSafe('error', { model: args.model, status: response.status, errorMessage });
      return {
        ok: false,
        status: response.status,
        interactionId: null,
        model: args.model,
        steps: [],
        text: '',
        errorMessage,
        suggestedRetryDelayMs: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : null,
      };
    }

    const choices = Array.isArray(body['choices']) ? body['choices'] as Array<Record<string, unknown>> : [];
    const message = (choices[0]?.['message'] ?? {}) as Record<string, unknown>;
    const rawContent = message['content'];
    const contentText = typeof rawContent === 'string'
      ? rawContent
      : Array.isArray(rawContent)
        ? (rawContent as Array<Record<string, unknown>>).map((p) => (typeof p['text'] === 'string' ? p['text'] : '')).join('')
        : '';
    const text = stripThinking(contentText);
    const toolCalls = Array.isArray(message['tool_calls']) ? message['tool_calls'] as Array<Record<string, unknown>> : [];

    const steps: InteractionStep[] = [];
    const assistantToolCalls: Array<Record<string, unknown>> = [];
    toolCalls.forEach((call, index) => {
      const fn = (call['function'] ?? {}) as Record<string, unknown>;
      if (typeof fn['name'] !== 'string') return;
      const id = typeof call['id'] === 'string' && call['id'] ? call['id'] : `call_${index}_${randomUUID().slice(0, 8)}`;
      steps.push({ type: 'function_call', id, call_id: id, name: fn['name'], arguments: parseArguments(fn['arguments']) });
      assistantToolCalls.push({ id, type: 'function', function: { name: fn['name'], arguments: typeof fn['arguments'] === 'string' ? fn['arguments'] : JSON.stringify(fn['arguments'] ?? {}) } });
    });
    if (text) steps.push({ type: 'model_output', content: [{ type: 'text', text }] });

    const assistantMessage: ChatMessage = {
      role: 'assistant',
      content: contentText || null,
      ...(assistantToolCalls.length > 0 ? { tool_calls: assistantToolCalls } : {}),
    };
    const interactionId = saveConversation([...messages, assistantMessage]);
    const usage = extractUsage(body['usage']);
    logSafe('response', {
      model: typeof body['model'] === 'string' ? body['model'] : args.model,
      status: 200,
      toolCalls: assistantToolCalls.length,
      textChars: text.length,
      usage: usage ? { in: usage.inputTokens, out: usage.outputTokens } : null,
    });
    return {
      ok: true,
      status: 200,
      interactionId,
      model: typeof body['model'] === 'string' ? body['model'] : args.model,
      steps,
      text,
      usage,
    };
  } catch (error) {
    const err = error as { name?: string; message?: string };
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    const errorMessage = sanitizeError(isTimeout
      ? `9router tidak merespons dalam ${Math.round(args.timeoutMs / 1000)} detik.`
      : `Koneksi ke 9router gagal: ${err?.message ?? 'unknown error'}`);
    logSafe('error', { model: args.model, status: 0, errorName: err?.name, errorMessage });
    return {
      ok: false,
      status: 0,
      errorName: err?.name,
      interactionId: null,
      model: args.model,
      steps: [],
      text: '',
      errorMessage,
    };
  }
}

/** True bila ID percakapan tidak ditemukan/kedaluwarsa — pemicu rebuild konteks. */
export function isInteractionExpiredError(status: number, message: string): boolean {
  if (status === 404) return true;
  return /interaction.*(not found|expired|invalid)|not found.*interaction/i.test(message ?? '');
}
