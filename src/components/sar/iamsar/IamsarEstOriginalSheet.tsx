'use client';

/**
 * LEMBAR EST TEMPLATE ASLI (PDF) — ALOKASI ASET SRU PROFIL IAMSAR.
 *
 * Permintaan operator: worksheet Alokasi Aset tampil SEPERTI TAB LAIN —
 * halaman template ASLI (Formula_IAMSAR_AIR.pdf / Formula_IAMSAR_MAr.pdf —
 * cetak sheet "EST Air"/"EST Mar" Formula_IAMSAR.xlsx) digambar utuh via
 * pdf.js (canvas, tajam 2–3× perangkat) dan NILAI di-OVERLAY pada kotak
 * isian lembar lewat SVG satu sistem koordinat pt (viewBox = pt halaman —
 * layar = ekspor). 1 WORKSHEET = 1 SRU: lembar mengikuti SRU aktif pada
 * bar pilih lembar; tanpa SRU template tetap tampil kosong (tanpa nilai
 * rekaan — aturan worksheet asli).
 *
 * Nilai overlay dari engine profil (methods/iamsar/estSheetOverlay.ts —
 * engine sama dengan rekapitulasi & ekspor Excel EST): biru tua = isian
 * operator, indigo = hasil perhitungan. Angka '0' bawaan template lembar
 * EST Mar di-mask putih hanya saat nilai digambar (tanpa teks berbayang).
 * Zoom: Fit lebar / 100% / 125% / 150% / ± (idiom IamsarWorksheetLayout).
 * Gagal memuat → panel error (tanpa tampilan pengganti — aturan 3).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Minus, Plus } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  isRenderCancelledException,
  loadOriginalPdf,
  peekOriginalPdf,
  PdfPageError,
  renderOriginalPage,
} from '@/lib/pdf/originalPageLoader';
import { type SruAssetInput } from '@/lib/sar/assetAllocation';
import { type IamsarAssetCalculation } from '@/methods/iamsar/assetAllocation';
import {
  EST_AIR_PDF_PATH,
  EST_MAR_PDF_PATH,
  EST_SHEET_PAGE,
  buildEstSheetOverlayItems,
} from '@/methods/iamsar/estSheetOverlay';
import {
  FILL_COLOR,
  FILL_COLOR_DERIVED,
  FILL_FONT_STACK,
  fitScale,
} from '@/methods/iamsar/forms/styleGuide';

export interface IamsarEstOriginalSheetProps {
  /** Domain lembar: udara → EST Air, laut → EST Mar. */
  domain: 'udara' | 'laut';
  /** SRU pemilik lembar (1 worksheet = 1 SRU) — undefined = template kosong. */
  asset?: SruAssetInput;
  /** Hasil engine SRU aktif (undefined = nilai belum dapat dihitung). */
  result?: IamsarAssetCalculation;
}

type SheetError = { pages: string; phase: string; cause: string };

const ZOOM_PRESETS: Array<{ label: string; value: 'fit' | number }> = [
  { label: 'Fit lebar', value: 'fit' },
  { label: '100%', value: 1 },
  { label: '125%', value: 1.25 },
  { label: '150%', value: 1.5 },
];
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.25;

