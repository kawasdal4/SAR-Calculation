/**
 * Server-side proxy for LIVE surface (10 m) wind lookups used by the AusSAR
 * ASW worksheet ("Ambil Angin Permukaan (Live)" button).
 *
 * Sumber data (kejujuran sumber, aturan GEMINI.md §3):
 * 1. BMKG — API terbuka api.bmkg.go.id/publik/prakiraan-cuaca menyediakan
 *    angin permukaan 10 m per jam (wd_deg arah DARI, ws km/jam) untuk kode
 *    desa/kelurahan adm4, cakupan 3 hari ke depan sejak analisis. Karena
 *    endpoint hanya menerima kode adm4 (bukan lat/lon) dan hanya menjangkau
 *    daratan, kode adm4 diresolve dari koordinat ADW B.14 via dataset wilayah
 *    berkoordinat terbuka (lihat ./bmkg.ts). Dipakai HANYA bila SEMUA waktu
 *    yang diminta tercakup prakiraan BMKG — agar satu lembar ASW tidak
 *    mencampur dua sumber berbeda dalam satu perhitungan.
 * 2. Fallback — model global GFS via Open-Meteo (angin 10 m di titik koordinat
 *    persis, per jam, mencakup masa lalu hari ini s.d. +16 hari), dipakai bila
 *    BMKG tidak tersedia / tidak mencakup rentang waktu distress→datum
 *    (contoh: waktu di masa lalu atau titik laut jauh dari desa). Sumber
 *    tetap dicatat jujur dan ditampilkan di UI.
 *
 * Contract:
 *   GET /api/weather/surface-wind?lat=-6.0&lng=105.5&times=2026-11-25T06:00Z,2026-11-25T12:00Z
 *   - times: Time of observation tiap baris ASW (ISO UTC, maks 40).
 *   - Response: {
 *       ok, status: 'ok' | 'upstream-error',
 *       sourceKind: 'bmkg' | 'gfs', source, fetchedAt, validTime,
 *       location: { adm4, desa, kecamatan, kotkab, provinsi, lat, lon, distanceKm } | null,
 *       times: [{ time, dirFromDeg, speedKts }],
 *       missingTimes: string[],
 *       note: string (keterangan sumber, Bahasa Indonesia),
 *       error?: string,
 *     }
 *   - Konvensi ANGIN repo: arah DARI (0–360°T), kecepatan knots.
 *
 * Caching: in-memory TTL 30 menit per (koordinat, daftar jam) — tombol dipakai
 * berulang saat latihan tanpa memukul upstream berulangnya.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSession, unauthorized } from '@/lib/auth';
import {
  pickBmkgHour,
  resolveBmkgSurfaceWind,
  type BmkgLocation,
} from './bmkg';

const GFS_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const GFS_SOURCE_LABEL = 'Open-Meteo · model GFS angin 10 m (live)';
const BMKG_SOURCE_LABEL = 'BMKG · Prakiraan Cuaca Terbuka (live)';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 menit
const CACHE_MAX_ENTRIES = 500;
const MAX_TIMES = 40;
const KMH_PER_KT = 1.852;

const BMKG_NOTE =
  'Angin permukaan 10 m dari BMKG (Prakiraan Cuaca Terbuka api.bmkg.go.id, per jam, ' +
  'wd = arah DARI) pada desa/kelurahan terdekat dari koordinat ADW B.14; atribusi ' +
  'sumber BMKG wajib dan dicantumkan pada status worksheet.';
const GFS_NOTE =
  'API terbuka BMKG menyediakan angin permukaan hanya per kode desa (adm4) daratan ' +
  'dengan cakupan 3 hari ke depan sejak analisis. Permintaan ini tidak tercakup ' +
  '(waktu distress→datum di masa lalu / di luar jangkauan, atau titik laut jauh dari ' +
  'desa), sehingga dipakai model global GFS angin 10 m via Open-Meteo tepat di ' +
  'koordinat ADW B.14 — sumber dan valid time dicatat jujur di worksheet.';

interface TimeResult {
  time: string;
  dirFromDeg: number;
  speedKts: number;
}

interface CacheEntry {
  payload: SurfaceWindPayload;
  t: number;
}

interface SurfaceWindPayload {
  ok: boolean;
  status: 'ok' | 'upstream-error';
  sourceKind: 'bmkg' | 'gfs';
  source: string;
  fetchedAt: string;
  validTime: string;
  location: BmkgLocation | null;
  times: TimeResult[];
  missingTimes: string[];
  note: string;
  error?: string;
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

/** ISO UTC pendek "YYYY-MM-DDTHH:MMZ" → kunci jam "YYYY-MM-DDTHH". */
function toHourKey(iso: string): string | null {
  const ms = Date.parse(iso.length === 17 ? iso : `${iso.slice(0, 16)}Z`);
  if (!Number.isFinite(ms)) return null;
  // Bulatkan ke jam terdekat (soal bisa memuat menit, model per jam).
  return new Date(Math.round(ms / 3_600_000) * 3_600_000).toISOString().slice(0, 13);
}

