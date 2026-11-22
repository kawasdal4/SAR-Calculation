'use client';

/**
 * SHEET FORM ASLI — latar halaman PDF asli (pdf.js, tajam 2–3× perangkat)
 * + overlay nilai dalam SATU sistem koordinat pt (viewBox SVG = pt halaman).
 *
 * ATURAN KERAS (style guide R2-2):
 *  - Label/judul/nomor baris/instruksi datang DARI HALAMAN ASLI (canvas) —
 *    komponen ini hanya menempatkan NILAI + lingkaran "circle one".
 *  - Overlay = SVG (viewBox pt): teks isian Helvetica-Bold rata TENGAH pada
 *    pusat kotak, baseline 2.5 pt di atas garis, tanpa garis bawah/border —
 *    geometri dari computeOverlayItems (sama dengan ekspor, aturan B.10).
 *  - Field input dirender <input> transparan rata tengah (dapat disunting);
 *    saat fokus menampilkan teks mentah tanpa huruf belahan.
 *  - Gagal memuat → panel error (nama form, halaman, penyebab) — TIDAK ada
 *    tampilan pengganti (aturan 3). Dokumen runtime dari R2 (aturan 4).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  loadOriginalPdf,
  PdfPageError,
  renderOriginalPage,
} from '@/lib/pdf/originalPageLoader';
import type { IamsarFormDef } from '@/methods/iamsar/forms/types';
import {
  FILL_COLOR,
  FILL_COLOR_DERIVED,
  FILL_FONT_STACK,
  CIRCLE_STROKE,
  fillInputBoxCss,
  fillInputBoxPt,
  fitScale,
} from '@/methods/iamsar/forms/styleGuide';
import type { OverlayItem } from '@/methods/iamsar/forms/overlay';

export interface IamsarFormSheetProps {
  /** Judul ASLI form (verbatim dari halaman) — untuk identitas & error. */
  title: string;
  docUrl: string | null;
  form: IamsarFormDef;
  /** Item overlay dari computeOverlayItems (koordinat pt — layar = ekspor). */
  items: readonly OverlayItem[];
  /** 'fit' = lebar kontainer; angka = px per pt (100% = 1). */
  zoom: 'fit' | number;
  /** Laporkan skala aktif (px/pt) untuk indikator zoom. */
  onScaleChange?: (scale: number) => void;
  /** Commit input pengguna (fieldId → store, tulis mentah apa adanya). */
  onFieldInput: (fieldId: string, value: string) => void;
  /** Teks pengeditan mentah saat fokus (hemisfer dibuang — C.1). */
  getEditText: (fieldId: string) => string;
}

type SheetError = { title: string; pages: string; phase: string; cause: string };

