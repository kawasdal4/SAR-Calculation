/**
 * MONTE CARLO — uji kontur & grid POC (spesifikasi §3.6, §6.5).
 * Jalankan: bun test tests/montecarlo/mcContours.test.ts
 */
import { describe, expect, test } from 'bun:test';

import {
  assemblePolygons,
  computeCommonGrid,
  computePocGrid,
  contourConfidenceArea,
  contourFromBinary,
  selectInsideCells,
  unionInsideSets,
} from '../../src/montecarlo/contours';
import { runMonteCarlo } from '../../src/montecarlo/engine';
import { buildGeoJson } from '../../src/montecarlo/exports';
import { mulberry32 } from '../../src/montecarlo/prng';
import type { McParams } from '../../src/montecarlo/types';

/** Awan partikel sintetis: pseudo-normal di sekitar (0,0) NM. */
function cloud(n: number, sigmaNm: number, seed = 7): { xs: Float32Array; ys: Float32Array } {
  const u = mulberry32(seed);
  const xs = new Float32Array(n);
  const ys = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let k = 0; k < 4; k++) r += u(); // approx normal (CLT)
    const rad = (r - 2) * 2 * sigmaNm;
    const th = u() * Math.PI * 2;
    xs[i] = rad * Math.cos(th);
    ys[i] = rad * Math.sin(th);
  }
  return { xs, ys };
}

const DATUM = { lat: -6.1, lon: 112.3 };

describe('Grid POC', () => {
  test('POC per sel = jumlah partikel ÷ N (total ≈ 1)', () => {
    const { xs, ys } = cloud(2000, 5);
    const g = computePocGrid(xs, ys, null, DATUM.lat, DATUM.lon, 0.05);
    let sum = 0;
    for (let i = 0; i < g.poc.length; i++) sum += g.poc[i];
    expect(sum).toBeCloseTo(1, 3);
  }, 120000);
  test('grid bersama (fixed) memaksa dimensi identik antar snapshot', () => {
    const a = cloud(500, 3, 1);
    const b = cloud(500, 8, 2);
    const fixed = computeCommonGrid(
      [a.xs, b.xs],
      [a.ys, b.ys],
      DATUM.lat,
      DATUM.lon,
      0.05,
    );
    const ga = computePocGrid(a.xs, a.ys, null, DATUM.lat, DATUM.lon, 0.05, fixed);
    const gb = computePocGrid(b.xs, b.ys, null, DATUM.lat, DATUM.lon, 0.05, fixed);
    expect(ga.nx).toBe(gb.nx);
    expect(ga.ny).toBe(gb.ny);
    expect(ga.minLat).toBe(gb.minLat);
  }, 120000);
});

describe('Ambang X% dan kontur (§3.6)', () => {
  test('sel inside memuat ≥ X% massa dan < 99%', () => {
    const { xs, ys } = cloud(2000, 5);
    const g = computePocGrid(xs, ys, null, DATUM.lat, DATUM.lon, 0.05);
    const inside = selectInsideCells(g, 95);
    let acc = 0;
    for (let i = 0; i < inside.length; i++) if (inside[i]) acc += g.poc[i];
    expect(acc).toBeGreaterThanOrEqual(0.95);
    expect(acc).toBeLessThan(0.99);
  }, 120000);
  test('kontur 95% menghasilkan poligon; luas poligon ≈ luas sel inside (toleransi ±15%)', () => {
    const { xs, ys } = cloud(2000, 5);
    const g = computePocGrid(xs, ys, null, DATUM.lat, DATUM.lon, 0.05);
    const cont = contourConfidenceArea(g, 95, DATUM.lat);
    expect(cont.polygons.length).toBeGreaterThan(0);
    // luas sel inside: jumlah sel × luas satu sel (NM², koreksi cos lat)
    let insideCount = 0;
    for (let i = 0; i < cont.insideCells.length; i++) if (cont.insideCells[i]) insideCount++;
    const midLat = g.minLat + (g.ny * g.cellDeg) / 2;
    const cosLat = Math.cos((midLat * Math.PI) / 180);
    const cellNm2 = 60 * g.cellDeg * (60 * (g.cellDeg / cosLat));
    const insideArea = insideCount * cellNm2;
    const ratio = cont.areaNm2 / insideArea;
    // kontur marching squares + Chaikin menghaluskan tepi tangga — luas harus
    // dekat luas sel (spesifikasi: "dalam toleransi terhadap luas sel grid")
    expect(ratio).toBeGreaterThan(0.85);
    expect(ratio).toBeLessThan(1.15);
  }, 120000);
  test('envelope (union) selalu ⊇ snapshot akhir; luas ≥', () => {
    const a = cloud(500, 3, 3);
    const b = cloud(500, 5, 4); // awan kedua lebih lebar
    const fixed = computeCommonGrid([a.xs, b.xs], [a.ys, b.ys], DATUM.lat, DATUM.lon, 0.05);
    const ga = computePocGrid(a.xs, a.ys, null, DATUM.lat, DATUM.lon, 0.05, fixed);
    const gb = computePocGrid(b.xs, b.ys, null, DATUM.lat, DATUM.lon, 0.05, fixed);
    const ia = selectInsideCells(ga, 95);
    const ib = selectInsideCells(gb, 95);
    const union = unionInsideSets([ia, ib]);
    const contE = contourFromBinary(gb, union, DATUM.lat);
    const contB = contourConfidenceArea(gb, 95, DATUM.lat);
    expect(contE.areaNm2).toBeGreaterThanOrEqual(contB.areaNm2 * 0.98);
    for (let i = 0; i < ib.length; i++) {
      if (ib[i]) expect(union[i]).toBe(1);
    }
  }, 120000);
});

