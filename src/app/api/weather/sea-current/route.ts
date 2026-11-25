/**
 * Server-side proxy for LIVE sea-surface current lookups used by the AusSAR
 * Worksheet 1 (Datum) "Ambil Arus Laut (Live)" button — kolom Sea / tidal.
 *
 * Sumber (kejujuran sumber, aturan GEMINI.md §3):
 * BMKG memublikasikan prakiraan arus di maritim.bmkg.go.id, tetapi API-nya
 * berada di balik proteksi bot dan belum menyediakan data titik terbuka
 * (terverifikasi 2026-11). Padanan paling dekat untuk data titik adalah arus
 * permukaan model global (CMEMS) via Open-Meteo Marine — sudah dipakai repo
 * sebagai sumber live alternatif dengan label sumber jujur (preseden route
 * AWA / ASW).
 *
 * Konvensi repo: ARUS arah KE (dirToDeg / SET °T) — ocean_current_direction
 * Open-Meteo juga "direction following the flow of the current" (TO),
 * jadi dipakai apa adanya tanpa +180°.
 *
 * Contract:
 *   GET /api/weather/sea-current?lat=-6.0&lng=105.5&time=2026-11-25T12:00Z
 *   - time: waktu LKP (@ Time (UTC) worksheet 1) ISO UTC; dibulatkan ke jam
 *     terdekat model (per jam). Tanpa "time" = jam sekarang.
 *   - Response: {
 *       ok, status: 'ok' | 'upstream-error',
 *       source, fetchedAt, validTime, time,
 *       dirToDeg, speedKts,
 *       note: string (keterangan sumber, Bahasa Indonesia),
 *       error?: string,
 *     }
 *
 * Caching: in-memory TTL 30 menit per (koordinat, jam).
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSession, unauthorized } from '@/lib/auth';

const MARINE_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const DATA_SOURCE_LABEL = 'Open-Meteo Marine · arus permukaan CMEMS (live)';
const BMKG_NOTE =
  'Produk arus laut BMKG (maritim.bmkg.go.id) belum menyediakan API data titik ' +
  'terbuka, sehingga data live diambil dari model arus permukaan global (CMEMS) ' +
  'via Open-Meteo pada koordinat LKP — Point A worksheet 1. Arah arus mengikuti ' +
  'konvensi SET repo: arah KE mana arus mengalir (°T); kecepatan knots. Sumber ' +
  'dan waktu valid dicantumkan pada status worksheet.';
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;

interface CacheEntry {
  payload: SeaCurrentPayload;
  t: number;
}

interface SeaCurrentPayload {
  ok: boolean;
  status: 'ok' | 'upstream-error';
  source: string;
  fetchedAt: string;
  validTime: string;
  time: string;
  dirToDeg: number | null;
  speedKts: number | null;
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

export async function GET(req: NextRequest) {
  if (!getSession(req)) return unauthorized();

  const lat = Number(req.nextUrl.searchParams.get('lat'));
  const lng = Number(req.nextUrl.searchParams.get('lng'));
  const rawTime = req.nextUrl.searchParams.get('time') ?? '';

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) {
    return NextResponse.json(
      { ok: false, error: 'Parameter lat/lng tidak valid (derajat desimal bertanda)' },
      { status: 400 },
    );
  }
  // Jam target: waktu soal (dibulatkan ke jam terdekat) atau jam sekarang.
  const parsedTime = rawTime ? Date.parse(rawTime.length === 17 ? rawTime : `${rawTime.slice(0, 16)}Z`) : Number.NaN;
  const targetMs = Number.isFinite(parsedTime)
    ? Math.round(parsedTime / 3_600_000) * 3_600_000
    : Math.floor(Date.now() / 3_600_000) * 3_600_000;

  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}|${new Date(targetMs).toISOString().slice(0, 13)}`;
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && now - hit.t < CACHE_TTL_MS) {
    return NextResponse.json(hit.payload);
  }

  // Jendela data model: mencakup waktu target (masa lalu/depan maks 7 hari).
  const nowHour = Math.floor(now / 3_600_000);
  const targetHour = Math.round(targetMs / 3_600_000);
  const pastDays = Math.min(7, Math.max(0, Math.ceil((nowHour - targetHour) / 24)));
  const forecastDays = Math.min(7, Math.max(1, Math.ceil((targetHour - nowHour) / 24) + 1));

  const url =
    `${MARINE_ENDPOINT}?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
    `&hourly=ocean_current_velocity,ocean_current_direction&timezone=UTC` +
    `&past_days=${pastDays}&forecast_days=${forecastDays}`;

  let payload: SeaCurrentPayload;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'sar-workbench/1.0 (sea current proxy)' },
      signal: AbortSignal.timeout(15_000),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`upstream ${res.status}`);
    const json = (await res.json()) as {
      hourly?: {
        time?: string[];
        ocean_current_velocity?: Array<number | null>;
        ocean_current_direction?: Array<number | null>;
      };
    };
    const times = json.hourly?.time ?? [];
    const speeds = json.hourly?.ocean_current_velocity ?? [];
    const dirs = json.hourly?.ocean_current_direction ?? [];
    const targetKey = new Date(targetMs).toISOString().slice(0, 13);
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

    const speed = idx >= 0 ? speeds[idx] : null;
    const dir = idx >= 0 ? dirs[idx] : null;
    const okValues =
      typeof speed === 'number' && Number.isFinite(speed)
      && typeof dir === 'number' && Number.isFinite(dir);

    payload = {
      ok: true,
      status: okValues ? 'ok' : 'upstream-error',
      source: DATA_SOURCE_LABEL,
      fetchedAt: new Date(now).toISOString(),
      validTime: idx >= 0 && times[idx] ? `${times[idx]}Z` : '',
      time: `${new Date(targetMs).toISOString().slice(0, 16)}Z`,
      dirToDeg: okValues ? Math.round(((dir as number) % 360 + 360) % 360) : null,
      speedKts: okValues ? Math.round((speed as number) * 10) / 10 : null,
      note: BMKG_NOTE,
      error: okValues ? undefined : 'model arus tidak menyediakan data pada waktu tersebut',
    };
  } catch (err) {
    payload = {
      ok: true,
      status: 'upstream-error',
      source: DATA_SOURCE_LABEL,
      fetchedAt: new Date(now).toISOString(),
      validTime: '',
      time: `${new Date(targetMs).toISOString().slice(0, 16)}Z`,
      dirToDeg: null,
      speedKts: null,
      note: BMKG_NOTE,
      error: err instanceof Error ? err.message : 'upstream gagal',
    };
  }

  cache.set(cacheKey, { payload, t: now });
  cachePrune();
  return NextResponse.json(payload);
}
