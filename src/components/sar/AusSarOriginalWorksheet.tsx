'use client';

/**
 * PANEL WORKSHEET ASLI (profil AusSAR) — merender lembar kerja ASLI (SVG vektor
 * hasil digitasi halaman Appendix K IAMSAR Vol II 2022 / lembar EST Basarnas di
 * public/worksheets/) di PALING ATAS panel tab, dengan OVERLAY NILAI hasil
 * hitung aplikasi pada posisi kotak isian lembar aslinya.
 *
 * Nilai overlay BISA DIKLIK bila bersumber tabel/kurva appendix (Wu, Fw, Fs,
 * Fv, POD …) → membuka dialog Manual SAR AUS pada tabel/sel rujukan lewat
 * TableRefContext (infrastruktur klik-nilai yang sama dengan worksheet di
 * bawah panel). Chip tanpa rujukan tampil pasif (tooltip saja).
 *
 * ATURAN TIPOGRAFI (permintaan user):
 *  - Setiap chip harus FIT dulu di tempatnya: chip disusutkan bila lebarnya
 *    melebihi area kosong di sekitar titik isian (sampai chip terdekat pada
 *    baris yang sama, atau tepi lembar).
 *  - Ukuran font TERKECIL hasil penyusutan di worksheet tab INI dijadikan
 *    acuan SERAGAM untuk semua chip di tab tersebut (per-tab, bukan global —
 *    tiap tab boleh punya ukuran font berbeda sesuai worksheet-nya).
 *  - Chip selalu di-CENTER tepat di tengah area isian (translate -50%,-50%).
 *
 * Registry lembar + builder nilai: src/methods/aussar/originalWorksheets.ts.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollText, MousePointerClick } from 'lucide-react';
import { useTableRef } from './TableRefContext';
import {
  AUS_SAR_ORIGINAL_WORKSHEETS,
  type AusSarWsDocId,
  type WorksheetOverlayValue,
} from '@/methods/aussar/originalWorksheets';
import { OVERLAY_FONT_BASE } from '@/methods/aussar/overlayFont';
import { cn } from '@/lib/utils';

interface Props {
  docId: AusSarWsDocId;
  values: WorksheetOverlayValue[];
}

/** Toleransi jarak vertikal (persen tinggi lembar) untuk menganggap 2 chip sebaris. */
const ROW_TOLERANCE = 1.6;
/** MarginMinimum horizontal (persen lebar lembar) antara dua chip sebaris. */
const GAP_MARGIN = 1.2;

/**
 * Hitung ukuran font minimum (px) agar semua chip fit:
 * untuk tiap chip, batas kiri/kanan bebas = chip terdekat pada baris yang sama
 * (atau tepi lembar 0%/100%); lebar chip natural harus <= jarak bebas itu.
 */
function computeRequiredFont(
  values: WorksheetOverlayValue[],
  widthsPx: number[],
  containerWidthPx: number,
): number {
  if (!values.length || containerWidthPx <= 0) return OVERLAY_FONT_BASE;
  const pxPerPct = containerWidthPx / 100;
  let minFont = OVERLAY_FONT_BASE;

  values.forEach((v, i) => {
    const natural = widthsPx[i] ?? 0;
    if (natural <= 0 || !Number.isFinite(v.x) || !Number.isFinite(v.y)) return;
    // Batas bebas horizontal: chip sebaris terdekat kiri & kanan, atau tepi lembar.
    let leftBound = 0;
    let rightBound = 100;
    values.forEach((o, j) => {
      if (i === j || !Number.isFinite(o.x) || !Number.isFinite(o.y)) return;
      if (Math.abs(o.y - v.y) > ROW_TOLERANCE) return;
      if (o.x < v.x && o.x > leftBound) leftBound = o.x;
      if (o.x > v.x && o.x < rightBound) rightBound = o.x;
    });
    // Jarak bebas dari titik tengah ke masing-masing batas (chip di-center).
    const freeLeft = v.x - leftBound - GAP_MARGIN;
    const freeRight = rightBound - v.x - GAP_MARGIN;
    const freePct = Math.max(2.5, Math.min(freeLeft, freeRight));
    const allowedPx = freePct * pxPerPct;
    if (natural > allowedPx) {
      minFont = Math.min(minFont, OVERLAY_FONT_BASE * (allowedPx / natural));
    }
  });
  return Math.max(5.5, minFont);
}

