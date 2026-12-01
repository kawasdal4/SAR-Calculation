'use client';

/**
 * PANEL WORKSHEET ASLI (profil AusSAR) — MEKANISME IAMSAR (bukan alur perhitungan
 * IAMSAR — hanya mekanisme render + jenis font + cara memposisikan overlay):
 *
 *  - Halaman PDF ASLI (R2) dirender pdf.js ke canvas tajam 2–3× perangkat
 *    (loader & cache bitmap yang sama dengan worksheet IAMSAR).
 *  - Overlay = SVG satu sistem koordinat pt (viewBox = ukuran halaman): nilai
 *    digambar sebagai teks Helvetica-Bold RATA TENGAH pada pusat KOTAK ISIAN
 *    terkalibrasi (ausSarBoxes.ts — hasil kalibrasi geometri PDF asli), tanpa
 *    chip/border/background (aturan gaya IAMSAR B.1).
 *  - Ukuran font fit dulu per kotak (metrik Helvetica-Bold), lalu ukuran
 *    TERKECIL hasil fit dijadikan ukuran SERAGAM seluruh teks overlay di tab
 *    tersebut (persis semantik "ukuran terkecil per form" IAMSAR).
 *  - Nilai yang bersumber tabel/kurva appendix BISA DIKLIK → dialog Manual SAR
 *    AUS pada tabel/sel rujukan (Wu → I-5/I-6, Fw → I-7, Fs → I-8, Fv → I-10,
 *    POD → Figure I-12 titik pulse orange, arus angin → Figure I-1, dst.).
 *  - Field kosong tidak digambar teksnya (aturan B.8) — hover menampilkan
 *    keterangan "Belum Terisi".
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollText, MousePointerClick } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  isRenderCancelledException,
  loadOriginalPdf,
  peekOriginalPdf,
  PdfPageError,
  renderOriginalPage,
} from '@/lib/pdf/originalPageLoader';
import { useTableRef } from './TableRefContext';
import {
  AUS_SAR_ORIGINAL_WORKSHEETS,
  type AusSarWsDocId,
  type WorksheetOverlayValue,
} from '@/methods/aussar/originalWorksheets';
import {
  AUS_SAR_BOXES,
  AUS_SAR_PAGE_SIZE,
  type AusSarBox,
} from '@/methods/aussar/ausSarBoxes';
import {
  FILL_COLOR,
  FILL_COLOR_DERIVED,
  FILL_FONT_SIZE,
  FILL_FONT_MIN,
  FILL_FONT_STEP,
  FILL_FONT_ABS_MIN,
  FILL_BASELINE_OFFSET,
  FILL_FONT_STACK,
  helveticaBoldTextWidth,
} from '@/methods/iamsar/forms/styleGuide';
import { cn } from '@/lib/utils';

interface Props {
  docId: AusSarWsDocId;
  values: WorksheetOverlayValue[];
}

interface LaidItem {
  key: string;
  cx: number;
  baselineSvgY: number;
  text: string;
  box: AusSarBox;
  fitSize: number;
  request: WorksheetOverlayValue['request'];
  label: string;
  /** Nilai kosong — tidak digambar, hanya tooltip hover. */
  empty: boolean;
}

