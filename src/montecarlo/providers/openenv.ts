/**
 * MONTE CARLO — provider data lingkungan LIVE via server (angin + arus).
 *
 * Perbaikan 2026-11-25: server /api/mc/env kini mengambil ANGIN resmi BMKG
 * lewat API terbuka BMKG (api.bmkg.go.id/publik/prakiraan-cuaca — walk desa
 * terdekat tercakup) dan mengisi jam tak tercakup dengan GFS 10 m; ARUS tetap
 * Open-Meteo Marine karena API BMKG Maritim (InaFlows) tertutup Cloudflare
 * managed challenge (terverifikasi 2026-11-25, `cf-mitigated: challenge`;
 * akses server-side otomatis mustahil — lihat /api/mc/env dan
 * cloudflare/bmkg-proxy/README.md).
 *
 * Konvensi sumber (jujur, aturan repo "dilarang mengarang nilai"):
 *  - Angin BMKG/GFS: arah DARI (°T), kn → dirFromUV (vektor MENUJU = dari+180°).
 *  - Arus Marine   : arah MENUJU (°T) → dirToUV.
 *  - series.source = 'bmkg-open' saat BMKG berkontribusi pada angin,
 *    'openmeteo' saat angin sepenuhnya GFS. Arus TIDAK pernah InaFlows saat
 *    ini — dicatat eksplisit di meta & asumsi engine.
 *
 * Penyambungan angin & arus memakai mergeSeries dari provider BMKG (fill NaN
 * antar seri), lalu sampel yang masih memuat NaN (ujung jangkauan model)
 * dibuang — sampler engine melakukan interpolasi linear dan tidak NaN-aman.
 */

import { dirFromUV, dirToUV } from '../leeway';
import type { EnvSample, EnvSeries } from '../types';
import { mergeSeries } from './bmkg';

interface HourlyPolar {
  times: string[];
  speedKts: number[];
  dirDeg: number[];
}

interface WindBmkgMeta {
  desa: string;
  kecamatan: string;
  kotkab: string;
  provinsi: string;
  adm4: string;
  lat: number;
  lon: number;
  distanceKm: number;
  analysisDate: string;
  jamBmkg: number;
  jamGfs: number;
  jamPertamaBmkg: string;
  jamTerakhirBmkg: string;
}

interface EnvPayload {
  ok: boolean;
  status: 'ok' | 'upstream-error';
  source: string;
  windSource: 'bmkg' | 'bmkg+openmeteo' | 'openmeteo' | 'none';
  currentSource: 'openmeteo' | 'none';
  windBmkgMeta?: WindBmkgMeta;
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
 * Ambil seri angin (BMKG API terbuka → pengisi GFS) + arus (Open-Meteo Marine)
 * untuk jendela [tStart, tEnd] di titik (lat, lon). Melempar Error bila kedua
 * upstream gagal / hasil kosong.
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

  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`Data lingkungan HTTP ${res.status}`);
  const data = (await res.json()) as EnvPayload;
  if (!data.ok) {
    throw new Error(
      `Data lingkungan gagal: ${data.windError ?? '-'} / ${data.currentError ?? '-'}`,
    );
  }

  const warnings: string[] = [];
  if (data.windError) warnings.push(`Angin GFS tidak tersedia: ${data.windError}.`);
  if (data.currentError) warnings.push(`Arus Marine tidak tersedia: ${data.currentError}.`);

  const bmkgWind = data.windSource === 'bmkg' || data.windSource === 'bmkg+openmeteo';
  const meta = data.windBmkgMeta;
  if (bmkgWind && meta && meta.distanceKm > 100) {
    warnings.push(
      `Titik BMKG jarak ${meta.distanceKm} km (desa ${meta.desa}) — angin mewakili wilayah itu, bukan persis di datum.`,
    );
  }

  // Angin → komponen arah DARI (windU/windV = vektor MENUJU, konsisten engine).
  const windSamples = polarToSamples(data.wind, (kn, deg) => dirFromUV(kn, deg), 'wind');
  // Arus → komponen arah MENUJU (dirToUV).
  const curSamples = polarToSamples(data.current, (kn, deg) => dirToUV(kn, deg), 'cur');

  const baserunDipakai = bmkgWind && meta
    ? `BMKG prakiraan-cuaca ${meta.analysisDate || '-'} (adm4 ${meta.adm4}, desa ${meta.desa}, ${meta.distanceKm} km; ${meta.jamBmkg} jam BMKG ${meta.jamPertamaBmkg}–${meta.jamTerakhirBmkg} UTC + ${meta.jamGfs} jam GFS) · Marine ${data.fetchedAt}`
    : `GFS 10 m + OM-Marine (${data.fetchedAt})`;

  const baseMeta = {
    model: bmkgWind ? 'BMKG prakiraan-cuaca (angin) + OM-Marine arus' : 'GFS 10 m angin + OM-Marine arus',
    param: 'wind+cur',
    baserun_dipakai: baserunDipakai,
    sumber_ringkas: data.source,
  };

  const seriesSource: EnvSeries['source'] = bmkgWind ? 'bmkg-open' : 'openmeteo';

  const windSeries: EnvSeries = {
    lat: opts.lat,
    lon: opts.lon,
    source: seriesSource,
    samples: windSamples,
    meta: { ...baseMeta, jumlah_dtime: String(data.wind.times.length), jumlah_ok: String(windSamples.length) },
  };
  const curSeries: EnvSeries = {
    lat: opts.lat,
    lon: opts.lon,
    source: seriesSource,
    samples: curSamples,
    meta: { ...baseMeta, jumlah_dtime: String(data.current.times.length), jumlah_ok: String(curSamples.length) },
  };

  if (windSamples.length === 0 && curSamples.length === 0) {
    throw new Error('Data lingkungan tidak mengembalikan sampel terbaca untuk jendela waktu ini.');
  }

  const merged = mergeSeries(windSeries, curSeries);
  merged.source = seriesSource;
  merged.meta = { ...merged.meta, note: data.note };
  // buang ujung jangkauan yang masih NaN — sampler engine tidak NaN-aman
  merged.samples = merged.samples.filter(
    (s) => Number.isFinite(s.windU) && Number.isFinite(s.windV) && Number.isFinite(s.curU) && Number.isFinite(s.curV),
  );
  merged.meta.jumlah_dtime = String(merged.samples.length);
  merged.meta.jumlah_ok = String(merged.samples.length);
  if (merged.samples.length === 0) {
    throw new Error('Tidak ada jam yang mencakup angin DAN arus sekaligus.');
  }
  return { series: merged, warnings };
}
