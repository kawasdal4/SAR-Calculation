/**
 * Test tool set_iamsar_fields (profil IAMSAR) — kemampuan ekstraksi yang sama
 * dengan AusSAR, target penerapan berbeda (form asli App. K/L/M).
 * Yang diuji:
 * - Kunci valid/invalid diambil LANGSUNG dari registry form asli (tanpa
 *   hardcode) sehingga registry dan validasi tidak bisa saling tertinggal.
 * - formId wajib salah satu form registry; values wajib objek tak kosong.
 * - Koersi nilai angka → string; nilai kosong ditolak.
 * - Deskripsi tool memuat SEMUA formId (model tidak bisa memilih form yang
 *   tidak didokumentasikan).
 */
import { describe, expect, it } from 'bun:test';
import {
  parseIamsarFieldsArgs,
  setIamsarFieldsToolDescription,
  IAMSAR_FORM_IDS,
  IAMSAR_TOOL_NAMES,
} from '../src/lib/ai/tools/iamsarFields';
import { IAMSAR_FORM_REGISTRY } from '../src/methods/iamsar/forms/registry';

/** Ambil satu storeKey input nyata dari form registry (kunci legacy W1 di K-13). */
function firstInputKey(formId: string): string {
  const entry = IAMSAR_FORM_REGISTRY[formId];
  if (!entry) throw new Error(`form registry hilang: ${formId}`);
  const field = entry.def.fields.find((f) => f.kind === 'input' && f.storeKey);
  if (!field?.storeKey) throw new Error(`form ${formId} tidak punya field input`);
  return field.storeKey;
}

describe('set_iamsar_fields (profil IAMSAR)', () => {
  it('menerima formId + storeKey valid dari registry dan mengkoersi angka ke string', () => {
    const formId = IAMSAR_FORM_IDS[0];
    const key = firstInputKey(formId);
    const parsed = parseIamsarFieldsArgs({ formId, values: { [key]: 250 } });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.applied.formId).toBe(formId);
      expect(parsed.applied.values[key]).toBe('250');
    }
  });

  it('menolak formId tidak dikenal dengan daftar form yang valid', () => {
    const parsed = parseIamsarFieldsArgs({ formId: 'aus-sar-worksheet-1', values: { lat: '0' } });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.errors[0]).toContain('tidak dikenal');
      for (const id of IAMSAR_FORM_IDS) expect(parsed.errors[0]).toContain(id);
    }
  });

  it('menolak storeKey yang tidak terdaftar (computed/unbound tidak bisa diisi)', () => {
    const formId = IAMSAR_FORM_IDS[0];
    const parsed = parseIamsarFieldsArgs({ formId, values: { 'k13.hasil.karangan.ai': '999' } });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors[0]).toContain('tidak terdaftar');
  });

  it('menolak values kosong / bukan objek dan nilai string kosong', () => {
    const formId = IAMSAR_FORM_IDS[0];
    const key = firstInputKey(formId);
    expect(parseIamsarFieldsArgs({ formId, values: {} }).ok).toBe(false);
    expect(parseIamsarFieldsArgs({ formId, values: [] }).ok).toBe(false);
    expect(parseIamsarFieldsArgs({ formId, values: { [key]: '   ' } }).ok).toBe(false);
    expect(parseIamsarFieldsArgs({ formId }).ok).toBe(false);
  });

  it('deskripsi tool memuat semua formId registry (dokumentasi tidak tertinggal)', () => {
    const desc = setIamsarFieldsToolDescription();
    for (const id of IAMSAR_FORM_IDS) expect(desc).toContain(id);
    expect(IAMSAR_FORM_IDS.length).toBe(Object.keys(IAMSAR_FORM_REGISTRY).length);
  });

  it('deklarasi tool profil IAMSAR = set_iamsar_fields + ask_for_case_data', () => {
    expect(IAMSAR_TOOL_NAMES).toContain('set_iamsar_fields');
    expect(IAMSAR_TOOL_NAMES).toContain('ask_for_case_data');
    expect(IAMSAR_TOOL_NAMES.length).toBe(2);
  });
});
