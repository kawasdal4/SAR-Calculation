/**
 * REFERENCE TABLES REGISTRY (Fase 1 AI Copilot) — status verifikasi tabel
 * referensi SAR terhadap sumber resminya (keputusan implementasi no. 6).
 *
 * ATURAN MUTLAK:
 * - Nilai VERIFIED boleh dipakai untuk hasil final.
 * - UNVERIFIED/MISSING TIDAK boleh diperlakukan sebagai nilai resmi dan tidak
 *   boleh dipakai menyatakan hasil perhitungan final — AI wajib meminta
 *   sumber/konfirmasi ke pengguna bila membutuhkannya.
 * - Data pengembangan berlabel SIMULATION dan tidak boleh tercampur data resmi.
 *
 * Registry ini ADDITIVE: tidak mengubah tabel/nilai apa pun yang sudah dipakai
 * worksheet. Provenance tiap tabel merujuk file sumber di repo.
 */

export type TableVerificationStatus = 'VERIFIED' | 'APPROX' | 'UNVERIFIED' | 'MISSING' | 'SIMULATION';

export interface ReferenceTableInfo {
  /** Id singkat (mis. 'I-5/I-6'). */
  id: string;
  /** Nama manusiawi. */
  label: string;
  /** Sumber resmi / provenance digitisasi + lokasi kode sumber. */
  source: string;
  status: TableVerificationStatus;
  note?: string;
}

