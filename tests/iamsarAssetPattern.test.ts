/**
 * TEST SEARCH PATTERN & TRANSIT ROUTE PLANNING — ALOKASI ASET SRU IAMSAR
 * (master prompt §16 "Testing dan Verifikasi", Test A–G):
 *
 *  A. Parallel Sweep Search — CSP ½S di dalam dua sisi sudut rectangle
 *     (Fig 5-6); kaki pertama ½S dari sisi; antar-leg S; Transit Go =
 *     Departure → CSP; Transit Back = Exit → Return Destination; penggantian
 *     Preliminary S dengan Final S (EA baris 10) mengubah semua hasil.
 *  B. Creeping Line Search — kaki sejajar sisi PENDEK (§5.5.11); CSP/Exit
 *     dari geometri CS (tidak tertukar dengan PS).
 *  C. Expanding Square Search — CSP = datum (§5.5.4); urutan kaki 1S,1S,2S,2S…
 *  D. Sector Search — CSP/endpoint mengikuti geometri sector (radius,
 *     heading, jumlah leg); VS tidak memakai track spacing.
 *  E. Multi-SRU — fixed-wing + 2 helikopter + 1 vessel: CSP, Exit Point,
 *     dan jarak transit tiap fasilitas BERDIRI SENDIRI (bukan global).
 *  F. Final Track Spacing Update — Preliminary S → Final S mengubah geometri,
 *     CSP, Exit, TrGo, TrBack, OSE; iterasi terbatas → Planner Review.
 *  G. Asset Allocation Regression — formula TSF/variable/reserve/TAF/OSE/
 *     sweep area tidak berubah tanpa rute; fallback CSP/Exit global tetap
 *     berfungsi; engine AusSAR (lib/sar/assetAllocation) tidak tersentuh.
 *
 * Jalankan: bun test tests/iamsarAssetPattern.test.ts
 */
import { describe, expect, test } from 'bun:test';
import {
  computeAssetPatternGeometry,
  countTrackSpacingChanges,
  cscSurfaceSpeedKts,
  effectivePlanPoints,
  emptyAssetPatternPlan,
  iterationSignature,
  patternNeedsTrackSpacing,
  recordChainIteration,
  resolveChainStatus,
  resolveEffectiveTrackSpacing,
  sanitizeAssetPatternPlan,
  type IamsarAssetPatternPlan,
} from '../src/methods/iamsar/assetPattern';
import {
  calculateIamsarAssetAllocationSummary,
  calculateIamsarSruAsset,
  type IamsarAssetRoute,
} from '../src/methods/iamsar/assetAllocation';
import { chartMinutesNm } from '../src/methods/iamsar/estWorksheet';
import { calculateSruAsset } from '../src/lib/sar/assetAllocation';
import { distanceNm, project, type LatLng } from '../src/lib/sar/sarCalculations';

const AREA_CENTER: LatLng = { lat: 3.55, lng: 127.35 };
const DEPARTURE: LatLng = { lat: 3.2, lng: 127.1 };   // pangkalan (contoh uji)
const RETURN_ALT: LatLng = { lat: 3.9, lng: 127.6 };  // return destination berbeda

const near = (v: number, target: number, tol = 1e-6) => Math.abs(v - target) <= tol;

function planFor(partial: Partial<IamsarAssetPatternPlan>): IamsarAssetPatternPlan {
  return { ...emptyAssetPatternPlan('sru-test'), ...partial };
}

function assetFor(partial: Partial<Parameters<typeof calculateIamsarSruAsset>[0]>): Parameters<typeof calculateIamsarSruAsset>[0] {
  return {
    id: 'sru-test',
    name: 'SRU UJI',
    type: 'fixed-wing-aircraft',
    homeBaseName: 'BASE',
    homeBasePos: DEPARTURE,
    transitSpeedKts: 140,
    searchSpeedKts: 120,
    enduranceHours: 4,
    sweepWidthNm: 3,
    airEngineType: 'turbine',
    tafCondition: 'cerah',
    ...partial,
  };
}

/* ============================================================
 * Test A — Parallel Sweep Search (§5.5.9, Fig 5-6)
 * ========================================================== */
