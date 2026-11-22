/**
 * KLASIFIKASI SKENARIO & RULE ENGINE APPLICABILITY IAMSAR 2022 —
 * implementasi "Master Worksheet Applicability & Operation Scenario Matrix"
 * (spesifikasi klasifikasi worksheet untuk coding agent).
 *
 * Sumber aturan (VERIFIED terhadap dokumen spesifikasi):
 *  - §1.1 status applicability 5-kelas (required/conditional/not_applicable/
 *    not_provided_by_manual/operator_decision).
 *  - §2 lima sumbu terpisah: lingkungan TARGET, fase TARGET, platform
 *    FASILITAS, lingkungan operasi FASILITAS, sensor. Platform dan
 *    facilityOperatingEnvironment WAJIB terpisah (fixed-wing bisa di atas
 *    air atau darat — tabelnya beda).
 *  - §3 alur keputusan 8 langkah; §4-§7 klasifikasi per worksheet.
 *  - §8 matriks skenario ENV-01…ENV-12; §9 matriks fasilitas × lingkungan
 *    (pemilihan Table N-4…N-10) + guardrail sensor (§9.1).
 *  - §10 pemilihan pola (diekspos terpisah di patternSelection.ts).
 *  - §13-§15 kontrak: fail-closed untuk kombinasi tak didukung; acceptance
 *    tests AT-01…AT-18 (tests/iamsarScenarioClassification.test.ts).
 *
 * Modul MURNI (tanpa hitung) — verdict + alasan + larangan. Engine hitung
 * tetap di engine/ (L-7 dsb.); UI mengumpulkan data, rule engine menentukan
 * applicability (spesifikasi §13).
 */

// ---------------------------------------------------------------------------
// Enum kontrak minimum (spesifikasi §13.1)
// ---------------------------------------------------------------------------

export type TargetEnvironment =
  | 'marine_surface'
  | 'land'
  | 'airborne'
  | 'inland_water'
  | 'littoral_transition'
  | 'unknown';

export type MovementPhase =
  | 'distress'
  | 'in_flight'
  | 'glide'
  | 'parachute_descent'
  | 'water_entry'
  | 'water_drift'
  | 'stationary_on_land'
  | 'land_moving'
  | 'underway'
  | 'unknown';

export type FacilityPlatform =
  | 'fixed_wing'
  | 'helicopter'
  | 'vessel'
  | 'small_boat'
  | 'ground_team'
  | 'other';

export type FacilityOperatingEnvironment = 'over_water' | 'over_land' | 'shoreline' | 'inland_water';

export type SensorType =
  | 'visual_day'
  | 'visual_night'
  | 'radar'
  | 'IR_FLIR'
  | 'survival_beacon'
  | 'DF'
  | 'other';

export type DatumKind =
  | 'single_point'
  | 'leeway_divergence'
  | 'line'
  | 'area_uniform'
  | 'area_generalized'
  | 'unknown';

export type WorksheetApplicability =
  | 'required'
  | 'conditional'
  | 'not_applicable'
  | 'not_provided_by_manual'
  | 'operator_decision';

export type WorksheetId =
  | 'awa'
  | 'aeronautical_drift'
  | 'asw'
  | 'wc'
  | 'twc'
  | 'leeway'
  | 'marine_datum'
  | 'tpe'
  | 'zta'
  | 'widely_diverging_datums'
  | 'effort_allocation'
  | 'generalized_trial_method'
  | 'probability_map'
  | 'search_action_plan'
  | 'search_evaluation'
  | 'land_search_planning';

// ---------------------------------------------------------------------------
// Input & hasil klasifikasi
// ---------------------------------------------------------------------------

