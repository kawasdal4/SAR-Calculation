/**
 * OVERLAY LEMBAR EST TEMPLATE ASLI (PDF) — PROFIL IAMSAR.
 *
 * Permintaan operator: worksheet Alokasi Aset tampil SEPERTI TAB LAIN —
 * halaman template ASLI (Formula_IAMSAR_AIR.pdf / Formula_IAMSAR_MAr.pdf,
 * cetak sheet "EST Air"/"EST Mar" Formula_IAMSAR.xlsx) digambar utuh via
 * pdf.js dan NILAI di-OVERLAY pada kotak isian lembar (pola
 * IamsarOriginalFormSheet). 1 worksheet = 1 SRU (lembar mengikuti SRU aktif
 * pada bar pilih lembar).
 *
 * Geometri & PENEMPATAN NILAI mengikuti CONTOH PENGISIAN operator (1.pdf
 * lembar EST Air "Heli HR-3604", 2.pdf lembar EST Mar "KN Drupada" —
 * diukur per kata lalu dikonversi ke pt template):
 *  - Operand rumus (S go, V, 15%/10%, E pada baris OSE, Tr Go pada Total
 *    Transit) RATA TENGAH pada kotaknya;
 *  - Hasil (sebelum satuan 'Mins'/'Kts'/'Nm'/'Hrs' dan komponen TSF)
 *    RATA KANAN berakhir ±3 pt sebelum token tercetak — x1 = tepat ujung
 *    nilai contoh (dan selalu < token template berikutnya, tanpa tabrakan);
 *  - Teks (SRU NAME, CAPTAIN/PIC, NOTES) RATA KIRI mulai x0 contoh;
 *  - Menit/jarak/speed dibulatkan INTEGER (tampilan Excel 0 desimal —
 *    contoh: 68+10,2+45+30 tampil "153"); OSE jam 4 desimal dengan koma
 *    (contoh: "1,5" & "-0,5533").
 * UKURAN FONT SERAGAM (permintaan operator "ikuti besar font yang terkecil"):
 * seluruh nilai & teks overlay memakai SATU ukuran EST_OVERLAY_FONT_SIZE
 * (9 pt — ukuran isian teks terkecil sebelumnya; nilai angka tidak lagi
 * 11,5 pt). Baris NOTES panjang DIBUNGKUS ke baris-baris template (tanpa
 * potong kata) sehingga tidak ada lagi baris yang mengecil ekstrem.
 * Angka '0' bawaan template lembar EST Mar (J11/J12 =V, D20 =E, H21 =E)
 * di-MASK kotak putih kecil hanya saat nilai overlay digambar — tanpa itu
 * teks berbayang dua.
 *
 * Warna & metrik font mengikuti styleGuide (SATU SUMBER layar):
 * FILL_COLOR = isian operator, FILL_COLOR_DERIVED = hasil perhitungan.
 */

import { type SruAssetInput } from '@/lib/sar/assetAllocation';
import { type IamsarAssetCalculation } from './assetAllocation';
import { helveticaBoldTextWidth } from './forms/styleGuide';

/** PDF halaman asli lembar EST (runtime, pola dokumen R2). */
export const EST_AIR_PDF_PATH = '/templates/iamsar/Formula_IAMSAR_AIR.pdf';
export const EST_MAR_PDF_PATH = '/templates/iamsar/Formula_IAMSAR_MAr.pdf';

/** Ukuran halaman lembar EST (letter — sama kedua domain). */
export const EST_SHEET_PAGE = { w: 612, h: 792 } as const;

/** Penataan nilai pada kotak — mengikuti contoh pengisian operator. */
export type EstOverlayAlign = 'left' | 'center' | 'right';

/** Satu kotak isian overlay pada halaman asli (pt, y-NAIK). */
export interface EstOverlayBox {
  id: string;
  x0: number;
  /** Untuk 'right' = tepat ujung kanan nilai (bukan tepi kotak visual). */
  x1: number;
  /** Baseline isian (pt dari dasar halaman) — dasar glyph token template. */
  baseline: number;
  align: EstOverlayAlign;
}

/** Kotak '0' bawaan template yang di-mask putih saat nilai overlay digambar. */
export interface EstOverlayMask {
  x0: number;
  x1: number;
  /** Baseline glyph '0' yang ditutup (pt, y-NAIK). */
  baseline: number;
}