describe('Test A — Parallel Sweep Search', () => {
  const plan = planFor({
    code: 'PS',
    prelimSnm: 3,
    prelimSource: 'rencana operasi',
    eaColumn: 2,
    orientationDeg: 45,
    lengthNm: 30,
    widthNm: 12,
    center: AREA_CENTER,
  });
  const eff = resolveEffectiveTrackSpacing(plan, null);
  const geom = computeAssetPatternGeometry(plan, eff.sNm);

  test('S preliminary dipakai sebelum Effort Allocation tersedia — berlabel preliminary', () => {
    expect(eff.source).toBe('preliminary');
    expect(eff.note).toContain('PRELIMINARY');
    expect(eff.sNm).toBe(3);
  });

  test('CSP = ½S di dalam dua sisi sudut rectangle (Fig 5-6)', () => {
    expect(geom.error).toBeNull();
    // margin = (W − (n−1)·S)/2 dengan n = floor(W/S) = 4 → 1.5 = ½S
    const expected = project(
      project(AREA_CENTER, (45 + 270) % 360, 6 - 1.5),
      (45 + 180) % 360,
      15 - 1.5,
    );
    expect(near(geom.csp!.lat, expected.lat)).toBe(true);
    expect(near(geom.csp!.lng, expected.lng)).toBe(true);
    // CSP bukan pusat area / datum
    expect(distanceNm(geom.csp!, AREA_CENTER)).toBeGreaterThan(1);
  });

  test('Kaki pertama ½S dari sisi panjang terdekat; antar-leg S', () => {
    const segs = geom.result!.segments;
    // kaki pertama = L − 2·(½S) = 27 NM, sejajar orientasi (45°/225°)
    expect(near(segs[0].distanceNm, 27, 1e-4)).toBe(true);
    // cross legs = S; jumlah cross = n − 1 = 3
    const cross = segs.filter((s) => near(s.distanceNm, 3, 1e-4));
    expect(cross.length).toBe(3);
  });

  test('Exit Point = waypoint terakhir geometri (bukan CSP/pusat)', () => {
    const wps = geom.result!.waypoints;
    expect(near(geom.exit!.lat, wps[wps.length - 1].lat)).toBe(true);
    expect(near(geom.exit!.lng, wps[wps.length - 1].lng)).toBe(true);
    expect(distanceNm(geom.exit!, geom.csp!)).toBeGreaterThan(0);
  });

  test('Transit Go = Departure → CSP; Transit Back = Exit → Return Destination', () => {
    const route: IamsarAssetRoute = {
      csp: geom.csp!,
      exitPoint: geom.exit!,
      goFrom: DEPARTURE,
      backTo: RETURN_ALT,
      goSpeedKts: 140,
      backSpeedKts: 120,
    };
    const res = calculateIamsarSruAsset(assetFor({}), AREA_CENTER, AREA_CENTER, 0, route);
    expect(near(res.transitGoDistanceNm, chartMinutesNm(DEPARTURE, geom.csp!), 1e-9)).toBe(true);
    expect(near(res.transitBackDistanceNm, chartMinutesNm(geom.exit!, RETURN_ALT), 1e-9)).toBe(true);
    // kecepatan per-leg dipisah (bukan V cari)
    expect(near(res.transitGoHours, res.transitGoDistanceNm / 140, 1e-12)).toBe(true);
    expect(near(res.transitBackHours, res.transitBackDistanceNm / 120, 1e-12)).toBe(true);
    expect(res.totalTransitHours).toBeCloseTo(res.transitGoHours + res.transitBackHours, 12);
  });

  test('Penggantian Preliminary S dengan Final S mengubah CSP/Exit/transit (Test F pada PS)', () => {
    const effFinal = resolveEffectiveTrackSpacing(plan, 2.4);
    expect(effFinal.source).toBe('ea-final');
    expect(effFinal.note).toContain('baris 10');
    const geomFinal = computeAssetPatternGeometry(plan, effFinal.sNm);
    expect(distanceNm(geom.csp!, geomFinal.csp!)).toBeGreaterThan(0.01);
    expect(distanceNm(geom.exit!, geomFinal.exit!)).toBeGreaterThan(0.01);
    // margin baru = (12 − 4·2.4)/2 = 1.2 — kaki pertama 30 − 2.4 = 27.6
    expect(near(geomFinal.result!.segments[0].distanceNm, 30 - 2 * 1.2, 1e-3)).toBe(true);
  });
});

/* ============================================================
 * Test B — Creeping Line Search (§5.5.11 — kaki sejajar sisi pendek)
 * ========================================================== */
