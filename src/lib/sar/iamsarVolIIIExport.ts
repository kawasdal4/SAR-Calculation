/**
 * 6I — Ekspor form & checklist IAMSAR Vol III ke lembar cetak (teks/PDF).
 *
 * MENGULANG pola ekspor yang ada (src/lib/sar/searchActionPlan.ts — renderer
 * App. L-23 — dan src/components/sar/ExportButtons.tsx — jsPDF/autoTable):
 * mesin form ada di src/methods/iamsar/volIIIFormsN.ts (6H, semua field
 * VERIFIED dari Vol III 2022 App. D/E/F, §9/§12). Renderer di sini hanya
 * memformat BuiltForm → baris teks berlabel edisi; tidak ada logika baru.
 *
 * Penanda field wajib yang belum diisi memakai teks form kosong resmi:
 * nilai kosong dicetak '*** BELUM DIISI ***' agar lembar cetak tetap bisa
 * diisi manual (form kosong = lembar kerja resmi).
 */

import {
  MULTIPLE_AIRCRAFT_CHECKLIST,
  ON_SCENE_SITREP_SECTIONS,
  SEARCH_ACTION_PLAN_WORKSHEET_LINES,
  SITREP_NOTES,
  TOTAL_AVAILABLE_EFFORT_WORKSHEET_LINES,
  VOLIII_FORMS_EDITION,
  buildBriefingForm,
  buildDebriefingForm,
  buildSearchActionPlanMessage,
  buildSitrepFull,
  buildSitrepShort,
  type BuiltForm,
  type ChecklistRow,
} from '@/methods/iamsar/volIIIFormsN';

/** Label edisi yang menyertai SEMUA keluaran ekspor IAMSAR (6I). */
export const IAMSAR_OUTPUT_EDITION = 'IAMSAR Manual 2022 (Vol I–III)';

export const MISSING_VALUE_MARK = '*** BELUM DIISI ***';

export type VolIIIFormInput = Record<string, string>;

/** Header edisi standar untuk setiap lembar. */
export function editionHeaderLine(sheetTitle: string): string {
  return `[${sheetTitle}] — Sumber: ${VOLIII_FORMS_EDITION} — ${IAMSAR_OUTPUT_EDITION}`;
}

function renderForm(form: BuiltForm, title: string): string[] {
  const out: string[] = [editionHeaderLine(title)];
  out.push(`Form: ${form.form}`);
  for (const section of form.sections) {
    out.push('');
    out.push(`== ${section.section} ==`);
    for (const field of section.fields) {
      const value = field.provided ? field.value : MISSING_VALUE_MARK;
      out.push(`${field.label}: ${value}`);
    }
  }
  if (form.missingRequired.length > 0) {
    out.push('');
    out.push(`WAJIB BELUM DIISI (${form.missingRequired.length}): ${form.missingRequired.join('; ')}`);
  }
  if (form.notes.length > 0) {
    out.push('');
    for (const note of form.notes) out.push(note);
  }
  return out;
}

export type SitrepKind = 'short' | 'full';

/**
 * SITREP App. D. `opts.final` menandai final SITREP (note 6) dan memakai
 * full form; bagian "Status of case" (§9) dilampirkan pada final.
 */
export function renderSitrepText(
  kind: SitrepKind,
  input: VolIIIFormInput,
  opts?: { final?: boolean; onScene?: boolean },
): string {
  const isFinal = opts?.final === true;
  const effectiveKind: SitrepKind = isFinal ? 'full' : kind;
  const built = effectiveKind === 'short' ? buildSitrepShort(input) : buildSitrepFull(input);
  const title = isFinal
    ? 'SITREP FINAL (App. D note 6)'
    : effectiveKind === 'short'
      ? 'SITREP SHORT FORM (App. D)'
      : 'SITREP FULL FORM (App. D)';
  const lines = renderForm(built, title);
  if (opts?.onScene) {
    lines.push('');
    lines.push('== SITREP on-scene, lima bagian (§9) ==');
    for (const sec of ON_SCENE_SITREP_SECTIONS) {
      lines.push(`-- ${sec.section}`);
      for (const item of sec.items) lines.push(`   - ${item}`);
    }
  }
  return lines.join('\n');
}

