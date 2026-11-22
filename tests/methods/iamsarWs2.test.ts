/**
 * W2 — Uji logika murni panel WS 2 Maritime: sweep width (N-4/N-7), upaya
 * & coverage (App. L baris 1–8), alokasi & optimal (App. L baris 9–16),
 * rantai WS 1 → WS 2 via snapshot read-only.
 *
 * Golden: Tabel N-4/N-7 (liferaft-6 @15 → 6.2; moderate kolom kiri → 0.5)
 * dan App. Q F/V SAMPLE (E 31.646, DD 37.5, ΣZ 5193.5 → ZR 5.18 →
 * Fs ≈ 1.10 → Ro 34.83 → Ao 7465.6 → Co 0.7 — toleransi baca graf).
 */
import { describe, expect, test } from 'bun:test';
import {
  computeWs2Results,
  fatigueFactor,
  IAMSAR_WS2_DEFAULTS,
  objectClassN7,
  parseAssetEfforts,
  readWs1CarryContext,
  type IamsarWs2Inputs,
} from '../../src/lib/sar/iamsarWs2State';

describe('W2 — sweep width (Tabel N-4 × N-7 × ff)', () => {
  test('kelas objek N-7: piw/raft/perahu <10 m vs lainnya', () => {
    expect(objectClassN7('liferaft-6')).toBe('piw-raft-small-boat');
    expect(objectClassN7('piw')).toBe('piw-raft-small-boat');
    expect(objectClassN7('boat-12m')).toBe('other');
    expect(objectClassN7('boat-24m')).toBe('other');
  });

  test('ff kelelahan: 0.9 bila signifikan, else 1.0', () => {
    expect(fatigueFactor(true)).toBe(0.9);
    expect(fatigueFactor(false)).toBe(1.0);
  });

  test('default: liferaft-6 @15, moderate (kolom kiri) → W 3.1 NM', () => {
    const r = computeWs2Results(IAMSAR_WS2_DEFAULTS);
    expect(r).not.toBeNull();
    expect(r!.sweep.wuNm).toBe(6.2);
    expect(r!.sweep.fw).toBe(0.5);
    expect(r!.sweep.ff).toBe(1.0);
    expect(r!.sweep.wNm).toBeCloseTo(3.1, 6);
  });

  test('visibilitas tak valid → null (tanpa nilai karangan)', () => {
    const bad: IamsarWs2Inputs = { ...IAMSAR_WS2_DEFAULTS, visibilityNm: 'x' };
    expect(computeWs2Results(bad)).toBeNull();
  });
});

describe('W2 — upaya & coverage (App. L baris 1–8)', () => {
  const r = computeWs2Results(IAMSAR_WS2_DEFAULTS)!;

  test('T = 0.85 × min(on-scene, siang) = 2.975 jam', () => {
    expect(r.effort!.enduranceH).toBeCloseTo(2.975, 6);
  });

  test('Z = V·T·W = 55.34 NM²; A = V·T·S = 53.55 NM²', () => {
    expect(r.effort!.zNm2).toBeCloseTo(55.335, 3);
    expect(r.effort!.aNm2).toBeCloseTo(53.55, 3);
  });

  test('C = Z/A = 1.033; C paralel = W/S identik; POD ideal 0.8027', () => {
    expect(r.effort!.cFactor).toBeCloseTo(1.0333, 3);
    expect(r.effort!.cParallel).toBeCloseTo(r.effort!.cFactor, 6);
    expect(r.effort!.podIdeal).toBeCloseTo(0.80265, 4);
  });

  test('laju/spacing tak valid → effort null, sweep tetap ada', () => {
    const bad: IamsarWs2Inputs = { ...IAMSAR_WS2_DEFAULTS, spacingNm: '0' };
    const res = computeWs2Results(bad);
    expect(res).not.toBeNull();
    expect(res!.effort).toBeNull();
    expect(res!.allocation).toBeNull();
    expect(res!.sweep.wuNm).toBe(6.2);
  });
});

