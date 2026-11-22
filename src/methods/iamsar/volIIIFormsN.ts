/**
 * FORM & CHECKLIST IAMSAR Vol III (2022) — sub-tahap 6H.
 *
 * SUMBER RESMI (diekstrak dari PDF resmi milik pengguna,
 * upload/iamsar 2022 vol 3.pdf):
 *
 * VERIFIED (teks tercetak):
 *  - Appendix D: Standard format for search and rescue situation report
 *    (SITREP) — short form (11 kolom) & full form (7 bagian tambahan) + 6
 *    catatan (penomoran berurutan, short form saat minta bantuan, "no change"
 *    tiap ~3 jam saat operasi panjang, final SITREP saat kasus selesai).
 *  - §9 (OSC): SITREP on-scene — Identification / Situation / Action taken /
 *    Future plans / Status of case; "no change" SITREP tiap ±3 jam; final
 *    SITREP sebagai konfirmasi penutupan.
 *  - Appendix E: SAR briefing and debriefing form — bagian Briefing (header,
 *    nature of distress, description of search object, assigned search areas,
 *    progress reports, special instructions) & Debriefing (header, waktu,
 *    area sebenarnya dicari, jenis pola, altitude/visibility, terrain/sea
 *    state, observers, weather, object located, survivors, sightings,
 *    telecommunications, remarks, date/name).
 *  - §12: Search action plan message — TUJUH bagian (Situation, Action,
 *    Search area(s), Execution, Coordination required, Communications,
 *    Reports) dengan rincian sub-bagian tercetak.
 *  - Appendix F: Checklist multiple aircraft SAR operations — 17 tugas ×
 *    peran (ACO/SMC/ATS/SRU).
 *
 * CROSS-CHECK WORKBOOK PENGGUNA (upload/Optimal Search Planning New (1).xls,
 * 26 sheet): struktur "Total Available Search Effort Worksheet" (baris 1-16;
 * T = 85% dari baris 4 ATAU 5 yang lebih kecil — identik dengan aturan
 * computeSearchEnduranceH 6E) & "Effort Allocation Worksheet" (baris 1-16 +
 * dimensi area per tipe datum: Length = 2R / (2R)+DD / Lb+ekstensi; line 10
 * nearest assignable S; line 15-16 plot & bagi 2 sub-area). Digunakan sebagai
 * definisi lembar kerja cetak (provenance XLS) — mesin hitungnya ada di 6E
 * (podEffort.ts, effortAllocation).
 */

export const VOLIII_FORMS_EDITION = 'IAMSAR Vol III (2022 ed.), App. D/E/F, §9/§12';

export interface FormField {
  id: string;
  /** Label persis pada form resmi. */
  label: string;
  /** true = wajib terisi agar form sah untuk dikirim. */
  required: boolean;
}

export interface BuiltFormSection {
  section: string;
  fields: Array<FormField & { value: string; provided: boolean }>;
}

export interface BuiltForm {
  form: string;
  edition: string;
  sections: BuiltFormSection[];
  /** Field wajib yang belum diisi (form tetap dibangun, daftar mengikuti). */
  missingRequired: string[];
  notes: string[];
}

function buildSections(
  form: string,
  edition: string,
  defs: Array<{ section: string; fields: FormField[] }>,
  input: Record<string, string>,
  notes: string[] = [],
): BuiltForm {
  const sections: BuiltFormSection[] = [];
  const missing: string[] = [];
  for (const def of defs) {
    const fields = def.fields.map((f) => {
      const value = (input[f.id] ?? '').trim();
      const provided = value.length > 0;
      if (f.required && !provided) missing.push(`${f.label}`);
      return { ...f, value, provided };
    });
    sections.push({ section: def.section, fields });
  }
  return { form, edition, sections, missingRequired: missing, notes };
}

// ---------------------------------------------------------------------------
// Appendix D — SITREP
// ---------------------------------------------------------------------------

