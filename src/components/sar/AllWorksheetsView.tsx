'use client';

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Printer, FileCheck, ArrowRight } from 'lucide-react';
import Worksheet1 from './worksheets/Worksheet1';
import Worksheet2 from './worksheets/Worksheet2';
import Worksheet3 from './worksheets/Worksheet3';
import Worksheet4 from './worksheets/Worksheet4';
import Worksheet8 from './worksheets/Worksheet8';
import AWAWorksheet from './AWAWorksheet';
import ASWWorksheet from './ASWWorksheet';
import AeronauticalDriftWorksheet from './AeronauticalDriftWorksheet';
import InterceptWorksheet from './InterceptWorksheet';
import BriefingForm from './BriefingForm';
import RenopsForm from './RenopsForm';
import AssetAllocationWorksheet from './AssetAllocationWorksheet';
import { type WorksheetSheet } from './worksheets/WorksheetSheetBar';
import { type SruAssetInput } from '@/lib/sar/assetAllocation';
import { type LatLng } from '@/lib/sar/sarCalculations';
import type { DatumData, DatumResults } from '@/components/sar/DatumWorksheet';
import type { SearchPlanResults } from '@/components/sar/SearchPlanWorksheet';
import type { AWAInitialState } from './AWAWorksheet';
import type { ASWInitialState } from './ASWWorksheet';
import type { AeroDriftInitialState } from './AeronauticalDriftWorksheet';
import type { Ws1Measured } from './worksheets/Worksheet1';
import type { Worksheet2InitialState } from './worksheets/Worksheet2';
import type { Worksheet3InitialState } from './worksheets/Worksheet3';
import type { Worksheet8InitialState } from './worksheets/Worksheet8';

interface AllWorksheetsViewProps {
  lkp: LatLng;
  datumData: DatumData | null;
  datumResults: DatumResults | null;
  searchResults: SearchPlanResults | null;
  ws1Ao: number;
  onWorksheet1AoChange?: (ao: number) => void;
  selectedFs: number;
  aswDirFrom: number;
  aswSpeed: number;
  /** Waktu distress (format Basarnas UTC) dan Total Hours (D) ASW untuk Worksheet 1. */
  aswDistressTime?: string;
  aswTotalHours?: number;
  awaDirFrom: number;
  awaSpeed: number;
  csp?: LatLng;
  exitPoint?: LatLng;
  assets?: SruAssetInput[];
  onAssetsChange?: (assets: SruAssetInput[]) => void;
  /** Data live AWA/ASW/ADW agar lembar summary menampilkan isi yang sama
   *  dengan tab aslinya sekaligus mendeteksi worksheet yang terpakai. */
  awaState?: AWAInitialState | null;
  aswState?: ASWInitialState | null;
  aeroState?: AeroDriftInitialState | null;
  /** Data lembar aktif WS 2/3/8 (sistem 1 SRU = 1 lembar) — salinan read-only
   *  di summary menampilkan isi yang sama dengan tab aslinya. Tanpa ini,
   *  hasil apply AI hanya terlihat di AWA/ASW/ADW sedangkan WS 2/3/8 kosong. */
  ws2Initial?: Worksheet2InitialState | null;
  ws3Initial?: Worksheet3InitialState | null;
  /** SELURUH lembar WS 2/3/8 (1 SRU = 1 lembar) — salinan read-only summary
   *  merender SETIAP lembar SRU (kasus 2 SRU udara mis. HR-3604 + PK-ELS →
   *  2 lembar WS 2 berlabel callsign), bukan hanya lembar yang aktif di tab. */
  ws2SheetsAll?: Array<WorksheetSheet<Worksheet2InitialState>>;
  ws3SheetsAll?: Array<WorksheetSheet<Worksheet3InitialState>>;
  ws8SheetsAll?: Array<WorksheetSheet<Worksheet8InitialState>>;
  /** Nilai A hasil hitung Worksheet 4 (NM²) — sumber A salinan read-only WS 3. */
  ws4AreaNm2?: number | null;
  ws8Initial?: Worksheet8InitialState | null;
  /** true bila ADW sudah menghasilkan LKP (worksheet terpakai). */
  aeroHasResults?: boolean;
  /** Mirror pengukuran peta WS1 (drift error %, jarak terukur) — dipakai
   *  salinan read-only Worksheet 1 agar Ao yang dilaporkan ke peta sama
   *  persis dengan hitungan tab interaktif (konsistensi recalculate). */
  ws1Measured?: Ws1Measured | null;
  className?: string;
}

