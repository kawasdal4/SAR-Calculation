/**
 * 6E — Uji POD, effort & alokasi IAMSAR.
 * Nilai VERIFIED berasal dari formula worksheet App. L & contoh resmi
 * Appendix Q (F/V SAMPLE); nilai APPROX (kurva graf N-5/N-6/N-7/N-10)
 * diuji pada anchor manual + monotonisitas, dengan status jelas.
 */
import { describe, expect, test } from 'bun:test';
import {
  computeAreaSearchedNm2,
  computeCorrectedSweepWidthZta,
  computeCoverageFactor,
  computeCoverageFactorParallelSweep,
  computeCumulativeRelativeEffort,
  computeEffortFactor,
  computeOptimalCoverageFactor,
  computeOptimalSearchAreaNm2,
  computeOptimalSearchRadiusNm,
  computeOptimalTrackSpacingNm,
  computePodNormal,
  computePos,
  computeRelativeEffort,
  computeSearchEffortNm2,
  computeSearchEnduranceH,
  computeTotalAvailableEffortNm2,
  lookupFtN10,
  lookupOptimalSearchFactorLine,
  lookupOptimalSearchFactorPoint,
  lookupPodIdeal,
  updatePocAfterUnsuccessfulSearch,
} from '../../src/methods/iamsar/podEffort';
import { lookupFwN7, lookupWuN6 } from '../../src/methods/iamsar/sweepWidthN';

describe('Table N-10 — vegetation & high terrain (ft)', () => {
  test('nilai lengkap 4 objek × 3 terrain (hal. N-9)', () => {
    expect(lookupFtN10('person', 'light')).toBe(0.5);
    expect(lookupFtN10('person', 'moderate')).toBe(0.3);
    expect(lookupFtN10('person', 'heavy')).toBe(0.1);
    expect(lookupFtN10('vehicle', 'light')).toBe(0.7);
    expect(lookupFtN10('aircraft-lt5700kg', 'moderate')).toBe(0.4);
    expect(lookupFtN10('aircraft-gt5700kg', 'light')).toBe(0.8);
    expect(lookupFtN10('aircraft-gt5700kg', 'heavy')).toBe(0.1);
  });
});

describe('Worksheet Zta (App. L-2) — VERIFIED', () => {
  test('baris 6: T = 85% × min(endurance, daylight)', () => {
    expect(computeSearchEnduranceH(3.0, 7.5)).toBeCloseTo(2.55, 10);
    expect(computeSearchEnduranceH(4.0, 7.5)).toBeCloseTo(3.4, 10);
    expect(computeSearchEnduranceH(2.0, 5.0)).toBeCloseTo(1.7, 10); // daylight dibatasi
  });
  test('baris 12: W = Wu × fw × fv × ff — contoh App. Q', () => {
    // Q: C-130 (500 ft, vis 5 NM) Wu 5.0; P-3 (1000 ft) Wu 5.1; fw 0.9; fv=ff=1.0
    const wu1 = lookupWuN6('power-boat-24m', 500, 5);
    const wu2 = lookupWuN6('power-boat-24m', 1000, 5);
    expect(wu1).toBe(5.0);
    expect(wu2).toBe(5.1);
    const fw = lookupFwN7('moderate', 'other');
    expect(computeCorrectedSweepWidthZta(wu1, { fw, fv: 1.0, ff: 1.0 })).toBeCloseTo(4.5, 10);
    // 5.1 × 0.9 = 4.59 — worksheet manual membulatkan ke 4.6 sebelum menghitung
    // Z (Z2 = 200 × 3.4 × 4.6 = 3128); engine memakai presisi penuh.
    expect(computeCorrectedSweepWidthZta(wu2, { fw, fv: 1.0, ff: 1.0 })).toBeCloseTo(4.59, 10);
    // ff=0.9 bila lelah signifikan (baris 11)
    expect(computeCorrectedSweepWidthZta(5.0, { fw: 1.0, ff: 0.9 })).toBeCloseTo(4.5, 10);
  });
  test('baris 13-14: Z = V×T×W dan Zta = Σ Z — contoh App. Q + caption N-4', () => {
    expect(computeSearchEffortNm2(180, 2.55, 4.5)).toBeCloseTo(2065.5, 10);
    expect(computeSearchEffortNm2(200, 3.4, 4.6)).toBeCloseTo(3128, 10);
    expect(computeTotalAvailableEffortNm2([2065.5, 3128])).toBeCloseTo(5193.5, 10);
    // Caption Figure N-4: 8.5 h × 120 kts × 2 NM = 2040 NM²; kapal 12 kts → 204
    expect(computeSearchEffortNm2(120, 8.5, 2)).toBeCloseTo(2040, 10);
    expect(computeSearchEffortNm2(12, 8.5, 2)).toBeCloseTo(204, 10);
    // Caption Figure N-9 (area): 8.5 h × 120 kts × 2 NM S = 2040 NM²
    expect(computeAreaSearchedNm2(120, 8.5, 2)).toBeCloseTo(2040, 10);
  });
});

