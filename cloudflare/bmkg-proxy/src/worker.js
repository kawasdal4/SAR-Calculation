/**
 * BMKG MARITIM PROXY — Cloudflare Worker untuk SAR-Calculation (profil
 * Monte Carlo). Meneruskan permintaan aplikasi ke API BMKG Maritim:
 *
 *   ORIGIN = https://maritim.bmkg.go.id/pusmar/api23/arr_req
 *
 * Kontrak yang dipakai src/montecarlo/providers/bmkg.ts (JANGAN diubah
 * sepihak):
 *   GET {proxy}?modelrun
 *   GET {proxy}?model=inaflows|inawaves&param=cur|wind&lat=&lon=
 *            &baserun=YYYYMMDDhhmm&dtime=YYYYMMDDhhmm[&depth=0]
 * Respons: body persis seperti origin (JSON / string-JSON ber-escape) +
 * header CORS agar bisa dipanggil dari browser.
 *
 * Fitur:
 *  - Allowlist parameter: hanya bentuk query di atas yang diteruskan
 *    (query lain → 400) — proxy tidak menjadi pintu terbuka.
 *  - Kotak area opsional (env ALLOW_BOX="latMin,lonMin,latMax,lonMax"):
 *    permintaan data di luar kotak sekitar LKP ditolak 403
 *    (spesifikasi §2.2 — "ambil hanya kotak area sekitar LKP").
 *  - Cache edge (Cache API):
 *      ?modelrun                     → 30 menit (daftar baserun berubah)
 *      baserun+dtime sudah terbit    → 24 jam   (data historis tetap)
 *  - Deteksi halaman tantangan Cloudflare dari origin (HTML "Just a
 *    moment…") → 502 JSON jelas (bukan JSON rusak di sisi klien).
 *
 * Deploy: lihat README.md di folder ini.
 */

const ORIGIN = 'https://maritim.bmkg.go.id/pusmar/api23/arr_req';

const ALLOWED_MODELS = new Set(['inaflows', 'inawaves']);
const ALLOWED_PARAMS = new Set(['cur', 'wind']);
/** Parameter query yang boleh diteruskan ke origin (whitelist). */
const PASS_KEYS = new Set(['modelrun', 'model', 'param', 'lat', 'lon', 'baserun', 'dtime', 'depth']);

const MODEL_RUN_TTL = 1800; // 30 menit
const DATA_TTL = 86400; // 24 jam — baserun+dtime yang sudah terbit tidak berubah

const worker = {
  /**
   * @param {Request} request
   * @param {{ ALLOW_ORIGIN?: string, ALLOW_BOX?: string, USER_AGENT?: string }} env
   * @param {ExecutionContext} ctx
   */
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env) });
    }
    if (request.method !== 'GET') {
      return json(env, { error: 'Hanya GET yang didukung.' }, 405);
    }
    try {
      return await handle(request, env, ctx);
    } catch (err) {
      return json(env, {
        error: `Proxy gagal: ${err instanceof Error ? err.message : 'kesalahan tidak dikenal'}`,
      }, 502, { 'Cache-Control': 'no-store' });
    }
  },
};

export default worker;

function corsHeaders(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOW_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}

function json(env, body, status, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(env), ...extra },
  });
}

/** Parse env.ALLOW_BOX "latMin,lonMin,latMax,lonMax" → array angka / null. */
function parseBox(env) {
  if (!env.ALLOW_BOX) return null;
  const p = env.ALLOW_BOX.split(',').map(Number);
  if (p.length !== 4 || p.some((v) => !Number.isFinite(v))) return null;
  return p;
}

/**
 * Validasi & rapikan query → querystring bersih untuk origin.
 * Mengembalikan { query, isModelRun, ttl } atau null bila ditolak.
 */
