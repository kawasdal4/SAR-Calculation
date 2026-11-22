/**
 * 6H — Uji form & checklist IAMSAR Vol III (SITREP App. D, briefing/debriefing
 * App. E, search action plan message §12, checklist App. F) + struktur lembar
 * kerja workbook pengguna (provenance XLS; mesin hitung = 6E/6G).
 *
 * VERIFIED: semua field/label/notes diekstrak dari teks tercetak Vol III 2022
 * (upload/iamsar 2022 vol 3.pdf) dan workbook "Optimal Search Planning New
 * (1).xls" (26 sheet).
 */
import { describe, expect, test } from 'bun:test';
import {
  BRIEFING_SECTIONS_DEF,
  DEBRIEFING_SECTIONS_DEF,
  EFFORT_ALLOCATION_WORKSHEET_LINES,
  MULTIPLE_AIRCRAFT_CHECKLIST,
  ON_SCENE_SITREP_SECTIONS,
  SEARCH_ACTION_PLAN_PARTS,
  SEARCH_ACTION_PLAN_WORKSHEET_LINES,
  SITREP_FIRST_IS_SHORT,
  SITREP_FULL_EXTRA_FIELDS,
  SITREP_NO_CHANGE_INTERVAL_H,
  SITREP_NOTES,
  SITREP_SHORT_FIELDS,
  TOTAL_AVAILABLE_EFFORT_WORKSHEET_LINES,
  VOLIII_FORMS_EDITION,
  buildBriefingForm,
  buildDebriefingForm,
  buildSearchActionPlanMessage,
  buildSitrepFull,
  buildSitrepShort,
  checkSitrepSequence,
  nextSitrepFormKind,
} from '../../src/methods/iamsar/volIIIFormsN';
import { computeSearchEnduranceH } from '../../src/methods/iamsar/podEffort';
import { iamsarProfile } from '../../src/methods/iamsar';

const SHORT_OK: Record<string, string> = {
  priority: 'DISTRESS',
  dateTime: '212130Z NOV 2026',
  from: 'RCC JAKARTA',
  to: 'RSC/KRI NALA',
  sitrepNumber: 'SAR SITREP (3)',
  casualtyIdentity: 'KM SINKA, call sign YD-2211, flag IDN',
  position: '03 21.5N 127 24.8E',
  situation: 'DISTRESS 211900Z NOV 2026; sinking',
  personsAtRisk: '12',
  assistanceRequired: 'SRU udara & laut',
  coordinatingRCC: 'RCC JAKARTA',
};

describe('SITREP App. D (VERIFIED)', () => {
  test('short form: 11 kolom, semua wajib', () => {
    expect(SITREP_SHORT_FIELDS).toHaveLength(11);
    expect(SITREP_SHORT_FIELDS.every((f) => f.required)).toBe(true);
    expect(SITREP_SHORT_FIELDS.map((f) => f.id)).toContain('sitrepNumber');
    expect(SITREP_SHORT_FIELDS.map((f) => f.id)).toContain('coordinatingRCC');
  });

  test('full form: 7 bagian tambahan', () => {
    expect(SITREP_FULL_EXTRA_FIELDS).toHaveLength(7);
    expect(SITREP_FULL_EXTRA_FIELDS[0].label).toContain('Description of casualty');
    expect(SITREP_FULL_EXTRA_FIELDS[4].label).toContain('Coordinating instructions');
  });

  test('buildSitrepShort: terisi penuh & missing detection', () => {
    const ok = buildSitrepShort(SHORT_OK);
    expect(ok.form).toContain('Short form');
    expect(ok.missingRequired).toHaveLength(0);
    expect(ok.sections[0].fields[0].value).toBe('DISTRESS');
    const bad = buildSitrepShort({ priority: 'DISTRESS' });
    expect(bad.missingRequired.length).toBe(10);
    expect(bad.missingRequired).toContain('Coordinating RCC');
    expect(ok.edition).toBe(VOLIII_FORMS_EDITION);
  });

  test('buildSitrepFull: short sebagai basis + tambahan', () => {
    const full = buildSitrepFull({ ...SHORT_OK, futurePlans: 'lanjut sweep kedua' });
    expect(full.sections[0].section).toContain('Short form');
    expect(full.sections[1].section).toContain('Full form');
    const fp = full.sections[1].fields.find((f) => f.id === 'futurePlans')!;
    expect(fp.provided).toBe(true);
    expect(fp.value).toBe('lanjut sweep kedua');
  });

  test('catatan App. D (6 note) & aturan urutan', () => {
    expect(SITREP_NOTES).toHaveLength(6);
    expect(SITREP_NOTES[4]).toContain('3 jam');
    expect(SITREP_NOTES[5]).toContain('final SITREP');
    expect(checkSitrepSequence([1, 2, 3]).ok).toBe(true);
    expect(checkSitrepSequence([1, 3]).ok).toBe(false);
    expect(checkSitrepSequence([]).ok).toBe(true);
  });

  test('aturan bentuk SITREP berikutnya (§9 + note 2/6)', () => {
    expect(nextSitrepFormKind('short', false)).toBe('full');
    expect(nextSitrepFormKind('full', true)).toBe('full');
    expect(SITREP_NO_CHANGE_INTERVAL_H).toBe(3);
    expect(SITREP_FIRST_IS_SHORT).toBe(true);
  });

  test('SITREP on-scene §9: lima bagian', () => {
    expect(ON_SCENE_SITREP_SECTIONS.map((s) => s.section)).toEqual([
      'Identification', 'Situation', 'Action taken', 'Future plans', 'Status of case',
    ]);
    const action = ON_SCENE_SITREP_SECTIONS[2];
    expect(action.items[1]).toContain('area dicari');
  });
});

