/**
 * UJI DETEKSI OTOMATIS LAUT/DARAT (seaLandDetection) — permintaan operator:
 * bila SRU hanya mencari di area laut, Worksheet 3 darat tidak perlu diisi.
 * Titik diuji ke ring polygon darat dengan parity genap-ganjil (ray casting).
 */
import { describe, expect, test } from 'bun:test';
import { pointIsOnLand } from '../src/lib/sar/seaLandDetection';

describe('Deteksi laut/darat — pointIsOnLand (parity ring)', () => {
  // Segitiga darat sederhana (koordinat [lng, lat]).
  const triangle = [[[105, 0], [107, 0], [106, 2]]];

  test('titik di dalam ring = darat', () => {
    expect(pointIsOnLand(0.5, 106, triangle)).toBe(true);
    expect(pointIsOnLand(0.9, 106.5, triangle)).toBe(true);
  });

  test('titik di luar ring = laut', () => {
    expect(pointIsOnLand(0.5, 104.5, triangle)).toBe(false);
    expect(pointIsOnLand(3, 106, triangle)).toBe(false);
    expect(pointIsOnLand(-5, 120, triangle)).toBe(false);
  });

  test('ring hole menambah parity — titik di dalam hole = laut (danau)', () => {
    const withHole = [
      [[0, 0], [10, 0], [10, 10], [0, 10]],
      [[3, 3], [7, 3], [7, 7], [3, 7]],
    ];
    expect(pointIsOnLand(5, 5, withHole)).toBe(false);
    expect(pointIsOnLand(5, 1, withHole)).toBe(true);
    expect(pointIsOnLand(8, 8, withHole)).toBe(true);
    expect(pointIsOnLand(2, 8, withHole)).toBe(true);
    expect(pointIsOnLand(12, 8, withHole)).toBe(false);
  });

  test('ring tidak valid (< 3 titik) diabaikan', () => {
    expect(pointIsOnLand(0, 0, [[[1, 1], [2, 2]]])).toBe(false);
  });
});
