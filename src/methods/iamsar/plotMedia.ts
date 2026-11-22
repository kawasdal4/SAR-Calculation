/**
 * PEMILIHAN MEDIA PLOT & TIPE OUTPUT VISUAL — implementasi spesifikasi
 * "Worksheet yang Memerlukan Plotting Peta, Chart, UPS & MB" (IAMSAR 2022).
 *
 * Aturan utama (spesifikasi bagian A): media peta area pencarian mengikuti
 * LOKASI LKP, bukan jenis SRU — LKP laut → Peta Laut; LKP darat → Peta Darat;
 * SRU udara di darat → Peta Darat + ONC (ONC tidak menggantikan Peta Darat).
 * UPS = alat plotting vektor manual; MB = diagram penjumlahan vektor (bukan
 * peta geografis).
 *
 * Tipe output (spesifikasi §1): geographic_plot | vector_plot |
 * probability_grid | search_pattern | numeric_only — worksheet boleh
 * mengeluarkan lebih dari satu tipe; jangan memaksa worksheet numerik
 * menjadi peta (MAP-05/06).
 */

export type LkpDomain = 'sea' | 'land' | 'unknown';

export type PlotOutputType = 'geographic_plot' | 'vector_plot' | 'probability_grid' | 'search_pattern' | 'numeric_only';

export type PlotRequirement = 'wajib' | 'turunan_langsung' | 'tidak_wajib' | 'tidak_langsung';

export interface WorksheetPlotProfile {
  worksheetId: string;
  /** Media utama sesuai domain LKP (spesifikasi bagian B). */
  mainMedia: 'ikut_lkp' | 'manoeuvring_board' | 'tidak_ada';
  /** Media bantu. */
  companionMedia: string[];
  /** Tipe output yang dihasilkan worksheet ini. */
  outputTypes: PlotOutputType[];
  /** Status kebutuhan plotting per tipe. */
  requirement: PlotRequirement;
  note: string;
}

/** LKP laut → Peta Laut meski SRU pesawat/helikopter (MAP-16);
 *  LKP darat → Peta Darat + ONC untuk SRU udara (MAP-17/18). */
export function selectPlotMedia(
  lkpDomain: LkpDomain,
  options?: { platform?: 'fixed_wing' | 'helicopter' | 'vessel' | 'small_boat' | 'ground_team' | 'other' },
): { mainMedia: 'peta_laut' | 'peta_darat' | 'menunggu_lkp'; companionMedia: string[]; reasons: string[] } {
  const reasons: string[] = [];
  const platform = options?.platform;
  if (lkpDomain === 'sea') {
    reasons.push('LKP di laut → Peta Laut sebagai peta utama area pencarian, meskipun SRU yang dikerahkan pesawat/helikopter (MAP-16: ONC tidak menggantikan chart maritim).');
    if (platform === 'fixed_wing' || platform === 'helicopter') {
      reasons.push('ONC dapat menjadi referensi navigasi udara tambahan di atas Peta Laut — bukan pengganti.');
      return { mainMedia: 'peta_laut', companionMedia: ['ONC (referensi udara, opsional)'], reasons };
    }
    return { mainMedia: 'peta_laut', companionMedia: [], reasons };
  }
  if (lkpDomain === 'land') {
    reasons.push('LKP di darat → Peta Darat/topografi sebagai peta utama, tanpa memandang SRU (IAMSAR Vol III §12: fasilitas darat dibekali peta topografi skala besar).');
    if (platform === 'fixed_wing' || platform === 'helicopter') {
      reasons.push('SRU udara di darat: Peta Darat tetap peta utama; ONC dipakai BERSAMA sebagai referensi navigasi/gambaran udara (MAP-17) — ONC skala kecil 1:1.000.000, bukan media detail tim darat.');
      return { mainMedia: 'peta_darat', companionMedia: ['ONC (referensi udara)'], reasons };
    }
    if (platform === 'ground_team') {
      reasons.push('Ground team: peta topografi skala besar (1:50.000 bila tersedia, 1:100.000 bila tidak) dengan area pencarian ditandai — jangan mengandalkan ONC skala kecil (MAP-18).');
      return { mainMedia: 'peta_darat', companionMedia: ['Peta topografi skala besar'], reasons };
    }
    return { mainMedia: 'peta_darat', companionMedia: [], reasons };
  }
  reasons.push('Domain LKP belum diketahui — media utama menunggu penentuan LKP laut/darat (aturan LKP, bukan jenis SRU).');
  return { mainMedia: 'menunggu_lkp', companionMedia: [], reasons };
}

