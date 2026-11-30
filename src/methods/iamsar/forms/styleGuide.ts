/**
 * STYLE GUIDE OVERLAY WORKSHEET IAMSAR — SATU konstanta global untuk layar
 * DAN ekspor (aturan B). Semua angka di KOORDINAT HALAMAN PDF (pt, y-naik);
 * layar mengalikan dengan faktor skala px/pt — tanpa ukuran piksel tetap,
 * sehingga hasil identik di semua zoom dan sama persis dengan ekspor.
 *
 * Hanya TEKS ISIAN + lingkaran "circle one" yang digambar — tanpa garis
 * bawah, border, atau background buatan overlay (aturan B.1).
 */

/** Ukuran font isian (pt koordinat halaman PDF). */
export const FILL_FONT_SIZE = 11.5;
/** Ukuran minimum (pt) sebelum field ditandai "perlu kalibrasi". */
export const FILL_FONT_MIN = 8.5;
/**
 * Floor ABSOLUT pengecilan (pt) — keputusan kalibrasi B5-rev (laporan operator
 * "warning perlu kalibrasi" pada nama sub-area/fasilitas L-1 yang lebih panjang
 * dari kolom tercetak 23 pt, mis. "Sub-Area A", "HR-3604", "KN SAR Drupada"):
 * aturan B.5 melarang pemotongan teks — sebelum menandai "perlu kalibrasi",
 * teks tetap dikecilkan bertahap sampai FILL_FONT_ABS_MIN (masih terbaca di
 * layar pada zoom wajar; ekspor PDF identik). Warning hanya bila bahkan pada
 * ukuran ini teks masih tidak muat (kolom benar-benar tak cukup).
 */
export const FILL_FONT_ABS_MIN = 4.5;
/** Langkah pengecilan bertahap (pt). */
export const FILL_FONT_STEP = 0.25;
/** Baseline isian di atas garis isian (pt). */
export const FILL_BASELINE_OFFSET = 2.5;
/** Padding kiri teks dari tepi segmen garis (pt) — aturan B.6. */
export const FILL_PAD_LEFT = 3;
/** Jarak minimum sisi kanan teks ke satuan tercetak (kts/NM/°T/hours) — aturan B.6. */
export const FILL_UNIT_GAP = 4;
/** Warna isian input (biru tua) — aturan B.2. */
export const FILL_COLOR = '#1a2a6c';
/** Warna field turunan read-only — kontras ≥ 4.5:1 di atas putih (aturan B.7). */
export const FILL_COLOR_DERIVED = '#3b5bdb';
/**
 * CATATAN PENJABARAN (annotation) — permintaan operator B.7 worksheet ADW:
 * penjabaran pembulatan tampil juga pada template asli, PERSIS gaya
 * worksheet ADW AusSAR (AeronauticalDriftWorksheet baris 7): teks LURUS
 * (bukan italic) slate-600 9px = 6.75 pt, hasil pembulatan tebal, panah
 * → digambar VEKTOR (glyph U+2192 tidak ada di WinAnsi). Ukuran & warna
 * SATU SUMBER layar = ekspor; kontras slate-600 di atas putih ≈ 7.4:1.
 */
export const NOTE_FONT_MAX = 6.75;
export const NOTE_FONT_MIN = 4.5;
export const NOTE_FONT_STEP = 0.25;
export const NOTE_COLOR = '#475569';
/** Lebar total glyph panah vektor '→' (pt) — digambar garis, layar = ekspor. */
export const NOTE_ARROW_W = 7;
/** Panjang kepala panah = fraksi ukuran font (proporsional, gaya → Helvetica). */
export const NOTE_ARROW_HEAD_FRAC = 0.42;
/** Setengah tinggi kepala panah = fraksi ukuran font. */
export const NOTE_ARROW_HALF_FRAC = 0.24;
/** Tebal goresan panah (pt) — sedikit lebih tipis dari 1 pt agar halus. */
export const NOTE_ARROW_STROKE = 0.55;
/** Tinggi tengah panah di atas baseline = fraksi ukuran font (tengah x-height). */
export const NOTE_ARROW_RISE_FRAC = 0.34;
/** Lingkaran "circle one": goresan (pt) & padding (pt) — aturan C.2. */
export const CIRCLE_STROKE = 0.8;
export const CIRCLE_PADDING = 2;
/** Stack font layar (meniru metrik Helvetica-Bold yang dipakai ekspor). */
export const FILL_FONT_STACK = "'Helvetica Neue', Helvetica, Arial, sans-serif";

