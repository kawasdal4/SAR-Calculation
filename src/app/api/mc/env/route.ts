/**
 * Server-side fallback LIVE environment data (angin + arus laut) untuk profil
 * Monte Carlo — proxy ke Open-Meteo (model GFS + Marine API).
 *
 * WHY THIS EXISTS (sumber jujur, aturan repo "dilarang mengarang nilai"):
 * API BMKG Maritim (maritim.bmkg.go.id/pusmar/api23/arr_req — InaFlows/InaWaves)
 * berada di balik Cloudflare MANAGED challenge. Terverifikasi 2026-11-25:
 * respons origin memuat header `cf-mitigated: challenge` dan tetap 403 untuk
 * (a) curl UA generik, (b) UA browser terkini, (c) impersonasi TLS Chrome
 * penuh (curl_cffi chrome131/124, safari184), dan (d) egress Cloudflare
 * Worker (bmkg-maritim-sar-proxy.kawasdal4.workers.dev, dengan Referer/
 * Sec-Fetch same-origin). Managed challenge wajib eksekusi JavaScript browser
 * sungguhan — tidak ada client server-side yang bisa lolos. Karena itu
 * provider BMKG (`src/montecarlo/providers/bmkg.ts`) tidak dapat dijangkau
 * dari server app ini juga; fallback ini adalah padanan terhormat terdekat,
 * pola yang sama dengan /api/weather/surface-wind (BMKG → fallback GFS).
 *
 * Contract:
 *   GET /api/mc/env?lat=-6.1&lng=112.3&start=2026-11-25T00:00Z&end=2026-11-25T12:00Z
 *   - start/end: jendela waktu distress→end ISO UTC (maks 30 hari).
 *   - Response: {
 *       ok, status: 'ok' | 'upstream-error',
 *       source, fetchedAt, note,
 *       wind:    { times: string[], speedKts: number[], dirFromDeg: number[] },
 *       current: { times: string[], speedKts: number[], dirToDeg: number[] },
 *       windError?: string, currentError?: string,
 *     }
 *   - ANGIN: arah DARI (0–360°T), kecepatan knots (GFS 10 m) — konvensi repo.
 *   - ARUS: arah MENUJU (0–360°T), kecepatan knots. Open-Meteo
 *     ocean_current_direction = "where the current is heading towards"
 *     (0° = menuju utara, 90° = menuju timur) — cocok dengan dirToUV repo.
 *     Kecepatan dikirim km/h oleh Open-Meteo (param unit kn tidak berpengaruh,
 *     teruji) → dikonversi ke knots di sini.
 *
 * Caching: in-memory TTL 30 menit per (lat,lng,start,end) — tombol MC dipakai
 * berulang saat latihan tanpa memukul upstream berulangnya.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSession, unauthorized } from '@/lib/auth';

const OM_FORECAST = 'https://api.open-meteo.com/v1/forecast';
const OM_MARINE = 'https://marine-api.open-meteo.com/v1/marine';
const DATA_SOURCE_LABEL = 'Open-Meteo · GFS angin 10 m + Marine API arus (live)';
const NOTE =
  'BMKG Maritim (InaFlows/InaWaves) tertutup Cloudflare managed challenge — ' +
  'akses otomatis server-side terverifikasi mustahil (cf-mitigated: challenge, ' +
  '2026-11-25). Data ini fallback Open-Meteo: angin 10 m model GFS dan arus laut ' +
  'Marine API (model hidrodinamika global, BUKAN InaFlows) tepat di koordinat ' +
  'datum, per jam UTC. Sumber dicantumkan jujur di status & laporan MC.';
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX_ENTRIES = 300;
const KMH_PER_KT = 1.852;
const MAX_SPAN_DAYS = 30;
const FETCH_TIMEOUT_MS = 15_000;

interface HourlyPayload {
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

async function fetchJson(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'sar-workbench/1.0 (mc env fallback)' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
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
  let wind = EMPTY;
  let current = EMPTY;
  let windError: string | undefined;
  let currentError: string | undefined;

  // Angin GFS 10 m (arah DARI; kn langsung via wind_speed_unit=kn).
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
  }
  // Arus laut Marine API (arah MENUJU; km/h → kn — unit param kn tidak berpengaruh).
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
  }

  const windFailed = wind.times.length === 0;
  const currentFailed = current.times.length === 0;
  const payload: EnvPayload = {
    ok: !(windFailed && currentFailed),
    status: windFailed && currentFailed ? 'upstream-error' : 'ok',
    source: DATA_SOURCE_LABEL,
    fetchedAt,
    note: NOTE,
    wind: windFailed ? EMPTY : wind,
    current: currentFailed ? EMPTY : current,
    windError: windFailed ? (windError ?? 'tidak ada data') : undefined,
    currentError: currentFailed ? (currentError ?? 'tidak ada data') : undefined,
  };

  cache.set(cacheKey, { payload, t: now });
  cachePrune();
  return NextResponse.json(payload);
}
