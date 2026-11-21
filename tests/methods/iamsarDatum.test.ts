/**
 * 6C — Uji golden engine Datum marine IAMSAR terhadap contoh masalah resmi
 * IAMSAR Vol II 2022 Appendix Q (F/V SAMPLE, hal. Q-1…Q-10; dibaca dari PDF
 * resmi docs/iamsar/IAMSAR_2022_Vol_II.pdf, 2026-11-21).
 *
 * Angka sumber (worksheet kertas membulatkan nilai antara — DVe 0.597 ditulis
 * 0.60 lalu dikali interval; engine menghitung tanpa pembulatan antara,
 * sehingga hasil penuh beda ~0.5% dari kertas dan diuji dengan toleransi):
 *  - LKP 37-10N 065-45W @ 252145Z; commence search 261630Z → interval 18.75 h.
 *  - TWC 057°T @ 1.86 kts (TWCe 0.42); ASWDVe 0.3; LW kiri 324°T @ 1.3,
 *    kanan 064°T @ 1.3 (LWe 0.3).
 *  - Drift kiri 021°T @ 2.21 kts → 41.49 NM; kanan 060°T @ 3.15 kts → 59.14 NM.
 *  - Datum kiri 37-48.7N 065-26.3W; kanan 37-39.6N 064-40.5W; DD 37.5 NM.
 *  - X = 2.0 + 15%×184 = 29.6 NM; De = 18.75×0.6 = 11.25 NM; Y = 0.1 NM
 *    (GNSS) → E² = 1002.7 NM², E = 31.67 NM; SR = 37.5/31.67 = 1.18.
 */
import { describe, expect, test } from 'bun:test';
import {
  computeDVe,
  computeDe,
  computeDivergenceDistanceNm,
  computeInitialPositionError,
  computeMarineDatum,
  computeSearchFacilityError,
  computeSurfaceDrift,
} from '../../src/methods/iamsar/datum';
import {
  lookupDrErrorRateN3,
  lookupFixErrorN1,
  lookupFixErrorN2,
} from '../../src/methods/iamsar/tablesN';
import { computeE } from '../../src/lib/sar/geo';

// Posisi sample (derajat desimal): 37-10N = 37°10', 065-45W = 65°45'.
const LKP = { lat: 37 + 10 / 60, lng: -(65 + 45 / 60) };

describe('Tabel N-1/N-2/N-3 (App. N hal. N-4) — nilai resmi', () => {
  test('Table N-1 — fix error sarana navigasi tetap', () => {
    expect(lookupFixErrorN1('gnss')).toBe(0.1);
    expect(lookupFixErrorN1('radar')).toBe(1);
    expect(lookupFixErrorN1('visual-3line')).toBe(1);
    expect(lookupFixErrorN1('celestial-3line')).toBe(2);
    expect(lookupFixErrorN1('marine-radio-beacon')).toBe(4);
    expect(lookupFixErrorN1('loran-c')).toBe(1);
  });

  test('Table N-1 — INS (0.5 NM per jam tanpa update) & VOR/TACAN (3% jarak, min 0.5)', () => {
    expect(lookupFixErrorN1('ins', { insFlightHours: 3 })).toBe(1.5);
    expect(() => lookupFixErrorN1('ins')).toThrow();
    // 20 NM × 3% = 0.6 > 0.5 → 0.6; 10 NM × 3% = 0.3 < 0.5 → 0.5.
    expect(lookupFixErrorN1('vor', { vorTacanDistanceNm: 20 })).toBeCloseTo(0.6, 10);
    expect(lookupFixErrorN1('tacan', { vorTacanDistanceNm: 10 })).toBe(0.5);
    expect(() => lookupFixErrorN1('vor')).toThrow();
  });

  test('Table N-2 — fix error per tipe unit (sarana navigasi tak diketahui)', () => {
    expect(lookupFixErrorN2('ship')).toBe(5);
    expect(lookupFixErrorN2('military-submarine')).toBe(5);
    expect(lookupFixErrorN2('aircraft-heavy')).toBe(5);
    expect(lookupFixErrorN2('aircraft-twin')).toBe(10);
    expect(lookupFixErrorN2('boat')).toBe(15);
    expect(lookupFixErrorN2('submersible')).toBe(15);
    expect(lookupFixErrorN2('aircraft-single')).toBe(15);
  });

  test('Table N-3 — laju kesalahan DR (% jarak DR)', () => {
    expect(lookupDrErrorRateN3('ship')).toBe(5);
    expect(lookupDrErrorRateN3('aircraft-heavy')).toBe(5);
    expect(lookupDrErrorRateN3('aircraft-twin')).toBe(10);
    expect(lookupDrErrorRateN3('aircraft-single')).toBe(15);
    expect(lookupDrErrorRateN3('boat')).toBe(15);
    expect(lookupDrErrorRateN3('submersible')).toBe(15);
    expect(lookupDrErrorRateN3('military-submarine')).toBe(5);
  });
});