describe('Test B — Creeping Line Search', () => {
  const plan = planFor({
    code: 'CS',
    prelimSnm: 3,
    orientationDeg: 45,
    lengthNm: 30,
    widthNm: 12,
    center: AREA_CENTER,
  });
  const geom = computeAssetPatternGeometry(plan, 3);

  test('Kaki CS sejajar sisi pendek (tegak lurus orientasi), panjang = W − 2·½S', () => {
    expect(geom.error).toBeNull();
    const first = geom.result!.segments[0];
    expect(near(first.distanceNm, 12 - 2 * 1.5, 1e-3)).toBe(true);
    const brg = ((first.from.lat === first.to.lat && first.from.lng === first.to.lng) ? 0 : 0);
    void brg;
    // arah kaki pertama = orientasi ± 90° (sisi pendek) — bukan sejajar 45°
    const expectedCross = project(first.from, (45 + 90) % 360, first.distanceNm);
    expect(distanceNm(expectedCross, first.to)).toBeLessThan(0.01);
  });

  test('CS/PS pada area sama: arah kaki pertama dan Exit Point berbeda (tidak tertukar)', () => {
    const psGeom = computeAssetPatternGeometry({ ...plan, code: 'PS' }, 3);
    // Margin keduanya simetris → CSP PS dan CS bisa berimpit di sudut yang
    // sama (aturan ½S sama); yang wajib beda: ARAH kaki pertama & Exit Point.
    const psFirst = psGeom.result!.segments[0];
    const csFirst = geom.result!.segments[0];
    const psAlong = project(psFirst.from, 45, 1);
    // Point 1 NM sepanjang kaki mendekati ujung ± presisi float geodesik 1e-6 NM.
    expect(distanceNm(psAlong, psFirst.to)).toBeLessThan(distanceNm(psFirst.from, psFirst.to) - 1 + 1e-6);
    const csAlong = project(csFirst.from, 45, 1);
    expect(distanceNm(csAlong, csFirst.to)).toBeGreaterThan(distanceNm(csFirst.from, csFirst.to) - 1 - 1e-6);
    expect(distanceNm(psGeom.exit!, geom.exit!)).toBeGreaterThan(0.01);
  });
});

/* ============================================================
 * Test C — Expanding Square Search (§5.5.4 — CSP = datum)
 * ========================================================== */
describe('Test C — Expanding Square Search', () => {
  const datum = AREA_CENTER;
  const plan = planFor({
    code: 'SS',
    prelimSnm: 2,
    orientationDeg: 90,
    center: datum,
    turnDirection: 'right',
  });
  const geom = computeAssetPatternGeometry(plan, 2);

  test('CSP tepat di datum; kaki 1S,1S,2S,2S,3S,3S,4S,4S,5S,5S', () => {
    expect(geom.error).toBeNull();
    expect(geom.csp!.lat).toBe(datum.lat);
    expect(geom.csp!.lng).toBe(datum.lng);
    const dists = geom.result!.segments.map((s) => s.distanceNm);
    expect(dists.length).toBe(10);
    [1, 1, 2, 2, 3, 3, 4, 4, 5, 5].forEach((mult, i) => {
      expect(near(dists[i], mult * 2, 1e-3)).toBe(true);
    });
  });
});

/* ============================================================
 * Test D — Sector Search (§5.5.1-5.5.3, Fig 5-1)
 * ========================================================== */
describe('Test D — Sector Search', () => {
  const plan = planFor({
    code: 'VS',
    orientationDeg: 30,
    center: AREA_CENTER,
    turnDirection: 'right',
    sectorAngleDeg: 120,
    sectorLegLengthNm: 15,
    sectorLegCount: 3,
  });
  const geom = computeAssetPatternGeometry(plan, null);

  test('VS tidak memakai track spacing (parameter radius/heading/jumlah leg)', () => {
    expect(patternNeedsTrackSpacing('VS')).toBe(false);
    expect(patternNeedsTrackSpacing('PS')).toBe(true);
    expect(geom.error).toBeNull();
  });

  test('CSP = datum (pusat sector); tiap leg keluar radius 15 NM lalu kembali', () => {
    expect(geom.csp!.lat).toBe(AREA_CENTER.lat);
    const segs = geom.result!.segments;
    expect(segs.length).toBe(6); // 3 leg keluar + 3 kembali ke datum
    segs.forEach((s) => expect(near(s.distanceNm, 15, 1e-3)).toBe(true));
    // endpoint = datum kembali (Exit Point boleh sama dengan CSP — §6.1)
    expect(near(distanceNm(geom.exit!, AREA_CENTER), 0, 1e-9)).toBe(true);
  });

  test('Sector angle/leg wajib dari planner — tanpa nilai → fail-closed', () => {
    const bad = computeAssetPatternGeometry({ ...plan, sectorLegLengthNm: 0 }, null);
    expect(bad.error).not.toBeNull();
    expect(bad.csp).toBeNull();
  });
});