export const SITREP_SHORT_FIELDS: FormField[] = [
  { id: 'priority', label: 'Transmission priority (distress/urgency, etc.)', required: true },
  { id: 'dateTime', label: 'Date and time (UTC or local date time group)', required: true },
  { id: 'from', label: 'From (originating RCC)', required: true },
  { id: 'to', label: 'To', required: true },
  { id: 'sitrepNumber', label: 'SAR SITREP (number) — nature of message & completeness of sequence', required: true },
  { id: 'casualtyIdentity', label: 'Identity of casualty (name, call sign, flag State)', required: true },
  { id: 'position', label: 'Position (latitude/longitude)', required: true },
  { id: 'situation', label: 'Situation (type of message; date/time; nature of distress/urgency)', required: true },
  { id: 'personsAtRisk', label: 'Number of persons at risk', required: true },
  { id: 'assistanceRequired', label: 'Assistance required', required: true },
  { id: 'coordinatingRCC', label: 'Coordinating RCC', required: true },
];

export const SITREP_FULL_EXTRA_FIELDS: FormField[] = [
  { id: 'casualtyDescription', label: 'Description of casualty (physical, owner/charterer, cargo, passage, life-saving appliances)', required: false },
  { id: 'weatherOnScene', label: 'Weather on scene (wind, sea/swell, temp, visibility, cloud, pressure)', required: false },
  { id: 'initialActions', label: 'Initial actions taken (by distressed craft and RCC)', required: false },
  { id: 'searchArea', label: 'Search area (as planned by RCC)', required: false },
  { id: 'coordinatingInstructions', label: 'Coordinating instructions (OSC designated, units participating, communications)', required: false },
  { id: 'futurePlans', label: 'Future plans', required: false },
  { id: 'additionalInfo', label: 'Additional information/conclusion (include time SAR operation terminated)', required: false },
];

/** Catatan Appendix D (VERIFIED, 1-6). */
export const SITREP_NOTES: string[] = [
  'Note 1: Setiap SITREP untuk kasus yang sama diberi nomor berurutan.',
  'Note 2: Jika bantuan dari penerima diperlukan, SITREP pertama memakai short form bila informasi lain belum tersedia.',
  'Note 3: Bila waktu memungkinkan, full form untuk SITREP pertama atau untuk melengkapinya.',
  'Note 4: SITREP berikutnya dikirim segera saat ada informasi baru (terutama cuaca on-scene); informasi yang sudah dikirim tidak perlu diulang.',
  'Note 5: Operasi panjang: "no change" SITREP tiap sekitar 3 jam untuk meyakinkan penerima.',
  'Note 6: Saat kasus selesai, final SITREP dikirim sebagai konfirmasi.',
];

/** Interval "no change" SITREP untuk operasi panjang (±3 jam — App. D note 5). */
export const SITREP_NO_CHANGE_INTERVAL_H = 3;

/** SITREP pertama: berbentuk short form (App. D note 2). */
export const SITREP_FIRST_IS_SHORT = true;

export interface SitrepSequenceCheck {
  ok: boolean;
  problem?: string;
}

/** Nomor SITREP harus berurutan sepanjang kasus (App. D note 1; §9). */
export function checkSitrepSequence(numbers: number[]): SitrepSequenceCheck {
  if (numbers.length === 0) return { ok: true };
  for (let i = 0; i < numbers.length; i++) {
    if (numbers[i] !== i + 1) {
      return { ok: false, problem: `SITREP ke-${i + 1} bernomor ${numbers[i]} — harus ${i + 1} (berurutan).` };
    }
  }
  return { ok: true };
}

/** Bentuk SITREP berikutnya sesuai aturan (§9 + App. D): final/full/no-change. */
export function nextSitrepFormKind(
  lastKind: 'short' | 'full',
  isFinal: boolean,
): 'short' | 'full' {
  if (isFinal) return 'full'; // Note 6: final SITREP = konfirmasi penutupan
  return lastKind === 'short' ? 'full' : 'full';
}

/** SITREP short form (App. D) — semua kolom short wajib terisi. */
export function buildSitrepShort(input: Record<string, string>): BuiltForm {
  return buildSections('SITREP — Short form', VOLIII_FORMS_EDITION,
    [{ section: 'Short form', fields: SITREP_SHORT_FIELDS }], input, SITREP_NOTES);
}

/** SITREP full form (App. D): short form + bagian tambahan sesuai kebutuhan. */
export function buildSitrepFull(input: Record<string, string>): BuiltForm {
  return buildSections('SITREP — Full form', VOLIII_FORMS_EDITION, [
    { section: 'Short form (basis)', fields: SITREP_SHORT_FIELDS },
    { section: 'Full form — additional sections (as required)', fields: SITREP_FULL_EXTRA_FIELDS },
  ], input, SITREP_NOTES);
}

