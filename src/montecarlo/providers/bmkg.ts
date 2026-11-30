/**
 * MONTE CARLO — penyedia data cuaca BMKG Maritim (spesifikasi §2.2).
 *
 * API: https://maritim.bmkg.go.id/pusmar/api23/arr_req
 *  - panggil `modelrun` untuk daftar baserun terbaru;
 *  - minta data per baserun + dtime (YYYYMMDDhhmm); respons string JSON.
 *  - arus laut: model `inaflows`, param `cur` (komponen U/V), depth 0 m;
 *  - angin permukaan: model `inawaves`, param `wind` (komponen U/V).
 *
 * CORS: panggilan browser kemungkinan diblokir → proxy dapat dikonfigurasi
 * lewat env NEXT_PUBLIC_MC_BMKG_PROXY (mis. Cloudflare Worker dengan cache).
 * Cache in-memory per URL (TTL 30 menit). Mode cadangan: input manual.
 *
 * CATATAN VERIFIKASI (laporan akhir): skema respons API tidak terdokumentasi
 * publik secara lengkap; parser ditulis toleran (mencari field numerik
 * u/v/speed/direction pada beberapa kemungkinan bentuk). Bila semua bentuk
 * gagal → error + UI menawarkan mode manual (tidak mengisi diam-diam).
 */

import type { EnvSample, EnvSeries } from '../types';

const DIRECT_BASE = 'https://maritim.bmkg.go.id/pusmar/api23/arr_req';

export function bmkgBase(): string {
  const proxy =
    typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_MC_BMKG_PROXY : undefined;
  return proxy && proxy.length > 0 ? proxy : DIRECT_BASE;
}

export function isProxyConfigured(): boolean {
  return bmkgBase() !== DIRECT_BASE;
}

// ---------------------------------------------------------------------------
// Cache in-memory
// ---------------------------------------------------------------------------

const CACHE = new Map<string, { at: number; data: unknown }>();
const TTL_MS = 30 * 60_000;

async function fetchCachedJson(url: string): Promise<unknown> {
  const hit = CACHE.get(url);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`BMKG HTTP ${res.status}`);
  const text = await res.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    // beberapa respons berupa string JSON ber-escape ganda — coba sekali lagi
    data = JSON.parse(String(JSON.parse(text)));
  }
  CACHE.set(url, { at: Date.now(), data });
  return data;
}

// ---------------------------------------------------------------------------
// Util waktu BMKG
// ---------------------------------------------------------------------------

function fmtDtime(t: number): string {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
}

/** Daftar dtime per jam yang mencakup [tStart, tEnd]. */
export function requiredDtimes(tStart: number, tEnd: number, stepHours = 1): number[] {
  const out: number[] = [];
  const step = stepHours * 3600_000;
  const start = Math.ceil(tStart / step) * step;
  for (let t = start; t <= tEnd + 1; t += step) out.push(t);
  return out;
}

// ---------------------------------------------------------------------------
// Pemilihan baserun (lead time terpendek untuk tiap dtime)
// ---------------------------------------------------------------------------

interface ModelRunList {
  runs: string[]; // baserun YYYYMMDDhhmm (turun = terbaru dulu)
  raw: unknown;
}

/** Ambil daftar baserun — bentuk respons toleran (array / {data:[...]}). */
export async function fetchModelRuns(): Promise<ModelRunList> {
  const url = `${bmkgBase()}?modelrun`;
  const raw = await fetchCachedJson(url);
  const runs: string[] = [];
  const collect = (v: unknown): void => {
    if (Array.isArray(v)) {
      for (const item of v) {
        if (typeof item === 'string') runs.push(item);
        else if (item && typeof item === 'object') {
          const o = item as Record<string, unknown>;
          const cand = o.baserun ?? o.run ?? o.modelrun ?? o.time;
          if (typeof cand === 'string') runs.push(cand);
          else collect(Object.values(o));
        }
      }
    } else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      for (const key of ['data', 'modelrun', 'runs', 'result']) {
        if (o[key] !== undefined) collect(o[key]);
      }
    }
  };
  collect(raw);
  const unique = Array.from(new Set(runs)).filter((r) => /^\d{10,12}$/.test(r));
  unique.sort((a, b) => (a < b ? 1 : -1)); // terbaru dulu
  if (unique.length === 0) {
    throw new Error('Daftar modelrun BMKG tidak terbaca — periksa proxy/API.');
  }
  return { runs: unique, raw };
}