/** UPS vs MB: keduanya bukan peta dasar (spesifikasi bagian A kotak UPS/MB). */
export function vectorToolGuidance(): string[] {
  return [
    'UPS (Universal Plotting Sheet): penjumlahan vektor, plotting bearing-distance, posisi datum, ukur DD — relevan terutama AWA dan Marine Datum.',
    'Manoeuvring Board (MB): diagram vektor kontribusi angin AWA/ASW, komponen arus TWC, dan TWC + Leeway untuk Total Surface Drift — bukan peta geografis.',
    'Jangan menggambar search area / probability grid / rute tim darat pada UPS atau MB (MAP-19).',
    'Hasil vektor → koordinat peta digital harus lewat konversi geodesik yang konsisten (WGS-84), bukan menit latitude/longitude tetap.',
  ];
}

/**
 * Matriks utama worksheet vs kebutuhan plotting (spesifikasi §2).
 * 'geographic' = peta geografis; 'vector' = plot vektor/UPS;
 * 'grid' = probability grid.
 */
export function worksheetPlotProfile(worksheetId: string): WorksheetPlotProfile | null {
  const m: Record<string, WorksheetPlotProfile> = {
    'aeronautical_drift': {
      worksheetId: 'aeronautical_drift',
      mainMedia: 'ikut_lkp',
      companionMedia: ['Diagram vektor AWA terpisah', 'ONC bila LKP darat + SRU udara'],
      outputTypes: ['geographic_plot'],
      requirement: 'wajib',
      note: 'Plot incident/bailout position dan end-of-glide/surface-arrival position sesuai domain LKP; heading tak diketahui → jangan menggambar arah rekaan (MAP-04: displacement downwind diketahui saja; glide distance jadi uncertainty ke TPE).',
    },
    'awa': {
      worksheetId: 'awa',
      mainMedia: 'manoeuvring_board',
      companionMedia: ['UPS', 'Chart/calculator juga diperbolehkan instruksi'],
      outputTypes: ['vector_plot'],
      requirement: 'tidak_wajib',
      note: 'Vektor kontribusi angin tiap interval + resultant — tidak perlu peta geografis hanya untuk menghasilkan AWA (MAP-05).',
    },
    'asw': {
      worksheetId: 'asw',
      mainMedia: 'manoeuvring_board',
      companionMedia: ['Calculator'],
      outputTypes: ['vector_plot'],
      requirement: 'tidak_wajib',
      note: 'Vector sum wind contribution; MB atau calculator — bukan plot peta geografis (MAP-05).',
    },
    'wc': {
      worksheetId: 'wc',
      mainMedia: 'tidak_ada',
      companionMedia: ['Diagram vektor opsional untuk penjelasan'],
      outputTypes: ['numeric_only'],
      requirement: 'tidak_wajib',
      note: 'Figure N-1 menghasilkan set/drift + divergence numerik; diagram penjelas boleh sebagai visual tambahan.',
    },
    'twc': {
      worksheetId: 'twc',
      mainMedia: 'manoeuvring_board',
      companionMedia: ['Calculator'],
      outputTypes: ['vector_plot'],
      requirement: 'tidak_wajib',
      note: 'Resultant set/drift komponen arus TC/SC/WC/OWC — vector sum, bukan peta (MAP-05).',
    },
    'leeway': {
      worksheetId: 'leeway',
      mainMedia: 'tidak_ada',
      companionMedia: ['Diagram vektor kiri/kanan opsional'],
      outputTypes: ['numeric_only'],
      requirement: 'tidak_wajib',
      note: 'Figures N-2/N-3 → dua arah leeway + divergence; input numerik ke Marine Datum — jangan buat polygon search area dari worksheet ini.',
    },
    'marine_datum': {
      worksheetId: 'marine_datum',
      mainMedia: 'ikut_lkp',
      companionMedia: ['UPS/chart untuk posisi & DD', 'MB untuk penjumlahan TWC + Leeway'],
      outputTypes: ['geographic_plot', 'vector_plot'],
      requirement: 'wajib',
      note: 'Plot starting position, drift, datum kiri/kanan, dan ukur DD pada chart/UPS (MAP-01/02: tanpa leeway/WC → satu datum sesuai input, ASW/WC/LW tidak dipaksa).',
    },
    'tpe': {
      worksheetId: 'tpe',
      mainMedia: 'tidak_ada',
      companionMedia: ['Layer uncertainty pada tahap Effort Allocation / Probability Map'],
      outputTypes: ['numeric_only'],
      requirement: 'tidak_langsung',
      note: 'E numerik; radius/parameter untuk search area & probability map — layer uncertainty opsional dan diberi label uncertainty, bukan area search resmi (MAP-06).',
    },
    'zta': {
      worksheetId: 'zta',
      mainMedia: 'tidak_ada',
      companionMedia: [],
      outputTypes: ['numeric_only'],
      requirement: 'tidak_langsung',
      note: 'W, T, Z, Zta numerik — dasar allocation & area assignment, bukan peta.',
    },
    'widely_diverging_datums': {
      worksheetId: 'widely_diverging_datums',
      mainMedia: 'ikut_lkp',
      companionMedia: [],
      outputTypes: ['numeric_only'],
      requirement: 'turunan_langsung',
      note: 'Menentukan dua point datum atau line datum — geometri final digambar pada tahap Effort Allocation (Figures L-2/L-3/L-4).',
    },
    'effort_allocation': {
      worksheetId: 'effort_allocation',
      mainMedia: 'ikut_lkp',
      companionMedia: ['ONC bila LKP darat + SRU udara', 'UPS hanya alat bantu plot manual lokal'],
      outputTypes: ['geographic_plot'],
      requirement: 'wajib',
      note: 'Plot circle radius R, circumscribe square/rectangle, datum line + corner points, search sub-areas (MAP-07/08: varian extension none/one/two konsisten).',
    },
    'generalized_trial_method': {
      worksheetId: 'generalized_trial_method',
      mainMedia: 'ikut_lkp',
      companionMedia: ['Probability map sebagai dasar trial'],
      outputTypes: ['geographic_plot', 'probability_grid'],
      requirement: 'wajib',
      note: 'Plot 3 trial area di probability map; masing-masing mencatat coverage/POD/POC/POS — pilih POS tertinggi (MAP-09).',
    },
    'probability_map': {
      worksheetId: 'probability_map',
      mainMedia: 'ikut_lkp',
      companionMedia: ['ONC bila LKP darat + SRU udara (tetap Peta Darat utama)'],
      outputTypes: ['probability_grid', 'geographic_plot'],
      requirement: 'wajib',
      note: 'Grid cell size, map scale, POC per cell, total POC ditampilkan; sumber map type tercatat (MAP-10) — grid pada overlay chart/map, bukan angka tunggal.',
    },
    'search_action_plan': {
      worksheetId: 'search_action_plan',
      mainMedia: 'ikut_lkp',
      companionMedia: ['Peta topografi/GIS lokal untuk terrain detail'],
      outputTypes: ['geographic_plot', 'search_pattern'],
      requirement: 'wajib',
      note: 'Plot search-area boundary, corner points, CSP, creep, pattern legs, turn points, waypoint, altitude (MAP-11).',
    },
    'search_evaluation': {
      worksheetId: 'search_evaluation',
      mainMedia: 'ikut_lkp',
      companionMedia: ['Overlay actual track (fitur aplikasi yang direkomendasikan)'],
      outputTypes: ['probability_grid', 'geographic_plot'],
      requirement: 'wajib',
      note: 'Plot search sub-areas pada probability map; masukkan actual W/S, coverage, POD; update POC per sel/parsial (MAP-12: hanya bagian tersapu yang di-update).',
    },
    'search_pattern': {
      worksheetId: 'search_pattern',
      mainMedia: 'ikut_lkp',
      companionMedia: [],
      outputTypes: ['search_pattern', 'geographic_plot'],
      requirement: 'wajib',
      note: 'Gambar CSP, legs, turn points, track spacing S, waypoint dalam batas sub-area (spesifikasi §8: area boundary, CSP, spacing, creep, actual track).',
    },
  };
  return m[worksheetId] ?? null;
}
