'use client';

import { printActiveWorksheetFit } from '@/lib/sar/printFit';
import React, { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Printer } from 'lucide-react';
import { computeW8Row, readFigureI12, W8_TARGET_OPTIONS, w8TargetGroup, type W8Target, type SearchNumber } from '@/lib/sar/wscPodTables';
import TableValue from '@/components/sar/TableValue';
import TableRefText from '@/components/sar/TableRefText';
import { WsTip } from '@/components/sar/WsTip';

export interface Worksheet8InitialState {
  caseTitle?: string;
  /** Nama SRU/alut pemilik lembar ini (multi-SRU: 1 alut = 1 lembar). Komponen mengabaikannya. */
  sruName?: string;
  sruType?: 'rescue-vessel' | 'patrol-boat' | 'rib' | 'sea-rider';
  /** Label "Search Platform:" header lembar — CALLSIGN KAPAL pemilik lembar
   *  yang dianalisa AI Asisten (1 SRU laut = 1 lembar WS 8). Bila kosong,
   *  komponen memakai sruName (callsign) sebagai fallback. */
  searchPlatform?: string;
  eyeHeight?: '8' | '14' | 'MERSHIP';
  searchObject?: W8Target;
  visibilityKm?: string;
  isFatigue?: 'Yes' | 'No';
  searchNumber?: SearchNumber;
  vesselSpeedKts?: number;
  /** Jam pencarian tersedia (input manual) — ikut disimpan agar editan tidak hilang saat remount/load kasus. */
  hoursAvailable?: number;
  /** Cuaca SESUAI SOAL KASUS (analisa AI Asisten).
   *  Header menampilkan angin kasus bila ada (label "Kasus"); ANGIN PENENTU
   *  Fw (Table I-7) adalah angin yang tampil di header ini (angin kasus bila
   *  ada, fallback angin ASW). caseWaveHeightM (seas) juga penentu baris Fw
   *  — baris terburuk bila angin dan gelombang keduanya ada. */
  caseWindDirFrom?: number;
  caseWindSpeed?: number;
  /** Tinggi gelombang laut (seas) sesuai soal kasus, meter — penentu baris Fw Table I-7. */
  caseWaveHeightM?: number;
  /** Override nilai tabel appendix oleh planner (klik nilai → panel verifikasi).
   *  fw per lembar; wuOverrides per tinggi mata (kunci '8'/'14'/'MERSHIP'). 0 = kembali ke tabel. */
  fwOverride?: number;
  wuOverrides?: Record<string, number>;
}

interface Worksheet8Props {
  ws1Ao?: number;
  initialC?: number;
  initialPod?: number;
  readOnly?: boolean;
  windKts?: number;
  /** Arah angin hasil akhir worksheet ASW (DARI, °T) — ditampilkan di header. */
  windDirFrom?: number;
  initialState?: Worksheet8InitialState;
  /** EST (Effective Search Time, jam) SRU pemilik lembar ini dari Worksheet
   *  Alokasi Aset — sumber otomatis "Total Search Hours Available" (nilai
   *  disesuaikan dengan SRU laut pemilik lembar, sinkron tiap alokasi berubah). */
  estHoursFromAllocation?: number;
  /** Nama SRU sumber EST (untuk teks keterangan). */
  estSourceName?: string;
  onTrackSpacingChange?: (result: { spacingNm: number; selection: string }) => void;
  /** Search number kasus (1..5, Figure I-12) — sinkron otomatis antar WS 1 (fs)
   *  /WS 2/WS 3/WS 8. Bila diubah di worksheet mana pun, lembar lain mengikuti. */
  caseSearchNumber?: SearchNumber;
  /** Laporkan perubahan search number ke halaman agar worksheet lain ikut. */
  onSearchNumberChange?: (n: SearchNumber) => void;
  /** Mirror seluruh input lembar ke induk (sheet.data) — dasar save case
   *  lengkap & recalculate otomatis antar worksheet. */
  onStateChange?: (data: Worksheet8InitialState) => void;
}