/* ============================================================
 * Test E — Multi-SRU (fixed-wing + 2 helikopter + 1 vessel)
 * ========================================================== */
describe('Test E — Multi-SRU', () => {
  const fw = assetFor({ id: 'fw1', name: 'BAS-1', type: 'fixed-wing-aircraft' });
  const helo1 = assetFor({ id: 'helo1', name: 'HELO-1', type: 'helicopter', airEngineType: undefined, tafCondition: 'cerah' });
  const helo2 = assetFor({ id: 'helo2', name: 'HELO-2', type: 'helicopter', airEngineType: undefined, tafCondition: 'cerah' });
  const vessel = assetFor({ id: 'ship1', name: 'KN-1', type: 'rescue-vessel', transitSpeedKts: 15, searchSpeedKts: 10, enduranceHours: 24 });

  const center2: LatLng = { lat: 4.05, lng: 127.8 };
  const center3: LatLng = { lat: 3.0, lng: 127.9 };
  const trackA: LatLng = { lat: 3.6, lng: 127.4 };
  const trackB: LatLng = { lat: 4.2, lng: 128.2 };

  const routes: Record<string, IamsarAssetRoute> = {
    fw1: {
      csp: computeAssetPatternGeometry(planFor({
        code: 'PS', prelimSnm: 3, orientationDeg: 45, lengthNm: 30, widthNm: 12, center: AREA_CENTER,
      }), 3).csp!,
      exitPoint: computeAssetPatternGeometry(planFor({
        code: 'PS', prelimSnm: 3, orientationDeg: 45, lengthNm: 30, widthNm: 12, center: AREA_CENTER,
      }), 3).exit!,
      goFrom: DEPARTURE, backTo: DEPARTURE,
    },
    helo1: (() => {
      const g = computeAssetPatternGeometry(planFor({
        code: 'SS', prelimSnm: 2, orientationDeg: 90, lengthNm: 2, center: center2, turnDirection: 'right',
      }), 2);
      return { csp: g.csp!, exitPoint: g.exit!, goFrom: DEPARTURE, backTo: RETURN_ALT };
    })(),
    helo2: (() => {
      const g = computeAssetPatternGeometry(planFor({
        code: 'CS', prelimSnm: 1.5, orientationDeg: 60, lengthNm: 20, widthNm: 10, center: center3,
      }), 1.5);
      return { csp: g.csp!, exitPoint: g.exit!, goFrom: DEPARTURE, backTo: DEPARTURE };
    })(),
    ship1: (() => {
      const g = computeAssetPatternGeometry(planFor({
        code: 'TSR', prelimSnm: 4, tlStart: trackA, tlEnd: trackB, tlSide: 'right',
      }), 4);
      return { csp: g.csp!, exitPoint: g.exit!, goFrom: DEPARTURE, backTo: DEPARTURE };
    })(),
  };

  const all = [fw, helo1, helo2, vessel];

  test('Setiap fasilitas punya CSP, Exit Point, dan transit sendiri', () => {
    const ids = Object.keys(routes);
    expect(ids.length).toBe(4);
    const csps = ids.map((id) => routes[id].csp);
    // tidak ada satu CSP global: minimal ada pasangan CSP yang berbeda jauh
    expect(distanceNm(csps[0], csps[1])).toBeGreaterThan(1);
    expect(distanceNm(csps[1], csps[3])).toBeGreaterThan(1);
    for (const id of ids) {
      const r = calculateIamsarSruAsset(all.find((a) => a.id === id)!, routes[id].csp, routes[id].exitPoint, 0, routes[id]);
      expect(r.transitGoDistanceNm).toBeGreaterThan(0);
      expect(r.transitBackDistanceNm).toBeGreaterThan(0);
    }
  });

  test('Rekapitulasi dengan routesByAsset = perhitungan per lembar masing-masing', () => {
    const summary = calculateIamsarAssetAllocationSummary(all, { lat: 0, lng: 0 }, { lat: 0, lng: 0 }, 0, routes);
    expect(summary.perAsset.length).toBe(4);
    for (const res of summary.perAsset) {
      const solo = calculateIamsarSruAsset(res.asset, routes[res.asset.id].csp, routes[res.asset.id].exitPoint, 0, routes[res.asset.id]);
      expect(res.oseMinutes).toBeCloseTo(solo.oseMinutes!, 9);
      expect(res.transitGoDistanceNm).toBeCloseTo(solo.transitGoDistanceNm, 9);
    }
  });

  test('CSC — kecepatan kapal koordinasi Vs = (S×Va)/(L+S) (§5.5.13)', () => {
    expect(cscSurfaceSpeedKts(3, 120, 27)).toBeCloseTo(12, 9);
    expect(cscSurfaceSpeedKts(0, 120, 27)).toBeNull();
    expect(patternNeedsTrackSpacing('CSC')).toBe(true);
  });
});

