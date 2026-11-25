/**
 * Server-side proxy for LIVE MET visibility lookups used by the AusSAR
 * Worksheet 2 & Worksheet 3 "Ambil MET Visibility (Live)" buttons.
 *
 * Sumber (kejujuran sumber, aturan GEMINI.md §3):
 * 1. BMKG — field `vs` (jarak pandang, km) pada API Prakiraan Cuaca Terbuka
 *    per jam; dicoba lebih dulu via walk kode adm4 terdekat (lihat
 *    ../surface-wind/bmkg.ts). Tidak semua titik BMKG mengisi `vs`.
 * 2. Fallback — parameter `visibility` model global GFS via Open-Meteo
 *    (meter, di permukaan). Model cuaca global hanya menyediakan visibility
 *    PERMUKAAN — tidak ada visibilitas pada ketinggian 500–2000 ft. Karena
 *    itu nilai yang sama dipakai untuk kolom ketinggian mana pun yang
 *    dipilih planner, dan hal itu dinyatakan jujur di note/status UI.
 *
 * Contract:
 *   GET /api/weather/visibility?lat=&lng=&time=2026-11-25T12:00Z&heightFt=1000
 *   - time ISO UTC (waktu permintaan worksheet); heightFt dicatat di note.
 *   - Response: {
 *       ok, status: 'ok' | 'upstream-error',
 *       sourceKind: 'bmkg' | 'gfs', source, fetchedAt, validTime, time,
 *       visibilityKm, location?, note, error?,
 *     }
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSession, unauthorized } from '@/lib/auth';
import { pickBmkgHour, resolveBmkgSurfaceWind, type BmkgLocation } from '../surface-wind/bmkg';

const GFS_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const GFS_SOURCE_LABEL = 'Open-Meteo · model GFS visibility (live)';
const BMKG_SOURCE_LABEL = 'BMKG · Prakiraan Cuaca Terbuka (live)';
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;

const BMKG_NOTE =
  'Jarak pandang (visibility) dari BMKG Prakiraan Cuaca Terbuka pada desa/kelurahan ' +
  'terdekat dari koordinat area cari; atribusi BMKG wajib dan dicantumkan di UI.';
const GFS_NOTE =
  'BMKG tidak menyediakan visibility titik untuk lokasi/waktu ini, sehingga dipakai ' +
  'model global GFS via Open-Meteo. Catatan jujur: model cuaca global hanya menyediakan ' +
  'visibility PERMUKAAN (bukan pada ketinggian 500–2000 ft) — nilai sama untuk kolom ' +
  'ketinggian mana pun yang dipilih; sumber tercatat pada status worksheet.';

interface CacheEntry {
  payload: VisibilityPayload;
  t: number;
}

interface VisibilityPayload {
  ok: boolean;
  status: 'ok' | 'upstream-error';
  sourceKind: 'bmkg' | 'gfs';
  source: string;
  fetchedAt: string;
  validTime: string;
  time: string;
  visibilityKm: number | null;
  location: BmkgLocation | null;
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

function roundKm(metersOrKm: number, isMeters: boolean): number {
  const km = isMeters ? metersOrKm / 1000 : metersOrKm;
  return Math.round(km * 10) / 10;
}

export async function GET(req: NextRequest) {
  if (!getSession(req)) return unauthorized();

  const lat = Number(req.nextUrl.searchParams.get('lat'));
  const lng = Number(req.nextUrl.searchParams.get('lng'));
  const rawTime = req.nextUrl.searchParams.get('time') ?? '';
  const heightFt = Number(req.nextUrl.searchParams.get('heightFt')) || 0;

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) {
    return NextResponse.json(
      { ok: false, error: 'Parameter lat/lng tidak valid (derajat desimal bertanda)' },
      { status: 400 },
    );
  }
  const parsedTime = rawTime ? Date.parse(rawTime.length === 17 ? rawTime : `${rawTime.slice(0, 16)}Z`) : Number.NaN;
  const targetMs = Number.isFinite(parsedTime) ? parsedTime : Date.now();
  const targetKey = new Date(Math.round(targetMs / 3_600_000) * 3_600_000).toISOString().slice(0, 13);
  const timeIso = `${new Date(targetMs).toISOString().slice(0, 16)}Z`;

  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}|${targetKey}`;
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && now - hit.t < CACHE_TTL_MS) {
    return NextResponse.json(hit.payload);
  }

  const heightNote = heightFt > 0 ? ` Ketinggian dipilih planner: ${heightFt} ft (nilai visibility model = permukaan).` : '';
  let payload: VisibilityPayload;

  // ── Upstream 1: BMKG (field vs, km) via walk adm4 terdekat ────────────
  try {
    const forecast = await resolveBmkgSurfaceWind(lat, lng);
    if (forecast === null) {
      throw new Error('BMKG tidak mencakup titik koordinat ini');
    }
    const entry = pickBmkgHour(forecast, targetKey);
    if (!entry || entry.vsKm === null) {
      throw new Error('BMKG tidak mengisi field visibility pada titik/jam ini');
    }
    payload = {
      ok: true,
      status: 'ok',
      sourceKind: 'bmkg',
      source: BMKG_SOURCE_LABEL,
      fetchedAt: new Date(now).toISOString(),
      validTime: forecast.analysisDate,
      time: timeIso,
      visibilityKm: roundKm(entry.vsKm, false),
      location: forecast.location,
      note: BMKG_NOTE + heightNote,
    };
  } catch (bmkgErr) {
    // ── Upstream 2: fallback GFS visibility (meter → km) ─────────────────
    try {
      const url =
        `${GFS_ENDPOINT}?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
        `&hourly=visibility&timezone=UTC&past_days=1&forecast_days=3`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'sar-workbench/1.0 (visibility proxy)' },
        signal: AbortSignal.timeout(15_000),
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`upstream GFS ${res.status}`);
      const json = (await res.json()) as {
        hourly?: { time?: string[]; visibility?: Array<number | null> };
      };
      const times = json.hourly?.time ?? [];
      const vis = json.hourly?.visibility ?? [];
      let idx = times.findIndex((t) => t.slice(0, 13) === targetKey);
      if (idx < 0 && times.length > 0) {
        let bestDiff = Number.POSITIVE_INFINITY;
        for (let i = 0; i < times.length; i++) {
          const diff = Math.abs(Date.parse(`${times[i]}Z`) - targetMs);
          if (diff < bestDiff) {
            bestDiff = diff;
            idx = i;
          }
        }
        if (bestDiff > 3_600_000) idx = -1;
      }
      const value = idx >= 0 ? vis[idx] : null;
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
        throw new Error(
          `GFS tidak menyediakan visibility pada waktu tersebut (${
            bmkgErr instanceof Error ? bmkgErr.message : 'BMKG tidak tersedia'
          })`,
        );
      }
      payload = {
        ok: true,
        status: 'ok',
        sourceKind: 'gfs',
        source: GFS_SOURCE_LABEL,
        fetchedAt: new Date(now).toISOString(),
        validTime: '',
        time: timeIso,
        visibilityKm: roundKm(value, true),
        location: null,
        note: GFS_NOTE + heightNote,
      };
    } catch (gfsErr) {
      payload = {
        ok: true,
        status: 'upstream-error',
        sourceKind: 'gfs',
        source: GFS_SOURCE_LABEL,
        fetchedAt: new Date(now).toISOString(),
        validTime: '',
        time: timeIso,
        visibilityKm: null,
        location: null,
        note: GFS_NOTE + heightNote,
        error:
          gfsErr instanceof Error
            ? gfsErr.message
            : 'layanan visibility tidak merespons',
      };
    }
  }

  cache.set(cacheKey, { payload, t: now });
  cachePrune();
  return NextResponse.json(payload);
}
