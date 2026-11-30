import { test, expect } from 'bun:test';
import {
  alignPlanToSubAreaPolygon,
  assetSearchAreaPolygon,
  pointInIamsarPolygon,
  pointInOrOnIamsarPolygon,
  validateIamsarSubAreas,
} from '@/methods/iamsar/multiUnit';
import { computeAssetPatternGeometry, resolveEffectiveTrackSpacing } from '@/methods/iamsar/assetPattern';
import { upsDirect } from '@/lib/sar/upsGeodesic';
import { distanceNm, bearingDeg } from '@/lib/sar/geo';
import type { IamsarAssetPatternPlan } from '@/methods/iamsar/types';

const center = { lat: -6.0, lng: 108.0 };
const L = 30; const W = 10; const b = 45;
const corners = [
  upsDirect(upsDirect(center, b, L / 2), b + 90, W / 2),
  upsDirect(upsDirect(center, b + 90, W / 2), b + 180, L / 2),
  upsDirect(upsDirect(center, b + 180, L / 2), b + 270, W / 2),
  upsDirect(upsDirect(center, b + 270, W / 2), b, L / 2),
];

function makePlan(): IamsarAssetPatternPlan {
  return {
    id: 'SRU-1', assetId: 'a1', code: 'PS', subAreaId: 'A-1', callSign: 'SRU-1',
    center, lengthNm: L, widthNm: W, orientationDeg: b,
    prelimSnm: 2, prelimSource: 'uji', turnDirection: 'right',
    departurePos: null, returnPos: null,
    commenceTime: '2026-12-01T00:00:00Z',
    transitSpeedGoKts: 90, transitSpeedBackKts: 90,
    eaColumn: 0,
    exitOverridePos: null, cspOverridePos: null,
    sectorAngleDeg: 0, sectorLegLengthNm: 0, sectorLegCount: 0,
    tlStart: null, tlEnd: null, tlSide: 'right',
  } as unknown as IamsarAssetPatternPlan;
}

test('point tepat pada tepi rectangle terdeteksi di dalam polygon (toleransi batas)', () => {
  const poly = corners;
  const p1 = upsDirect(upsDirect(center, b, L / 2), b + 90, W / 4);
  // ray-casting murni ambigu untuk titik tepat di batas:
  expect(pointInOrOnIamsarPolygon(p1, poly)).toBe(true);
  const p2 = corners[0];
  expect(pointInIamsarPolygon(p2, poly)).toBe(false); // ray-casting murni: tepi ambigu
  expect(pointInOrOnIamsarPolygon(p2, poly)).toBe(true); // toleransi batas: inside
});

test('PS plan diselaraskan ke polygon kanonik lolos pattern-fit', () => {
  const plan = alignPlanToSubAreaPolygon(makePlan(), corners);
  const eff = resolveEffectiveTrackSpacing(plan, 2);
  const geometry = computeAssetPatternGeometry(plan, eff.sNm);
  expect(geometry.result).not.toBeNull();
  const poly = assetSearchAreaPolygon(plan)!;
  const escapes = geometry.result!.segments.filter((s) =>
    [s.from, s.to, upsDirect(s.from, bearingDeg(s.from, s.to), distanceNm(s.from, s.to) / 2)]
      .some((p) => !pointInOrOnIamsarPolygon(p, poly)));
  expect(escapes.map((e) => e.legIndex)).toEqual([]);
});

test('PS plan TIDAK diselaraskan (planner beda tipis) → warning pattern-fit', () => {
  const plan = makePlan();
  // planner rectangle geser 6 NM (melebihi W=10: leg terluar S=±2 keluar polygon)
  plan.center = upsDirect(center, b + 90, 6);
  const eff = resolveEffectiveTrackSpacing(plan, 2);
  const geometry = computeAssetPatternGeometry(plan, eff.sNm);
  expect(geometry.result).not.toBeNull();
  const poly = corners;
  const escapes = geometry.result!.segments.filter((s) =>
    [s.from, s.to, upsDirect(s.from, bearingDeg(s.from, s.to), distanceNm(s.from, s.to) / 2)]
      .some((p) => !pointInOrOnIamsarPolygon(p, poly)));
  expect(escapes.length).toBeGreaterThan(0);
});

test('validateIamsarSubAreas end-to-end dengan subAreaPolygon kanonik', () => {
  const plan = alignPlanToSubAreaPolygon(makePlan(), corners);
  const unit = { id: 'SRU-1', name: 'SRU Satu', type: 'helicopter', searchSpeedKts: 90, plan, subAreaPolygon: corners };
  const checks = validateIamsarSubAreas([unit as never], corners);
  const fit = checks.filter((c) => c.id.startsWith('pattern-fit'));
  expect(fit).toEqual([]);
});