export default function AllWorksheetsView({
  lkp,
  datumData,
  datumResults,
  searchResults,
  ws1Ao,
  onWorksheet1AoChange,
  selectedFs,
  aswDirFrom,
  aswSpeed,
  aswDistressTime,
  aswTotalHours,
  awaDirFrom,
  awaSpeed,
  csp = { lat: 0, lng: 0 },
  exitPoint = { lat: 0, lng: 0 },
  assets = [],
  onAssetsChange = () => {},
  awaState = null,
  aswState = null,
  aeroState = null,
  ws2Initial = null,
  ws3Initial = null,
  ws2SheetsAll = [],
  ws3SheetsAll = [],
  ws8SheetsAll = [],
  ws4AreaNm2 = null,
  ws8Initial = null,
  aeroHasResults = false,
  ws1Measured = null,
  className = '',
}: AllWorksheetsViewProps) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => {
    setMounted(true);
  }, []);

  // Intercept dianggap terpakai bila perhitungannya sudah dijalankan.
  const [interceptHasData, setInterceptHasData] = React.useState(false);

  const handlePrintAll = () => {
    window.print();
  };

  if (!mounted) {
    return (
      <div className="p-8 text-center text-slate-500 font-sans text-[11px] bg-white rounded-lg border border-slate-200">
        Memuat seluruh formulir lembar kerja operasi SAR...
      </div>
    );
  }

  const sections = [
    { id: 'sec-awa', label: '1. AWA (Winds Aloft)' },
    { id: 'sec-aero', label: '2. ADW (Aero Drift -> LKP)' },
    { id: 'sec-asw', label: '3. ASW (Surface Wind)' },
    { id: 'sec-ws1', label: '4. WS 1 (Maritime Planning)' },
    { id: 'sec-ws2', label: '5. WS 2 (Search Height)' },
    { id: 'sec-ws8', label: '6. WS 8 (Vessel Sweep Width)' },
    { id: 'sec-assets', label: '7. Alokasi Aset SRU' },
    { id: 'sec-ws3', label: '8. WS 3 (Land Search - Mandiri)' },
    { id: 'sec-ws4', label: '9. WS 4 (Search Radius - Mandiri)' },
    { id: 'sec-intercept', label: '10. Intercept' },
    { id: 'sec-briefing', label: '11. Briefing SAR' },
    { id: 'sec-renops', label: '12. Renops' },
  ];

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Worksheet dianggap "terpakai" bila sudah berisi nilai hasil penghitungan.
  // Lembar yang kosong (belum dipakai penghitungan) TIDAK ikut tercetak
  // (print:hidden) saat "Cetak Seluruh Worksheet".
  const hasData: Record<string, boolean> = {
    'sec-awa': (awaState?.observations?.length ?? 0) > 0,
    'sec-aero': aeroHasResults,
    'sec-asw': (aswState?.observations?.length ?? 0) > 0,
    'sec-ws1': datumData != null,
    'sec-ws2': (datumData != null && ws1Ao > 0) || ws2Initial != null || ws2SheetsAll.length > 0,
    'sec-ws8': ws1Ao > 0 || ws8Initial != null || ws8SheetsAll.length > 0,
    'sec-assets': assets.length > 0,
    'sec-ws3': ws3Initial != null || ws3SheetsAll.length > 0 || (ws4AreaNm2 != null && ws4AreaNm2 > 0),
    'sec-ws4': ws4AreaNm2 != null && ws4AreaNm2 > 0,
    'sec-intercept': interceptHasData,
    'sec-briefing': datumResults != null || searchResults != null,
    'sec-renops': datumResults != null || searchResults != null,
  };
  const sectionCls = (id: string) =>
    `scroll-mt-6 print:break-after-page${hasData[id] ? '' : ' print:hidden'}`;

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Top Banner & Quick Navigation */}
      <Card className="border-slate-300 shadow-sm bg-slate-50 print:hidden">
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileCheck className="h-5 w-5 text-emerald-600" />
            <div>
              <h2 className="text-[11px] font-bold text-slate-900">
                Dokumentasi Lengkap Seluruh Lembar Kerja Operasi SAR
              </h2>
              <p className="text-[11px] text-slate-600">
                Alur Berurutan: AWA → ADW (menghasilkan LKP) → ASW → Worksheet 1 (menghasilkan Ao) → Worksheet 2 & 8 → Worksheet 3 & 4 (mandiri).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handlePrintAll}
            className="flex items-center gap-2 text-[11px] bg-slate-900 hover:bg-slate-800 text-white font-semibold px-4 py-2 rounded-lg shadow-sm transition-colors"
          >
            <Printer className="h-4 w-4" /> Cetak Seluruh Worksheet
          </button>
        </CardContent>

        {/* Workflow Chain Visualizer */}
        <div className="px-4 py-2.5 bg-emerald-50/70 border-t border-b border-emerald-200 text-[11px] text-emerald-950 flex flex-wrap items-center gap-1.5 font-medium">
          <span className="font-bold text-emerald-900">Alur Data Operasi SAR:</span>
          <span className="bg-white px-2 py-0.5 rounded border border-emerald-300 shadow-2xs">AWA (Mobo)</span>
          <ArrowRight className="h-3 w-3 text-emerald-600" />
          <span className="bg-white px-2 py-0.5 rounded border border-emerald-300 shadow-2xs">ADW (UPS) → LKP</span>
          <ArrowRight className="h-3 w-3 text-emerald-600" />
          <span className="bg-white px-2 py-0.5 rounded border border-emerald-300 shadow-2xs">ASW (Mobo)</span>
          <ArrowRight className="h-3 w-3 text-emerald-600" />
          <span className="bg-white px-2 py-0.5 rounded border border-emerald-300 shadow-2xs">WS 1 (WC, Datum, Ao)</span>
          <ArrowRight className="h-3 w-3 text-emerald-600" />
          <span className="bg-white px-2 py-0.5 rounded border border-emerald-300 shadow-2xs">WS 2 & WS 8 (menggunakan Ao)</span>
        </div>

        {/* Quick Jump Buttons */}
        <div className="px-4 py-2.5 flex flex-wrap gap-1.5">
          <span className="text-[11px] text-slate-500 font-semibold mr-1 self-center">
            Lompat ke:
          </span>
          {sections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollToSection(sec.id)}
              className="text-[11px] px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-200 transition-colors"
            >
              {sec.label}
            </button>
          ))}
        </div>
      </Card>

      {/* Render worksheets sequentially */}
      <div className="space-y-8">
        {/* 1. AVERAGE WIND ALOFT (AWA) WORKSHEET */}
        <section id="sec-awa" className={sectionCls('sec-awa')}>
          <div className="mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-800 bg-sky-100 px-2 py-1 rounded">
              Langkah 1: Average Wind Aloft (AWA) Worksheet — Appendix K-10
            </span>
            <p className="text-[11px] text-slate-500 mt-1">
              Menghitung rata-rata vektor angin atas berlapis untuk pergeseran parasut/pesawat yang diteruskan ke ADW.
            </p>
          </div>
          <AWAWorksheet
            onDataChange={() => {}}
            readOnly
            initialState={awaState}
          />
        </section>

        {/* 2. AERONAUTICAL DRIFT WORKSHEET (ADW -> LKP) */}
        <section id="sec-aero" className={sectionCls('sec-aero')}>
          <div className="mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-800 bg-sky-100 px-2 py-1 rounded">
              Langkah 2: Aeronautical Drift Worksheet (ADW) — Appendix K-6
            </span>
            <p className="text-[11px] text-slate-500 mt-1">
              Hasil pendaratan parasut/pesawat (Landing Position) menetapkan titik koordinat <strong>LKP</strong> untuk operasi SAR berikutnya.
            </p>
          </div>
          <AeronauticalDriftWorksheet
            initialLkp={lkp}
            awaDirFrom={awaDirFrom}
            awaSpeedKts={awaSpeed}
            initialState={aeroState}
          />
        </section>

        {/* 3. AVERAGE SURFACE WIND (ASW) WORKSHEET */}
        <section id="sec-asw" className={sectionCls('sec-asw')}>
          <div className="mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-800 bg-blue-100 px-2 py-1 rounded">
              Langkah 3: Average Surface Wind (ASW) Worksheet — Appendix K-19
            </span>
            <p className="text-[11px] text-slate-500 mt-1">
              Menghitung rata-rata vektor angin permukaan berdasarkan interval observasi untuk perhitungan Wind Current (WC) di Worksheet 1.
            </p>
          </div>
          <ASWWorksheet
            onDataChange={() => {}}
            readOnly
            initialState={aswState}
          />
        </section>

        {/* 4. WORKSHEET 1 (MARINE DATUM & SEARCH AREA AO) */}
        <section id="sec-ws1" className={sectionCls('sec-ws1')}>
          <div className="mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-800 bg-blue-100 px-2 py-1 rounded">
              Langkah 4: Worksheet 1 (Marine Datum Planning) — Appendix K-2
            </span>
            <p className="text-[11px] text-slate-500 mt-1">
              Menampilkan data Sea Current, Wind Current (WC), dan Leeway; merangkum Drift Error, Fix Error, Total Error (E), Safety Factor (Fs), radius, serta Search Area (Ao).
            </p>
          </div>
          <Worksheet1
            lkp={lkp}
            datumData={datumData}
            datumResults={datumResults}
            aswDirFrom={aswDirFrom}
            aswSpeed={aswSpeed}
            aswDistressTime={aswDistressTime}
            aswTotalHours={aswTotalHours}
            readOnly
            selectedFs={selectedFs}
            initialMeasured={ws1Measured}
            onAoChange={onWorksheet1AoChange}
          />
        </section>

        {/* 5. WORKSHEET 2 (MARITIME EVALUATION & SUB-AREA DECISION USING AO) */}
        <section id="sec-ws2" className={sectionCls('sec-ws2')}>
          <div className="mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-800 bg-indigo-100 px-2 py-1 rounded">
              Langkah 5: Worksheet No. 2 (Maritime) — Appendix K-3
            </span>
            <p className="text-[11px] text-slate-500 mt-1">
              Evaluasi lebar sapuan multi-ketinggian (500, 1000, 1500, 2000 ft), coverage C, POD, dan alokasi luas pencarian (Ao) dari Worksheet 1.
            </p>
          </div>
          {(ws2SheetsAll.length > 0
            ? ws2SheetsAll
            : (ws2Initial ? [{ key: 'active', label: '', assetId: null, data: ws2Initial }] : [])
          ).map((sheet, index) => (
            <div key={sheet.key} className={index > 0 ? 'mt-6' : ''}>
              {ws2SheetsAll.length > 1 ? (
                <p className="text-[11px] font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded px-2 py-1 mb-2 print:bg-slate-100">
                  Lembar SRU {index + 1}: {sheet.label || `SRU ${index + 1}`}
                </p>
              ) : null}
              <Worksheet2
                lkp={lkp}
                datumData={datumData}
                datumResults={datumResults}
                aswDirFrom={aswDirFrom}
                aswSpeedKts={aswSpeed}
                ws1Ao={ws1Ao}
                initialState={sheet.data}
                readOnly
              />
            </div>
          ))}
        </section>

        {/* 6. WORKSHEET 8 (VESSEL SWEEP WIDTH EVALUATION USING AO) */}
        <section id="sec-ws8" className={sectionCls('sec-ws8')}>
          <div className="mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2 py-1 rounded">
              Langkah 6: Worksheet No. 8 — Appendix K-9
            </span>
            <p className="text-[11px] text-slate-500 mt-1">
              Evaluasi sapuan kapal laut (Eye height 8 ft, 14 ft, MERSHIP), coverage C, POD, dan alokasi luas pencarian (Ao) dari Worksheet 1.
            </p>
          </div>
          {(ws8SheetsAll.length > 0
            ? ws8SheetsAll
            : (ws8Initial ? [{ key: 'active', label: '', assetId: null, data: ws8Initial }] : [])
          ).map((sheet, index) => (
            <div key={sheet.key} className={index > 0 ? 'mt-6' : ''}>
              {ws8SheetsAll.length > 1 ? (
                <p className="text-[11px] font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded px-2 py-1 mb-2 print:bg-slate-100">
                  Lembar SRU {index + 1}: {sheet.label || `SRU ${index + 1}`}
                </p>
              ) : null}
              <Worksheet8
                ws1Ao={ws1Ao}
                windKts={aswSpeed || (datumData?.aswSpeed ?? 0)}
                initialC={searchResults?.C ?? 0}
                initialPod={searchResults?.POD ?? 0}
                initialState={sheet.data}
                readOnly
              />
            </div>
          ))}
        </section>

        {/* 7. ALOKASI ASET SRU & KAPABILITAS UPAYA CARI */}
        <section id="sec-assets" className={sectionCls('sec-assets')}>
          <div className="mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-purple-800 bg-purple-100 px-2 py-1 rounded">
              Langkah 7: Penghitungan Alokasi Aset SRU & Rute Transit
            </span>
            <p className="text-[11px] text-slate-500 mt-1">
              Perhitungan waktu transit (Go & Back), ketahanan di lokasi (Tos), panjang lintasan, kemampuan sapuan (Zi), dan alokasi luas pencarian (Ai) tiap unit SRU terhadap target luas area Worksheet 1.
            </p>
          </div>
          <AssetAllocationWorksheet
            csp={csp}
            exitPoint={exitPoint}
            ws1Ao={ws1Ao}
            assets={assets}
            onAssetsChange={onAssetsChange}
          />
        </section>

        {/* 6. WORKSHEET 3 (LAND SEARCH - STANDALONE) */}
        <section id="sec-ws3" className={sectionCls('sec-ws3')}>
          <div className="mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 bg-slate-200 px-2 py-1 rounded">
              Worksheet No. 3 (Land) — Appendix K-4 (Mandiri)
            </span>
          </div>
          {(ws3SheetsAll.length > 0
            ? ws3SheetsAll
            : (ws3Initial ? [{ key: 'active', label: '', assetId: null, data: ws3Initial }] : [])
          ).map((sheet, index) => (
            <div key={sheet.key} className={index > 0 ? 'mt-6' : ''}>
              {ws3SheetsAll.length > 1 ? (
                <p className="text-[11px] font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded px-2 py-1 mb-2 print:bg-slate-100">
                  Lembar SRU {index + 1}: {sheet.label || `SRU ${index + 1}`}
                </p>
              ) : null}
              <Worksheet3
                initialState={sheet.data}
                ws4AreaNm2={ws4AreaNm2}
                readOnly
              />
            </div>
          ))}
        </section>

        {/* 7. WORKSHEET 4 (SEARCH RADIUS - STANDALONE) */}
        <section id="sec-ws4" className={sectionCls('sec-ws4')}>
          <div className="mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 bg-slate-200 px-2 py-1 rounded">
              Worksheet No. 4 (Search Radius) — Appendix K-5 (Mandiri)
            </span>
          </div>
          <Worksheet4
            readOnly
          />
        </section>

        {/* 7. INTERCEPT CALCULATOR */}
        <section id="sec-intercept" className={sectionCls('sec-intercept')}>
          <InterceptWorksheet onResults={() => setInterceptHasData(true)} />
        </section>

        {/* 8. BRIEFING FORM (PERBAN 3/2020) */}
        <section id="sec-briefing" className={sectionCls('sec-briefing')}>
          <BriefingForm
            lkp={lkp}
            datumResults={datumResults}
            searchResults={searchResults}
            aswDirFrom={aswDirFrom}
            aswSpeed={aswSpeed}
          />
        </section>

        {/* 9. RENOPS FORM (RENCANA OPERASI SAR) */}
        <section id="sec-renops" className={sectionCls('sec-renops')}>
          <RenopsForm
            lkp={lkp}
            datumResults={datumResults}
            searchResults={searchResults}
          />
        </section>
      </div>
    </div>
  );
}
