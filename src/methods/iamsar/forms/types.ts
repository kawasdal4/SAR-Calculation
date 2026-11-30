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
import type { MarineDatumResult } from '@/methods/iamsar/datum';
import type { IamsarAswResult } from '@/methods/iamsar/engine/aswK19';
import type { IamsarAwaResult } from '@/methods/iamsar/engine/awaK10';
import type { IamsarTwcResult } from '@/methods/iamsar/engine/twcK22';
import type { IamsarWcResult } from '@/methods/iamsar/engine/wcK26';
import type { IamsarLwResult } from '@/methods/iamsar/engine/lwK28';
import type { IamsarAdwPassResult, IamsarAdwCResult } from '@/methods/iamsar/engine/adwK6';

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
  /**
   * kind=input → kunci store (dua arah). Kunci legacy W1 (mis. 'lat') ATAU
   * kunci baris namespaced (mis. 'asw.A.1-r1-dir') — satu store terpusat
   * `IamsarFormStore` (Batch 1).
   */
  storeKey?: string;
  line: IamsarFormLine;
  /**
   * true = kotak TANPA satuan tercetak di sebelahnya (mis. kolom interval
   * "___ – ___"). Aturan B.6 (jarak ke satuan tercetak) tidak berlaku —
   * lebar muat = lebar kotak − 1 pt. Isian tetap rata tengah (aturan B.3).
   */
  noUnit?: boolean;
  /**
   * true = kotak input diperlebar ke gap cetak kosong (kalibrasi B5) sehingga
   * garis cetak asli TIDAK mencapai ujung kotak — angka rata tengah kotak
   * jadi melewati ujung garis. Sheet menggambar garis bawah penghubung
   * selebar kotak pada baseline y agar angka tepat di tengah garis.
   */
  underlineExtend?: boolean;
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
  | { kind: 'identity'; field: 'position-type' | 'search-plan' | 'bailout-position' }
  /** Keputusan operator — digambar bila nilai kunci store === option. */
  | { kind: 'decision'; storeKey: string };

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
 * Store view generik untuk resolver — kunci legacy W1 dan kunci baris
 * namespaced hidup di satu `IamsarFormStore` (src/lib/sar/iamsarFormState).
 */
export type IamsarStoreView = Record<string, string>;

/** Hasil seluruh engine rantai App. K/L (Batch 1+2) — per form. */
export interface IamsarEngineResults {
  datum: MarineDatumResult | null;
  /** Input engine datum efektif (MB bagian F & nilai D/E k13). */
  datumInput: import('@/methods/iamsar/datum').MarineDatumInput | null;
  asw: IamsarAswResult | null;
  awa: IamsarAwaResult | null;
  twc: IamsarTwcResult | null;
  wc: IamsarWcResult | null;
  lw: IamsarLwResult | null;
  adwPass1: IamsarAdwPassResult | null;
  adwPass2: IamsarAdwPassResult | null;
  adwC: IamsarAdwCResult | null;
  zta: import('@/methods/iamsar/engine/ztaL1').IamsarZtaResult | null;
  wdd: import('@/methods/iamsar/engine/wddL4').IamsarWddResult | null;
  ea: import('@/methods/iamsar/engine/eaL7').IamsarEaResult | null;
  eg: import('@/methods/iamsar/engine/eaL18').IamsarEgResult | null;
  ev: import('@/methods/iamsar/engine/evL28').IamsarEvResult | null;
  /** Batch 4 — chain POSc kumulatif multi-pencarian (L-28 berantai). */
  evChain: import('@/methods/iamsar/engine/evPoscChain').IamsarPoscChainResult | null;
  /** Batch 5 — peta standar A–J per sel (App. M; baris 13 L-28 per sel). */
  evGrid: import('@/methods/iamsar/engine/probMapChain').IamsarProbMapChainResult | null;
  /** Batch 6 — penyiapan peta awal App. M (M-1/M-4/M-7; engine mapPrepM). */
  mpm: import('@/methods/iamsar/engine/mapPrepM').IamsarMapPrepResult | null;
}

/**
 * Konteks resolver nilai overlay — fungsi murni per form; dipakai identik
 * layar & ekspor. Store PENUH (values + overrides + snapshots) supaya
 * precedensi override tercatat > engine > manual berlaku seragam.
 */
export interface IamsarResolveContext {
  store: import('@/lib/sar/iamsarFormState').IamsarFormStore;
  results: IamsarEngineResults;
}

export type IamsarFormResolver = (field: IamsarFormField, ctx: IamsarResolveContext) => string;

/** Kompat R1: IamsarWs1Inputs dapat dipandang sebagai store view. */
export function toStoreView(inputs: IamsarWs1Inputs): IamsarStoreView {
  return inputs as unknown as IamsarStoreView;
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