/**
 * Lebar glyph Helvetica-Bold (AFM Adobe, satuan /1000 em) untuk ASCII
 * 32–126 — sumber metrik TUNGGAL agar fit/auto-shrink layar = ekspor
 * (ekspor memakai StandardFonts.HelveticaBold dari AFM yang sama).
 * Tervalidasi otomatis terhadap pdf-lib pada uji (lihat tests).
 */
const HELVETICA_BOLD_WIDTHS: Record<number, number> = {
  32: 278, 33: 333, 34: 474, 35: 556, 36: 556, 37: 889, 38: 722, 39: 238,
  40: 333, 41: 333, 42: 389, 43: 584, 44: 278, 45: 333, 46: 278, 47: 278,
  48: 556, 49: 556, 50: 556, 51: 556, 52: 556, 53: 556, 54: 556, 55: 556,
  56: 556, 57: 556, 58: 333, 59: 333, 60: 584, 61: 584, 62: 584, 63: 611,
  64: 975, 65: 722, 66: 722, 67: 722, 68: 722, 69: 667, 70: 611, 71: 778,
  72: 722, 73: 556, 74: 611, 75: 722, 76: 611, 77: 833, 78: 722, 79: 778,
  80: 667, 81: 778, 82: 722, 83: 667, 84: 611, 85: 722, 86: 667, 87: 944,
  88: 667, 89: 667, 90: 611, 91: 333, 92: 278, 93: 333, 94: 584, 95: 556,
  96: 333, 97: 556, 98: 611, 99: 556, 100: 611, 101: 556, 102: 333, 103: 611,
  104: 611, 105: 278, 106: 278, 107: 556, 108: 278, 109: 889, 110: 611,
  111: 611, 112: 611, 113: 611, 114: 389, 115: 556, 116: 333, 117: 611,
  118: 556, 119: 778, 120: 556, 121: 556, 122: 500, 123: 389, 124: 280,
  125: 389, 126: 584,
  // WinAnsi tambahan yang dipakai isian worksheet (degree sign DMS).
  176: 400, // ° degree sign — Helvetica-Bold AFM
};

/** Lebar teks pada ukuran font tertentu (pt) — metrik Helvetica-Bold. */
export function helveticaBoldTextWidth(text: string, size: number): number {
  let units = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 63;
    units += HELVETICA_BOLD_WIDTHS[code] ?? 556;
  }
  return (units / 1000) * size;
}

/**
 * Lebar glyph Helvetica REGULER (AFM Adobe, satuan /1000 em) untuk ASCII
 * 32–126 + degree sign — sumber metrik catatan penjabaran B.7 gaya AusSAR
 * (teks lurus reguler, hasil pembulatan saja yang tebal). Ekspor memakai
 * StandardFonts.Helvetica dari AFM yang sama → layar = ekspor.
 */
