/**
 * PROXY DOKUMEN IAMSAR (same-origin) — akar masalah yang diperbaiki:
 * bucket publik r2.dev TIDAK mengirim header CORS (Access-Control-Allow-Origin,
 * diverifikasi 2026-11-26: respons hanya "Vary: Origin" walau Origin dikirim),
 * sehingga pdf.js di browser GAGAL fetch bytes worksheet asli ("Failed to
 * fetch" — panel "Form asli gagal dimuat · Fase: network" di semua worksheet
 * asli profil IAMSAR). Viewer iframe TIDAK terdampak (top-level document
 * tidak butuh CORS) — yang gagal hanya fetch bytes (pdf.js + ekspor PDF).
 *
 * Solusi: browser memuat dokumen lewat rute same-origin ini; server mengambil
 * berkas dari R2 (server-side tidak berlaku CORS) lalu mengalirkannya balik.
 * Permintaan HTTP Range dari pdf.js (disableAutoFetch, chunk 64 KB) DITERUSKAN
 * ke upstream dan status/headers 206 passthrough — pemuatan hemat byte tetap
 * berjalan persis seperti sebelumnya, tanpa CORS.
 *
 * Keamanan: `file` divalidasi TERHADAP ALLOWLIST DOCS_TEMPLATE (3 volume
 * IAMSAR) — rute ini bukan proxy terbuka. Dokumen tidak pernah masuk
 * repo/bundle: byte hanya dialirkan (aturan 4 worksheet asli).
 */

import { DOCS_TEMPLATE, R2_IAMSAR_BASE_ENV_KEY } from '@/methods/iamsar/reference';

/**
 * Fallback baseUrl bucket R2 yang TERVERIFIKASI (docs/IAMSAR_INVENTORY.md §8
 * langkah 2; cek ulang HTTP 200 OK 2026-11-26). Env tetap MENANG bila diisi —
 * fallback hanya agar worksheet asli tetap dapat dimuat saat env belum
 * dikonfigurasi di lingkungan development (bukan silent default untuk UI:
 * keputusan "belum dikonfigurasi" tetap berlaku di tab referensi iframe).
 */
const R2_IAMSAR_BASE_FALLBACK =
  'https://pub-d8c83cfa4b484c65bc116392ce0fc1a0.r2.dev/SAR-Calc';

/** Allowlist nama file — hanya dokumen IAMSAR Vol I–III yang boleh dialirkan. */
const ALLOWED_FILES = new Set(DOCS_TEMPLATE.map((d) => d.file));

function upstreamBase(): string {
  const raw = process.env[R2_IAMSAR_BASE_ENV_KEY];
  if (typeof raw === 'string' && raw.trim() !== '') {
    return raw.trim().replace(/\/+$/, '');
  }
  return R2_IAMSAR_BASE_FALLBACK;
}

function jsonError(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const fileParam = new URL(request.url).searchParams.get('file');
  if (!fileParam || !ALLOWED_FILES.has(fileParam)) {
    return jsonError(404, `Dokumen tidak dikenal: ${String(fileParam)}`);
  }

  const upstreamUrl = `${upstreamBase()}/${encodeURIComponent(fileParam)}`;

  // Teruskan permintaan Range dari pdf.js (206 Partial Content passthrough).
  const fwdHeaders: Record<string, string> = { Accept: 'application/pdf' };
  const range = request.headers.get('range');
  if (range) fwdHeaders.Range = range;

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, { headers: fwdHeaders, cache: 'no-store' });
  } catch (err) {
    return jsonError(
      502,
      `Gagal mengambil dokumen dari sumber: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (upstream.status !== 200 && upstream.status !== 206) {
    return jsonError(
      upstream.status === 404 ? 404 : 502,
      `Sumber dokumen menjawab HTTP ${upstream.status} untuk ${fileParam}`,
    );
  }

  // Passthrough headers yang dibutuhkan pdf.js (Range/206) + validasi cache.
  const outHeaders = new Headers();
  for (const h of [
    'content-type',
    'content-length',
    'content-range',
    'accept-ranges',
    'etag',
    'last-modified',
  ] as const) {
    const v = upstream.headers.get(h);
    if (v) outHeaders.set(h, v);
  }
  if (!outHeaders.has('accept-ranges')) outHeaders.set('accept-ranges', 'bytes');
  if (!outHeaders.has('content-type')) outHeaders.set('content-type', 'application/pdf');

  return new Response(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
}
