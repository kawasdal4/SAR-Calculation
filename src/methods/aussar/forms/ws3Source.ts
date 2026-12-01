/**
 * ADAPTER STATE AusSAR → SNAPSHOT OVERLAY — Worksheet 3 Land (K-4).
 * Replika exact rantai Worksheet3.tsx (lookupLandWu/lookupLandFv/
 * nearestLandTrackSpacing/readFigureI12 — fungsi lib sama, format klasik
 * sama, termasuk '—'/'0'/'N/A' untuk nilai kosong).
 */
import {
  LAND_SEARCH_TARGETS,
  lookupLandFv,
  lookupLandWu,
  nearestLandTrackSpacing,
  type LandSearchHeight,
  type LandSearchTarget,
} from '@/lib/sar/landSearchTables';
import { readFigureI12, type SearchNumber } from '@/lib/sar/wscPodTables';
import type { Worksheet3InitialState } from '@/components/sar/worksheets/Worksheet3';

export interface Ws3FormInput {
  sheet: Worksheet3InitialState | undefined;
  /** Luas dari WS4 (mirror ws4State.searchAreaNm2). */
  ws4AreaNm2: number | null;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function asLandTarget(value?: string): LandSearchTarget | null {
  if (LAND_SEARCH_TARGETS.some((target) => target.id === value)) return value as LandSearchTarget;
  const normalized = value?.toLowerCase().trim();
  if (normalized === 'aircraft <5700kg' || normalized === 'aircraft < 5700 kg') return 'aircraft-under-5700';
  if (normalized === 'aircraft >5700kg' || normalized === 'aircraft > 5700 kg') return 'aircraft-over-5700';
  return null;
}

function asVegetation(value?: Worksheet3InitialState['vegetationType']): LandVegetationSafe | null {
  if (value === 'under-15' || value === '15-60' || value === '60-85' || value === 'over-85') return value;
  if (value === '+85') return 'over-85';
  return null;
}

type LandVegetationSafe = 'under-15' | '15-60' | '60-85' | 'over-85';

function asSearchNumber(value: unknown): SearchNumber | null {
  const n = asNumber(value, NaN);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? (n as SearchNumber) : null;
}

export function buildWs3Snapshot(input: Ws3FormInput): Record<string, string> {
  const sheet = input.sheet ?? {};
  // Default dari soal kasus Diklat XL 2026 — selaras default Worksheet3.tsx
  // (pesawat < 5700 kg, MET visibility 10 km, vegetasi terdekat "under-15",
  // Fatigue "No") — nilai sheet (ekstraksi AI/planner) tetap menimpa.
  const searchObject = asLandTarget(sheet.searchObject) ?? 'aircraft-under-5700';
  const visibilityKm = asNumber(sheet.visibilityKm, 10);
  const vegetationType = asVegetation(sheet.vegetationType) ?? 'under-15';
  const isFatigue = typeof sheet.isFatigue === 'boolean' ? sheet.isFatigue : false;
  const searchPlatform = sheet.searchPlatform ?? null;
  const searchNumber = asSearchNumber(sheet.searchNumber) ?? 1;
  const searchSpeed = asNumber(sheet.searchSpeedKts ?? sheet.searchTas);

  const heights = [500, 1000, 1500, 2000];
  const fvTable = searchObject !== null && vegetationType !== null ? lookupLandFv(searchObject, vegetationType) : null;
  const fv = sheet.fvOverride !== undefined && sheet.fvOverride > 0 ? sheet.fvOverride : fvTable;
  const ff = isFatigue === null ? null : isFatigue ? 0.9 : 1.0;
  const wuList = heights.map((height) => {
    const ov = sheet.wuOverrides?.[String(height)];
    if (ov !== undefined && ov > 0) return ov;
    return searchObject !== null ? lookupLandWu(searchObject, height as LandSearchHeight, visibilityKm) : null;
  });
  const wFactors = wuList.map((wu) => (wu !== null && fv !== null && ff !== null ? Number((wu * fv * ff).toFixed(2)) : null));
  const trackSpacings = wFactors.map((width) => (width !== null && searchPlatform ? nearestLandTrackSpacing(width, searchPlatform) : null));
  const coverages = wFactors.map((width, index) => (width !== null && trackSpacings[index] ? width / trackSpacings[index]! : null));
  const pods = coverages.map((coverage) => (coverage !== null && searchNumber !== null ? readFigureI12(coverage, searchNumber) : null));
  const ws4Area = typeof input.ws4AreaNm2 === 'number' && Number.isFinite(input.ws4AreaNm2) && input.ws4AreaNm2 > 0 ? input.ws4AreaNm2 : null;
  const searchAreaA = ws4Area ?? asNumber(sheet.searchAreaNm2);
  const hasSearchArea = searchAreaA > 0;
  const hoursRequired = trackSpacings.map((spacing) =>
    spacing && searchSpeed > 0 && hasSearchArea ? Number((searchAreaA / (searchSpeed * spacing)).toFixed(1)) : null);
  const hasBaseInputs = searchObject !== null && visibilityKm > 0 && vegetationType !== null && isFatigue !== null;

  const out: Record<string, string> = {};
  heights.forEach((height, i) => {
    const h = String(height);
    const wu = wuList[i];
    out[`wu${h}`] = wu === null ? (searchObject === 'person' && height >= 1500 ? 'N/A' : '0') : wu.toFixed(1);
    out[`fv${h}`] = fv === null ? '0' : fv.toFixed(2);
    out[`ff${h}`] = ff === null ? '0' : ff.toFixed(2);
    const w = wFactors[i];
    const s = trackSpacings[i];
    const c = coverages[i];
    const pod = pods[i];
    const t = hoursRequired[i];
    out[`w${h}`] = w === null ? (hasBaseInputs ? '—' : '0') : w.toFixed(2);
    out[`s${h}`] = s === null ? (hasBaseInputs ? '—' : '0') : s.toFixed(2);
    out[`c${h}`] = c === null ? (hasBaseInputs ? '—' : '0') : c.toFixed(2);
    out[`pod${h}`] = pod === null ? (hasBaseInputs ? '—' : '0') : pod.toFixed(2);
    out[`a${h}`] = hasSearchArea ? searchAreaA.toFixed(2) : hasBaseInputs ? '—' : '0';
    out[`t${h}`] = t === null ? (hasBaseInputs ? '—' : '0') : t.toFixed(1);
  });
  // Lingkaran keputusan: vegetasi (opsi tercetak '+85' = 'over-85' di app)
  out.veg = vegetationType === 'over-85' ? '+85' : vegetationType ?? '';
  out.fatigue = isFatigue === null ? '' : isFatigue ? 'Yes' : 'No';
  return out;
}