export interface ScenarioInput {
  /** Lingkungan objek yang DICARI (bukan fasilitas). */
  targetEnvironment: TargetEnvironment;
  /** Fase pergerakan objek saat ini (timeline fase diekspos terpisah). */
  movementPhase: MovementPhase;
  /** Platform fasilitas pencari. */
  platform: FacilityPlatform;
  /** Di mana fasilitas menjalankan pencarian (sumbu terpisah!). */
  facilityOperatingEnvironment: FacilityOperatingEnvironment;
  /** Sensor/metode deteksi. */
  sensor: SensorType;
  /** Mode pencarian; default turunan dari sensor. */
  searchMode?: 'daylight_visual' | 'night_visual' | 'electronic' | 'radar' | 'IR' | 'ground_line_abreast' | 'other';
  /** Jenis datum bila sudah diketahui (langkah 7 alur §3). */
  datumKind?: DatumKind;
  /** Divergence distance (NM) — untuk gerbang WDD. */
  ddNm?: number | null;
  /** Total probable error E (NM) — untuk gerbang WDD. */
  eNm?: number | null;
  /** Pencarian sudah dilaksanakan (memicu Search Evaluation). */
  searchExecuted?: boolean;
}

export interface WorksheetDecision {
  worksheetId: WorksheetId;
  status: WorksheetApplicability;
  reason: string;
  /** Tabel/figure yang diizinkan untuk worksheet ini (kosong = tanpa lookup). */
  allowedSources?: string[];
  /** Larangan eksplisit (guardrail) untuk worksheet ini. */
  prohibited?: string[];
  /** Prasyarat yang harus dipenuhi sebelum hitung. */
  missingInputs?: string[];
}

export interface SweepWidthSelection {
  tableId: string;
  applyTo: string;
  reason: string;
  /** fv = 1.0 (kapal/darat) atau 'Table N-8' (aircraft over water). */
  velocityFactor: string;
}

export interface ClassificationResult {
  decisions: WorksheetDecision[];
  /** Pemilihan tabel sweep width (matriks fasilitas × lingkungan §9). */
  sweepWidthSelections: SweepWidthSelection[];
  /** Guardrail lintas-worksheet (sensor, ground team, inland water, dll.). */
  guardrails: string[];
  /** Kombinasi TAK DIDUKUNG → fail-closed (spesifikasi §13.2). */
  failClosed: string[];
  /** Status gerbang Widely Diverging Datums. */
  wddGate: 'not_reached' | 'dd_le_4e_skip' | 'dd_over_4e_planner_choice' | 'insufficient_data';
}

// ---------------------------------------------------------------------------
// Helper sumbu
// ---------------------------------------------------------------------------

const MARINE_PHASES: MovementPhase[] = ['water_drift', 'underway'];
const AIRBORNE_PHASES: MovementPhase[] = ['in_flight', 'glide', 'parachute_descent'];
const LAND_PHASES: MovementPhase[] = ['stationary_on_land', 'land_moving'];

function isMarineDrift(input: ScenarioInput): boolean {
  return (
    (input.targetEnvironment === 'marine_surface' || input.targetEnvironment === 'littoral_transition') &&
    MARINE_PHASES.includes(input.movementPhase)
  );
}

function isAirborne(input: ScenarioInput): boolean {
  return AIRBORNE_PHASES.includes(input.movementPhase) || input.targetEnvironment === 'airborne';
}

function isLandTarget(input: ScenarioInput): boolean {
  return (
    input.targetEnvironment === 'land' ||
    input.targetEnvironment === 'inland_water' ||
    LAND_PHASES.includes(input.movementPhase)
  );
}

function effectiveSearchMode(input: ScenarioInput): ScenarioInput['searchMode'] {
  if (input.searchMode) return input.searchMode;
  switch (input.sensor) {
    case 'visual_day':
      return 'daylight_visual';
    case 'visual_night':
      return 'night_visual';
    case 'radar':
      return 'radar';
    case 'IR_FLIR':
      return 'IR';
    case 'survival_beacon':
    case 'DF':
      return 'electronic';
    default:
      return 'other';
  }
}

function isDaylightVisual(input: ScenarioInput): boolean {
  return effectiveSearchMode(input) === 'daylight_visual' && input.sensor === 'visual_day';
}

// ---------------------------------------------------------------------------
// Matriks fasilitas × lingkungan operasi (spesifikasi §9)
// ---------------------------------------------------------------------------

