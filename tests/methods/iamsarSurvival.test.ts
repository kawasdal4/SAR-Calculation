/**
 * 6F — Uji kurva lingkungan IAMSAR Figure N-13 & N-14 (App. N hal. N-19).
 *
 * VERIFIED: zona wind chill (teks & batas tangga tercetak) dan catatan wajib
 * Figure N-14 ("does NOT show a 'recommended search time'").
 * APPROX: kurva survival time hasil analisis piksel 200 dpi
 * (scripts/figN14_curve.json; kalibrasi label sumbu residu ≤ 2 px).
 */
import { describe, expect, test } from 'bun:test';
import {
  SURVIVAL_TIME_CURVE,
  WIND_CHILL_TEMP_COLUMNS_C,
  WIND_CHILL_ZONE_LABELS,
  lookupSurvivalTimeHours,
  lookupWindChillZone,
  selectWindChillTempColumnC,
} from '../../src/methods/iamsar/survivalN';

describe('Figure N-13 — Wind chill and frostbite (matriks zona tercetak)', () => {
  test('zona pada tiap kombinasi band angin × kolom suhu', () => {
    // wind 0 (band < 10 kts)
    expect(lookupWindChillZone(5, 10).zone).toBe('little-danger');
    expect(lookupWindChillZone(5, 0).zone).toBe('little-danger');
    expect(lookupWindChillZone(5, -12).zone).toBe('little-danger');
    expect(lookupWindChillZone(5, -23).zone).toBe('little-danger');
    expect(lookupWindChillZone(5, -35).zone).toBe('increased-danger');
    expect(lookupWindChillZone(5, -45).zone).toBe('increased-danger');
    // wind 10-20
    expect(lookupWindChillZone(15, -12).zone).toBe('little-danger');
    expect(lookupWindChillZone(15, -23).zone).toBe('increased-danger');
    expect(lookupWindChillZone(15, -35).zone).toBe('increased-danger');
    expect(lookupWindChillZone(15, -45).zone).toBe('great-danger');
    // wind 20-30
    expect(lookupWindChillZone(25, -12).zone).toBe('little-danger');
    expect(lookupWindChillZone(25, -23).zone).toBe('increased-danger');
    expect(lookupWindChillZone(25, -45).zone).toBe('great-danger');
    // wind 30-40+
    expect(lookupWindChillZone(35, 0).zone).toBe('little-danger');
    expect(lookupWindChillZone(35, -12).zone).toBe('increased-danger');
    expect(lookupWindChillZone(35, -23).zone).toBe('increased-danger');
    expect(lookupWindChillZone(35, -35).zone).toBe('great-danger');
    expect(lookupWindChillZone(45, -35).zone).toBe('great-danger');
    expect(lookupWindChillZone(45, -12).zone).toBe('increased-danger');
  });

  test('label zona persis seperti tercetak', () => {
    expect(lookupWindChillZone(15, -35).zoneLabel)
      .toBe('Increased danger of freezing of exposed flesh');
    expect(lookupWindChillZone(45, -45).zoneLabel)
      .toBe('Great danger of freezing of exposed flesh');
    expect(lookupWindChillZone(5, 10).zoneLabel)
      .toBe('Little danger for properly dressed persons');
    expect(WIND_CHILL_ZONE_LABELS['little-danger'])
      .toBe('Little danger for properly dressed persons');
  });

  test('meta hasil: band angin & kolom suhu terpilih', () => {
    const r = lookupWindChillZone(15, -30);
    expect(r.windBandKts).toBe(10);
    expect(r.tempColumnC).toBe(-35); // kolom terdekat: |-30 - (-35)| = 5 < |-30 - (-23)| = 7
    expect(r.zone).toBe('increased-danger'); // wind 10-20: -35 = increased
    const g = lookupWindChillZone(15, -45);
    expect(g.zone).toBe('great-danger');
  });

  test('konvensi aplikasi: kolom suhu terdekat dari 6 label tercetak', () => {
    expect(selectWindChillTempColumnC(3)).toBe(0);
    expect(selectWindChillTempColumnC(-5)).toBe(0);
    expect(selectWindChillTempColumnC(-6.5)).toBe(-12);
    expect(selectWindChillTempColumnC(-41)).toBe(-45);
    expect(WIND_CHILL_TEMP_COLUMNS_C).toEqual([10, 0, -12, -23, -35, -45]);
  });

  test('input tidak valid → error', () => {
    expect(() => lookupWindChillZone(-1, 10)).toThrow();
    expect(() => lookupWindChillZone(15, NaN)).toThrow();
  });
});

describe('Figure N-14 — Realistic upper limit of survival time (APPROX, baca graf)', () => {
  test('nilai anchor terukur (dari figN14_curve.json)', () => {
    expect(lookupSurvivalTimeHours(2.5)?.survivalTimeHours).toBeCloseTo(6.98, 2);
    expect(lookupSurvivalTimeHours(5)?.survivalTimeHours).toBeCloseTo(8.95, 2);
    expect(lookupSurvivalTimeHours(10.5)?.survivalTimeHours).toBeCloseTo(15.99, 2);
    expect(lookupSurvivalTimeHours(15.5)?.survivalTimeHours).toBeCloseTo(26.3, 2);
    expect(lookupSurvivalTimeHours(19.5)?.survivalTimeHours).toBeCloseTo(39.27, 2);
  });

  test('interpolasi linear antar anchor', () => {
    // antara 11.5 (17.71) dan 12.5 (19.53): pada 12.0 → 18.62
    expect(lookupSurvivalTimeHours(12.0)?.survivalTimeHours).toBeCloseTo(18.62, 2);
    // antara 7.5 (11.67) dan 8.5 (12.99): pada 8.0 → 12.33
    expect(lookupSurvivalTimeHours(8.0)?.survivalTimeHours).toBeCloseTo(12.33, 2);
  });

  test('di luar rentang kurva graf → null (tidak diekstrapolasi)', () => {
    expect(lookupSurvivalTimeHours(1.0)).toBeNull();
    expect(lookupSurvivalTimeHours(2.0)).toBeNull(); // kurva mulai ≈ 2.5 pada data terukur
    expect(lookupSurvivalTimeHours(20.0)).toBeNull();
    expect(lookupSurvivalTimeHours(25)).toBeNull();
  });

  test('catatan wajib graf: BUKAN recommended search time', () => {
    const r = lookupSurvivalTimeHours(10)!;
    expect(r.note).toContain('BUKAN');
    expect(r.note).toContain('recommended search time');
    expect(r.note).toContain('§3.8.8');
  });

  test('kurva monoton naik (air lebih hangat → waktu bertahan lebih lama)', () => {
    for (let i = 1; i < SURVIVAL_TIME_CURVE.length; i++) {
      expect(SURVIVAL_TIME_CURVE[i][1]).toBeGreaterThan(SURVIVAL_TIME_CURVE[i - 1][1]);
      expect(SURVIVAL_TIME_CURVE[i][0]).toBeGreaterThan(SURVIVAL_TIME_CURVE[i - 1][0]);
    }
  });

  test('input tidak valid → error', () => {
    expect(() => lookupSurvivalTimeHours(NaN)).toThrow();
  });
});
