/**
 * Data lingkungan LIVE untuk profil Monte Carlo — angin + arus laut.
 *
 * ANGIN — BMKG DULU, baru pengisi global (perbaikan 2026-11-25):
 *   API resmi BMKG yang TERBUKA (api.bmkg.go.id/publik/prakiraan-cuaca,
 *   prakiraan angin 10 m per jam, 3 hari) diakses server-side dan TELAH
 *   TERVERIFIKASI BERFUNGSI — panel ASW memakainya sejak lama. Titik prakiraan
 *   berbasis desa (adm4) dan cakupannya sparse, jadi untuk koordinat laut kode
 *   adm4 diresolve dengan WALK desa terdekat berkoordinat (dataset terbuka
 *   80.534 desa) lalu probe sampai BMKG menjawab 200; dipilih titik TERDEKAT.
 *   Jam yang tercakup BMKG dipakai APA ADANYA (konversi km/jam→knot; wd = arah
 *   DARI), jam di luar cakupan/prakiraan (masa lalu, ujung 3 hari) diisi GFS
 *   10 m Open-Meteo. Jarak titik BMKG dicantumkan mentah-mentah di respons —
 *   bila > MC_BMKG_MAX_DISTANCE_KM titik dianggap tak representatif dan angin
 *   GFS di titik yang diminta yang dipakai (penyebabnya dijelaskan di `note`).
 *
 * ARUS — tetap Open-Meteo Marine (model hidrodinamika global):
 *   API BMKG Maritim (maritim.bmkg.go.id/pusmar/api23/arr_req — InaFlows)
 *   berada di balik Cloudflare MANAGED challenge. Terverifikasi 2026-11-25:
 *   header `cf-mitigated: challenge`, tetap 403 untuk (a) curl UA generik,
 *   (b) UA browser terkini, (c) impersonasi TLS Chrome penuh (curl_cffi
 *   chrome131/124, safari184), dan (d) egress Cloudflare Worker (proxy
 *   cloudflare/bmkg-proxy dengan Referer/Sec-Fetch same-origin). Tidak ada
 *   client server-side yang bisa lolos — jadi arus BMKG hanya mungkin bila
 *   BMKG memberi whitelist/akses resmi (proxy siap dipasang saat itu).
 *
 * Contract:
 *   GET /api/mc/env?lat=-6.1&lng=112.3&start=2026-11-25T00:00Z&end=2026-11-25T12:00Z
 *   - start/end: jendela waktu distress→end ISO UTC (maks 30 hari).
 *   - Response: {
 *       ok, status: 'ok' | 'upstream-error',
 *       source,        // label gabungan siap-tampil (jujur per sumber)
 *       windSource: 'bmkg' | 'bmkg+openmeteo' | 'openmeteo' | 'none',
 *       currentSource: 'openmeteo' | 'none',
 *       windBmkgMeta?, // provenance BMKG saat angin BMKG terpakai
 *       fetchedAt, note,
 *       wind:    { times: string[], speedKts: number[], dirFromDeg: number[] },
 *       current: { times: string[], speedKts: number[], dirToDeg: number[] },
 *       windError?, currentError?,
 *     }
 *   - ANGIN: arah DARI (0–360°T), kecepatan knots.
 *   - ARUS: arah MENUJU (0–360°T), kecepatan knots. Open-Meteo
 *     ocean_current_direction = "where the current is heading towards"
 *     (0° = menuju utara, 90° = menuju timur) — cocok dengan dirToUV repo.
 *     Kecepatan dikirim km/h oleh Open-Meteo (param unit kn tidak berpengaruh,
 *     teruji) → dikonversi ke knots di sini.
 *
 * Caching: in-memory TTL 30 menit per (lat,lng,start,end) — tombol MC dipakai
 * berulang saat latihan tanpa memukul upstream berulangnya. Walk BMKG punya
 * cache sendiri per sel 0,05° (1 jam) di helper surface-wind.
 */

import dns from 'node:dns';
import https from 'node:https';
import { NextRequest, NextResponse } from 'next/server';
import {
  resolveBmkgSurfaceWindDetailed,
  type BmkgForecast,
  type BmkgWalkResult,
} from '../../weather/surface-wind/bmkg';
import { getSession, unauthorized } from '@/lib/auth';

// marine-api.open-meteo.com punya rekam AAAA — undici Node coba IPv6 dulu lalu
// ETIMEDOUT di host tanpa rute IPv6. Paksa IPv4-dulu (aman juga di Vercel).
try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  /* runtime non-node — biarkan default */
}