/** Item overlay siap gambar (teks maupun kotak kosong untuk hover). */
export interface EstOverlayItem {
  id: string;
  box: EstOverlayBox;
  /** Teks overlay; null = belum ada nilai (kotak dibiarkan kosong). */
  text: string | null;
  /** 'fill' = isian operator (biru tua), 'derived' = hasil hitung (indigo). */
  color: 'fill' | 'derived';
  /** Penjelasan asal nilai (tooltip hover). */
  note: string;
  /** Mask '0' template — digambar hanya bila text != null. */
  mask?: EstOverlayMask;
  /**
   * Ukuran font item ini (pt) — SELALU sama untuk semua item terisi satu
   * lembar (ukuran global terkecil hasil algoritma seragam; lihat
   * buildEstSheetOverlayItems).
   */
  fontSize?: number;
}

/** Jenis mesin alut udara (paritas engine EST — lihat estWorksheet.ts). */
type EstEngine = 'piston' | 'turbine' | 'helicopter' | undefined;

function engineOf(asset: SruAssetInput): EstEngine {
  return asset.type === 'helicopter' ? 'helicopter' : asset.airEngineType;
}

/**
 * Format angka overlay — tampilan Excel template (contoh operator):
 * default 0 desimal (dibulatkan), OSE jam 4 desimal; pemisah desimal KOMA
 * ("1,5", "-0,5533"), nol desimal dibuang.
 */
function nfmt(value: number, digits = 0): string {
  return Number(value.toFixed(digits)).toString().replace('.', ',');
}

/**
 * Ukuran font overlay — ALGORITMA SERAGAM (permintaan operator):
 *  1. FIT tiap kotak isian: teks mulai dari batas atas yang sama
 *     (EST_OVERLAY_FONT_MAX), mengecil sampai muat pada kotaknya — posisi
 *     rata tengah/kanan/kiri dipertahankan dan teks tidak keluar batas.
 *  2. PILIH ukuran TERKECIL dari semua kotak terisi (termasuk ukuran yang
 *     membuat seluruh baris NOTES habis dibungkus pada baris template).
 *  3. SERAGAMKAN: SEMUA item dirender pada ukuran terkecil itu — tidak ada
 *     lagi campuran besar-kecil pada satu lembar.
 */
export const EST_OVERLAY_FONT_MAX = 11.5;
export const EST_OVERLAY_FONT_MIN = 4.5;

/**
 * Ukuran muat SATU kotak: ukuran terbesar ≤ EST_OVERLAY_FONT_MAX yang membuat
 * teks muat pada lebar kotak (mengecil proporsional bila perlu, min
 * EST_OVERLAY_FONT_MIN — tanpa potong teks, aturan B.5).
 */
function fitBoxSize(text: string, boxWidth: number): number {
  const widthAtMax = helveticaBoldTextWidth(text, EST_OVERLAY_FONT_MAX);
  if (widthAtMax <= boxWidth) return EST_OVERLAY_FONT_MAX;
  return Math.max(EST_OVERLAY_FONT_MIN, (EST_OVERLAY_FONT_MAX * boxWidth) / widthAtMax);
}

// ============================================================================
// GEOMETRI LEMBAR EST AIR (Formula_IAMSAR_AIR.pdf — 612×792 pt)
// Kotak & alignment = contoh 1.pdf ("Heli HR-3604", E=120, TSF=153, OSE=-33).
// ============================================================================

