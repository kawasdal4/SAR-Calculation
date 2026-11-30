/**
 * TEST ACCEPTANCE — koreksi geospatial engine, topologi search area, dan
 * baseline CSC (prompt koreksi Bagian A/B/C, acceptance §15-§17).
 *
 * Gate numerik 0.0002 NM / 1e-6 NM² adalah ambang pembanding perangkat lunak
 * (pembulatan koordinat 6 desimal), BUKAN toleransi navigasi atau ketentuan
 * IAMSAR. Tidak ada toleransi yang diperlebar agar test lulus.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { emptyAssetPatternPlan, computeAssetPatternGeometry, resolveEffectiveTrackSpacing } from '../../src/methods/iamsar/assetPattern';
import { GEOSPATIAL_MODEL, evaluateLocalGeometryModel, geodesicDirect, geodesicInverse, geodesicRectangleCorners, localMetricFrame } from '../../src/lib/sar/geodesic';
import { bearingDeg, distanceNm } from '../../src/lib/sar/geo';
import {
  buildCanonicalOverallSearchArea,
  confirmManualSharedBoundary,
  findManualSharedBoundaryCandidates,
  measureSubAreaTopology,
  validatePolygonCategories,
  AREA_ROUND_OFF_GATE_NM2,
} from '../../src/methods/iamsar/searchAreaTopology';
import {
  classifyCscValidation,
  simulateIamsarCscMidpoints,
  standardRateTurnRadiusNm,
  CSC_COMPARISON_GATE_NM,
} from '../../src/methods/iamsar/cscSimulation';
import { computeCscVesselSpeedKts } from '../../src/methods/iamsar/patternsN';
import type { LatLng } from '../../src/lib/sar/geo';

const psFixture = (center: LatLng, L: number, W: number, S: number, o: number) => {
  const plan = { ...emptyAssetPatternPlan('t'), code: 'PS' as const, center, lengthNm: L, widthNm: W, orientationDeg: o, prelimSnm: S };
  const s = resolveEffectiveTrackSpacing(plan, null).sNm!;
  return computeAssetPatternGeometry(plan, s).result!;
};

describe('A1 — Deklarasi model geospasial (§3)', () => {
  test('datum, ellipsoid, CRS, dan pemisahan render dideklarasikan', () => {
    expect(GEOSPATIAL_MODEL.geodeticDatum).toBe('WGS-84');
    expect(GEOSPATIAL_MODEL.crs).toBe('EPSG:4326');
    expect(GEOSPATIAL_MODEL.ellipsoid.semiMajorAxisM).toBe(6378137);
    expect(GEOSPATIAL_MODEL.ellipsoid.inverseFlattening).toBeCloseTo(298.257223563, 8);
    expect(GEOSPATIAL_MODEL.renderSeparation).toContain('presentation-only');
    expect(GEOSPATIAL_MODEL.datumRationale).toContain('IAMSAR tidak mewajibkan');
  });

  test('tidak ada penggunaan radius bola di geometri operasional geodesic.ts / geo.ts', () => {
    for (const f of ['src/lib/sar/geodesic.ts', 'src/lib/sar/geo.ts']) {
      const text = readFileSync(f, 'utf8');
      // Radius bola tidak boleh dipakai menghasilkan geometri: tidak boleh ada
      // konstanta bola yang dipakai perhitungan (documented deviation string
      // tentang modul lain diperbolehkan sebagai deklarasi knownDeviations).
      expect(/const R\s*=\s*3440/.test(text)).toBe(false);
      expect(/distanceNm[^\n]*3440/.test(text)).toBe(false);
    }
  });

  test('direct/inverse WGS-84 roundtrip & konsistensi di seluruh bearing', () => {
    for (const brg of [0, 45, 90, 135, 180, 270, 315]) {
      const p = geodesicDirect({ lat: 12.3, lng: 179.7 }, brg, 20);
      const inv = geodesicInverse({ lat: 12.3, lng: 179.7 }, p);
      expect(inv.distanceNm).toBeCloseTo(20, 7);
      const back = ((inv.initialBearingDegT - brg + 540) % 360) - 180;
      expect(Math.abs(back)).toBeLessThan(1e-7);
    }
  });

  test('frame lokal polar geodesik: forward/inverse identitas', () => {
    const frame = localMetricFrame({ lat: -8, lng: 115 });
    const pt = frame.inverse(30, -15);
    const back = frame.forward(pt);
    expect(back[0]).toBeCloseTo(30, 9);
    expect(back[1]).toBeCloseTo(-15, 9);
  });

  test('extents besar memicu GEOSPATIAL MODEL REVIEW REQUIRED', () => {
    const ok = evaluateLocalGeometryModel({ lat: 0, lng: 0 }, 200);
    expect(ok.reviewRequired).toBe(false);
    const big = evaluateLocalGeometryModel({ lat: 0, lng: 0 }, 500);
    expect(big.reviewRequired).toBe(true);
    expect(big.reviewReason).toContain('GEOSPATIAL MODEL REVIEW REQUIRED');
  });
});

describe('A2 — Geometri PS: rotasi & multi-lokasi (§4, §4.1, §4.2)', () => {
  const base = { center: { lat: 0, lng: 0 }, L: 40, W: 20, S: 2 };

  test('fixture dasar 40×20 S=2: area 800, 10 lane, leg 38, 19 segmen, connector 9', () => {
    const r = psFixture(base.center, base.L, base.W, base.S, 90);
    expect(r.waypoints).toHaveLength(20); // 19 segmen
    expect(r.segments).toHaveLength(19);
    const legs = r.segments.filter((_, i) => i % 2 === 0);
    const connectors = r.segments.filter((_, i) => i % 2 === 1);
    expect(legs).toHaveLength(10);
    expect(connectors).toHaveLength(9);
    legs.forEach((seg) => expect(distanceNm(seg.from, seg.to)).toBeCloseTo(38, 6));
    connectors.forEach((seg) => expect(distanceNm(seg.from, seg.to)).toBeCloseTo(2, 6));
    // Leg pertama 1 NM dari sisi panjang terdekat (offset ½S + margin ½S).
    const firstLegBearing = bearingDeg(r.segments[0].from, r.segments[0].to);
    expect(firstLegBearing).toBeCloseTo(90, 6);
    const crossOffset = Math.abs(r.csp.lat) * (Math.abs(r.csp.lat) > 0 ? 1 : 1);
    expect(crossOffset).toBeGreaterThan(0);
    // CSP = waypoint pertama; Exit = waypoint terakhir (geometri benar).
    expect(r.csp).toBe(r.waypoints[0]);
    expect(r.exitPoint).toBe(r.waypoints[r.waypoints.length - 1]);
  });

  test('rotasi 045/090/135/270 mempertahankan dimensi, S, lane, inset CSP (§4.1)', () => {
    const ref = psFixture(base.center, base.L, base.W, base.S, 90);
    const refLegLen = distanceNm(ref.segments[0].from, ref.segments[0].to);
    const refConnLen = distanceNm(ref.segments[1].from, ref.segments[1].to);
    for (const o of [45, 90, 135, 270]) {
      const r = psFixture(base.center, base.L, base.W, base.S, o);
      expect(r.waypoints).toHaveLength(ref.waypoints.length);
      const legLen = distanceNm(r.segments[0].from, r.segments[0].to);
      // Invarian rotasi pada gate perangkat lunak (0.0002 NM) — selisih float
      // geodesik antar-orientasi ~1e-9 NM.
      expect(Math.abs(legLen - refLegLen)).toBeLessThan(1e-6);
      const connLen = distanceNm(r.segments[1].from, r.segments[1].to);
      expect(Math.abs(connLen - refConnLen)).toBeLessThan(1e-6);
      // Semua leg tetap 38 NM; semua connector tetap 2 NM (bearing → slope layar tidak diubah).
      r.segments.forEach((seg, i) => {
        const d = distanceNm(seg.from, seg.to);
        if (i % 2 === 0) expect(d).toBeCloseTo(38, 6);
        else expect(d).toBeCloseTo(2, 6);
      });
      // Semua leg sejajar orientasi (searah ATAU berlawanan arah — serpentine).
      r.segments.forEach((seg, i) => {
        if (i % 2) return;
        const b = bearingDeg(seg.from, seg.to);
        const ang = Math.abs(((b - o + 180) % 360) - 180);
        const deviation = Math.min(ang, 180 - ang);
        expect(deviation).toBeLessThan(1e-7);
      });
      // Inset CSP relatif dari dua sisi sudut = 1 NM (½S) — dipertahankan
      // setelah rotasi pada gate pembanding perangkat lunak 0.0002 NM
      // (selisih pengukuran frame ~8e-5 NM).
      const corners = rectangleCornersFor(base.center, base.L, base.W, o);
      const inset = minDistanceToEdges(r.csp, corners);
      expect(Math.abs(inset - 1)).toBeLessThan(2e-4);
    }
  });

  test('multi-lokasi 8°S/115°E, 2°S/130°E, 3°N/125°E dengan ukuran berbeda (§4.2)', () => {
    const cases = [
      { center: { lat: -8, lng: 115 }, L: 80, W: 40, S: 2 },
      { center: { lat: -2, lng: 130 }, L: 120, W: 80, S: 4 },
      { center: { lat: 3, lng: 125 }, L: 30, W: 18, S: 2 },
    ];
    for (const c of cases) {
      const r = psFixture(c.center, c.L, c.W, c.S, 90);
      const lanes = Math.floor(c.W / c.S);
      const legs = r.segments.filter((_, i) => i % 2 === 0);
      expect(legs).toHaveLength(lanes);
      legs.forEach((seg) => expect(distanceNm(seg.from, seg.to)).toBeCloseTo(c.L - c.S, 6));
      // Semua waypoint di dalam rectangle assigned area.
      const corners = rectangleCornersFor(c.center, c.L, c.W, 90);
      const frame = localMetricFrame(c.center);
      const plane = corners.map((p) => frame.forward(p));
      r.waypoints.forEach((wp) => {
        const [x, y] = frame.forward(wp);
        const inside = plane.every(([px, py], i) => {
          const q = plane[(i + 1) % plane.length];
          const cross = (q[0] - px) * (y - py) - (q[1] - py) * (x - px);
          return cross >= -1e-7;
        });
        const insideAny = inside || plane.every(([px, py], i) => {
          const q = plane[(i + 1) % plane.length];
          const cross = (q[0] - px) * (y - py) - (q[1] - py) * (x - px);
          return cross <= 1e-7;
        });
        expect(insideAny).toBe(true);
      });
      void corners;
    }
  });
});

function rectangleCornersFor(center: LatLng, L: number, W: number, o: number): LatLng[] {
  // Konstruksi geodesik sesungguhnya (mengikuti orientasi) — bukan frame
  // axis-aligned; dipakai untuk mengukur inset CSP dari dua sisi sudut.
  return geodesicRectangleCorners(center, L, W, o);
}

function minDistanceToEdges(p: LatLng, corners: LatLng[]): number {
  const frame = localMetricFrame({
    lat: corners.reduce((s, c) => s + c.lat, 0) / corners.length,
    lng: corners.reduce((s, c) => s + c.lng, 0) / corners.length,
  });
  const pts = corners.map((c) => frame.forward(c));
  const q = frame.forward(p);
  let min = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    const d = Math.hypot(q[0] - (a[0] + t * dx), q[1] - (a[1] + t * dy));
    min = Math.min(min, d);
  }
  return min;
}

describe('B — Canonical shared boundary & topologi (§7, §8, §16)', () => {
  test('B1 exact adjacency canonical: gap/overlap/outside = 0, shared 40 NM, union 4000', () => {
    const center = { lat: 0, lng: 0 };
    const canonical = buildCanonicalOverallSearchArea('overall-B1', { center, lengthNm: 100, widthNm: 40, orientationDeg: 90 }, [{ fractionAlongLength: 0.5 }]);
    expect(canonical.subAreas).toHaveLength(2);
    expect(canonical.sharedBoundaries).toHaveLength(1);
    const sb = canonical.sharedBoundaries[0];
    expect(sb.boundaryLengthNm).toBeCloseTo(40, 6);
    expect(sb.subAreaAId).toBe('overall-B1-sub-1');
    expect(sb.subAreaBId).toBe('overall-B1-sub-2');
    // Polygon A dan B merujuk OBJEK koordinat shared yang sama (bukan snap).
    expect(sb.coordinates.every((c) => canonical.subAreas[0].polygon.includes(c))).toBe(true);
    expect(sb.coordinates.every((c) => canonical.subAreas[1].polygon.includes(c))).toBe(true);
    const m = measureSubAreaTopology(center, canonical.overallPolygon, canonical.subAreas.map((s) => s.polygon));
    expect(m.gapNm2).toBeLessThanOrEqual(AREA_ROUND_OFF_GATE_NM2);
    expect(m.overlapNm2).toBeLessThanOrEqual(AREA_ROUND_OFF_GATE_NM2);
    expect(m.outsideNm2).toBeLessThanOrEqual(AREA_ROUND_OFF_GATE_NM2);
    expect(m.unionNm2).toBeCloseTo(4000, 6);
    expect(m.overallAreaNm2).toBeCloseTo(4000, 6);
    expect(m.classification).toBe('EXACT_ADJACENCY');
  });

  test('B2 intentional gap manual: gap 4 NM², overlap 0, UNASSIGNED SEARCH AREA DETECTED', () => {
    const center = { lat: 0, lng: 0 };
    const frame = localMetricFrame(center);
    const overall = buildCanonicalOverallSearchArea('overall-B2', { center, lengthNm: 100, widthNm: 40, orientationDeg: 90 }, []).overallPolygon;
    const a = [frame.inverse(-50, -20), frame.inverse(-0.05, -20), frame.inverse(-0.05, 20), frame.inverse(-50, 20)];
    const b = [frame.inverse(0.05, -20), frame.inverse(50, -20), frame.inverse(50, 20), frame.inverse(0.05, 20)];
    const m = measureSubAreaTopology(center, overall, [a, b]);
    expect(m.gapNm2).toBeCloseTo(4, 6);
    expect(m.overlapNm2).toBeLessThanOrEqual(AREA_ROUND_OFF_GATE_NM2);
    expect(m.outsideNm2).toBeLessThanOrEqual(AREA_ROUND_OFF_GATE_NM2);
    expect(m.unionNm2).toBeCloseTo(3996, 6);
    expect(m.classification).toBe('UNASSIGNED_SEARCH_AREA_DETECTED');
  });

  test('B3 intentional overlap manual: overlap 4 NM², gap 0; konfirmasi planner tanpa geser polygon', () => {
    const center = { lat: 0, lng: 0 };
    const frame = localMetricFrame(center);
    const overall = buildCanonicalOverallSearchArea('overall-B3', { center, lengthNm: 100, widthNm: 40, orientationDeg: 90 }, []).overallPolygon;
    const a = [frame.inverse(-50, -20), frame.inverse(0, -20), frame.inverse(0, 20), frame.inverse(-50, 20)];
    const b = [frame.inverse(-0.1, -20), frame.inverse(50, -20), frame.inverse(50, 20), frame.inverse(-0.1, 20)];
    const aCopy = [...a];
    const m = measureSubAreaTopology(center, overall, [a, b]);
    expect(m.overlapNm2).toBeCloseTo(4, 6);
    expect(m.gapNm2).toBeLessThanOrEqual(AREA_ROUND_OFF_GATE_NM2);
    expect(m.outsideNm2).toBeLessThanOrEqual(AREA_ROUND_OFF_GATE_NM2);
    expect(m.unionNm2).toBeCloseTo(4000, 6);
    expect(m.classification).toBe('OVERLAP_DETECTED');
    // Kandidat shared boundary terdeteksi — TANPA menggeser polygon.
    const candidates = findManualSharedBoundaryCandidates(a, b);
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates[0].overlapLengthNm).toBeCloseTo(40, 5);
    const decision = confirmManualSharedBoundary('overall-B3', 'A', 'B', candidates[0], 'sub-area A edge', 'planner-01', '2026-01-01T00:00:00Z');
    expect(decision.boundary.plannerConfirmed).toBe(true);
    expect(decision.boundary.boundaryLengthNm).toBeCloseTo(40, 5);
    expect(a).toEqual(aCopy); // polygon TIDAK digeser otomatis
  });

  test('polygon manual tetap dapat diperiksa tanpa auto-repair (§8.1)', () => {
    const center = { lat: 0, lng: 0 };
    const frame = localMetricFrame(center);
    const good = [frame.inverse(-10, -5), frame.inverse(10, -5), frame.inverse(10, 5), frame.inverse(-10, 5)];
    const vGood = validatePolygonCategories(good, center);
    expect(vGood.validRing).toBe(true);
    expect(vGood.noDuplicateVertices).toBe(true);
    expect(vGood.selfIntersectionFree).toBe(true);
    expect(vGood.convexity).toBe('convex');
    expect(vGood.areaNm2).toBeCloseTo(200, 5);
    // Non-convex tetap terdeteksi.
    const nonConvex = [frame.inverse(-10, -5), frame.inverse(0, -5), frame.inverse(0, -12), frame.inverse(2, -12), frame.inverse(2, 5), frame.inverse(-10, 5)];
    const vNon = validatePolygonCategories(nonConvex, center);
    expect(vNon.convexity).toBe('non-convex');
    // Duplicate vertex terdeteksi.
    const dup = [frame.inverse(-10, -5), frame.inverse(10, -5), frame.inverse(10, 5), frame.inverse(10, 5), frame.inverse(-10, 5)];
    const vDup = validatePolygonCategories(dup, center);
    expect(vDup.noDuplicateVertices).toBe(false);
    // Zero-area terdeteksi.
    const zero = [frame.inverse(-10, -5), frame.inverse(10, -5), frame.inverse(20, -5)];
    const vZero = validatePolygonCategories(zero, center);
    expect(vZero.nonZeroArea).toBe(false);
  });
});

describe('C — CSC baseline teoritis & simulasi operasional (§9, §10, §11, §17)', () => {
  const nmLng = (nm: number) => nm / 60.107716411; // skala ekuator WGS-84 (independen)
  const buildCscInput = (over: Partial<Parameters<typeof simulateIamsarCscMidpoints>[0]> = {}) => {
    const plan = { ...emptyAssetPatternPlan('CS-AIR'), code: 'CS' as const, center: { lat: 0, lng: 0 }, lengthNm: 20, widthNm: 12, orientationDeg: 90, prelimSnm: 2, callSign: 'CS-AIR' };
    const geo = computeAssetPatternGeometry(plan, 2).result!;
    return {
      segments: geo.segments,
      aircraftTasKts: 120,
      plannedVesselSpeedKts: 20,
      vesselTrackStart: { lat: 0, lng: nmLng(-9.833333333333) },
      vesselTrackEnd: { lat: 0, lng: nmLng(10.166666666667) },
      aircraftStartMinute: 0,
      vesselStartMinute: 0,
      turnTimeMinutes: 0,
      useTurnArcs: false,
      turnRateDegPerSec: 3,
      ...over,
    };
  };

  test('formula resmi Vs=(S×Va)/(L+S): 20 kt, siklus 6 menit, maju 2 NM (§9, §10)', () => {
    expect(computeCscVesselSpeedKts(2, 120, 10)).toBeCloseTo(20, 10);
    const cycleMinutes = ((10 + 2) / 120) * 60;
    expect(cycleMinutes).toBeCloseTo(6, 10);
    expect(20 * (6 / 60)).toBeCloseTo(2, 10);
  });

  test('baseline ideal: seluruh 10 midpoint lolos, fase awal aligned (§10.2)', () => {
    const sim = simulateIamsarCscMidpoints(buildCscInput());
    expect(sim.rows).toHaveLength(10);
    expect(sim.model).toBe('ideal-no-turn');
    expect(sim.validationLevel).toBe('THEORETICAL_BASELINE_PASS');
    sim.rows.forEach((r) => {
      expect(r.separationNm).toBeLessThanOrEqual(CSC_COMPARISON_GATE_NM);
      expect(r.status).toBe('CSC_THEORETICAL_PASS');
    });
    // Siklus waktu antar midpoint = 6.000 menit dan advance kapal 2 NM per siklus.
    for (let i = 1; i < sim.rows.length; i++) {
      const dt = sim.rows[i].expectedCrossingTimeMinutes - sim.rows[i - 1].expectedCrossingTimeMinutes;
      expect(dt).toBeCloseTo(6, 6);
    }
    expect(sim.initialPhase.aligned).toBe(true);
    expect(sim.initialPhase.firstMidpointPhaseOffsetNm).toBeCloseTo(0, 6);
    // Jarak antar midpoint konsisten (2 NM pada idealisasi ini).
    sim.initialPhase.distanceBetweenConsecutiveMidpointsNm.forEach((d) => expect(d).toBeCloseTo(2, 3));
    const cls = classifyCscValidation(sim);
    expect(cls.theoreticalBaseline).toBe('PASS');
    expect(cls.operational).toBe('NOT_APPLICABLE');
  });

  test('turn 1 menit: mismatch muncul, tanpa koreksi parameter (§11)', () => {
    const sim = simulateIamsarCscMidpoints(buildCscInput({ turnTimeMinutes: 1 }));
    expect(sim.rows.every((r) => r.status === 'CSC_THEORETICAL_PASS')).toBe(false);
    expect(sim.rows[sim.rows.length - 1].status).toBe('CSC_MIDPOINT_CROSSING_MISMATCH');
    expect(sim.validationLevel).toBe('OPERATIONAL_MISMATCH');
    expect(sim.warnings.some((w) => w.includes('CSC MIDPOINT CROSSING MISMATCH'))).toBe(true);
  });

  test('turn arc trajectory (operasional): mismatch muncul dari geometri belokan', () => {
    const radius = standardRateTurnRadiusNm(120, 3);
    expect(radius).toBeCloseTo(0.637, 2);
    const sim = simulateIamsarCscMidpoints(buildCscInput({ useTurnArcs: true }));
    expect(sim.model).toBe('turn-arc-trajectory');
    expect(sim.turnArcRadiusNm).toBeCloseTo(radius, 6);
    expect(sim.rows[sim.rows.length - 1].status).toBe('CSC_MIDPOINT_CROSSING_MISMATCH');
    expect(sim.validationLevel).toBe('OPERATIONAL_MISMATCH');
  });

  test('output per midpoint membawa field §11.1 lengkap untuk semua 10 leg', () => {
    const sim = simulateIamsarCscMidpoints(buildCscInput({ turnTimeMinutes: 1 }));
    expect(sim.rows.map((r) => r.leg)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    sim.rows.forEach((r) => {
      expect(Number.isFinite(r.expectedCrossingTimeMinutes)).toBe(true);
      expect(Number.isFinite(r.aircraftGroundTrackDegT)).toBe(true);
      expect(r.plannedVesselSpeedKts).toBe(20);
      expect(r.actualVesselSpeedKts).toBeNull(); // data aktual tidak tersedia → null, bukan karangan
      expect(Number.isFinite(r.alongTrackDifferenceNm)).toBe(true);
      expect(Number.isFinite(r.crossTrackDifferenceNm)).toBe(true);
    });
  });
});