/** Pilih tabel sweep width + aturan fv menurut platform dan lingkungan operasi
 *  fasilitas — BUKAN menurut posisi target (spesifikasi §9 & §7). */
export function selectSweepWidthTables(
  platform: FacilityPlatform,
  facilityOperatingEnvironment: FacilityOperatingEnvironment,
  sensor: SensorType,
): SweepWidthSelection[] {
  const out: SweepWidthSelection[] = [];
  const push = (
    tableId: string,
    applyTo: string,
    reason: string,
    velocityFactor: string,
  ): void => {
    out.push({ tableId, applyTo, reason, velocityFactor });
  };

  if (facilityOperatingEnvironment === 'inland_water') {
    // AT-09: tidak ada kombinasi inland-water khusus di App. K/L/N.
    push(
      'TIDAK ADA (inland water)',
      platform,
      'IAMSAR tidak menyediakan tabel inland-water khusus — gunakan metode/lookup lokal yang disahkan (fail-closed).',
      'TIDAK ADA',
    );
    return out;
  }

  // Guardrail sensor (spesifikasi §9.1): tabel N-4…N-10 adalah tabel VISUAL.
  // Radar → ditolak fail-closed (AT-17); sensor lain (malam/IR/beacon/DF) →
  // wajib model sensor-spesifik, tabel visual tidak boleh dipakai otomatis.
  if (sensor === 'radar') {
    push(
      'DITOLAK (radar)',
      platform,
      'Tabel visual N-4/N-5/N-6 (dan N-9) bukan tabel radar — sensor radar wajib model deteksi radar-spesifik yang disahkan (fail-closed; AT-17).',
      'TIDAK ADA',
    );
    return out;
  }
  if (sensor !== 'visual_day') {
    push(
      'MODEL SENSOR (bukan tabel visual)',
      platform,
      `Sensor "${sensor}" tidak memiliki tabel sweep width IAMSAR — wajib sumber model sensor-spesifik yang disahkan; tabel visual tidak boleh dipakai otomatis (AT-10/§9.1).`,
      'TIDAK ADA',
    );
    return out;
  }

  if (platform === 'ground_team') {
    // AT-05/AT-18: N-9 BUKAN sweep width ground team; spacing leader 5-8 m.
    push(
      'TIDAK ADA (ground team)',
      platform,
      'Tidak ada sweep-width N-table untuk tim darat — gunakan line-abreast/contour dengan spacing ditentukan team leader (lost persons biasanya 5-8 m, bergantung terrain/objek).',
      'TIDAK ADA',
    );
    return out;
  }

  if (facilityOperatingEnvironment === 'over_water') {
    if (platform === 'fixed_wing') {
      push('Table N-6', 'Wu fixed-wing over water', 'Sweep widths for fixed-wing aircraft (baris object, altitude, visibility).', 'Table N-8');
      push('Table N-7', 'fw semua fasilitas', 'Weather correction factors maritime (wind/sea state × object).', 'Table N-8');
      push('Table N-8', 'fv fixed-wing over water', 'Velocity correction — WAJIB untuk aircraft over water.', 'Table N-8');
    } else if (platform === 'helicopter') {
      push('Table N-5', 'Wu helicopter over water', 'Sweep widths for helicopters (baris object, altitude, visibility).', 'Table N-8');
      push('Table N-7', 'fw semua fasilitas', 'Weather correction factors maritime.', 'Table N-8');
      push('Table N-8', 'fv helicopter over water', 'Velocity correction — WAJIB untuk aircraft over water.', 'Table N-8');
    } else {
      // vessel & small boat: N-4 + N-7, fv = 1.0 (AT-18: N-8 bukan untuk kapal).
      push(
        'Table N-4',
        'Wu vessel/small boat (merchant vessels)',
        'Sweep widths for merchant vessels — pastikan kelas/ukuran kapal cocok dengan baris tabel; N-8 bukan untuk kapal.',
        '1.0',
      );
      push('Table N-7', 'fw semua fasilitas', 'Weather correction factors maritime.', '1.0');
    }
    return out;
  }

  if (facilityOperatingEnvironment === 'over_land') {
    // AT-04: land visual → N-9 + N-10, fv = 1.0. (Radar dan sensor non-visual
    // sudah ditolak/dialihkan oleh guard sensor di atas — fail-closed.)
    push('Table N-9', 'Wu visual land search', 'Sweep widths for visual land search (object, altitude, visibility) — bukan tabel radar dan bukan ground-team spacing.', '1.0');
    push('Table N-10', 'ft vegetation/high terrain', 'Correction factors — vegetation and high terrain.', '1.0');
    return out;
  }

  // shoreline: keputusan SMC per zona campuran (spesifikasi §9 kolom shoreline).
  push(
    'SHORELINE — keputusan SMC',
    platform,
    'Zona campuran air/darat: segmentasikan sub-area air vs darat dan pilih lookup sesuai lokasi operasi aktual; keputusan SMC.',
    platform === 'fixed_wing' || platform === 'helicopter' ? 'Table N-8 (sisi air)' : '1.0',
  );
  return out;
}