/** Pilih baserun terbaru yang masih memuat dtime (lead ≥ 0). */
export function pickBaserun(runs: string[], dtimeMs: number): string {
  for (const r of runs) {
    const y = Number(r.slice(0, 4));
    const mo = Number(r.slice(4, 6)) - 1;
    const d = Number(r.slice(6, 8));
    const h = Number(r.slice(8, 10));
    const mi = r.length >= 12 ? Number(r.slice(10, 12)) : 0;
    const runMs = Date.UTC(y, mo, d, h, mi);
    if (runMs <= dtimeMs) return r;
  }
  return runs[runs.length - 1]; // fallback: run tertua
}

// ---------------------------------------------------------------------------
// Ekstraksi nilai U/V dari respons berbagai kemungkinan bentuk
// ---------------------------------------------------------------------------

interface UVValue {
  u: number;
  v: number;
  asPolar?: boolean;
}

function extractUV(raw: unknown): UVValue | null {
  // cari rekursif field numerik kemungkinan: u/v, cur_u/cur_v, wind_u/wind_v,
  // atau speed+direction (polar → dikonversi pemanggil sesuai konvensi param)
  const seen = new Set<unknown>();
  const walk = (v: unknown): UVValue | null => {
    if (v === null || typeof v !== 'object' || seen.has(v)) return null;
    seen.add(v);
    if (Array.isArray(v)) {
      for (const item of v) {
        const r = walk(item);
        if (r) return r;
      }
      return null;
    }
    const o = v as Record<string, unknown>;
    const keys = Object.keys(o);
    const getNum = (...names: string[]): number | null => {
      for (const name of names) {
        const origKey = keys.find((ok) => ok.toLowerCase() === name);
        if (origKey === undefined) continue;
        const val = o[origKey];
        const num = typeof val === 'string' ? Number(val) : val;
        if (typeof num === 'number' && Number.isFinite(num)) return num;
      }
      return null;
    };
    const u = getNum('u', 'u_component', 'cur_u', 'wind_u', 'ucur', 'ucomponent');
    const vv = getNum('v', 'v_component', 'cur_v', 'wind_v', 'vcur', 'vcomponent');
    if (u !== null && vv !== null) return { u, v: vv };
    const speed = getNum('speed', 'ws', 'windspeed', 'current_speed', 'cs');
    const dir = getNum('dir', 'direction', 'winddirection', 'current_direction', 'cd');
    if (speed !== null && dir !== null) return { u: speed, v: dir, asPolar: true };
    for (const val of Object.values(o)) {
      const r = walk(val);
      if (r) return r;
    }
    return null;
  };
  return walk(raw);
}

// ---------------------------------------------------------------------------
// Ambil seri arus / angin untuk satu titik
// ---------------------------------------------------------------------------

export interface BmkgFetchResult {
  series: EnvSeries;
  warnings: string[];
}

/**
 * Ambil seri satu model untuk jendela [tStart, tEnd] di titik (lat, lon).
 * Tiap dtime dilayani baserun terbaru yang memuatnya (lead terpendek,
 * penyambungan antar-baserun — spesifikasi §2.2).
 * Untuk arus: model inaflows param cur depth 0; angin: inawaves param wind.
 */
