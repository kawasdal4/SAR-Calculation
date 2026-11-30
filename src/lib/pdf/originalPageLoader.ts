/**
 * LOADER HALAMAN ASLI (pdf.js) — khusus client.
 *
 * Memuat halaman tunggal dari PDF R2 via HTTP Range (server mendukung:
 * Accept-Ranges + 206) — TIDAK mengunduh seluruh volume. Render ke canvas
 * pada skala tertentu. Dokumen TIDAK pernah masuk repo/bundle: hanya byte
 * runtime di memori browser (aturan 4).
 *
 * Kegagalan → PdfPageError terklasifikasi (aturan 3): panel error wajib
 * menampilkan nama form, halaman, dan penyebab — TANPA fallback tampilan.
 *
 * CACHE TANPA LOADING (permintaan operator — "template worksheet asli
 * langsung muncul tanpa loading di seluruh tab"):
 *  1. CACHE DOKUMEN per URL — satu PDFDocumentProxy dibagi SEMUA tab
 *     worksheet (IAMSAR satu volume; AusSAR satu volume). Pindah tab tidak
 *     pernah memuat ulang dokumen (dulu: setiap mount membuka dokumen baru
 *     dengan puluhan Range request 206 + menghancurkannya saat unmount —
 *     canvas kosong berperan "loading").
 *  2. CACHE BITMAP HALAMAN (LRU) — hasil render pdf.js per
 *     (dokumen, halaman, skala×dpr) disimpan sebagai ImageBitmap; mount/
 *     pindah-zoom-ulang menggambar ulang lewat drawImage SINKRON (satu
 *     operasi GPU) tanpa menyentuh pdf.js — template langsung tampak.
 *  3. PREFETCH — prefetchOriginalPdf(url) dipanggil saat profil dibuka
 *     sehingga dokumen sudah siap sebelum tab worksheet pertama diklik.
 */
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';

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

const docCache = new Map<string, Promise<PDFDocumentProxy>>();

/** Dokumen yang SUDAH selesai dimuat (baca sinkron — tanpa menunggu). */
const docResolved = new Map<string, PDFDocumentProxy>();

/** Muat dokumen (lazy — pdf.js hanya mengambil objek halaman yang diminta). */
export async function loadOriginalPdf(url: string): Promise<PDFDocumentProxy> {
  await ensureWorker();
  const cached = docCache.get(url);
  if (cached) return cached;
  const pdfjs = await import('pdfjs-dist');
  const promise = pdfjs
    .getDocument({
      url,
      // pemuatan hemat: tanpa auto-fetch seluruh berkas — Range per kebutuhan
      disableAutoFetch: true,
      disableStream: true,
      rangeChunkSize: 65536,
    })
    .promise.then((d: PDFDocumentProxy) => {
      docResolved.set(url, d);
      return d;
    })
    .catch((err: unknown) => {
      // entri gagal dibuang — percobaan berikutnya memuat ulang (error panel
      // tetap tampil; tidak ada cache error permanen)
      if (docCache.get(url) === promise) docCache.delete(url);
      docResolved.delete(url);
      throw err;
    });
  docCache.set(url, promise);
  return promise;
}

/**
 * Baca SINKRON dokumen yang sudah selesai dimuat untuk URL ini (null bila
 * belum). Dipakai komponen sheet sebagai state awal — mount ulang tab
 * menampilkan template TANPA frame kosong/loading.
 */
export function peekOriginalPdf(url: string | null): PDFDocumentProxy | null {
  if (!url) return null;
  return docResolved.get(url) ?? null;
}

/**
 * Panaskan cache dokumen di latar (dipanggil saat profil dibuka — sebelum
 * tab worksheet pertama diklik). Tanpa melempar: kegagalan dibiarkan ke
 * penanganan error panel saat tab benar-benar dibuka.
 */
export function prefetchOriginalPdf(url: string | null): void {
  if (!url) return;
  void loadOriginalPdf(url).catch(() => {
    /* prefetch diam — error ditangani pemanggil saat tab dibuka */
  });
}

/** Batas cache bitmap (LRU) — ~8 halaman terakhir yang ditampilkan. */
const BITMAP_CACHE_MAX = 8;
const pageBitmapCache = new Map<string, ImageBitmap>();

/**
 * JOB RENDER pdf.js YANG SEDANG BERJALAN, per elemen canvas.
 *
 * AKAR MASALAH "kadang muncul, kadang gagal": pdf.js menandai canvas di
 * WeakSet statis `#canvasInUse` saat render mulai dan hanya melepasnya saat
 * render selesai ATAU RenderTask.cancel() dipanggil. renderOriginalPage dulu
 * tidak pernah menyimpan RenderTask — saat effect render berjalan ulang
 * (skala berubah, dokumen selesai dimuat, mount ulang) sementara render
 * pdf.js SEBELUMNYA masih berjalan pada canvas yang sama, pdf.js melempar
 * "Cannot use the same canvas during multiple render() operations" dan panel
 * error menggantikan worksheet. Di bawah, job aktif disimpan per canvas dan
 * selalu dibatalkan + ditunggu sebelum canvas disentuh lagi.
 */
interface CanvasJob {
  task: RenderTask;
  /** Menutup render + penangkapan bitmap cache — tidak pernah reject di sini. */
  done: Promise<void>;
}
const canvasJobs = new WeakMap<HTMLCanvasElement, CanvasJob>();