// ---------------------------------------------------------------------------
// Gerbang Widely Diverging Datums (AT-11/AT-12)
// ---------------------------------------------------------------------------

function assessWddGate(input: ScenarioInput): ClassificationResult['wddGate'] {
  if (input.ddNm == null || input.eNm == null || input.eNm <= 0) return 'insufficient_data';
  // AT-11: pada DD = 4E TIDAK masuk jalur WDD.
  return input.ddNm > 4 * input.eNm ? 'dd_over_4e_planner_choice' : 'dd_le_4e_skip';
}

// ---------------------------------------------------------------------------
// Engine utama — classifyScenario (pseudocode spesifikasi §14)
// ---------------------------------------------------------------------------

export function classifyScenario(input: ScenarioInput): ClassificationResult {
  const decisions: WorksheetDecision[] = [];
  const guardrails: string[] = [];
  const failClosed: string[] = [];
  const mode = effectiveSearchMode(input);
  const wddGate = assessWddGate(input);
  const marineDrift = isMarineDrift(input);
  const airborne = isAirborne(input);
  const land = isLandTarget(input);
  const daylightVisual = isDaylightVisual(input);

  // ---- Rantai aeronautical (AWA + ADW) — fase airborne/glide/parachute ----
  if (airborne) {
    decisions.push({
      worksheetId: 'awa',
      status: 'conditional',
      reason: 'Fase airborne/glide/parachute: AWA direkomendasikan bila profil angin per altitude tersedia (attach Average wind aloft worksheet).',
      allowedSources: ['AWA worksheet K-10'],
      missingInputs: ['profil angin per interval altitude'],
    });
    decisions.push({
      worksheetId: 'aeronautical_drift',
      status: 'required',
      reason: 'Posisi landing/splash (end-of-glide/surface arrival) dihitung ADW; heading tak diketahui dibiarkan kosong dan glide distance masuk TPE A.5 (jangan mengarang heading).',
      allowedSources: ['ADW worksheet K-6/K-7', 'Tables N-13/N-14', 'Figure N-15'],
      prohibited: ['marine drift sebelum objek berada di air'],
    });
    decisions.push({
      worksheetId: 'marine_datum',
      status: 'conditional',
      reason: 'Marine worksheet berlaku SETELAH ADW menghasilkan titik splash/water entry sebagai posisi awal fase berikutnya (phase link).',
    });
  }

  // ---- Rantai marine (ASW/WC/TWC/LW/Datum) — target hanyut di laut ----
  if (marineDrift) {
    decisions.push({ worksheetId: 'asw', status: 'conditional', reason: 'ASW dibutuhkan bila angin permukaan memengaruhi wind current/leeway; interval ASW harus sama dengan drift interval (atau dijelaskan).', allowedSources: ['ASW worksheet K-19/K-21'] });
    decisions.push({ worksheetId: 'wc', status: 'conditional', reason: 'Wind Current hanya bila arus angin lokal belum tercakup model arus — jangan double-count.', allowedSources: ['WC worksheet K-26/K-27', 'Figure N-1'] });
    decisions.push({ worksheetId: 'twc', status: 'required', reason: 'TWC wajib bila drift laut dihitung — observed (Part A) diutamakan bila representatif; computed (Part B) hanya komponen yang benar-benar hadir.', allowedSources: ['TWC worksheet K-22/K-25'], prohibited: ['menjumlahkan observed DAN computed sekaligus'] });
    decisions.push({ worksheetId: 'leeway', status: 'conditional', reason: 'Leeway hanya bila objek punya permukaan terpapar angin dan bergerak relatif terhadap air; kedua divergensi kiri/kanan dievaluasi.', allowedSources: ['LW worksheet K-28/K-30', 'Figures N-2/N-3'] });
    decisions.push({ worksheetId: 'marine_datum', status: 'required', reason: 'Datum marine wajib untuk proyeksi posisi search start dari LKP/EIP/PD (drift maritim relevan).', allowedSources: ['Datum worksheet K-13/K-14', 'Figure K-1a/K-1b'] });
    guardrails.push('TWC computed di coastal waters (daratan < 25 NM & kedalaman < 300 ft): sea current seasonal/atlas tidak otomatis layak — gunakan data lokal tervalidasi; bila tidak ada, abaikan sea current dan gunakan TC + WC.');
  } else if (input.targetEnvironment === 'inland_water') {
    // AT-09: TIDAK DISEDIAKAN IAMSAR — fail-closed ke metode lokal disahkan.
    // (Cabang inland_water dicek SEBELUM cabang land umum.)
    for (const id of ['asw', 'wc', 'twc', 'leeway', 'marine_datum'] as WorksheetId[]) {
      decisions.push({
        worksheetId: id,
        status: 'not_provided_by_manual',
        reason: 'IAMSAR tidak menyediakan worksheet/tabel inland-water khusus — jangan otomatis memakai open-sea current/leeway atau Table N-4; minta arus lokal/hidrologi dan metode yang disahkan.',
      });
    }
    failClosed.push('Kombinasi inland_water tidak didukung lookup IAMSAR — perlukan metode lokal yang disahkan sebelum perhitungan drift.');
  } else if (land && !airborne) {
    // AT-06: target darat diam → marine chain not applicable.
    for (const id of ['asw', 'wc', 'twc', 'leeway', 'marine_datum'] as WorksheetId[]) {
      decisions.push({
        worksheetId: id,
        status: 'not_applicable',
        reason: 'Target darat tanpa marine drift — worksheet marine tidak relevan dengan kondisi target/pergerakan saat ini.',
      });
    }
  } else if (airborne) {
    // sudah ditangani blok airborne di atas.
  } else {
    decisions.push({
      worksheetId: 'marine_datum',
      status: 'not_applicable',
      reason: 'Fase/lingkungan target tidak menunjukkan drift maritim — marine worksheet tidak diaktifkan sebagai langkah aktif (simpan alasan eksklusi).',
    });
  }

  // ---- TPE ----
  const tpeNeeded = marineDrift || airborne || land;
  decisions.push({
    worksheetId: 'tpe',
    status: tpeNeeded ? 'required' : 'conditional',
    reason: tpeNeeded
      ? 'Total Probable Error wajib bila perencanaan membutuhkan E (X/De/Y dari Tables N-1/N-2/N-3; bila posisi awal = previous datum, X = E lembar sebelumnya — carry forward).'
      : 'TPE dievaluasi bila uncertainty posisi relevan.',
    allowedSources: ['TPE worksheet K-31/K-32', 'Tables N-1/N-2/N-3'],
  });

  // ---- Zta & tabel sweep width (basis daylight visual) ----
  const selections = selectSweepWidthTables(input.platform, input.facilityOperatingEnvironment, input.sensor);
  const radarRejected = selections.some((x) => x.tableId.startsWith('DITOLAK'));
  if (daylightVisual && !radarRejected) {
    decisions.push({
      worksheetId: 'zta',
      status: 'required',
      reason: 'Zta Appendix L-1..L-3 berbasis DAYLIGHT VISUAL SEARCH — mode pencarian visual siang hari terkonfirmasi.',
      allowedSources: selections.filter((x) => x.tableId.startsWith('Table')).map((x) => x.tableId),
    });
  } else if (radarRejected) {
    decisions.push({
      worksheetId: 'zta',
      status: 'not_applicable',
      reason: 'Zta daylight visual tidak berlaku untuk radar — wajib model deteksi radar-spesifik yang disahkan (fail-closed).',
      prohibited: ['N-4/N-5/N-6/N-9 untuk radar'],
    });
    failClosed.push('Sensor radar tanpa model deteksi radar-spesifik: Zta/tabel visual tidak boleh dipakai.');
  } else {
    // AT-10: night/IR/elektronik — sensor-specific method required.
    decisions.push({
      worksheetId: 'zta',
      status: 'conditional',
      reason: 'Mode pencarian bukan daylight visual — Zta hanya boleh dipakai bila ada sumber sweep width/POD sensor-spesifik yang DISAHKAN; jangan otomatis memakai Zta daylight visual atau POD visual.',
      prohibited: ['otomatis daylight visual Zta', 'otomatis POD curve Figure N-10 untuk IR/radar/beacon'],
    });
    failClosed.push(`Mode pencarian "${mode}" tanpa model sensor-spesifik yang disahkan — daylight visual tidak boleh di-fallback otomatis.`);
  }

  // ---- WDD (AT-11/AT-12) ----
  if (wddGate === 'dd_over_4e_planner_choice') {
    decisions.push({
      worksheetId: 'widely_diverging_datums',
      status: 'operator_decision',
      reason: 'DD > 4E memicu worksheet WDD — pilihan dua point datums terpisah atau satu datum line adalah KEPUTUSAN PLANNER/SMC (catat rationale, actor, waktu); jangan dipilih otomatis.',
      missingInputs: ['keputusan planner: two separate points vs datum line'],
    });
  } else if (wddGate === 'dd_le_4e_skip') {
    decisions.push({
      worksheetId: 'widely_diverging_datums',
      status: 'not_applicable',
      reason: 'DD ≤ 4E: worksheet WDD dibuang — lanjut langsung ke Effort Allocation sesuai instruksi Appendix L.',
    });
  } else if (wddGate === 'insufficient_data') {
    decisions.push({
      worksheetId: 'widely_diverging_datums',
      status: 'conditional',
      reason: 'Gerbang WDD butuh DD (Datum G.3) dan E (Datum H.2) — DD/E belum tersedia.',
    });
  }

  // ---- Effort Allocation + Generalized Trial ----
  if (daylightVisual && !radarRejected) {
    const eaSources =
      input.datumKind === 'line'
        ? ['EA worksheet L-7/L-13', 'Figures N-7/N-8', 'Figure N-9']
        : ['EA worksheet L-7/L-13', 'Figures N-5/N-6'];
    decisions.push({
      worksheetId: 'effort_allocation',
      status: 'required',
      reason: `Effort Allocation wajib untuk datum ${input.datumKind ?? 'terpilih'} pada mode daylight visual (fZ = E² point / E×L line; R per rumus tercetak L-7/L-8).`,
      allowedSources: eaSources,
      prohibited: ['mengubah S otomatis tanpa persetujuan navigator'],
    });
  } else if (!radarRejected) {
    decisions.push({
      worksheetId: 'effort_allocation',
      status: 'conditional',
      reason: 'Effort Allocation hanya setelah sumber sweep width/POD sensor-spesifik disahkan.',
    });
  }
  if (input.datumKind === 'area_generalized') {
    decisions.push({
      worksheetId: 'generalized_trial_method',
      status: 'required',
      reason: 'Distribusi generalized: TIGA trial resmi (≈Zta, ≈2×Zta, ≈0.67×Zta) — total POC awal grid harus 100%; trial ke-4 workbook adalah ekstensi, bukan IAMSAR 2022.',
      allowedSources: ['Trial Method L-18/L-20', 'Figure N-10'],
      prohibited: ['trial ke-4 tanpa dokumentasi/approval metode'],
    });
  }

  // ---- Probability map (Appendix M) ----
  if (input.datumKind && input.datumKind !== 'unknown') {
    const mapType =
      input.datumKind === 'single_point'
        ? 'point'
        : input.datumKind === 'line'
          ? 'line'
          : input.datumKind === 'area_uniform'
            ? 'area uniform'
            : 'area generalized';
    decisions.push({
      worksheetId: 'probability_map',
      status: 'required',
      reason: `Probability map ${mapType} (Appendix M) — grid/cell POC dengan total 100%; sel parsial di-update proporsional hanya bagian yang tersapu.`,
      allowedSources: ['Table M-1 (map A-J)', 'Table M-2 (cell width ×E)', input.datumKind === 'line' ? 'Figure M-13' : 'Figures M-3..M-12'],
    });
    if (input.datumKind === 'single_point') {
      guardrails.push('Peta titik: gambar lingkaran radius 3.0E di sekitar datum, circumscribe square paralel dengan adjusted search area, lalu isi POC per cell dari standard map terpilih (bukan distribusi Gaussian generik).');
    }
  }

  // ---- Search Action Plan & Evaluation ----
  decisions.push({
    worksheetId: 'search_action_plan',
    status: 'required',
    reason: 'Search Action Plan (L-23/L-27): corner points P1-P4, execution table (unit/location/pattern/creep/CSP/altitude), coordination, communications, reporting — draft untuk review/disahkan SMC, bukan tasking otomatis.',
  });
  if (input.searchExecuted) {
    decisions.push({
      worksheetId: 'search_evaluation',
      status: 'required',
      reason: 'Pencarian sudah dilaksanakan — evaluasi WAJIB dari actual track/coverage (C = W_actual/S_actual), bukan dari area rencana; update POC per cell/parsial, POS, POSc.',
      prohibited: ['menghitung actual coverage dari planned polygon saja', 'POS graphs N-11/N-12 untuk leeway divergence datums'],
    });
  } else {
    decisions.push({
      worksheetId: 'search_evaluation',
      status: 'conditional',
      reason: 'Evaluasi dijalankan setelah setiap pencarian (termasuk tanpa temuan) — saat ini belum ada pencarian tereksekusi.',
    });
  }

  // ---- Land search planning (ground team) ----
  if (input.platform === 'ground_team') {
    decisions.push({
      worksheetId: 'land_search_planning',
      status: 'required',
      reason: 'Ground team: land parallel sweep/contour dengan line-abreast — batas sub-area landmark, spacing ditentukan team leader (lost persons biasanya 5-8 m), peta topografi skala besar (1:50.000 bila tersedia).',
      prohibited: ['menyamakan N-9 dengan sweep width ground team', 'menyamakan spacing individu dengan corrected aerial sweep width'],
    });
    guardrails.push('Ground team di laut tidak berlaku — klasifikasikan ulang fasilitas bila operasi bukan di darat.');
  }

  // ---- Guardrail sensor lintas-worksheet (spesifikasi §9.1) ----
  if (input.sensor === 'visual_night') {
    guardrails.push('Visual night/pyrotechnic: jangan gunakan otomatis POD/daylight sweep width tanpa instruksi sumber — gunakan guidance pola malam, visibility, altitude, sumber deteksi malam relevan.');
  }
  if (input.sensor === 'IR_FLIR') {
    guardrails.push('IR/FLIR/NVG: deteksi sensor-spesifik — jangan memberi W/POD angka dari tabel visual tanpa dasar.');
  }
  if (input.sensor === 'survival_beacon' || input.sensor === 'DF') {
    guardrails.push('Survival beacon/DF/electronic: pola elektronik dan karakteristik beacon/receiver — jangan menerapkan visual POD graph secara otomatis.');
  }
  if (input.platform === 'vessel' || input.platform === 'small_boat') {
    guardrails.push('N-8 (velocity correction) hanya untuk helicopter/fixed-wing over water — kapal fv = 1.0 (AT-18); small boat: verifikasi kesesuaian kategori di N-4, jangan interpolasi kategori tanpa approval.');
  }
  if (input.facilityOperatingEnvironment === 'shoreline') {
    guardrails.push('Shoreline: segmentasikan sub-area air vs darat; shoreline search ≈ contour marine-equivalent — keputusan SMC untuk zona campuran.');
  }
  if (input.platform === 'fixed_wing' && input.facilityOperatingEnvironment === 'over_land') {
    guardrails.push('Fixed-wing over land: Wu dari N-9 + ft N-10, fv = 1.0 — jangan memakai N-8 atau marine drift tanpa target hanyut di air (AT-04).');
  }

  return { decisions, sweepWidthSelections: selections, guardrails, failClosed, wddGate };
}