describe('Coverage factor (§4.6.13) — VERIFIED', () => {
  test('C = Z/A (contoh 1000/2000 = 0.5; 1000/1000 = 1.0)', () => {
    expect(computeCoverageFactor(1000, 2000)).toBeCloseTo(0.5, 10);
    expect(computeCoverageFactor(1000, 1000)).toBeCloseTo(1.0, 10);
  });
  test('C = W/S parallel sweep (contoh W=3, S=5 → 0.6)', () => {
    expect(computeCoverageFactorParallelSweep(3, 5)).toBeCloseTo(0.6, 10);
  });
});

describe('Effort allocation (App. L-9) — rantai golden App. Q', () => {
  test('fZp = E², Zr, Zrc (Q: E² dari komponen = 1002.73 → Zr 5.18)', () => {
    // E² dihitung dari komponen worksheet E: X²+De²+Y² = 29.6²+11.25²+0.1²
    // = 1002.7325 (dicetak 1002.7); E = √1002.7325 = 31.6659 (dicetak 31.66).
    const eExact = Math.sqrt(29.6 ** 2 + 11.25 ** 2 + 0.1 ** 2);
    expect(eExact).toBeCloseTo(31.6659, 3);
    const fz = computeEffortFactor('point', eExact);
    expect(fz).toBeCloseTo(1002.7325, 2);
    const zr = computeRelativeEffort(5193.5, fz);
    expect(zr).toBeCloseTo(5.18, 2);
    expect(computeCumulativeRelativeEffort(0, zr)).toBeCloseTo(5.18, 2);
    // garis: fZl = E × L
    expect(computeEffortFactor('line', 10, 5)).toBeCloseTo(50, 10);
  });
  test('fs → Ro → Ao → Co → So (Q: fs 1.1 normal, Ro 34.83, Ao 7464, Co 0.70)', () => {
    // APPROX graph lookup, anchor manual Q: Zrc 5.18 normal → fs 1.1
    const fs = lookupOptimalSearchFactorPoint(5.18, 'normal');
    expect(fs).not.toBeNull();
    expect(fs!).toBeGreaterThanOrEqual(1.08);
    expect(fs!).toBeLessThanOrEqual(1.12);
    const eExact = Math.sqrt(29.6 ** 2 + 11.25 ** 2 + 0.1 ** 2);
    const ro = computeOptimalSearchRadiusNm(fs!, eExact);
    expect(ro).toBeCloseTo(34.83, 1); // manual mencetak 34.83
    const ao = computeOptimalSearchAreaNm2('leeway', ro, { divergenceDistanceNm: 37.5 });
    // Manual mencetak 7464 (memakai Ro dibulatkan 34.83); nilai penuh 7465.6.
    expect(ao).toBeCloseTo(7465.6, 0);
    expect(computeOptimalSearchAreaNm2('point', ro)).toBeCloseTo(4 * ro ** 2, 6);
    expect(computeOptimalSearchAreaNm2('line', ro, { lineLengthNm: 10 })).toBeCloseTo(2 * ro * 10, 6);
    const co = computeOptimalCoverageFactor(5193.5, ao);
    expect(co).toBeCloseTo(0.7, 1);
    expect(computeOptimalTrackSpacingNm(4.5, co)).toBeCloseTo(6.47, 1); // manual 6.45 (pembulatan)
  });
});