export const REFERENCE_TABLES: ReferenceTableInfo[] = [
  {
    id: 'I-1/I-2',
    label: 'Leeway object types (51 objek)',
    source: 'AUS SAR Appendix I — digitisasi src/lib/sar/sarCalculations.ts (LEEWAY_OBJECT_TYPES); test leewayTableI1.test.ts',
    status: 'VERIFIED',
  },
  {
    id: 'I-3/I-4',
    label: 'Uncorrected sweep width — kapal (eye height 8/14 ft, MERSHIP)',
    source: 'AUS SAR Appendix I — src/lib/sar/wscPodTables.ts (W8_I3/W8_I4)',
    status: 'VERIFIED',
  },
  {
    id: 'I-5/I-6',
    label: 'Uncorrected sweep width — fixed-wing & helicopter (500–2000 ft)',
    source: 'AUS SAR Appendix I — src/lib/sar/wscPodTables.ts (FIXED/HELI)',
    status: 'VERIFIED',
  },
  {
    id: 'I-7',
    label: 'Weather correction fw (angin / gelombang)',
    source: 'AUS SAR Appendix I hal. I-16 — src/lib/sar/wscPodTables.ts (fwRowFromWind/fwRowFromWave/lookupFwByRow)',
    status: 'VERIFIED',
  },
  {
    id: 'I-8',
    label: 'Speed correction fs (TAS)',
    source: 'AUS SAR Appendix I — src/lib/sar/wscPodTables.ts (TABLE_I8_ROWS/lookupFs)',
    status: 'VERIFIED',
  },
  {
    id: 'I-9/I-10',
    label: 'Sweep width & vegetasi pencarian darat',
    source: 'AUS SAR Appendix I — src/lib/sar/landSearchTables.ts (TABLE_I9/TABLE_I10)',
    status: 'VERIFIED',
  },
  {
    id: 'J-1/J-2/J-3',
    label: 'Nav fix error (x/y, %DR)',
    source: 'AUS SAR Appendix J — src/lib/sar/sarCalculations.ts (TABLE_J1_NAV_ERRORS/J2/J3)',
    status: 'VERIFIED',
  },
  {
    id: 'FIG-I-12',
    label: 'POD vs coverage (kurva pencarian 1–5)',
    source: 'Fit polinomial derajat-6 dari POD.xls milik pemilik — src/lib/sar/wscPodTables.ts (POD_POLY_COEFFS); test podExcelPolynomial.test.ts',
    status: 'VERIFIED',
  },
  {
    id: 'N-13',
    label: 'Rate of descent parasut',
    source: 'IAMSAR Vol II N-20 — src/lib/sar/tableN13.mjs (N13_PARACHUTES); test tableN13.test.mjs',
    status: 'VERIFIED',
  },
  {
    id: 'N-14',
    label: 'Drift distance parasut',
    source: 'IAMSAR Vol II — src/lib/sar/tableN13.mjs (N14_DRIFT_DISTANCE_MILES)',
    status: 'VERIFIED',
  },
  {
    id: 'N-1/N-2/N-3',
    label:
      'Fix errors (sarana navigasi) · Fix errors by craft type · DR errors (% jarak DR) — terdigitasi 6C',
    source:
      'IAMSAR Vol II 2022 App. N hal. N-4 — src/methods/iamsar/tablesN.ts (TABLE_N1_FIX_ERRORS/TABLE_N2/TABLE_N3); uji golden tests/methods/iamsarDatum.test.ts',
    status: 'VERIFIED',
    note: 'Komponen X & Y worksheet E (App. K-31); butir kondisional INS & VOR/TACAN ditangani lookupFixErrorN1.',
  },
  {
    id: 'N-4/N-5/N-6',
    label:
      'Sweep widths merchant vessels · helicopters · fixed-wing (NM; 5 kolom vis / 3 altitud × 6 vis) — terdigitasi 6D',
    source:
      'IAMSAR Vol II 2022 App. N hal. N-5…N-7 — src/methods/iamsar/sweepWidthN.ts (TABLE_N4_WU_NM/TABLE_N5_WU_NM/TABLE_N6_WU_NM); uji tests/methods/iamsarSweepWidth.test.ts',
    status: 'VERIFIED',
    note: 'Transkripsi 314 pasangan (km,NM) diverifikasi silang km×0.53996 (scripts/verify_sweepwidth_n.py); footnote PIW ×4 @500 ft (PFD) via opsi piwPfdKnown.',
  },
  {
    id: 'N-7',
    label: 'Weather correction factors (semua fasilitas; 3 band cuaca × 2 kelompok objek)',
    source:
      'IAMSAR Vol II 2022 App. N hal. N-7 — src/methods/iamsar/sweepWidthN.ts (lookupFwN7); golden rantai §4.6.7',
    status: 'VERIFIED',
  },
  {
    id: 'N-8',
    label:
      'Speed correction factors helicopter & fixed-wing (fw ≤150/180/210 kts; heli ≤60/90/120/140 kts)',
    source: 'IAMSAR Vol II 2022 App. N hal. N-8 — src/methods/iamsar/sweepWidthN.ts (lookupFsN8)',
    status: 'VERIFIED',
  },
  {
    id: 'N-9',
    label: 'Sweep widths visual land search (flat, open terrain; sel "—" = null, tanpa interpolasi)',
    source: 'IAMSAR Vol II 2022 App. N hal. N-8 — src/methods/iamsar/sweepWidthN.ts (TABLE_N9_WU_NM)',
    status: 'VERIFIED',
    note: 'Satu pembulatan milik manual (aircraft >5700 kg, 2000 ft, vis 5 NM: 2.9 NM untuk 5.2 km) dipakai apa adanya (nilai cetakan).',
  },
  {
    id: 'N-10 (tabel)',
    label: 'Correction factors — vegetation and high terrain (ft; 4 objek × 3 band terrain) — terdigitasi 6E',
    source: 'IAMSAR Vol II 2022 App. N hal. N-9 — src/methods/iamsar/podEffort.ts (lookupFtN10)',
    status: 'VERIFIED',
  },
  {
    id: 'N-5/N-6/N-7 (graf fs)',
    label: 'Optimal search factor untuk datum titik/leeway (N-5, lanjut N-6 Zrc≤83) & garis (N-7) — terdigitasi 6E',
    source:
      'IAMSAR Vol II 2022 App. N hal. N-12…N-14 — src/methods/iamsar/podEffort.ts (lookupOptimalSearchFactorPoint/Line)',
    status: 'APPROX',
    note: 'Terbaca dari graf via analisis piksel (±0.02), bukan nilai cetak. Kedua kurva bersilang sekali (N-5 ≈ Zrc 4.7; N-7 ≈ 2.4) — tafsir panah label didokumentasikan di podEffort.ts. Anchor manual: App. Q-11 Zrc 5.18 normal → fs 1.1 ✓. Di luar graf → null.',
  },
  {
    id: 'N-10 (graf POD)',
    label: 'POD vs coverage factor — normal = 1−e^(−C) (VERIFIED); ideal = kurva kubik invers Koopman (APPROX)',
    source:
      'IAMSAR Vol II 2022 App. N hal. N-17 + §4.6.14 footnote — src/methods/iamsar/podEffort.ts (computePodNormal/lookupPodIdeal)',
    status: 'APPROX',
    note: 'Kurva normal terverifikasi 3 titik (§4.6.15b 0.63@C=1; App. Q 50.2%@C≈0.696; piksel C=0.1…2.0 cocok 1−e^(−C)). Kurva ideal terbaca graf (±0.02), anchor §4.6.15b 0.79@C=1 (terukur 0.789).',
  },
  {
    id: 'N-2/N-3 (graf leeway)',
    label: 'Leeway rates — liferafts/survival craft/PIW (N-2, 16 entri) & power/sailing/person-powered craft (N-3, 19 entri) — terdigitasi 6F',
    source:
      'IAMSAR Vol II 2022 App. N hal. N-2…N-3 — src/methods/iamsar/leewayN.ts (IAMSAR_LEEWAY_ENTRIES/IAMSAR_LEEWAY_LINES); uji tests/methods/iamsarLeeway.test.ts; provenance scripts/figN23_lines.json',
    status: 'APPROX',
    note: 'Sudut divergensi (±X°) & leeway error [X kts] = VERIFIED (teks cetak legenda). Persamaan garis = APPROX (analisis piksel 200 dpi; kalibrasi label sumbu residu ≤2.4 px, cross-check Beaufort ≤5.4 px; rms fit ≤2.8 px). Graf menggambar lebih sedikit garis daripada entri legenda — entri berbagi garis (brace "{" + panah, graph-read, konsistensi fisika diuji). N2-L10 (PIW vertical) hanya ~5 dash → uncertain ±0.0015. Di luar 0–34 kts → null.',
  },
  {
    id: 'N-13 (graf wind chill)',
    label: 'Wind chill and frostbite — zona 5 band angin × 6 kolom suhu udara — terdigitasi 6F',
    source:
      'IAMSAR Vol II 2022 App. N hal. N-19 — src/methods/iamsar/survivalN.ts (lookupWindChillZone); uji tests/methods/iamsarSurvival.test.ts',
    status: 'VERIFIED',
    note: 'Zona & batas tangga tercetak pada graf: little danger (properly dressed) / increased danger / great danger of freezing of exposed flesh. Pemetaan suhu antar-label → kolom terdekat (konvensi aplikasi, dilabeli).',
  },
  {
    id: 'N-14 (graf survival)',
    label: 'Realistic upper limit of survival time (normal clothing) vs suhu air — terdigitasi 6F',
    source:
      'IAMSAR Vol II 2022 App. N hal. N-19 — src/methods/iamsar/survivalN.ts (lookupSurvivalTimeHours); uji tests/methods/iamsarSurvival.test.ts; provenance scripts/figN14_curve.json',
    status: 'APPROX',
    note: 'Kurva terbaca graf (26 anchor, 2.5–19.5 °C; kalibrasi label sumbu residu ≤2 px); interpolasi linear; di luar rentang → null. Catatan wajib graf: BUKAN recommended search time (lihat Vol II §3.8.8) — di-echo pada hasil lookup.',
  },
  {
    id: 'N-11 (graf cumulative POS)',
    label: 'Cumulative POS utk pencarian optimal pada point datums (ideal & normal) — terdigitasi 6G',
    source:
      'IAMSAR Vol II 2022 App. N hal. N-18 — src/methods/iamsar/posGraphsN.ts (lookupCumulativePosPoint); uji tests/methods/iamsarPatterns.test.ts; provenance scripts/figN11N12_curves.json',
    status: 'APPROX',
    note: 'Judul & label kurva = VERIFIED ("for optimal searches of point datums"; ideal/normal conditions). Kurva = analisis piksel 200 dpi, anchor dasar terverifikasi manual + pengisian 0.25-effort berpandu; ideal terukur s.d. effort 55.25 (≥98.8, menyatu bingkai), normal s.d. 99.75. Berlaku utk PENCARIAN OPTIMAL (Bab 4), bukan pencarian tunggal.',
  },
  {
    id: 'N-12 (graf cumulative POS garis)',
    label: 'Cumulative POS utk pencarian optimal pada line datums (ideal & normal) — terdigitasi 6G',
    source:
      'IAMSAR Vol II 2022 App. N hal. N-18 — src/methods/iamsar/posGraphsN.ts (lookupCumulativePosLine); uji tests/methods/iamsarPatterns.test.ts; provenance scripts/figN11N12_curves.json',
    status: 'APPROX',
    note: 'Sumbu effort 0-25; ideal terukur s.d. effort 8.75 (≥97.8, menyatu bingkai), normal s.d. 19.5 (≥97.8). Konvensi saturasi: di luar jangkauan terukur → nilai anchor terakhir + flag saturated; di luar sumbu → null.',
  },
  {
    id: 'FS-TABLE',
    label: 'Safety factor fs pencarian 1–5 (1.1/1.6/2.0/2.3/2.5; darat 1.1/1.8/2.0/2.3/2.6)',
    source: 'National SAR Manual Tabel 4.2 / Panduan WS1 — src/lib/sar/datumWs1.ts (WS1_FS_TABLE)',
    status: 'VERIFIED',
  },
  {
    id: 'FIG-I-1',
    label: 'Wind current (arus angin) — grafik',
    source: 'Didekati konstanta 0.036 × angin (WS1_WC_COEF) dengan anotasi "needs confirmation" di datumWs1.ts',
    status: 'UNVERIFIED',
    note: 'Koefisien 0.036 adalah pendekatan garis lurus Fig. I-1; hasil drift arus angin tidak final sebelum dikonfirmasi.',
  },
  {
    id: 'N-4..N-8',
    label:
      'Sweep width & koreksi IAMSAR App. N (judul terverifikasi 2026-11-21): N-4 merchant vessels · N-5 helicopters · N-6 fixed-wing · N-7 weather correction (semua fasilitas) · N-8 speed correction (pesawat, visibilitas rendah)',
    source:
      'Tidak terdigitisasi — SearchPlanWorksheet memakai matrix ad-hoc 5×8 (sarCalculations.ts UNCORRECTED_SWEEP_WIDTHS) tanpa provenance appendix',
    status: 'MISSING',
    note: 'Matrix ad-hoc hanya untuk worksheet Panduan Pencarian; jangan dipakai sebagai nilai resmi di luar itu. PDF Vol II 2022 tersedia lokal (docs/iamsar/) — judul tabel dikonfirmasi; digitisasi nilai = sub-tahap 6D.',
  },
  {
    id: 'N-10',
    label:
      'Correction factors — vegetation and high terrain (koreksi darat; judul terverifikasi 2026-11-21 dari Vol II 2022 — sebelumnya salah berlabel "POD kurva")',
    source:
      'Tidak tersedia — Worksheet5 (orphan) memakai rumus random search POD=1−e^(−C)',
    status: 'MISSING',
    note: 'Kurva POD IAMSAR adalah graf terpisah di Appendix N (Figure N-x belum terpetakan satu per satu); sweeping width darat = Table N-9 (visual land search).',
  },
  {
    id: 'FATIGUE',
    label: 'Faktor fatigue observer',
    source: 'Konstanta 0.9 (fatigue) / 1.0 di computeW2Row/computeW8Row/Worksheet3 — tanpa tabel sumber',
    status: 'UNVERIFIED',
    note: 'Nilai konstanta dipakai worksheet existing; belum ada tabel resmi di repo.',
  },
];

/** Ambil status verifikasi tabel by id (mis. 'I-7', 'FIG-I-1'). */
export function getReferenceTableStatus(id: string): TableVerificationStatus {
  const table = REFERENCE_TABLES.find((entry) => entry.id === id);
  return table?.status ?? 'MISSING';
}

/** Info lengkap tabel by id. */
export function getReferenceTableInfo(id: string): ReferenceTableInfo | undefined {
  return REFERENCE_TABLES.find((entry) => entry.id === id);
}

/** Daftar ringkas untuk tool `lookup_table` (Fase 2) — status + sumber saja. */
export function summarizeReferenceTables(): Array<{ id: string; label: string; status: TableVerificationStatus }> {
  return REFERENCE_TABLES.map(({ id, label, status }) => ({ id, label, status }));
}
