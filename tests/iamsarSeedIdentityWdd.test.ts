/**
 * TEST seed auto-fill kolom kosong (laporan operator):
 *  - seedIamsarZtaIdentityValues — worksheet Zta baris 1 (designation) &
 *    baris 2 (facility) dari alokasi yang sudah dipasangkan engine;
 *  - seedIamsarWddSplitValues — worksheet Widely diverging datums baris
 *    5.a/5.b pemecahan ekuilibrum Zta (jumlah 5.c PERSIS baris 1).
 * Aturan b.2: hanya kolom kosong — ketikan planner tidak pernah ditimpa.
 */
import { describe, expect, test } from 'bun:test';
import {
  seedIamsarZtaIdentityValues,
  seedIamsarWddSplitValues,
} from '../src/methods/iamsar/decisionAutoFill';
import type { IamsarFormStore } from '../src/lib/sar/iamsarFormState';
import type { IamsarEngineResults } from '../src/methods/iamsar/forms/types';
import type { IamsarZtaResult } from '../src/methods/iamsar/engine/ztaL1';
import type { IamsarWddResult } from '../src/methods/iamsar/engine/wddL4';

const storeOf = (values: Record<string, string>): IamsarFormStore =>
  ({ values, aiFilled: {} }) as unknown as IamsarFormStore;

const alloc = (assetId: string, assetName: string, assignedSubArea: string) => ({
  assetId,
  assetName,
  domain: 'udara' as const,
  oseH: 1.5,
  vKts: 90,
  transitGoH: 0.5,
  depTime: '',
  assignedSubArea,
  assetType: 'helicopter',
  sweepWidthNm: null,
});

const resultsOf = (
  columns: Array<{ allocation: ReturnType<typeof alloc> | null } | undefined>,
  ztaReadback: number | null,
): IamsarEngineResults =>
  ({
    zta: {
      columns: Array.from({ length: 5 }, (_, i) => ({ allocation: columns[i]?.allocation ?? null })),
    } as unknown as IamsarZtaResult,
    wdd: { ztaReadback } as unknown as IamsarWddResult,
  }) as unknown as IamsarEngineResults;

describe('seedIamsarZtaIdentityValues', () => {
  test('kolom kosong → r1/r2 diisi dari alokasi engine', () => {
    const store = storeOf({});
    const results = resultsOf(
      [undefined, { allocation: alloc('a1', 'HR-3604', 'A-1') }, { allocation: alloc('a2', 'PK-ELS', 'A-2') }],
      null,
    );
    const seeded = seedIamsarZtaIdentityValues(store, results);
    expect(seeded).not.toBeNull();
    expect(seeded!['zta.c2.r2']).toBe('HR-3604');
    expect(seeded!['zta.c2.r1']).toBe('A-1');
    expect(seeded!['zta.c3.r2']).toBe('PK-ELS');
  });

  test('ketikan planner tidak ditimpa; kolom tanpa alokasi dibiarkan kosong', () => {
    const store = storeOf({ 'zta.c1.r2': 'KN Drupada', 'zta.c1.r1': 'A-3' });
    const results = resultsOf(
      [undefined, { allocation: alloc('a1', 'HR-3604', 'A-1') }],
      null,
    );
    const seeded = seedIamsarZtaIdentityValues(store, results);
    expect(seeded).not.toBeNull();
    // Ketikan planner (c1) ikut ter-spread tetapi tidak DITIMPA — updates
    // hanya berisi kolom kosong (c2).
    expect(seeded!['zta.c1.r2']).toBe('KN Drupada');
    expect(seeded!['zta.c1.r1']).toBe('A-3');
    expect(seeded!['zta.c2.r2']).toBe('HR-3604');
  });

  test('tanpa alokasi sama sekali → tanpa seed (fail-closed)', () => {
    const seeded = seedIamsarZtaIdentityValues(storeOf({}), resultsOf([], null));
    expect(seeded).toBeNull();
  });
});

describe('seedIamsarWddSplitValues', () => {
  test('5.a/5.b kosong → pemecahan ekuilibrum, jumlah PERSIS Zta', () => {
    const seeded = seedIamsarWddSplitValues(storeOf({}), resultsOf([], 453.1));
    expect(seeded).not.toBeNull();
    expect(seeded!['wdd.5a']).toBe('226.55');
    expect(seeded!['wdd.5b']).toBe('226.55');
    expect(Number(seeded!['wdd.5a']) + Number(seeded!['wdd.5b'])).toBe(453.1);
  });

  test('Zta ganjil → 5.b = Zta − 5.a (tanpa mismatch validasi)', () => {
    const seeded = seedIamsarWddSplitValues(storeOf({}), resultsOf([], 100.01));
    expect(Number(seeded!['wdd.5a']) + Number(seeded!['wdd.5b'])).toBeCloseTo(100.01, 10);
  });

  test('salah satu sudah diisi planner → tanpa seed', () => {
    const seeded = seedIamsarWddSplitValues(
      storeOf({ 'wdd.5a': '300' }),
      resultsOf([], 453.1),
    );
    expect(seeded).toBeNull();
  });

  test('Zta belum tersedia → tanpa seed (fail-closed)', () => {
    expect(seedIamsarWddSplitValues(storeOf({}), resultsOf([], null))).toBeNull();
    expect(seedIamsarWddSplitValues(storeOf({}), resultsOf([], 0))).toBeNull();
  });
});
