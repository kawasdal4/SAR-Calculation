/**
 * W4 — Uji logika murni panel Form Vol III (iamsarFormsState): field per
 * mode, builder BuiltForm, kelengkapan wajib, cek urutan SITREP.
 *
 * Nilai acuan = konstanta engine volIIIFormsN (App. D/E/F Vol III 2022) —
 * label resmi & keharusan field; panel diuji pada jumlah field/section per
 * mode + perilaku missingRequired & urutan SITREP.
 */
import { describe, expect, test } from 'bun:test';
import {
  computeIamsarForms,
  fieldsForMode,
  FORMS_EDITION,
  IAMSAR_FORMS_DEFAULTS,
  parseSitrepNumbers,
  type IamsarFormsInputs,
} from '../../src/lib/sar/iamsarFormsState';

describe('W4 — fieldsForMode (App. D/E/F)', () => {
  test('jumlah field per mode: 11 short, 18 full, 25 briefing, 21 de-briefing, 14 action plan', () => {
    expect(fieldsForMode('sitrep-short').length).toBe(11);
    expect(fieldsForMode('sitrep-full').length).toBe(18);
    expect(fieldsForMode('briefing').length).toBe(25);
    expect(fieldsForMode('debriefing').length).toBe(21);
    expect(fieldsForMode('action-plan').length).toBe(14);
  });

  test('SITREP penuh = short + extra tanpa duplikasi id; semua id unik per mode', () => {
    const shortIds = fieldsForMode('sitrep-short').map((f) => f.id);
    const fullIds = fieldsForMode('sitrep-full').map((f) => f.id);
    expect(fullIds.slice(0, shortIds.length)).toEqual(shortIds);
    for (const ids of [shortIds, fullIds, fieldsForMode('briefing').map((f) => f.id)]) {
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('W4 — computeIamsarForms (BuiltForm engine)', () => {
  test('kosong: form tetap dibangun, semua required masuk missingRequired', () => {
    const r = computeIamsarForms(IAMSAR_FORMS_DEFAULTS);
    expect(r.built).not.toBeNull();
    expect(r.built!.edition).toBe(FORMS_EDITION);
    expect(r.built!.form).toContain('SITREP');
    expect(r.totalCount).toBe(11);
    expect(r.providedCount).toBe(0);
    expect(r.missingRequired.length).toBe(11);
    expect(r.built!.sections.length).toBe(1);
  });

  test('isi semua field briefing → missingRequired kosong, 5 section', () => {
    const values = Object.fromEntries(fieldsForMode('briefing').map((f) => [f.id, 'CONTOH']));
    const r = computeIamsarForms({ mode: 'briefing', values, prevSitrepNumbers: '' });
    expect(r.missingRequired).toEqual([]);
    expect(r.providedCount).toBe(25);
    expect(r.built!.sections.length).toBe(5);
    expect(r.built!.sections.every((s) => s.fields.every((f) => f.provided))).toBe(true);
  });

  test('SITREP penuh: field optional tidak wajib (missing hanya 11 saat kosong)', () => {
    const r = computeIamsarForms({ ...IAMSAR_FORMS_DEFAULTS, mode: 'sitrep-full' });
    expect(r.totalCount).toBe(18);
    expect(r.missingRequired.length).toBe(11);
    expect(r.built!.sections.length).toBe(2);
  });

  test('action plan: 7 bagian pesan; de-briefing: 2 section', () => {
    const ap = computeIamsarForms({ ...IAMSAR_FORMS_DEFAULTS, mode: 'action-plan' });
    expect(ap.built!.sections.length).toBe(7);
    const db = computeIamsarForms({ ...IAMSAR_FORMS_DEFAULTS, mode: 'debriefing' });
    expect(db.built!.sections.length).toBe(2);
  });
});

describe('W4 — urutan SITREP (App. D note 1)', () => {
  test('parse nomor: hanya integer positif; entri lain diabaikan', () => {
    expect(parseSitrepNumbers('1, 2, 3')).toEqual([1, 2, 3]);
    expect(parseSitrepNumbers('1, x, 2.5, 3')).toEqual([1, 3]);
    expect(parseSitrepNumbers('')).toEqual([]);
  });

  test('urutan benar → ok; lompat → masalah bernomor jelas', () => {
    const ok = computeIamsarForms({ ...IAMSAR_FORMS_DEFAULTS, prevSitrepNumbers: '1, 2' });
    expect(ok.sitrepCheck.ok).toBe(true);
    const bad = computeIamsarForms({ ...IAMSAR_FORMS_DEFAULTS, prevSitrepNumbers: '1, 3' });
    expect(bad.sitrepCheck.ok).toBe(false);
    expect(bad.sitrepCheck.problem).toContain('harus 2');
  });
});