/* ============================================================
 * Test F — Final Track Spacing Update + iterasi terbatas (§10/§11)
 * ========================================================== */
describe('Test F — Final Track Spacing Update', () => {
  const plan = planFor({
    code: 'PS',
    prelimSnm: 3,
    eaColumn: 2,
    orientationDeg: 45,
    lengthNm: 30,
    widthNm: 12,
    center: AREA_CENTER,
  });
  const geomPre = computeAssetPatternGeometry(plan, 3);
  const routePre: IamsarAssetRoute = { csp: geomPre.csp!, exitPoint: geomPre.exit!, goFrom: DEPARTURE, backTo: DEPARTURE };
  const resPre = calculateIamsarSruAsset(assetFor({}), AREA_CENTER, AREA_CENTER, 0, routePre);

  test('EA tertaut tetapi baris 10 belum terisi → Effort Allocation Pending (So ≠ S)', () => {
    const eff = resolveEffectiveTrackSpacing(plan, null);
    expect(eff.source).toBe('preliminary');
    const status = resolveChainStatus({
      plan, sNm: eff.sNm, sSource: eff.source, pointsOk: true,
      sChangeCount: 0, lastRecordedSig: null, currentSig: 'sig-a',
    });
    expect(status).toBe('ea-pending');
  });

  test('Tanpa tautan EA → Preliminary Transit Calculation', () => {
    const status = resolveChainStatus({
      plan: { ...plan, eaColumn: 0 }, sNm: 3, sSource: 'preliminary', pointsOk: true,
      sChangeCount: 0, lastRecordedSig: null, currentSig: 'sig-a',
    });
    expect(status).toBe('preliminary-transit');
  });

  test('S final 2.4 (baris 10 kolom 2) → geometri, transit, dan OSE berubah', () => {
    const eff = resolveEffectiveTrackSpacing(plan, 2.4);
    const geom = computeAssetPatternGeometry(plan, eff.sNm);
    const res = calculateIamsarSruAsset(assetFor({}), AREA_CENTER, AREA_CENTER, 0, {
      csp: geom.csp!, exitPoint: geom.exit!, goFrom: DEPARTURE, backTo: DEPARTURE,
    });
    expect(eff.source).toBe('ea-final');
    expect(distanceNm(geomPre.csp!, geom.csp!)).toBeGreaterThan(0.01);
    expect(distanceNm(geomPre.exit!, geom.exit!)).toBeGreaterThan(0.01);
    expect(res.transitGoDistanceNm).not.toBeCloseTo(resPre.transitGoDistanceNm, 3);
    expect(res.transitBackDistanceNm).not.toBeCloseTo(resPre.transitBackDistanceNm, 3);
    expect(res.oseMinutes).not.toBeCloseTo(resPre.oseMinutes!, 3);
    // Total transit = Tr Go + Tr Back (formula tetap)
    expect(res.totalTransitHours).toBeCloseTo(res.transitGoHours + res.transitBackHours, 12);
  });

  test('Status berjalan: S final diterapkan → Stable — Awaiting Planner Confirmation', () => {
    const planRecorded = recordChainIteration(plan, {
      sNm: 2.4, sSource: 'ea-final', csp: { lat: 3.6, lng: 127.3 }, exit: { lat: 3.7, lng: 127.4 },
      transitGoNm: 40, transitBackNm: 41, oseMinutes: 100,
    });
    const lastSig = iterationSignature(planRecorded.history[planRecorded.history.length - 1]);
    const status = resolveChainStatus({
      plan: planRecorded, sNm: 2.4, sSource: 'ea-final', pointsOk: true,
      sChangeCount: countTrackSpacingChanges(planRecorded), lastRecordedSig: lastSig, currentSig: lastSig,
    });
    expect(status).toBe('stable-awaiting-confirm');
  });

  test('S terus berubah melewati batas iterasi → Planner Review Required (tidak dikunci)', () => {
    let p = { ...plan, maxIterations: 4 };
    const sList = [3, 2.4, 2.0, 1.6, 1.2, 0.8];
    for (const s of sList) {
      const g = computeAssetPatternGeometry(p, s);
      p = recordChainIteration(p, {
        sNm: s, sSource: 'ea-final', csp: g.csp, exit: g.exit,
        transitGoNm: 30 + s, transitBackNm: 31 + s, oseMinutes: 90 + s,
      });
    }
    expect(countTrackSpacingChanges(p)).toBeGreaterThan(p.maxIterations);
    const status = resolveChainStatus({
      plan: p, sNm: 0.8, sSource: 'ea-final', pointsOk: true,
      sChangeCount: countTrackSpacingChanges(p),
      lastRecordedSig: iterationSignature(p.history[p.history.length - 1]),
      currentSig: iterationSignature(p.history[p.history.length - 1]),
    });
    expect(status).toBe('planner-review');
  });

  test('Konfirmasi planner → Confirmed Final Plan; iterasi identik tidak dicatat dua kali', () => {
    const status = resolveChainStatus({
      plan: { ...plan, confirmed: true }, sNm: 2.4, sSource: 'ea-final', pointsOk: true,
      sChangeCount: 10, lastRecordedSig: 'sig', currentSig: 'sig',
    });
    expect(status).toBe('confirmed');
    const p1 = recordChainIteration(plan, {
      sNm: 3, sSource: 'preliminary', csp: { lat: 3.6, lng: 127.3 }, exit: { lat: 3.7, lng: 127.4 },
      transitGoNm: 40, transitBackNm: 41, oseMinutes: 100,
    });
    const p2 = recordChainIteration(p1, {
      sNm: 3, sSource: 'preliminary', csp: { lat: 3.6, lng: 127.3 }, exit: { lat: 3.7, lng: 127.4 },
      transitGoNm: 40, transitBackNm: 41, oseMinutes: 100,
    });
    expect(p2.history.length).toBe(p1.history.length);
  });

  test('Pola tanpa S (OS) + override planner → status tidak terjebak initial-estimate', () => {
    const osPlan = planFor({
      code: 'OS',
      cspOverride: { pos: AREA_CENTER, reason: 'titik kontur awal puncak', ackSnm: 0, setAt: '2026-11-26T00:00:00Z', by: 'Planner Uji' },
      exitOverride: { pos: { lat: 3.6, lng: 127.4 }, reason: 'keluar lembah terakhir', ackSnm: 0, setAt: '2026-11-26T00:00:00Z', by: 'Planner Uji' },
    });
    const geom = computeAssetPatternGeometry(osPlan, null);
    expect(geom.error).toContain('Planner Override'); // fail-closed tanpa koordinat rekaan
    const pts = effectivePlanPoints(osPlan, geom, null);
    expect(pts.csp).not.toBeNull();
    expect(pts.cspSource).toBe('override');
    const status = resolveChainStatus({
      plan: osPlan, sNm: null, sSource: 'preliminary', pointsOk: pts.csp !== null && pts.exit !== null,
      sChangeCount: 0, lastRecordedSig: null, currentSig: null,
    });
    expect(status).toBe('preliminary-transit');
  });
});

