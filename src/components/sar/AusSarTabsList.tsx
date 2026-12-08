'use client';

/**
 * TAB BAR PROFIL AuSSAR — bar navigasi asli, dipindah PERSIS dari commit
 * `df81e87` (sebelum container terpadu 176d030).
 *
 * Kesepakatan pengguna: dua profil TERPISAH TOTAL tanpa wiring —
 *  - AusSAR  → bar ini (Komando/Udara/Laut/Darat versi lama, label WS 1 dst.);
 *    Intercept / Hitung Dasar / Renops / Briefing & De-briefing SATU tab
 *    komando (tanpa pemisahan domain — permintaan operator).
 *  - IAMSAR  → TabsList container terpadu persis commit `5891951`
 * Nilai tab pada bar ini semua memiliki TabsContent di page.tsx (identik
 * dengan set konten versi df81e87), sehingga perilaku persis seperti dulu.
 */

import type { ReactNode } from 'react';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Anchor,
  Calculator,
  ClipboardList,
  FileCheck,
  FileText,
  Flag,
  Layers,
  Map as MapIcon,
  Mountain,
  Navigation,
  Plane,
  Ship,
  Sparkles,
  Split,
  Target,
  Wind,
} from 'lucide-react';

// SAR Command (Google Stitch tahap 1): chip tab seragam — netral, aktif emerald.
const AUS_TAB = 'text-xs px-3 py-1.5 font-medium rounded-md bg-sar-surface-low border border-transparent text-sar-on-surface-variant hover:bg-sar-surface hover:text-sar-on-surface transition-colors sar-motion data-[state=active]:bg-sar-primary data-[state=active]:text-white data-[state=active]:border-sar-primary data-[state=active]:shadow-sm data-[state=active]:[&_svg]:text-white';

