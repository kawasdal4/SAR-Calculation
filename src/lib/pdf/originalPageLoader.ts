/**
 * LOADER HALAMAN ASLI (pdf.js) — khusus client.
 *
 * Memuat halaman tunggal dari PDF R2 via HTTP Range (server mendukung:
 * Accept-Ranges + 206 + CORS terverifikasi) — TIDAK mengunduh seluruh
 * volume. Render ke canvas pada skala tertentu. Dokumen TIDAK pernah
 * masuk repo/bundle: hanya byte runtime di memori browser (aturan 4).
 *
 * Kegagalan → PdfPageError terklasifikasi (aturan 3): panel error wajib
 * menampilkan nama form, halaman, dan penyebab — TANPA fallback tampilan.
 */
import type { PDFDocumentProxy } from 'pdfjs-dist';

export type PdfPageErrorPhase = 'env' | 'network' | 'parse' | 'page';

export class PdfPageError extends Error {
  readonly phase: PdfPageErrorPhase;
  readonly httpStatus?: number;
  constructor(phase: PdfPageErrorPhase, message: string, httpStatus?: number) {
    super(message);
    this.name = 'PdfPageError';
    this.phase = phase;
    this.httpStatus = httpStatus;
  }
}

let workerConfigured = false;
async function ensureWorker(): Promise<void> {
  if (workerConfigured) return;
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
  workerConfigured = true;
}

/** Muat dokumen (lazy — pdf.js hanya mengambil objek halaman yang diminta). */
export async function loadOriginalPdf(url: string): Promise<PDFDocumentProxy> {
  await ensureWorker();
  const pdfjs = await import('pdfjs-dist');
  try {
    return await pdfjs.getDocument({
      url,
      // pemuatan hemat: tanpa auto-fetch seluruh berkas — Range per kebutuhan
      disableAutoFetch: true,
      disableStream: true,
      rangeChunkSize: 65536,
    }).promise;
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    const status =
      err && typeof err === 'object' && 'status' in err && typeof err.status === 'number'
        ? err.status
        : undefined;
    if (/UnexpectedResponse|HTTP/i.test(raw) && status !== undefined) {
      throw new PdfPageError('network', `HTTP ${status} saat memuat dokumen asli`, status);
    }
    if (/Failed to fetch|NetworkError|CORS|cross-origin/i.test(raw)) {
      throw new PdfPageError('network', `Jaringan/CORS gagal: ${raw}`);
    }
    throw new PdfPageError('parse', `Dokumen tidak dapat dibuka: ${raw}`);
  }
}

/** Render satu halaman ke canvas pada skala px/pt tertentu. */
export async function renderOriginalPage(
  doc: PDFDocumentProxy,
  pageNo: number,
  canvas: HTMLCanvasElement,
  scalePxPerPt: number,
): Promise<void> {
  let page;
  try {
    page = await doc.getPage(pageNo);
  } catch (err) {
    throw new PdfPageError(
      'page',
      `Halaman ${pageNo} tidak ada/tidak dapat dibaca: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  // Ketajaman (aturan A.4): render minimal 2x, target 3x perangkat —
  // kanvas ditampilkan pada ukuran CSS lebih kecil, bukan diperbesar.
  const dpr = typeof window !== 'undefined' ? Math.min(Math.max(window.devicePixelRatio || 1, 2), 3) : 2;
  const viewport = page.getViewport({ scale: scalePxPerPt * dpr });
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PdfPageError('parse', 'Canvas 2D tidak tersedia');
  await page.render({ canvasContext: ctx, viewport }).promise;
}
