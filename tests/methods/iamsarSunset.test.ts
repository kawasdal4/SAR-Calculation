/**
 * TEST SUNSET (master prompt §38.2 — daylight hours remaining).
 *
 * Anchor: dataset NOAA/sunrise-sunset.org (algoritma sama — NOAA Solar
 * Calculator), diambil 2026-11-26:
 *  - Jakarta (-6.2, 106.8166667) 2025-03-21: sunset 11:03:11 UTC = 18:03 WIB (+7)
 *  - Denpasar (-8.655, 115.215) 2025-03-21: sunset 10:29:34 UTC = 18:29 WITA (+8)
 *  - Jakarta 2025-06-21: sunset 10:47:27 UTC = 17:47 WIB (+7)
 *  - Sydney (-33.87, 151.21) 2025-06-21: sunset 06:53:54 UTC = 16:53 AEST (+10)
 * Toleransi ±2 menit (perbedaan implementasi NOAA vs tabel online).
 */
import { describe, expect, test } from 'bun:test';
import {
  computeSunsetLocal,
  formatHoursHm,
  parseHmToMinutes,
  parseIsoDateOrNull,
} from '../../src/methods/iamsar/sunset';

const closeMin = (hours: number, hh: number, mm: number, tolMin = 2): boolean => {
  const got = hours * 60;
  const exp = hh * 60 + mm;
  return Math.abs(got - exp) <= tolMin;
};

describe('Sunset lokasi pencarian (NOAA — §8.1 master prompt)', () => {
  test('Jakarta 2025-03-21 → 18:03 WIB (+7)', () => {
    const r = computeSunsetLocal('2025-03-21', -6.2, 106.8166667, 7);
    expect(r.localHours).not.toBeNull();
    expect(closeMin(r.localHours!, 18, 3)).toBe(true);
  });

  test('Denpasar 2025-03-21 → 18:29 WITA (+8) — zona waktu berbeda transparan', () => {
    const r = computeSunsetLocal('2025-03-21', -8.655, 115.215, 8);
    expect(r.localHours).not.toBeNull();
    expect(closeMin(r.localHours!, 18, 29)).toBe(true);
  });

  test('Jakarta 2025-06-21 → 17:47 WIB (+7) — lintas musim', () => {
    const r = computeSunsetLocal('2025-06-21', -6.2, 106.8166667, 7);
    expect(r.localHours).not.toBeNull();
    expect(closeMin(r.localHours!, 17, 47)).toBe(true);
  });

  test('Sydney 2025-06-21 → 16:53 AEST (+10) — lintang selatan jauh', () => {
    const r = computeSunsetLocal('2025-06-21', -33.87, 151.21, 10);
    expect(r.localHours).not.toBeNull();
    expect(closeMin(r.localHours!, 16, 53)).toBe(true);
  });

  test('fail-closed: tanggal invalid / koordinat invalid / polar → null + alasan (tanpa angka rekaan)', () => {
    expect(computeSunsetLocal('21-03-2025', -6.2, 106.8, 7).localHours).toBeNull();
    expect(computeSunsetLocal('2025-03-21', 95, 106.8, 7).localHours).toBeNull();
    expect(computeSunsetLocal('2025-03-21', -6.2, 400, 7).localHours).toBeNull();
    expect(computeSunsetLocal('2025-03-21', -6.2, 106.8, 30).localHours).toBeNull();
    // Polar day (Tromsø, 70°N, 2025-06-21) — matahari tidak terbenam.
    const polar = computeSunsetLocal('2025-06-21', 69.65, 18.96, 2);
    expect(polar.localHours).toBeNull();
    expect(polar.reason.length).toBeGreaterThan(0);
  });

  test('formatHoursHm & parseHmToMinutes — konversi transparan', () => {
    expect(formatHoursHm(18.053)).toBe('18:03');
    expect(formatHoursHm(24.5)).toBe('00:30'); // wrap tengah malam
    expect(parseHmToMinutes('09:30')).toBe(570);
    expect(parseHmToMinutes('09.30')).toBe(570);
    expect(parseHmToMinutes('25:00')).toBeNull();
    expect(parseHmToMinutes('')).toBeNull();
    expect(parseIsoDateOrNull('2025-03-21')).toEqual({ y: 2025, m: 3, d: 21 });
    expect(parseIsoDateOrNull('2025-13-01')).toBeNull();
  });
});
