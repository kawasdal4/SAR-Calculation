/**
 * EKSPOR/CETAK LEMBAR EST TERISI — halaman ASLI Formula_IAMSAR_AIR/MAR.pdf
 * + nilai overlay (engine yang sama dengan layar: buildEstSheetOverlayItems).
 *
 * pdf-lib menyalin halaman 1 lembar EST asli (vektor) lalu menggambar nilai
 * pada koordinat pt yang SAMA dengan layar (satu sumber geometri: kotak/align/
 * baseline/mask dari estSheetOverlay.ts). Fungsi murni bytes-in/bytes-out —
 * dipakai tombol "Cetak PDF" (print preview = PDF ini saja) dan "Unduh PDF"
 * pada worksheet Alokasi Aset (permintaan operator: hasil cetak/ekspor =
 * worksheet asli + overlay, tanpa hal lain).
 */
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { EstOverlayItem } from './estSheetOverlay';
import { FILL_COLOR, FILL_COLOR_DERIVED, helveticaBoldTextWidth, hexToRgb } from './forms/styleGuide';

export interface EstExportOptions {
  /** Indeks halaman sumber dalam PDF lembar (default 0 — EST = 1 halaman). */
  sourceIndex?: number;
}

export interface EstExportResult {
  bytes: Uint8Array;
  /** Jumlah item teks yang benar-benar digambar. */
  drawn: number;
  /** Jumlah mask '0' template yang ditutup putih. */
  masked: number;
}

/**
 * Salin halaman lembar EST asli lalu timpa nilai overlay di atasnya.
 * Geometri pt identik layar (viewBox SVG layar = pt PDF):
 *  - teks: Helvetica-Bold, ukuran seragam `fontSize` builder, align
 *    left/center/right pada kotak (x0/x1/pusat), baseline = pt y-NAIK;
 *  - mask '0': kotak putih menutup glyph template sebelum nilai digambar.
 */
export async function overlayEstSheet(
  sourceBytes: Uint8Array,
  items: readonly EstOverlayItem[],
  options: EstExportOptions = {},
): Promise<EstExportResult> {
  const source = await PDFDocument.load(sourceBytes);
  const out = await PDFDocument.create();
  const srcIdx = options.sourceIndex ?? 0;
  const [copied] = await out.copyPages(source, [srcIdx]);
  out.addPage(copied);

  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const fillColor = rgb(...hexToRgb(FILL_COLOR));
  const derivedColor = rgb(...hexToRgb(FILL_COLOR_DERIVED));
  let drawn = 0;
  let masked = 0;
  for (const it of items) {
    if (it.text === null || !it.text) continue;
    const size = it.fontSize ?? 9;
    const text = it.text;
    const width = helveticaBoldTextWidth(text, size);
    // Penataan = layar: left → x0; right → ujung kanan x1; center → pusat.
    const x =
      it.box.align === 'left'
        ? it.box.x0
        : it.box.align === 'right'
          ? it.box.x1 - width
          : (it.box.x0 + it.box.x1) / 2 - width / 2;
    const page = out.getPage(0);
    // Mask '0' bawaan template ditutup putih dulu (hanya saat nilai ada).
    if (it.mask) {
      page.drawRectangle({
        x: it.mask.x0,
        y: it.mask.baseline + 8 - 9.5,
        width: it.mask.x1 - it.mask.x0,
        height: 9.5,
        color: rgb(1, 1, 1),
      });
      masked += 1;
    }
    page.drawText(text, {
      x,
      y: it.box.baseline,
      size,
      font: bold,
      color: it.color === 'fill' ? fillColor : derivedColor,
    });
    drawn += 1;
  }
  return { bytes: await out.save(), drawn, masked };
}
