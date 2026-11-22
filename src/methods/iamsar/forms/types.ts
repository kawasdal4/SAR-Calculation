/**
 * TIPE BERSAMA REGISTRY FORM ASLI IAMSAR — digeneralisasi dari k13.ts
 * (pilot R1) saat batch R2-1 supaya semua worksheet lampiran K memakai
 * kontrak yang sama (layar = ekspor, satu sistem koordinat pt y-naik).
 *
 * kind field:
 *  - 'input'    → terikat kunci store (dua arah, dipakai identik layar/ekspor);
 *  - 'computed' → hasil engine (read-only, resolver per form);
 *  - 'unbound'  → kotak TERKALIBRASI (geometri final dari path vektor asli)
 *                 tetapi belum ada kunci store v2 / nilai engine — dirender
 *                 kosong tanpa input hantu; ikatan ditambah pada batch
 *                 berikutnya TANPA kalibrasi ulang.
 */
import type { IamsarWs1Inputs } from '@/lib/sar/iamsarWs1State';

/** Segmen garis isian asli (pt, y-up) — dipakai identik di layar & ekspor. */
export interface IamsarFormLine {
  x0: number;
  x1: number;
  /** posisi garis isian (baseline tulisan duduk ~2pt di atasnya). */
  y: number;
}

export interface IamsarFormField {
  /** Nomor baris ASLI + belahan (mis. "B.2", "A.1-r3-dir"). Juga id kalibrasi. */
  id: string;
  /** Halaman PDF fisik volume sumber. */
  page: number;
  kind: 'input' | 'computed' | 'unbound';
  /** kind=input → kunci IamsarWs1Inputs (dua arah). */
  storeKey?: keyof IamsarWs1Inputs;
  line: IamsarFormLine;
  /** Asal nilai (dokumentasi registry). */
  note: string;
}

/**
 * Lingkaran "circle one" — target opsi TERCETAK pada halaman asli (N/S,
 * W/E, LKP/EIP/PD, A/B/C). Koordinat = kotak huruf tercetak (pt, y-naik)
 * diekstrak per karakter (scripts/r2cal_chars.py); lingkaran digambar
 * HANYA jika nilai sumber cocok dengan opsi (aturan C.2).
 */
export type IamsarCircleSource =
  /** Lingkaran terikat field koordinat (input store atau computed engine). */
  | { kind: 'coord'; fieldId: string }
  /** Identitas kasus — menunggu store v2, sementara TIDAK pernah digambar. */
  | { kind: 'identity'; field: 'position-type' | 'search-plan' };

export interface IamsarFormCircle {
  id: string;
  page: number;
  /** Huruf/opsi tercetak yang dilingkari (harus cocok dengan nilai sumber). */
  option: string;
  source: IamsarCircleSource;
  /** Kotak huruf tercetak (pt, y-naik) — ukuran lingkaran dihitung dari sini. */
  box: { x0: number; x1: number; y0: number; y1: number };
  note: string;
}

/** Definisi form asli lengkap — sumber tunggal untuk layar & ekspor. */
export interface IamsarFormDef {
  id: string;
  /** Judul ASLI halaman (verbatim, hanya untuk identitas panel/error). */
  title: string;
  docId: string;
  /** Halaman PDF fisik (terverifikasi visual & teks cetak). */
  pages: readonly number[];
  /** MediaBox pt (dari PDF), rotasi 0. */
  pageSize: { w: number; h: number };
  printedPageLabels: Record<number, string>;
  fields: readonly IamsarFormField[];
  /** Target "circle one" tercetak (opsional — hanya form yang punya). */
  circles?: readonly IamsarFormCircle[];
}

/**
 * Pemetaan pt → px layar (satu-satunya transformasi; ekspor memakai pt
 * langsung, sehingga keduanya konsisten dari registry yang sama).
 * scale = lebar lembar px / lebar halaman pt.
 */
export function formLineToScreenBox(
  line: IamsarFormLine,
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
