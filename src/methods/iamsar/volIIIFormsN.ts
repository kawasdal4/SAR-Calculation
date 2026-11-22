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

// ---------------------------------------------------------------------------
// Appendix F-2 — Example radio communications plan (VERIFIED, halaman F-2)
// ---------------------------------------------------------------------------

/** Diagram komunikasi udara multi-aircraft (F-2): tautan & frekuensi. */
export const RADIO_COMMS_PLAN_LINKS: Array<{ link: string; from: string; to: string; fields: FormField[] }> = [
  { link: 'SMC/RCC ↔ ACO', from: 'SMC/RCC', to: 'ACO', fields: [
    { id: 'smcRccAcoFreq', label: 'Frequency designated by SMC/RCC', required: true },
  ] },
  { link: 'SCENE of SAR — AIR TO AIR', from: 'SAR aircraft', to: 'SAR aircraft', fields: [
    { id: 'airToAirFreq', label: 'Air-to-air frequency (contoh tercetak: 123.1 MHz)', required: true },
  ] },
  { link: 'TRANSPORT HELICOPTERS', from: 'OSC', to: 'Transport helicopters', fields: [
    { id: 'transportHeloFreq', label: 'VHF or another frequency designated by OSC', required: true },
  ] },
  { link: 'SAR AIRCRAFT', from: 'SAR aircraft', to: 'SCENE of SAR', fields: [
    { id: 'sarAircraftFreq', label: 'VHF AM Ch 16 or Ch 6 — SCENE of SAR', required: true },
  ] },
  { link: 'OSC ↔ PLATFORMS/VESSELS IN DISTRESS (or receptor platforms)', from: 'OSC', to: 'Platforms/vessels in distress', fields: [
    { id: 'distressLinkFreq', label: 'Frequency/channel dengan platform kapal dalam bahaya', required: false },
  ] },
  { link: 'SURFACE VESSELS', from: 'OSC', to: 'Surface vessels', fields: [
    { id: 'surfaceVesselFreq', label: 'Frequency/channel kapal permukaan on scene', required: false },
  ] },
];

/** Rencana komunikasi radio contoh (F-2) — form terisi per tautan. */
export function buildRadioCommsPlan(input: Record<string, string>): BuiltForm {
  return buildSections('Example radio communications plan (multiple aircraft SAR operations)',
    VOLIII_FORMS_EDITION,
    RADIO_COMMS_PLAN_LINKS.map((l) => ({ section: l.link, fields: l.fields })),
    input,
    ['Diagram F-2 bersifat CONTOH (illustration purposes only) — frekuensi aktual ditetapkan SMC/RCC atau OSC.']);
}

// ---------------------------------------------------------------------------
// Appendix F-3 — ACO procedure form (VERIFIED, halaman F-3)
// ---------------------------------------------------------------------------

export const ACO_PROCEDURE_SECTIONS_DEF: Array<{ section: string; fields: FormField[] }> = [
  { section: 'General information', fields: [
    { id: 'operation', label: 'Operation', required: true },
    { id: 'emergencyLocation', label: 'Emergency location', required: true },
    { id: 'identification', label: 'Identification (version)', required: true },
    { id: 'timeZone', label: 'Time zone', required: true },
  ] },
  { section: 'ACO information', fields: [
    { id: 'acoCallSign', label: 'ACO call sign', required: true },
    { id: 'acoFrequency', label: 'ACO frequency', required: true },
    { id: 'acoTelEmail', label: 'ACO tel/email', required: false },
  ] },
  { section: 'Waypoints', fields: [
    { id: 'referencePoint', label: 'Reference point', required: false },
    { id: 'entryPoint', label: 'Entry point', required: true },
    { id: 'finalPoint', label: 'Final point', required: false },
    { id: 'exitPoint', label: 'Exit point', required: true },
    { id: 'holdingPoint1', label: 'Holding point 1', required: false },
    { id: 'holdingPoint2', label: 'Holding point 2', required: false },
    { id: 'evacuationSite1', label: 'Evacuation site 1', required: false },
    { id: 'evacuationSite2', label: 'Evacuation site 2', required: false },
    { id: 'refuelling', label: 'Refuelling', required: false },
    { id: 'crewSupport', label: 'Crew support', required: false },
  ] },
  { section: 'Altitudes', fields: [
    { id: 'altEnRouteEntry', label: 'En route/entry', required: false },
    { id: 'altHolding', label: 'Holding point(s)', required: false },
    { id: 'altFinal', label: 'Final point', required: false },
    { id: 'altExit', label: 'Exit point', required: false },
    { id: 'approachFallback', label: 'Approach fallback procedure', required: false },
    { id: 'altEnRouteLeaving', label: 'En route/leaving area', required: false },
  ] },
  { section: 'Nature of distress and/or search objects', fields: [
    { id: 'distressNature', label: 'Nature of distress and/or search objects', required: true },
  ] },
  { section: 'Safety brief (tercetak verbatim)', fields: [
    { id: 'safetyBrief', label: 'Safety brief', required: true },
  ] },
  { section: 'On-scene data', fields: [
    { id: 'acoProcedurePicture', label: 'Picture of ACO procedure', required: false },
    { id: 'hoistPositions', label: 'Hoist positions on scene', required: false },
    { id: 'weatherOnScene', label: 'Weather on scene', required: false },
    { id: 'qnh', label: 'QNH', required: false },
  ] },
];