const HELVETICA_REGULAR_WIDTHS: Record<number, number> = {
  32: 278, 33: 278, 34: 355, 35: 556, 36: 556, 37: 889, 38: 667, 39: 191,
  40: 333, 41: 333, 42: 389, 43: 584, 44: 278, 45: 333, 46: 278, 47: 278,
  48: 556, 49: 556, 50: 556, 51: 556, 52: 556, 53: 556, 54: 556, 55: 556,
  56: 556, 57: 556, 58: 278, 59: 278, 60: 584, 61: 584, 62: 584, 63: 556,
  64: 1015, 65: 667, 66: 667, 67: 722, 68: 722, 69: 667, 70: 611, 71: 778,
  72: 722, 73: 278, 74: 500, 75: 667, 76: 556, 77: 833, 78: 722, 79: 778,
  80: 667, 81: 778, 82: 722, 83: 667, 84: 611, 85: 722, 86: 667, 87: 944,
  88: 667, 89: 667, 90: 611, 91: 278, 92: 278, 93: 278, 94: 469, 95: 556,
  96: 333, 97: 556, 98: 556, 99: 500, 100: 556, 101: 556, 102: 278, 103: 556,
  104: 556, 105: 222, 106: 222, 107: 500, 108: 222, 109: 833, 110: 556,
  111: 556, 112: 556, 113: 556, 114: 333, 115: 500, 116: 278, 117: 556,
  118: 500, 119: 722, 120: 500, 121: 500, 122: 500, 123: 334, 124: 260,
  125: 334, 126: 584,
  // WinAnsi tambahan yang dipakai catatan (tanda bagi ÷ dan derajat °).
  176: 400, // ° degree sign — Helvetica AFM
  247: 584, // ÷ division sign — Helvetica AFM (WinAnsi 0xF7)
};

/** Lebar teks Helvetica REGULER pada ukuran tertentu (pt). */
export function helveticaTextWidth(text: string, size: number): number {
  let units = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 63;
    units += HELVETICA_REGULAR_WIDTHS[code] ?? 556;
  }
  return (units / 1000) * size;
}

/** Lebar satu segmen catatan pada ukuran tertentu — reguler atau tebal. */
export function noteSegmentWidth(
  text: string,
  bold: boolean,
  size: number,
): number {
  return bold ? helveticaBoldTextWidth(text, size) : helveticaTextWidth(text, size);
}

export interface FitFillResult {
  /** Ukuran font akhir (pt) — ≤ FILL_FONT_SIZE, ≥ FILL_FONT_MIN. */
  size: number;
  /** Lebar teks pada ukuran akhir (pt). */
  width: number;
  /** true bila muat dalam lebar tersedia pada ukuran akhir. */
  fits: boolean;
  /** true bila ukuran akhir < ukuran penuh (auto-shrink bekerja). */
  shrunk: boolean;
}

/**
 * Muat dalam kotak (aturan B.5): kecilkan bertahap FILL_FONT_STEP sampai
 * lebar teks ≤ maxW. Fase 1 turun sampai FILL_FONT_MIN (ukuran normal);
 * fase 2 (kalibrasi B5-rev) terus turun sampai FILL_FONT_ABS_MIN agar teks
 * PANJANG (nama sub-area/fasilitas) tetap tergambar tanpa dipotong —
 * fits=false hanya bila bahkan pada floor absolut masih tidak muat
 * (pemanggil menandai "perlu kalibrasi").
 */
export function fitFillText(text: string, maxW: number): FitFillResult {
  let size = FILL_FONT_SIZE;
  for (;;) {
    const width = helveticaBoldTextWidth(text, size);
    if (width <= maxW) {
      return { size, width, fits: true, shrunk: size < FILL_FONT_SIZE };
    }
    if (size - FILL_FONT_STEP < FILL_FONT_ABS_MIN) {
      return {
        size: FILL_FONT_ABS_MIN,
        width: helveticaBoldTextWidth(text, FILL_FONT_ABS_MIN),
        fits: false,
        shrunk: true,
      };
    }
    size = Math.round((size - FILL_FONT_STEP) * 100) / 100;
  }
}

/**
 * Lebar tersedia untuk isian pada segmen garis (pt): panjang kotak −
 * padding kiri − jarak satuan kanan (aturan B.5/B.6). Kotak TANPA satuan
 * tercetak (field.noUnit — mis. kolom interval) memakai margin 1 pt saja.
 */
export function fillMaxWidth(boxWidth: number, noUnit = false): number {
  return noUnit ? boxWidth - 1 : boxWidth - FILL_PAD_LEFT - FILL_UNIT_GAP;
}

