/**
 * Test provenance isian form IAMSAR (dua jalur input): AI asisten menganalisa
 * soal kasus → tool set_iamsar_fields → bridge (aiFilled ditandai per
 * storeKey); input manual user → tanda AI dihapus (manual menang). Save/Load
 * case membawa aiFilled utuh (parseIamsarStorePayload).
 */
import { describe, expect, test } from 'bun:test';
import { defaultIamsarFormStore } from '../../src/lib/sar/iamsarFormState';
import {
  emitIamsarAiFieldUpdate,
  onIamsarAiFieldUpdate,
  type IamsarAiUpdate,
} from '../../src/lib/sar/iamsarAiBridge';
import { parseIamsarStorePayload } from '../../src/lib/sar/caseProfile';

describe('Provenance isian AI vs manual (form IAMSAR)', () => {
  test('store default: aiFilled kosong (semua isian = manual)', () => {
    const s = defaultIamsarFormStore();
    expect(s.aiFilled).toEqual({});
  });

  test('emit AI → broadcast merge dengan filledAt per storeKey (ISO)', () => {
    const received: IamsarAiUpdate[] = [];
    const off = onIamsarAiFieldUpdate((u) => received.push(u));
    emitIamsarAiFieldUpdate({ formId: 'iamsar-asw', values: { 'asw.C.1': '012', 'asw.F': '390.5' } });
    off();
    expect(received.length).toBe(1);
    const upd = received[0];
    if (upd.kind !== 'merge') throw new Error('harus merge');
    expect(upd.formId).toBe('iamsar-asw');
    expect(upd.values['asw.C.1']).toBe('012');
    expect(upd.filledAt).toBeDefined();
    expect(Object.keys(upd.filledAt!).sort()).toEqual(['asw.C.1', 'asw.F'].sort());
    // Semua tanda ISO valid.
    for (const v of Object.values(upd.filledAt!)) {
      expect(Number.isNaN(Date.parse(v))).toBe(false);
    }
  });

  test('emit AI dengan values kosong → tidak broadcast (guard)', () => {
    const received: IamsarAiUpdate[] = [];
    const off = onIamsarAiFieldUpdate((u) => received.push(u));
    emitIamsarAiFieldUpdate({ values: {} });
    off();
    expect(received.length).toBe(0);
  });

  test('save/load case: aiFilled ikut utuh; payload tanpa aiFilled → {} (normalisasi)', () => {
    const state = {
      profile: 'iamsar',
      iamsarStore: {
        values: { 'asw.C.1': '012' },
        overrides: [],
        snapshots: {},
        aiFilled: { 'asw.C.1': '2026-11-22T10:00:00.000Z' },
      },
    };
    const loaded = parseIamsarStorePayload(state);
    expect(loaded?.aiFilled?.['asw.C.1']).toBe('2026-11-22T10:00:00.000Z');
    // Payload lama (sebelum provenance) → aiFilled dinormalisasi kosong.
    const legacy = parseIamsarStorePayload({ profile: 'iamsar', iamsarStore: { values: {}, overrides: [], snapshots: {} } });
    expect(legacy?.aiFilled).toEqual({});
  });
});
