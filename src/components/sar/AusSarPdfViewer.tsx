'use client';

/**
 * PENAMPIL PDF AUS SAR (pdf.js) — pengganti iframe viewer bawaan browser pada
 * dialog Manual SAR AUS.
 *
 * Keluhan operator: iframe memakai penampil PDF browser (thumbnail sisi kiri +
 * toolbar atas) sehingga isi PDF TIDAK full area. Komponen ini merender halaman
 * PDF langsung ke canvas (loader & cache bitmap yang sama dengan worksheet
 * asli) — TANPA thumbnail, TANPA toolbar:
 *  - Halaman fit PENUH di area penampil (seluruh isi terlihat sejak awal).
 *  - Zoom dengan SCROLL MOUSE (roda naik/turun, zoom ke arah kursor).
 *  - Geser (drag) untuk memindahkan halaman — kursor grab/grabbing.
 *  - Ganti dokumen/halaman → fit ulang otomatis (halaman rujukan selalu tampak).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  isRenderCancelledException,
  loadOriginalPdf,
  peekOriginalPdf,
  PdfPageError,
  renderOriginalPage,
} from '@/lib/pdf/originalPageLoader';

interface Props {
  /** URL PDF sumber (R2) — TANPA fragment #page (halaman dikirim terpisah). */
  url: string;
  /** Halaman aktif (1-based) — null = halaman awal dokumen (hal. 1). */
  page: number | null;
  title: string;
  /** Label halaman untuk panel error (mis. "K-3"). */
  pageLabel?: string;
}

const MIN_SCALE = 0.2;
const MAX_SCALE = 6;
/** Sensitivitas roda mouse — exp sehingga zoom terasa proporsional. */
const WHEEL_FACTOR_PER_TICK = 0.0018;
/** Margin minimal halaman tetap terlihat saat digeser (px). */
const PAN_MARGIN = 32;
/** Jarak halaman dari tepi saat fit (px). */
const FIT_PAD = 16;