export const ACO_SAFETY_BRIEF_VERBATIM =
  'The air coordinator will only provide advisory information. You (pilot-in-command) are responsible for the safety of your own aircraft at all times. If you, because of safety reasons, are unable to comply with instructions given by ACO, you are to notify me (ACO) immediately.';

/** ACO procedure form (F-3) — multiple aircraft SAR operations. */
export function buildAcoProcedureForm(input: Record<string, string>): BuiltForm {
  return buildSections('ACO procedure form — multiple aircraft SAR operations',
    VOLIII_FORMS_EDITION, ACO_PROCEDURE_SECTIONS_DEF, input);
}

// ---------------------------------------------------------------------------
// Appendix F-4 — ACO briefing checklist (VERIFIED, halaman F-4)
// ---------------------------------------------------------------------------

export const ACO_BRIEFING_SECTIONS_DEF: Array<{ section: string; fields: FormField[] }> = [
  { section: 'Safety brief', fields: [
    { id: 'safetyBrief', label: 'Safety brief (ACO advisory only — PIC responsible)', required: true },
  ] },
  { section: 'QNH/alt.', fields: [
    { id: 'qnhAlt', label: 'Which reference is used for common altimeter setting?', required: true },
  ] },
  { section: 'Organization on scene', fields: [
    { id: 'actingAco', label: 'Who is acting aircraft coordinator?', required: true },
    { id: 'actingOsc', label: 'Who is acting on-scene coordinator?', required: true },
    { id: 'actingSmc', label: 'Who is acting SMC?', required: true },
  ] },
  { section: 'Other SRUs', fields: [
    { id: 'airborneSrUs', label: 'Other airborne SRUs on scene (call sign, position, task)', required: false },
    { id: 'shipsOnScene', label: 'Ships on scene (call sign, task)', required: false },
  ] },
  { section: 'Frequency plan', fields: [
    { id: 'freqExpected', label: 'What frequencies are the SRU expected to use and/or monitor?', required: true },
    { id: 'freqOtherAircraft', label: '– coordination with other SAR aircraft?', required: false },
    { id: 'freqOscShips', label: '– coordination with OSC/ships?', required: false },
    { id: 'freqHoist', label: '– hoist frequency?', required: false },
    { id: 'freqTransitBack', label: '– frequency for transit back after mission?', required: false },
  ] },
  { section: 'Weather on scene', fields: [
    { id: 'flightConditions', label: 'Flight conditions on scene', required: true },
  ] },
  { section: 'Search mission', fields: [
    { id: 'routeEntry', label: 'Route points — position of: entry point', required: false },
    { id: 'routeExit', label: 'Route points — position of: exit point', required: false },
    { id: 'searchDirections', label: 'Pattern — search directions', required: true },
    { id: 'trackSpacing', label: 'Pattern — track spacing', required: true },
    { id: 'primaryObject', label: 'Search objects — primary search object', required: true },
    { id: 'secondaryObject', label: 'Search objects — secondary search object', required: false },
    { id: 'adjacentSrUs', label: 'Adjacent SRU — which SRU are operating in close proximity?', required: false },
    { id: 'safetyMethods', label: 'Safety on scene — which safety methods have been implemented?', required: false },
  ] },
  { section: 'Mass evacuation', fields: [
    { id: 'hoistPositionEvac', label: 'Position of hoist', required: false },
    { id: 'evacRoutePoints', label: 'Route points — position/altitude of: reference point, holding points, exit point', required: false },
    { id: 'evacuationSite', label: 'Position of evacuation site/post mission landing site', required: false },
  ] },
];

/** ACO briefing checklist (F-4) — di-brief setelah check-in dan saat sesuai. */
export function buildAcoBriefingForm(input: Record<string, string>): BuiltForm {
  return buildSections('ACO briefing checklist',
    VOLIII_FORMS_EDITION, ACO_BRIEFING_SECTIONS_DEF, input,
    ['ACO harus memastikan informasi berikut di-brief ke SAR aircraft setelah check-in dan bila sesuai.']);
}

// ---------------------------------------------------------------------------
// Appendix F-5 — SAR aircraft entry and exit reports (VERIFIED, halaman F-5)
// ---------------------------------------------------------------------------