// ---------------------------------------------------------------------------
// Data konteks per objek & per fase (spesifikasi §2.1) — kontrak multi-objek
// ---------------------------------------------------------------------------

export interface SearchObjectPhase {
  phaseId: string;
  /** Fase pergerakan pada fase ini. */
  movementPhase: MovementPhase;
  /** Lingkungan objek pada fase ini. */
  targetEnvironment: TargetEnvironment;
  /** Posisi akhir fase (LKP/EIP/bailout/splash/touchdown/datum). */
  position?: { lat: number; lng: number };
  /** Waktu kejadian (ISO/epoch — penyimpanan menyertakan zona). */
  eventTime?: string;
  /** Rujukan sumber posisi/waktu. */
  sourceRef?: string;
}

export interface SearchObjectRecord {
  searchObjectId: string;
  /** Deskripsi objek (aircraft, raft, PIW, person, debris, beacon). */
  objectDescription: string;
  /** Timeline fase objek — diurutkan waktu. */
  phases: SearchObjectPhase[];
}

/**
 * Validasi kontinuitas fase (spesifikasi §2.1 & §14): posisi akhir fase
 * sebelumnya menjadi posisi awal fase berikutnya (phase link). Mengembalikan
 * daftar pelanggaran; array kosong = kontinu.
 */
