/**
 * KONFIGURASI LLM (AI Copilot) — 9router (endpoint OpenAI-compatible) di VPS.
 * SEMUA dari environment variable server-side:
 * - Base URL & API key HANYA via env server (tidak pernah NEXT_PUBLIC_*, tidak
 *   pernah dikirim ke client, tidak pernah masuk log/response).
 * - Satu model ("Narasi") dipakai untuk chat agent, ekstraksi data, dan
 *   generator narasi soal; bisa dipisah per fungsi lewat env.
 *
 * Env yang dibaca (nama pertama = utama; sisanya alias yang juga diterima):
 *   NINEROUTER_BASE_URL  | NINE_ROUTER_BASE_URL | LLM_BASE_URL | OPENAI_BASE_URL
 *   NINEROUTER_API_KEY   | NINE_ROUTER_API_KEY  | LLM_API_KEY  | OPENAI_API_KEY
 *   NINEROUTER_MODEL     | NINE_ROUTER_MODEL    | LLM_MODEL                    (default "Narasi")
 *   LLM_MODEL_AGENT / LLM_MODEL_EXTRACTION / LLM_MODEL_NARRATIVE              (opsional)
 *   LLM_MODEL_FALLBACKS  (opsional, dipisah koma)
 */

/** Model default 9router. */
export const LLM_DEFAULT_MODEL = 'Narasi';

const BASE_URL_ENV = ['NINEROUTER_BASE_URL', 'NINE_ROUTER_BASE_URL', 'NINEROUTER_URL', 'LLM_BASE_URL', 'OPENAI_BASE_URL'] as const;
const API_KEY_ENV = ['NINEROUTER_API_KEY', 'NINE_ROUTER_API_KEY', 'NINEROUTER_KEY', 'LLM_API_KEY', 'OPENAI_API_KEY'] as const;
const MODEL_ENV = ['NINEROUTER_MODEL', 'NINE_ROUTER_MODEL', 'LLM_MODEL', 'OPENAI_MODEL'] as const;

function firstEnv(names: readonly string[]): string | null {
  for (const name of names) {
    const raw = process.env[name];
    if (typeof raw === 'string' && raw.trim() !== '') return raw.trim();
  }
  return null;
}

/** Base URL OpenAI-compatible (mis. http://IP-VPS:20128/v1) tanpa garis miring akhir. */
export function getLlmBaseUrl(): string | null {
  const raw = firstEnv(BASE_URL_ENV);
  if (!raw) return null;
  return raw.replace(/\/+$/, '');
}

/** API key 9router. Tidak pernah dicatat/log. */
export function getLlmApiKey(): string | null {
  return firstEnv(API_KEY_ENV);
}

/** True bila base URL & API key tersedia. */
export function isLlmConfigured(): boolean {
  return getLlmBaseUrl() !== null && getLlmApiKey() !== null;
}

/** True bila base URL menunjuk localhost — tidak bisa dijangkau dari Vercel. */
export function isLoopbackBaseUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]' || host === '0.0.0.0';
  } catch {
    return false;
  }
}

/** Pesan ramah bila konfigurasi belum lengkap (tanpa menyingkap nilai apa pun). */
export function missingLlmConfigMessage(): string {
  return 'Asisten AI (9router) belum dikonfigurasi di server. Isi environment variable NINEROUTER_BASE_URL (mis. http://IP-VPS:20128/v1), NINEROUTER_API_KEY, dan NINEROUTER_MODEL di Vercel, lalu redeploy.';
}

/** Nama model bersih (anti inject karakter aneh dari env). */
function sanitizeModelName(value: string | null | undefined, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^[\w.\-/:]+$/.test(trimmed) && trimmed.length <= 128 ? trimmed : fallback;
}

function baseModel(): string {
  return sanitizeModelName(firstEnv(MODEL_ENV), LLM_DEFAULT_MODEL);
}

/** Model untuk chat agent (/api/chat). */
export function getAgentModel(): string {
  return sanitizeModelName(process.env.LLM_MODEL_AGENT, baseModel());
}

/** Model untuk ekstraksi data (parse-case / data-bank). */
export function getExtractionModel(): string {
  return sanitizeModelName(process.env.LLM_MODEL_EXTRACTION, baseModel());
}

/** Model untuk generator narasi soal. */
export function getNarrativeModel(): string {
  return sanitizeModelName(process.env.LLM_MODEL_NARRATIVE, baseModel());
}

/** Fallback model opsional dari env LLM_MODEL_FALLBACKS (dipisah koma).
 *  Tanpa env → tidak ada fallback (satu model 9router). */
export function getModelFallbacks(primaryModel: string): string[] {
  const raw = process.env.LLM_MODEL_FALLBACKS;
  if (typeof raw !== 'string' || raw.trim() === '') return [];
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => /^[\w.\-/:]+$/.test(entry) && entry.length <= 128 && entry !== primaryModel);
}