export interface FillTextPlacement {
  /** Pusat horizontal isian = pusat segmen garis (pt). */
  cx: number;
  /** Baseline isian (pt) = garis + FILL_BASELINE_OFFSET. */
  baselineY: number;
}

/** Posisi teks isian pada kotak (aturan B.3/B.4) — pusat dari koordinat kotak.
 *  Bila lebar teks mendekati lebar kotak penuh (DMS ber-simbol), pusat digeser
 *  sekecil mungkin agar padding kiri ≥ FILL_PAD_LEFT dan margin kanan (sisi
 *  satuan) ≥ FILL_UNIT_GAP tetap terjaga — pergeseran maksimum ½ pt. */
export function fillTextPlacement(
  line: {
    x0: number;
    x1: number;
    y: number;
  },
  width = 0,
): FillTextPlacement {
  const center = (line.x0 + line.x1) / 2;
  const cx = Math.min(
    Math.max(center, line.x0 + FILL_PAD_LEFT + width / 2),
    line.x1 - FILL_UNIT_GAP - width / 2,
  );
  return {
    cx,
    baselineY: line.y + FILL_BASELINE_OFFSET,
  };
}

/**
 * Kotak <input> HTML (pt): teks dipusatkan vertikal sehingga baseline
 * visual ≈ baseline isian; tinggi 1.4em agar caret & hit-area nyaman
 * tanpa menyentuh garis maupun baris label di atasnya.
 */
export function fillInputBoxPt(
  line: { x0: number; x1: number; y: number },
  size: number,
): { leftPt: number; topPt: number; widthPt: number; heightPt: number } {
  const heightPt = size * 1.4;
  const centerY = line.y + FILL_BASELINE_OFFSET + size * 0.35;
  return {
    leftPt: line.x0,
    topPt: centerY - heightPt / 2,
    widthPt: line.x1 - line.x0,
    heightPt,
  };
}

/**
 * Konversi kotak input (koordinat y-NAIK) → px CSS (y-TURUN, origin atas)
 * — SATU tempat untuk flip vertikal agar input selalu tepat di garisnya
 * (regresi R2-2: lupa flip membuat isian jatuh beberapa baris di atas).
 */
export function fillInputBoxCss(
  pageH: number,
  box: { leftPt: number; topPt: number; widthPt: number; heightPt: number },
  scale: number,
): { left: number; top: number; width: number; height: number } {
  return {
    left: box.leftPt * scale,
    top: (pageH - box.topPt - box.heightPt) * scale,
    width: box.widthPt * scale,
    height: box.heightPt * scale,
  };
}

/** Lingkaran elips pada kotak huruf tercetak (pt) — padding CIRCLE_PADDING. */
export function circleGeometry(box: {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}): { cx: number; cy: number; rx: number; ry: number } {
  return {
    cx: (box.x0 + box.x1) / 2,
    cy: (box.y0 + box.y1) / 2,
    rx: (box.x1 - box.x0) / 2 + CIRCLE_PADDING,
    ry: (box.y1 - box.y0) / 2 + CIRCLE_PADDING,
  };
}

/**
 * Skala "Fit lebar" (aturan A.2): lebar kontainer px ÷ lebar halaman pt.
 * 0 berarti belum terukur (kontainer ≤ 40 px).
 */
export function fitScale(containerWidth: number, pageWidthPt: number): number {
  return containerWidth > 40 ? containerWidth / pageWidthPt : 0;
}

/** Hex → rgb tuple (0..1) — tipe Color pdf-lib. */
export function hexToRgb(hex: string): [number, number, number] {
  const v = hex.replace('#', '');
  return [
    parseInt(v.slice(0, 2), 16) / 255,
    parseInt(v.slice(2, 4), 16) / 255,
    parseInt(v.slice(4, 6), 16) / 255,
  ];
}

/** Rasio kontras WCAG terhadap putih (validasi warna turunan ≥ 4.5 — B.7). */
export function contrastOnWhite(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  const lin = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const l = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return 1.05 / (l + 0.05);
}