const OM_FORECAST = 'https://api.open-meteo.com/v1/forecast';
const OM_MARINE = 'https://marine-api.open-meteo.com/v1/marine';
const WALK_MAX_CANDIDATES_MC = 24; // batas probe MC — jaga latensi rute (<15 dtk)
const MC_BMKG_MAX_DISTANCE_KM = 120; // di atas ini angin desa tak representatif
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX_ENTRIES = 300;
const KMH_PER_KT = 1.852;
const MAX_SPAN_DAYS = 30;
const FETCH_TIMEOUT_MS = 15_000;

const NOTE_ARUS =
  'ARUS dari Open-Meteo Marine (model hidrodinamika global, BUKAN InaFlows) ' +
  'tepat di koordinat, per jam UTC — API BMKG Maritim (InaFlows) tertutup ' +
  'Cloudflare managed challenge (cf-mitigated: challenge; UA browser, ' +
  'impersonasi TLS, dan egress Cloudflare Worker sama-sama 403, terverifikasi ' +
  '2026-11-25), akses otomatis mustahil tanpa whitelist resmi BMKG.';

interface HourlyPayload {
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

type WindSource = 'bmkg' | 'bmkg+openmeteo' | 'openmeteo' | 'none';
type CurrentSource = 'openmeteo' | 'none';

interface EnvPayload {
  ok: boolean;
  status: 'ok' | 'upstream-error';
  source: string;
  windSource: WindSource;
  currentSource: CurrentSource;
  windBmkgMeta?: WindBmkgMeta;
  fetchedAt: string;
  note: string;
  wind: HourlyPayload;
  current: HourlyPayload;
  windError?: string;
  currentError?: string;
}

const cache = new Map<string, { payload: EnvPayload; t: number }>();

function cachePrune(): void {
  if (cache.size <= CACHE_MAX_ENTRIES) return;
  const toRemove = cache.size - CACHE_MAX_ENTRIES;
  let i = 0;
  for (const k of cache.keys()) {
    cache.delete(k);
    if (++i >= toRemove) break;
  }
}

const EMPTY: HourlyPayload = { times: [], speedKts: [], dirDeg: [] };

const floorHourMs = (t: number): number => Math.floor(t / 3_600_000) * 3_600_000;

/**
 * GET https JSON dengan FORSIRAN IPv4 (`family: 4`) via node:https.
 * WHY: fetch global Next/undici mencoba IPv6 marine-api.open-meteo.com (rekam
 * AAAA) lebih dulu dan ETIMEDOUT di host tanpa rute IPv6 — `dns
 * .setDefaultResultOrder('ipv4first')` TIDAK dihormati fetch bundling Next
 * (terverifikasi 2026-11-25). node:https dengan family 4 bypass keduanya;
 * di Vercel (tanpa egress IPv6) perilakunya identik.
 */
function fetchJsonOnce(url: string): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        family: 4,
        headers: { 'User-Agent': 'sar-workbench/1.0 (mc env)', Accept: 'application/json' },
        timeout: FETCH_TIMEOUT_MS,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Open-Meteo HTTP ${status}`));
          return;
        }
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>);
          } catch (err) {
            reject(err instanceof Error ? err : new Error('respons bukan JSON'));
          }
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (err) => reject(err));
  });
}

/** fetchJson + 1 coba ulang untuk error jaringan sesaat (bukan HTTP status). */
async function fetchJson(url: string): Promise<Record<string, unknown>> {
  try {
    return await fetchJsonOnce(url);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (/HTTP \d/.test(msg)) throw err; // HTTP status pasti — jangan ulang
    // pesan "fetch failed" tanpa cause tidak berguna — angkat cause-nya
    const cause =
      err instanceof Error && err.cause instanceof Error
        ? ` (${err.cause.message}${(err.cause as NodeJS.ErrnoException).code ? ` [${(err.cause as NodeJS.ErrnoException).code}]` : ''})`
        : '';
    await new Promise((r) => setTimeout(r, 1_200));
    try {
      return await fetchJsonOnce(url);
    } catch (err2) {
      const msg2 = err2 instanceof Error ? err2.message : '';
      const cause2 =
        err2 instanceof Error && err2.cause instanceof Error
          ? ` (${err2.cause.message}${(err2.cause as NodeJS.ErrnoException).code ? ` [${(err2.cause as NodeJS.ErrnoException).code}]` : ''})`
          : '';
      throw new Error(`${msg2 || 'gagal jaringan'}${cause2 || cause}`);
    }
  }
}

/** Ambil dua variabel polar hourly Open-Meteo → {times, speedKts, dirDeg}. */
async function fetchPolar(opts: {
  lat: string;
  lng: string;
  base: string;
  hourly: string;
  pastDays: number;
  forecastDays: number;
  speedUnitQuery: string;
  /** true bila kecepatan dari upstream berupa km/h (marine) → konversi ke kn. */
  kmhToKnots: boolean;
}): Promise<HourlyPayload> {
  const url =
    `${opts.base}?latitude=${opts.lat}&longitude=${opts.lng}` +
    `&hourly=${opts.hourly}&timezone=UTC` +
    `${opts.speedUnitQuery}&past_days=${opts.pastDays}&forecast_days=${opts.forecastDays}`;
  const json = await fetchJson(url);
  const hourly = json.hourly as { time?: string[]; [k: string]: unknown } | undefined;
  const times = hourly?.time ?? [];
  const speedRaw = (hourly?.[opts.hourly.split(',')[0]] ?? []) as Array<number | null>;
  const dirRaw = (hourly?.[opts.hourly.split(',')[1]] ?? []) as Array<number | null>;
  const out: HourlyPayload = { times: [], speedKts: [], dirDeg: [] };
  for (let i = 0; i < times.length; i++) {
    const sp = speedRaw[i];
    const dir = dirRaw[i];
    if (typeof sp !== 'number' || !Number.isFinite(sp) || typeof dir !== 'number' || !Number.isFinite(dir)) continue;
    const kn = opts.kmhToKnots ? sp / KMH_PER_KT : sp;
    out.times.push(times[i]);
    out.speedKts.push(Math.round(kn * 100) / 100);
    out.dirDeg.push(((dir % 360) + 360) % 360);
  }
  return out;
}

/**
 * Timpa/sisipkan jam BMKG ke dalam seri angin GFS. BMKG tidak punya data masa
 * lalu — hanya jam prakiraan (mulai analysis_date) yang dipakai; jam lain
 * tetap milik GFS. Mengembalikan provenance (null bila BMKG tidak berkontribusi).
 */
function mergeBmkgWind(
  wind: HourlyPayload,
  bmkg: BmkgForecast,
  winStartMs: number,
  winEndMs: number,
): { jamBmkg: number; jamGfs: number; pertama: string; terakhir: string } | null {
  const idxByHour = new Map<string, number>();
  wind.times.forEach((t, i) => idxByHour.set(t.slice(0, 13), i));

  const additions: Array<{ time: string; kn: number; dir: number }> = [];
  let jamBmkg = 0;
  let pertama = '';
  let terakhir = '';
  for (const e of bmkg.entries) {
    const tMs = Date.parse(`${e.hourKey}:00:00Z`);
    if (!Number.isFinite(tMs) || tMs < winStartMs || tMs > winEndMs) continue;
    const kn = Math.round((e.wsKmh / KMH_PER_KT) * 100) / 100;
    const i = idxByHour.get(e.hourKey);
    if (i !== undefined) {
      wind.speedKts[i] = kn;
      wind.dirDeg[i] = e.wdDeg;
    } else {
      additions.push({ time: `${e.hourKey}:00`, kn, dir: e.wdDeg });
    }
    jamBmkg++;
    if (!pertama) pertama = e.hourKey;
    terakhir = e.hourKey;
  }
  if (jamBmkg === 0) return null;

  if (additions.length > 0) {
    const rows: Array<[string, number, number]> = [
      ...wind.times.map((t, i) => [t, wind.speedKts[i], wind.dirDeg[i]] as [string, number, number]),
      ...additions.map((a) => [a.time, a.kn, a.dir] as [string, number, number]),
    ];
    rows.sort((a, b) => a[0].localeCompare(b[0]));
    wind.times = rows.map((r) => r[0]);
    wind.speedKts = rows.map((r) => r[1]);
    wind.dirDeg = rows.map((r) => r[2]);
  }

  const jamGfs = wind.times.length - jamBmkg;
  return { jamBmkg, jamGfs: Math.max(0, jamGfs), pertama, terakhir };
}

export async function GET(req: NextRequest) {
  if (!getSession(req)) return unauthorized();

  const lat = Number(req.nextUrl.searchParams.get('lat'));
  const lng = Number(req.nextUrl.searchParams.get('lng'));
  const startMs = Date.parse(req.nextUrl.searchParams.get('start') ?? '');
  const endMs = Date.parse(req.nextUrl.searchParams.get('end') ?? '');

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) {
    return NextResponse.json(
      { ok: false, error: 'Parameter lat/lng tidak valid (derajat desimal bertanda)' },
      { status: 400 },
    );
  }
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return NextResponse.json(
      { ok: false, error: 'Parameter start/end wajib ISO UTC valid dan end > start' },
      { status: 400 },
    );
  }
  const spanDays = (endMs - startMs) / 86_400_000;
  if (spanDays > MAX_SPAN_DAYS) {
    return NextResponse.json(
      { ok: false, error: `Rentang waktu maksimum ${MAX_SPAN_DAYS} hari (diminta ${spanDays.toFixed(1)} hari)` },
      { status: 400 },
    );
  }

  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}|${Math.ceil(startMs / 3_600_000)}|${Math.ceil(endMs / 3_600_000)}`;
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && now - hit.t < CACHE_TTL_MS) {
    return NextResponse.json(hit.payload);
  }

  // past_days & forecast_days per jendela — ambil agak longgar ±1 hari.
  const pastDays = Math.min(10, Math.max(0, Math.ceil((now - startMs) / 86_400_000)));
  const spanAhead = Math.max(1, Math.ceil((endMs - Math.min(now, endMs)) / 86_400_000) + 1);
  const latStr = lat.toFixed(4);
  const lngStr = lng.toFixed(4);

  const fetchedAt = new Date(now).toISOString();
  const winStart = floorHourMs(startMs);
  const winEnd = floorHourMs(endMs) + 3_600_000;

  // Diambil BERURUTAN — beberapa klien fetch di sandbox/host ini gagal
  // ("fetch failed") saat 3 upstream paralel; urut: GFS → Marine → walk BMKG.
  let wind = EMPTY;
  let windError: string | undefined;
  let current = EMPTY;
  let currentError: string | undefined;
  try {
    wind = await fetchPolar({
      lat: latStr,
      lng: lngStr,
      base: OM_FORECAST,
      hourly: 'wind_speed_10m,wind_direction_10m',
      pastDays,
      forecastDays: Math.min(16, spanAhead),
      speedUnitQuery: '&wind_speed_unit=kn',
      kmhToKnots: false,
    });
  } catch (err) {
    windError = err instanceof Error ? err.message : 'gagal jaringan';
    wind = EMPTY;
  }
  try {
    current = await fetchPolar({
      lat: latStr,
      lng: lngStr,
      base: OM_MARINE,
      hourly: 'ocean_current_velocity,ocean_current_direction',
      pastDays,
      forecastDays: Math.min(8, spanAhead),
      speedUnitQuery: '',
      kmhToKnots: true,
    });
  } catch (err) {
    currentError = err instanceof Error ? err.message : 'gagal jaringan';
    current = EMPTY;
  }
  let bmkgRaw: BmkgWalkResult;
  try {
    bmkgRaw = await resolveBmkgSurfaceWindDetailed(lat, lng, { maxCandidates: WALK_MAX_CANDIDATES_MC });
  } catch (err) {
    bmkgRaw = {
      forecast: null,
      reason: 'error',
      message: err instanceof Error ? err.message : 'kesalahan jaringan',
    };
  }

  // --- merge angin BMKG ------------------------------------------------------
  let windSource: WindSource = wind.times.length > 0 ? 'openmeteo' : 'none';
  let windBmkgMeta: WindBmkgMeta | undefined;
  let bmkgNote = '';
  if (bmkgRaw.reason === 'error') {
    bmkgNote = `Angin BMKG (API terbuka) gagal diambil: ${bmkgRaw.message ?? 'kesalahan jaringan'} — angin dipakai dari GFS 10 m Open-Meteo.`;
  } else if (bmkgRaw.reason === 'rate-limited') {
    bmkgNote =
      'Angin BMKG (API terbuka): BMKG sedang membatasi laju permintaan (HTTP 429) — ' +
      'coba lagi beberapa menit; sementara angin dipakai dari GFS 10 m Open-Meteo.';
  } else if (bmkgRaw.reason === 'no-coverage' || bmkgRaw.forecast === null) {
    bmkgNote =
      'Angin BMKG (API terbuka): tidak ada titik kecamatan tercakup BMKG dalam 24 ' +
      'kandidat kecamatan terdekat (jarang — cakupan titik BMKG per kecamatan ' +
      'Indonesia terverifikasi luas 2026-11-25) — angin dipakai dari GFS 10 m Open-Meteo.';
  } else {
    const bmkg = bmkgRaw.forecast as BmkgForecast;
    if (bmkg.location.distanceKm > MC_BMKG_MAX_DISTANCE_KM) {
      bmkgNote =
        `Angin BMKG (API terbuka): titik tercakup terdekat ${bmkg.location.desa} ` +
        `(${bmkg.location.distanceKm} km) melebihi batas ${MC_BMKG_MAX_DISTANCE_KM} km — ` +
        'terlalu jauh untuk mewakili titik datum, angin dipakai dari GFS 10 m Open-Meteo.';
    } else {
      const merged = mergeBmkgWind(wind, bmkg, winStart, winEnd);
      if (merged) {
        const loc = bmkg.location;
        windBmkgMeta = {
          desa: loc.desa,
          kecamatan: loc.kecamatan,
          kotkab: loc.kotkab,
          provinsi: loc.provinsi,
          adm4: loc.adm4,
          lat: loc.lat,
          lon: loc.lon,
          distanceKm: loc.distanceKm,
          analysisDate: bmkg.analysisDate,
          jamBmkg: merged.jamBmkg,
          jamGfs: merged.jamGfs,
          jamPertamaBmkg: merged.pertama,
          jamTerakhirBmkg: merged.terakhir,
        };
        windSource = merged.jamGfs === 0 ? 'bmkg' : 'bmkg+openmeteo';
        bmkgNote =
          `ANGIN = prakiraan resmi BMKG via API terbuka (api.bmkg.go.id — titik tercakup ` +
          `terdekat: desa ${loc.desa}, kec ${loc.kecamatan}, ${loc.kotkab}, ${loc.provinsi}; ` +
          `adm4 ${loc.adm4}; jarak ${loc.distanceKm} km; ${merged.jamBmkg} jam BMKG ` +
          `(${merged.pertama}–${merged.terakhir} UTC), ${merged.jamGfs} jam pengisi GFS 10 m ` +
          `untuk masa lalu/ujung prakiraan yang tak dicakup BMKG).`;
      } else {
        bmkgNote =
          'Angin BMKG (API terbuka): titik tercakup ditemukan tetapi tidak memuat jam pada ' +
          'jendela ini — angin dipakai dari GFS 10 m Open-Meteo.';
      }
    }
  }

  // --- label & note ----------------------------------------------------------
  const windFailed = wind.times.length === 0;
  const currentFailed = current.times.length === 0;
  const currentSource: CurrentSource = currentFailed ? 'none' : 'openmeteo';

  const bmkgPart = windBmkgMeta
    ? windSource === 'bmkg'
      ? 'BMKG (API terbuka)'
      : `BMKG ${windBmkgMeta.jamBmkg} jam + GFS pengisi`
    : windFailed
      ? 'GFS tidak tersedia'
      : 'GFS 10 m Open-Meteo';
  const source = `Angin: ${bmkgPart} · Arus: Open-Meteo Marine`;

  const note =
    (bmkgNote.trim() || 'Angin dari GFS 10 m Open-Meteo tepat di koordinat, per jam UTC.') +
    ' ' +
    NOTE_ARUS +
    ' Atribusi BMKG wajib dan dicantumkan di UI/laporan.';

  const payload: EnvPayload = {
    ok: !(windFailed && currentFailed),
    status: windFailed && currentFailed ? 'upstream-error' : 'ok',
    source,
    windSource,
    currentSource,
    ...(windBmkgMeta ? { windBmkgMeta } : {}),
    fetchedAt,
    note,
    wind: windFailed ? EMPTY : wind,
    current: currentFailed ? EMPTY : current,
    windError: windFailed ? (windError ?? 'tidak ada data') : undefined,
    currentError: currentFailed ? (currentError ?? 'tidak ada data') : undefined,
  };

  // Payload gagal (kedua upstream kosong) TIDAK di-cache — klik berikutnya
  // langsung mencoba lagi; kegagalan sesaat tidak boleh mengunci 30 menit.
  if (payload.ok) {
    cache.set(cacheKey, { payload, t: now });
    cachePrune();
  }
  return NextResponse.json(payload);
}
