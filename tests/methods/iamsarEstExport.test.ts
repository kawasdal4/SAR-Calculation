/**
 * TEST — overlayEstSheet: ekspor/cetak lembar EST asli + overlay (pdf-lib).
 * PDF sumber sintetis 1 halaman 612×792 (ukuran lembar EST) — TANPA byte
 * dokumen berhak cipta di repo (aturan R2: dokumen runtime saja).
 */
import { describe, expect, test } from 'bun:test';
import { PDFDocument } from 'pdf-lib';
import { overlayEstSheet } from '@/methods/iamsar/estSheetExport';
import type { EstOverlayItem } from '@/methods/iamsar/estSheetOverlay';

async function syntheticEstPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  page.drawText('EST Air (sintetis)', { x: 40, y: 750, size: 10 });
  return doc.save();
}

const ITEMS: EstOverlayItem[] = [
  {
    id: 'air-sru-name',
    box: { x0: 228, x1: 346.7, baseline: 683.1, align: 'left' },
    text: 'Heli HR-3604',
    color: 'fill',
    note: 'nama SRU',
    mask: { x0: 228, x1: 250, baseline: 683.1 },
    fontSize: 9,
  },
  {
    id: 'air-e',
    box: { x0: 226, x1: 260, baseline: 672.2, align: 'right' },
    text: '120',
    color: 'fill',
    note: 'endurance menit',
    fontSize: 9,
  },
  {
    id: 'air-ose',
    box: { x0: 226, x1: 260, baseline: 660.3, align: 'right' },
    text: '-0,5533',
    color: 'derived',
    note: 'OSE jam',
    fontSize: 9,
  },
  {
    id: 'air-empty',
    box: { x0: 226, x1: 260, baseline: 650, align: 'center' },
    text: null,
    color: 'fill',
    note: 'belum terisi',
    fontSize: 9,
  },
];

describe('overlayEstSheet — lembar asli + overlay saja (cetak/unduh PDF EST)', () => {
  test('menyalin 1 halaman sumber, menggambar nilai terisi, menutup mask 0', async () => {
    const bytes = await syntheticEstPdf();
    const r = await overlayEstSheet(bytes, ITEMS);
    expect(r.drawn).toBe(3); // item kosong tidak digambar
    expect(r.masked).toBe(1); // hanya item ber-mask bernilai
    const out = await PDFDocument.load(r.bytes);
    expect(out.getPageCount()).toBe(1);
    const page = out.getPage(0);
    expect(Math.round(page.getWidth())).toBe(612);
    expect(Math.round(page.getHeight())).toBe(792);
  });

  test('daftar item kosong → halaman asli tetap tersalin (drawn 0)', async () => {
    const bytes = await syntheticEstPdf();
    const r = await overlayEstSheet(bytes, []);
    expect(r.drawn).toBe(0);
    expect(r.masked).toBe(0);
    const out = await PDFDocument.load(r.bytes);
    expect(out.getPageCount()).toBe(1);
  });
});
