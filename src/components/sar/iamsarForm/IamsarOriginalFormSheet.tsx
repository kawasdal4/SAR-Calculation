'use client';

/**
 * SHEET FORM ASLI — latar halaman PDF asli (pdf.js, skala tetap) + overlay
 * nilai pada koordinat poin PDF (sistem koordinat tunggal layar & ekspor).
 *
 * ATURAN KERAS:
 *  - Label/judul/nomor baris/instruksi datang DARI HALAMAN ASLI (canvas) —
 *    komponen ini hanya menempatkan NILAI di atas garis isian asli.
 *  - Gagal memuat → panel error (nama form, halaman, penyebab) — TIDAK ada
 *    tampilan pengganti (aturan 3).
 *  - Dokumen dimuat runtime dari R2 (env), tidak pernah di-bundle (aturan 4).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  loadOriginalPdf,
  PdfPageError,
  renderOriginalPage,
} from '@/lib/pdf/originalPageLoader';
import { formLineToScreenBox, type IamsarFormField } from '@/methods/iamsar/forms/types';

export interface IamsarFormSheetProps {
  /** Judul ASLI form (verbatim dari halaman) — untuk identitas & error. */
  title: string;
  docUrl: string | null;
  fields: readonly IamsarFormField[];
  pageSize: { w: number; h: number };
  pages: readonly number[];
  printedPageLabels: Record<number, string>;
  /** Nilai overlay (satu sumber kebenaran: resolveK13FieldValue). */
  getFieldValue: (field: IamsarFormField) => string;
  /** Commit input pengguna (field.storeKey → store). */
  onFieldInput: (field: IamsarFormField, value: string) => void;
}

type SheetError = { title: string; pages: string; phase: string; cause: string };

export default function IamsarOriginalFormSheet({
  title,
  docUrl,
  fields,
  pageSize,
  pages,
  printedPageLabels,
  getFieldValue,
  onFieldInput,
}: IamsarFormSheetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number>(0);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<SheetError | null>(null);
  const canvasRefs = useRef(new Map<number, HTMLCanvasElement>());
  const pagesLabel = pages.map((p) => printedPageLabels[p] ?? String(p)).join('/');

  // ukuran lembar → skala tetap (px per pt) — satu transformasi untuk semua
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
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
      // pdf.js v6: destroy opsional pada proxy (type luas) — aman bila tak ada
      (docLocal as unknown as { destroy?: () => Promise<void> })?.destroy?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docUrl]);

  const scale = useMemo(
    () => (width > 40 ? width / pageSize.w : 0),
    [width, pageSize.w],
  );

  // render semua halaman ketika doc/scale berubah
  useEffect(() => {
    if (!doc || scale <= 0) return;
    let cancelled = false;
    (async () => {
      for (const p of pages) {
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
  }, [doc, scale, pages, title, pagesLabel]);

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
          dikonfigurasi (env <code className="font-mono">NEXT_PUBLIC_R2_IAMSAR_BASE</code>{' '}
          kosong di lingkungan ini). Tidak ada tampilan pengganti sesuai kebijakan
          worksheet asli — perbaiki konfigurasi lalu muat ulang.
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

  return (
    <div ref={containerRef} className="w-full space-y-4">
      {pages.map((p) => {
        const pageFields = fields.filter((f) => f.page === p);
        return (
          <div key={p} className="relative mx-auto" style={{ width: pageSize.w * scale || undefined, height: pageSize.h * scale || undefined }}>
            <canvas
              ref={setCanvas(p)}
              className="absolute left-0 top-0 h-full w-full rounded border border-slate-300 bg-white"
            />
            <div className="absolute inset-0">
              {pageFields.map((f) => {
                if (f.kind === 'unbound') {
                  // terkalibrasi, ikatan menyusul (store v2/engine) — tanpa input hantu
                  return null;
                }
                const box = formLineToScreenBox(f.line, pageSize.h, scale);
                const value = getFieldValue(f);
                if (f.kind === 'input') {
                  return (
                    <input
                      key={f.id}
                      type="text"
                      value={value}
                      onChange={(e) => onFieldInput(f, e.target.value)}
                      aria-label={f.id}
                      className="absolute bg-transparent font-mono text-slate-900 outline-none focus:bg-emerald-50/70"
                      style={{
                        left: box.left,
                        top: box.top,
                        width: box.width,
                        height: box.height,
                        fontSize: Math.max(9.5 * scale, 9),
                        lineHeight: `${box.height}px`,
                        paddingLeft: 2 * scale,
                      }}
                    />
                  );
                }
                return (
                  <span
                    key={f.id}
                    className="absolute flex items-end bg-transparent font-mono font-semibold text-slate-900"
                    style={{
                      left: box.left,
                      top: box.top,
                      width: box.width,
                      height: box.height,
                      fontSize: Math.max(9.5 * scale, 9),
                      paddingLeft: 2 * scale,
                      paddingBottom: 1.5 * scale,
                    }}
                  >
                    {value}
                  </span>
                );
              })}
            </div>
            <div className="absolute -bottom-5 left-0 text-[9px] text-slate-400">
              Halaman asli {printedPageLabels[p] ?? p} · PDF hlm {p} · skala {(scale * 100).toFixed(0)}%
            </div>
          </div>
        );
      })}
    </div>
  );
}