export default function Worksheet8({
  ws1Ao = 0,
  readOnly = false,
  windKts = 0,
  windDirFrom,
  initialState,
  estHoursFromAllocation,
  estSourceName,
  onTrackSpacingChange,
  caseSearchNumber,
  onSearchNumberChange,
  onStateChange,
}: Worksheet8Props) {
  // Case & Metadata state
  const [caseTitle, setCaseTitle] = useState(initialState?.caseTitle ?? '-');
  const [plannerName, setPlannerName] = useState('-');
  const [searchDate, setSearchDate] = useState('-');
  // "Search Platform" = callsign kapal pemilik lembar (diisi AI Asisten dari
  // analisis kasus; fallback sruName; default dari soal Diklat XL 2026:
  // KN SAR Drupada). Editable oleh planner (input dotted).
  const [searchPlatform, setSearchPlatform] = useState(
    initialState?.searchPlatform ?? initialState?.sruName ?? 'KN SAR Drupada',
  );
  const [eyeHeight, setEyeHeight] = useState<''|'8'|'14'|'MERSHIP'>(initialState?.eyeHeight ?? '');
  // Search object default dari soal kasus: life raft kapasitas 6 orang PK-TAL —
  // disamakan dengan pilihan kartu objek AI Asisten (mirror halaman).
  const [searchObject, setSearchObject] = useState<W8Target|''>(initialState?.searchObject ?? 'raft6');
  const [visibilityKm, setVisibilityKm] = useState(initialState?.visibilityKm ?? '');
  // Fatigue default "No" (Ff = 1.0) — editable; pilih "Yes" → Ff = 0.9.
  const [isFatigue, setIsFatigue] = useState<''|'Yes'|'No'>(initialState?.isFatigue ?? 'No');
  // Search number default 1 (First search — kurva pertama Figure I-12);
  // sinkron dengan pilihan di Worksheet 1 (fs)/WS 2/WS 3.
  const [searchNumber, setSearchNumber] = useState<SearchNumber | 0>(initialState?.searchNumber ?? 1);
  useEffect(() => {
    if (caseSearchNumber && caseSearchNumber !== searchNumber) setSearchNumber(caseSearchNumber);
  }, [caseSearchNumber, searchNumber]);
  /** Ganti search number lokal + laporkan ke halaman (sinkron antar worksheet). */
  const changeSearchNumber = (n: SearchNumber | 0) => {
    setSearchNumber(n);
    if (n >= 1) onSearchNumberChange?.(n as SearchNumber);
  };
  const [vesselSpeedKts, setVesselSpeedKts] = useState(initialState?.vesselSpeedKts ?? 0); // Vessel search speed (kts)
  // Override nilai tabel appendix (klik nilai → panel verifikasi → Terapkan).
  const [fwOverride, setFwOverride] = useState<number | undefined>(initialState?.fwOverride);
  const [wuOverrides, setWuOverrides] = useState<Record<string, number>>(initialState?.wuOverrides ?? {});

  // Vessel eye heights: Eye height 8 ft (Small craft), Eye height 14 ft (Patrol boat), MERSHIP (Large ship bridge)
  const columns = ['Eye height 8 ft', 'Eye height 14 ft', 'MERSHIP'];

  // Math diekstraksi ke lib (PHASE 3): computeW8Row — rumus identik dengan versi inline sebelumnya
  // (termasuk pembulatan W/C 2 desimal dan T 1 desimal).
  // Angin header/penentu Fw (Table I-7): HASIL AKHIR WORKSHEET ASW dulu (permintaan
  // owner) — angin kasus hanya fallback bila ASW belum terisi; gelombang (seas)
  // kasus ikut menentukan baris — terburuk bila keduanya ada.
  const headerWindKts = windKts > 0 ? windKts : (initialState?.caseWindSpeed ?? 0);
  const headerWindDir = Math.round(windKts > 0 ? (windDirFrom ?? 0) : (initialState?.caseWindDirFrom ?? 0));
  const headerWindSource = windKts > 0 ? 'ASW' : (initialState?.caseWindSpeed !== undefined ? 'Kasus' : '-');
  const heights = ['8','14','MERSHIP'] as const;
  const w8Rows = heights.map((eye) => computeW8Row({
    target: searchObject,
    eyeHeight: eye,
    visibilityKm,
    windKts: headerWindKts,
    // ASW aktif → case wind TIDAK diteruskan agar baris Fw konsisten dengan
    // angin ASW di header (bukan "worst of" dua sumber berbeda).
    caseWindKts: windKts > 0 ? undefined : initialState?.caseWindSpeed,
    caseWaveHeightM: initialState?.caseWaveHeightM,
    fatigue: isFatigue,
    searchNumber,
    vesselSpeedKts,
    areaAoNm2: ws1Ao,
    overrides: { fw: fwOverride, Wu: wuOverrides[eye] },
  }));
  const wuList = w8Rows.map((r) => r.Wu);
  const fw = w8Rows[0].fw;
  const ff = w8Rows[0].ff;
  // Rujukan sel Table I-7 untuk nilai Fw (baris dari angin/seas, kolom dari search object)
  const fwRowKey = w8Rows[0].fwRow ? `r${w8Rows[0].fwRow}` : undefined;
  const fwColKey = searchObject ? w8TargetGroup(searchObject) : undefined;
  const ready = w8Rows[0].ready;
  const wFactors = w8Rows.map((r) => r.W);
  const trackSpacings = w8Rows.map((r) => r.S);
  const coverages = w8Rows.map((r) => r.C);
  const pods = w8Rows.map((r) => r.POD);

  // Search Area A from Worksheet 1 Ao
  const searchAreaA = ws1Ao;

  // Search Hours T required: T = A / (V * S) — dihitung di computeW8Row (lib)
  const hoursRequired = w8Rows.map((r) => r.T);

  // Available search hours from Worksheet No. 7
  const [hoursAvailable, setHoursAvailable] = useState(initialState?.hoursAvailable ?? 0);

  // "Total Search Hours Available" didapat dari Worksheet Alokasi Aset (EST =
  // 0.85 × OSE, jam) yang disesuaikan dengan SRU laut pemilik lembar ini.
  // Sinkron otomatis tiap kalkulasi alokasi berubah; input tetap bisa diedit
  // manual di antara sinkronisasi.
  useEffect(() => {
    if (readOnly) return;
    if (typeof estHoursFromAllocation !== 'number' || !(estHoursFromAllocation > 0)) return;
    setHoursAvailable(Number(estHoursFromAllocation.toFixed(2)));
  }, [estHoursFromAllocation, readOnly]);

  // Selected eye-height column for Area A
  const selIdx = heights.indexOf(eyeHeight as typeof heights[number]);
  const selW = selIdx >= 0 ? wFactors[selIdx] : 0;
  const selS = selIdx >= 0 ? trackSpacings[selIdx] : 0;
  const selC = selIdx >= 0 ? coverages[selIdx] : 0;
  const selP = selIdx >= 0 ? pods[selIdx] : 0;

  useEffect(() => {
    onTrackSpacingChange?.({
      spacingNm: selS,
      selection: eyeHeight || 'belum dipilih',
    });
  }, [onTrackSpacingChange, eyeHeight, selS]);

  // Mirror input lembar (nilai case Wind/Wave dipertahankan dari initialState —
  // sumbernya analisa AI kasus) ke induk tiap perubahan. Deps primitif → tanpa loop.
  useEffect(() => {
    onStateChange?.({
      caseTitle,
      sruName: initialState?.sruName,
      sruType: initialState?.sruType,
      searchPlatform: searchPlatform || initialState?.sruName || undefined,
      eyeHeight: eyeHeight || undefined,
      searchObject: searchObject || undefined,
      visibilityKm,
      isFatigue: isFatigue || undefined,
      searchNumber: searchNumber || undefined,
      vesselSpeedKts,
      hoursAvailable,
      caseWindDirFrom: initialState?.caseWindDirFrom,
      caseWindSpeed: initialState?.caseWindSpeed,
      caseWaveHeightM: initialState?.caseWaveHeightM,
      fwOverride,
      wuOverrides,
    });
  }, [
    onStateChange, caseTitle, searchPlatform, eyeHeight, searchObject, visibilityKm,
    isFatigue, searchNumber, vesselSpeedKts, hoursAvailable,
    initialState?.sruName, initialState?.sruType, initialState?.caseWindDirFrom,
    initialState?.caseWindSpeed, initialState?.caseWaveHeightM, fwOverride, wuOverrides,
  ]);

  // Option A
  const optA_Area = searchAreaA;
  const optA_S = selS;
  const optA_C = selC;
  const optA_P = selP;

  // Option B
  const optB_Area = Math.round(hoursAvailable * vesselSpeedKts * selS);
  const optB_S = selS;
  const optB_C = selC;
  const optB_P = selP;

  // Option C
  const optC_S = vesselSpeedKts > 0 && hoursAvailable > 0 ? Number((searchAreaA / (vesselSpeedKts * hoursAvailable)).toFixed(2)) : 0;
  const optC_C = optC_S > 0 ? Number((selW / optC_S).toFixed(2)) : 0;
  const optC_P = ready ? readFigureI12(optC_C, searchNumber || 1) : 0;

  // Option D compromises
  const optD_variations = [
    { sMod: selS * 0.8, name: '(i)' },
    { sMod: selS * 1.0, name: '(ii)' },
    { sMod: selS * 1.2, name: '(iii)' },
    { sMod: selS * 1.5, name: '(iv)' },
  ].map((item) => {
    const s = Number(item.sMod.toFixed(1));
    const a = Math.round(hoursAvailable * vesselSpeedKts * s);
    const c = s > 0 ? Number((selW / s).toFixed(2)) : 0;
    const p = ready ? readFigureI12(c, searchNumber || 1) : 0;
    return { name: item.name, a, s, c, p };
  });

  const handlePrint = () => {
    if (typeof window !== 'undefined') printActiveWorksheetFit();
  };

  return (
    <Card className="border-slate-800 shadow-sm bg-white overflow-hidden text-slate-900 font-sans print:border-none">
      <CardContent className="p-4 sm:p-6 space-y-4">
        {/* Printable / Viewable Official Appendix K Header */}
        <div className="flex items-center justify-between border-b-2 border-slate-800 pb-1 text-[9px] font-bold text-slate-700">
          <span>Appendix K – Worksheets</span>
          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1 text-[9px] bg-slate-100 hover:bg-slate-200 text-slate-800 px-2 py-0.5 rounded border border-slate-300 print:hidden transition-colors"
          >
            <Printer className="h-3 w-3" /> Cetak Lembar Ini
          </button>
        </div>

        {/* Outer Authentic Form Border */}
        <div className="border-2 border-slate-900 rounded bg-white text-[9px]">
          {/* Top Title Grid */}
          <div className="grid grid-cols-12 border-b-2 border-slate-900">
            {/* Left: Incident Reference */}
            <div className="col-span-3 p-2.5 border-r border-slate-800 flex flex-col justify-between">
              <span className="font-bold text-slate-700 uppercase tracking-wide text-[9px]">
                Incident Reference
              </span>
              <WsTip kind="text" title="Incident Reference" text={caseTitle && caseTitle !== '-' ? "Judul kasus/insiden SAR" : "Harus diisi: Nama kasus/insiden SAR"} fromCase={Boolean(initialState?.caseTitle)}>
                <input
                  type="text"
                  value={caseTitle}
                  disabled={readOnly}
                  suppressHydrationWarning
                  onChange={(e) => setCaseTitle(e.target.value)}
                  className="font-bold text-blue-900 bg-blue-50/50 border-b border-dotted border-slate-500 px-1 py-0.5 text-[9px] w-full mt-1"
                />
              </WsTip>
            </div>

            {/* Center: Search and Rescue - Worksheet No. 8 */}
            <div className="col-span-5 p-2.5 text-center flex flex-col items-center justify-center border-r border-slate-800 bg-slate-50/70">
              <div className="text-[9px] font-black tracking-wide text-slate-950 uppercase">
                Search and Rescue
              </div>
              <div className="text-[9px] font-bold text-slate-800 uppercase mt-0.5">
                Worksheet No. 8
              </div>
            </div>

            {/* Right: Compiled By & Date */}
            <div className="col-span-4 p-2.5 flex flex-col justify-between text-[9px] space-y-1">
              <div>
                <span className="text-slate-600">Compiled By: </span>
                <input
                  type="text"
                  value={plannerName}
                  disabled={readOnly}
                  suppressHydrationWarning
                  onChange={(e) => setPlannerName(e.target.value)}
                  className="font-bold text-blue-900 bg-blue-50/50 border-b border-dotted border-slate-500 px-1 py-0.5 text-[9px] w-2/3"
                />
              </div>
              <div>
                <span className="text-slate-600">Date: </span>
                <input
                  type="text"
                  value={searchDate}
                  disabled={readOnly}
                  suppressHydrationWarning
                  onChange={(e) => setSearchDate(e.target.value)}
                  className="font-bold text-blue-900 bg-blue-50/50 border-b border-dotted border-slate-500 px-1 py-0.5 text-[9px] w-2/3 font-mono"
                />
              </div>
            </div>
          </div>

          {/* Subheader Metadata Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 border-b-2 border-slate-900 p-2.5 bg-slate-50/40 text-[9px] gap-2">
            <div>
              <span className="text-slate-600">Search Platform: </span>
              <input
                type="text"
                value={searchPlatform}
                placeholder="Maritime vessel (Worksheet 8)"
                disabled={readOnly}
                suppressHydrationWarning
                onChange={(e) => setSearchPlatform(e.target.value)}
                className="font-bold text-blue-900 bg-blue-50/50 border-b border-dotted border-slate-500 px-1 py-0.5 text-[9px] w-2/3"
              />
            </div>
            <div>
              <span className="text-slate-600">Vessel Speed (V): </span>
              <WsTip kind="number" title="Vessel Speed (V)" text={vesselSpeedKts > 0 ? `Kecepatan pencarian kapal: ${vesselSpeedKts} knots` : "Harus diisi: Kecepatan kapal SRU dalam knots"} emptyHint="Masukkan kecepatan jelajah kapal SRU (knots) agar jam pencarian kapal (T = A/(V×S)) dapat dihitung.">
                <input
                  type="number"
                  value={vesselSpeedKts}
                  disabled={readOnly}
                  suppressHydrationWarning
                  onChange={(e) => setVesselSpeedKts(Number(e.target.value) || 0)}
                  className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-600 px-1 w-14 text-right font-mono"
                />
              </WsTip>{' '}
              <span className="font-semibold text-slate-700">Kts</span>
            </div>
            <div>
              <span className="text-slate-600">Search Object: </span>
              <WsTip kind="text" title="Search Object" text={searchObject ? `Objek sasaran carian kapal: ${searchObject}` : "Harus diisi: Pilih objek pencarian kapal"} emptyHint="Pilih objek sasaran pencarian kapal (PIW, Life raft, Kapal, dll.) untuk menentukan Uncorrected Sweep Width (Wu) dari Table I-3 atau Table I-4.">
                <select value={searchObject} disabled={readOnly} onChange={(e) => setSearchObject(e.target.value as W8Target|"")} className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1 w-48"><option value="">Pilih objek</option>{W8_TARGET_OPTIONS.filter((t) => eyeHeight !== 'MERSHIP' || ['person','raft4','raft6','raft15','raft25','boatUnder5','boat5to8','boat8to12','boat12to20'].includes(t.id)).map((t) => <option key={t.id} value={t.id}>{eyeHeight === 'MERSHIP' && t.id === 'boat5to8' ? 'Power Boat <7m' : eyeHeight === 'MERSHIP' && t.id === 'boat8to12' ? 'Power Boat <12m' : eyeHeight === 'MERSHIP' && t.id === 'boat12to20' ? 'Power Boat <24m' : t.label}</option>)}</select>
              </WsTip>
            </div>

            <div>
              <span className="text-slate-600">MET Visibility: </span>
              <WsTip kind="number" title="MET Visibility" text={visibilityKm ? `Jarak pandang cuaca: ${visibilityKm} km` : "Harus diisi: Pilih jarak pandang cuaca (km)"} emptyHint="Pilih jarak pandang cuaca (MET Visibility dalam km) untuk menentukan Uncorrected Sweep Width (Wu) dari Table I-3 atau Table I-4.">
                <select value={visibilityKm} disabled={readOnly} onChange={(e) => setVisibilityKm(e.target.value)} className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1"><option value="">Pilih km</option>{['2','5','10','15','20','>25','30','40'].map((v) => <option key={v} value={v}>{v}</option>)}</select>
              </WsTip> KM
            </div>
            <div>
              <span className="text-slate-600">Wind: </span>
              <WsTip kind="number" title="Wind" text={`Hasil akhir worksheet ASW: ${headerWindKts.toFixed(1)} knots${headerWindDir ? `, ${headerWindDir.toString().padStart(3, '0')}°T (DARI)` : ''}. Sumber: Worksheet ASW${headerWindSource === 'Kasus' ? ' — fallback kasus (ASW belum terisi)' : ''}`}>
                <span className="font-bold text-blue-900">{headerWindKts.toFixed(1)} Kts{headerWindDir ? ` · ${headerWindDir.toString().padStart(3, '0')}°` : ''} ({headerWindSource})</span>
              </WsTip>
            </div>
            {(initialState?.caseWaveHeightM ?? 0) > 0 && (
              <div>
                <span className="text-slate-600">Seas: </span>
                <span className="font-bold text-blue-900">{initialState?.caseWaveHeightM?.toFixed(1)} m (Kasus) — penentu baris Fw{'\u200b'}
                  <TableRefText
                    disabled={readOnly}
                    request={{
                      docId: 'appendix-i',
                      page: 16,
                      tableId: 'I-7',
                      rowKey: fwRowKey,
                      colKey: fwColKey,
                      sourceLabel: 'Worksheet 8 — Penentu baris Fw (Table I-7)',
                      currentValueLabel: `Fw ${fw.toFixed(2)} (baris winds/seas, kolom search object)`,
                    }}
                  >
                    Table I-7
                  </TableRefText>
                  {'\u200b'}bersama winds
                </span>
              </div>
            )}
            <div>
              <span className="text-slate-600">Fatigue Factor: </span>
              <select
                value={isFatigue}
                disabled={readOnly}
                suppressHydrationWarning
                onChange={(e) => setIsFatigue(e.target.value as ''|'Yes'|'No')}
                className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[9px]"
              >
                <option value="">Pilih status</option><option value="No">No (1.0)</option>
                <option value="Yes">Yes (0.9)</option>
              </select>
            </div>
          </div>
          <div className="px-3 py-2 bg-white border-b border-slate-300 flex flex-wrap gap-4 items-center text-[9px]">
            <label>Eye height for Area A: <select value={eyeHeight} disabled={readOnly} onChange={(e) => setEyeHeight(e.target.value as ''|'8'|'14'|'MERSHIP')} className="border rounded px-1"><option value="">Pilih</option><option value="8">8 ft</option><option value="14">14 ft</option><option value="MERSHIP">MERSHIP</option></select></label>
            <label>Search number ({'\u200b'}<TableRefText
              disabled={readOnly}
              request={{
                docId: 'appendix-i',
                page: 11,
                tableId: 'FIG-I-12',
                sourceLabel: 'Worksheet 8 — Search number (Figure I-12)',
                currentValueLabel: searchNumber ? `kurva pencarian ke-${searchNumber}` : 'kurva pencarian (pilih urutan)',
              }}
            >
              Figure I-12
            </TableRefText>): <select value={searchNumber} disabled={readOnly} onChange={(e) => changeSearchNumber(Number(e.target.value) as SearchNumber | 0)} className="border rounded px-1" title="Search number Figure I-12 — tersinkron dengan fs Worksheet 1, WS 2, dan WS 3"><option value={0}>-</option>{[1,2,3,4,5].map((n) => <option key={n} value={n}>{['First','Second','Third','Fourth','Fifth'][n-1]}</option>)}</select></label>
            <span className="text-slate-500">
              Wu:{'\u200b'}
              <TableRefText
                disabled={readOnly || !searchObject || !visibilityKm}
                request={{
                  docId: 'appendix-i',
                  page: 12,
                  tableId: eyeHeight === 'MERSHIP' ? 'I-4' : 'I-3',
                  rowKey: searchObject || undefined,
                  colKey: eyeHeight === 'MERSHIP' ? visibilityKm || undefined : visibilityKm ? `${eyeHeight}:${visibilityKm}` : undefined,
                  sourceLabel: `Worksheet 8 — Wu (Table ${eyeHeight === 'MERSHIP' ? 'I-4' : 'I-3'})`,
                  currentValueLabel: `${wuList[heights.indexOf(eyeHeight as typeof heights[number])] ?? wuList[0]} NM`,
                }}
              >
                Table {eyeHeight === 'MERSHIP' ? 'I-4' : 'I-3'}
              </TableRefText>
              {'\u200b'}· POD:{'\u200b'}
              <TableRefText
                disabled={readOnly}
                request={{
                  docId: 'appendix-i',
                  page: 11,
                  tableId: 'FIG-I-12',
                  sourceLabel: 'Worksheet 8 — POD (Figure I-12)',
                  currentValueLabel: `POD ${(selP || 0).toFixed(2)}% (C = ${(selC || 0).toFixed(2)}, urutan pencarian ke-${searchNumber || 1})`,
                  curvePoint: { coverage: selC || 0, pod: selP || 0, searchNumber: searchNumber || undefined },
                }}
              >
                Figure I-12
              </TableRefText>
              {'\u200b'}(rumus polinomial Excel POD.xls)
            </span>
          </div>

          {/* Main Evaluation Table: Vessel Sweep Width */}
          <table className="w-full border-collapse text-[9px] table-fixed">
            <thead>
              <tr className="bg-slate-200/90 text-slate-900 font-bold border-b-2 border-slate-800">
                <th className="py-2 px-3 text-left w-[46%] border-r border-slate-300">
                  Search Height (AGL)
                </th>
                {columns.map((col) => (
                  <th key={col} className="py-2 px-2 text-center w-[18%] border-r border-slate-300 last:border-r-0">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300 text-[9px]">
              {/* Row 1: Uncorrected Sweep Width */}
              <tr>
                <td className="py-1.5 px-3 font-medium text-slate-800 border-r border-slate-300">
                  <div className="font-bold">Uncorrected Sweep Width (Wu) -{'\u200b'}
                    <TableRefText
                      disabled={readOnly || !searchObject || !visibilityKm}
                      request={{
                        docId: 'appendix-i',
                        page: 12,
                        tableId: 'I-3',
                        rowKey: searchObject || undefined,
                        colKey: visibilityKm ? `8:${visibilityKm}` : undefined,
                        sourceLabel: 'Worksheet 8 — Wu (Table I-3 · eye 8 ft)',
                        currentValueLabel: `${wuList[0]} NM`,
                      }}
                    >
                      Table I-3
                    </TableRefText>
                    ,{'\u200b'}
                    <TableRefText
                      disabled={readOnly || !searchObject || !visibilityKm}
                      request={{
                        docId: 'appendix-i',
                        page: 12,
                        tableId: 'I-4',
                        rowKey: searchObject || undefined,
                        colKey: visibilityKm || undefined,
                        sourceLabel: 'Worksheet 8 — Wu (Table I-4 · MERSHIP)',
                        currentValueLabel: `${wuList[2]} NM`,
                      }}
                    >
                      I-4
                    </TableRefText>
                  </div>
                </td>
                {wuList.map((wu, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0">
                    <TableValue
                      disabled={readOnly || !searchObject || !visibilityKm}
                      request={{
                        docId: 'appendix-i',
                        page: 12,
                        tableId: heights[i] === 'MERSHIP' ? 'I-4' : 'I-3',
                        rowKey: searchObject || undefined,
                        colKey: heights[i] === 'MERSHIP' ? visibilityKm : `${heights[i]}:${visibilityKm}`,
                        sourceLabel: `Worksheet 8 — Wu (Table ${heights[i] === 'MERSHIP' ? 'I-4 MERSHIP' : `I-3 · eye ${heights[i]} ft`})`,
                        currentValue: wu,
                        currentValueLabel: `${wu.toFixed(1)} NM`,
                        allowOverride: true,
                        applyOverride: (v) => setWuOverrides((prev) => ({ ...prev, [heights[i]]: v > 0 ? v : 0 })),
                      }}
                      className="font-bold text-blue-900 font-mono"
                    >
                      {wu.toFixed(1)}
                    </TableValue>{' '}
                    <span className="text-slate-500 text-[9px]">NM</span>
                  </td>
                ))}
              </tr>

              {/* Row 2: Weather Correction Factor Fw */}
              <tr>
                <td className="py-1.5 px-3 font-medium text-slate-800 border-r border-slate-300">
                  <div>Maritime: Weather Correction Factor (Fw) -{'\u200b'}
                    <TableRefText
                      disabled={readOnly}
                      request={{
                        docId: 'appendix-i',
                        page: 16,
                        tableId: 'I-7',
                        rowKey: fwRowKey,
                        colKey: fwColKey,
                        sourceLabel: 'Worksheet 8 — Fw (Table I-7)',
                        currentValueLabel: `Fw ${fw.toFixed(2)} (baris winds/seas, kolom search object)`,
                      }}
                    >
                      Table I-7
                    </TableRefText>
                  </div>
                  <div className="text-[9px] text-slate-500">baris: winds (header) / seas &middot; kolom: search object</div>
                </td>
                {columns.map((_, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-900">
                    <TableValue
                      disabled={readOnly}
                      request={{
                        docId: 'appendix-i',
                        page: 16,
                        tableId: 'I-7',
                        rowKey: fwRowKey,
                        colKey: fwColKey,
                        sourceLabel: 'Worksheet 8 — Fw (Table I-7)',
                        currentValue: fw,
                        currentValueLabel: fw.toFixed(2),
                        allowOverride: true,
                        applyOverride: (v) => setFwOverride(v > 0 ? v : 0),
                      }}
                    >
                      {fw.toFixed(2)}
                    </TableValue>
                  </td>
                ))}
              </tr>

              {/* Row 3: Fatigue Correction Factor Ff */}
              <tr>
                <td className="py-1.5 px-3 font-medium text-slate-800 border-r border-slate-300">
                  <div className="font-semibold">Fatigue Correction Factor (Ff)</div>
                  <div className="text-[9px] text-slate-500">
                    if crew will be suffering significant fatigue enter 0.9, otherwise enter 1.0
                  </div>
                </td>
                {columns.map((_, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-900">
                    {ff.toFixed(2)}
                  </td>
                ))}
              </tr>

              {/* Row 4: Sweep Width Factor W = Wu.Fw.Ff */}
              <tr className="bg-blue-50/40">
                <td className="py-1.5 px-3 font-bold text-slate-900 border-r border-slate-300">
                  Sweep Width Factor W = Wu.Fw.Ff
                </td>
                {wFactors.map((w, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-950 text-[9px]">
                    <WsTip kind="formula" title={`Sweep Width Factor W (${columns[i]})`} emptyHint="Pilih Search Object dan MET Visibility di atas untuk menentukan Wu (Table I-3/I-4) agar W dapat dihitung." formula={{ expr: "W = Wu × Fw × Ff", steps: [`Wu = ${wuList[i]?.toFixed(1) ?? '—'} NM (Table I-3/I-4)`, `Fw = ${fw.toFixed(2)} (Table I-7)`, `Ff = ${ff.toFixed(2)}`, `W = ${w.toFixed(2)} NM`] }}>
                      <span>{w.toFixed(2)} <span className="text-[9px] font-normal text-slate-600">NM</span></span>
                    </WsTip>
                  </td>
                ))}
              </tr>

              {/* Row 5: Practical Track Spacing S */}
              <tr>
                <td className="py-1.5 px-3 font-medium text-slate-800 border-r border-slate-300">
                  Practical Track Spacing S (NM)
                </td>
                {trackSpacings.map((s, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-slate-800">
                    <WsTip kind="formula" title={`Practical Track Spacing S (${columns[i]})`} emptyHint="Pilih Search Object dan MET Visibility di atas agar Sweep Width W dan rekomendasi spasi lintasan S dapat dihitung." formula={{ expr: "S = W / Coverage_Target", steps: [`W = ${wFactors[i]?.toFixed(2)} NM`, `S rekomendasi = ${s.toFixed(2)} NM`] }}>
                      <span>{s.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')} <span className="text-[9px] text-slate-500">NM</span></span>
                    </WsTip>
                  </td>
                ))}
              </tr>

              {/* Row 6: Coverage Factor C = W/S */}
              <tr>
                <td className="py-1.5 px-3 font-medium text-slate-800 border-r border-slate-300">
                  Coverage Factor C = W/S
                </td>
                {coverages.map((c, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-indigo-900">
                    <WsTip kind="formula" title={`Coverage Factor C (${columns[i]})`} emptyHint="Coverage C = W / S. Nilai Sweep Width W dan Track Spacing S harus terisi terlebih dahulu." formula={{ expr: "C = W / S", steps: [`W = ${wFactors[i]?.toFixed(2)} NM`, `S = ${trackSpacings[i]?.toFixed(2)} NM`, `C = ${wFactors[i]?.toFixed(2)} / ${trackSpacings[i]?.toFixed(2)} = ${c.toFixed(2)}`] }}>
                      <span>{c.toFixed(2)}</span>
                    </WsTip>
                    {c > 0 && c < 0.5 && <span className="block text-[9px] text-amber-700">C &lt; 0.5</span>}
                  </td>
                ))}
              </tr>

              {/* Row 7: Probability of Detection (POD) */}
              <tr className="bg-emerald-50/50">
                <td className="py-1.5 px-3 font-bold text-emerald-950 border-r border-slate-300">
                  Probability of Detection (POD)
                </td>
                {pods.map((p, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-black text-emerald-900">
                    <WsTip kind="table" title={`Probability of Detection POD (${columns[i]})`} emptyHint="POD dibaca dari kurva Figure I-12 setelah Coverage C (W/S) terhitung." text={`POD dihitung dari kurva Figure I-12 untuk Coverage C = ${coverages[i]?.toFixed(2)} pada pencarian ke-${caseSearchNumber || 1}.`} tableRef={{ name: "Figure I-12", no: "Appendix I hal. 11" }}>
                      <TableValue
                        disabled={readOnly}
                        request={{
                          docId: 'appendix-i',
                          page: 11,
                          tableId: 'FIG-I-12',
                          sourceLabel: 'Worksheet 8 — POD (Figure I-12)',
                          currentValue: p,
                          currentValueLabel: `${p.toFixed(2)}%`,
                          allowOverride: false,
                          curvePoint: { coverage: coverages[i] ?? 0, pod: p, searchNumber: caseSearchNumber || undefined },
                        }}
                        title="Klik untuk lihat Figure I-12 (POD) di Appendix"
                      >
                        {p.toFixed(2)}
                      </TableValue>
                      %
                    </WsTip>
                  </td>
                ))}
              </tr>

              {/* Row 8: Search Area A */}
              <tr>
                <td className="py-1.5 px-3 font-medium text-slate-800 border-r border-slate-300">
                  Search Area A (SQ NM) <span className="text-[9px] text-slate-500 font-mono">(dari Worksheet 1)</span>
                </td>
                {columns.map((_, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-slate-900">
                    <WsTip kind="number" title="Search Area A (SQ NM)" emptyHint="Isi Worksheet 1 terlebih dahulu hingga Radius R didapat. Search Area Ao = (2R)² akan diwariskan otomatis ke baris ini." text="Luas area pencarian Ao (NM²) — diwariskan dari perhitungan Worksheet 1: Ao = (2R)²">
                      <span>{searchAreaA}</span>
                    </WsTip>
                  </td>
                ))}
              </tr>

              {/* Row 9: Search Hours T required */}
              <tr className="bg-slate-100/70 border-b-2 border-slate-900">
                <td className="py-1.5 px-3 font-bold text-slate-900 border-r border-slate-300">
                  <div>Search Hours (T) Required at {vesselSpeedKts} KTS (V)</div>
                  <div className="text-[9px] text-slate-600 font-mono">T = A/VS</div>
                </td>
                {hoursRequired.map((t, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-900 text-[9px]">
                    <WsTip kind="formula" title={`Search Hours Required T (${columns[i]})`} emptyHint="Masukkan Kecepatan Kapal (V), pilih Objek Carian & Jarak Pandang di atas, dan pastikan Search Area A dari Worksheet 1 sudah ada agar T = A / (V × S) dapat dihitung." formula={{ expr: "T = A / (V × S)", steps: [`A = ${searchAreaA} NM²`, `V = ${vesselSpeedKts} kts`, `S = ${trackSpacings[i]?.toFixed(2)} NM`, `V × S = ${(vesselSpeedKts * (trackSpacings[i] ?? 1)).toFixed(1)} NM²/jam`, `T = ${searchAreaA} / ${(vesselSpeedKts * (trackSpacings[i] ?? 1)).toFixed(1)} = ${t.toFixed(1)} jam`] }}>
                      <span>{t.toFixed(1)} <span className="text-[9px] font-normal text-slate-600">hrs</span></span>
                    </WsTip>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>

          {/* Section: Total Search Hours Available */}
          <div className="p-2.5 bg-slate-50 border-b-2 border-slate-900 text-[9px] flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-bold text-slate-800">
                Total Search Hours Available:
              </span>{' '}
              <input
                type="number"
                step="0.1"
                value={hoursAvailable}
                disabled={readOnly}
                suppressHydrationWarning
                onChange={(e) => setHoursAvailable(Number(e.target.value) || 0)}
                className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-2 py-0.5 w-16 text-right font-mono"
              />{' '}
              {typeof estHoursFromAllocation === 'number' && estHoursFromAllocation > 0
                ? <span className="font-medium text-slate-600">hrs — dari Worksheet Alokasi Aset SRU (EST Maritime{estSourceName ? ` · ${estSourceName}` : ''}) · sinkron otomatis per SRU laut</span>
                : <span className="font-medium text-slate-600">hrs — dari Worksheet Alokasi Aset SRU (lembar EST Maritime) · lengkapi EST SRU ini di tab Alokasi Aset agar tersinkron otomatis</span>}
            </div>
            <span className="text-[9px] text-slate-500 font-mono italic">
              Vessel Search Planning & Trade-offs
            </span>
          </div>

          {/* Area Options A, B, C, D */}
          <div className="p-3 space-y-2.5 text-[9px] font-mono">
            {/* Option A */}
            <div className="border border-slate-300 rounded p-2 bg-white">
              <div className="font-sans font-bold text-slate-800 text-[9px] mb-1">
                A. Whole Area Calculated at a Search Height of{' '}
                <span className="text-blue-900 font-bold underline">{eyeHeight ? eyeHeight === 'MERSHIP' ? 'MERSHIP' : `Eye height ${eyeHeight} ft` : 'pilih eye height'}</span>{' '}
                <span className="font-normal text-slate-500">(A dari Worksheet 1; C = W/S)</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-[9px]">
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">A (SQ. NM)</span>
                  <span className="font-bold text-blue-900">{optA_Area}</span>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">S (NM)</span>
                  <span className="font-bold text-blue-900">{optA_S.toFixed(1)}</span>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">C</span>
                  <span className="font-bold text-blue-900">{optA_C.toFixed(2)}</span>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">P (%)</span>
                  <span className="font-bold text-emerald-800">{optA_P}%</span>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">FOR SEARCH</span>
                  <span className="font-bold text-slate-800">*</span>
                </div>
              </div>
            </div>

            {/* Option B */}
            <div className="border border-slate-300 rounded p-2 bg-white">
              <div className="font-sans font-bold text-slate-800 text-[9px] mb-1">
                B. Modified Area at Calculated Track Spacing in Available Hours
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-[9px]">
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">A (SQ. NM)</span>
                  <span className="font-bold text-blue-900">{optB_Area}</span>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">S (NM)</span>
                  <span className="font-bold text-blue-900">{optB_S.toFixed(1)}</span>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">C</span>
                  <span className="font-bold text-blue-900">{optB_C.toFixed(2)}</span>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">P (%)</span>
                  <span className="font-bold text-emerald-800">{optB_P}%</span>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">FOR SEARCH</span>
                  <span className="font-bold text-slate-400">-</span>
                </div>
              </div>
            </div>

            {/* Option C */}
            <div className="border border-slate-300 rounded p-2 bg-white">
              <div className="font-sans font-bold text-slate-800 text-[9px] mb-1">
                C. Whole Area at Modified Track Spacing in Available Hours
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-[9px]">
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">A (SQ. NM)</span>
                  <span className="font-bold text-blue-900">{searchAreaA}</span>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">S (NM)</span>
                  <span className="font-bold text-blue-900">{optC_S.toFixed(1)}</span>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">C</span>
                  <span className="font-bold text-blue-900">{optC_C.toFixed(2)}</span>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">P (%)</span>
                  <span className="font-bold text-emerald-800">{optC_P}%</span>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">FOR SEARCH</span>
                  <span className="font-bold text-slate-400">-</span>
                </div>
              </div>
            </div>

            {/* Option D: Compromises */}
            <div className="border border-slate-300 rounded p-2 bg-white">
              <div className="font-sans font-bold text-slate-800 text-[9px] mb-1">
                D. Compromise Area and Modified Practical Track Spacing in Available Hours
              </div>
              <div className="space-y-1 mt-1">
                {optD_variations.map((v) => (
                  <div key={v.name} className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-[9px]">
                    <div className="border border-slate-200 p-0.5 rounded bg-slate-50">
                      <span className="text-slate-600 font-sans text-[9px] mr-1">{v.name} A:</span>
                      <span className="font-bold text-blue-900">{v.a}</span> SQ.NM
                    </div>
                    <div className="border border-slate-200 p-0.5 rounded bg-slate-50">
                      <span className="text-slate-600 font-sans text-[9px] mr-1">S:</span>
                      <span className="font-bold text-blue-900">{v.s}</span> NM
                    </div>
                    <div className="border border-slate-200 p-0.5 rounded bg-slate-50">
                      <span className="text-slate-600 font-sans text-[9px] mr-1">C:</span>
                      <span className="font-bold text-blue-900">{v.c}</span>
                    </div>
                    <div className="border border-slate-200 p-0.5 rounded bg-slate-50">
                      <span className="text-slate-600 font-sans text-[9px] mr-1">P:</span>
                      <span className="font-bold text-emerald-800">{v.p}%</span>
                    </div>
                    <div className="border border-slate-200 p-0.5 rounded bg-slate-50">
                      <span className="font-bold text-slate-400">-</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Form Footer */}
          <div className="p-2 border-t border-slate-800 bg-slate-100 flex items-center justify-between text-[9px] text-slate-600">
            <span className="italic">Mark selected variables with *</span>
            <span className="font-bold font-mono">K-9</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
