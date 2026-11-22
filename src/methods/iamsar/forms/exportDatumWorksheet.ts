/**
 * EKSPOR WORKSHEET TERISI — halaman ASLI K-13/K-14 + nilai overlay.
 *
 * pdf-lib menyalin halaman asli dari byte dokumen sumber (runtime, R2 —
 * aturan 4: dokumen tidak pernah masuk repo/bundle) lalu menggambar nilai
 * pada koordinat poin PDF yang SAMA dengan layar (registry tunggal).
 * Fungsi murni (bytes-in/bytes-out) — diuji dengan PDF sintetis berukuran
 * halaman sama, TANPA byte dokumen berhak cipta di repo.
 */
import { PDFDocument, StandardFonts } from 'pdf-lib';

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
    page.drawText(f.text, {
      x: f.line.x0 + 2,
      y: f.line.y + 2.5,
      size: 8.5,
      font,
    });
    drawn += 1;
  }
  return { bytes: await out.save(), drawn };
}
