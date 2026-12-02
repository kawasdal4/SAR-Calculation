/**
 * PENGELOMPOKAN UKURAN FONT OVERLAY LEMBAR ASLI AUS SAR.
 *
 * Permintaan operator (AWA/ADW/ASW): isian HEADER dimaksimalkan dulu pada
 * kotaknya masing-masing (fit), lalu DISERAGAMKAN pada ukuran fit terkecil
 * ANTAR ISIAN HEADER — TIDAK BOLEH tersedot ukuran terkecil isian TABEL di
 * bawah header. WS 2/3/8: header fit per kotak (tanpa seragam — putaran 3);
 * sheet lain: perilaku lama, satu ukuran seragam seluruh isian.
 */

/** Sheet dengan ukuran header SERAGAM ANTAR HEADER (terpisah dari isian tabel). */
export const HEADER_UNIFORM_SHEET_IDS = new Set<string>(['awa', 'adw', 'asw']);

/** Sheet dengan header fit per kotak (tanpa seragam sama sekali). */
export const HEADER_PER_BOX_SHEET_IDS = new Set<string>(['ws2', 'ws3', 'ws8']);

export function isHeaderUniformSheet(docId: string): boolean {
  return HEADER_UNIFORM_SHEET_IDS.has(docId);
}

export function isHeaderPerBoxSheet(docId: string): boolean {
  return HEADER_PER_BOX_SHEET_IDS.has(docId);
}

/** Item minimal yang dibutuhkan perhitungan ukuran (dari hasil pass fit). */
export interface OverlayFontItem {
  empty: boolean;
  fitSize: number;
  /** Fit di bawah ukuran normal — dirender sendiri, tidak menyeret seragam. */
  subMin: boolean;
  /** Fit maksimal per kotak (ws1 khusus + header WS 2/3/8). */
  maxFit: boolean;
  /** Anggota grup header AWA/ADW/ASW (kunci kotak 'hdr-*'). */
  headerGroup: boolean;
}

export interface OverlaySizes {
  /** Ukuran seragam isian TABEL (perilaku lama). */
  uniformSize: number;
  /** Ukuran seragam ANTAR HEADER (AWA/ADW/ASW) — = capSize bila tanpa header. */
  headerUniformSize: number;
}

/**
 * Hitung pasangan ukuran { tabel, header } dari hasil fit tiap item.
 *
 * @param items         hasil pass fit seluruh item sheet
 * @param capSize       ukuran maksimum (FILL_FONT_SIZE; ws1 memakai cap sendiri)
 * @param headerUniform true untuk AWA/ADW/ASW — header jadi grup tersendiri
 * @param includeSubMin true hanya ws1 — item sub-min ikut menyeret ukuran tabel
 *                      (semantik lama ws1: tanpa pengecualian sub-min)
 */
export function overlayUniformSizes(
  items: OverlayFontItem[],
  opts: { capSize: number; headerUniform: boolean; includeSubMin: boolean },
): OverlaySizes {
  const body = items.filter(
    (it) =>
      !it.empty &&
      !it.maxFit &&
      !(opts.headerUniform && it.headerGroup) &&
      (opts.includeSubMin || !it.subMin),
  );
  const uniformSize = body.length
    ? Math.min(opts.capSize, Math.min(...body.map((it) => it.fitSize)))
    : opts.capSize;
  const header = opts.headerUniform
    ? items.filter((it) => !it.empty && it.headerGroup && !it.subMin)
    : [];
  const headerUniformSize = header.length
    ? Math.min(opts.capSize, Math.min(...header.map((it) => it.fitSize)))
    : opts.capSize;
  return { uniformSize, headerUniformSize };
}

/** Ukuran render satu item — kontrak yang sama dengan komponen overlay. */
export function overlayItemFontSize(
  item: Pick<OverlayFontItem, 'fitSize' | 'subMin' | 'maxFit' | 'headerGroup'>,
  sizes: OverlaySizes,
  opts: { isWs1: boolean },
): number {
  if (item.maxFit) return item.fitSize;
  if (item.headerGroup) return item.subMin ? item.fitSize : sizes.headerUniformSize;
  return opts.isWs1 || !item.subMin ? sizes.uniformSize : item.fitSize;
}