describe('Briefing & debriefing App. E (VERIFIED)', () => {
  test('struktur section briefing', () => {
    const sections = BRIEFING_SECTIONS_DEF.map((s) => s.section);
    expect(sections[0]).toContain('header');
    expect(sections[1]).toContain('description of search object');
    expect(sections[2]).toContain('assigned search areas');
    expect(sections[3]).toContain('progress reports');
    expect(sections[4]).toContain('special instructions');
  });

  test('struktur section debriefing + field kunci', () => {
    const ids = DEBRIEFING_SECTIONS_DEF.flatMap((s) => s.fields.map((f) => f.id));
    expect(ids).toContain('areaActuallySearched');
    expect(ids).toContain('objectLocated');
    expect(ids).toContain('survivors');
    expect(ids).toContain('remarks');
  });

  test('buildBriefingForm / buildDebriefingForm', () => {
    const b = buildBriefingForm({
      sar: 'SAR 2/2026', date: '21 NOV 2026', searchCraftNumber: 'B-1712',
      natureOfDistress: 'ditching PK-TAL', objectType: 'Aero Commander 500',
      objectNumber: 'PK-TAL', objectPob: '8', area: 'A-1',
      typeOfSearch: 'PS', commenceSearch: '03 20N 127 30E', coordinatingAgency: 'RCC JAKARTA',
      progressTo: 'OSC', progressEveryH: '1',
    });
    expect(b.missingRequired).toHaveLength(0);
    const missing = buildBriefingForm({});
    expect(missing.missingRequired.length).toBeGreaterThan(5);
    const d = buildDebriefingForm({
      sar: 'SAR 2/2026', searchCraft: 'B-1712', date: '21 NOV 2026',
      areaActuallySearched: 'A-1 utuh', typeOfSearch: 'PS', dateName: '21 NOV 2026 — Bhaskara',
    });
    expect(d.missingRequired).toHaveLength(0);
    expect(d.edition).toBe(VOLIII_FORMS_EDITION);
  });
});

describe('Search action plan message §12 (VERIFIED, tujuh bagian)', () => {
  test('urutan 7 bagian', () => {
    expect(SEARCH_ACTION_PLAN_PARTS.map((p) => p.part)).toEqual([
      'Situation', 'Action', 'Search area(s)', 'Execution',
      'Coordination required', 'Communications', 'Reports',
    ]);
  });

  test('sub-bagian tercetak ada', () => {
    const situation = SEARCH_ACTION_PLAN_PARTS[0];
    expect(situation.items.map((i) => i.id)).toContain('pob');
    expect(situation.items.map((i) => i.id)).toContain('searchObjects');
    expect(SEARCH_ACTION_PLAN_PARTS[3].items[0].label).toContain('search pattern');
    expect(SEARCH_ACTION_PLAN_PARTS[5].items[0].label).toContain('monitor channels');
    expect(SEARCH_ACTION_PLAN_PARTS[6].items[0].label).toContain('coverage factors');
  });

  test('buildSearchActionPlanMessage', () => {
    const ok = buildSearchActionPlanMessage({
      incidentDescription: 'ditching', incidentPosition: '03 21.5N 127 24.8E',
      pob: '8', searchObjects: 'fuselage + liferaft',
      actionRequested: 'PS sweep A-1', areaDesignation: 'A-1 30x12NM',
      execution: 'B-1712 PS 45T', coordination: 'OSC KRI NALA',
      communications: 'VHF 16/123.1', reports: 'SITREP tiap 1 jam',
    });
    expect(ok.missingRequired).toHaveLength(0);
    expect(ok.sections).toHaveLength(7);
    const bad = buildSearchActionPlanMessage({});
    expect(bad.missingRequired.length).toBe(10); // 4+1+1+1+1+1+1 = 10 wajib
  });
});

