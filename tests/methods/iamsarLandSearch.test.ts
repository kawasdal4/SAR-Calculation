/**
 * Test tab darat IAMSAR (panel N-9/N-10) + konsistensi dispatcher tab:
 * nilai tabel terdigitasi, perilaku sel "—" (null = manual tidak memberi),
 * rantai W = Wu × ft, dan daftar PANELS = trigger bar IAMSAR.
 */
import { describe, expect, test } from 'bun:test';
import { lookupWuN9, computeCorrectedSweepWidthNm } from '../../src/methods/iamsar/sweepWidthN';
import { lookupFtN10 } from '../../src/methods/iamsar/podEffort';

describe('IAMSAR darat (Tabel N-9/N-10)', () => {
  test('lookupWuN9: nilai VERIFIED + sel "—" = null tanpa interpolasi', () => {
    // Person 500 ft, vis 5 NM — baris terdigitasi Tabel N-9.
    expect(lookupWuN9('person', 500, 5)).toBe(0.4);
    // Person pada 1500/2000 ft = "—" di manual → null (anti-mengarang).
    expect(lookupWuN9('person', 1500, 5)).toBeNull();
    expect(lookupWuN9('person', 2000, 20)).toBeNull();
    // Aircraft ≥5700 kg 2000 ft, vis 20 NM — baris terdigitasi Tabel N-9.
    expect(lookupWuN9('aircraft-gt5700kg', 2000, 20)).toBe(3.5);
  });

  test('lookupFtN10: koreksi vegetasi/terrain per objek', () => {
    expect(lookupFtN10('person', 'light')).toBe(0.5);
    expect(lookupFtN10('person', 'moderate')).toBe(0.3);
    expect(lookupFtN10('person', 'heavy')).toBe(0.1);
    expect(lookupFtN10('aircraft-gt5700kg', 'light')).toBe(0.8);
  });

  test('rantai darat W = Wu × ft (computeCorrectedSweepWidthNm tanpa fs)', () => {
    const wu = lookupWuN9('vehicle', 1000, 10);
    if (wu === null) throw new Error('vehicle 1000/10 seharusnya ada di N-9');
    const w = computeCorrectedSweepWidthNm(wu, lookupFtN10('vehicle', 'moderate'));
    expect(w).toBeCloseTo(wu * 0.4, 10);
    expect(() => computeCorrectedSweepWidthNm(-1, 1)).toThrow();
  });
});
