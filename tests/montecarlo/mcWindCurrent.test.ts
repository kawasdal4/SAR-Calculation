/**
 * MONTE CARLO — uji wind current Figure N-1 + aturan lintang (§2.1, §3.3).
 * Jalankan: bun test tests/montecarlo/mcWindCurrent.test.ts
 */
import { describe, expect, test } from 'bun:test';

import { dirToUV, windCurrent } from '../../src/montecarlo/leeway';

describe('Wind current Fig N-1: WC = 0,03576 × U', () => {
  test('WC pada 20 kt → 0,715 kt (spesifikasi §5)', () => {
    expect(windCurrent(20, 90, 0).speedKts).toBeCloseTo(0.715, 3);
  });
  test('WC pada 0 kt → 0; pada 35 kt → 1,2516 kt', () => {
    expect(windCurrent(0, 0, 0).speedKts).toBe(0);
    expect(windCurrent(35, 0, 0).speedKts).toBeCloseTo(0.03576 * 35, 6);
  });
  test('nilai tabel selalu cocok rumus (0–34 kt, tiap 2 kt)', () => {
    const tbl = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34];
    for (const u of tbl) {
      expect(windCurrent(u, 0, 0).speedKts).toBeCloseTo(0.03576 * u, 4);
    }
  });
});

describe('Aturan lintang (Indonesia melintasi ekuator — wajib)', () => {
  // angin datang 0° (dari utara) → downwind menuju 180° (selatan)
  test('di utara 10°N: 30° ke KANAN dari downwind (menuju 210°)', () => {
    const r = windCurrent(20, 0, 15);
    expect(r.dirToDeg).toBeCloseTo(210, 1);
  });
  test('tepat 10°N: masih kanan (30°)', () => {
    expect(windCurrent(20, 0, 10.5).dirToDeg).toBeCloseTo(210, 1);
  });
  test('antara 10°N dan 10°S: 0° (searah downwind, menuju 180°)', () => {
    expect(windCurrent(20, 0, 5).dirToDeg).toBeCloseTo(180, 1);
    expect(windCurrent(20, 0, 0).dirToDeg).toBeCloseTo(180, 1);
    expect(windCurrent(20, 0, -5).dirToDeg).toBeCloseTo(180, 1);
  });
  test('di selatan 10°S: 30° ke KIRI (menuju 150°)', () => {
    expect(windCurrent(20, 0, -12).dirToDeg).toBeCloseTo(150, 1);
  });
  test('arah wrap 0–360 (downwind 350° + kanan 30° → 20°)', () => {
    // angin datang 170° → downwind 350°; utara → +30 = 380 → 20
    expect(windCurrent(10, 170, 15).dirToDeg).toBeCloseTo(20, 1);
  });
  test('komponen U/V konsisten dengan arah menuju', () => {
    const r = windCurrent(20, 0, -12); // menuju 150°
    const [u, v] = dirToUV(r.speedKts, r.dirToDeg);
    expect(Math.hypot(u, v)).toBeCloseTo(r.speedKts, 6);
    const backDir = (Math.atan2(u, v) * 180) / Math.PI;
    const norm = backDir < 0 ? backDir + 360 : backDir;
    expect(norm).toBeCloseTo(150, 1);
  });
});