describe('Optimal search factor graphs — APPROX (baca graf)', () => {
  test('Figure N-5/N-6: monotonisitas & batas graf (null, tanpa mengarang)', () => {
    expect(lookupOptimalSearchFactorPoint(0, 'normal')).toBe(0);
    const n = [1, 2, 3, 5, 8, 12, 18, 22, 36, 54].map(
      (z) => lookupOptimalSearchFactorPoint(z, 'normal')!,
    );
    for (let i = 1; i < n.length; i++) expect(n[i]).toBeGreaterThan(n[i - 1]);
    const i8 = [1, 2, 3, 5, 8, 12.7, 15.4, 30, 83].map(
      (z) => lookupOptimalSearchFactorPoint(z, 'ideal')!,
    );
    for (let j = 1; j < i8.length; j++) expect(i8[j]).toBeGreaterThan(i8[j - 1]);
    // di luar graf → null (normal > 18 di N-5, tapi lanjut N-6 sampai 54.2;
    // ideal > 83 habis graf)
    expect(lookupOptimalSearchFactorPoint(100, 'ideal')).toBeNull();
    expect(lookupOptimalSearchFactorPoint(60, 'normal')).toBeNull();
  });
  test('Figure N-7 (line datums): monotonisitas & keluar graf', () => {
    expect(lookupOptimalSearchFactorLine(1, 'normal')).toBeCloseTo(0.82, 3);
    const n = [0.5, 1, 2, 3, 4.78].map((z) => lookupOptimalSearchFactorLine(z, 'normal')!);
    for (let i = 1; i < n.length; i++) expect(n[i]).toBeGreaterThan(n[i - 1]);
    expect(lookupOptimalSearchFactorLine(5, 'normal')).toBeNull(); // habis di 4.78
    expect(lookupOptimalSearchFactorLine(4, 'ideal')).toBeNull(); // habis di 3.67
  });
});

describe('POD & POS (§4.6.14–4.6.16)', () => {
  test('POD normal = 1 − e^(−C) — VERIFIED (0.63 @ C=1; 50.2% @ C=0.696)', () => {
    expect(computePodNormal(1)).toBeCloseTo(0.632, 3);
    expect(computePodNormal(0.69574)).toBeCloseTo(0.5012, 3); // App. Q: 50.2%
    expect(computePodNormal(0)).toBe(0);
  });
  test('POD ideal (Figure N-10, APPROX): anchor §4.6.15(b) C=1 → 0.79', () => {
    expect(lookupPodIdeal(1)).not.toBeNull();
    expect(lookupPodIdeal(1)!).toBeGreaterThan(0.77);
    expect(lookupPodIdeal(1)!).toBeLessThan(0.81);
    expect(lookupPodIdeal(0)).toBe(0);
    expect(lookupPodIdeal(2)).not.toBeNull();
    expect(lookupPodIdeal(2.5)).toBeNull(); // graf hanya sampai C=2
  });
  test('POS = POC × POD dan pembaruan POC (§4.6.15-4.6.16)', () => {
    // Contoh §4.6.15(b): POC 0.65, C=1 → POS ideal 0.51, normal 0.41
    expect(computePos(0.65, 0.79)).toBeCloseTo(0.51, 2);
    expect(computePos(0.65, computePodNormal(1))).toBeCloseTo(0.41, 2);
    expect(updatePocAfterUnsuccessfulSearch(0.65, 0.5)).toBeCloseTo(0.325, 10);
  });
});