const AIR = {
  sruName: { id: 'air-sru-name', x0: 228, x1: 346.7, baseline: 683.1, align: 'left' },
  pic: { id: 'air-pic', x0: 433, x1: 531, baseline: 683.7, align: 'left' },
  eMins: { id: 'air-e', x0: 226, x1: 260, baseline: 672.2, align: 'right' },
  vTas: { id: 'air-vtas', x0: 226, x1: 260, baseline: 661.3, align: 'right' },
  vSearch: { id: 'air-vsearch', x0: 226, x1: 260, baseline: 650.4, align: 'right' },
  trGo: {
    sGo: { id: 'air-sgo', x0: 313.5, x1: 349.7, baseline: 610.4, align: 'center' },
    v: { id: 'air-trgo-v', x0: 354, x1: 399.1, baseline: 610.4, align: 'center' },
    mins: { id: 'air-trgo-mins', x0: 440, x1: 472, baseline: 610.4, align: 'right' },
  },
  trBack: {
    sBack: { id: 'air-sback', x0: 313.5, x1: 349.7, baseline: 594, align: 'center' },
    v: { id: 'air-trback-v', x0: 354, x1: 399.1, baseline: 594, align: 'center' },
    mins: { id: 'air-trback-mins', x0: 440, x1: 472, baseline: 594, align: 'right' },
  },
  totalTr: {
    go: { id: 'air-tt-go', x0: 313.5, x1: 392, baseline: 577.5, align: 'right' },
    back: { id: 'air-tt-back', x0: 404, x1: 470, baseline: 577.5, align: 'right' },
    total: { id: 'air-tt-total', x0: 494, x1: 527, baseline: 577.5, align: 'right' },
  },
  piston: {
    pct: { id: 'air-piston-pct', x0: 313.5, x1: 349.7, baseline: 551.7, align: 'center' },
    totalTr: { id: 'air-piston-tt', x0: 354.3, x1: 392, baseline: 551.7, align: 'right' },
    product: { id: 'air-piston-product', x0: 440, x1: 470, baseline: 551.7, align: 'right' },
  },
  turbin: {
    pct: { id: 'air-turbin-pct', x0: 313.5, x1: 349.7, baseline: 535.3, align: 'center' },
    totalTr: { id: 'air-turbin-tt', x0: 354.3, x1: 392, baseline: 535.3, align: 'right' },
    product: { id: 'air-turbin-product', x0: 440, x1: 470, baseline: 535.3, align: 'right' },
  },
  variable: { result: { id: 'air-variable', x0: 494, x1: 527, baseline: 518.8, align: 'right' } },
  reserveRows: {
    piston: { id: 'air-res-piston', x0: 440, x1: 472, baseline: 493, align: 'right' },
    turbin: { id: 'air-res-turbin', x0: 440, x1: 472, baseline: 476.6, align: 'right' },
    heli: { id: 'air-res-heli', x0: 440, x1: 472, baseline: 460.2, align: 'right' },
  },
  reserve: { result: { id: 'air-reserve', x0: 494, x1: 530, baseline: 443.7, align: 'right' } },
  tafRows: {
    cerah: { id: 'air-taf-cerah', x0: 440, x1: 472, baseline: 417.9, align: 'right' },
    inter: { id: 'air-taf-inter', x0: 440, x1: 472, baseline: 401.5, align: 'right' },
    tempo: { id: 'air-taf-tempo', x0: 440, x1: 472, baseline: 385, align: 'right' },
  },
  taf: { result: { id: 'air-taf', x0: 494, x1: 530, baseline: 368.6, align: 'right' } },
  tsf: {
    totalTr: { id: 'air-tsf-tt', x0: 226, x1: 258, baseline: 343.4, align: 'right' },
    variable: { id: 'air-tsf-variable', x0: 269.5, x1: 302, baseline: 343.4, align: 'right' },
    reserve: { id: 'air-tsf-reserve', x0: 313.3, x1: 336, baseline: 343.4, align: 'right' },
    taf: { id: 'air-tsf-taf', x0: 354.5, x1: 382, baseline: 343.4, align: 'right' },
    result: { id: 'air-tsf', x0: 493.8, x1: 527, baseline: 343.4, align: 'right' },
  },
  bE: { id: 'air-be', x0: 226, x1: 260, baseline: 300.1, align: 'right' },
  ose: {
    e: { id: 'air-ose-e', x0: 313.3, x1: 350, baseline: 280, align: 'center' },
    // x1 386 < '-' tercetak (389.3) — nilai tidak menabrak token template.
    tsf: { id: 'air-ose-tsf', x0: 354.3, x1: 386, baseline: 280, align: 'right' },
    result: { id: 'air-ose', x0: 440, x1: 527, baseline: 280, align: 'right' },
  },
  hrs: { result: { id: 'air-ose-hrs', x0: 440, x1: 530, baseline: 258.9, align: 'right' } },
  notes: { x0: 229, x1: 551, lines: [214.7, 198.2, 181.8, 165.3] },
} as const;