export function validatePhaseContinuity(object: SearchObjectRecord): string[] {
  const errors: string[] = [];
  const phases = [...object.phases].sort((a, b) =>
    (a.eventTime ?? '').localeCompare(b.eventTime ?? ''),
  );
  if (phases.length < 2) return errors;
  for (let i = 1; i < phases.length; i++) {
    const prev = phases[i - 1];
    const cur = phases[i];
    if (!prev.position || !cur.position) {
      errors.push(`${object.searchObjectId}: fase "${cur.phaseId}" atau fase sebelumnya tanpa posisi — phase link tidak dapat divalidasi.`);
      continue;
    }
    const jumpNm = Math.hypot(
      (cur.position.lat - prev.position.lat) * 60,
      (cur.position.lng - prev.position.lng) * 60 * Math.cos(((prev.position.lat + cur.position.lat) / 2) * (Math.PI / 180)),
    );
    // Fase berurutan yang lompat > 200 NM tanpa fase jembatan dianggap
    // patah rantai (guard kasar — keputusan tetap pada planner).
    if (jumpNm > 200) {
      errors.push(
        `${object.searchObjectId}: lompatan ${jumpNm.toFixed(0)} NM antara fase "${prev.phaseId}" → "${cur.phaseId}" — sisipkan fase jembatan (water_entry/touchdown) atau perbaiki posisi.`,
      );
    }
    if (prev.movementPhase === 'glide' && cur.movementPhase === 'water_drift') {
      errors.push(
        `${object.searchObjectId}: glide → water_drift langsung tanpa fase "water_entry" — drift laut hanya boleh dimulai setelah objek berada di air (AT-07).`,
      );
    }
  }
  return errors;
}