export async function fetchBmkgSeries(opts: {
  lat: number;
  lon: number;
  tStart: number;
  tEnd: number;
  model: 'inaflows' | 'inawaves';
  param: 'cur' | 'wind';
  depth?: number;
}): Promise<BmkgFetchResult> {
  const warnings: string[] = [];
  const runs = (await fetchModelRuns()).runs;
  const dtimes = requiredDtimes(opts.tStart, opts.tEnd, 1);
  const samples: { t: number; a: number; b: number }[] = [];
  const usedRuns = new Set<string>();
  for (const t of dtimes) {
    const baserun = pickBaserun(runs, t);
    usedRuns.add(baserun);
    const url =
      `${bmkgBase()}?model=${opts.model}&param=${opts.param}` +
      `&lat=${opts.lat.toFixed(4)}&lon=${opts.lon.toFixed(4)}` +
      `&baserun=${baserun}&dtime=${fmtDtime(t)}` +
      (opts.depth !== undefined ? `&depth=${opts.depth}` : '');
    try {
      const raw = await fetchCachedJson(url);
      const uv = extractUV(raw);
      if (!uv) {
        warnings.push(`Tidak ada nilai terbaca untuk dtime ${fmtDtime(t)} (baserun ${baserun}) — nodata?`);
        continue;
      }
      if (uv.asPolar) {
        warnings.push(
          `Respons ${fmtDtime(t)} berformat speed+direction — konvensi arah (datang/menuju) perlu verifikasi manual.`,
        );
        samples.push({ t, a: uv.u, b: uv.v });
      } else {
        samples.push({ t, a: uv.u, b: uv.v });
      }
    } catch (err) {
      warnings.push(
        `Gagal ambil dtime ${fmtDtime(t)}: ${err instanceof Error ? err.message : 'kesalahan jaringan'}.`,
      );
    }
  }
  const series: EnvSeries = {
    lat: opts.lat,
    lon: opts.lon,
    source: 'bmkg',
    samples: samples.map((s) => {
      // angin → komponen datang disimpan sebagai vektor menuju (dari+180)
      // di sini nilai disimpan apa adanya (u=a, v=b); KONVERSI arah polar
      // ditangani pemanggil setelah verifikasi konvensi (lihat warnings).
      return {
        t: s.t,
        windU: opts.param === 'wind' ? s.a : NaN,
        windV: opts.param === 'wind' ? s.b : NaN,
        curU: opts.param === 'cur' ? s.a : NaN,
        curV: opts.param === 'cur' ? s.b : NaN,
      } satisfies EnvSample;
    }),
    meta: {
      model: opts.model,
      param: opts.param,
      baserun_dipakai: Array.from(usedRuns).join(', '),
      jumlah_dtime: String(dtimes.length),
      jumlah_ok: String(samples.length),
    },
  };
  return { series, warnings };
}

/** Gabungkan seri angin & arus menjadi satu (NaN diisi dari seri lain). */
export function mergeSeries(a: EnvSeries, b: EnvSeries): EnvSeries {
  const byT = new Map<number, EnvSample>();
  for (const s of [...a.samples, ...b.samples]) {
    const prev = byT.get(s.t);
    byT.set(s.t, {
      t: s.t,
      windU: Number.isFinite(s.windU) ? s.windU : (prev?.windU ?? NaN),
      windV: Number.isFinite(s.windV) ? s.windV : (prev?.windV ?? NaN),
      curU: Number.isFinite(s.curU) ? s.curU : (prev?.curU ?? NaN),
      curV: Number.isFinite(s.curV) ? s.curV : (prev?.curV ?? NaN),
    });
  }
  const samples = Array.from(byT.values()).sort((x, y) => x.t - y.t);
  return { lat: a.lat, lon: a.lon, source: 'bmkg', samples, meta: { ...a.meta, ...b.meta } };
}

/** Bersihkan cache (dipakai uji). */
export function clearBmkgCache(): void {
  CACHE.clear();
}