describe('W2 — alokasi & optimal (App. L baris 9–16, golden F/V SAMPLE)', () => {
  const a = computeWs2Results(IAMSAR_WS2_DEFAULTS)!.allocation!;

  test('fZ titik = E² = 1001.47 NM²; ΣZ = 5193.5 NM²', () => {
    expect(a.effortFactorNm2).toBeCloseTo(31.646 ** 2, 2);
    expect(a.totalAvailableNm2).toBe(5193.5);
  });

  test('ZR relatif = 5.186; Fs optimal ≈ 1.10 (baca graf)', () => {
    expect(a.zrTotal).toBeCloseTo(5.1859, 3);
    expect(a.fsOptimal).not.toBeNull();
    expect(a.fsOptimal!).toBeGreaterThanOrEqual(1.08);
    expect(a.fsOptimal!).toBeLessThanOrEqual(1.12);
  });

  test('Ro ≈ 34.83 NM; Ao ≈ 7465.6 NM² (toleransi input ZR penuh)', () => {
    expect(a.roNm).toBeCloseTo(34.83, 1);
    // Ao memakai Ro penuh (34.819) — beda ~4.6 NM² dari kertas (Ro 34.83).
    expect(Math.abs(a.aoNm2! - 7465.6)).toBeLessThan(10);
  });

  test('Co ≈ 0.7; So = W/Co', () => {
    expect(a.coOptimal).toBeCloseTo(0.7, 1);
    expect(a.soOptimalNm).toBeCloseTo(3.1 / a.coOptimal!, 6);
  });

  test('multi-aset: ZR relatif & kumulatif per aset', () => {
    const multi: IamsarWs2Inputs = { ...IAMSAR_WS2_DEFAULTS, assetEfforts: '5193.5, 1001.47' };
    const m = computeWs2Results(multi)!.allocation!;
    expect(m.effortsNm2).toEqual([5193.5, 1001.47]);
    expect(m.relatives[0]).toBeCloseTo(5.1859, 3);
    expect(m.relatives[1]).toBeCloseTo(1.0, 3);
    expect(m.cumulatives[1]).toBeCloseTo(m.relatives[0] + m.relatives[1], 6);
  });

  test('E tak valid / daftar aset tak valid → allocation null', () => {
    const badE: IamsarWs2Inputs = { ...IAMSAR_WS2_DEFAULTS, eTotalNm: '-1' };
    expect(computeWs2Results(badE)!.allocation).toBeNull();
    const badAssets: IamsarWs2Inputs = { ...IAMSAR_WS2_DEFAULTS, assetEfforts: '5193.5, x' };
    expect(computeWs2Results(badAssets)!.allocation).toBeNull();
  });

  test('datum garis: fZ = E × L (tanpa divergensi)', () => {
    const line: IamsarWs2Inputs = {
      ...IAMSAR_WS2_DEFAULTS,
      datumKind: 'line',
      lineLengthNm: '10',
      assetEfforts: '1001.47',
    };
    const l = computeWs2Results(line)!.allocation!;
    expect(l.effortFactorNm2).toBeCloseTo(31.646 * 10, 6);
    expect(l.relatives[0]).toBeCloseTo(1001.47 / (31.646 * 10), 6);
  });
});

describe('W2 — utilitas', () => {
  test('parseAssetEfforts: koma/spasi; tak valid → null', () => {
    expect(parseAssetEfforts('5193.5, 1001.47')).toEqual([5193.5, 1001.47]);
    expect(parseAssetEfforts('5193.5')).toEqual([5193.5]);
    expect(parseAssetEfforts('')).toBeNull();
    expect(parseAssetEfforts('5193.5, x')).toBeNull();
    expect(parseAssetEfforts('-1')).toBeNull();
  });

  test('readWs1CarryContext: snapshot WS 1 valid → E/DD; rusak → null', () => {
    const validSnapshot = {
      inputsKey: 'k',
      result: JSON.stringify({ e: { E: 31.646 }, ddNm: 37.5 }),
      at: 123,
    };
    const store = {
      getItem: (key: string) =>
        key === 'sar.iamsar.ws1.v1'
          ? JSON.stringify({ inputs: {}, snapshot: validSnapshot })
          : null,
    };
    const ctx = readWs1CarryContext(store);
    expect(ctx).not.toBeNull();
    expect(ctx!.eNm).toBeCloseTo(31.646, 6);
    expect(ctx!.ddNm).toBe(37.5);
    expect(ctx!.at).toBe(123);

    expect(readWs1CarryContext({ getItem: () => null })).toBeNull();
    expect(readWs1CarryContext({ getItem: () => 'bukan json' })).toBeNull();
    const empty = {
      getItem: () => JSON.stringify({ inputs: {}, snapshot: null }),
    };
    expect(readWs1CarryContext(empty)).toBeNull();
  });
});