describe('Worksheet E (App. K-31) — komponen X, De, Y, E (golden Q-7/Q-9)', () => {
  test('X = A.1 + A.4 + A.5 — sample: 2.0 + 15%×184 = 29.6 NM', () => {
    expect(computeInitialPositionError({ fixErrorNm: 2.0, drRatePct: 15, drDistanceNm: 184 })).toBeCloseTo(29.6, 10);
    // Tanpa komponen DR/glide → X = fix error saja.
    expect(computeInitialPositionError({ fixErrorNm: 0.1 })).toBeCloseTo(0.1, 10);
  });

  test('Y = C.1 + C.4 — sample: 0.1 NM (GNSS, tanpa DR)', () => {
    expect(computeSearchFacilityError({ fixErrorNm: 0.1 })).toBeCloseTo(0.1, 10);
    // Dengan DR: 0.1 + 5%×100 = 5.1.
    expect(computeSearchFacilityError({ fixErrorNm: 0.1, drRatePct: 5, drDistanceNm: 100 })).toBeCloseTo(5.1, 10);
  });

  test('DVe = √(ASWDVe²+TWCe²+LWe²) — sample: √(0.3²+0.42²+0.3²) = 0.60 kts', () => {
    expect(computeDVe({ aswdVeKts: 0.3, twcErrorKts: 0.42, lwErrorKts: 0.3 })).toBeCloseTo(0.5970, 3);
  });

  test('De = interval × DVe — sample (kertas): 18.75 × 0.6 = 11.25 NM', () => {
    expect(computeDe(18.75, 0.6)).toBeCloseTo(11.25, 10);
  });

  test('E = √(X²+De²+Y²) — sample Q-9: E² = 1002.7 NM², E = 31.67 NM', () => {
    const e = computeE({ X: 29.6, De: 11.25, Y: 0.1 });
    expect(e.E2).toBeCloseTo(1002.7, 1);
    expect(e.E).toBeCloseTo(31.67, 2);
  });
});

describe('Datum worksheet marine (App. K-13) — drift & posisi (golden Q-2/Q-3)', () => {
  test('F.1/F.2 — drift TWC⊕LW: kiri 021°T @ 2.21, kanan 060°T @ 3.15', () => {
    const drift = computeSurfaceDrift(
      {
        twc: { dir: 57, mag: 1.86 },
        lwLeft: { dir: 324, mag: 1.3 },
        lwRight: { dir: 64, mag: 1.3 },
      },
      18.75,
    );
    expect(drift.left.dirDegT).toBeCloseTo(21.078, 2);
    expect(drift.left.speedKts).toBeCloseTo(2.2128, 3);
    expect(drift.right.dirDegT).toBeCloseTo(59.879, 2);
    expect(drift.right.speedKts).toBeCloseTo(3.1543, 3);
    // F.3 — jarak drift = kecepatan × interval (sample 41.49 / 59.14 NM).
    expect(drift.left.distNm).toBeCloseTo(41.49, 2);
    expect(drift.right.distNm).toBeCloseTo(59.14, 2);
  });
});

describe('Worksheet penuh A→H — computeMarineDatum (golden App. Q)', () => {
  const result = computeMarineDatum({
    startPos: LKP, // 37-10N 065-45W (Q-2)
    driftIntervalHours: 18.75,
    aswdVeKts: 0.3,
    twc: { dirDegT: 57, speedKts: 1.86, errorKts: 0.42 },
    lw: {
      left: { dirDegT: 324, speedKts: 1.3 },
      right: { dirDegT: 64, speedKts: 1.3 },
      errorKts: 0.3,
    },
    initial: { fixErrorNm: 2.0, drRatePct: 15, drDistanceNm: 184 },
    searchFacility: { fixErrorNm: 0.1 },
  });

  test('Komponen E — DVe/De/X/Y tanpa pembulatan antara', () => {
    expect(result.dveKts).toBeCloseTo(0.5970, 3);
    // Kertas: 18.75 × 0.6 = 11.25; engine: 18.75 × 0.5970 = 11.19.
    expect(result.deNm).toBeCloseTo(11.19, 2);
    expect(result.xNm).toBeCloseTo(29.6, 6);
    expect(result.yNm).toBeCloseTo(0.1, 6);
  });

  test('E penuh ≈ sample 31.67 (beda ~0.03 akibat pembulatan kertas DVe)', () => {
    // Engine tanpa pembulatan antara: E = √(29.6² + (18.75×0.59699)² + 0.1²) ≈ 31.646.
    expect(result.e.E).toBeCloseTo(31.646, 2);
    expect(Math.abs(result.e.E - 31.67)).toBeLessThan(0.05);
  });

  test('G — posisi datum WGS-84: kiri 37-48.7N 065-26.3W, kanan 37-39.6N 064-40.5W', () => {
    // Toleransi 0.05° ≈ 3 NM (kertas memplot dari grafik kertas).
    // Bentuk derajat-menit: 37° + 48.7' (floor = derajat, sisa × 60 = menit).
    expect(Math.floor(result.datumLeft.lat)).toBe(37);
    expect((result.datumLeft.lat % 1) * 60).toBeCloseTo(48.7, 1);
    expect(result.datumLeft.lat).toBeCloseTo(37 + 48.7 / 60, 2);
    expect(result.datumLeft.lng).toBeCloseTo(-(65 + 26.3 / 60), 2);
    expect(result.datumRight.lat).toBeCloseTo(37 + 39.6 / 60, 2);
    expect(result.datumRight.lng).toBeCloseTo(-(64 + 40.5 / 60), 2);
  });

  test('G.3/H — DD ≈ 37.5 NM dan SR ≈ 1.18', () => {
    expect(result.ddNm).toBeCloseTo(37.5, 0);
    expect(result.sr ?? 0).toBeCloseTo(1.18, 1);
    // DD dari koordinat sample (WGS-84 inverse) — konsistensi geodesi.
    const dd = computeDivergenceDistanceNm(
      { lat: 37 + 48.7 / 60, lng: -(65 + 26.3 / 60) },
      { lat: 37 + 39.6 / 60, lng: -(64 + 40.5 / 60) },
    );
    expect(dd).toBeCloseTo(37.5, 0);
  });
});