describe('Checklist Appendix F (VERIFIED, 17 tugas)', () => {
  test('17 baris, contoh peran sesuai form', () => {
    expect(MULTIPLE_AIRCRAFT_CHECKLIST).toHaveLength(17);
    const row1 = MULTIPLE_AIRCRAFT_CHECKLIST[0];
    expect(row1.task).toBe('Declare emergency phase');
    expect(row1.roles).toEqual({ ACO: false, SMC: true, ATS: false, SRU: false });
    const row10 = MULTIPLE_AIRCRAFT_CHECKLIST[9];
    expect(row10.task).toBe('Call ACO before entering area');
    expect(row10.roles).toEqual({ ACO: false, SMC: false, ATS: false, SRU: true });
    const row13 = MULTIPLE_AIRCRAFT_CHECKLIST[12];
    expect(row13.task).toContain('situation reports');
    expect(row13.roles).toEqual({ ACO: true, SMC: true, ATS: false, SRU: true });
  });
});

describe('Lembar kerja workbook pengguna (provenance XLS; hitung = 6E/6G)', () => {
  test('Total Available Search Effort: 16 baris + rule T=85% identik engine 6E', () => {
    expect(TOTAL_AVAILABLE_EFFORT_WORKSHEET_LINES).toHaveLength(16);
    const t6 = TOTAL_AVAILABLE_EFFORT_WORKSHEET_LINES.find((l) => l.line === 6)!;
    expect(t6.note).toContain('85%');
    expect(computeSearchEnduranceH(4, 5)).toBeCloseTo(3.4, 10);
    const l16 = TOTAL_AVAILABLE_EFFORT_WORKSHEET_LINES.find((l) => l.line === 16)!;
    expect(l16.label).toContain('SR > 4');
  });

  test('Effort Allocation: 16 baris dengan dimensi per tipe datum', () => {
    expect(EFFORT_ALLOCATION_WORKSHEET_LINES).toHaveLength(16);
    const l7 = EFFORT_ALLOCATION_WORKSHEET_LINES.find((l) => l.line === 7)!;
    expect(l7.label).toContain('leeway divergence');
    const l14 = EFFORT_ALLOCATION_WORKSHEET_LINES.find((l) => l.line === 14)!;
    expect(l14.label).toContain('2R + DD');
    expect(l14.label).toContain('2R + Lb');
  });

  test('Search Action Plan worksheet: 12 baris + P1-P4 + ringkasan', () => {
    expect(SEARCH_ACTION_PLAN_WORKSHEET_LINES).toHaveLength(14);
    expect(SEARCH_ACTION_PLAN_WORKSHEET_LINES.some((l) => l.line === 'P1-P4')).toBe(true);
    expect(SEARCH_ACTION_PLAN_WORKSHEET_LINES.some((l) => l.line === 'Summary')).toBe(true);
    expect(SEARCH_ACTION_PLAN_WORKSHEET_LINES.some((l) => l.label.startsWith('Track Spacing'))).toBe(true);
  });
});

describe('Registry & profil (6H)', () => {
  test('registry berisi fungsi form (total profil kini 58 dengan gerbang 6J)', () => {
    const keys = Object.keys(iamsarProfile.calculations as Record<string, unknown>);
    expect(keys).toContain('buildSitrepShort');
    expect(keys).toContain('buildSitrepFull');
    expect(keys).toContain('buildBriefingForm');
    expect(keys).toContain('buildDebriefingForm');
    expect(keys).toContain('buildSearchActionPlanMessage');
    expect(keys).toHaveLength(58);
  });
});