/** Struktur SITREP on-scene (§9 OSC) — lima bagian tercetak. */
export const ON_SCENE_SITREP_SECTIONS: Array<{ section: string; items: string[] }> = [
  { section: 'Identification', items: ['biasanya di subject line', 'SITREP number', 'identification of the distressed craft', 'short description of the emergency', 'numbered sequentially throughout the case', 'OSC baru melanjutkan urutan nomor'] },
  { section: 'Situation', items: ['description of the case', 'conditions that affect the case', 'amplifying information; setelah SITREP pertama hanya perubahan yang dilaporkan'] },
  { section: 'Action taken', items: ['semua tindakan sejak laporan terakhir + hasilnya', 'pencarian gagal: area dicari, jam dicari, faktor penurun efektivitas (cuaca/peralatan)'] },
  { section: 'Future plans', items: ['rencana tindakan', 'recommendations', 'permintaan bantuan tambahan'] },
  { section: 'Status of case', items: ['umumnya hanya pada final SITREP: kasus ditutup atau pencarian ditangguhkan'] },
];

// ---------------------------------------------------------------------------
// Appendix E — SAR briefing and debriefing form
// ---------------------------------------------------------------------------

export const BRIEFING_SECTIONS_DEF: Array<{ section: string; fields: FormField[] }> = [
  { section: 'Briefing — header', fields: [
    { id: 'sar', label: 'SAR', required: true },
    { id: 'date', label: 'Date', required: true },
    { id: 'searchCraftNumber', label: 'Search Craft Number', required: true },
    { id: 'unit', label: 'Unit', required: false },
    { id: 'captain', label: 'Captain', required: false },
    { id: 'natureOfDistress', label: 'Details as to nature of distress or emergency', required: true },
  ] },
  { section: 'Briefing — description of search object', fields: [
    { id: 'objectType', label: 'Type of aircraft or vessel', required: true },
    { id: 'objectNumber', label: 'Number or name of craft', required: true },
    { id: 'objectLength', label: 'Length — Width (wingspan)', required: false },
    { id: 'objectPob', label: 'Number on board', required: true },
    { id: 'objectDescription', label: 'Full description of craft, including colour and markings', required: false },
    { id: 'objectFrequencies', label: 'Frequencies of missing craft', required: false },
  ] },
  { section: 'Briefing — assigned search areas', fields: [
    { id: 'area', label: 'Area', required: true },
    { id: 'typeOfSearch', label: 'Type of search', required: true },
    { id: 'altitudeVisibility', label: 'Altitude/Visibility — Time on task', required: false },
    { id: 'commenceSearch', label: 'Commence search at (position) and track (N-S) (E-W)', required: true },
    { id: 'frequencies', label: 'Frequencies', required: false },
    { id: 'coordinatingAgency', label: 'Coordinating agency', required: true },
    { id: 'aircraft', label: 'Aircraft', required: false },
    { id: 'surfaceVessels', label: 'Surface vessels', required: false },
    { id: 'others', label: 'Others', required: false },
  ] },
  { section: 'Briefing — progress reports', fields: [
    { id: 'progressTo', label: 'Progress reports: to be passed to', required: true },
    { id: 'progressEveryH', label: 'every (hours)', required: true },
    { id: 'weatherEveryH', label: 'with weather report included every (hours)', required: false },
  ] },
  { section: 'Briefing — special instructions', fields: [
    { id: 'specialInstructions', label: 'Special instructions', required: false },
  ] },
];

