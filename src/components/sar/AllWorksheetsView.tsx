'use client';

/**
 * TAB "SEMUA WORKSHEET" (profil AusSAR) — daftar berurutan WORKSHEET ASLI
 * (lembar PDF appendix + overlay nilai aplikasi, komponen AusSarOriginalWorksheet)
 * yang DIPAKAI pada penghitungan, ditambah companion vektornya:
 *
 *   1. AWA + papan manuver (MoBo) vektor hasil AWA
 *   2. ADW + UPS scan asli hasil vektor ADW
 *   3. ASW + MoBo vektor hasil ASW
 *   4. Worksheet 1 + Peta Laut tergambar vektor hasil WS 1
 *   5. WS 2 / WS 3 / WS 8 — hanya yang digunakan (semua lembar SRU)
 *   6. Worksheet alokasi aset udara (semua lembar bila SRU > 1)
 *   7. Worksheet alokasi aset laut  (semua lembar bila SRU > 1)
 *   8. Form Renops
 *   9. Form Briefing & De-Briefing
 *
 * Urutan versi DARAT (lokasi hasil ADW di darat — deteksi peta otomatis di
 * page.tsx): AWA+MoBo → ADW+UPS → WS 4 → WS 3 → Alokasi Aset Udara →
 * Renops → Briefing & De-Briefing.
 *
 * CETAK:
 *  - Tombol "Cetak Semua Worksheet Asli" — mencetak hanya lembar asli +
 *    overlay nilainya (fit satu halaman per lembar, TANPA keterangan apa pun —
 *    label seksi/lembar SRU tidak ikut). Mekanisme: portal tersembunyi
 *    .aw-print-root dirender saat mencetak, sisanya display:none via CSS.
 *  - Tiap lembar asli punya tombol "Cetak lembar ini" bawaan
 *    AusSarOriginalWorksheet (printOriginalWorksheet — fit satu halaman).
 *
 * Konten seksi dikirim dari page.tsx lewat prop `sections` (array AllWsSection)
 * karena overlay & companion (MoBo/UPS/Peta Laut) membutuhkan state halaman.
 */

import React from 'react';
import { createPortal } from 'react-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Printer, FileCheck } from 'lucide-react';
import AusSarOriginalWorksheet from './AusSarOriginalWorksheet';
import BriefingForm from './BriefingForm';
import RenopsForm from './RenopsForm';
import type { WorksheetOverlayValue, AusSarWsDocId } from '@/methods/aussar/originalWorksheets';
import type { LatLng } from '@/lib/sar/sarCalculations';
import type { DatumResults } from './DatumWorksheet';
import type { SearchPlanResults } from './SearchPlanWorksheet';

/** Satu lembar worksheet asli (1 SRU = 1 lembar untuk WS 2/3/8 & alokasi aset). */
export interface AllWsOriginalSheet {
  key: string;
  /** Label lembar di layar (mis. "Lembar SRU 1: HR-3604") — TIDAK ikut tercetak. */
  label: string;
  /** Nilai overlay lembar asli (hasil builder build*Overlays). */
  values: WorksheetOverlayValue[];
}

export interface AllWsSection {
  id: string;
  /** docId lembar asli; null = seksi form (renops/briefing) tanpa lembar asli. */
  docId: AusSarWsDocId | null;
  /** Judul seksi di layar (print:hidden — tidak ikut tercetak). */
  title: string;
  description?: string;
  /** false = worksheet tidak dipakai penghitungan → tidak tampil. */
  used: boolean;
  sheets: AllWsOriginalSheet[];
  /** Companion di bawah lembar asli: MoBo / UPS scan / Peta Laut (layar saja). */
  companion?: React.ReactNode;
  /** Seksi form (bukan lembar asli): 'renops' | 'briefing'. */
  form?: 'renops' | 'briefing';
}

interface AllWorksheetsViewProps {
  /** Urutan seksi + konten lembar asli — disusun page.tsx (versi laut/darat). */
  sections: AllWsSection[];
  lkp: LatLng;
  datumResults: DatumResults | null;
  searchResults: SearchPlanResults | null;
  aswDirFrom: number;
  aswSpeed: number;
  className?: string;
}

/** Lebar render portal cetak (px) — lembar asli digambar pada lebar ini. */
const PRINT_ROOT_W = 900;

/** Area konten A4 portrait dengan margin @page (96 dpi) — sama dengan printOriginalWorksheet. */
const A4_CONTENT_W_PX = Math.round(((210 - 12) * 96) / 25.4);
const A4_CONTENT_H_PX = Math.round(((297 - 12) * 96) / 25.4);
const MIN_ZOOM = 0.2;