export default function AusSarTabsList({
  aiBadgeDot,
}: {
  /** Chip badge "diisi AI" — kontrak sama dengan page.tsx (span | null). */
  aiBadgeDot?: (tabValue: string) => ReactNode;
}) {
  const dot = aiBadgeDot ?? (() => null);
  return (
    <TabsList className="flex-1 min-w-0 flex flex-col h-auto items-stretch p-3 gap-0 bg-white rounded-lg border border-sar-outline-variant shadow-sm">
      {/* Baris komando lintas domain: ringkasan + alat lintas domain */}
      <div data-mm-group="umum" className="flex flex-wrap items-center gap-1.5 border-b border-sar-surface-high px-1.5 py-2 last:border-b-0">
        <span
          data-mm-badge="umum"
          className="relative z-30 mr-1 inline-flex select-none items-center gap-1 rounded bg-cmd px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm print:hidden"
          title="Tab komando lintas domain: ringkasan, pola & rute, briefing & de-briefing, generator soal"
        >
          <Flag className="h-3 w-3" /> Komando
        </span>
        <TabsTrigger
          value="all-worksheets"
          className={AUS_TAB}
          data-tab-value="all-worksheets"
        >
          <FileCheck className="h-3.5 w-3.5 mr-1 text-emerald-300" /> Semua Worksheet
        </TabsTrigger>
        <TabsTrigger
          value="search-pattern"
          className={AUS_TAB}
          data-tab-value="search-pattern"
        >
          <Navigation className="h-3.5 w-3.5 mr-1 text-emerald-600" /> Pola &amp; Rute{dot('search-pattern')}
        </TabsTrigger>
        <TabsTrigger
          value="briefing-debrief"
          className={AUS_TAB}
          data-tab-value="briefing-debrief"
        >
          <ClipboardList className="h-3.5 w-3.5 mr-1 text-indigo-600" /> Briefing &amp; De-briefing{dot('briefing-debrief')}
        </TabsTrigger>
        <TabsTrigger
          value="generator"
          className={AUS_TAB}
          data-tab-value="generator"
        >
          <Sparkles className="h-3.5 w-3.5 mr-1 text-violet-500" /> Generator Soal
        </TabsTrigger>
        {/* Intercept / Hitung Dasar / Renops — SATU TAB KOMANDO (permintaan
            operator): tanpa pemisahan udara/laut/darat, sejajar baris Komando. */}
        <TabsTrigger value="intercept" className={AUS_TAB} data-tab-value="intercept">
          <Target className="h-3.5 w-3.5 mr-1 text-rose-500" /> Intercept{dot('intercept')}
        </TabsTrigger>
        <TabsTrigger value="basic-calc" className={AUS_TAB} data-tab-value="basic-calc">
          <Calculator className="h-3.5 w-3.5 mr-1" /> Hitung Dasar
        </TabsTrigger>
        <TabsTrigger value="renops" className={AUS_TAB} data-tab-value="renops">
          <FileText className="h-3.5 w-3.5 mr-1 text-indigo-500" /> Renops{dot('renops')}
        </TabsTrigger>
      </div>

      {/* KELOMPOK 1 — DOMAIN UDARA */}
      <div data-mm-group="udara" className="flex flex-wrap items-center gap-1.5 border-b border-sar-surface-high px-1.5 py-2 last:border-b-0">
        <span
          data-mm-badge="udara"
          className="relative z-30 mr-1 inline-flex select-none items-center gap-1 rounded bg-sar-info px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm print:hidden"
          title="Domain udara: AWA, Aero Drift, UPS, Alokasi Aset"
        >
          <Plane className="h-3 w-3" /> Udara
        </span>
        <TabsTrigger value="awa" className={AUS_TAB} data-tab-value="awa">
          <Wind className="h-3.5 w-3.5 mr-1" /> 1. AWA + MoBo{dot('awa')}
        </TabsTrigger>
        <TabsTrigger value="aero" className={AUS_TAB} data-tab-value="aero">
          <Plane className="h-3.5 w-3.5 mr-1" /> 2. Aero Drift (ADW){dot('aero')}
        </TabsTrigger>
        <TabsTrigger value="ups" className={AUS_TAB} data-tab-value="ups">
          <MapIcon className="h-3.5 w-3.5 mr-1" /> UPS Plotter{dot('ups')}
        </TabsTrigger>
        <TabsTrigger
          value="asset-allocation-udara"
          className={AUS_TAB}
          data-tab-value="asset-allocation-udara"
        >
          <Anchor className="h-3.5 w-3.5 mr-1 text-purple-500" /> Alokasi Aset{dot('asset-allocation-udara')}
        </TabsTrigger>
      </div>

      {/* KELOMPOK 2 — DOMAIN LAUT */}
      <div data-mm-group="laut" className="flex flex-wrap items-center gap-1.5 border-b border-sar-surface-high px-1.5 py-2 last:border-b-0">
        <span
          data-mm-badge="laut"
          className="relative z-30 mr-1 inline-flex select-none items-center gap-1 rounded bg-sar-secondary px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm print:hidden"
          title="Domain laut: ASW, Datum WS 1, WS 2 Maritime, WS 8 Kapal, Alokasi Aset"
        >
          <Ship className="h-3 w-3" /> Laut
        </span>
        <TabsTrigger value="asw" className={AUS_TAB} data-tab-value="asw">
          <Wind className="h-3.5 w-3.5 mr-1" /> 3. ASW + MoBo{dot('asw')}
        </TabsTrigger>
        <TabsTrigger value="ws1" className={AUS_TAB} data-tab-value="ws1">
          <Ship className="h-3.5 w-3.5 mr-1" /> 4. WS 1 (Datum){dot('ws1')}
        </TabsTrigger>
        <TabsTrigger value="ws2" className={AUS_TAB} data-tab-value="ws2">
          <Split className="h-3.5 w-3.5 mr-1" /> 5. WS 2 (Maritime){dot('ws2')}
        </TabsTrigger>
        <TabsTrigger value="ws8" className={AUS_TAB} data-tab-value="ws8">
          <Layers className="h-3.5 w-3.5 mr-1" /> 6. WS 8 (Kapal){dot('ws8')}
        </TabsTrigger>
        <TabsTrigger
          value="asset-allocation-laut"
          className={AUS_TAB}
          data-tab-value="asset-allocation-laut"
        >
          <Anchor className="h-3.5 w-3.5 mr-1 text-purple-500" /> Alokasi Aset{dot('asset-allocation-laut')}
        </TabsTrigger>
      </div>

      {/* KELOMPOK 3 — DOMAIN DARAT */}
      <div data-mm-group="darat" className="flex flex-wrap items-center gap-1.5 border-b border-sar-surface-high px-1.5 py-2 last:border-b-0">
        <span
          data-mm-badge="darat"
          className="relative z-30 mr-1 inline-flex select-none items-center gap-1 rounded bg-sar-warning px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm print:hidden"
          title="Domain darat: WS 3 (Land), WS 4 (Radius), Alokasi Aset"
        >
          <Mountain className="h-3 w-3" /> Darat
        </span>
        <TabsTrigger value="ws3" className={AUS_TAB} data-tab-value="ws3">
          <Calculator className="h-3.5 w-3.5 mr-1" /> WS 3 (Land){dot('ws3')}
        </TabsTrigger>
        <TabsTrigger value="ws4" className={AUS_TAB} data-tab-value="ws4">
          <Calculator className="h-3.5 w-3.5 mr-1" /> WS 4 (Radius){dot('ws4')}
        </TabsTrigger>
        <TabsTrigger
          value="asset-allocation-darat"
          className={AUS_TAB}
          data-tab-value="asset-allocation-darat"
        >
          <Anchor className="h-3.5 w-3.5 mr-1 text-purple-500" /> Alokasi Aset{dot('asset-allocation-darat')}
        </TabsTrigger>
      </div>
    </TabsList>
  );
}
