/**
 * W4 — Logika murni panel Form Vol III IAMSAR (tab `briefing-debrief`):
 * SITREP pendek/penuh (App. D), briefing & de-briefing (App. E), search
 * action plan message (App. F) + checklist pesawat jamak & worksheet lines
 * (struktur lembar kerja workbook pengguna, 6H).
 *
 * Pemisahan §5b: state mandiri (localStorage `sar.iamsar.forms.v1`);
 * builder form tetap murni dari engine volIIIFormsN (label resmi + wajib).
 */

import {
  BRIEFING_SECTIONS_DEF,
  DEBRIEFING_SECTIONS_DEF,
  SEARCH_ACTION_PLAN_PARTS,
  SITREP_FULL_EXTRA_FIELDS,
  SITREP_SHORT_FIELDS,
  buildBriefingForm,
  buildDebriefingForm,
  buildSearchActionPlanMessage,
  buildSitrepFull,
  buildSitrepShort,
  checkSitrepSequence,
  VOLIII_FORMS_EDITION,
  type BuiltForm,
  type FormField,
  type SitrepSequenceCheck,
} from '@/methods/iamsar/volIIIFormsN';

export type FormsMode = 'sitrep-short' | 'sitrep-full' | 'briefing' | 'debriefing' | 'action-plan';

export const FORMS_MODE_LABELS: Record<FormsMode, string> = {
  'sitrep-short': 'SITREP — Short form (App. D)',
  'sitrep-full': 'SITREP — Full form (App. D)',
  'briefing': 'Briefing pencarian (App. E)',
  'debriefing': 'De-briefing pencarian (App. E)',
  'action-plan': 'Search action plan message (App. F)',
};

export interface IamsarFormsInputs {
  mode: FormsMode;
  /** Nilai per field id (label resmi dari engine). */
  values: Record<string, string>;
  /** Nomor SITREP sebelumnya "1, 2, 3" — untuk cek urutan (App. D note 1). */
  prevSitrepNumbers: string;
}

export const IAMSAR_FORMS_DEFAULTS: IamsarFormsInputs = {
  mode: 'sitrep-short',
  values: {},
  prevSitrepNumbers: '1, 2',
};

/**
 * Kondisi BERSIH SITREP/briefing legacy (permintaan operator: setelah login /
 * "Bersihkan Semua" semua worksheet bersih) — nomor SITREP sebelumnya '-'
 * (bukan contoh "1, 2"). `mode` tetap 'sitrep-short': pemilih JENIS dokumen
 * (struktural, bukan isian worksheet — tanpa pilihan aktif panel tidak punya
 * field). IAMSAR_FORMS_DEFAULTS TETAP dipakai fixture uji.
 */
export const IAMSAR_FORMS_CLEAN_INPUTS: IamsarFormsInputs = {
  mode: 'sitrep-short',
  values: {},
  prevSitrepNumbers: '-',
};

/** Definisi field per mode (flatten section defs; SITREP penuh = short + extra). */
export function fieldsForMode(mode: FormsMode): FormField[] {
  switch (mode) {
    case 'sitrep-short':
      return SITREP_SHORT_FIELDS;
    case 'sitrep-full':
      return [...SITREP_SHORT_FIELDS, ...SITREP_FULL_EXTRA_FIELDS];
    case 'briefing':
      return BRIEFING_SECTIONS_DEF.flatMap((s) => s.fields);
    case 'debriefing':
      return DEBRIEFING_SECTIONS_DEF.flatMap((s) => s.fields);
    case 'action-plan':
      return SEARCH_ACTION_PLAN_PARTS.flatMap((s) => s.items);
  }
}

export interface FormsComputed {
  built: BuiltForm | null;
  totalCount: number;
  providedCount: number;
  missingRequired: string[];
  sitrepCheck: SitrepSequenceCheck;
}

/** Parse daftar nomor "1, 2, 3" → angka (entri tak valid diabaikan). */
export function parseSitrepNumbers(raw: string): number[] {
  return raw
    .split(',')
    .map((s) => parseFloat(s.trim()))
    .filter((v) => Number.isFinite(v) && v > 0 && Number.isInteger(v));
}

/**
 * Bangun form aktif + cek urutan SITREP. Form selalu dibangun (field kosong
 * tetap tampil) — kelengkapan dilaporkan lewat missingRequired.
 */
export function computeIamsarForms(inputs: IamsarFormsInputs): FormsComputed {
  const numbers = parseSitrepNumbers(inputs.prevSitrepNumbers);
  const sitrepCheck = checkSitrepSequence(numbers);
  let built: BuiltForm;
  switch (inputs.mode) {
    case 'sitrep-short':
      built = buildSitrepShort(inputs.values);
      break;
    case 'sitrep-full':
      built = buildSitrepFull(inputs.values);
      break;
    case 'briefing':
      built = buildBriefingForm(inputs.values);
      break;
    case 'debriefing':
      built = buildDebriefingForm(inputs.values);
      break;
    case 'action-plan':
      built = buildSearchActionPlanMessage(inputs.values);
      break;
  }
  const allFields = built.sections.flatMap((s) => s.fields);
  return {
    built,
    totalCount: allFields.length,
    providedCount: allFields.filter((f) => f.provided && f.value.trim() !== '').length,
    missingRequired: built.missingRequired,
    sitrepCheck,
  };
}

/** Edisi untuk banner panel. */
export const FORMS_EDITION = VOLIII_FORMS_EDITION;