export const AIRCRAFT_ENTRY_REPORT_FIELDS: FormField[] = [
  { id: 'callSign', label: '1. Call sign', required: true },
  { id: 'nationality', label: '2. Nationality', required: true },
  { id: 'type', label: '3. Type (specify fixed-wing or helicopter and type)', required: true },
  { id: 'position', label: '4. Position', required: true },
  { id: 'altitudeSetting', label: '5. Altitude and altimeter setting', required: true },
  { id: 'eta', label: '6. Estimated Time of Arrival', required: true },
  { id: 'endurance', label: '7. Endurance on scene', required: true },
  { id: 'remarks', label: '8. Remarks (specific equipment or limitations)', required: false },
  { id: 'pob', label: '9. POB (crew, other personnel)', required: true },
];

export const AIRCRAFT_EXIT_REPORT_FIELDS: FormField[] = [
  { id: 'callSign', label: '1. Call sign', required: true },
  { id: 'pob', label: '2. Persons on Board (crew, other personnel, rescued)', required: true },
  { id: 'etaDestination', label: '3. Estimated Time of Arrival at destination', required: true },
  { id: 'destinationRequirements', label: '4. Requirements at destination (fuel, medical care, food, etc.)', required: false },
  { id: 'etaBackOnScene', label: '5. Estimated Time of Arrival back in operations area', required: false },
  { id: 'remarks', label: '6. Remarks (e.g. hoist position, weather, etc.)', required: false },
];

export const ENTRY_EXIT_REPORT_NOTES: string[] = [
  'Entry report diberikan kepada ACO/RCC SEBELUM memasuki area of SAR action (minimal 20 NM / 10 menit waktu terbang ke casualty).',
  'Exit report diberikan kepada ACO/RCC SEBELUM meninggalkan area of SAR action.',
  'Contoh entry report tercetak: "Air coordinator, Lifeguard 901; one Swedish S-76 rescue helicopter; position 25 NM south of Ronneby; 1500 ft. on QNH 1013; ETA holding point North 1015Z; Endurance on scene 2 hours; no limitations, 4 crew on board".',
  'Contoh exit report tercetak: "Air coordinator, Lifeguard 901; total POB 9, 4 crew and 5 rescued; ETA to EVAC 1230Z; Require fuel after landing; ETA back in area 1430Z; hoist position 5535.9N 01659E".',
];

/** SAR aircraft entry report (F-5). */
export function buildAircraftEntryReport(input: Record<string, string>): BuiltForm {
  return buildSections('SAR aircraft entry report', VOLIII_FORMS_EDITION,
    [{ section: 'Aircraft entry report', fields: AIRCRAFT_ENTRY_REPORT_FIELDS }], input,
    ENTRY_EXIT_REPORT_NOTES);
}

/** SAR aircraft exit report (F-5). */
export function buildAircraftExitReport(input: Record<string, string>): BuiltForm {
  return buildSections('SAR aircraft exit report', VOLIII_FORMS_EDITION,
    [{ section: 'Aircraft exit report', fields: AIRCRAFT_EXIT_REPORT_FIELDS }], input,
    ENTRY_EXIT_REPORT_NOTES);
}

// ---------------------------------------------------------------------------
// Appendix F-6 — Pilot Information File (VERIFIED, halaman F-6)
// ---------------------------------------------------------------------------

/** Daftar reporting PIF (VERIFIED, halaman F-6). */
export const PIF_REPORTING_ITEMS: string[] = [
  'Reaching assigned points.',
  'Leaving assigned points.',
  'Commencing operations (search, investigation during search, approach to surface/ship, approach fallback procedure, hoist, landing, etc.).',
  'Completing operations, including information regarding results.',
  'Leaving present altitude.',
  'Reaching new altitude.',
  '10 minutes to completing hoist operation or search.',
  '30 minutes on-scene endurance, expecting fuel at (location).',
  'Exit report: PAX, ETA and requirements at destination, ETA back in operations area and any remarks (hoist position and weather).',
];

export const PIF_NOTES: string[] = [
  'Coordination zones — contoh: 1 NM di tiap sisi border; panggil neighbouring helo sebelum coordination zone dan saat keluar 1 NM buffer.',
  'No fly zones — jangan memasuki buffer zone.',
  'ACO hanya memberikan ADVISORY information; pilot-in-command bertanggung jawab atas keselamatan pesawat sendiri.',
  'Bermasalah mematuhi instruksi? Beri tahu ACO segera.',
  'Header tercetak: Air coordinator 123.100 MHz — Entry report / 20 NM sebelum mencapai area!',
];

/** Pilot Information File (F-6) — identitas pesawat = entry report + reporting. */
export function buildPilotInformationFile(input: Record<string, string>): BuiltForm {
  return buildSections('Pilot Information File (PIF)', VOLIII_FORMS_EDITION, [
    { section: 'Aircraft identity (entry report / 20 NM before reaching area)', fields: AIRCRAFT_ENTRY_REPORT_FIELDS },
  ], input, [...PIF_REPORTING_ITEMS.map((x) => `Reporting: ${x}`), ...PIF_NOTES]);
}
