/**
 * Server-side proxy for LIVE wind-aloft lookups used by the AusSAR AWA
 * worksheet ("Ambil Angin Ketinggian (Live)" button).
 *
 * WHY THIS EXISTS (source honesty, per GEMINI.md rule "dilarang mengarang nilai")
 * BMKG does publish wind-aloft products, but ONLY as streamline map images —
 * there is no open point-data API for winds aloft (verified 2026-11:
 * api.bmkg.go.id/publik/prakiraan-cuaca serves surface wind only and requires
 * an adm4 region code; the legacy DigitalForecast-*.json files return 404).
 * The nearest honest equivalent for point wind-aloft data is the global GFS
 * model served by Open-Meteo (no API key, wind at exact lat/lng per pressure
 * level). The app already uses Open-Meteo live data in WeatherPanel, always
 * with the source labeled. This route keeps that contract: every response
 * names its true source and valid time, and the UI shows the same.
 *
 * Contract:
 *   GET /api/weather/wind-aloft?lat=-6.0&lng=105.5&levels=0,3000,6000
 *   - levels: altitude of observation in FEET (AWA kolom 1, aturan repo:
 *     ketinggian feet, kecepatan knots, arah angin DARI).
 *   - Response: {
 *       ok, status: 'ok' | 'upstream-error',
 *       source, fetchedAt, validTime,
 *       levels: [{ levelFt, pressureHpa|null, approxAltitudeFt, dirFromDeg, speedKts }],
 *       missingLevels: number[] (requested levels the model could not provide),
 *       note: string (BMKG disclosure, Bahasa Indonesia),
 *     }
 *   - Wind direction is FROM (0-360°T), speed in knots — konvensi ANGIN repo.
 *
 * Caching: in-memory TTL cache 30 menit (data model per jam; tombol dipakai
 * berulang saat latihan) — requests identik tidak memukul upstream.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSession, unauthorized } from '@/lib/auth';

const UPSTREAM_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const DATA_SOURCE_LABEL = 'Open-Meteo · model GFS (live)';
const BMKG_NOTE =
  'API terbuka BMKG belum menyediakan data angin ketinggian dalam bentuk data titik ' +
  '(produk "Prakiraan Angin Lapisan" BMKG hanya peta streamline). Data live diambil ' +
  'dari model global GFS via Open-Meteo pada koordinat worksheet ADW A.2; sumber dan ' +
  'waktu valid dicantumkan di kolom Forecast source / Forecast valid time.';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 menit
const CACHE_MAX_ENTRIES = 500;
const MAX_LEVELS = 32;

// Level tekanan yang disediakan Open-Meteo (hPa).
const PRESSURE_LEVELS_HPA = [1000, 975, 950, 925, 900, 850, 800, 750, 700, 650, 600, 550, 500, 450, 400, 350, 300, 250, 200];

interface LevelResult {
  levelFt: number;
  pressureHpa: number | null;
  approxAltitudeFt: number | null;
  dirFromDeg: number;
  speedKts: number;
}

interface CacheEntry {
  payload: {
    ok: boolean;
    status: 'ok' | 'upstream-error';
    source: string;
    fetchedAt: string;
    validTime: string;
    levels: LevelResult[];
    missingLevels: number[];
    note: string;
    error?: string;
  };
  t: number;
}

const cache = new Map<string, CacheEntry>();

function cachePrune(): void {
  if (cache.size <= CACHE_MAX_ENTRIES) return;
  const toRemove = cache.size - CACHE_MAX_ENTRIES;
  let i = 0;
  for (const k of cache.keys()) {
    cache.delete(k);
    if (++i >= toRemove) break;
  }
}

/** Tinggi (ft) setara sebuah level tekanan menurut atmosfer standar ISA. */
function pressureToAltitudeFt(hPa: number): number {
  const meters = 44307.694 * (1 - Math.pow(hPa / 1013.25, 0.190284));
  return meters * 3.28084;
}

/** Level tekanan terdekat untuk sebuah ketinggian permintaan (ft). */
function nearestPressureLevel(altFt: number): number {
  let best = PRESSURE_LEVELS_HPA[0];
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const hPa of PRESSURE_LEVELS_HPA) {
    const diff = Math.abs(pressureToAltitudeFt(hPa) - altFt);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = hPa;
    }
  }
  return best;
}

