/**
 * TEST kalibrasi B5-rev + derivasi trial L-18 + seed fatigue (laporan operator:
 * "worksheet Zta masih ada yang kosong (fatigue 1.0 bila fresh)", "worksheet Ea
 * masih ada nilai yang kosong", "warning perlu kalibrasi pada nama
 * sub-area/fasilitas L-1").
 */
import { describe, expect, test } from 'bun:test';
import {
  iamsarEgCellAreaEffective,
  iamsarEgTrialAreaEffective,
  iamsarEgTrialModeEffective,
  iamsarEgTrialPocEffective,
  type IamsarFormStore,
} from '../src/lib/sar/iamsarFormState';
import { seedIamsarZtaFatigueValues } from '../src/methods/iamsar/decisionAutoFill';
import type { IamsarZtaResult } from '../src/methods/iamsar/engine/ztaL1';
import { computeOverlayItems } from '../src/methods/iamsar/forms/overlay';
import { IAMSAR_L1_FORM } from '../src/methods/iamsar/forms/l1';
import { defaultIamsarFormStore } from '../src/lib/sar/iamsarFormState';

const storeOf = (values: Record<string, string>): IamsarFormStore =>
  ({ values, overrides: [], aiFilled: {} }) as unknown as IamsarFormStore;

const ztaOf = (cols: Array<{ wNm: number | null; allocation?: unknown }>): IamsarZtaResult =>
  ({ columns: cols }) as unknown as IamsarZtaResult;

describe('SEED fatigue correction factor L-1 r11 (default 1.0, editable)', () => {
  test('kolom ber-identitas & r11 kosong → diisi 1.0', () => {
    const store = storeOf({ 'zta.c1.r1': 'Sub-Area A', 'zta.c1.r2': 'HR-3604' });
    const seeded = seedIamsarZtaFatigueValues(store, {
      zta: ztaOf([{ wNm: 1.0 }]),
    } as never);
    expect(seeded?.['zta.c1.r11']).toBe('1.0');
  });

  test('ketikan planner menang — r11 terisi tidak ditimpa (tanpa update → null)', () => {
    const store = storeOf({ 'zta.c1.r1': 'A', 'zta.c1.r11': '0.9' });
    const seeded = seedIamsarZtaFatigueValues(store, {
      zta: ztaOf([{ wNm: 1.0 }]),
    } as never);
    expect(seeded).toBeNull();
    expect(store.values['zta.c1.r11']).toBe('0.9');
  });

  test('kolom tanpa alokasi & tanpa identitas → tanpa seed (fail-closed)', () => {
    const store = storeOf({});
    const seeded = seedIamsarZtaFatigueValues(store, {
      zta: ztaOf([{ wNm: null }]),
    } as never);
    expect(seeded).toBeNull();
  });
});

describe('DERIVASI trial L-18 (target coverage tercetak 1.0/0.5/1.5)', () => {
  const ZTA = 453.3;
  test('area sel = lebar × tinggi baris 3', () => {
    expect(iamsarEgCellAreaEffective(storeOf({ 'eg.cellW': '15', 'eg.cellH': '10' }))).toBe('150.00');
  });
  test('trial area = Zt, 2×Zt, 0.67×Zt', () => {
    const s = storeOf({});
    expect(iamsarEgTrialAreaEffective(s, ZTA, 1)).toBe('453.30');
    expect(iamsarEgTrialAreaEffective(s, ZTA, 2)).toBe('906.60');
    expect(iamsarEgTrialAreaEffective(s, ZTA, 3)).toBe('303.71');
  });
  test('ketikan manual menang; Zta kosong → kosong (fail-closed)', () => {
    expect(iamsarEgTrialAreaEffective(storeOf({ 'eg.t1.area': '400' }), ZTA, 1)).toBe('400');
    expect(iamsarEgTrialAreaEffective(storeOf({}), null, 1)).toBe('');
  });
  test('POC: tanpa peta aktif → kosong (fail-closed); manual menang', () => {
    expect(iamsarEgTrialPocEffective(storeOf({}), ZTA, 1)).toBe('');
    expect(iamsarEgTrialPocEffective(storeOf({ 'eg.t1.poc': '0.75' }), ZTA, 1)).toBe('0.75');
  });
  test('kurva POD: manual I/P menang; kosong → default P (Normal)', () => {
    expect(iamsarEgTrialModeEffective(storeOf({ 'eg.t1.mode': 'I' }), 1)).toBe('I');
    expect(iamsarEgTrialModeEffective(storeOf({}), 2)).toBe('P');
  });
});

describe('Kalibrasi B5-rev — teks panjang L-1 tergambar tanpa warning', () => {
  test('r1 "Sub-Area A" & r2 "KN SAR Drupada" pada kolom sempit: tanpa overflow, item tergambar', () => {
    const base = defaultIamsarFormStore();
    const store: IamsarFormStore = {
      ...base,
      pristine: false,
      values: {
        ...base.values,
        'zta.c1.r1': 'Sub-Area A',
        'zta.c2.r1': 'Sub-Area B',
        'zta.c3.r1': 'Sub-Area C',
        'zta.c1.r2': 'HR-3604',
        'zta.c2.r2': 'PK-ELS',
        'zta.c3.r2': 'KN SAR Drupada',
      },
    };
    const { items, warnings } = computeOverlayItems(
      IAMSAR_L1_FORM,
      store,
      {} as never,
      (f) => (f.storeKey ? (store.values[f.storeKey] ?? '') : ''),
    );
    const overflow = warnings.filter((w) => w.kind === 'overflow');
    expect(overflow).toEqual([]);
    const ids = new Set(items.filter((it) => it.kind === 'text').map((it) => it.fieldId));
    for (const id of ['r1-c1', 'r1-c2', 'r1-c3', 'r2-c1', 'r2-c2', 'r2-c3']) {
      expect(ids.has(id)).toBe(true);
    }
    // Spill: "KN SAR Drupada" di c3 memakai c4/c5 kosong sebaris → tergambar
    // (ukuran mengikuti aturan seragam worksheet; minimal floor absolut).
    const kn = items.find((it) => it.kind === 'text' && it.fieldId === 'r2-c3') as
      | { size: number; cx: number }
      | undefined;
    expect(kn).toBeDefined();
    expect(kn!.size).toBeGreaterThanOrEqual(4.5);
    // Teks rata kiri kotak c3 (berangkat dari kotaknya, bukan kotak tetangga).
    expect(kn!.cx).toBeGreaterThanOrEqual(487.10);
  });
});