export default function AusSarPdfViewer({ url, page, title, pageLabel }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const initialDoc = peekOriginalPdf(url);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(initialDoc);
  const loadedUrlRef = useRef<string | null>(initialDoc ? url : null);
  const [error, setError] = useState<string | null>(null);
  /** Ukuran halaman dalam pt (pdf.js viewport scale 1). */
  const [ptSize, setPtSize] = useState<{ w: number; h: number } | null>(null);
  const [scale, setScale] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });

  // Ref sinkron state (handler wheel/drag bekerja tanpa closure basi)
  const scaleRef = useRef(0);
  const offsetRef = useRef({ x: 0, y: 0 });
  const boxRef = useRef({ w: 0, h: 0 });
  const ptSizeRef = useRef<{ w: number; h: number } | null>(null);
  const dragRef = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);
  useEffect(() => { scaleRef.current = scale; }, [scale]);
  useEffect(() => { offsetRef.current = offset; }, [offset]);
  useEffect(() => { boxRef.current = box; }, [box]);
  useEffect(() => { ptSizeRef.current = ptSize; }, [ptSize]);

  // ---- muat dokumen (cache modul dibagi seluruh penampil/worksheet) ----
  useEffect(() => {
    if (doc && loadedUrlRef.current === url) return;
    let cancelled = false;
    setError(null);
    loadOriginalPdf(url)
      .then((d) => {
        if (!cancelled) {
          loadedUrlRef.current = url;
          setDoc(d);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const pe = err instanceof PdfPageError ? err : new PdfPageError('parse', err instanceof Error ? err.message : String(err));
        setError(`${pe.phase}: ${pe.message}`);
      });
    return () => { cancelled = true; };
  }, [url, doc]);

  // ---- halaman aktif → ukuran pt ----
  useEffect(() => {
    if (!doc || !page) { setPtSize(null); return; }
    let cancelled = false;
    setPtSize(null);
    doc.getPage(page)
      .then((p) => {
        if (cancelled) return;
        const v = p.getViewport({ scale: 1 });
        setPtSize({ w: v.width, h: v.height });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      });
    return () => { cancelled = true; };
  }, [doc, page]);

  // ---- ukur kontainer (fit ulang saat area berubah) ----
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 0 && r.height > 0) setBox({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** Fit penuh: seluruh halaman terlihat di tengah area penampil. */
  const fitToBox = useCallback((b: { w: number; h: number }, pt: { w: number; h: number }) => {
    const fit = Math.min((b.w - FIT_PAD * 2) / pt.w, (b.h - FIT_PAD * 2) / pt.h);
    const s = Math.max(MIN_SCALE, Math.min(MAX_SCALE, fit));
    setScale(s);
    scaleRef.current = s;
    const o = { x: (b.w - pt.w * s) / 2, y: (b.h - pt.h * s) / 2 };
    setOffset(o);
    offsetRef.current = o;
  }, []);

  // Halaman/ukuran kontainer berganti → fit ulang (rujukan selalu terlihat utuh)
  const fittedKeyRef = useRef('');
  useEffect(() => {
    if (!ptSize || box.w <= 0 || box.h <= 0) return;
    const key = `${url}#${page}@${Math.round(box.w)}x${Math.round(box.h)}`;
    if (fittedKeyRef.current === key) return;
    fittedKeyRef.current = key;
    fitToBox(box, ptSize);
  }, [url, page, ptSize, box, fitToBox]);

  const refit = useCallback(() => {
    const pt = ptSizeRef.current;
    const b = boxRef.current;
    if (pt && b.w > 0 && b.h > 0) {
      fittedKeyRef.current = `${url}#${page}@${Math.round(b.w)}x${Math.round(b.h)}`;
      fitToBox(b, pt);
    }
  }, [url, page, fitToBox]);

  // ---- render halaman ke canvas (skala×dpr tajam; bitmap cache per skala) ----
  useEffect(() => {
    if (!doc || !page || scale <= 0 || !canvasRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        await renderOriginalPage(doc, page, canvasRef.current!, scale, url);
      } catch (err) {
        if (cancelled || isRenderCancelledException(err)) return;
        setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => { cancelled = true; };
  }, [doc, page, scale, url]);

  // ---- zoom roda mouse (listener non-passive — preventDefault) ----
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const prev = scaleRef.current;
      const pt = ptSizeRef.current;
      if (prev <= 0 || !pt) return;
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = Math.exp(-e.deltaY * WHEEL_FACTOR_PER_TICK);
      const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev * factor));
      if (next === prev) return;
      const k = next / prev;
      scaleRef.current = next;
      setScale(next);
      // titik di bawah kursor tetap diam — zoom ke arah kursor
      const o = {
        x: mx - (mx - offsetRef.current.x) * k,
        y: my - (my - offsetRef.current.y) * k,
      };
      setOffset(clampOffset(o, next, pt, boxRef.current));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // ---- geser (drag) via pointer events — mouse & touch ----
  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragRef.current = { px: e.clientX, py: e.clientY, ox: offsetRef.current.x, oy: offsetRef.current.y };
    setDragging(true);
    try { containerRef.current?.setPointerCapture(e.pointerId); } catch { /* abaikan */ }
  }, []);
  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    const pt = ptSizeRef.current;
    if (!d || !pt) return;
    const o = { x: d.ox + (e.clientX - d.px), y: d.oy + (e.clientY - d.py) };
    setOffset(clampOffset(o, scaleRef.current, pt, boxRef.current));
  }, []);
  const endDrag = useCallback(() => { dragRef.current = null; setDragging(false); }, []);

  const pxW = ptSize ? ptSize.w * scale : 0;
  const pxH = ptSize ? ptSize.h * scale : 0;

  return (
    <div
      ref={containerRef}
      className="relative flex-1 min-h-0 w-full overflow-hidden bg-slate-200 select-none touch-none"
      style={{ cursor: dragging ? 'grabbing' : 'grab' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={refit}
      title="Scroll mouse = zoom · tahan & geser = pindah · klik dua kali = fit"
    >
      {error ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-red-50 p-6 text-center">
          <div className="text-xs font-bold text-red-800">PDF gagal dirender — {title}{pageLabel ? ` (hal. ${pageLabel})` : ''}</div>
          <div className="max-w-md text-[10px] text-red-700">Penyebab: {error}. Muat ulang dialog setelah koneksi stabil.</div>
        </div>
      ) : !doc || !ptSize ? (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-500">
          Memuat PDF…
        </div>
      ) : (
        <div
          className="absolute left-0 top-0 bg-white shadow-lg"
          style={{ width: pxW, height: pxH, transform: `translate(${offset.x}px, ${offset.y}px)` }}
        >
          <canvas ref={canvasRef} className="block h-full w-full" />
        </div>
      )}
    </div>
  );
}

/** Jaga halaman tetap tersentuh area penampil (tidak hilang tergeser). */
function clampOffset(
  o: { x: number; y: number },
  scale: number,
  pt: { w: number; h: number },
  b: { w: number; h: number },
): { x: number; y: number } {
  const pxW = pt.w * scale;
  const pxH = pt.h * scale;
  const minX = PAN_MARGIN - pxW;
  const maxX = b.w - PAN_MARGIN;
  const minY = PAN_MARGIN - pxH;
  const maxY = b.h - PAN_MARGIN;
  return {
    x: Math.min(Math.max(o.x, minX), Math.max(maxX, minX)),
    y: Math.min(Math.max(o.y, minY), Math.max(maxY, minY)),
  };
}
