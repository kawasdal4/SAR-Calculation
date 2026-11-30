/**
 * Uji lokal logika Cloudflare Worker bmkg-proxy TANPA deploy.
 * Menjalankan default.fetch() dengan stub global caches/fetch.
 *
 * Jalankan: node scripts/testBmkgWorker.mjs
 */
import assert from 'node:assert/strict';
import worker from '../cloudflare/bmkg-proxy/src/worker.js';

// ---- stub lingkungan Workers ------------------------------------------------
const cacheStore = new Map();
globalThis.caches = {
  default: {
    async match(req) {
      const stored = cacheStore.get(req.url);
      // Cache API Workers yang sesungguhnya mengembalikan salinan segar;
      // tiruan ini meniru perilaku itu lewat clone() agar body tak terpakai.
      return stored ? stored.clone() : undefined;
    },
    async put(req, res) {
      cacheStore.set(req.url, res.clone());
    },
  },
};

const ORIGIN = 'https://maritim.bmkg.go.id/pusmar/api23/arr_req';
let lastOriginUrl = null;
let originBody = JSON.stringify({ data: [{ baserun: '2026112500' }] });
let originStatus = 200;
let originCType = 'application/json';

globalThis.fetch = async (url) => {
  lastOriginUrl = String(url);
  assert.ok(String(url).startsWith(ORIGIN), 'fetch harus ke origin BMKG');
  return new Response(originBody, {
    status: originStatus,
    headers: { 'content-type': originCType },
  });
};

const ctx = { waitUntil() {} };
const baseEnv = { ALLOW_ORIGIN: '*' };

async function call(qs, env = baseEnv) {
  return worker.fetch(new Request(`https://proxy.example${qs}`), env, ctx);
}

// 1) modelrun — diteruskan, CORS, cache MISS→HIT
let res = await call('/?modelrun');
assert.equal(res.status, 200);
assert.equal(lastOriginUrl, `${ORIGIN}?modelrun=`);
assert.equal(res.headers.get('access-control-allow-origin'), '*');
assert.equal(res.headers.get('x-proxy-cache'), 'MISS');
await res.text();
res = await call('/?modelrun');
assert.equal(res.headers.get('x-proxy-cache'), 'HIT', 'modelrun kedua harus HIT');
await res.text();

// 2) query data valid — dinormalisasi (lat/lon 4 desimal), diteruskan utuh
res = await call('/?model=inaflows&param=cur&lat=-6.1&lon=112.3&baserun=2026112500&dtime=202611251200&depth=0');
assert.equal(res.status, 200);
assert.equal(
  lastOriginUrl,
  `${ORIGIN}?model=inaflows&param=cur&lat=-6.1000&lon=112.3000&baserun=2026112500&dtime=202611251200&depth=0`,
);
await res.text();

// 3) parameter tak dikenal → 400
res = await call('/?model=inaflows&param=cur&lat=-6.1&lon=112.3&baserun=2026112500&dtime=202611251200&hacker=1');
assert.equal(res.status, 400);
await res.text();

// 4) model/param di luar allowlist → 400
res = await call('/?model=harmoni&param=cur&lat=-6.1&lon=112.3&baserun=2026112500&dtime=202611251200');
assert.equal(res.status, 400);
res = await call('/?model=inaflows&param=wave&lat=-6.1&lon=112.3&baserun=2026112500&dtime=202611251200');
assert.equal(res.status, 400);
await res.text();

// 5) koordinat tidak valid → 400
res = await call('/?model=inaflows&param=cur&lat=999&lon=112.3&baserun=2026112500&dtime=202611251200');
assert.equal(res.status, 400);
await res.text();

// 6) kotak area (ALLOW_BOX) → titik luar ditolak 403, titik dalam diteruskan
const boxEnv = { ...baseEnv, ALLOW_BOX: '-8,110,-5,116' };
res = await call('/?model=inaflows&param=cur&lat=-2.0&lon=112.3&baserun=2026112500&dtime=202611251200', boxEnv);
assert.equal(res.status, 403);
await res.text();
res = await call('/?model=inaflows&param=cur&lat=-6.5&lon=112.8&baserun=2026112500&dtime=202611251200', boxEnv);
assert.equal(res.status, 200);
await res.text();

// 7) origin HTML challenge → 502 JSON informatif (bukan HTML diteruskan)
originBody = '<!doctype html><html>Just a moment…</html>';
originStatus = 403;
originCType = 'text/html';
res = await call('/?model=inawaves&param=wind&lat=-6.1&lon=112.3&baserun=2026112500&dtime=202611251300');
assert.equal(res.status, 502);
const errBody = await res.json();
assert.match(errBody.error, /tidak mengembalikan JSON/);
assert.match(errBody.error, /Cloudflare challenge/);

// 8) OPTIONS preflight → 204 + CORS
originStatus = 200;
originCType = 'application/json';
originBody = '{}';
res = await worker.fetch(new Request('https://proxy.example/?modelrun', { method: 'OPTIONS' }), baseEnv, ctx);
assert.equal(res.status, 204);
assert.equal(res.headers.get('access-control-allow-origin'), '*');

// 9) POST ditolak 405
res = await worker.fetch(new Request('https://proxy.example/?modelrun', { method: 'POST' }), baseEnv, ctx);
assert.equal(res.status, 405);

console.log('Semua uji worker bmkg-proxy LULUS (9 kelompok).');