export default function IamsarEstOriginalSheet({
  domain,
  asset,
  result,
}: IamsarEstOriginalSheetProps) {
  const docUrl = domain === 'udara' ? EST_AIR_PDF_PATH : EST_MAR_PDF_PATH;
  const sheetLabel = domain === 'udara' ? 'EST Air' : 'EST Mar';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [width, setWidth] = useState<number>(0);
  const [zoom, setZoom] = useState<'fit' | number>('fit');
  const [scale, setScale] = useState<number>(0);
  // Dokumen sinkron dari cache modul (pola IamsarOriginalFormSheet) — mount
  // ulang menampilkan template TANPA frame kosong.
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(() => peekOriginalPdf(docUrl));
  const [error, setError] = useState<SheetError | null>(null);

  // Ukur kontainer → skala fit (pengukuran pertama langsung, resize debounced).
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let measured = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const apply = (w: number) => {
      if (w <= 0) return;
      if (!measured) {
        measured = true;
        setWidth(w);
        return;
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setWidth(w), 150);
    };
    apply(el.getBoundingClientRect().width);
    const ro = new ResizeObserver((entries) => apply(entries[0]?.contentRect.width ?? 0));
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, []);

  // Muat dokumen (cache dibagi semua tab — dokumen tidak dihancurkan saat unmount).
  useEffect(() => {
    if (doc) return;
    let cancelled = false;
    setError(null);
    loadOriginalPdf(docUrl)
      .then((d) => {
        if (!cancelled) setDoc(d);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const pe =
          err instanceof PdfPageError
            ? err
            : new PdfPageError('parse', err instanceof Error ? err.message : String(err));
        setError({ pages: '1', phase: pe.phase, cause: pe.message });
      });
    return () => {
      cancelled = true;
    };
  }, [doc, docUrl]);

  const activeScale = useMemo(() => {
    if (zoom !== 'fit') return zoom;
    return fitScale(width, EST_SHEET_PAGE.w);
  }, [zoom, width]);

  useEffect(() => {
    if (activeScale > 0) setScale(activeScale);
  }, [activeScale]);

  // Render halaman 1 (canvas × dpr 2–3 — bitmap cache per skala, instan).
  // Pembatalan render lama oleh loader (sinkronisasi canvas) BUKAN kegagalan
  // — RenderingCancelledException diabaikan, bukan panel error.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!doc || !canvas || activeScale <= 0) return;
    let cancelled = false;
    (async () => {
      try {
        await renderOriginalPage(doc, 1, canvas, activeScale, docUrl);
      } catch (err) {
        if (cancelled || isRenderCancelledException(err)) return;
        const pe =
          err instanceof PdfPageError
            ? err
            : new PdfPageError('page', err instanceof Error ? err.message : String(err));
        setError({ pages: '1', phase: pe.phase, cause: pe.message });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, activeScale, docUrl]);

  const setCanvas = useCallback((el: HTMLCanvasElement | null) => {
    canvasRef.current = el;
  }, []);

  // Nilai overlay — engine yang sama dengan rekapitulasi & ekspor Excel.
  const items = useMemo(
    () => buildEstSheetOverlayItems(domain, { asset: asset ?? EMPTY_ASSET, result }),
    [domain, asset, result],
  );
  const filledCount = items.filter((it) => it.text !== null).length;

  const stepFrom = (from: 'fit' | number, delta: number): number => {
    const base = from === 'fit' ? (scale > 0 ? scale : 1) : from;
    return Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, base + delta)) * 100) / 100;
  };
  const zoomLabel =
    zoom === 'fit'
      ? scale > 0
        ? `Fit lebar · ${Math.round(scale * 100)}%`
        : 'Fit lebar'
      : `${Math.round(zoom * 100)}%`;

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-6 py-10 text-center">
        <AlertTriangle className="h-7 w-7 text-red-600" />
        <div className="text-[9px] font-bold text-slate-900">
          Lembar EST asli gagal dimuat — {sheetLabel}
        </div>
        <p className="max-w-lg text-[9px] leading-relaxed text-slate-700">
          Lembar: {sheetLabel} · Halaman: 1 · Fase: {error.phase} · Penyebab: {error.cause}. Tidak
          ada tampilan pengganti sesuai kebijakan worksheet asli — muat ulang setelah masalah
          jaringan/konfigurasi teratasi.
        </p>
      </div>
    );
  }

  const pxW = EST_SHEET_PAGE.w * activeScale;
  const pxH = EST_SHEET_PAGE.h * activeScale;

  return (
    <div className="space-y-2">
      {/* Bilah zoom (idiom IamsarWorksheetLayout) + legenda overlay */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 print:hidden">
        <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[9px] font-bold text-white">
          Halaman asli · {sheetLabel} (Formula_IAMSAR)
        </span>
        {asset && (
          <span className="rounded-md bg-purple-50 px-2 py-0.5 text-[9px] font-bold text-purple-900 border border-purple-200">
            SRU: {asset.name?.trim() || '(belum dinamai)'} — 1 worksheet = 1 SRU
          </span>
        )}
        <span className="mr-1 ml-1 text-[9px] font-bold uppercase tracking-wide text-slate-500">
          Zoom
        </span>
        {ZOOM_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => setZoom(p.value)}
            className={
              'rounded-md px-2 py-1 text-[9px] font-bold transition-colors ' +
              (zoom === p.value
                ? 'bg-slate-900 text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50')
            }
          >
            {p.label}
          </button>
        ))}
        <button
          type="button"
          aria-label="Perkecil"
          onClick={() => setZoom(stepFrom(zoom, -ZOOM_STEP))}
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-700 hover:bg-slate-50"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Perbesar"
          onClick={() => setZoom(stepFrom(zoom, ZOOM_STEP))}
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-700 hover:bg-slate-50"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <span className="ml-1 rounded-md bg-slate-100 px-2 py-1 text-[9px] font-bold text-slate-700">
          {zoomLabel}
        </span>
        <span className="ml-auto flex flex-wrap items-center gap-2 text-[9px] text-slate-500">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-4 rounded-sm" style={{ background: FILL_COLOR }} />
            isian operator
          </span>
          <span className="flex items-center gap-1">
            <span
              className="inline-block h-2 w-4 rounded-sm"
              style={{ background: FILL_COLOR_DERIVED }}
            />
            hasil perhitungan
          </span>
          <span className="font-mono">{filledCount} isian overlay</span>
        </span>
      </div>

      {/* Halaman asli + overlay SVG (satu sistem koordinat pt) */}
      <div ref={containerRef} className="w-full">
        <div className="overflow-x-auto overflow-y-hidden rounded-lg">
          <div
            className="relative bg-white"
            style={{
              width: pxW || undefined,
              height: pxH || undefined,
              minWidth: pxW || undefined,
            }}
          >
            <canvas
              ref={setCanvas}
              className="absolute left-0 top-0 h-full w-full rounded border border-slate-300 bg-white"
            />
            {activeScale > 0 && (
              <svg
                className="pointer-events-none absolute left-0 top-0"
                width={pxW}
                height={pxH}
                viewBox={`0 0 ${EST_SHEET_PAGE.w} ${EST_SHEET_PAGE.h}`}
                aria-hidden="true"
              >
                {items.map((it) => {
                  const boxW = it.box.x1 - it.box.x0;
                  // Ukuran font SERAGAM satu lembar — ditetapkan builder
                  // (fit tiap kotak → terkecil → seragam; estSheetOverlay.ts).
                  const size = it.text !== null ? (it.fontSize ?? 9) : 0;
                  const cx = (it.box.x0 + it.box.x1) / 2;
                  const y = EST_SHEET_PAGE.h - it.box.baseline;
                  // Penataan mengikuti contoh pengisian operator: operand rata
                  // tengah, hasil rata kanan (x1 = ujung nilai), teks rata kiri.
                  const tx =
                    it.box.align === 'left'
                      ? it.box.x0
                      : it.box.align === 'right'
                        ? it.box.x1
                        : cx;
                  const anchor =
                    it.box.align === 'left' ? 'start' : it.box.align === 'right' ? 'end' : 'middle';
                  return (
                    <g key={it.id}>
                      {/* Mask '0' bawaan template — hanya saat nilai digambar */}
                      {it.mask && it.text !== null && (
                        <rect
                          x={it.mask.x0}
                          y={EST_SHEET_PAGE.h - (it.mask.baseline + 8)}
                          width={it.mask.x1 - it.mask.x0}
                          height={9.5}
                          fill="#ffffff"
                        />
                      )}
                      {it.text !== null && (
                        <text
                          x={tx}
                          y={y}
                          textAnchor={anchor}
                          fontSize={size}
                          fontWeight={700}
                          fontFamily={FILL_FONT_STACK}
                          fill={it.color === 'fill' ? FILL_COLOR : FILL_COLOR_DERIVED}
                          className="pointer-events-auto cursor-help"
                        >
                          <title>{it.note} · Nilai: {it.text}</title>
                          {it.text}
                        </text>
                      )}
                      {it.text === null && (
                        // Kotak belum terisi — hover menjelaskan apa yang kurang.
                        <rect
                          x={it.box.x0}
                          y={EST_SHEET_PAGE.h - (it.box.baseline + 10)}
                          width={boxW}
                          height={13}
                          fill="transparent"
                          className="pointer-events-auto cursor-help"
                        >
                          <title>{`⚠️ Belum Terisi — ${it.note}. Lengkapi input lembar SRU di atas agar nilai muncul.`}</title>
                        </rect>
                      )}
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </div>
      </div>

      {!asset && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[9px] text-amber-900">
          Template lembar EST {sheetLabel} tampil kosong — tambahkan SRU (tombol{" "}
          <b>＋ Alut {domain === 'udara' ? 'Udara' : 'Laut'}</b> atau dari bank data) lalu lengkapi
          input lembar; nilai mengisi lembar ini otomatis dari engine yang sama dengan
          rekapitulasi &amp; ekspor Excel EST.
        </p>
      )}
    </div>
  );
}

/** Aset kosong — builder butuh objek aset walau nilainya belum ada. */
const EMPTY_ASSET: SruAssetInput = {
  id: '',
  name: '',
  type: 'rescue-vessel',
  homeBaseName: '',
  homeBasePos: { lat: 0, lng: 0 },
  transitSpeedKts: 0,
  searchSpeedKts: 0,
  enduranceHours: 0,
  sweepWidthNm: 0,
  assignedSubArea: '-',
};
