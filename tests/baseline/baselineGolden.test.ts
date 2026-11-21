/**
 * TAHAP 2 — Uji baseline gabungan (hitung, geometri peta/UPS, sinkronisasi).
 * Setiap grup membandingkan output implementasi saat ini PERSIS (deep equal,
 * tanpa toleransi) dengan golden yang dibekukan sebelum refactor Tahap 3.
 */
import { describe, test, expect } from 'bun:test';
import {
  computeVectors, computeDrift, computeSweepEffort,
  computeAeroPatternsIntercept, computeGeometryUps, computeSync,
} from './scenarios';
import { loadGolden, canonical } from './helpers';

describe('Baseline AusSAR — perilaku sebelum refactor (TAHAP 2)', () => {
  test('1. Vektor & geodesi bola (normalize/UV/addVectors/distance/bearing/project/rectangleCorners)', () => {
    expect(canonical(computeVectors())).toEqual(loadGolden('vectors.json'));
  });

  test('2. Drift: ASW, AWA, WC (S&U), LW (raft+kapal nelayan), TWC, E, WS1 area, Datum K-13, Datum WS1', () => {
    expect(canonical(computeDrift())).toEqual(loadGolden('drift.json'));
  });

  test('3. Sweep width & effort: W ad-hoc, W2/W8 row, lookup I-3..I-8, effort, alokasi (point/divergence/line), POD', () => {
    expect(canonical(computeSweepEffort())).toEqual(loadGolden('sweep-effort.json'));
  });

  test('4. Aero drift (glide+parasut), heading→true, N-13, pola PS/CS/SS/VS/TS + clip, intercept 3 jenis', () => {
    expect(canonical(computeAeroPatternsIntercept())).toEqual(loadGolden('aero-patterns-intercept.json'));
  });

  test('5. Geometri peta/UPS: Vincenty WGS-84, grid UPS, rantai ADW + skala + anchor, plot UPS, kalibrasi scan 2&3 titik', () => {
    expect(canonical(computeGeometryUps())).toEqual(loadGolden('geometry-ups.json'));
  });

  test('6. Sinkronisasi: stateSync (merge/firstFilled), graf dependency + urutan eksekusi, producerOf, stateToCase', () => {
    expect(canonical(computeSync())).toEqual(loadGolden('sync.json'));
  });

  test('Determinisme: dua pemanggilan berturut-turut menghasilkan JSON identik', () => {
    expect(JSON.stringify(computeDrift())).toBe(JSON.stringify(computeDrift()));
    expect(JSON.stringify(computeGeometryUps())).toBe(JSON.stringify(computeGeometryUps()));
  });
});