// ============================================================================
// GEOMETRI LEMBAR EST MAR (Formula_IAMSAR_MAr.pdf — 612×792 pt)
// Kotak & alignment = contoh 2.pdf ("KN Drupada", E=600, V=20, TSF=510, OSE=90).
// ============================================================================

const MAR = {
  sruName: { id: 'mar-sru-name', x0: 228, x1: 341.2, baseline: 688.5, align: 'left' },
  pic: { id: 'mar-pic', x0: 428, x1: 532.4, baseline: 689.1, align: 'left' },
  eMins: { id: 'mar-e', x0: 226.7, x1: 259, baseline: 677.6, align: 'right' },
  v: { id: 'mar-v', x0: 226.7, x1: 259, baseline: 666.7, align: 'right' },
  vSearch: { id: 'mar-vsearch', x0: 226.7, x1: 259, baseline: 655.7, align: 'right' },
  spacing: { id: 'mar-s', x0: 427.1, x1: 469, baseline: 656.3, align: 'right' },
  trGo: {
    sGo: { id: 'mar-sgo', x0: 312, x1: 344.1, baseline: 615.8, align: 'center' },
    v: { id: 'mar-trgo-v', x0: 349, x1: 393.5, baseline: 615.8, align: 'center' },
    mins: { id: 'mar-trgo-mins', x0: 434.5, x1: 468, baseline: 615.8, align: 'right' },
  },
  trBack: {
    sBack: { id: 'mar-sback', x0: 312, x1: 344.1, baseline: 599.4, align: 'center' },
    v: { id: 'mar-trback-v', x0: 349, x1: 393.5, baseline: 599.4, align: 'center' },
    mins: { id: 'mar-trback-mins', x0: 434.5, x1: 468, baseline: 599.4, align: 'right' },
  },
  totalTr: {
    go: { id: 'mar-tt-go', x0: 312, x1: 393.1, baseline: 582.9, align: 'center' },
    back: { id: 'mar-tt-back', x0: 398.4, x1: 442, baseline: 582.9, align: 'right' },
    total: { id: 'mar-tt-total', x0: 489.8, x1: 531, baseline: 582.9, align: 'right' },
  },
  tsf: { result: { id: 'mar-tsf', x0: 489.8, x1: 531, baseline: 557.1, align: 'right' } },
  bE: { id: 'mar-be', x0: 226, x1: 259, baseline: 514.4, align: 'right' },
  ose: {
    e: { id: 'mar-ose-e', x0: 312, x1: 344.5, baseline: 494.4, align: 'center' },
    // x1 378 = ujung nilai contoh; '=' tercetak (429.6) aman.
    tsf: { id: 'mar-ose-tsf', x0: 348.5, x1: 378, baseline: 494.4, align: 'right' },
    result: { id: 'mar-ose', x0: 434.5, x1: 531, baseline: 494.4, align: 'right' },
  },
  hrs: { result: { id: 'mar-ose-hrs', x0: 434.5, x1: 531, baseline: 473.2, align: 'right' } },
  notes: { x0: 228, x1: 552, lines: [438.8, 422.4, 405.9, 389.5] },
} as const;

/** Mask '0' bawaan template EST Mar (J11/J12 =V, D20 =E, H21 =E). */
const MAR_MASKS = {
  trGoV: { x0: 367.4, x1: 374.8, baseline: 615.8 },
  trBackV: { x0: 367.4, x1: 374.8, baseline: 599.4 },
  bE: { x0: 252.9, x1: 260.3, baseline: 514.4 },
  oseE: { x0: 324.2, x1: 331.6, baseline: 494.4 },
} as const;

/** Konteks nilai lembar EST untuk satu SRU (bisa belum lengkap). */
export interface EstSheetValueContext {
  asset: SruAssetInput;
  result?: IamsarAssetCalculation;
}

function item(
  box: EstOverlayBox,
  text: string | null,
  color: 'fill' | 'derived',
  note: string,
  mask?: EstOverlayMask,
): EstOverlayItem {
  return { id: box.id, box, text, color, note, mask };
}

/**
 * Bungkus SATU baris NOTES logis menjadi potongan yang muat pada lebar
 * kotak pada ukuran font `size` — pemenggalan di spasi (tanpa potong kata);
 * kata tunggal yang lebih lebar dari kotak dipotong per karakter (kasus
 * langka).
 */
