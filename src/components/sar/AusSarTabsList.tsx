'use client';

/**
 * TAB BAR PROFIL AuSSAR — bar navigasi asli, dipindah PERSIS dari commit
 * `df81e87` (sebelum container terpadu 176d030).
 *
 * Kesepakatan pengguna: dua profil TERPISAH TOTAL tanpa wiring —
 *  - AusSAR  → bar ini (Komando/Udara/Laut/Darat versi lama, label WS 1 dst.);
 *    Intercept / Hitung Dasar / Renops (semua domain) kini DI ATAS, sejajar
 *    baris Komando.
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

export default function AusSarTabsList({
  aiBadgeDot,
}: {
  /** Chip badge "diisi AI" — kontrak sama dengan page.tsx (span | null). */
  aiBadgeDot?: (tabValue: string) => ReactNode;
}) {
  const dot = aiBadgeDot ?? (() => null);
  return (
    <TabsList className="flex-1 min-w-0 flex flex-col h-auto items-stretch p-1.5 gap-1.5 bg-slate-200/80 rounded-xl border border-slate-300/80 shadow-inner">
      {/* Baris komando lintas domain: ringkasan + alat lintas domain */}
      <div data-mm-group="umum" className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-300/70 bg-slate-50/80 px-1.5 py-1">
        <span
          data-mm-badge="umum"
          className="relative z-30 mr-1 inline-flex select-none items-center gap-1 rounded-md bg-slate-600 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-sm print:hidden"
          title="Tab komando lintas domain: ringkasan, pola & rute, briefing & de-briefing, generator soal"
        >
          <Flag className="h-3 w-3" /> Komando
        </span>
        <TabsTrigger
          value="all-worksheets"
          className="text-xs px-2.5 py-1.5 font-bold data-[state=active]:bg-emerald-600 data-[state=active]:text-white"
          data-tab-value="all-worksheets"
        >
          <FileCheck className="h-3.5 w-3.5 mr-1 text-emerald-300" /> Semua Worksheet
        </TabsTrigger>
        <TabsTrigger
          value="search-pattern"
          className="text-xs px-2.5 py-1.5 font-bold data-[state=active]:bg-emerald-700 data-[state=active]:text-white"
          data-tab-value="search-pattern"
        >
          <Navigation className="h-3.5 w-3.5 mr-1 text-emerald-600" /> Pola &amp; Rute{dot('search-pattern')}
        </TabsTrigger>
        <TabsTrigger
          value="briefing-debrief"
          className="text-xs px-2 py-1.5 font-semibold data-[state=active]:bg-indigo-700 data-[state=active]:text-white"
          data-tab-value="briefing-debrief"
        >
          <ClipboardList className="h-3.5 w-3.5 mr-1 text-indigo-600" /> Briefing &amp; De-briefing{dot('briefing-debrief')}
        </TabsTrigger>
        <TabsTrigger
          value="generator"
          className="text-xs px-2.5 py-1.5 font-bold data-[state=active]:bg-violet-600 data-[state=active]:text-white"
          data-tab-value="generator"
        >
          <Sparkles className="h-3.5 w-3.5 mr-1 text-violet-500" /> Generator Soal
        </TabsTrigger>
        {/* Intercept / Hitung Dasar / Renops SEMUA DOMAIN — dipindah ke ATAS,
            sejajar dengan baris Komando (permintaan operator). Satu instansi
            per domain tetap ada (state mandiri udara/laut/darat). */}
        <TabsTrigger value="intercept-udara" className="text-xs px-2 py-1.5 data-[state=active]:bg-rose-600 data-[state=active]:text-white font-bold" data-tab-value="intercept-udara">
          <Target className="h-3.5 w-3.5 mr-1 text-rose-500" /> Intercept Udara{dot('intercept-udara')}
        </TabsTrigger>
        <TabsTrigger value="intercept-laut" className="text-xs px-2 py-1.5 data-[state=active]:bg-rose-600 data-[state=active]:text-white font-bold" data-tab-value="intercept-laut">
          <Target className="h-3.5 w-3.5 mr-1 text-rose-500" /> Intercept Laut{dot('intercept-laut')}
        </TabsTrigger>
        <TabsTrigger value="intercept-darat" className="text-xs px-2 py-1.5 data-[state=active]:bg-rose-600 data-[state=active]:text-white font-bold" data-tab-value="intercept-darat">
          <Target className="h-3.5 w-3.5 mr-1 text-rose-500" /> Intercept Darat{dot('intercept-darat')}
        </TabsTrigger>
        <TabsTrigger value="basic-calc-udara" className="text-xs px-2 py-1.5" data-tab-value="basic-calc-udara">
          <Calculator className="h-3.5 w-3.5 mr-1" /> Hitung Dasar Udara
        </TabsTrigger>
        <TabsTrigger value="basic-calc-laut" className="text-xs px-2 py-1.5" data-tab-value="basic-calc-laut">
          <Calculator className="h-3.5 w-3.5 mr-1" /> Hitung Dasar Laut
        </TabsTrigger>
        <TabsTrigger value="basic-calc-darat" className="text-xs px-2 py-1.5" data-tab-value="basic-calc-darat">
          <Calculator className="h-3.5 w-3.5 mr-1" /> Hitung Dasar Darat
        </TabsTrigger>
        <TabsTrigger value="renops-udara" className="text-xs px-2 py-1.5 font-semibold data-[state=active]:bg-indigo-600 data-[state=active]:text-white" data-tab-value="renops-udara">
          <FileText className="h-3.5 w-3.5 mr-1 text-indigo-500" /> Renops Udara{dot('renops-udara')}
        </TabsTrigger>
        <TabsTrigger value="renops-laut" className="text-xs px-2 py-1.5 font-semibold data-[state=active]:bg-indigo-600 data-[state=active]:text-white" data-tab-value="renops-laut">
          <FileText className="h-3.5 w-3.5 mr-1 text-indigo-500" /> Renops Laut{dot('renops-laut')}
        </TabsTrigger>
        <TabsTrigger value="renops-darat" className="text-xs px-2 py-1.5 font-semibold data-[state=active]:bg-indigo-600 data-[state=active]:text-white" data-tab-value="renops-darat">
          <FileText className="h-3.5 w-3.5 mr-1 text-indigo-500" /> Renops Darat{dot('renops-darat')}
        </TabsTrigger>
      </div>

      {/* KELOMPOK 1 — DOMAIN UDARA */}
      <div data-mm-group="udara" className="flex flex-wrap items-center gap-2 rounded-lg border border-sky-300/70 bg-sky-50/60 px-1.5 py-1">
        <span
          data-mm-badge="udara"
          className="relative z-30 mr-1 inline-flex select-none items-center gap-1 rounded-md bg-sky-700 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-sm print:hidden"
          title="Domain udara: AWA, Aero Drift, UPS, Intercept, Alokasi Aset, Hitung Dasar, Renops"
        >
          <Plane className="h-3 w-3" /> Udara
        </span>
        <TabsTrigger value="awa" className="text-xs px-2 py-1.5" data-tab-value="awa">
          <Wind className="h-3.5 w-3.5 mr-1" /> 1. AWA + MoBo{dot('awa')}
        </TabsTrigger>
        <TabsTrigger value="aero" className="text-xs px-2 py-1.5 data-[state=active]:bg-sky-600 data-[state=active]:text-white font-semibold" data-tab-value="aero">
          <Plane className="h-3.5 w-3.5 mr-1" /> 2. Aero Drift (ADW){dot('aero')}
        </TabsTrigger>
        <TabsTrigger value="ups" className="text-xs px-2 py-1.5" data-tab-value="ups">
          <MapIcon className="h-3.5 w-3.5 mr-1" /> UPS Plotter{dot('ups')}
        </TabsTrigger>
        <TabsTrigger
          value="asset-allocation-udara"
          className="text-xs px-2 py-1.5 font-bold data-[state=active]:bg-purple-700 data-[state=active]:text-white"
          data-tab-value="asset-allocation-udara"
        >
          <Anchor className="h-3.5 w-3.5 mr-1 text-purple-500" /> Alokasi Aset{dot('asset-allocation-udara')}
        </TabsTrigger>
      </div>

      {/* KELOMPOK 2 — DOMAIN LAUT */}
      <div data-mm-group="laut" className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-300/70 bg-blue-50/60 px-1.5 py-1">
        <span
          data-mm-badge="laut"
          className="relative z-30 mr-1 inline-flex select-none items-center gap-1 rounded-md bg-blue-800 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-sm print:hidden"
          title="Domain laut: ASW, Datum WS 1, WS 2 Maritime, WS 8 Kapal, Intercept, Alokasi Aset, Hitung Dasar, Renops"
        >
          <Ship className="h-3 w-3" /> Laut
        </span>
        <TabsTrigger value="asw" className="text-xs px-2 py-1.5" data-tab-value="asw">
          <Wind className="h-3.5 w-3.5 mr-1" /> 3. ASW + MoBo{dot('asw')}
        </TabsTrigger>
        <TabsTrigger value="ws1" className="text-xs px-2 py-1.5 font-semibold" data-tab-value="ws1">
          <Ship className="h-3.5 w-3.5 mr-1" /> 4. WS 1 (Datum){dot('ws1')}
        </TabsTrigger>
        <TabsTrigger value="ws2" className="text-xs px-2 py-1.5" data-tab-value="ws2">
          <Split className="h-3.5 w-3.5 mr-1" /> 5. WS 2 (Maritime){dot('ws2')}
        </TabsTrigger>
        <TabsTrigger value="ws8" className="text-xs px-2 py-1.5" data-tab-value="ws8">
          <Layers className="h-3.5 w-3.5 mr-1" /> 6. WS 8 (Kapal){dot('ws8')}
        </TabsTrigger>
        <TabsTrigger
          value="asset-allocation-laut"
          className="text-xs px-2 py-1.5 font-bold data-[state=active]:bg-purple-700 data-[state=active]:text-white"
          data-tab-value="asset-allocation-laut"
        >
          <Anchor className="h-3.5 w-3.5 mr-1 text-purple-500" /> Alokasi Aset{dot('asset-allocation-laut')}
        </TabsTrigger>
      </div>

      {/* KELOMPOK 3 — DOMAIN DARAT */}
      <div data-mm-group="darat" className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300/70 bg-amber-50/60 px-1.5 py-1">
        <span
          data-mm-badge="darat"
          className="relative z-30 mr-1 inline-flex select-none items-center gap-1 rounded-md bg-amber-600 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-sm print:hidden"
          title="Domain darat: WS 3 (Land), WS 4 (Radius), Intercept, Alokasi Aset, Hitung Dasar, Renops"
        >
          <Mountain className="h-3 w-3" /> Darat
        </span>
        <TabsTrigger value="ws3" className="text-xs px-2 py-1.5" data-tab-value="ws3">
          <Calculator className="h-3.5 w-3.5 mr-1" /> WS 3 (Land){dot('ws3')}
        </TabsTrigger>
        <TabsTrigger value="ws4" className="text-xs px-2 py-1.5" data-tab-value="ws4">
          <Calculator className="h-3.5 w-3.5 mr-1" /> WS 4 (Radius){dot('ws4')}
        </TabsTrigger>
        <TabsTrigger
          value="asset-allocation-darat"
          className="text-xs px-2 py-1.5 font-bold data-[state=active]:bg-purple-700 data-[state=active]:text-white"
          data-tab-value="asset-allocation-darat"
        >
          <Anchor className="h-3.5 w-3.5 mr-1 text-purple-500" /> Alokasi Aset{dot('asset-allocation-darat')}
        </TabsTrigger>
      </div>
    </TabsList>
  );
}