export default function AusSarOriginalWorksheet({ docId, values }: Props) {
  const def = AUS_SAR_ORIGINAL_WORKSHEETS[docId];
  const openTableRef = useTableRef();

  // Ukuran font seragam TAB INI = ukuran terkecil yang dibutuhkan worksheet
  // ini agar semua chip fit di tempatnya (per-tab, bukan global).
  const [uniformFont, setUniformFont] = useState(OVERLAY_FONT_BASE);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);
  const signature = useMemo(() => values.map((v) => `${v.id}:${v.display}`).join('|'), [values]);

  useEffect(() => {
    // Ukur lebar natural tiap chip pada font dasar, lalu ambil ukuran font
    // terkecil yang masih memuat semua chip worksheet ini → jadi acuan seragam
    // seluruh chip di tab ini.
    const container = containerRef.current;
    const measure = measureRef.current;
    if (!container || !measure) return;
    const spans = Array.from(measure.querySelectorAll<HTMLElement>('[data-m]'));
    const widths = spans.map((s) => s.offsetWidth + 10); // +padding & border chip
    setUniformFont(computeRequiredFont(values, widths, container.offsetWidth));
    // Dependensi: signature nilai (teks/urutan) — ukuran font sengaja tidak
    // masuk dependensi agar tidak terjadi loop pengukuran.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, docId]);

  const chipStyle = useCallback(
    (v: WorksheetOverlayValue): React.CSSProperties => ({
      left: `${v.x}%`,
      top: `${v.y}%`,
      fontSize: `${uniformFont}px`,
    }),
    [uniformFont],
  );

  if (!def) return null;
  const clickable = values.filter((v) => v.request).length;

  return (
    <section aria-label={`Worksheet asli — ${def.title}`} className="space-y-2 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <ScrollText className="h-4 w-4 text-slate-600" />
          <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
            Worksheet asli — {def.title}
          </h3>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">
            {def.source} · overlay nilai aplikasi
          </span>
          <span className="inline-flex items-center gap-1 rounded bg-orange-50 px-1.5 py-0.5 text-[9px] font-bold text-orange-700 border border-orange-200">
            <MousePointerClick className="h-3 w-3" />
            {clickable} nilai bisa diklik → tabel/kurva appendix
          </span>
          <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[9px] font-bold text-sky-700 border border-sky-200">
            font overlay tab ini: {uniformFont.toFixed(1)}px (seragam, acuan fit terkecil)
          </span>
        </div>
      </div>

      <div className="relative w-full rounded-lg border border-slate-300 bg-white shadow-sm overflow-hidden">
        <img
          src={def.file}
          alt={`Worksheet asli — ${def.title}`}
          className="block w-full h-auto select-none pointer-events-none"
          draggable={false}
        />
        {/* Pengukur lebar natural chip pada font dasar (tak terlihat). */}
        <div
          ref={measureRef}
          aria-hidden
          className="absolute -top-[9999px] -left-[9999px] opacity-0 pointer-events-none"
        >
          {values.map((v) => (
            <span
              key={`m-${v.id}`}
              data-m
              className="inline-block whitespace-nowrap rounded border px-1 py-[1px] font-mono font-bold"
              style={{ fontSize: `${OVERLAY_FONT_BASE}px` }}
            >
              {v.display}
            </span>
          ))}
        </div>
        {/* Overlay nilai: koordinat persen = pusat area isian lembar asli.
            Chip selalu di-center (translate -50%,-50%) dengan font seragam. */}
        <div ref={containerRef} className="absolute inset-0">
          {values.map((v) => (
            <button
              key={v.id}
              type="button"
              title={`${v.label}${v.request ? ' — klik untuk buka tabel/kurva di Manual SAR AUS' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (v.request) openTableRef(v.request as Parameters<typeof openTableRef>[0]);
              }}
              className={cn(
                'absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap',
                'rounded border px-1 py-[1px] leading-tight font-mono font-bold',
                v.request
                  ? 'border-orange-400 bg-orange-50/95 text-orange-900 shadow-sm cursor-pointer hover:bg-orange-100 hover:shadow'
                  : 'border-slate-300 bg-sky-50/90 text-sky-900 cursor-help',
              )}
              style={chipStyle(v)}
            >
              {v.display}
            </button>
          ))}
        </div>
      </div>
      <p className="text-[10px] leading-relaxed text-slate-500">
        Lembar kerja asli (hak cipta IMO/ICAO — Appendix K IAMSAR Vol II 2022; lembar EST
        Basarnas) dirender dari PDF ter-digitasi, dengan overlay nilai hasil hitung aplikasi
        tepat di tengah area isian masing-masing. Ukuran font overlay tiap tab{' '}
        <span className="font-bold">diseragamkan di dalam tab tersebut</span> mengikuti
        ukuran terkecil yang masih memuat semua nilai (auto-fit per chip). Chip{' '}
        <span className="font-bold text-orange-700">oranye</span> = nilai bersumber tabel/kurva
        appendix — klik untuk membuka panel verifikasi di Manual SAR AUS; chip{' '}
        <span className="font-bold text-sky-700">biru</span> = nilai input/hasil hitungan
        (arahkan kursor untuk keterangan).
      </p>
    </section>
  );
}