export default function AusSarOriginalWorksheet({ docId, values }: Props) {
  const def = AUS_SAR_ORIGINAL_WORKSHEETS[docId];
  const openTableRef = useTableRef();

  const pageSize = AUS_SAR_PAGE_SIZE[docId] ?? { w: 595, h: 842 };
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [width, setWidth] = useState(0);
  const initialDoc = def ? peekOriginalPdf(def.docUrl) : null;
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(initialDoc);
  const [error, setError] = useState<string | null>(null);

  // Ukuran font seragam tab ini — dihitung dari fit terkecil seluruh item.
  const items = useMemo<LaidItem[]>(() => {
    if (!def) return [];
    const sheetBoxes = AUS_SAR_BOXES[docId] ?? {};
    const laid: LaidItem[] = [];
    for (const v of values) {
      const b = sheetBoxes[v.box ?? v.id];
      if (!b) continue;
      const text = (v.display ?? '').trim();
      const empty = !text || text === '—';
      // fit per kotak: kecilkan bertahap sampai muat (metrik Helvetica-Bold)
      let size = FILL_FONT_SIZE;
      const avail = Math.max(6, b.x1 - b.x0);
      while (size > FILL_FONT_ABS_MIN && helveticaBoldTextWidth(text || '0', size) > avail) {
        size -= FILL_FONT_STEP;
      }
      laid.push({
        key: v.id,
        cx: (b.x0 + b.x1) / 2,
        baselineSvgY: pageSize.h - b.y - FILL_BASELINE_OFFSET,
        text,
        box: b,
        fitSize: empty ? FILL_FONT_SIZE : size,
        request: v.request,
        label: v.label,
        empty,
      });
    }
    return laid;
  }, [def, docId, values, pageSize.h]);

  // Ukuran seragam tab ini = terkecil hasil fit seluruh item bernilai
  // (semantik IAMSAR: satu form satu ukuran — acuan fit terkecil).
  const uniformSize = useMemo(() => {
    const filled = items.filter((it) => !it.empty);
    if (!filled.length) return FILL_FONT_SIZE;
    return Math.max(FILL_FONT_MIN, Math.min(FILL_FONT_SIZE, Math.min(...filled.map((it) => it.fitSize))));
  }, [items]);

  // ukur lebar kontainer → skala fit (debounce 150 ms seperti IAMSAR)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let measured = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const apply = (w: number) => {
      if (w <= 0) return;
      if (measured) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => setWidth(w), 150);
        return;
      }
      measured = true;
      setWidth(w);
    };
    apply(el.getBoundingClientRect().width);
    const ro = new ResizeObserver((entries) => apply(entries[0]?.contentRect.width ?? 0));
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, []);

  // muat dokumen pdf.js (cache dibagi semua tab — peekOriginalPdf sinkron)
  useEffect(() => {
    if (!def) return;
    if (doc && doc === peekOriginalPdf(def.docUrl)) return;
    let cancelled = false;
    setError(null);
    loadOriginalPdf(def.docUrl)
      .then((d) => {
        if (!cancelled) setDoc(d);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const pe = err instanceof PdfPageError ? err : new PdfPageError('parse', err instanceof Error ? err.message : String(err));
        setError(`${pe.phase}: ${pe.message}`);
      });
    return () => {
      cancelled = true;
    };
  }, [def, doc]);

  const scale = width > 0 ? width / pageSize.w : 0;

  // render halaman ke canvas (bitmap cache per docUrl+page+scale)
  useEffect(() => {
    if (!doc || scale <= 0 || !canvasRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        await renderOriginalPage(doc, def?.pdfPage ?? 1, canvasRef.current!, scale, def?.docUrl);
      } catch (err) {
        if (cancelled || isRenderCancelledException(err)) return;
        setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, scale, def]);

  const openRef = useCallback(
    (req: NonNullable<WorksheetOverlayValue['request']>) => {
      openTableRef(req as Parameters<typeof openTableRef>[0]);
    },
    [openTableRef],
  );

  if (!def) return null;
  const clickable = values.filter((v) => v.request).length;
  const pxW = pageSize.w * scale;
  const pxH = pageSize.h * scale;

  return (
    <section aria-label={`Worksheet asli — ${def.title}`} className="space-y-2 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <ScrollText className="h-4 w-4 text-slate-600" />
          <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
            Worksheet asli — {def.title}
          </h3>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">
            {def.source} · overlay nilai aplikasi (mekanisme IAMSAR — teks rata tengah kotak isian)
          </span>
          <span className="inline-flex items-center gap-1 rounded bg-orange-50 px-1.5 py-0.5 text-[9px] font-bold text-orange-700 border border-orange-200">
            <MousePointerClick className="h-3 w-3" />
            {clickable} nilai bisa diklik → tabel/kurva appendix
          </span>
          <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[9px] font-bold text-sky-700 border border-sky-200">
            font overlay tab ini: {uniformSize.toFixed(2)} pt (seragam, acuan fit terkecil)
          </span>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-6 text-center">
          <div className="text-sm font-bold text-slate-900">Worksheet asli gagal dimuat — {def.title}</div>
          <p className="mt-1 text-xs text-slate-700">Penyebab: {error}. Muat ulang halaman setelah koneksi stabil.</p>
        </div>
      ) : (
        <div ref={containerRef} className="w-full overflow-x-auto rounded-lg">
          <div className="relative bg-white" style={{ width: pxW || undefined, height: pxH || undefined, minWidth: pxW || undefined }}>
            <canvas
              ref={canvasRef}
              className="absolute left-0 top-0 h-full w-full rounded border border-slate-300 bg-white"
            />
            {/* Overlay SVG — viewBox pt halaman; teks rata tengah kotak isian */}
            {scale > 0 && (
              <svg
                className="absolute left-0 top-0"
                width={pxW}
                height={pxH}
                viewBox={`0 0 ${pageSize.w} ${pageSize.h}`}
                aria-hidden="false"
              >
                {items.map((it) => {
                  if (it.empty) {
                    // Area hover field belum terisi — keterangan (aturan B.8 IAMSAR)
                    return (
                      <rect
                        key={`empty-${it.key}`}
                        x={it.box.x0}
                        y={it.baselineSvgY - 9}
                        width={Math.max(14, it.box.x1 - it.box.x0)}
                        height={13}
                        fill="transparent"
                        className="cursor-help"
                      >
                        <title>{`⚠️ Belum Terisi — ${it.label}. Isi parameter pada worksheet interaktif di bawah agar nilai muncul.`}</title>
                      </rect>
                    );
                  }
                  const clickable = Boolean(it.request);
                  return (
                    <g
                      key={it.key}
                      className={clickable ? 'cursor-pointer' : 'cursor-help'}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (it.request) openRef(it.request);
                      }}
                    >
                      <title>{`${it.label}${clickable ? ' — klik untuk buka tabel/kurva di Manual SAR AUS' : ''}`}</title>
                      <text
                        x={it.cx}
                        y={it.baselineSvgY}
                        textAnchor="middle"
                        fontSize={uniformSize}
                        fontWeight={700}
                        fontFamily={FILL_FONT_STACK}
                        fill={it.request ? FILL_COLOR_DERIVED : FILL_COLOR}
                        style={clickable ? { pointerEvents: 'none' } : undefined}
                      >
                        {it.text}
                      </text>
                      {/* Area klik selebar kotak — menutupi teks */}
                      <rect
                        x={it.box.x0}
                        y={it.baselineSvgY - uniformSize - 2}
                        width={Math.max(14, it.box.x1 - it.box.x0)}
                        height={uniformSize + 6}
                        fill="transparent"
                        className={clickable ? '' : 'pointer-events-none'}
                      />
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </div>
      )}
      <p className="text-[10px] leading-relaxed text-slate-500">
        Lembar kerja asli (IMO/ICAO — Appendix K IAMSAR Vol II 2022; lembar EST Basarnas)
        dirender dari PDF sumber dengan overlay nilai hasil hitung aplikasi pada pusat kotak
        isian terkalibrasi — gaya IAMSAR: teks Helvetica-Bold rata tengah, tanpa border. Ukuran
        font overlay tiap tab <span className="font-bold">diseragamkan di dalam tab</span> dari
        ukuran fit terkecil seluruh nilai. Nilai{' '}
        <span className="font-bold text-indigo-700">biru</span> = bersumber tabel/kurva appendix —
        klik untuk membuka panel verifikasi di Manual SAR AUS (POD membuka Figure I-12 dengan
        titik pulse oranye); <span className="font-bold text-slate-700">biru tua</span> = input /
        hasil hitungan lain.
      </p>
    </section>
  );
}