export const DEBRIEFING_SECTIONS_DEF: Array<{ section: string; fields: FormField[] }> = [
  { section: 'Debriefing — header', fields: [
    { id: 'sar', label: 'SAR', required: true },
    { id: 'searchCraft', label: 'Search craft', required: true },
    { id: 'date', label: 'Date', required: true },
    { id: 'pointOfDeparture', label: 'Point of departure', required: false },
    { id: 'pointOfLanding', label: 'Point of landing', required: false },
    { id: 'timeOff', label: 'Time off', required: false },
    { id: 'onTask', label: 'On task', required: false },
    { id: 'offTask', label: 'Off task', required: false },
    { id: 'landed', label: 'Landed', required: false },
  ] },
  { section: 'Debriefing — hasil pencarian', fields: [
    { id: 'areaActuallySearched', label: 'Area actually searched', required: true },
    { id: 'typeOfSearch', label: 'Type of search', required: true },
    { id: 'altitudeVisibility', label: 'Altitude/Visibility', required: false },
    { id: 'terrainSeaState', label: 'Terrain or sea state', required: false },
    { id: 'numberOfObservers', label: 'Number of observers', required: false },
    { id: 'weatherConditions', label: 'Weather conditions in search area (visibility, wind velocity, ceiling, etc.)', required: false },
    { id: 'objectLocated', label: 'Object of search (located) at position', required: false },
    { id: 'survivors', label: 'Number and condition of survivors', required: false },
    { id: 'sightings', label: 'Sightings and/or other reports', required: false },
    { id: 'telecommunications', label: 'Telecommunications (quality and/or changes other than briefed)', required: false },
    { id: 'remarks', label: 'Remarks (action taken, problems, criticism, suggestions)', required: false },
    { id: 'dateName', label: 'Date — Name', required: true },
  ] },
];

/** Form briefing (App. E). Debriefing fasilitas memengaruhi rencana pencarian berikutnya (§9). */
export function buildBriefingForm(input: Record<string, string>): BuiltForm {
  return buildSections('SAR briefing form', VOLIII_FORMS_EDITION,
    BRIEFING_SECTIONS_DEF, input);
}

/** Form debriefing (App. E). */
export function buildDebriefingForm(input: Record<string, string>): BuiltForm {
  return buildSections('SAR debriefing form', VOLIII_FORMS_EDITION,
    DEBRIEFING_SECTIONS_DEF, input);
}

// ---------------------------------------------------------------------------
// §12 — Search action plan message (tujuh bagian)
// ---------------------------------------------------------------------------

export const SEARCH_ACTION_PLAN_PARTS: Array<{ part: string; items: FormField[] }> = [
  { part: 'Situation', items: [
    { id: 'incidentDescription', label: 'a brief description of the incident', required: true },
    { id: 'incidentPosition', label: 'position of the incident, and time that it occurred', required: true },
    { id: 'pob', label: 'number of persons on board (POBs)', required: true },
    { id: 'searchObjects', label: 'primary and secondary search objects', required: true },
    { id: 'survivalEquipment', label: 'amount and types of survival equipment', required: false },
    { id: 'weatherForecast', label: 'weather forecast and period of forecast', required: false },
    { id: 'facilitiesOnScene', label: 'SAR facilities on scene', required: false },
  ] },
  { part: 'Action', items: [
    { id: 'actionRequested', label: 'action requested of SAR facilities', required: true },
  ] },
  { part: 'Search area(s)', items: [
    { id: 'areaDesignation', label: 'area designation, size, corner points, centre point, and circle radius', required: true },
    { id: 'areaOtherData', label: 'other essential data', required: false },
  ] },
  { part: 'Execution', items: [
    { id: 'execution', label: 'SAR facility identification, parent agency, search pattern, creep direction, commence search points, and altitude', required: true },
  ] },
  { part: 'Coordination required', items: [
    { id: 'coordination', label: 'SMC/OSC/ACO designation, on-scene times, track spacing & coverage factors, OSC/ACO instructions (DMB), airspace reservations, safety instructions, change of coordination, relief instructions, authorizations', required: true },
  ] },
  { part: 'Communications', items: [
    { id: 'communications', label: 'coordinating/on-scene/monitor channels, OSC-ACO identification, press channels if appropriate', required: true },
  ] },
  { part: 'Reports', items: [
    { id: 'reports', label: 'OSC reports (weather, progress, SITREP per format standar); parent agency daily summary (hours flown, areas searched, coverage factors)', required: true },
  ] },
];

/**
 * Pesan search action plan (§12): SMC menyediakannya; OSC/ACO/fasilitas
 * melaksanakan (contoh pesan: Appendix B). OSC dapat diberi wewenang SMC
 * untuk mengubah rencana berdasarkan kondisi on-scene.
 */
export function buildSearchActionPlanMessage(input: Record<string, string>): BuiltForm {
  return buildSections('Search action plan message', VOLIII_FORMS_EDITION,
    SEARCH_ACTION_PLAN_PARTS.map((p) => ({ section: p.part, fields: p.items })),
    input);
}

