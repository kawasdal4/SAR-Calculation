/**
 * EKSPOR WORKSHEET TERISI AusSAR — halaman ASLI (vektor, dari byte R2) +
 * nilai overlay pada koordinat pt yang SAMA dengan layar.
 *
 * Logika menggambar identik dengan overlayFormItems IAMSAR (Helvetica-Bold
 * rata tengah, warna style guide, baseline 2.5pt di atas garis, lingkaran
 * elips) — ditulis ulang di sini TANPA impor modul IAMSAR agar isolasi
 * profil terjaga, DITAMBAH dukungan /Rotate untuk halaman K-5 (WS4, rot 90):
 * registry memakai koordinat VISUAL (sistem yang dirender pdf.js), ekspor
 * mengubahnya ke koordinat PDF halaman sumber.
 *
 * Fungsi murni bytes-in/bytes-out — diuji dengan PDF sintetis berukuran
 * halaman sama (tanpa byte dokumen berhak cipta di repo).
 */
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { sanitizeWinAnsiText, type OverlayItem } from './overlay';
import { CIRCLE_STROKE, FILL_COLOR, FILL_COLOR_DERIVED, hexToRgb } from '@/methods/iamsar/forms/styleGuide';
import type { AusSarFormDef } from './types';

export interface ExportOverlayResult {
  bytes: Uint8Array;
  /** Jumlah teks yang benar-benar digambar. */
  drawn: number;
  /** Jumlah lingkaran yang digambar. */
  circled: number;
}

/**
 * Salin halaman yang dirujuk registry lalu timpa nilai di atasnya.
 *
 * @param pageMap opsional: nomor halaman fisik dokumen SUMBER → indeks
 *   halaman dalam byte sumber (default: indeks = n-1 — file sumber = file
 *   template penuh seperti WORKSHEET.pdf / ASW.pdf).
 */
export async function overlayAusSarWorksheet(
  sourceBytes: Uint8Array,
  form: AusSarFormDef,
  items: readonly OverlayItem[],
  pageMap?: Record<number, number>,
): Promise<ExportOverlayResult> {
  const source = await PDFDocument.load(sourceBytes);
  const out = await PDFDocument.create();
  const rotation = form.rotation ?? 0;
  const indexOf = (n: number) => (pageMap ? pageMap[n] : n - 1);
  const srcIndices = [...new Set(items.map((it) => indexOf(it.page)))]
    .filter((i) => i >= 0 && i < source.getPageCount())
    .sort((a, b) => a - b);
  const copied = await out.copyPages(source, srcIndices);
  for (const p of copied) {
    // Halaman disalin dengan /Rotate ASLI; koordinat gambar diubah per halaman.
    out.addPage(p);
  }
  const outPosOfSrc = new Map(srcIndices.map((si, i) => [si, i]));

  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const fillColor = rgb(...hexToRgb(FILL_COLOR));
  const derivedColor = rgb(...hexToRgb(FILL_COLOR_DERIVED));
  let drawn = 0;
  let circled = 0;

  for (const it of items) {
    const pos = outPosOfSrc.get(indexOf(it.page));
    if (pos === undefined) continue;
    const page = out.getPage(pos);
    if (rotation === 0) {
      if (it.kind === 'text') {
        page.drawText(it.text, {
          x: it.cx - it.width / 2,
          y: it.baselineY,
          size: it.size,
          font: bold,
          color: it.color === 'fill' ? fillColor : derivedColor,
        });
        drawn += 1;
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
      continue;
    }
    // /Rotate 90 (searah jarum jam saat ditampilkan): visual (vx, vy) y-NAIK
    // pada lembar visual (w = tinggi PDF, h = lebar PDF) → koordinat PDF
    // (px, py) pada MediaBox (pw, ph):  vx = py, vy = pw - px
    // ⟺ px = pw - vy, py = vx. Arah baseline visual +x = PDF +y → teks
    // diputar +90° CCW di ruang PDF (tampil tegak di ruang visual).
    const pw = page.getWidth();
    if (it.kind === 'text') {
      const vx = it.cx - it.width / 2;
      const vy = it.baselineY;
      page.drawText(it.text, {
        x: pw - vy,
        y: vx,
        size: it.size,
        font: bold,
        color: it.color === 'fill' ? fillColor : derivedColor,
        rotate: degrees(90),
      });
      drawn += 1;
    } else {
      page.drawEllipse({
        x: pw - it.cy,
        y: it.cx,
        xScale: it.ry,
        yScale: it.rx,
        borderWidth: CIRCLE_STROKE,
        borderColor: fillColor,
        borderOpacity: 1,
      });
      circled += 1;
    }
  }
  return { bytes: await out.save(), drawn, circled };
}
