'use client';

/**
 * TAB BAR PROFIL IAMSAR — baris navigasi milik profil IAMSAR.
 *
 * Sebelumnya TabsList container terpadu DIPAKAI BERSAMA kedua profil, sehingga
 * profil IAMSAR menampilkan label tab AusSAR (WS 1/WS 2/WS 8, "1. AWA + MoBo",
 UPS Plotter, Renops, dll.) padahal kontennya IAMSAR. Komponen ini merender
 * baris tab dengan LABEL & KELOMPOK IAMSAR (App. K form asli, App. L rantai
 * perencanaan, App. N sweep width, App. M peta awal, Vol III form) sementara
 * NILAI tab dibuat SAMA dengan container terpadu — dispatcher konten tetap
 * IamsarTabPanel dan seluruh wiring state page.tsx tidak berubah.
 *
 * Tab yang belum ada panelnya di IAMSAR (ups, ws3, ws4, intercept-*, 
 * basic-calc-*, renops-*, generator) sengaja TIDAK ditampilkan.
 */

import type { JSX, ReactNode } from 'react';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Anchor,
  ClipboardList,
  FileCheck,
  FileText,
  Flag,
  Layers,
  Navigation,
  Plane,
  RefreshCw,
  Route,
  Ruler,
  Split,
  Target,
  Wind,
} from 'lucide-react';

const NAV_TAB_BASE =
  'text-xs px-2.5 py-1.5 font-semibold rounded-md bg-white/95 border border-slate-300/90 text-slate-700 shadow-sm hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 transition-colors data-[state=active]:bg-blue-900 data-[state=active]:text-white data-[state=active]:border-blue-900';

/** Nilai tab yang tampil di baris tab profil IAMSAR (dipakai page.tsx untuk
    reset tab aktif saat berpindah profil). */
export const IAMSAR_TAB_VALUES: ReadonlySet<string> = new Set([
  'all-worksheets',
  'search-pattern',
  'briefing-debrief',
  'awa',
  'aero',
  'asw',
  'ws1',
  'ws2',
  'zta',
  'wdd',
  'ea',
  'ea-gen',
  'sap',
  'eval',
  'mpm',
]);