// ---------------------------------------------------------------------------
// Appendix F — checklist multiple aircraft SAR operations (17 tugas)
// ---------------------------------------------------------------------------

export type ChecklistRole = 'ACO' | 'SMC' | 'ATS' | 'SRU';

export interface ChecklistRow {
  serial: number;
  task: string;
  /** true = "X" pada form resmi. */
  roles: Record<ChecklistRole, boolean>;
}

/** Appendix F (VERIFIED, 17 baris). */
export const MULTIPLE_AIRCRAFT_CHECKLIST: ChecklistRow[] = [
  { serial: 1, task: 'Declare emergency phase', roles: { ACO: false, SMC: true, ATS: false, SRU: false } },
  { serial: 2, task: 'Identify requirement for ACO', roles: { ACO: false, SMC: true, ATS: false, SRU: false } },
  { serial: 3, task: 'Designate and notify ACO', roles: { ACO: false, SMC: true, ATS: false, SRU: false } },
  { serial: 4, task: 'Inform ATS units and establish area of SAR action', roles: { ACO: false, SMC: true, ATS: true, SRU: false } },
  { serial: 5, task: 'Identify aircraft and capabilities', roles: { ACO: true, SMC: true, ATS: false, SRU: true } },
  { serial: 6, task: 'Develop and promulgate plan', roles: { ACO: true, SMC: true, ATS: false, SRU: false } },
  { serial: 7, task: 'Establish cooperation with OSC', roles: { ACO: true, SMC: true, ATS: false, SRU: false } },
  { serial: 8, task: 'Coordination with ATS', roles: { ACO: true, SMC: false, ATS: true, SRU: false } },
  { serial: 9, task: 'Manage aircraft activities', roles: { ACO: true, SMC: false, ATS: false, SRU: false } },
  { serial: 10, task: 'Call ACO before entering area', roles: { ACO: false, SMC: false, ATS: false, SRU: true } },
  { serial: 11, task: 'Call ACO when leaving area', roles: { ACO: false, SMC: false, ATS: false, SRU: true } },
  { serial: 12, task: 'Monitor and update on-scene plan', roles: { ACO: true, SMC: false, ATS: false, SRU: false } },
  { serial: 13, task: 'Provide regular situation reports', roles: { ACO: true, SMC: true, ATS: false, SRU: true } },
  { serial: 14, task: 'Manage fuel and numbers of airborne SRUs', roles: { ACO: true, SMC: false, ATS: false, SRU: true } },
  { serial: 15, task: 'Stand down or relieve the ACO', roles: { ACO: true, SMC: true, ATS: false, SRU: false } },
  { serial: 16, task: 'Cancel/terminate the SAR operation', roles: { ACO: false, SMC: true, ATS: false, SRU: false } },
  { serial: 17, task: 'Cancel area of SAR action', roles: { ACO: false, SMC: true, ATS: true, SRU: false } },
];

// ---------------------------------------------------------------------------
// Struktur lembar kerja workbook pengguna (provenance XLS; hitung = 6E)
// ---------------------------------------------------------------------------

/** Baris "Total Available Search Effort Worksheet" (workbook pengguna; T=85% rule = computeSearchEnduranceH 6E). */
export const TOTAL_AVAILABLE_EFFORT_WORKSHEET_LINES: Array<{ line: number; label: string; note?: string }> = [
  { line: 1, label: 'Search Sub-area Designation' },
  { line: 2, label: 'Search Facility Assigned' },
  { line: 3, label: 'Search Facility Speed (V)' },
  { line: 4, label: 'On Scene Endurance' },
  { line: 5, label: 'Daylight Hours Remaining' },
  { line: 6, label: 'Search Endurance (T)', note: 'T = 85% dari nilai baris 4 ATAU baris 5 yang lebih kecil (= computeSearchEnduranceH 6E).' },
  { line: 7, label: 'Search Altitude (feet)' },
  { line: 8, label: 'Uncorrected Sweep Width', note: 'dari Sweep Width Table (Tabel N-4…N-9, 6D).' },
  { line: 9, label: 'Weather, Terrain Correction Factor' },
  { line: 10, label: 'Velocity Correction Factor (aircraft only)' },
  { line: 11, label: 'Fatigue Correction Factor' },
  { line: 12, label: 'Corrected Sweep Width (W)' },
  { line: 13, label: 'Available Search Effort (Z = V x T x W)' },
  { line: 14, label: 'Total Available Search Effort (NM2)' },
  { line: 15, label: 'Separation Ratio (SR) (leeway divergence datums only)', note: 'dari baris H.3 Datum Worksheet.' },
  { line: 16, label: 'SR > 4 → Widely Diverging Datum Worksheet; selain itu → Effort Allocation Worksheet.' },
];