export default function AllWorksheetsView({
  sections,
  lkp,
  datumResults,
  searchResults,
  aswDirFrom,
  aswSpeed,
  className = '',
}: AllWorksheetsViewProps) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => {
    setMounted(true);
  }, []);

  /** true saat mencetak semua worksheet asli — portal .aw-print-root dirender. */
  const [printingAll, setPrintingAll] = React.useState(false);
  const printRootRef = React.useRef<HTMLDivElement | null>(null);

  const usedSections = React.useMemo(() => sections.filter((s) => s.used), [sections]);

  // Cetak semua worksheet asli: tunggu portal dirender + lembar PDF digambar,
  // ukur & zoom tiap lembar fit satu halaman A4, lalu buka dialog cetak.
  React.useEffect(() => {
    if (!printingAll) return;
    let cancelled = false;
    let afterPrint: (() => void) | null = null;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const root = printRootRef.current;
      const html = document.documentElement;
      if (root) {
        const targets = Array.from(root.querySelectorAll<HTMLElement>('.aw-print-original'));
        for (const el of targets) {
          const contentW = el.offsetWidth;
          const contentH = el.scrollHeight;
          const zoom = contentW > 0 && contentH > 0
            ? Math.max(MIN_ZOOM, Math.min(1, A4_CONTENT_W_PX / contentW, A4_CONTENT_H_PX / contentH))
            : 1;
          el.style.zoom = zoom.toFixed(3);
        }
        html.classList.add('sar-aw-printing');
        afterPrint = () => {
          html.classList.remove('sar-aw-printing');
          for (const el of targets) el.style.removeProperty('zoom');
          setPrintingAll(false);
        };
        window.addEventListener('afterprint', afterPrint, { once: true });
        window.print();
        // Fallback bila event afterprint tidak terpicu (dialog dibatalkan tanpa event di sebagian browser).
        window.setTimeout(() => afterPrint?.(), 1500);
      } else {
        setPrintingAll(false);
      }
    }, 1600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (afterPrint) window.removeEventListener('afterprint', afterPrint);
    };
  }, [printingAll]);

  if (!mounted) {
    return (
      <div className="p-8 text-center text-slate-500 font-sans text-[11px] bg-white rounded-lg border border-slate-200">
        Memuat seluruh worksheet asli operasi SAR...
      </div>
    );
  }

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Banner & tombol cetak (layar saja) */}
      <Card className="border-slate-300 shadow-sm bg-slate-50 print:hidden">
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileCheck className="h-5 w-5 text-emerald-600" />
            <div>
              <h2 className="text-[11px] font-bold text-slate-900">
                Worksheet Asli yang Digunakan pada Penghitungan
              </h2>
              <p className="text-[11px] text-slate-600">
                Hanya worksheet asli + lembar yang terpakai; tiap lembar punya tombol cetak sendiri (fit satu halaman, tanpa keterangan).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPrintingAll(true)}
            disabled={usedSections.every((s) => s.docId === null || s.sheets.length === 0)}
            className="flex items-center gap-2 text-[11px] bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-semibold px-4 py-2 rounded-lg shadow-sm transition-colors"
            title="Cetak semua worksheet asli pada tab ini beserta nilai overlaynya — fit ke kertas, tanpa keterangan"
          >
            <Printer className="h-4 w-4" /> Cetak Semua Worksheet Asli
          </button>
        </CardContent>
      </Card>

      {/* Seksi berurutan */}
      <div className="space-y-10">
        {usedSections.map((section) => (
          <section key={section.id} id={`aw-sec-${section.id}`} className="scroll-mt-6">
            <div className="mb-2 print:hidden">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 bg-slate-100 border border-slate-200 px-2 py-1 rounded">
                {section.title}
              </span>
              {section.description ? (
                <p className="text-[11px] text-slate-500 mt-1">{section.description}</p>
              ) : null}
            </div>

            {/* Lembar asli (full container) — tiap lembar punya tombol cetak sendiri */}
            {section.docId !== null
              ? section.sheets.map((sheet, index) => (
                <div key={sheet.key} className={index > 0 ? 'mt-6' : ''}>
                  {sheet.label && section.sheets.length > 1 ? (
                    <p className="text-[11px] font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded px-2 py-1 mb-2 print:hidden">
                      {sheet.label}
                    </p>
                  ) : null}
                  <div className="aussar-original-full w-full">
                    <AusSarOriginalWorksheet
                      docId={section.docId as AusSarWsDocId}
                      values={sheet.values}
                    />
                  </div>
                </div>
              ))
              : null}

            {/* Seksi form (Renops / Briefing) */}
            {section.form === 'renops' ? (
              <RenopsForm
                lkp={lkp}
                datumResults={datumResults}
                searchResults={searchResults}
              />
            ) : null}
            {section.form === 'briefing' ? (
              <BriefingForm
                lkp={lkp}
                datumResults={datumResults}
                searchResults={searchResults}
                aswDirFrom={aswDirFrom}
                aswSpeed={aswSpeed}
              />
            ) : null}

            {/* Companion vektor (MoBo / UPS / Peta Laut) — layar saja */}
            {section.companion ? <div className="mt-4">{section.companion}</div> : null}
          </section>
        ))}
      </div>

      {/* Portal cetak SEMUA worksheet asli — hanya muncul saat mencetak; di
          layar disembunyikan, saat print selain portal di-display:none
          (globals.css .sar-aw-printing) sehingga hasil cetak hanya lembar
          asli + overlay, tanpa keterangan apa pun, satu lembar per halaman. */}
      {printingAll && typeof document !== 'undefined'
        ? createPortal(
          <div
            ref={printRootRef}
            className="aw-print-root"
            style={{ position: 'fixed', left: -20000, top: 0, width: PRINT_ROOT_W, background: '#fff' }}
            aria-hidden="true"
          >
            {usedSections
              .filter((s) => s.docId !== null && s.sheets.length > 0)
              .flatMap((section) => section.sheets.map((sheet) => (
                <div key={`${section.id}-${sheet.key}`} className="aw-print-original">
                  <AusSarOriginalWorksheet docId={section.docId as AusSarWsDocId} values={sheet.values} />
                </div>
              )))}
          </div>,
          document.body,
        )
        : null}
    </div>
  );
}