function hourKeyToTime(hourKey: string): string {
  return `${hourKey}:00Z`;
}

async function fetchGfs(
  lat: number,
  lng: number,
  hourKeys: string[],
): Promise<Map<string, { dir: number; speed: number }>> {
  const now = Date.now();
  const parsed = hourKeys.map((k) => Date.parse(`${k}:00:00Z`));
  const minMs = Math.min(...parsed);
  const maxMs = Math.max(...parsed);
  const pastDays = Math.min(10, Math.max(0, Math.ceil((now - minMs) / 86_400_000)));
  const forecastDays = Math.min(16, Math.max(1, Math.ceil((maxMs - now) / 86_400_000) + 1));

  const url =
    `${GFS_ENDPOINT}?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
    `&hourly=wind_speed_10m,wind_direction_10m&wind_speed_unit=kn&timezone=UTC` +
    `&past_days=${pastDays}&forecast_days=${forecastDays}`;

  const res = await fetch(url, {
    headers: { 'User-Agent': 'sar-workbench/1.0 (asw surface wind proxy)' },
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`upstream GFS ${res.status}`);
  const json = (await res.json()) as {
    hourly?: { time?: string[]; wind_speed_10m?: Array<number | null>; wind_direction_10m?: Array<number | null> };
  };
  const times = json.hourly?.time ?? [];
  const speeds = json.hourly?.wind_speed_10m ?? [];
  const dirs = json.hourly?.wind_direction_10m ?? [];
  const out = new Map<string, { dir: number; speed: number }>();
  for (let i = 0; i < times.length; i++) {
    const speed = speeds[i];
    const dir = dirs[i];
    if (typeof speed !== 'number' || typeof dir !== 'number' || !Number.isFinite(speed) || !Number.isFinite(dir)) {
      continue;
    }
    out.set(times[i].slice(0, 13), { dir, speed });
  }
  return out;
}

export async function GET(req: NextRequest) {
  if (!getSession(req)) return unauthorized();

  const lat = Number(req.nextUrl.searchParams.get('lat'));
  const lng = Number(req.nextUrl.searchParams.get('lng'));
  const rawTimes = (req.nextUrl.searchParams.get('times') ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) {
    return NextResponse.json(
      { ok: false, error: 'Parameter lat/lng tidak valid (derajat desimal bertanda)' },
      { status: 400 },
    );
  }
  const hourKeys = Array.from(new Set(rawTimes.map(toHourKey).filter((k): k is string => !!k)))
    .sort()
    .slice(0, MAX_TIMES);
  if (hourKeys.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'Parameter "times" wajib diisi (daftar waktu ISO UTC, pisah koma)' },
      { status: 400 },
    );
  }

  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}|${hourKeys.join(',')}`;
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && now - hit.t < CACHE_TTL_MS) {
    return NextResponse.json(hit.payload);
  }

  const fetchedAt = new Date(now).toISOString();
  let payload: SurfaceWindPayload;

  // ── Upstream 1: BMKG Prakiraan Cuaca Terbuka (walk desa adm4 terdekat) ─
  try {
    const forecast = await resolveBmkgSurfaceWind(lat, lng);
    if (forecast === null) {
      throw new Error(
        'BMKG tidak mencakup titik koordinat ini (tidak ada desa tercakup dalam jangkauan pencarian)',
      );
    }
    const loc = forecast.location;
    const results: TimeResult[] = [];
    const missing: string[] = [];
    for (const key of hourKeys) {
      const e = pickBmkgHour(forecast, key);
      if (!e) {
        missing.push(hourKeyToTime(key));
        continue;
      }
      results.push({
        time: hourKeyToTime(key),
        dirFromDeg: Math.round(e.wdDeg),
        speedKts: Math.round((e.wsKmh / KMH_PER_KT) * 10) / 10,
      });
    }
    if (missing.length === 0) {
      payload = {
        ok: true,
        status: 'ok',
        sourceKind: 'bmkg',
        source: BMKG_SOURCE_LABEL,
        fetchedAt,
        validTime: forecast.analysisDate,
        location: loc,
        times: results,
        missingTimes: [],
        note: BMKG_NOTE,
      };
    } else {
      // BMKG tidak mencakup semua waktu → fallback GFS untuk SELURUH baris
      // agar satu lembar ASW konsisten satu sumber.
      throw new Error(
        `cakupan BMKG tidak mencakup ${missing.length} dari ${hourKeys.length} waktu permintaan`,
      );
    }
  } catch (bmkgErr) {
    // ── Upstream 2: fallback GFS via Open-Meteo ──────────────────────────
    try {
      const byHour = await fetchGfs(lat, lng, hourKeys);
      const results: TimeResult[] = [];
      const missing: string[] = [];
      for (const key of hourKeys) {
        const e = byHour.get(key);
        if (!e) {
          missing.push(hourKeyToTime(key));
          continue;
        }
        results.push({
          time: hourKeyToTime(key),
          dirFromDeg: Math.round(((e.dir % 360) + 360) % 360),
          speedKts: Math.round(e.speed * 10) / 10,
        });
      }
      const gfsFailed = results.length === 0;
      payload = {
        ok: true,
        status: gfsFailed ? 'upstream-error' : 'ok',
        sourceKind: 'gfs',
        source: GFS_SOURCE_LABEL,
        fetchedAt,
        validTime: '',
        location: null,
        times: results,
        missingTimes: missing,
        note: gfsFailed
          ? `${GFS_NOTE} (${bmkgErr instanceof Error ? bmkgErr.message : 'BMKG tidak tersedia'})`
          : GFS_NOTE,
        error: gfsFailed
          ? `GFS juga tidak menyediakan waktu yang diminta — ${
              bmkgErr instanceof Error ? bmkgErr.message : 'BMKG tidak tersedia'
            }`
          : undefined,
      };
    } catch (gfsErr) {
      payload = {
        ok: true,
        status: 'upstream-error',
        sourceKind: 'gfs',
        source: GFS_SOURCE_LABEL,
        fetchedAt,
        validTime: '',
        location: null,
        times: [],
        missingTimes: hourKeys.map(hourKeyToTime),
        note: GFS_NOTE,
        error:
          gfsErr instanceof Error
            ? `GFS gagal: ${gfsErr.message}; BMKG: ${
                bmkgErr instanceof Error ? bmkgErr.message : 'tidak tersedia'
              }`
            : 'layanan data angin tidak merespons',
      };
    }
  }

  cache.set(cacheKey, { payload, t: now });
  cachePrune();
  return NextResponse.json(payload);
}
