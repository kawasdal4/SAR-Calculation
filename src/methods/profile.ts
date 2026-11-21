/**
 * KONTRAK PROFIL METODE (TAHAP 3 — struktur disetujui di docs/AUDIT_TAHAP1.md §5b).
 *
 * Satu app, dua profil: 'aussar' (perilaku saat ini, dibekukan tests/baseline)
 * dan 'iamsar' (kerangka kosong, diisi bertahap Tahap 6A-6J). UI, peta, UPS,
 * dan ekspor membaca profil aktif — TIDAK boleh mencabangkan logika di level
 * komponen. Aturan pembagian: logika spesifik manual di <profil>/, utilitas
 * generik tetap di src/lib/sar/.
 */

export type ProfileId = 'aussar' | 'iamsar';

/** Dokumen referensi profil (pola MANUAL_DOCS AusSAR — lihat aussar/reference.ts). */
export interface ProfileDoc {
  id: string;
  label: string;
  file: string;
  title: string;
  detail: string;
}

/** Pemetaan worksheet → tabel rujukan (pola WORKSHEET_REFS AusSAR). */
export interface ProfileWorksheetRef {
  ws: string;
  refs: string;
  docIds: string[];
}

export interface ProfileReferenceConfig {
  /** Base URL dokumen (R2 public). null = belum dikonfigurasi (kerangka IAMSAR). */
  baseUrl: string | null;
  docs: ProfileDoc[];
  worksheetRefs: ProfileWorksheetRef[];
}

/**
 * Registry fungsi hitung milik profil. Sengaja longgar (per profil berbeda
 * bentuk input); pemakai yang butuh tipe kuat mengimpor langsung dari modul
 * profil (mis. '@/methods/aussar/calculations').
 */
export type ProfileCalculations = Record<string, (...args: never[]) => unknown>;

/** Definisi tab worksheet milik profil — dihubungkan ke komponen di Tahap 4. */
export interface WorksheetTabDef {
  id: string;
  label: string;
  /** Id komponen UI (registry komponen di Tahap 4), bukan referensi langsung. */
  componentId: string;
  /** Domain tampil: 'udara' | 'laut' | 'darat' | 'komando'. */
  domain: 'udara' | 'laut' | 'darat' | 'komando';
}

export interface SarProfile {
  id: ProfileId;
  /** Label tampil (header/ekspor) — Tahap 4 ditampilkan pada toggle mode. */
  label: string;
  /** Edisi/sumber resmi untuk label provenance pada output & ekspor. */
  edition: string;
  /** true = kerangka profil yang isinya BELUM DIISI (iamsar s/d Tahap 5). */
  notPopulated: boolean;
  reference: ProfileReferenceConfig;
  calculations: ProfileCalculations;
  worksheets: WorksheetTabDef[];
  /** Builder geometri peta/UPS dari state — diisi Tahap 4 (antarmuka PlotScene). */
  buildPlotScene?: (state: unknown) => unknown;
  buildUpsScene?: (state: unknown) => unknown;
  /** Daftar ekspor milik profil — diisi Tahap 4+. */
  exports?: (state: unknown) => unknown[];
}