export async function GET(req: NextRequest) {
  if (!getSession(req)) return unauthorized();

  const lat = Number(req.nextUrl.searchParams.get('lat'));
  const lng = Number(req.nextUrl.searchParams.get('lng'));
  const rawLevels = (req.nextUrl.searchParams.get('levels') ?? '')
    .split(',')
    .map((v) => Number.parseInt(v.trim(), 10))
    .filter((v) => Number.isFinite(v) && v >= 0 && v <= 60000);

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) {
    return NextResponse.json(
      { ok: false, error: 'Parameter lat/lng tidak valid (derajat desimal bertanda)' },
      { status: 400 },
    );
  }
  const levels = Array.from(new Set(rawLevels)).sort((a, b) => a - b).slice(0, MAX_LEVELS);
  if (levels.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'Parameter "levels" wajib diisi (daftar ketinggian feet, pisah koma)' },
      { status: 400 },
    );
  }

  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}|${levels.join(',')}`;
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && now - hit.t < CACHE_TTL_MS) {
    return NextResponse.json(hit.payload);
  }

  // Peta level ft → level upstream. 0 ft = angin permukaan 10 m;
  // level lain = level tekanan terdekat menurut tinggi ISA.
  const ftToPressure = new Map<number, number>();
  for (const levelFt of levels) {
    if (levelFt > 0) ftToPressure.set(levelFt, nearestPressureLevel(levelFt));
  }
  const pressureSet = Array.from(new Set(ftToPressure.values())).sort((a, b) => b - a);
  const hourlyVars = ['wind_speed_10m', 'wind_direction_10m'];
  for (const hPa of pressureSet) {
    hourlyVars.push(`wind_speed_${hPa}hPa`, `wind_direction_${hPa}hPa`);
  }

  const url =
    `${UPSTREAM_ENDPOINT}?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
    `&hourly=${hourlyVars.join(',')}&wind_speed_unit=kn&timezone=UTC&forecast_days=2`;

  let payload: CacheEntry['payload'];
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'sar-workbench/1.0 (awa wind-aloft proxy)' },
      signal: AbortSignal.timeout(15_000),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`upstream ${res.status}`);
    const json = (await res.json()) as {
      hourly?: Record<string, Array<number | null> | string[]>;
    };
    const hourly = json.hourly ?? {};
    const times = (hourly.time as string[] | undefined) ?? [];

    // Jam UTC berjalan — model per jam, ambil indeks jam sekarang (atau terdekat).
    const currentHourIso = new Date(Math.floor(now / 3_600_000) * 3_600_000).toISOString().slice(0, 13);
    let idx = times.findIndex((t) => t.slice(0, 13) === currentHourIso);
    if (idx < 0 && times.length > 0) {
      const target = Date.now();
      let bestDiff = Number.POSITIVE_INFINITY;
      for (let i = 0; i < times.length; i++) {
        const diff = Math.abs(new Date(times[i] + ':00Z').getTime() - target);
        if (diff < bestDiff) {
          bestDiff = diff;
          idx = i;
        }
      }
    }

    const num = (name: string): number | null => {
      const arr = hourly[name] as Array<number | null> | undefined;
      if (!arr || idx < 0 || idx >= arr.length) return null;
      const v = arr[idx];
      return typeof v === 'number' && Number.isFinite(v) ? v : null;
    };

    const outLevels: LevelResult[] = [];
    const missingLevels: number[] = [];
    for (const levelFt of levels) {
      const dir = levelFt === 0 ? num('wind_direction_10m') : num(`wind_direction_${ftToPressure.get(levelFt)}hPa`);
      const speed = levelFt === 0 ? num('wind_speed_10m') : num(`wind_speed_${ftToPressure.get(levelFt)}hPa`);
      if (dir === null || speed === null) {
        missingLevels.push(levelFt);
        continue;
      }
      const hPa = levelFt === 0 ? null : ftToPressure.get(levelFt) ?? null;
      outLevels.push({
        levelFt,
        pressureHpa: hPa,
        approxAltitudeFt: hPa === null ? 0 : Math.round(pressureToAltitudeFt(hPa)),
        dirFromDeg: Math.round(dir),
        speedKts: Math.round(speed * 10) / 10,
      });
    }

    payload = {
      ok: true,
      status: 'ok',
      source: DATA_SOURCE_LABEL,
      fetchedAt: new Date(now).toISOString(),
      validTime: idx >= 0 && times[idx] ? `${times[idx]}Z` : '',
      levels: outLevels,
      missingLevels,
      note: BMKG_NOTE,
    };
  } catch (err) {
    payload = {
      ok: true,
      status: 'upstream-error',
      source: DATA_SOURCE_LABEL,
      fetchedAt: new Date(now).toISOString(),
      validTime: '',
      levels: [],
      missingLevels: levels,
      note: BMKG_NOTE,
      error: err instanceof Error ? err.message : 'upstream gagal',
    };
  }

  cache.set(cacheKey, { payload, t: now });
  cachePrune();
  return NextResponse.json(payload);
}