function buildOriginQuery(url) {
  const q = url.searchParams;
  const out = new URLSearchParams();

  // tolak parameter tak dikenal — proxy bukan pintu terbuka
  for (const key of q.keys()) {
    if (!PASS_KEYS.has(key)) return null;
  }

  if (q.has('modelrun')) {
    out.set('modelrun', '');
    return { query: out.toString(), isModelRun: true, ttl: MODEL_RUN_TTL };
  }

  const model = q.get('model');
  const param = q.get('param');
  const lat = Number(q.get('lat'));
  const lon = Number(q.get('lon'));
  const baserun = q.get('baserun') ?? '';
  const dtime = q.get('dtime') ?? '';
  const depth = q.get('depth');

  if (!model || !ALLOWED_MODELS.has(model)) return null;
  if (!param || !ALLOWED_PARAMS.has(param)) return null;
  if (!Number.isFinite(lat) || Math.abs(lat) > 90) return null;
  if (!Number.isFinite(lon) || Math.abs(lon) > 180) return null;
  if (!/^\d{10,12}$/.test(baserun) || !/^\d{10,12}$/.test(dtime)) return null;
  if (depth !== null && !/^\d+(\.\d+)?$/.test(depth)) return null;

  out.set('model', model);
  out.set('param', param);
  out.set('lat', lat.toFixed(4));
  out.set('lon', lon.toFixed(4));
  out.set('baserun', baserun);
  out.set('dtime', dtime);
  if (depth !== null) out.set('depth', depth);
  return { query: out.toString(), isModelRun: false, ttl: DATA_TTL };
}

function inBox(env, url) {
  const box = parseBox(env);
  if (!box) return true;
  const lat = Number(url.searchParams.get('lat'));
  const lon = Number(url.searchParams.get('lon'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return true; // modelrun tanpa titik
  const [latMin, lonMin, latMax, lonMax] = box;
  return lat >= latMin && lat <= latMax && lon >= lonMin && lon <= lonMax;
}

async function handle(request, env, ctx) {
  const url = new URL(request.url);

  const built = buildOriginQuery(url);
  if (!built) {
    return json(env, {
      error:
        'Query tidak valid. Bentuk yang didukung: ?modelrun atau ?model=inaflows|inawaves&param=cur|wind&lat=&lon=&baserun=YYYYMMDDhhmm&dtime=YYYYMMDDhhmm[&depth=].',
    }, 400);
  }
  if (!inBox(env, url)) {
    return json(env, { error: 'Titik di luar kotak area yang diizinkan (env ALLOW_BOX).' }, 403);
  }
  const { query, isModelRun, ttl } = built;

  // ---- cache edge (Cache API) ---------------------------------------------
  const cache = caches.default;
  const cacheKey = new Request(`${ORIGIN}?${query}`, { method: 'GET' });
  const hit = await cache.match(cacheKey);
  if (hit) {
    const res = new Response(hit.body, hit);
    res.headers.set('X-Proxy-Cache', 'HIT');
    for (const [k, v] of Object.entries(corsHeaders(env))) res.headers.set(k, String(v));
    return res;
  }

  // ---- fetch origin ---------------------------------------------------------
  const upstream = await fetch(`${ORIGIN}?${query}`, {
    headers: {
      Accept: 'application/json, text/plain, */*',
      'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
      Referer: 'https://maritim.bmkg.go.id/',
      Origin: 'https://maritim.bmkg.go.id',
      'Sec-Fetch-Site': 'same-origin',
      'Sec-Fetch-Mode': 'cors',
      'Sec-Fetch-Dest': 'empty',
      'User-Agent': env.USER_AGENT || 'SAR-Calculation-BMKG-Proxy/1.0 (+search-and-rescue-planning)',
    },
  });
  const text = await upstream.text();

  // origin di-balik challenge Cloudflare → HTML, bukan JSON
  const ctype = upstream.headers.get('content-type') ?? '';
  const looksHtml = /text\/html/i.test(ctype) || /<!doctype html|<html[\s>]/i.test(text.slice(0, 200));
  if (!upstream.ok || looksHtml) {
    // diagnosis: header penting dari edge Cloudflare origin
    const diag = {};
    for (const h of ['cf-mitigated', 'cf-ray', 'server', 'cf-chl-bypass']) {
      const v = upstream.headers.get(h);
      if (v) diag[h] = v;
    }
    return json(env, {
      error:
        `BMKG origin tidak mengembalikan JSON (HTTP ${upstream.status}, ${ctype || 'tanpa content-type'}). ` +
        'Kemungkinan Cloudflare challenge di sisi BMKG — coba lagi nanti, perbarui USER_AGENT, atau gunakan mode manual di aplikasi.',
      snippet: text.slice(0, 160),
      diag,
    }, 502, { 'Cache-Control': 'no-store' });
  }

  const res = new Response(text, {
    status: 200,
    headers: {
      'Content-Type': ctype || 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${ttl}`,
      'X-Proxy-Cache': 'MISS',
      ...corsHeaders(env),
    },
  });
  // simpan salinan cache edge tanpa menahan respons (latency rendah)
  ctx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}
