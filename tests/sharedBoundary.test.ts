/**
 * TEST A (WAJIB) — Shared Boundary Detection (koreksi terarah §3).
 * Expected: hanya True Shared Boundary yang menjadi dasar Coordination Zone
 * otomatis; Near Adjacent = Planner Review tanpa polygon zona.
 */

import { describe, expect, it } from 'bun:test';
import { upsDirect } from '../src/lib/sar/upsGeodesic';
import type { LatLng } from '../src/lib/sar/geo';
import {
  classifySharedBoundary, primarySharedBoundaryLine,
  type IamsarBoundaryRelation,
} from '../src/methods/iamsar/sharedBoundary';
import { buildZonePolygonFromBoundary, type IamsarAdjacentPair } from '../src/methods/iamsar/deconfliction';

/** Rectangle geodesik 10×4 NM (E–W) berpusat di center. */
function rect(center: LatLng, lengthNm = 10, widthNm = 4, orientationDeg = 90): LatLng[] {
  const b = orientationDeg;
  const l = lengthNm / 2;
  const w = widthNm / 2;
  return [
    upsDirect(upsDirect(center, b, l), b + 90, w), upsDirect(upsDirect(center, b + 90, w), b + 180, l),
    upsDirect(upsDirect(center, b + 180, l), b + 270, w), upsDirect(upsDirect(center, b + 270, w), b, l),
  ];
}

const centerA: LatLng = { lat: -4, lng: 118 };
const centerAt = (eastNm: number): LatLng => upsDirect(centerA, 90, eastNm);

function pairFrom(relation: IamsarBoundaryRelation, boundaryLine: [LatLng, LatLng] | null, gapNm: number | null = null): IamsarAdjacentPair {
  return {
    sruAId: 'a1', sruBId: 'a2', subAreaAId: 'A', subAreaBId: 'B',
    detection: 'exact-edge', relation,
    boundaryLine: boundaryLine ?? [centerA, centerA],
    boundaryLengthNm: boundaryLine ? 1 : 0,
    gapNm, endpointSeparationNm: null, overlapLengthNm: boundaryLine ? 1 : 0,
  };
}

