/**
 * MONTE CARLO — provider fallback Open-Meteo (angin GFS 10 m + arus Marine API).
 *
 * Dipakai ketika provider BMKG (providers/bmkg.ts) gagal — API BMKG Maritim
 * tertutup Cloudflare managed challenge (terverifikasi 2026-11-25,
 * `cf-mitigated: challenge`; akses server-side otomatis mustahil — lihat
 * /api/mc/env dan cloudflare/bmkg-proxy/README.md).
 *
 * Sumber data jujur:
 *  - Angin: model GFS 10 m via Open-Meteo Forecast API — arah DARI (°T), kn.
 *  - Arus : Open-Meteo Marine API (model hidrodinamika global, BUKAN InaFlows)
 *           — arah MENUJU (°T), dikirim km/h lalu dikonversi ke knots.
 * Konversi ke komponen u/v memakai konvensi yang sama dengan input manual:
 *  - angin  → dirFromUV (vektor MENUJU = dari + 180°)
 *  - arus   → dirToUV   (Open-Meteo ocean_current_direction = arah menuju)
 *
 * Respons server /api/mc/env menyediakan seri polar per jam; penyambungan
 * angin & arus memakai mergeSeries dari provider BMKG (fill NaN antar seri),
 * lalu sampel yang masih memuat NaN (ujung jangkauan model) dibuang — sampler
 * engine melakukan interpolasi linear dan tidak NaN-aman.
 */

import { dirFromUV, dirToUV } from '../leeway';
import type { EnvSample, EnvSeries } from '../types';
import { mergeSeries } from './bmkg';

interface HourlyPolar {
  times: string[];
  speedKts: number[];
  dirDeg: number[];
}

interface EnvPayload {
  ok: boolean;
  status: 'ok' | 'upstream-error';
  source: string;
  fetchedAt: string;
  note: string;
  wind: HourlyPolar;
  current: HourlyPolar;
  windError?: string;
  currentError?: string;
}

/** Bulatkan ke jam penuh bawah supaya jendela selaras dengan grid hourly. */
function floorHour(t: number): number {
  return Math.floor(t / 3_600_000) * 3_600_000;
}

/** Bangun sampel u/v dari seri polar jam (lewati entri non-finit). */
function polarToSamples(
  h: HourlyPolar,
  toVector: (kn: number, deg: number) => [number, number],
  target: 'wind' | 'cur',
): EnvSample[] {
  const out: EnvSample[] = [];
  for (let i = 0; i < h.times.length; i++) {
    const t = Date.parse(`${h.times[i]}Z`);
    const sp = h.speedKts[i];
    const dir = h.dirDeg[i];
    if (!Number.isFinite(t) || !Number.isFinite(sp) || !Number.isFinite(dir)) continue;
    const [a, b] = toVector(sp, dir);
    const s: EnvSample = { t, windU: NaN, windV: NaN, curU: NaN, curV: NaN };
    if (target === 'wind') {
      s.windU = a;
      s.windV = b;
    } else {
      s.curU = a;
      s.curV = b;
    }
    out.push(s);
  }
  return out;
}

export interface OpenEnvResult {
  series: EnvSeries;
  warnings: string[];
}

/**
 * Ambil seri angin + arus fallback untuk jendela [tStart, tEnd] di titik
 * (lat, lon). Melempar Error bila kedua upstream gagal / hasil kosong.
 */
export async function fetchOpenEnvSeries(opts: {
  lat: number;
  lon: number;
  tStart: number;
  tEnd: number;
}): Promise<OpenEnvResult> {
  const startIso = new Date(floorHour(opts.tStart)).toISOString();
  const endIso = new Date(floorHour(opts.tEnd) + 3_600_000).toISOString();
  const url =
    `/api/mc/env?lat=${opts.lat.toFixed(4)}&lng=${opts.lon.toFixed(4)}` +
    `&start=${encodeURIComponent(startIso)}&end=${encodeURIComponent(endIso)}`;

  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Fallback Open-Meteo HTTP ${res.status}`);
  const data = (await res.json()) as EnvPayload;
  if (!data.ok) {
    throw new Error(
      `Fallback Open-Meteo gagal: ${data.windError ?? '-'} / ${data.currentError ?? '-'}`,
    );
  }

  const warnings: string[] = [];
  if (data.windError) warnings.push(`Angin GFS tidak tersedia: ${data.windError}.`);
  if (data.currentError) warnings.push(`Arus Marine tidak tersedia: ${data.currentError}.`);

  // Angin → komponen arah DARI (windU/windV = vektor MENUJU, konsisten engine).
  const windSamples = polarToSamples(data.wind, (kn, deg) => dirFromUV(kn, deg), 'wind');
  // Arus → komponen arah MENUJU (dirToUV).
  const curSamples = polarToSamples(data.current, (kn, deg) => dirToUV(kn, deg), 'cur');

  const baseMeta = {
    model: 'GFS 10 m angin + OM-Marine arus',
    param: 'wind+cur',
    baserun_dipakai: `open-meteo (${data.fetchedAt})`,
  };

  const windSeries: EnvSeries = {
    lat: opts.lat,
    lon: opts.lon,
    source: 'openmeteo',
    samples: windSamples,
    meta: { ...baseMeta, jumlah_dtime: String(data.wind.times.length), jumlah_ok: String(windSamples.length) },
  };
  const curSeries: EnvSeries = {
    lat: opts.lat,
    lon: opts.lon,
    source: 'openmeteo',
    samples: curSamples,
    meta: { ...baseMeta, jumlah_dtime: String(data.current.times.length), jumlah_ok: String(curSamples.length) },
  };

  if (windSamples.length === 0 && curSamples.length === 0) {
    throw new Error('Fallback Open-Meteo tidak mengembalikan sampel terbaca untuk jendela waktu ini.');
  }

  const merged = mergeSeries(windSeries, curSeries);
  merged.source = 'openmeteo';
  merged.meta = { ...merged.meta, note: data.note };
  // buang ujung jangkauan yang masih NaN — sampler engine tidak NaN-aman
  merged.samples = merged.samples.filter(
    (s) => Number.isFinite(s.windU) && Number.isFinite(s.windV) && Number.isFinite(s.curU) && Number.isFinite(s.curV),
  );
  merged.meta.jumlah_dtime = String(merged.samples.length);
  merged.meta.jumlah_ok = String(merged.samples.length);
  if (merged.samples.length === 0) {
    throw new Error('Fallback Open-Meteo: tidak ada jam yang mencakup angin DAN arus sekaligus.');
  }
  return { series: merged, warnings };
}