function wrapNoteLine(text: string, maxW: number, size: number): string[] {
  if (helveticaBoldTextWidth(text, size) <= maxW) return [text];
  const lines: string[] = [];
  let cur = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const cand = cur === '' ? word : `${cur} ${word}`;
    if (helveticaBoldTextWidth(cand, size) <= maxW) {
      cur = cand;
      continue;
    }
    if (cur !== '') lines.push(cur);
    if (helveticaBoldTextWidth(word, size) <= maxW) {
      cur = word;
    } else {
      // Kata tunggal melebihi lebar kotak — potong per karakter.
      let piece = '';
      for (const ch of word) {
        if (piece !== '' && helveticaBoldTextWidth(piece + ch, size) > maxW) {
          lines.push(piece);
          piece = ch;
        } else {
          piece += ch;
        }
      }
      cur = piece;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

/**
 * Ukuran NOTES: ukuran terbesar ≤ batas atas yang membuat SEMUA baris NOTES
 * logis habis dibungkus ≤ jumlah baris template pada lebar kotak. Ikut
 * menentukan ukuran global lembar (langkah 2 algoritma seragam).
 */
function noteFitSize(notes: readonly string[], maxW: number, lineCount: number): number {
  if (notes.length === 0) return EST_OVERLAY_FONT_MAX;
  for (let s = EST_OVERLAY_FONT_MAX; s >= EST_OVERLAY_FONT_MIN; s -= 0.25) {
    const chunks = notes.flatMap((line) => wrapNoteLine(line, maxW, s));
    if (chunks.length <= lineCount) return s;
  }
  return EST_OVERLAY_FONT_MIN;
}

function noteItems(
  domain: 'air' | 'mar',
  geo: { x0: number; x1: number; lines: readonly number[] },
  notes: readonly string[],
  size: number,
): EstOverlayItem[] {
  const maxW = geo.x1 - geo.x0;
  // Baris NOTES logis dibungkus pada UKURAN GLOBAL lembar — jumlah baris
  // template terbatas (ukuran global ≤ noteFitSize → pasti muat).
  const wrapped = notes.flatMap((line) => wrapNoteLine(line, maxW, size));
  return wrapped.slice(0, geo.lines.length).map((line, i) => ({
    id: `${domain}-note-${i}`,
    box: {
      id: `${domain}-note-${i}`,
      x0: geo.x0,
      x1: geo.x1,
      baseline: geo.lines[i],
      align: 'left' as const,
    },
    text: line,
    color: 'fill' as const,
    note: `Baris NOTES ${i + 1} — penilaian lembar EST (mampu/tidak menyapu area)`,
    fontSize: size,
  }));
}

/**
 * Item NILAI lembar EST AIR (tanpa baris NOTES — NOTES dirakit
 * buildEstSheetOverlayItems pada ukuran global lembar). Nilai dari data
 * lembar (input operator) dan hasil engine (IamsarAssetCalculation — engine
 * sama dengan rekapitulasi & ekspor Excel EST). Kotak baris yang TIDAK
 * dipilih (mesin/reserve/TAF lain) dibiarkan kosong — paritas patch Excel
 * buildEstAirSheetPatches (baris tidak aktif tidak diisi).
 */
function buildEstAirValueItems({ asset, result }: EstSheetValueContext): EstOverlayItem[] {
  const engine = engineOf(asset);
  const r = result;
  const name = asset.name.trim();
  const pic = (asset.pic ?? '').trim();
  const vTas = asset.transitSpeedKts > 0 ? nfmt(asset.transitSpeedKts) : null;
  const vSearch = asset.searchSpeedKts > 0 ? nfmt(asset.searchSpeedKts) : null;
  const eMins = asset.enduranceHours > 0 ? nfmt(asset.enduranceHours * 60) : null;
  const trGoMins = r && r.transitGoHours > 0 ? nfmt(r.transitGoHours * 60) : null;
  const trBackMins = r && r.transitBackHours > 0 ? nfmt(r.transitBackHours * 60) : null;
  const totalTrMins = r && r.totalTransitHours > 0 ? nfmt(r.totalTransitHours * 60) : null;

  return [
    item(AIR.sruName, name || null, 'fill', 'SRU NAME — nama aset/callsign lembar ini'),
    item(AIR.pic, pic || null, 'fill', 'CAPTAIN / PIC — nama kapten/pilot bila disebut'),
    item(AIR.eMins, eMins, 'fill', 'ENDURANCE (E) — ketahanan alut (menit, dari jam endurance)'),
    item(AIR.vTas, vTas, 'fill', 'SPEED (V TAS) — kecepatan transit (kts)'),
    item(AIR.vSearch, vSearch, 'fill', 'SEARCH SPEED (V search) — kecepatan cari (kts)'),
    item(AIR.trGo.sGo, r && r.transitGoDistanceNm > 0 ? nfmt(r.transitGoDistanceNm) : null, 'derived', 'S go — jarak peta pangkalan → CSP (1 menit peta = 1 NM)'),
    item(AIR.trGo.v, vTas, 'fill', 'V TAS — kecepatan transit (kts)'),
    item(AIR.trGo.mins, trGoMins, 'derived', 'Tr Go = S go / V TAS × 60 (menit)'),
    item(AIR.trBack.sBack, r && r.transitBackDistanceNm > 0 ? nfmt(r.transitBackDistanceNm) : null, 'derived', 'S back — jarak peta Exit Point → pangkalan (1 menit peta = 1 NM)'),
    item(AIR.trBack.v, vTas, 'fill', 'V TAS — kecepatan transit (kts)'),
    item(AIR.trBack.mins, trBackMins, 'derived', 'Tr Back = S back / V TAS × 60 (menit)'),
    item(AIR.totalTr.go, trGoMins, 'derived', 'Tr Go (menit) — komponen Total Transit'),
    item(AIR.totalTr.back, trBackMins, 'derived', 'Tr Back (menit) — komponen Total Transit'),
    item(AIR.totalTr.total, totalTrMins, 'derived', 'Total Transit (Total Tr) = Tr Go + Tr Back (menit)'),
    // Baris mesin — hanya baris mesin TERPILIH yang diisi (paritas Excel;
    // contoh operator: Piston (15%) = 15% x Total Tr = 15% x 68 = 10 Mins).
    item(AIR.piston.pct, engine === 'piston' ? '15%' : null, 'fill', 'Faktor variable transit piston 15%'),
    item(AIR.piston.totalTr, engine === 'piston' ? totalTrMins : null, 'derived', 'Total Tr — operand variable transit piston'),
    item(AIR.piston.product, engine === 'piston' && r?.variableTransitMinutes != null ? nfmt(r.variableTransitMinutes) : null, 'derived', 'Variable transit piston = 15% × Total Tr (menit)'),
    item(AIR.turbin.pct, engine === 'turbine' || engine === 'helicopter' ? '10%' : null, 'fill', 'Faktor variable transit turbin/helikopter 10%'),
    item(AIR.turbin.totalTr, engine === 'turbine' || engine === 'helicopter' ? totalTrMins : null, 'derived', 'Total Tr — operand variable transit turbin/helikopter'),
    item(AIR.turbin.product, (engine === 'turbine' || engine === 'helicopter') && r?.variableTransitMinutes != null ? nfmt(r.variableTransitMinutes) : null, 'derived', 'Variable transit turbin/helikopter = 10% × Total Tr (menit)'),
    item(AIR.variable.result, r?.variableTransitMinutes != null ? nfmt(r.variableTransitMinutes) : null, 'derived', '2. Variable Transit — baris mesin terpilih (menit)'),
    item(AIR.reserveRows.piston, engine === 'piston' ? '45' : null, 'fill', "Reserve piston 45' (konstanta lembar EST)"),
    item(AIR.reserveRows.turbin, engine === 'turbine' ? '30' : null, 'fill', "Reserve turbin 30' (konstanta lembar EST)"),
    item(AIR.reserveRows.heli, engine === 'helicopter' ? '30' : null, 'fill', "Reserve helikopter 30' (konstanta lembar EST)"),
    item(AIR.reserve.result, r?.reserveMinutes != null ? nfmt(r.reserveMinutes) : null, 'derived', '3. Reserve — baris mesin terpilih (menit)'),
    item(AIR.tafRows.cerah, asset.tafCondition === 'cerah' ? '0' : null, 'fill', "TAF Cerah 0' (konstanta lembar EST)"),
    item(AIR.tafRows.inter, asset.tafCondition === 'inter' ? '30' : null, 'fill', "TAF Inter 30' (konstanta lembar EST)"),
    item(AIR.tafRows.tempo, asset.tafCondition === 'tempo' ? '60' : null, 'fill', "TAF Tempo 60' (konstanta lembar EST)"),
    item(AIR.taf.result, r?.tafMinutes != null ? nfmt(r.tafMinutes) : null, 'derived', '4. TAF — kondisi terpilih (menit)'),
    item(AIR.tsf.totalTr, totalTrMins, 'derived', 'Komponen TSF: Total Tr (1)'),
    item(AIR.tsf.variable, r?.variableTransitMinutes != null ? nfmt(r.variableTransitMinutes) : null, 'derived', 'Komponen TSF: Variable Transit (2)'),
    item(AIR.tsf.reserve, r?.reserveMinutes != null ? nfmt(r.reserveMinutes) : null, 'derived', 'Komponen TSF: Reserve (3)'),
    item(AIR.tsf.taf, r?.tafMinutes != null ? nfmt(r.tafMinutes) : null, 'derived', 'Komponen TSF: TAF (4)'),
    item(AIR.tsf.result, r?.tsfMinutes != null ? nfmt(r.tsfMinutes) : null, 'derived', 'TOTAL SAFETY FUEL (TSF) = 1+2+3+4 (menit)'),
    item(AIR.bE, eMins, 'fill', 'Endurance (E) — mirror input header (menit)'),
    item(AIR.ose.e, eMins, 'fill', 'E — ketahanan alut (menit)'),
    item(AIR.ose.tsf, r?.tsfMinutes != null ? nfmt(r.tsfMinutes) : null, 'derived', 'TSF — Total Safety Fuel (menit)'),
    item(AIR.ose.result, r?.oseMinutes != null ? nfmt(r.oseMinutes) : null, 'derived', 'On Scene Endurance (OSE) = E − TSF (menit)'),
    item(AIR.hrs.result, r?.oseHours != null ? nfmt(r.oseHours, 4) : null, 'derived', 'OSE dalam jam = OSE / 60'),
  ];
}

/**
 * Item NILAI lembar EST MAR (tanpa baris NOTES) — TSF = Tr Go + Tr Back
 * (tanpa variable/reserve/TAF); celah komposisi TSF dibiarkan kosong
 * mengikuti contoh operator; mask '0' bawaan template ditutup saat nilai ada.
 */
function buildEstMarValueItems({ asset, result }: EstSheetValueContext): EstOverlayItem[] {
  const r = result;
  const name = asset.name.trim();
  const pic = (asset.pic ?? '').trim();
  const v = asset.transitSpeedKts > 0 ? nfmt(asset.transitSpeedKts) : null;
  const vSearch = asset.searchSpeedKts > 0 ? nfmt(asset.searchSpeedKts) : null;
  const eMins = asset.enduranceHours > 0 ? nfmt(asset.enduranceHours * 60) : null;
  const spacing = asset.sweepWidthNm > 0 ? nfmt(asset.sweepWidthNm) : null;
  const trGoMins = r && r.transitGoHours > 0 ? nfmt(r.transitGoHours * 60) : null;
  const trBackMins = r && r.transitBackHours > 0 ? nfmt(r.transitBackHours * 60) : null;
  const totalTrMins = r && r.totalTransitHours > 0 ? nfmt(r.totalTransitHours * 60) : null;

  return [
    item(MAR.sruName, name || null, 'fill', 'SRU NAME — nama aset/callsign lembar ini'),
    item(MAR.pic, pic || null, 'fill', 'CAPTAIN / PIC — nama kapten bila disebut'),
    item(MAR.eMins, eMins, 'fill', 'ENDURANCE (E) — ketahanan alut (menit, dari jam endurance)'),
    item(MAR.v, v, 'fill', 'SPEED (V) — kecepatan transit (kts)'),
    item(MAR.vSearch, vSearch, 'fill', 'SEARCH SPEED (V search) — kecepatan cari (kts)'),
    item(MAR.spacing, spacing, 'fill', 'SPACING (S) — track spacing (NM)'),
    item(MAR.trGo.sGo, r && r.transitGoDistanceNm > 0 ? nfmt(r.transitGoDistanceNm) : null, 'derived', 'S go — jarak peta pangkalan → CSP (1 menit peta = 1 NM)'),
    item(MAR.trGo.v, v, 'fill', 'V — kecepatan transit (kts)', MAR_MASKS.trGoV),
    item(MAR.trGo.mins, trGoMins, 'derived', 'Tr Go = S go / V × 60 (menit)'),
    item(MAR.trBack.sBack, r && r.transitBackDistanceNm > 0 ? nfmt(r.transitBackDistanceNm) : null, 'derived', 'S back — jarak peta Exit Point → pangkalan (1 menit peta = 1 NM)'),
    item(MAR.trBack.v, v, 'fill', 'V — kecepatan transit (kts)', MAR_MASKS.trBackV),
    item(MAR.trBack.mins, trBackMins, 'derived', 'Tr Back = S back / V × 60 (menit)'),
    item(MAR.totalTr.go, trGoMins, 'derived', 'Tr Go (menit) — komponen Total Transit'),
    item(MAR.totalTr.back, trBackMins, 'derived', 'Tr Back (menit) — komponen Total Transit'),
    item(MAR.totalTr.total, totalTrMins, 'derived', 'Total Transit (Total Tr) = Tr Go + Tr Back (menit)'),
    item(MAR.tsf.result, r?.tsfMinutes != null ? nfmt(r.tsfMinutes) : null, 'derived', 'TOTAL SAFETY FUEL (TSF) = Tr Go + Tr Back (menit)'),
    item(MAR.bE, eMins, 'fill', 'Endurance (E) — mirror input header (menit)', MAR_MASKS.bE),
    item(MAR.ose.e, eMins, 'fill', 'E — ketahanan alut (menit)', MAR_MASKS.oseE),
    item(MAR.ose.tsf, r?.tsfMinutes != null ? nfmt(r.tsfMinutes) : null, 'derived', 'TSF — Total Safety Fuel (menit)'),
    item(MAR.ose.result, r?.oseMinutes != null ? nfmt(r.oseMinutes) : null, 'derived', 'On Scene Endurance (OSE) = E − TSF (menit)'),
    item(MAR.hrs.result, r?.oseHours != null ? nfmt(r.oseHours, 4) : null, 'derived', 'OSE dalam jam = OSE / 60'),
  ];
}

/**
 * Bangun SELURUH item overlay satu lembar EST dengan UKURAN FONT SERAGAM
 * (permintaan operator — algoritma:
 *  1. fit tiap kotak isian pada kotaknya masing-masing: teks mulai dari
 *     batas atas yang sama, mengecil sampai muat — posisi rata tengah/
 *     kanan/kiri dipertahankan, tidak keluar batas kotak;
 *  2. pilih ukuran TERKECIL di antara semua kotak terisi + ukuran yang
 *     membuat seluruh baris NOTES habis dibungkus pada baris template;
 *  3. seragamkan: SEMUA item dirender pada ukuran terkecil itu).
 */
export function buildEstSheetOverlayItems(
  domain: 'udara' | 'laut',
  ctx: EstSheetValueContext,
): EstOverlayItem[] {
  const isAir = domain === 'udara';
  const values = isAir ? buildEstAirValueItems(ctx) : buildEstMarValueItems(ctx);
  const notesGeo = isAir ? AIR.notes : MAR.notes;
  const notes = ctx.result?.notes ?? [];

  // Langkah 1+2 — ukuran global = terkecil dari fit semua kotak terisi & fit NOTES.
  let size = EST_OVERLAY_FONT_MAX;
  for (const it of values) {
    if (it.text === null) continue;
    size = Math.min(size, fitBoxSize(it.text, it.box.x1 - it.box.x0));
  }
  size = Math.min(size, noteFitSize(notes, notesGeo.x1 - notesGeo.x0, notesGeo.lines.length));
  // Kuantisasi ke bawah 0,25 pt — stabil antar-render & tetap muat.
  size = Math.max(EST_OVERLAY_FONT_MIN, Math.floor(size * 4) / 4);

  // Langkah 3 — semua item memakai ukuran global yang sama.
  return [
    ...values.map((it) => ({ ...it, fontSize: it.text !== null ? size : undefined })),
    ...noteItems(isAir ? 'air' : 'mar', notesGeo, notes, size),
  ];
}