/* ============================================================
 * Override & persist (§6.2 + backward compatibility)
 * ========================================================== */
describe('Planner Override & persist rencana', () => {
  const plan = planFor({
    code: 'PS', prelimSnm: 3, orientationDeg: 45, lengthNm: 30, widthNm: 12, center: AREA_CENTER,
    cspOverride: { pos: { lat: 3.6, lng: 127.4 }, reason: 'hindari lalu lintas kapal', ackSnm: 3, setAt: 't0', by: 'Planner Uji' },
  });
  const geom = computeAssetPatternGeometry(plan, 3);

  test('Override menang di perhitungan; koordinat geometri asli tetap tersimpan', () => {
    const pts = effectivePlanPoints(plan, geom, 3);
    expect(pts.cspSource).toBe('override');
    expect(pts.csp!.lat).toBe(3.6);
    expect(geom.csp).not.toBeNull(); // geometri awal tidak ditimpa
    expect(pts.exitSource).toBe('geometry');
  });

  test('S berubah setelah override dibuat → peringatan override tidak sesuai geometri', () => {
    const pts = effectivePlanPoints(plan, computeAssetPatternGeometry(plan, 2.4), 2.4);
    expect(pts.overrideStale).toBe(true);
    expect(pts.staleNote).toContain('3 NM');
  });

  test('Persist lama tanpa plansByAsset tetap sah; plan rusak dinormalisasi', () => {
    const clean = sanitizeAssetPatternPlan(null, 'x');
    expect(clean.code).toBe('');
    const garbage = sanitizeAssetPatternPlan({ code: 'PS', prelimSnm: 'x', center: { lat: 'a' }, eaColumn: 9 }, 'x');
    expect(garbage.code).toBe('PS');
    expect(garbage.prelimSnm).toBe(0);
    expect(garbage.center).toBeNull();
    expect(garbage.eaColumn).toBe(5);
  });
});