export default function IamsarTabsList({
  aiBadgeDot,
}: {
  /** Chip badge "diisi AI" — kontrak sama dengan page.tsx (span | null). */
  aiBadgeDot?: (tabValue: string) => ReactNode;
}) {
  const dot = aiBadgeDot ?? (() => '');
  return (
    <TabsList className="w-full min-w-0 flex flex-col h-auto items-stretch gap-0 rounded-xl border border-blue-300/80 bg-gradient-to-b from-blue-50/90 to-slate-200/70 p-2 pl-8 shadow-inner">
      {/* KOMANDO — ringkasan rantai, pola pencarian, form Vol III */}
      <div data-mm-group="umum" className="px-1 py-1.5">
        <div className="flex items-center gap-2">
          <span
            data-mm-badge="umum"
            className="relative z-30 inline-flex select-none items-center gap-1 rounded-md bg-slate-600 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-sm print:hidden"
            title="Tab komando IAMSAR: ringkasan rantai App. K–M, pola pencarian, form Vol III"
          >
            <Flag className="h-3 w-3" /> Komando
          </span>
          <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-slate-400/60 to-transparent" />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <TabsTrigger value="all-worksheets" className={NAV_TAB_BASE} data-tab-value="all-worksheets">
            <FileCheck className="h-3.5 w-3.5 mr-1 text-emerald-300" /> Ringkasan Rantai (App. K–M)
          </TabsTrigger>
          <TabsTrigger value="search-pattern" className={NAV_TAB_BASE} data-tab-value="search-pattern">
            <Navigation className="h-3.5 w-3.5 mr-1 text-emerald-600" /> Pola Pencarian (IAMSAR){dot('search-pattern')}
          </TabsTrigger>
          <TabsTrigger value="briefing-debrief" className={NAV_TAB_BASE} data-tab-value="briefing-debrief">
            <FileText className="h-3.5 w-3.5 mr-1 text-slate-500" /> Form Vol III{dot('briefing-debrief')}
          </TabsTrigger>
        </div>
      </div>

      {/* UDARA — form asli App. K sisi udara */}
      <div data-mm-group="udara" className="px-1 py-1.5">
        <div className="flex items-center gap-2">
          <span
            data-mm-badge="udara"
            className="relative z-30 inline-flex select-none items-center gap-1 rounded-md bg-sky-700 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-sm print:hidden"
            title="Domain udara IAMSAR: AWA (K-10), Aeronautical Drift (K-6/K-7)"
          >
            <Plane className="h-3 w-3" /> Udara
          </span>
          <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-sky-400/60 to-transparent" />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <TabsTrigger value="awa" className={NAV_TAB_BASE} data-tab-value="awa">
            <Wind className="h-3.5 w-3.5 mr-1" /> AWA (App. K-10){dot('awa')}
          </TabsTrigger>
          <TabsTrigger value="aero" className={NAV_TAB_BASE} data-tab-value="aero">
            <Plane className="h-3.5 w-3.5 mr-1" /> Aeronautical Drift (K-6/K-7){dot('aero')}
          </TabsTrigger>
        </div>
      </div>

      {/* LAUT — form asli App. K + rantai perencanaan App. L + App. N/M */}
      <div data-mm-group="laut" className="px-1 py-1.5">
        <div className="flex items-center gap-2">
          <span
            data-mm-badge="laut"
            className="relative z-30 inline-flex select-none items-center gap-1 rounded-md bg-blue-800 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-sm print:hidden"
            title="Domain laut IAMSAR: ASW (K-19), rantai datum (K-13/K-14), sweep width (N-4–N-9), Zta/WDD/EA/EA-Gen/SAP/Evaluation (App. L), peta awal (App. M)"
          >
            <Anchor className="h-3 w-3" /> Laut
          </span>
          <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-blue-400/60 to-transparent" />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <TabsTrigger value="asw" className={NAV_TAB_BASE} data-tab-value="asw">
            <Target className="h-3.5 w-3.5 mr-1" /> ASW (App. K-19){dot('asw')}
          </TabsTrigger>
          <TabsTrigger value="ws1" className={NAV_TAB_BASE} data-tab-value="ws1">
            <Route className="h-3.5 w-3.5 mr-1" /> Rantai Datum (K-13/K-14 → E){dot('ws1')}
          </TabsTrigger>
          <TabsTrigger value="ws2" className={NAV_TAB_BASE} data-tab-value="ws2">
            <Ruler className="h-3.5 w-3.5 mr-1" /> Sweep Width (N-4–N-9){dot('ws2')}
          </TabsTrigger>
          <TabsTrigger value="zta" className={NAV_TAB_BASE} data-tab-value="zta">
            <Layers className="h-3.5 w-3.5 mr-1" /> Zta (L-2)
          </TabsTrigger>
          <TabsTrigger value="wdd" className={NAV_TAB_BASE} data-tab-value="wdd">
            <Split className="h-3.5 w-3.5 mr-1" /> Datums Diverging
          </TabsTrigger>
          <TabsTrigger value="ea" className={NAV_TAB_BASE} data-tab-value="ea">
            <ClipboardList className="h-3.5 w-3.5 mr-1" /> Effort Allocation (L-7/L-8)
          </TabsTrigger>
          <TabsTrigger value="ea-gen" className={NAV_TAB_BASE} data-tab-value="ea-gen">
            <ClipboardList className="h-3.5 w-3.5 mr-1" /> EA Generalized (L-18/L-19)
          </TabsTrigger>
          <TabsTrigger value="sap" className={NAV_TAB_BASE} data-tab-value="sap">
            <FileText className="h-3.5 w-3.5 mr-1" /> Action Plan (SAP)
          </TabsTrigger>
          <TabsTrigger value="eval" className={NAV_TAB_BASE} data-tab-value="eval">
            <RefreshCw className="h-3.5 w-3.5 mr-1" /> Evaluation (L-29)
          </TabsTrigger>
          <TabsTrigger value="mpm" className={NAV_TAB_BASE} data-tab-value="mpm">
            <ClipboardList className="h-3.5 w-3.5 mr-1" /> Peta Awal (App. M)
          </TabsTrigger>
        </div>
      </div>
    </TabsList>
  ) as JSX.Element;
}