describe('Poligon: orientasi, lubang, pulau (§3.7)', () => {
  test('ring luar CCW (shoelace positif), lubang CW', () => {
    const outer: [number, number][] = [
      [0, 0], [0, 1], [1, 1], [1, 0], [0, 0],
    ];
    const hole: [number, number][] = [
      [0.4, 0.4], [0.6, 0.4], [0.6, 0.6], [0.4, 0.6], [0.4, 0.4],
    ];
    const polys = assemblePolygons([{ pts: hole }, { pts: outer }]);
    expect(polys.length).toBe(1);
    const [o, h] = polys[0];
    const shoelace = (pts: [number, number][]): number => {
      let s = 0;
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[(i + 1) % pts.length];
        s += x1 * y2 - x2 * y1;
      }
      return s / 2;
    };
    expect(shoelace(o.pts)).toBeGreaterThan(0);
    expect(shoelace(h.pts)).toBeLessThan(0);
  });
  test('dua pulau terpisah → dua poligon', () => {
    const islandA: [number, number][] = [[0, 0], [0, 0.5], [0.5, 0.5], [0.5, 0], [0, 0]];
    const islandB: [number, number][] = [[2, 2], [2, 2.5], [2.5, 2.5], [2.5, 2], [2, 2]];
    const polys = assemblePolygons([{ pts: islandA }, { pts: islandB }]);
    expect(polys.length).toBe(2);
  }, 120000);
});

describe('GeoJSON ekspor valid (§6.5)', () => {
  test('buildGeoJson menghasilkan FeatureCollection dengan properti lengkap', () => {
    const p = (over: Partial<McParams> = {}): McParams => ({
      datumLat: DATUM.lat,
      datumLon: DATUM.lon,
      tDistress: { local: '2026-11-20T06:00', tz: 'WIB' },
      tDatum: { local: '2026-11-20T18:00', tz: 'WIB' },
      horizonsHours: [24],
      skenario: 'maritim',
      incidentAltitudeFt: 0,
      aircraft: 'helikopter',
      objectCategoryId: 'n3-fv-debris',
      positionErrorNm: 2,
      timeErrorHours: 0,
      windForecastErrorKts: 8,
      currentErrorKts: 0.5,
      particles: 500,
      dtMinutes: 60,
      seed: 11,
      confidencePct: 95,
      gridCellDeg: 0.05,
      sumber: 'manual',
      manual: { windSpeedKts: 20, windDirDeg: 90, currentSpeedKts: 1, currentDirDeg: 90 },
      addWindCurrent: true,
      errorConversion: 'iamsar_radial',
      ar1Enabled: false,
      ar1Phi: 0.7,
      ...over,
    });
    const result = runMonteCarlo(p(), null, { onProgress: () => undefined, shouldCancel: () => false });
    const gj = JSON.parse(buildGeoJson(result)) as {
      type: string;
      features: { type: string; properties: Record<string, unknown>; geometry: { type: string } }[];
    };
    expect(gj.type).toBe('FeatureCollection');
    expect(gj.features.length).toBeGreaterThan(2);
    const poly = gj.features.find(
      (f) => f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon',
    );
    expect(poly).toBeDefined();
    expect(poly!.properties.jenis_area).toBeDefined();
    expect(poly!.properties.confidence_pct).toBe(95);
    expect(String(poly!.properties.sumber)).toContain('prediksi');
  });
});