/** Baris "Effort Allocation Worksheet" (workbook pengguna; hitung = 6E/6G). */
export const EFFORT_ALLOCATION_WORKSHEET_LINES: Array<{ line: number; label: string; note?: string }> = [
  { line: 1, label: 'Available Search Effort (Za)', note: 'dari baris 14 Total Available Search Effort.' },
  { line: 2, label: 'Effort Factor (fz): a) E; b) L (panjang datum line); c) fz = E x L (single: fz = E)' },
  { line: 3, label: 'Relative Effort (Zr = Za / fz)' },
  { line: 4, label: 'Cumulative Relative Effort (Zrc = Zr + previous cumulative)' },
  { line: 5, label: 'Optimal Search Factor (fso)', note: 'dari graf Optimal Search Factor — kondisi Ideal/Normal (terdigitasi 6E, App. Q).' },
  { line: 6, label: 'Optimal Search Radius (R0 = fso x E)' },
  { line: 7, label: 'Optimal Search Area (A0): a) single = pi*R0^2; b) leeway divergence = pi*R0^2 + 2*R0*DD; c) line = 2*R0*L' },
  { line: 8, label: 'Optimal Coverage Factor (C0 = Z / A0)' },
  { line: 9, label: 'Optimal Track Spacing (S0 = W / C0)' },
  { line: 10, label: 'Nearest Assignable Track Spacing (S)', note: 'dalam batas kemampuan navigasi fasilitas.' },
  { line: 11, label: 'Adjusted Search Area (A = S * total sweep)' },
  { line: 12, label: 'Total Adjusted Search Area (At)' },
  { line: 13, label: 'Adjusted Search Radius (R): a) single = sqrt(A/pi); b) leeway divergence = (sqrt((A/(2*DD))^2+DD^2) - A/(2*DD))/2 ... lihat engine 6E; c) line = A/(2*L)' },
  { line: 14, label: 'Adjusted Search Area Dimensions: a) single Length = 2R; b) leeway divergence Length = 2R + DD; c) line Length = Lb (tanpa ekstensi) / R + Lb (satu sisi) / 2R + Lb (dua sisi); Width = 2R; Area = Length x Width; Adjusted C = W * total sweep / Area' },
  { line: 15, label: 'Plot the adjusted search area on a suitable chart (check when done)' },
  { line: 16, label: 'Divide the adjusted search area into two sub-search areas (check when done)', note: 'lanjut ke Search Action Plan per tipe datum.' },
];

/**
 * Lembar Search Action Plan per tipe datum (workbook pengguna, sheet action
 * plan): baris (1)…(12) + titik sudut P1-P4 + ringkasan POC/Coverage/POD/POS.
 * Pola & waypoint dihitung engine 6G (patternsN.ts/plotSceneN.ts).
 */
export const SEARCH_ACTION_PLAN_WORKSHEET_LINES: Array<{ line: string; label: string }> = [
  { line: '(1)', label: 'Search Facility Assigned' },
  { line: '(2)', label: 'Commence Search Point (CSP)' },
  { line: '(3)', label: 'Commence Search Date/Time' },
  { line: '(4)', label: 'Heading of First Leg / Search Pattern' },
  { line: '(5)', label: 'Commence Search Point Coordinates' },
  { line: '(6)', label: 'Search Endurance (T) (hours)' },
  { line: '(7)', label: 'Search Altitude (feet)' },
  { line: '(8)', label: 'Corrected Sweep Width (W) (miles)' },
  { line: '(9)', label: 'Track Spacing (S) (miles)' },
  { line: '(10)', label: 'Search Area (A) (NM2)' },
  { line: '(11)', label: 'Search Area Width (miles)' },
  { line: '(12)', label: 'Search Area Length (miles)' },
  { line: 'P1-P4', label: 'Corner points of the search area (degree/minutes N-S, E-W)' },
  { line: 'Summary', label: 'Area (NM2) — POC (%) — Coverage — POD (%) — POS (%)' },
];
