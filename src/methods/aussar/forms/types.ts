/**
 * TIPE BERSAMA REGISTRY WORKSHEET ASLI AusSAR — kontrak identik dengan
 * IAMSAR (src/methods/iamsar/forms/types.ts) tetapi TANPA impor store/engine
 * IAMSAR (aturan isolasi profil): store view generik Record<string,string>
 * dan resolver konteks tanpa tipe hasil engine IAMSAR.
 *
 * kind field (sama dengan IAMSAR):
 *  - 'input'    → terikat kunci snapshot adapter (dua arah, layar = ekspor);
 *  - 'computed' → hasil hitungan AusSAR (read-only, resolver per form);
 *  - 'unbound'  → kotak terkalibrasi tetapi belum ada sumber nilai — dirender
 *                 kosong tanpa input hantu; ikatan ditambah TANPA kalibrasi
 *                 ulang.
 *
 * Struktur kompatibel secara struktural dengan IamsarFormDef sehingga
 * komponen sheet dapat dirender untuk kedua profil (tipe struktural).
 */

/** Segmen garis isian efektif (pt, y-up) — untuk form berkotak, garis adalah
 *  derivasi tepi-bawah sel (virtual underline); dipakai identik layar/ekspor. */
export interface AusSarFormLine {
  x0: number;
  x1: number;
  /** Posisi garis isian (baseline tulisan duduk ~2pt di atasnya). */
  y: number;
}

export interface AusSarFormField {
  /** Penomoran asli halaman / id kalibrasi (mis. "de-L", "fs-1.1"). */
  id: string;
  /** Halaman PDF FISIK file sumber. */
  page: number;
  kind: 'input' | 'computed' | 'unbound';
  /** Kunci snapshot adapter AusSAR (kind=input). */
  storeKey?: string;
  line: AusSarFormLine;
  /** true = kotak tanpa satuan tercetak di sebelahnya (aturan B.6 longgar). */
  noUnit?: boolean;
  /** Asal nilai (dokumentasi registry). */
  note: string;
}

/** Lingkaran "circle one" — target opsi TERCETAK pada halaman asli. */
export type AusSarCircleSource =
  /** Lingkaran terikat field koordinat (hemisfer dari nilai). */
  | { kind: 'coord'; fieldId: string }
  /** Keputusan operator — digambar bila nilai kunci snapshot === option. */
  | { kind: 'decision'; storeKey: string };

export interface AusSarFormCircle {
  id: string;
  page: number;
  /** Huruf/opsi tercetak yang dilingkari (harus cocok dengan nilai sumber). */
  option: string;
  source: AusSarCircleSource;
  /** Kotak huruf tercetak (pt, y-naik). */
  box: { x0: number; x1: number; y0: number; y1: number };
  note: string;
}

/** Definisi form asli lengkap — sumber tunggal untuk layar & ekspor. */
export interface AusSarFormDef {
  id: string;
  /** Judul ASLI halaman (verbatim, hanya untuk identitas panel/error). */
  title: string;
  docId: string;
  /** Nama file sumber di R2 (dieketik apa adanya — di-encode per segmen). */
  file: string;
  /** Halaman PDF fisik file sumber (terverifikasi visual & teks cetak). */
  pages: readonly number[];
  /** Dimensi visual halaman pt (MediaBox ter-rotasi — dasar overlay layar). */
  pageSize: { w: number; h: number };
  /** /Rotate halaman sumber (0 untuk semua kecuali K-5 = 90). */
  rotation?: 0 | 90 | 180 | 270;
  printedPageLabels: Record<number, string>;
  fields: readonly AusSarFormField[];
  circles?: readonly AusSarFormCircle[];
}

/** View store generik adapter AusSAR (snapshot builder per worksheet). */
export type AusSarStoreView = Record<string, string>;

export interface AusSarResolveContext {
  store: AusSarStoreView;
}

export type AusSarFormResolver = (field: AusSarFormField, ctx: AusSarResolveContext) => string;

/**
 * Pemetaan pt → px layar (identik konvensi IAMSAR): ekspor memakai pt
 * langsung sehingga keduanya konsisten dari registry yang sama.
 */
export function formLineToScreenBox(
  line: AusSarFormLine,
  pageH: number,
  scale: number,
): { left: number; top: number; width: number; height: number } {
  return {
    left: line.x0 * scale,
    top: (pageH - (line.y + 12)) * scale,
    width: (line.x1 - line.x0) * scale,
    height: 14 * scale,
  };
}

/** Derivasi garis isian dari sel kotak (form tabel): virtual underline 1pt
 *  di atas tepi-bawah sel — baseline tulisan duduk 1.5pt di atas dasar kotak
 *  (gaya tulisan tangan di dalam kotak). */
export function lineFromCellBottom(
  cell: { x0: number; x1: number; bottom: number },
  inset = 4,
): AusSarFormLine {
  return { x0: cell.x0 + inset, x1: cell.x1 - inset, y: cell.bottom - 1 };
}