/** SAR briefing form (App. E) — lembar serah perintah sebelum penugasan. */
export function renderBriefingText(input: VolIIIFormInput): string {
  return renderForm(buildBriefingForm(input), 'SAR BRIEFING FORM (App. E)').join('\n');
}

/** SAR debriefing form (App. E) — hasil yang memengaruhi rencana berikutnya. */
export function renderDebriefingText(input: VolIIIFormInput): string {
  return renderForm(buildDebriefingForm(input), 'SAR DEBRIEFING FORM (App. E)').join('\n');
}

/** Pesan search action plan tujuh bagian (§12). */
export function renderActionPlanMessageText(input: VolIIIFormInput): string {
  return renderForm(
    buildSearchActionPlanMessage(input),
    'SEARCH ACTION PLAN MESSAGE (§12, tujuh bagian)',
  ).join('\n');
}

function checklistRowText(row: ChecklistRow): string {
  const mark = (v: boolean) => (v ? 'X' : '.');
  return `${String(row.serial).padStart(2, '0')}  ${row.task.padEnd(52, ' ')}  ACO=${mark(row.roles.ACO)} SMC=${mark(row.roles.SMC)} ATS=${mark(row.roles.ATS)} SRU=${mark(row.roles.SRU)}`;
}

/** Checklist multiple aircraft (App. F) — matriks 17 tugas × peran. */
export function renderMultipleAircraftChecklistText(): string {
  const lines = [
    editionHeaderLine('CHECKLIST MULTIPLE AIRCRAFT SAR OPERATIONS (App. F)'),
    'Catatan: X = tindakan diperlukan / informasi diterima pada form resmi.',
    '',
    'NO  TUGAS                                               PERAN',
  ];
  for (const row of MULTIPLE_AIRCRAFT_CHECKLIST) lines.push(checklistRowText(row));
  return lines.join('\n');
}

/** Lembar kerja workbook pengguna (provenance XLS, hitung = 6E/6G) sebagai lampiran cetak. */
export function renderWorksheetAttachmentsText(): string {
  const lines = [
    editionHeaderLine('LEMBAR KERJA — WORKBOOK OPTIMAL SEARCH PLANNING (provenance XLS; mesin hitung = modul 6E/6G)'),
    '',
    '-- Total Available Search Effort Worksheet (baris 1-16)',
  ];
  for (const l of TOTAL_AVAILABLE_EFFORT_WORKSHEET_LINES) {
    lines.push(`${l.line}. ${l.label}${l.note ? `  [${l.note}]` : ''}`);
  }
  lines.push('');
  lines.push('-- Search Action Plan worksheet (per tipe datum; pola/waypoint = 6G)');
  for (const l of SEARCH_ACTION_PLAN_WORKSHEET_LINES) {
    lines.push(`${l.line}  ${l.label}`);
  }
  lines.push('');
  lines.push('-- Catatan SITREP (App. D)');
  for (const note of SITREP_NOTES) lines.push(note);
  return lines.join('\n');
}

/** Paket lengkap: semua form Vol III + lampiran lembar kerja (satu dokumen). */
export function renderVolIIIFormsPack(input: {
  sitrep: VolIIIFormInput;
  briefing: VolIIIFormInput;
  debriefing: VolIIIFormInput;
  actionPlan: VolIIIFormInput;
}, opts?: { sitrepKind?: SitrepKind; sitrepFinal?: boolean }): string {
  const blocks = [
    renderSitrepText(opts?.sitrepKind ?? 'short', input.sitrep, { final: opts?.sitrepFinal, onScene: true }),
    renderBriefingText(input.briefing),
    renderDebriefingText(input.debriefing),
    renderActionPlanMessageText(input.actionPlan),
    renderMultipleAircraftChecklistText(),
    renderWorksheetAttachmentsText(),
  ];
  return ['='.repeat(72), 'PAKET FORM & CHECKLIST IAMSAR VOL III', editionHeaderLine('PAKET LENGKAP'), '='.repeat(72), '', blocks.join('\n\n')].join('\n');
}