describe('TEST A — Shared Boundary Detection (koreksi §3)', () => {
  it('A1: dua polygon dengan shared boundary identik → True Shared Boundary', () => {
    const result = classifySharedBoundary(rect(centerA), rect(centerAt(10)));
    expect(result.relation).toBe('true-shared-boundary');
    expect(result.sharedBoundaryLengthNm).toBeGreaterThan(3.9);
    expect(result.sharedSegments.length).toBeGreaterThan(0);
    expect(primarySharedBoundaryLine(result)).not.toBeNull();
  });

  it('A2: perbedaan floating-point kecil pada endpoint → tetap True Shared Boundary', () => {
    const b = rect(centerAt(10)).map((p) => ({ lat: p.lat + 5e-7, lng: p.lng + 5e-7 }));
    const result = classifySharedBoundary(rect(centerA), b);
    expect(result.relation).toBe('true-shared-boundary');
    expect(result.sharedBoundaryLengthNm).toBeGreaterThan(3.9);
  });

  it('A3: dua polygon hanya bertemu di satu titik → Point Touch Only (bukan shared boundary)', () => {
    // B dibangun dari corner NE milik A SECARA EKSAK (koordinat objek sama):
    // B membentang ke timur dan selatan dari titik itu — kontak satu titik,
    // tanpa edge bersama (edges tidak kolinear).
    const rectA = rect(centerA);
    const corner = rectA[0]; // NE corner A (E→N)
    const rectB: LatLng[] = [
      corner,
      upsDirect(corner, 90, 4),
      upsDirect(upsDirect(corner, 90, 4), 180, 10),
      upsDirect(upsDirect(corner, 180, 10), 270, 4),
    ];
    const result = classifySharedBoundary(rectA, rectB);
    expect(result.relation).toBe('point-touch-only');
    expect(result.sharedBoundaryLengthNm).toBe(0);
  });

  it('A4: jarak 0,1 NM → Near Adjacent — Planner Review, jarak aktual ditampilkan', () => {
    const result = classifySharedBoundary(rect(centerA), rect(centerAt(10.1)));
    expect(result.relation).toBe('near-adjacent');
    expect(result.nearAdjacentCandidate).toBe(true);
    expect(result.minGapNm).not.toBeNull();
    expect(result.minGapNm!).toBeGreaterThan(0.09);
    expect(result.minGapNm!).toBeLessThan(0.11);
    expect(result.interpretation).toContain('Planner Review');
    expect(result.interpretation).toContain('bukan');
  });

  it('A5: jarak 0,49 NM → Near Adjacent', () => {
    const result = classifySharedBoundary(rect(centerA), rect(centerAt(10.49)));
    expect(result.relation).toBe('near-adjacent');
    expect(result.minGapNm!).toBeGreaterThan(0.48);
    expect(result.minGapNm!).toBeLessThan(0.50);
  });

  it('A6: jarak 0,5 NM tepat → masih Near Adjacent (≤ toleransi kandidat)', () => {
    const result = classifySharedBoundary(rect(centerA), rect(centerAt(10.5)));
    expect(result.relation).toBe('near-adjacent');
  });

  it('A7: jarak 0,51 NM → Separate Areas (melebihi toleransi kandidat)', () => {
    const result = classifySharedBoundary(rect(centerA), rect(centerAt(10.51)));
    expect(result.relation).toBe('separate-areas');
    expect(result.nearAdjacentCandidate).toBe(false);
    expect(result.interpretation).toContain('Separate Areas');
  });

  it('A8: dua polygon saling overlap → Overlapping Areas (konflik geometri, bukan adjacency)', () => {
    const result = classifySharedBoundary(rect(centerA), rect(centerAt(8)));
    expect(result.relation).toBe('overlapping-areas');
    expect(result.overlapAreaNm2).toBeGreaterThan(1);
    expect(result.interpretation).toContain('perbaiki pembagian area');
  });

  it('A9: polygon invalid → Invalid Geometry', () => {
    const result = classifySharedBoundary(rect(centerA), [centerA, centerAt(10)]);
    expect(result.relation).toBe('invalid-geometry');
    expect(result.geometryErrors.length).toBeGreaterThan(0);
  });

  it('A10: Coordination Zone HANYA dari True Shared Boundary; Near Adjacent → null (tanpa zona palsu)', () => {
    // True shared → polygon zona valid (lebar total 2 NM = ±1 NM per sisi).
    const truePair = pairFrom('true-shared-boundary', [centerA, upsDirect(centerA, 0, 4)]);
    const zone = buildZonePolygonFromBoundary(truePair, 2);
    expect(zone).not.toBeNull();
    expect(zone!.polygonValid).toBe(true);
    expect(zone!.widthInterpretation).toContain('lebar TOTAL');
    // Near Adjacent → TIDAK menghasilkan polygon zona (upsert kosong).
    const nearPair = pairFrom('near-adjacent', [centerA, upsDirect(centerA, 0, 4)], 0.3);
    expect(buildZonePolygonFromBoundary(nearPair, 2)).toBeNull();
    // Overlap/point-touch/separate → null juga.
    expect(buildZonePolygonFromBoundary(pairFrom('overlapping-areas', null), 2)).toBeNull();
    expect(buildZonePolygonFromBoundary(pairFrom('point-touch-only', null), 2)).toBeNull();
    expect(buildZonePolygonFromBoundary(pairFrom('separate-areas', null), 2)).toBeNull();
    expect(buildZonePolygonFromBoundary(pairFrom('invalid-geometry', null), 2)).toBeNull();
  });

  it('A11: interpretasi Near Adjacent tidak menyebut True Shared Boundary dan tidak menyarankan zona otomatis', () => {
    const result = classifySharedBoundary(rect(centerA), rect(centerAt(10.1)));
    expect(result.relation).toBe('near-adjacent');
    expect(result.interpretation.toLowerCase()).not.toContain('true shared boundary yang');
    expect(result.interpretation).toContain('jangan membuat Coordination Zone');
    expect(result.interpretation).toContain('jangan menerapkan offset zona');
  });
});
