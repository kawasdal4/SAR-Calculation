/**
 * MONTE CARLO — uji leeway (spesifikasi §5) terhadap leeway_iamsar2022.json.
 * Jalankan: bun test tests/montecarlo/mcLeeway.test.ts
 */
import { describe, expect, test } from 'bun:test';

import {
  KINK_KTS,
  LEEWAY_DATA,
  WIND_MAX_KTS,
  getLeewayCategory,
  leewaySpeedKts,
  listLeewayCategories,
} from '../../src/montecarlo/leeway';

describe('Nilai uji unit minimal dari spesifikasi §5', () => {
  test('N3-D pada 20 kt → 0,60 kt', () => {
    expect(leewaySpeedKts('n3-coastal-freighter', 20).speedKts).toBeCloseTo(0.6, 3);
  });
  test('N3-J pada 20 kt → 1,41 kt', () => {
    expect(leewaySpeedKts('n3-raft-with-sail', 20).speedKts).toBeCloseTo(1.41, 3);
  });
  test('N3-A pada 34 kt → 0,58 kt', () => {
    const cat = listLeewayCategories().find((c) => c.lineId === 'N3-A');
    expect(cat).toBeDefined();
    expect(leewaySpeedKts(cat!.id, 34).speedKts).toBeCloseTo(0.58, 3);
  });
  test('N2-P6 pada 20 kt → 0,87 kt (0,042×20+0,03)', () => {
    expect(leewaySpeedKts('n2-no-ballast-canopy-unknown', 20).speedKts).toBeCloseTo(0.87, 3);
    expect(leewaySpeedKts('n2-aviation-4-6-person-no-drogue', 20).speedKts).toBeCloseTo(0.87, 3);
  });
});

describe('Aturan kink & clamp (§3.3)', () => {
  test('di bawah kink 6 kt interpolasi lurus ke nol: LW(u) = LW(6)/6·u', () => {
    const cat = 'n2-deep-ballast';
    const lw6 = leewaySpeedKts(cat, 6).speedKts;
    for (const u of [0, 2, 4]) {
      expect(leewaySpeedKts(cat, u).speedKts).toBeCloseTo((lw6 / 6) * u, 4);
    }
  });
  test('angin di atas rentang graf di-clamp ke 35 kt + tanda clamped', () => {
    const r = leewaySpeedKts('n3-fv-debris', 60);
    expect(r.clamped).toBe(true);
    expect(r.windUsedKts).toBe(WIND_MAX_KTS);
    // sama dengan nilai pada 35 kt
    expect(r.speedKts).toBeCloseTo(leewaySpeedKts('n3-fv-debris', 35).speedKts, 5);
  });
  test('kink = 6 kt sesuai spesifikasi', () => {
    expect(KINK_KTS).toBe(6);
  });
});

describe('Garis tabel N2-P2 (tidak lurus penuh — pakai tabel per 2 kt)', () => {
  test('tabel memuat titik per 2 kt dari kink dan interpolasi linear jalan', () => {
    const line = LEEWAY_DATA.lines.find((l) => l.id === 'N2-P2');
    expect(line).toBeDefined();
    expect(line!.kind).toBe('table');
    expect(line!.table!.u.length).toBeGreaterThan(10);
    const cat = listLeewayCategories().find((c) => c.lineId === 'N2-P2');
    expect(cat).toBeDefined();
    const r = leewaySpeedKts(cat!.id, 20);
    expect(r.speedKts).toBeGreaterThan(0);
    // monotonic naik
    const u1 = leewaySpeedKts(cat!.id, 10).speedKts;
    const u2 = leewaySpeedKts(cat!.id, 12).speedKts;
    expect(u2).toBeGreaterThan(u1);
  });
});

describe('Confidence & pemisahan shallow ballast (keputusan §8 no.4)', () => {
  test('shallow ballast no-drogue (0,1) terpisah dari unknown-drogue (0,35)', () => {
    const no = getLeewayCategory('n2-shallow-ballast-no-drogue');
    const unk = getLeewayCategory('n2-shallow-ballast-unknown-drogue');
    expect(no).toBeDefined();
    expect(unk).toBeDefined();
    expect(no!.probableLeewayErrorKts).toBe(0.1);
    expect(unk!.probableLeewayErrorKts).toBe(0.35);
    expect(no!.divergenceDeg).toBe(20);
    expect(unk!.divergenceDeg).toBe(20);
  });
  test('garis putus-putus PIW (D1/D2) berconfidence rendah', () => {
    const suit = getLeewayCategory('n2-piw-survival-suit');
    expect(suit!.lineId).toBe('N2-D1');
    const line = LEEWAY_DATA.lines.find((l) => l.id === 'N2-D1');
    expect(line!.dashed).toBe(true);
    expect(line!.confidence).toBe('rendah');
  });
  test('semua kategori menunjuk garis yang ada', () => {
    for (const c of listLeewayCategories()) {
      expect(LEEWAY_DATA.lines.some((l) => l.id === c.lineId)).toBe(true);
    }
  });
});
