/**
 * MONTE CARLO — uji angin lapisan atas (rata-rata berbobot, §2.2 keputusan §8 no.1).
 * Jalankan: bun test tests/montecarlo/mcAloft.test.ts
 */
import { describe, expect, test } from 'bun:test';

import {
  levelsForScenario,
  manualWindAloft,
  weightedMeanWind,
} from '../../src/montecarlo/providers/aloft';

describe('Pemilihan level tekanan per skenario', () => {
  test('helikopter maksimum 700 hPa', () => {
    const lv = levelsForScenario('helikopter', 2000);
    expect(lv).toContain(1000);
    expect(lv).toContain(700);
    expect(lv).not.toContain(650);
  });
  test('sayap tetap sampai 250/200 hPa sesuai pilihan', () => {
    const lv250 = levelsForScenario('sayap-tetap', 35000, 250);
    expect(lv250).toContain(250);
    expect(lv250).not.toContain(200);
    const lv200 = levelsForScenario('sayap-tetap', 35000, 200);
    expect(lv200).toContain(200);
  });
  test('level selalu memuat 1000 hPa (permukaan) dan angin 10 m di UI', () => {
    for (const lv of levelsForScenario('helikopter', 30000)) {
      expect(lv).toBeLessThanOrEqual(1000);
    }
    expect(levelsForScenario('helikopter', 30000)).toContain(1000);
  });
});

describe('Rata-rata angin berbobot ketinggian (Appendix K — integral lapisan)', () => {
  test('angin seragam di semua level → rata-rata = nilai tersebut', () => {
    const profile = [
      { heightM: 10, speedKts: 30, dirDeg: 90 },
      { heightM: 3000, speedKts: 30, dirDeg: 90 },
    ];
    const m = weightedMeanWind(profile, 2000);
    expect(m.speedKts).toBeCloseTo(30, 3);
    expect(m.dirDeg).toBeCloseTo(90, 1);
  });
  test('ketinggian insiden membatasi profil (tidak merata-rata di atasnya)', () => {
    const profile = [
      { heightM: 10, speedKts: 20, dirDeg: 90 },
      { heightM: 1000, speedKts: 20, dirDeg: 90 },
      { heightM: 3000, speedKts: 100, dirDeg: 90 },
    ];
    const m = weightedMeanWind(profile, 1000);
    expect(m.speedKts).toBeCloseTo(20, 3);
  });
  test('lapisan tebal mendominasi: profil angin 10→60 kt naik, rata-rata tinggi > rata-rata rendah', () => {
    const profile = [
      { heightM: 0, speedKts: 10, dirDeg: 90 },
      { heightM: 9000, speedKts: 60, dirDeg: 90 },
    ];
    const high = weightedMeanWind(profile, 9000).speedKts;
    const low = weightedMeanWind(profile, 1000).speedKts;
    expect(high).toBeGreaterThan(low);
    expect(high).toBeGreaterThan(30); // dekat nilai atas (integral ramp)
    expect(low).toBeLessThan(20); // dekat nilai bawah
  });
  test('rata-rata VEKTOR: dua lapisan arah berlawanan → lemah', () => {
    const profile = [
      { heightM: 0, speedKts: 40, dirDeg: 90 },
      { heightM: 2000, speedKts: 40, dirDeg: 270 }, // berlawanan (menuju barat)
    ];
    const m = weightedMeanWind(profile, 2000);
    expect(m.speedKts).toBeLessThan(5);
  });
  test('profil linear 10→50 kt dari 0→4000 m, insiden 4000 → rata-rata ≈ 30', () => {
    const profile = [
      { heightM: 0, speedKts: 10, dirDeg: 0 },
      { heightM: 4000, speedKts: 50, dirDeg: 0 },
    ];
    const m = weightedMeanWind(profile, 4000);
    expect(m.speedKts).toBeCloseTo(30, 0);
  });
});

describe('Profil manual (cadangan offline)', () => {
  test('manualWindAloft menghitung rata-rata + atribusi manual (arah DATANG)', () => {
    const r = manualWindAloft(
      [
        { heightM: 10, speedKts: 15, dirDeg: 60 },
        { heightM: 1000, speedKts: 25, dirDeg: 60 },
      ],
      3000,
    );
    expect(r.provider).toBe('manual');
    expect(r.meanSpeedKts).toBeGreaterThan(15);
    expect(r.meanDirDeg).toBeCloseTo(60, 1);
    expect(r.attribution).toContain('manual');
  });
});