/** Penanda pembatalan render pdf.js (bukan kegagalan — jangan jadikan panel error). */
export function isRenderCancelledException(err: unknown): boolean {
  return err instanceof Error && err.name === 'RenderingCancelledException';
}

/**
 * Pastikan canvas siap untuk operasi berikutnya: batalkan job pdf.js yang
 * masih berjalan pada canvas ini (RenderTask.cancel melepas canvas dari
 * penanda "in use" pdf.js) lalu tunggu janjinya selesai. Janji job lama
 * ditelan pengecualiannya di sini — pemanggil LAMA tetap menerima rejection
 * (RenderingCancelledException) sehingga loop render usangnya berhenti
 * seketika, bukan diperlakukan sebagai kegagalan form.
 */
async function settleCanvasJob(canvas: HTMLCanvasElement): Promise<void> {
  const prev = canvasJobs.get(canvas);
  if (!prev) return;
  try {
    prev.task.cancel();
  } catch {
    /* job sudah selesai — abaikan */
  }
  try {
    await prev.done;
  } catch {
    /* RenderingCancelledException dari job lama — memang diminta */
  }
}

function pageBitmapCacheKey(cacheKey: string, pageNo: number, effectiveScale: number): string {
  return `${cacheKey}#${pageNo}@${effectiveScale.toFixed(3)}`;
}

function cacheBitmap(key: string, bitmap: ImageBitmap): void {
  if (pageBitmapCache.has(key)) pageBitmapCache.delete(key);
  pageBitmapCache.set(key, bitmap);
  while (pageBitmapCache.size > BITMAP_CACHE_MAX) {
    const oldestKey = pageBitmapCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldest = pageBitmapCache.get(oldestKey);
    pageBitmapCache.delete(oldestKey);
    try {
      oldest?.close();
    } catch {
      /* sudah ditutup — abaikan */
    }
  }
}

/** Render satu halaman ke canvas pada skala px/pt tertentu (cache bitmap). */
export async function renderOriginalPage(
  doc: PDFDocumentProxy,
  pageNo: number,
  canvas: HTMLCanvasElement,
  scalePxPerPt: number,
  cacheKey?: string,
): Promise<void> {
  // Ketajaman (aturan A.4): render minimal 2x, target 3x perangkat —
  // kanvas ditampilkan pada ukuran CSS lebih kecil, bukan diperbesar.
  const dpr = typeof window !== 'undefined' ? Math.min(Math.max(window.devicePixelRatio || 1, 2), 3) : 2;
  const effectiveScale = scalePxPerPt * dpr;
  const key = cacheKey ? pageBitmapCacheKey(cacheKey, pageNo, effectiveScale) : null;
  if (key) {
    const cached = pageBitmapCache.get(key);
    if (cached) {
      // HIT — tapi bila job pdf.js lama masih berjalan pada canvas ini,
      // batal & tunggu dulu: drawImage sinkron yang berpacu dengan worker
      // pdf.js menghasilkan kanvas tercampur (potongan skala lama/baru).
      await settleCanvasJob(canvas);
      // gambar ulang bitmap yang sudah dirender (sinkron, tanpa pdf.js)
      // → template langsung muncul tanpa loading saat pindah tab/mount ulang.
      pageBitmapCache.delete(key);
      pageBitmapCache.set(key, cached); // segarkan urutan LRU
      canvas.width = cached.width;
      canvas.height = cached.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new PdfPageError('parse', 'Canvas 2D tidak tersedia');
      ctx.drawImage(cached, 0, 0);
      return;
    }
  }
  let page;
  try {
    page = await doc.getPage(pageNo);
  } catch (err) {
    throw new PdfPageError(
      'page',
      `Halaman ${pageNo} tidak ada/tidak dapat dibaca: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  const viewport = page.getViewport({ scale: effectiveScale });
  // SINGKRONISASI CANVAS — selalu SEBELUM menyentuh ukuran/menggambar:
  // job pdf.js lama pada canvas ini dibatalkan & ditunggu supaya pdf.js
  // tidak menolak render baru ("multiple render() operations").
  await settleCanvasJob(canvas);
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PdfPageError('parse', 'Canvas 2D tidak tersedia');
  const task = page.render({ canvasContext: ctx, viewport });
  // Job tetap tercatat sampai render + penangkapan bitmap selesai — pemanggil
  // berikutnya pada canvas yang sama akan membatalkan & menunggu job ini.
  const done = (async () => {
    await task.promise;
    // simpan hasil render sebagai bitmap — mount/zoom berikutnya instan
    if (key && typeof createImageBitmap === 'function' && canvas.width > 0 && canvas.height > 0) {
      try {
        cacheBitmap(key, await createImageBitmap(canvas));
      } catch {
        /* browser tanpa createImageBitmap — render ulang pdf.js tetap bekerja */
      }
    }
  })();
  const job: CanvasJob = { task, done };
  canvasJobs.set(canvas, job);
  try {
    // rejection (mis. RenderingCancelledException dari pemanggil baru)
    // diteruskan ke pemanggil lama agar loop usangnya berhenti seketika.
    await done;
  } finally {
    if (canvasJobs.get(canvas) === job) canvasJobs.delete(canvas);
  }
}
