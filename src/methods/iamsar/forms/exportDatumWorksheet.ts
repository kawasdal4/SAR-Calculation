/**
 * EKSPOR WORKSHEET TERISI — halaman ASLI K-13/K-14 + nilai overlay.
 *
 * pdf-lib menyalin halaman asli dari byte dokumen sumber (runtime, R2 —
 * aturan 4: dokumen tidak pernah masuk repo/bundle) lalu menggambar nilai
 * pada koordinat poin PDF yang SAMA dengan layar (registry tunggal).
 * Fungsi murni (bytes-in/bytes-out) — diuji dengan PDF sintetis berukuran
 * halaman sama, TANPA byte dokumen berhak cipta di repo.
 */
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { sanitizeWinAnsiText, type OverlayItem } from './overlay';
import {
  CIRCLE_STROKE,
  FILL_COLOR,
  FILL_COLOR_DERIVED,
  NOTE_COLOR,
  hexToRgb,
} from './styleGuide';

export interface ExportOverlayField {
  /** Halaman PDF fisik sumber. */
  page: number;
  /** Garis isian asli (pt, y-up) — identik dengan registry layar. */
  line: { x0: number; x1: number; y: number };
  /** Nilai terformat (hasil resolveK13FieldValue). */
  text: string;
}

export interface ExportOverlayResult {
  bytes: Uint8Array;
  /** Jumlah field yang benar-benar digambar (teks tak kosong). */
  drawn: number;
}

/**
 * Salin halaman yang dirujuk registry lalu timpa nilai di atas garis isian
 * asli (baseline 2.5pt di atas garis — pola tulisan tangan).
 *
 * @param pageMap opsional: nomor halaman fisik dokumen SUMBER penuh → indeks
 *   halaman dalam byte sumber (default: source = volume penuh, indeks = n-1;
 *   uji memakai PDF sintetis 2 halaman dengan pageMap {355:0, 356:1}).
 */
export async function overlayDatumWorksheet(
  sourceBytes: Uint8Array,
  fields: readonly ExportOverlayField[],
  pageMap?: Record<number, number>,
): Promise<ExportOverlayResult> {
  const source = await PDFDocument.load(sourceBytes);
  const out = await PDFDocument.create();
  const indexOf = (n: number) => (pageMap ? pageMap[n] : n - 1);
  const srcIndices = [...new Set(fields.map((f) => indexOf(f.page)))].sort((a, b) => a - b);
  const copied = await out.copyPages(source, srcIndices);
  for (const p of copied) out.addPage(p);
  const outPosOfSrc = new Map(srcIndices.map((si, i) => [si, i]));

  const font = await out.embedFont(StandardFonts.Helvetica);
  let drawn = 0;
  for (const f of fields) {
    if (!f.text) continue;
    const pos = outPosOfSrc.get(indexOf(f.page));
    if (pos === undefined) continue;
    const page = out.getPage(pos);
    page.drawText(sanitizeWinAnsiText(f.text), {
      x: f.line.x0 + 2,
      y: f.line.y + 2.5,
      size: 8.5,
      font,
    });
    drawn += 1;
  }
  return { bytes: await out.save(), drawn };
}

/**
 * EKSPOR GAYA BARU (style guide R2-2) — dari item overlay mesin murni
 * (computeOverlayItems): Helvetica-Bold RATA TENGAH pada pusat kotak,
 * warna style guide, baseline 2.5 pt di atas garis, + lingkaran elips
 * "circle one" pada huruf tercetak. Halaman asli disalin sebagai VEKTOR
 * (bukan raster). Fungsi murni bytes-in/bytes-out — diuji pada PDF
 * sintetis; geometri identik dengan layar (satu sumber: overlay.ts).
 */
export async function overlayFormItems(
  sourceBytes: Uint8Array,
  items: readonly OverlayItem[],
  pageMap?: Record<number, number>,
): Promise<{ bytes: Uint8Array; drawn: number; circled: number; notes: number }> {
  const source = await PDFDocument.load(sourceBytes);
  const out = await PDFDocument.create();
  const indexOf = (n: number) => (pageMap ? pageMap[n] : n - 1);
  const srcIndices = [...new Set(items.map((it) => indexOf(it.page)))].sort((a, b) => a - b);
  const copied = await out.copyPages(source, srcIndices);
  for (const p of copied) out.addPage(p);
  const outPosOfSrc = new Map(srcIndices.map((si, i) => [si, i]));

  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const oblique = await out.embedFont(StandardFonts.HelveticaOblique);
  const fillColor = rgb(...hexToRgb(FILL_COLOR));
  const derivedColor = rgb(...hexToRgb(FILL_COLOR_DERIVED));
  const noteColor = rgb(...hexToRgb(NOTE_COLOR));
  let drawn = 0;
  let circled = 0;
  let notes = 0;
  for (const it of items) {
    const pos = outPosOfSrc.get(indexOf(it.page));
    if (pos === undefined) continue;
    const page = out.getPage(pos);
    if (it.kind === 'text') {
      page.drawText(it.text, {
        x: it.cx - it.width / 2,
        y: it.baselineY,
        size: it.size,
        font: bold,
        color: it.color === 'fill' ? fillColor : derivedColor,
      });
      drawn += 1;
    } else if (it.kind === 'note') {
      // Penjabaran pembulatan B.7 (permintaan operator) — italic kecil
      // di kanan satuan tercetak; teks sudah sanitasi WinAnsi di overlay.
      page.drawText(it.text, {
        x: it.x,
        y: it.baselineY,
        size: it.size,
        font: oblique,
        color: noteColor,
      });
      notes += 1;
    } else {
      page.drawEllipse({
        x: it.cx,
        y: it.cy,
        xScale: it.rx,
        yScale: it.ry,
        borderWidth: CIRCLE_STROKE,
        borderColor: fillColor,
        borderOpacity: 1,
      });
      circled += 1;
    }
  }
  return { bytes: await out.save(), drawn, circled, notes };
}