/* ============================================================
 * Test G — Asset Allocation Regression (formula tidak berubah)
 * ========================================================== */
describe('Test G — Asset Allocation Regression', () => {
  const air = assetFor({ airEngineType: 'piston', tafCondition: 'inter' });
  const cspA: LatLng = { lat: 3.5, lng: 127.3 };
  const exitA: LatLng = { lat: 3.6, lng: 127.4 };

  test('Engine AusSAR (lib/sar/assetAllocation) tetap pakai geodesi + formula sama', () => {
    const res = calculateSruAsset(air, cspA, exitA);
    // AusSAR memakai distanceNm geodesik (bukan chartMinutesNm)
    expect(res.transitGoDistanceNm).toBeCloseTo(distanceNm(air.homeBasePos, cspA), 9);
    const totalMin = res.totalTransitHours * 60;
    expect(res.totalSafetyFuelMinutes).toBeCloseTo(totalMin * 1.15 + 45 + 30, 9);
    expect(res.onSceneEnduranceMinutes).toBeCloseTo(240 - res.totalSafetyFuelMinutes!, 9);
    expect(res.effectiveSearchHours).toBeCloseTo(0.85 * res.onSceneEnduranceMinutes! / 60, 9);
  });

  test('IAMSAR tanpa rute: TSF mar = Tr Go + Tr Back; OSE = endurance − TSF; A = (OSE/60)×V×S', () => {
    const vessel = assetFor({ type: 'rescue-vessel', transitSpeedKts: 15, searchSpeedKts: 10, enduranceHours: 24 });
    const res = calculateIamsarSruAsset(vessel, cspA, exitA);
    const goMin = chartMinutesNm(vessel.homeBasePos, cspA) / 15 * 60;
    const backMin = chartMinutesNm(exitA, vessel.homeBasePos) / 15 * 60;
    expect(res.tsfMinutes).toBeCloseTo(goMin + backMin, 9);
    expect(res.oseMinutes).toBeCloseTo(24 * 60 - (goMin + backMin), 9);
    expect(res.sweepAreaNm2).toBeCloseTo((res.oseMinutes! / 60) * 10 * vessel.sweepWidthNm, 6);
  });

  test('IAMSAR tanpa route: fallback CSP/Exit global — hasil identik pemanggilan lama', () => {
    const res = calculateIamsarSruAsset(air, cspA, exitA);
    expect(res.transitGoDistanceNm).toBeCloseTo(chartMinutesNm(air.homeBasePos, cspA), 9);
    expect(res.transitBackDistanceNm).toBeCloseTo(chartMinutesNm(exitA, air.homeBasePos), 9);
    // TSF udara = total transit + 15% piston + reserve 45' + TAF inter 30'
    const totalMin = (res.transitGoHours + res.transitBackHours) * 60;
    expect(res.tsfMinutes).toBeCloseTo(totalMin * 1.15 + 45 + 30, 9);
  });

  test('Rekapitulasi tanpa routesByAsset — perilaku lama tetap', () => {
    const summary = calculateIamsarAssetAllocationSummary([air], cspA, exitA, 500);
    expect(summary.perAsset[0].transitGoDistanceNm).toBeCloseTo(chartMinutesNm(air.homeBasePos, cspA), 9);
    expect(summary.requiredAreaAoNm2).toBe(500);
  });
});