export default function IamsarOriginalFormSheet({
  title,
  docUrl,
  form,
  items,
  zoom,
  onScaleChange,
  onFieldInput,
  getEditText,
}: IamsarFormSheetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number>(0);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<SheetError | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const canvasRefs = useRef(new Map<number, HTMLCanvasElement>());
  const { pageSize: pageSizeDef, printedPageLabels } = form;
  const pagesLabel = form.pages.map((p) => printedPageLabels[p] ?? String(p)).join('/');

  // ukuran kontainer → skala fit (debounce 150 ms — render ulang halus)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setWidth(w), 150);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, []);

  // muat dokumen sekali (lazy, Range per halaman)
  useEffect(() => {
    if (!docUrl) return;
    let cancelled = false;
    const docLocal = doc;
    setDoc(null);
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
        setError({ title, pages: pagesLabel, phase: pe.phase, cause: pe.message });
      });
    return () => {
      cancelled = true;
      (docLocal as unknown as { destroy?: () => Promise<void> })?.destroy?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docUrl]);

  const scale = useMemo(() => {
    if (zoom !== 'fit') return zoom;
    return fitScale(width, pageSizeDef.w);
  }, [zoom, width, pageSizeDef.w]);

  useEffect(() => {
    if (scale > 0) onScaleChange?.(scale);
  }, [scale, onScaleChange]);

  // render semua halaman ketika doc/scale berubah (canvas × dpr 2–3 — tajam)
  useEffect(() => {
    if (!doc || scale <= 0) return;
    let cancelled = false;
    (async () => {
      for (const p of form.pages) {
        const canvas = canvasRefs.current.get(p);
        if (!canvas) continue;
        try {
          await renderOriginalPage(doc, p, canvas, scale);
        } catch (err) {
          if (cancelled) return;
          const pe =
            err instanceof PdfPageError
              ? err
              : new PdfPageError('page', err instanceof Error ? err.message : String(err));
          setError({ title, pages: pagesLabel, phase: pe.phase, cause: pe.message });
          return;
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, scale, form.pages, title, pagesLabel]);

  const setCanvas = useCallback(
    (page: number) => (el: HTMLCanvasElement | null) => {
      if (el) canvasRefs.current.set(page, el);
      else canvasRefs.current.delete(page);
    },
    [],
  );

  // ATURAN 3 — error panel tanpa fallback
  if (!docUrl) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-6 py-10 text-center">
        <AlertTriangle className="h-7 w-7 text-red-600" />
        <div className="text-sm font-bold text-slate-900">
          Form asli tidak dapat dimuat — {title}
        </div>
        <p className="max-w-lg text-xs leading-relaxed text-slate-700">
          Form: {title} · Halaman: {pagesLabel} · Penyebab: dokumen sumber belum
          dikonfigurasi (env sumber kosong di lingkungan ini). Tidak ada tampilan
          pengganti sesuai kebijakan worksheet asli — perbaiki konfigurasi lalu muat
          ulang.
        </p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-6 py-10 text-center">
        <AlertTriangle className="h-7 w-7 text-red-600" />
        <div className="text-sm font-bold text-slate-900">
          Form asli gagal dimuat — {error.title}
        </div>
        <p className="max-w-lg text-xs leading-relaxed text-slate-700">
          Form: {error.title} · Halaman: {error.pages} · Fase: {error.phase} · Penyebab:{' '}
          {error.cause}. Tidak ada tampilan pengganti sesuai kebijakan worksheet
          asli — muat ulang setelah masalah jaringan/konfigurasi atasi.
        </p>
      </div>
    );
  }

  const pxW = pageSizeDef.w * scale;
  const pxH = pageSizeDef.h * scale;

  return (
    <div ref={containerRef} className="w-full space-y-6">
      {form.pages.map((p) => {
        const label = printedPageLabels[p] ?? String(p);
        const pageItems = items.filter((it) => it.page === p);
        const fieldById = new Map(form.fields.map((f) => [f.id, f] as const));
        return (
          <div key={p} id={`hlm-${label}`} className="scroll-mt-32">
            <div className="mb-1.5 flex items-center justify-between px-0.5">
              <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                Halaman asli {label} · PDF hlm {p}
              </span>
              <span className="text-[10px] text-slate-400">
                {pageItems.filter((it) => it.kind === 'text').length} isian ·{' '}
                {pageItems.filter((it) => it.kind === 'circle').length} lingkaran
              </span>
            </div>
            {/* pembungkus scroll horizontal untuk zoom besar — halaman tidak terpotong */}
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
                  ref={setCanvas(p)}
                  className="absolute left-0 top-0 h-full w-full rounded border border-slate-300 bg-white"
                />
                {/* Overlay SVG — viewBox pt halaman; satu transformasi skala */}
                {scale > 0 && (
                  <svg
                    className="pointer-events-none absolute left-0 top-0"
                    width={pxW}
                    height={pxH}
                    viewBox={`0 0 ${pageSizeDef.w} ${pageSizeDef.h}`}
                    aria-hidden="true"
                  >
                    {pageItems.map((it) =>
                      it.kind === 'text' && it.role === 'derived' ? (
                        <text
                          key={it.fieldId}
                          x={it.cx}
                          y={pageSizeDef.h - it.baselineY}
                          textAnchor="middle"
                          fontSize={it.size}
                          fontWeight={700}
                          fontFamily={FILL_FONT_STACK}
                          fill={it.color === 'fill' ? FILL_COLOR : FILL_COLOR_DERIVED}
                        >
                          {it.text}
                        </text>
                      ) : it.kind === 'circle' ? (
                        <ellipse
                          key={it.fieldId}
                          cx={it.cx}
                          cy={pageSizeDef.h - it.cy}
                          rx={it.rx}
                          ry={it.ry}
                          fill="none"
                          stroke={FILL_COLOR}
                          strokeWidth={CIRCLE_STROKE}
                        />
                      ) : null,
                    )}
                  </svg>
                )}
                {/* Input transparan rata tengah — nilai dari item, tulis mentah */}
                {scale > 0 &&
                  pageItems.map((it) => {
                    if (it.kind !== 'text' || it.role !== 'input') return null;
                    const field = fieldById.get(it.fieldId);
                    if (!field) return null;
                    const css = fillInputBoxCss(pageSizeDef.h, fillInputBoxPt(field.line, it.size), scale);
                    const value = focusedId === it.fieldId ? getEditText(it.fieldId) : it.text;
                    return (
                      <input
                        key={it.fieldId}
                        type="text"
                        value={value}
                        onChange={(e) => onFieldInput(it.fieldId, e.target.value)}
                        onFocus={() => setFocusedId(it.fieldId)}
                        onBlur={() => setFocusedId(null)}
                        aria-label={field.note}
                        /* Tooltip provenance (aturan operator): hover isian
                           teks → keterangan APA yang harus diisi + sumber. */
                        title={`${field.note}${field.storeKey ? ` · kunci store: ${field.storeKey}` : ''}`}
                        className="absolute border-0 bg-transparent p-0 text-center outline-none cursor-help"
                        style={{
                          left: css.left,
                          top: css.top,
                          width: css.width,
                          height: css.height,
                          fontSize: it.size * scale,
                          lineHeight: `${css.height}px`,
                          fontFamily: FILL_FONT_STACK,
                          fontWeight: 700,
                          color: FILL_COLOR,
                          caretColor: FILL_COLOR,
                        }}
                      />
                    );
                  })}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
