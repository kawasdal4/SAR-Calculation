/**
 * Test konfigurasi & client LLM 9router (OpenAI-compatible).
 * - Base URL & API key hanya dari env server-side; tidak bocor di pesan error.
 * - Model default "Narasi"; overridable via env; nama model divalidasi.
 * - Panggilan /chat/completions: konversi tool, function_call, JSON, chaining.
 * Jalankan: bun test tests/aiConfig.test.ts
 */
import { describe, expect, it, afterEach } from 'bun:test';
import {
  getLlmApiKey,
  getLlmBaseUrl,
  isLlmConfigured,
  isLoopbackBaseUrl,
  missingLlmConfigMessage,
  getAgentModel,
  getExtractionModel,
  getNarrativeModel,
  getModelFallbacks,
  LLM_DEFAULT_MODEL,
} from '../src/lib/ai/config';
import {
  LlmConfigMissingError,
  callLlm,
  isInteractionExpiredError,
} from '../src/lib/ai/llmClient';

const ENV_KEYS = [
  'NINEROUTER_BASE_URL', 'NINEROUTER_API_KEY', 'NINEROUTER_MODEL', 'LLM_BASE_URL', 'LLM_API_KEY', 'LLM_MODEL',
  'LLM_MODEL_AGENT', 'LLM_MODEL_EXTRACTION', 'LLM_MODEL_NARRATIVE', 'LLM_MODEL_FALLBACKS', 'OPENAI_BASE_URL', 'OPENAI_API_KEY',
  'NINE_ROUTER_BASE_URL', 'NINE_ROUTER_API_KEY', 'NINE_ROUTER_MODEL', 'NINEROUTER_URL', 'NINEROUTER_KEY', 'OPENAI_MODEL', 'VERCEL',
] as const;
const savedEnv: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
const clearEnv = () => { for (const key of ENV_KEYS) delete process.env[key]; };
const realFetch = globalThis.fetch;
afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  globalThis.fetch = realFetch;
});

