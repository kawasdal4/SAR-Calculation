/**
 * TEST wiring W baris 23 EA generalized (L-18/L-19) — baca-balik baris 12
 * worksheet Zta (laporan operator: "cek ulang wiring antar worksheet, tabel,
 * dan kurva"; temuan audit: eg.w tidak pernah terisi otomatis → So = W/Co
 * selalu kosong). Precedensi b.2: ketikan manual eg.w menang; kosong → W
 * kolom Zta pertama yang terhitung; tanpa keduanya → '' (fail-closed).
 */
import { describe, expect, test } from 'bun:test';
import { iamsarEgWReadback } from '../src/lib/sar/iamsarFormState';
import type { IamsarFormStore } from '../src/lib/sar/iamsarFormState';
import type { IamsarZtaResult } from '../src/methods/iamsar/engine/ztaL1';

const storeOf = (values: Record<string, string>): IamsarFormStore =>
  ({ values, overrides: [], aiFilled: {} }) as unknown as IamsarFormStore;

const ztaOf = (wNms: Array<number | null>): IamsarZtaResult =>
  ({ columns: wNms.map((wNm) => ({ wNm })) }) as unknown as IamsarZtaResult;

describe('iamsarEgWReadback (baris 23 L-18 baca-balik Zta baris 12)', () => {
  test('eg.w kosong → W kolom Zta pertama yang terhitung', () => {
    const w = iamsarEgWReadback(storeOf({}), ztaOf([null, 1.8, 1.0]));
    expect(w).toBe('1.8');
  });

  test('ketikan manual eg.w menang (aturan b.2)', () => {
    const w = iamsarEgWReadback(storeOf({ 'eg.w': '2.4' }), ztaOf([1.0]));
    expect(w).toBe('2.4');
  });

  test('Zta tanpa W sama sekali → kosong (fail-closed, tanpa rekaan)', () => {
    expect(iamsarEgWReadback(storeOf({}), ztaOf([null, null]))).toBe('');
  });

  test('W nol/negatif tidak dianggap sah', () => {
    expect(iamsarEgWReadback(storeOf({}), ztaOf([0, -1, 2]))).toBe('2');
  });
});