describe('Konfigurasi koneksi 9router', () => {
  it('env kosong → tidak terkonfigurasi + pesan menyebut NINEROUTER_*', () => {
    clearEnv();
    expect(getLlmBaseUrl()).toBeNull();
    expect(getLlmApiKey()).toBeNull();
    expect(isLlmConfigured()).toBe(false);
    expect(missingLlmConfigMessage()).toContain('NINEROUTER_BASE_URL');
  });

  it('base URL di-trim & tanpa garis miring akhir; alias LLM_* diterima', () => {
    clearEnv();
    process.env.LLM_BASE_URL = ' http://10.0.0.1:20128/v1/ ';
    process.env.LLM_API_KEY = ' kunci-uji ';
    expect(getLlmBaseUrl()).toBe('http://10.0.0.1:20128/v1');
    expect(getLlmApiKey()).toBe('kunci-uji');
    expect(isLlmConfigured()).toBe(true);
  });

  it('deteksi localhost (tak terjangkau dari Vercel)', () => {
    expect(isLoopbackBaseUrl('http://localhost:20128/v1')).toBe(true);
    expect(isLoopbackBaseUrl('http://127.0.0.1:20128/v1')).toBe(true);
    expect(isLoopbackBaseUrl('http://10.0.0.1:20128/v1')).toBe(false);
  });

  it('callLlm tanpa konfigurasi melempar LlmConfigMissingError', async () => {
    clearEnv();
    let thrown: unknown = null;
    try {
      await callLlm({ model: 'Narasi', input: 'halo', timeoutMs: 1000 });
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(LlmConfigMissingError);
  });

  it('di Vercel, base URL localhost ditolak dengan pesan jelas', async () => {
    clearEnv();
    process.env.NINEROUTER_BASE_URL = 'http://localhost:20128/v1';
    process.env.NINEROUTER_API_KEY = 'kunci-uji';
    process.env.VERCEL = '1';
    let thrown: unknown = null;
    try {
      await callLlm({ model: 'Narasi', input: 'halo', timeoutMs: 1000 });
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(LlmConfigMissingError);
    expect((thrown as Error).message).toContain('localhost');
  });
});

describe('Konfigurasi model', () => {
  it('default = "Narasi" untuk agent, ekstraksi, dan narasi', () => {
    clearEnv();
    expect(LLM_DEFAULT_MODEL).toBe('Narasi');
    expect(getAgentModel()).toBe('Narasi');
    expect(getExtractionModel()).toBe('Narasi');
    expect(getNarrativeModel()).toBe('Narasi');
  });

  it('NINEROUTER_MODEL mengoverride semua; override spesifik menang', () => {
    clearEnv();
    process.env.NINEROUTER_MODEL = 'combo-utama';
    expect(getAgentModel()).toBe('combo-utama');
    process.env.LLM_MODEL_EXTRACTION = 'combo-ekstraksi';
    expect(getExtractionModel()).toBe('combo-ekstraksi');
    expect(getNarrativeModel()).toBe('combo-utama');
  });

  it('nama model tidak aman ditolak (kembali ke default)', () => {
    clearEnv();
    process.env.NINEROUTER_MODEL = 'Narasi; rm -rf /';
    expect(getAgentModel()).toBe('Narasi');
  });

  it('tanpa LLM_MODEL_FALLBACKS → tidak ada fallback; env tervalidasi', () => {
    clearEnv();
    expect(getModelFallbacks('Narasi')).toEqual([]);
    process.env.LLM_MODEL_FALLBACKS = 'cadangan-1, bad name!, Narasi';
    expect(getModelFallbacks('Narasi')).toEqual(['cadangan-1']);
  });
});

describe('callLlm — /chat/completions', () => {
  const setup = () => {
    clearEnv();
    process.env.NINEROUTER_BASE_URL = 'http://10.0.0.1:20128/v1';
    process.env.NINEROUTER_API_KEY = 'sk-rahasia-uji-123456';
  };

  it('mengirim tool format OpenAI + tool_choice required, mem-parse function_call', async () => {
    setup();
    let sentUrl = '';
    let sentBody: Record<string, unknown> = {};
    let sentAuth = '';
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      sentUrl = url;
      sentBody = JSON.parse(String(init.body));
      sentAuth = String((init.headers as Record<string, string>)['Authorization']);
      return new Response(JSON.stringify({
        model: 'Narasi',
        choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'set_lkp', arguments: '{"lat":-6.1}' } }] } }],
        usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
      }), { status: 200 });
    }) as unknown as typeof fetch;
    const result = await callLlm({
      model: 'Narasi',
      input: [{ type: 'text', text: 'isi lkp' }],
      systemInstruction: 'sistem',
      tools: [{ type: 'function', name: 'set_lkp', description: 'Set LKP', parameters: { type: 'OBJECT', properties: { lat: { type: 'NUMBER' } } } }],
      generationConfig: { tool_choice: 'any', max_output_tokens: 100 },
      timeoutMs: 5000,
    });
    expect(sentUrl).toBe('http://10.0.0.1:20128/v1/chat/completions');
    expect(sentAuth).toBe('Bearer sk-rahasia-uji-123456');
    expect(sentBody['tool_choice']).toBe('required');
    expect(sentBody['max_tokens']).toBe(100);
    const tools = sentBody['tools'] as Array<{ type: string; function: { name: string; parameters: { type: string } } }>;
    expect(tools[0].type).toBe('function');
    expect(tools[0].function.parameters.type).toBe('object');
    expect(result.ok).toBe(true);
    expect(result.steps[0]).toMatchObject({ type: 'function_call', name: 'set_lkp', arguments: { lat: -6.1 }, call_id: 'c1' });
    expect(result.usage?.totalTokens).toBe(15);
    expect(result.interactionId).toBeString();

    // Putaran lanjutan: function_result → pesan role tool dengan riwayat tersimpan.
    let secondBody: Record<string, unknown> = {};
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      secondBody = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '<think>x</think>Selesai.' } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const cont = await callLlm({
      model: 'Narasi',
      input: [{ type: 'function_result', name: 'set_lkp', call_id: 'c1', result: [{ type: 'text', text: '{"ok":true}' }] }],
      previousInteractionId: result.interactionId ?? undefined,
      timeoutMs: 5000,
    });
    const messages = secondBody['messages'] as Array<{ role: string; tool_call_id?: string }>;
    expect(messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'tool']);
    expect(messages[3].tool_call_id).toBe('c1');
    expect(cont.text).toBe('Selesai.');
  });

  it('ID percakapan tak dikenal → 404 (pemicu rebuild konteks)', async () => {
    setup();
    const result = await callLlm({ model: 'Narasi', input: 'x', previousInteractionId: 'ix_tidak-ada', timeoutMs: 1000 });
    expect(result.ok).toBe(false);
    expect(isInteractionExpiredError(result.status, result.errorMessage ?? '')).toBe(true);
  });

  it('error HTTP → hasil terstruktur tanpa membocorkan API key', async () => {
    setup();
    globalThis.fetch = (async () => new Response(JSON.stringify({ error: { message: 'invalid key sk-rahasia-uji-123456' } }), { status: 401 })) as unknown as typeof fetch;
    const result = await callLlm({ model: 'Narasi', input: 'x', timeoutMs: 1000 });
    expect(result.ok).toBe(false);
    expect(result.status).toBe(401);
    expect(result.errorMessage).not.toContain('sk-rahasia-uji-123456');
  });

  it('responseFormat → response_format json_object + schema di prompt sistem', async () => {
    setup();
    let body: Record<string, unknown> = {};
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"a":1}' } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const result = await callLlm({ model: 'Narasi', input: 'x', responseFormat: { type: 'json', schema: { type: 'object', properties: { a: { type: 'number' } } } }, timeoutMs: 1000 });
    expect(body['response_format']).toEqual({ type: 'json_object' });
    const system = (body['messages'] as Array<{ role: string; content: string }>)[0];
    expect(system.role).toBe('system');
    expect(system.content).toContain('JSON Schema');
    expect(result.text).toBe('{"a":1}');
  });
});

describe('Deteksi ID percakapan kedaluwarsa', () => {
  it('HTTP 404 / pesan not found → expired; error lain tidak', () => {
    expect(isInteractionExpiredError(404, '')).toBe(true);
    expect(isInteractionExpiredError(400, 'Interaction abc123 not found or expired')).toBe(true);
    expect(isInteractionExpiredError(429, 'rate limited')).toBe(false);
    expect(isInteractionExpiredError(500, 'Internal error')).toBe(false);
  });
});
