'use client';

import { printActiveWorksheetFit } from '@/lib/sar/printFit';
import React, { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { type LatLng } from '@/lib/sar/sarCalculations';

import type { DatumData, DatumResults } from '@/components/sar/DatumWorksheet';
import { Printer, Wind, Eye } from 'lucide-react';
import { toast } from 'sonner';

import { computeW2Row, readFigureI12, W2_TARGET_OPTIONS, W2_VISIBILITY_LABELS, type W2Target, type SearchNumber } from '@/lib/sar/wscPodTables';
import TableValue from '@/components/sar/TableValue';
import TableRefText from '@/components/sar/TableRefText';
import { WsTip } from '@/components/sar/WsTip';

export interface Worksheet2InitialState {
  caseTitle?: string;
  /** Lingkungan assignment agar hasil WS2/Land dirutekan ke kalkulator yang benar. */
  searchEnvironment?: 'maritime' | 'land';
  /** Nama SRU/alut pemilik lembar ini (multi-SRU: 1 alut = 1 lembar). Komponen mengabaikannya. */
  sruName?: string;
  searchPlatform?: 'fixed-wing' | 'helicopter';
  searchTas?: number;
  searchObject?: W2Target;
  visibilityIndex?: number;
  isFatigue?: 'Yes' | 'No';
  piwFlotationKnown?: boolean;
  searchNumber?: SearchNumber;
  selectedHeight?: 500 | 1000 | 1500 | 2000;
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
   *  fw/fs per lembar; wuOverrides per ketinggian (kunci '500'..'2000'). 0 = kembali ke tabel. */
  fwOverride?: number;
  fsOverride?: number;
  wuOverrides?: Record<string, number>;
}

interface Worksheet2Props {
  lkp: LatLng;
  datumData: DatumData | null;
  datumResults: DatumResults | null;
  aswDirFrom: number;
  /** Angin permukaan efektif dari mirror halaman (asw.aswSpeed) — selalu segar
   *  walau tab Datum/ASW belum pernah dibuka; fallback datumData.aswSpeed. */
  aswSpeedKts?: number;
  ws1Ao?: number;
  readOnly?: boolean;
  initialState?: Worksheet2InitialState;
  /** EST (Effective Search Time, jam) SRU pemilik lembar ini dari Worksheet
   *  Alokasi Aset — sumber otomatis "Total Search Hours Available" (nilai
   *  disesuaikan dengan SRU udara pemilik lembar, sinkron tiap alokasi berubah). */
  estHoursFromAllocation?: number;
  /** Nama SRU sumber EST (untuk teks keterangan). */
  estSourceName?: string;
  onTrackSpacingChange?: (result: { platform: 'fixed-wing' | 'helicopter' | null; spacingNm: number; selection: string }) => void;
  /** Search number kasus (1..5, Figure I-12) — sinkron otomatis antar WS 1 (fs)
   *  /WS 2/WS 3/WS 8. Bila diubah di worksheet mana pun, lembar lain mengikuti. */
  caseSearchNumber?: SearchNumber;
  /** Laporkan perubahan search number ke halaman agar worksheet lain ikut. */
  onSearchNumberChange?: (n: SearchNumber) => void;
  /** Mirror seluruh input lembar ke induk (sheet.data) — dasar save case
   *  lengkap & recalculate otomatis: editan manual tidak hilang saat pindah
   *  tab/remount, dan induk bisa memicu hitungan ulang worksheet terkait. */
  onStateChange?: (data: Worksheet2InitialState) => void;
}

export default function Worksheet2({
  lkp,
  datumData,
  aswDirFrom,
  aswSpeedKts,
  ws1Ao = 0,
  readOnly = false,
  initialState,
  estHoursFromAllocation,
  estSourceName,
  onTrackSpacingChange,
  caseSearchNumber,
  onSearchNumberChange,
  onStateChange,
}: Worksheet2Props) {
  // Case & Metadata state
  const [caseTitle, setCaseTitle] = useState(initialState?.caseTitle ?? '-');
  const [plannerName, setPlannerName] = useState('-');
  const [searchDate, setSearchDate] = useState('-');
  const [searchPlatform, setSearchPlatform] = useState<'' | 'fixed-wing' | 'helicopter'>(initialState?.searchPlatform ?? '');
  const [searchTas, setSearchTas] = useState(initialState?.searchTas ?? 0);
  const [searchObject, setSearchObject] = useState<W2Target | ''>(initialState?.searchObject ?? '');
  const [visibilityIndex, setVisibilityIndex] = useState(initialState?.visibilityIndex ?? -1);
  // Fatigue Factor default "No" (Ff = 1.0) — editable; pilih "Yes" → Ff = 0.9.
  const [isFatigue, setIsFatigue] = useState<'' | 'Yes' | 'No'>(initialState?.isFatigue ?? 'No');
  const [piwFlotationKnown, setPiwFlotationKnown] = useState(initialState?.piwFlotationKnown ?? false);
  // Search number default 1 (First search — kurva pertama Figure I-12);
  // sinkron dengan pilihan di Worksheet 1 (fs)/WS 3/WS 8.
  const [searchNumber, setSearchNumber] = useState<SearchNumber | 0>(initialState?.searchNumber ?? 1);
  useEffect(() => {
    if (caseSearchNumber && caseSearchNumber !== searchNumber) setSearchNumber(caseSearchNumber);
  }, [caseSearchNumber, searchNumber]);
  /** Ganti search number lokal + laporkan ke halaman (sinkron antar worksheet). */
  const changeSearchNumber = (n: SearchNumber | 0) => {
    setSearchNumber(n);
    if (n >= 1) onSearchNumberChange?.(n as SearchNumber);
  };
  const [selectedHeight, setSelectedHeight] = useState<500 | 1000 | 1500 | 2000 | 0>(initialState?.selectedHeight ?? 0);
  // Override nilai tabel appendix (klik nilai → panel verifikasi → Terapkan).
  // HARUS sebelum w2Rows (dipakai pada input overrides computeW2Row).
  const [fwOverride, setFwOverride] = useState<number | undefined>(initialState?.fwOverride);
  const [fsOverride, setFsOverride] = useState<number | undefined>(initialState?.fsOverride);
  const [wuOverrides, setWuOverrides] = useState<Record<string, number>>(initialState?.wuOverrides ?? {});
  // Angin penentu header: mirror halaman dulu (statis segar antar tab),
  // fallback mirror Datum (isi 0 bila tab Datum belum pernah dibuka).
  const windKts = aswSpeedKts ?? datumData?.aswSpeed ?? 0;
  // Header wind: prioritas angin dari soal kasus (analisa AI Asisten) — default
  // dari soal Diklat XL 2026: 055°/20 kts (tabel asset SRU) — fallback ke angin
  // ASW bila kasus lain tidak menyebut angin permukaan.
  const caseWindDirFrom = initialState?.caseWindDirFrom ?? 55;
  const caseWindSpeed = initialState?.caseWindSpeed ?? 20;
  const caseWaveHeightM = initialState?.caseWaveHeightM;
  const hasCaseWind = true;
  const headerWindDir = hasCaseWind ? (caseWindDirFrom ?? aswDirFrom) : aswDirFrom;
  const headerWindKts = hasCaseWind ? (caseWindSpeed ?? windKts) : windKts;
  const heights = [500, 1000, 1500, 2000];
  const targetMeta = W2_TARGET_OPTIONS.find((target) => target.id === searchObject); // UI: ceklis PIW

  // ===== Angin ketinggian live + MET visibility live (koordinat LKP) =====
  const [liveHeightFt, setLiveHeightFt] = useState<500 | 1000 | 1500 | 2000>(1000);
  const [windAtHeight, setWindAtHeight] = useState<{
    heightFt: number; dirFromDeg: number; speedKts: number; source: string; validTime: string;
  } | null>(null);
  const [windLiveLoading, setWindLiveLoading] = useState(false);
  const [visLiveLoading, setVisLiveLoading] = useState(false);
  const [visLiveStatus, setVisLiveStatus] = useState<string | null>(null);

  const handleFetchWindAtHeight = async () => {
    if (windLiveLoading) return;
    setWindLiveLoading(true);
    try {
      const res = await fetch(
        `/api/weather/wind-aloft?lat=${lkp.lat}&lng=${lkp.lng}&levels=${liveHeightFt}`,
        { cache: 'no-store' },
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error ?? `HTTP ${res.status}`);
      if (json.status !== 'ok') throw new Error(json.error ?? 'layanan data angin tidak merespons');
      const level = (json.levels as Array<{ levelFt: number; dirFromDeg: number; speedKts: number }>).find(
        (l) => l.levelFt === liveHeightFt,
      );
      if (!level) throw new Error(`data angin ${liveHeightFt} ft tidak tersedia`);
      setWindAtHeight({
        heightFt: liveHeightFt,
        dirFromDeg: level.dirFromDeg,
        speedKts: level.speedKts,
        source: json.source ?? '-',
        validTime: json.validTime ?? '',
      });
      toast.success(`Angin ${liveHeightFt} ft terambil`, {
        description: `${level.dirFromDeg}°T / ${level.speedKts} kts · koordinat LKP worksheet 1`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'gagal mengambil angin ketinggian';
      toast.error('Ambil angin ketinggian gagal', { description: message });
    } finally {
      setWindLiveLoading(false);
    }
  };

  const handleFetchVisibility = async () => {
    if (visLiveLoading) return;
    setVisLiveLoading(true);
    setVisLiveStatus(null);
    try {
      const res = await fetch(
        `/api/weather/visibility?lat=${lkp.lat}&lng=${lkp.lng}&heightFt=${liveHeightFt}`,
        { cache: 'no-store' },
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error ?? `HTTP ${res.status}`);
      if (json.status !== 'ok' || typeof json.visibilityKm !== 'number') {
        throw new Error(json.error ?? 'layanan visibility tidak merespons');
      }
      // Petakan km hasil live ke kolom label MET Visibility terdekat (label '>40' = 40).
      const labelValues = W2_VISIBILITY_LABELS.map((label) => Number(label.replace('>', '')));
      let bestIdx = 0;
      let bestDiff = Number.POSITIVE_INFINITY;
      labelValues.forEach((value, index) => {
        const diff = Math.abs(value - json.visibilityKm);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = index;
        }
      });
      setVisibilityIndex(bestIdx);
      setVisLiveStatus(
        `MET visibility live: ${json.visibilityKm} km → kolom "${W2_VISIBILITY_LABELS[bestIdx]}" · sumber: ${json.source}` +
          `${json.location?.desa ? ` (${json.location.desa})` : ''} · ${json.note}`,
      );
      toast.success(`MET visibility live: ${json.visibilityKm} km`, {
        description: `Diisi ke kolom "${W2_VISIBILITY_LABELS[bestIdx]}" · ${json.source}`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'gagal mengambil MET visibility';
      setVisLiveStatus(`Gagal mengambil MET visibility live: ${message}`);
      toast.error('Ambil MET visibility gagal', { description: message });
    } finally {
      setVisLiveLoading(false);
    }
  };
  // Math diekstraksi ke lib (PHASE 3): computeW2Row — rumus identik dengan versi inline sebelumnya.
  // Penentu Fw (Table I-7): ANGIN HEADER worksheet (angin kasus bila ada, fallback angin ASW);
  // gelombang (seas) kasus ikut menentukan baris — terburuk bila keduanya ada.
  const w2Rows = heights.map((height) => computeW2Row({
    platform: searchPlatform,
    target: searchObject,
    heightFt: height as 500 | 1000 | 1500 | 2000,
    visibilityIndex,
    windKts,
    caseWindKts: caseWindSpeed,
    caseWaveHeightM,
    tasKts: searchTas,
    fatigue: isFatigue,
    searchNumber,
    piwFlotationKnown,
    areaAoNm2: ws1Ao,
    overrides: { fw: fwOverride, fs: fsOverride, Wu: wuOverrides[String(height)] },
  }));
  const fw = w2Rows[0].fw;
  const fs = w2Rows[0].fs;
  const ff = w2Rows[0].ff;
  // Rujukan sel Table I-7 untuk nilai Fw (baris dari angin/seas, kolom dari search object)
  const fwRowKey = w2Rows[0].fwRow ? `r${w2Rows[0].fwRow}` : undefined;
  // Kolom Table I-8 untuk Fs sesuai platform + TAS
  const fsColKey = searchPlatform === 'fixed-wing'
    ? (searchTas > 0 && searchTas <= 150 ? 'fw<=150' : searchTas === 180 ? 'fw180' : searchTas === 210 ? 'fw210' : undefined)
    : searchPlatform === 'helicopter'
      ? ([60, 90, 120, 140].includes(searchTas) ? `heli${searchTas}` : undefined)
      : undefined;
  const wuList = w2Rows.map((r) => r.Wu);
  const factorsReady = w2Rows[0].ready;
  const wFactors = w2Rows.map((r) => r.W);
  const trackSpacings = w2Rows.map((r) => r.S);
  const coverages = w2Rows.map((r) => r.C);
  const pods = w2Rows.map((r) => r.POD);

  // Search Area A from Worksheet 1 Ao
  const searchAreaAo = ws1Ao;

  // Search Hours T required: T = A / (V * S) — dihitung di computeW2Row (lib)
  const hoursRequired = w2Rows.map((r) => r.T);

  // Available search hours (e.g. from 2 sorties of 2.5 hrs = 5.0 hrs)
  const [hoursAvailable, setHoursAvailable] = useState(initialState?.hoursAvailable ?? 0);

  // "Total Search Hours Available" didapat dari Worksheet Alokasi Aset (EST =
  // 0.85 × OSE, jam) yang disesuaikan dengan SRU udara pemilik lembar ini.
  // Sinkron otomatis tiap kalkulasi alokasi berubah; input tetap bisa diedit
  // manual di antara sinkronisasi.
  useEffect(() => {
    if (readOnly) return;
    if (typeof estHoursFromAllocation !== 'number' || !(estHoursFromAllocation > 0)) return;
    setHoursAvailable(Number(estHoursFromAllocation.toFixed(2)));
  }, [estHoursFromAllocation, readOnly]);

  // Sections A, B, C, D calculations based on chosen height (1000 ft -> idx 1)
  const selIdx = heights.indexOf(selectedHeight);
  const selW = selIdx >= 0 ? wFactors[selIdx] : 0;
  const selS = selIdx >= 0 ? trackSpacings[selIdx] : 0;
  const selC = selIdx >= 0 ? coverages[selIdx] : 0;
  const selP = selIdx >= 0 ? pods[selIdx] : 0;

  useEffect(() => {
    onTrackSpacingChange?.({
      platform: searchPlatform || null,
      spacingNm: selS,
      selection: selectedHeight ? `${selectedHeight} ft` : 'belum dipilih',
    });
  }, [onTrackSpacingChange, searchPlatform, selectedHeight, selS]);

  // Mirror input lembar (nilai case Wind/Wave dipertahankan dari initialState —
  // sumbernya analisa AI kasus, bukan input lokal) ke induk tiap perubahan.
  // Deps primitif + callback stabil dari induk → tanpa loop re-render.
  useEffect(() => {
    onStateChange?.({
      caseTitle,
      sruName: initialState?.sruName,
      searchPlatform: searchPlatform || undefined,
      searchTas,
      searchObject: searchObject || undefined,
      visibilityIndex,
      isFatigue: isFatigue || undefined,
      piwFlotationKnown,
      searchNumber: searchNumber || undefined,
      selectedHeight: selectedHeight || undefined,
      hoursAvailable,
      caseWindDirFrom: caseWindDirFrom,
      caseWindSpeed: caseWindSpeed,
      caseWaveHeightM: initialState?.caseWaveHeightM,
      fwOverride,
      fsOverride,
      wuOverrides,
    });
  }, [
    onStateChange, caseTitle, searchPlatform, searchTas, searchObject, visibilityIndex,
    isFatigue, piwFlotationKnown, searchNumber, selectedHeight, hoursAvailable,
    caseWindDirFrom, caseWindSpeed,
    initialState?.sruName, initialState?.caseWaveHeightM, fwOverride, fsOverride, wuOverrides,
  ]);

  // Option A: Whole Area at chosen height
  const optA_Area = searchAreaAo;
  const optA_S = selS;
  const optA_C = selC;
  const optA_P = selP;

  // Option B: Modified Area at Calculated Spacing in Available Hours (A = T * V * S)
  const optB_Area = hoursAvailable * searchTas * selS;
  const optB_S = selS;
  const optB_C = selC;
  const optB_P = selP;

  // Option C: Whole Area at Modified Track Spacing in Available Hours (S = A / (V * T))
  const optC_S = searchTas > 0 && hoursAvailable > 0 ? searchAreaAo / (searchTas * hoursAvailable) : 0;
  const optC_C = optC_S > 0 ? selW / optC_S : 0;
  const optC_P = factorsReady ? readFigureI12(optC_C, searchNumber || 1) : 0;

  // Option D compromises
  const optD_variations = [
    { sMod: selS * 0.8, name: '(i)' },
    { sMod: selS * 1.0, name: '(ii)' },
    { sMod: selS * 1.2, name: '(iii)' },
    { sMod: selS * 1.5, name: '(iv)' },
  ].map((item) => {
    const s = Number(item.sMod.toFixed(1));
    const a = hoursAvailable * searchTas * s;
    const c = s > 0 ? selW / s : 0;
    const p = factorsReady ? readFigureI12(c, searchNumber || 1) : 0;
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

            {/* Center: Search and Rescue - Worksheet No. 2 (Maritime) */}
            <div className="col-span-5 p-2.5 text-center flex flex-col items-center justify-center border-r border-slate-800 bg-slate-50/70">
              <div className="text-[9px] font-black tracking-wide text-slate-950 uppercase">
                Search and Rescue
              </div>
              <div className="text-[9px] font-bold text-slate-800 uppercase mt-0.5">
                Worksheet No. 2 (Maritime)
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
              <select
                value={searchPlatform}
                disabled={readOnly}
                onChange={(e) => setSearchPlatform(e.target.value as '' | 'fixed-wing' | 'helicopter')}
                className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1 w-44"
              ><option value="">Pilih platform</option><option value="fixed-wing">Fixed Wing</option><option value="helicopter">Helicopter</option></select>
              {/* Call sign SRU pemilik lembar (1 SRU udara = 1 lembar WS 2) —
                  diisi AI Asisten dari analisis kasus, tampil di belakang
                  pilihan platform: "Helicopter — HR-3604". */}
              {initialState?.sruName ? (
                <span className="ml-1.5 font-bold text-blue-900 whitespace-nowrap">
                  — {initialState.sruName}
                </span>
              ) : null}
            </div>
            <div>
              <span className="text-slate-600">Search Platform TAS: </span>
              <WsTip kind="number" title="True Airspeed (TAS)" text={searchTas > 0 ? `Kecepatan udara sebenarnya: ${searchTas} knots` : "Harus diisi: Kecepatan terbang SRU dalam knots"} emptyHint="Masukkan kecepatan jelajah terbang SRU udara (True Airspeed dalam knots) agar jam pencarian (T = A/(V×S)) dapat dihitung.">
                <input
                  type="number"
                  value={searchTas}
                  disabled={readOnly}
                  suppressHydrationWarning
                  onChange={(e) => setSearchTas(Number(e.target.value) || 0)}
                  className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-600 px-1 w-16 text-right font-mono"
                />
              </WsTip>{' '}
              <span className="font-semibold text-slate-700">Kts</span>
            </div>
            <div>
              <span className="text-slate-600">Search Object: </span>
              <WsTip kind="text" title="Search Object" text={searchObject ? `Objek sasaran carian: ${searchObject}` : "Harus diisi: Pilih objek pencarian (PIW, Life raft, Kapal, dll.)"} emptyHint="Pilih objek sasaran pencarian (PIW, Life raft, Kapal, dll.) untuk menentukan Uncorrected Sweep Width (Wu) dari Table I-5 atau Table I-6.">
                <select
                  value={searchObject}
                  disabled={readOnly}
                  onChange={(e) => setSearchObject(e.target.value as W2Target | '')}
                  className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1 w-48"
                ><option value="">Pilih Search Object</option>{W2_TARGET_OPTIONS.map((target) => <option key={target.id} value={target.id}>{target.label}</option>)}</select>
              </WsTip>
            </div>

            <div>
              <span className="text-slate-600">MET Visibility: </span>
              <WsTip kind="number" title="MET Visibility" text={visibilityIndex >= 0 ? `Jarak pandang meteorologi: ${W2_VISIBILITY_LABELS[visibilityIndex]} km` : "Harus diisi: Pilih jarak pandang cuaca (km)"} emptyHint="Pilih jarak pandang meteorologi (MET Visibility dalam km) untuk menentukan Uncorrected Sweep Width (Wu) dari Table I-5 atau Table I-6.">
                <select
                  value={visibilityIndex}
                  disabled={readOnly}
                  onChange={(e) => setVisibilityIndex(Number(e.target.value))}
                  className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1 w-20"
                ><option value={-1}>Pilih km</option>{W2_VISIBILITY_LABELS.map((label, index) => <option key={label} value={index}>{label}</option>)}</select>
              </WsTip>
              <span className="font-semibold text-slate-700">KM</span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={handleFetchVisibility}
                  disabled={visLiveLoading}
                  title="Ambil MET visibility live dari BMKG/model pada koordinat LKP worksheet 1, lalu dipetakan ke kolom km terdekat. Catatan jujur: model cuaca menyediakan visibility permukaan — nilai sama untuk ketinggian 500–2000 ft mana pun."
                  className="ml-1.5 text-[9px] bg-sky-600 hover:bg-sky-700 text-white font-bold px-1.5 py-0.5 rounded border border-sky-700 inline-flex items-center gap-1 shadow-2xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 print:hidden"
                >
                  <Eye className="h-3 w-3" /> {visLiveLoading ? 'Mengambil…' : 'Ambil (Live)'}
                </button>
              )}
            </div>
            <div>
              <span className="text-slate-600">Wind: </span>
              <WsTip kind="number" title="Wind determining Fw row" text={`Arah: ${Math.round(headerWindDir)}°T / Kecepatan: ${headerWindKts.toFixed(1)} knots. Sumber: ${hasCaseWind ? 'Soal Kasus' : 'Worksheet ASW'}`} fromCase={hasCaseWind}>
                <span className="font-bold text-blue-900 font-mono px-1">
                  {Math.round(headerWindDir).toString().padStart(3, '0')}°
                </span>{' '}
                / <span className="font-bold text-blue-900 font-mono">{headerWindKts.toFixed(1)}</span> <span className="font-semibold text-slate-700">Kts ({hasCaseWind ? 'Kasus' : 'ASW'})</span>
              </WsTip>
            </div>
            {(caseWaveHeightM ?? 0) > 0 && (
              <div>
                <span className="text-slate-600">Seas: </span>
                <span className="font-bold text-blue-900 font-mono">{caseWaveHeightM?.toFixed(1)}</span>{' '}
                <span className="font-semibold text-slate-700">m (Kasus) — penentu baris Fw{'\u200b'}
                  <TableRefText
                    disabled={readOnly}
                    request={{
                      docId: 'appendix-i',
                      page: 16,
                      tableId: 'I-7',
                      rowKey: fwRowKey,
                      colKey: targetMeta?.fwGroup,
                      sourceLabel: 'Worksheet 2 — Penentu baris Fw (Table I-7)',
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
                onChange={(e) => setIsFatigue(e.target.value as '' | 'Yes' | 'No')}
                className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[9px]"
              >
                <option value="">Pilih status</option>
                <option value="No">No (1.0)</option>
                <option value="Yes">Yes (0.9)</option>
              </select>
            </div>
            <div>
              <span className="text-slate-600">Angin ketinggian (BMKG/live): </span>
              {!readOnly && (
                <>
                  <select
                    value={liveHeightFt}
                    onChange={(e) => setLiveHeightFt(Number(e.target.value) as 500 | 1000 | 1500 | 2000)}
                    title="Pilih ketinggian kolom pengisian (500/1000/1500/2000 ft)"
                    className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1 py-0.5 text-[9px]"
                  >
                    {heights.map((height) => <option key={height} value={height}>{height} ft</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={handleFetchWindAtHeight}
                    disabled={windLiveLoading}
                    title="Ambil angin di ketinggian pilihan (500/1000/1500/2000 ft) dari BMKG/model live pada koordinat LKP worksheet 1. Catatan sumber: API terbuka BMKG belum menyediakan angin ketinggian titik; model GFS via Open-Meteo dipakai dan dicatat jujur."
                    className="ml-1 text-[9px] bg-sky-600 hover:bg-sky-700 text-white font-bold px-1.5 py-0.5 rounded border border-sky-700 inline-flex items-center gap-1 shadow-2xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 print:hidden"
                  >
                    <Wind className="h-3 w-3" /> {windLiveLoading ? 'Mengambil…' : 'Ambil'}
                  </button>
                </>
              )}
              {windAtHeight && (
                <span className="ml-1.5 font-bold text-blue-900 font-mono text-[9px]">
                  {windAtHeight.dirFromDeg.toString().padStart(3, '0')}° / {windAtHeight.speedKts} kts
                  <span className="text-slate-500 font-sans font-medium"> ({windAtHeight.heightFt} ft)</span>
                </span>
              )}
            </div>
              <div><span className="text-slate-600">{'\u200b'}<TableRefText
                disabled={readOnly}
                request={{
                  docId: 'appendix-i',
                  page: 11,
                  tableId: 'FIG-I-12',
                  sourceLabel: 'Worksheet 2 — Search number (Figure I-12)',
                  currentValueLabel: searchNumber ? `kurva pencarian ke-${searchNumber}` : 'kurva pencarian (pilih urutan)',
                }}
              >
                Figure I-12
              </TableRefText>{'\u200b'}Search: </span><select value={searchNumber} disabled={readOnly} onChange={(e) => changeSearchNumber(Number(e.target.value) as SearchNumber | 0)} className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1.5 py-0.5" title="Search number Figure I-12 — tersinkron dengan fs Worksheet 1, WS 3, dan WS 8"><option value={0}>-</option><option value={1}>First</option><option value={2}>Second</option><option value={3}>Third</option><option value={4}>Fourth</option><option value={5}>Fifth</option></select></div>
            <div><span className="text-slate-600">Height for Area A: </span><select value={selectedHeight} disabled={readOnly} onChange={(e) => setSelectedHeight(Number(e.target.value) as 0 | 500 | 1000 | 1500 | 2000)} className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1.5 py-0.5"><option value={0}>Pilih ft</option>{heights.map((height) => <option key={height} value={height}>{height} ft</option>)}</select></div>
            {targetMeta?.isPiw && <label className="flex items-center gap-1 text-slate-700"><input type="checkbox" checked={piwFlotationKnown} disabled={readOnly} onChange={(e) => setPiwFlotationKnown(e.target.checked)} /> PIW menggunakan flotation device ({'\u200b'}<TableRefText
              disabled={readOnly}
              request={{
                docId: 'appendix-i',
                page: searchPlatform === 'helicopter' ? 15 : 13,
                tableId: searchPlatform === 'helicopter' ? 'I-6' : 'I-5',
                groupKey: '500',
                rowKey: searchObject || undefined,
                colKey: visibilityIndex >= 0 ? W2_VISIBILITY_LABELS[visibilityIndex] : undefined,
                sourceLabel: 'Worksheet 2 — PIW flotation (Table I-5/I-6 note)',
                currentValueLabel: 'PIW dengan flotation device — hanya baris 500 ft',
              }}
            >
              Table I-5/I-6
            </TableRefText>{'\u200b'}note; hanya 500 ft)</label>}
            {searchPlatform && searchTas > 0 && fs === 0 && <p className="text-[9px] text-amber-800">TAS tidak cocok dengan kolom Table I-8 untuk platform ini; perlukan keputusan planner, tidak dilakukan interpolasi.</p>}
            <span className="text-[9px] text-slate-500">POD dari kurva{'\u200b'}
              <TableRefText
                disabled={readOnly}
                request={{
                  docId: 'appendix-i',
                  page: 11,
                  tableId: 'FIG-I-12',
                  sourceLabel: 'Worksheet 2 — POD (Figure I-12)',
                  currentValueLabel: `POD ${(selP || 0).toFixed(2)}% (C = ${(selC || 0).toFixed(2)}, urutan pencarian ke-${searchNumber || 1})`,
                  curvePoint: { coverage: selC || 0, pod: selP || 0, searchNumber: searchNumber || undefined },
                }}
              >
                Figure I-12
              </TableRefText>
              {'\u200b'}— dihitung dengan rumus polinomial Excel POD.xls (bukan lagi estimasi pembacaan kurva digital).
            </span>
          </div>

          {(visLiveStatus || windAtHeight) && (
            <div className="p-2 bg-sky-50 border border-sky-300 rounded text-[9px] text-sky-950 print:hidden space-y-0.5">
              {windAtHeight && (
                <div>
                  Angin ketinggian {windAtHeight.heightFt} ft: {windAtHeight.dirFromDeg.toString().padStart(3, '0')}°T / {windAtHeight.speedKts} kts di koordinat LKP — Point A (worksheet 1) · sumber: {windAtHeight.source}{windAtHeight.validTime ? ` · valid: ${windAtHeight.validTime}` : ''} — API terbuka BMKG belum menyediakan angin ketinggian data titik; sumber live dicatat jujur.
                </div>
              )}
              {visLiveStatus && <div>{visLiveStatus}</div>}
            </div>
          )}

          {/* Main Evaluation Table: Multi-Altitude Sweep Width */}
          <table className="w-full border-collapse text-[9px] table-fixed">
            <thead>
              <tr className="bg-slate-200/90 text-slate-900 font-bold border-b-2 border-slate-800">
                <th className="py-2 px-3 text-left w-[40%] border-r border-slate-300">
                  Search Height (AGL)
                </th>
                {heights.map((h) => (
                  <th key={h} className="py-2 px-2 text-center w-[15%] border-r border-slate-300 last:border-r-0">
                    {h} ft
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300 text-[9px]">
              {/* Row 1: Uncorrected Sweep Width */}
              <tr>
                <td className="py-1.5 px-3 font-medium text-slate-800 border-r border-slate-300">
                  <div className="font-bold">Uncorrected Sweep Width (Wu)</div>
                  <div className="text-[9px] text-slate-500 font-mono">
                    -Tables I-3, I-4,{'\u200b'}
                    <TableRefText
                      disabled={readOnly || !searchObject || visibilityIndex < 0}
                      request={{
                        docId: 'appendix-i',
                        page: searchPlatform === 'helicopter' ? 15 : 13,
                        tableId: searchPlatform === 'helicopter' ? 'I-6' : 'I-5',
                        groupKey: String(selectedHeight || heights[0]),
                        rowKey: searchObject || undefined,
                        colKey: visibilityIndex >= 0 ? W2_VISIBILITY_LABELS[visibilityIndex] : undefined,
                        sourceLabel: `Worksheet 2 — Wu (Table ${searchPlatform === 'helicopter' ? 'I-6' : 'I-5'} · ${selectedHeight || heights[0]} ft)`,
                        currentValueLabel: `${wuList[heights.indexOf(selectedHeight)] ?? wuList[0]} NM`,
                      }}
                    >
                      {searchPlatform === 'helicopter' ? 'I-6 (1), I-6 (2)' : 'I-5 (1), I-5 (2)'}
                    </TableRefText>
                  </div>
                </td>
                {wuList.map((wu, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0">
                    <TableValue
                      disabled={readOnly || !searchObject || visibilityIndex < 0}
                      request={{
                        docId: 'appendix-i',
                        page: searchPlatform === 'helicopter' ? 15 : 13,
                        tableId: searchPlatform === 'helicopter' ? 'I-6' : 'I-5',
                        groupKey: String(heights[i]),
                        rowKey: searchObject || undefined,
                        colKey: visibilityIndex >= 0 ? W2_VISIBILITY_LABELS[visibilityIndex] : undefined,
                        sourceLabel: `Worksheet 2 — Wu (Table ${searchPlatform === 'helicopter' ? 'I-6' : 'I-5'} · ${heights[i]} ft)`,
                        currentValue: wu,
                        currentValueLabel: `${wu.toFixed(1)} NM`,
                        allowOverride: true,
                        applyOverride: (v) => setWuOverrides((prev) => ({ ...prev, [String(heights[i])]: v > 0 ? v : 0 })),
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
                        colKey: targetMeta?.fwGroup,
                        sourceLabel: 'Worksheet 2 — Fw (Table I-7)',
                        currentValueLabel: `Fw ${fw.toFixed(2)} (baris winds/seas, kolom search object)`,
                      }}
                    >
                      Table I-7
                    </TableRefText>
                  </div>
                  <div className="text-[9px] text-slate-500">baris: winds (header) / seas &middot; kolom: search object</div>
                </td>
                {heights.map((_, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-900">
                    <TableValue
                      disabled={readOnly}
                      request={{
                        docId: 'appendix-i',
                        page: 16,
                        tableId: 'I-7',
                        rowKey: fwRowKey,
                        colKey: targetMeta?.fwGroup,
                        sourceLabel: 'Worksheet 2 — Fw (Table I-7)',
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

              {/* Row 3: Speed Correction Factor Fs */}
              <tr>
                <td className="py-1.5 px-3 font-medium text-slate-800 border-r border-slate-300">
                  <div className="font-semibold">Speed Correction Factor (Fs)</div>
                  <div className="text-[9px] text-slate-500">
                    a) Aircraft searching over water use Fs from{'\u200b'}
                    <TableRefText
                      disabled={readOnly || !searchPlatform}
                      request={{
                        docId: 'appendix-i',
                        page: 17,
                        tableId: 'I-8',
                        rowKey: targetMeta?.fsRow,
                        colKey: fsColKey,
                        sourceLabel: 'Worksheet 2 — Fs (Table I-8)',
                        currentValueLabel: `Fs ${fs.toFixed(2)} (baris search object, kolom platform/TAS)`,
                      }}
                    >
                      Table I-8
                    </TableRefText>
                    <br />
                    b) Searches by vessels enter 1.0
                  </div>
                </td>
                {heights.map((_, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-900">
                    <TableValue
                      disabled={readOnly}
                      request={{
                        docId: 'appendix-i',
                        page: 17,
                        tableId: 'I-8',
                        rowKey: targetMeta?.fsRow,
                        colKey: fsColKey,
                        sourceLabel: 'Worksheet 2 — Fs (Table I-8)',
                        currentValue: fs,
                        currentValueLabel: fs.toFixed(2),
                        allowOverride: true,
                        applyOverride: (v) => setFsOverride(v > 0 ? v : 0),
                      }}
                    >
                      {fs.toFixed(2)}
                    </TableValue>
                  </td>
                ))}
              </tr>

              {/* Row 4: Fatigue Correction Factor Ff */}
              <tr>
                <td className="py-1.5 px-3 font-medium text-slate-800 border-r border-slate-300">
                  <div className="font-semibold">Fatigue Correction Factor (Ff)</div>
                  <div className="text-[9px] text-slate-500">
                    if crew will be suffering significant fatigue enter 0.9, otherwise enter 1.0
                  </div>
                </td>
                {heights.map((_, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-900">
                    {ff.toFixed(2)}
                  </td>
                ))}
              </tr>

              {/* Row 5: Sweep Width Factor W */}
              <tr className="bg-blue-50/40">
                <td className="py-1.5 px-3 font-bold text-slate-900 border-r border-slate-300">
                  Sweep Width Factor W = Wu.Fw.Fs.Ff
                </td>
                {wFactors.map((w, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-950 text-[9px]">
                    <WsTip kind="formula" title={`Sweep Width Factor W (${heights[i]} ft)`} emptyHint="Pilih Search Object dan MET Visibility di subheader atas untuk menentukan Wu (Table I-5/I-6) agar W dapat dihitung." formula={{ expr: "W = Wu × Fw × Fs × Ff", steps: [`Wu = ${wuList[i]?.toFixed(1) ?? '—'} NM (Table I-5/I-6)`, `Fw = ${fw.toFixed(2)} (Table I-7)`, `Fs = ${fs.toFixed(2)} (Table I-8)`, `Ff = ${ff.toFixed(2)}`, `W = ${w.toFixed(2)} NM`] }}>
                      <span>{w.toFixed(2)} <span className="text-[9px] font-normal text-slate-600">NM</span></span>
                    </WsTip>
                  </td>
                ))}
              </tr>

              {/* Row 6: Practical Track Spacing S */}
              <tr>
                <td className="py-1.5 px-3 font-medium text-slate-800 border-r border-slate-300">
                  Practical Track Spacing S (NM)
                </td>
                {trackSpacings.map((s, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-slate-800">
                    <WsTip kind="formula" title={`Practical Track Spacing S (${heights[i]} ft)`} emptyHint="Pilih Search Object dan MET Visibility di subheader atas agar Sweep Width W dan rekomendasi spasi lintasan S dapat dihitung." formula={{ expr: "S = W / Coverage_Target", steps: [`W = ${wFactors[i]?.toFixed(2)} NM`, `S rekomendasi = ${s.toFixed(2)} NM`] }}>
                      <span>{s.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')} <span className="text-[9px] text-slate-500">NM</span></span>
                    </WsTip>
                  </td>
                ))}
              </tr>

              {/* Row 7: Coverage Factor C */}
              <tr>
                <td className="py-1.5 px-3 font-medium text-slate-800 border-r border-slate-300">
                  Coverage Factor C = W/S
                </td>
                {coverages.map((c, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-indigo-900">
                    <WsTip kind="formula" title={`Coverage Factor C (${heights[i]} ft)`} emptyHint="Coverage C = W / S. Nilai Sweep Width W dan Track Spacing S harus terisi terlebih dahulu." formula={{ expr: "C = W / S", steps: [`W = ${wFactors[i]?.toFixed(2)} NM`, `S = ${trackSpacings[i]?.toFixed(2)} NM`, `C = ${wFactors[i]?.toFixed(2)} / ${trackSpacings[i]?.toFixed(2)} = ${c.toFixed(2)}`] }}>
                      <span>{c.toFixed(2)}</span>
                    </WsTip>
                    {c > 0 && c < 0.5 && <span className="block text-[9px] text-amber-700">C &lt; 0.5</span>}
                  </td>
                ))}
              </tr>

              {/* Row 8: Probability of Detection (POD) */}
              <tr className="bg-emerald-50/50">
                <td className="py-1.5 px-3 font-bold text-emerald-950 border-r border-slate-300">
                  Probability of Detection (POD)
                </td>
                {pods.map((p, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-black text-emerald-900">
                    <WsTip kind="table" title={`Probability of Detection POD (${heights[i]} ft)`} emptyHint="POD dibaca dari kurva Figure I-12 setelah Coverage C (W/S) terhitung." text={`POD dihitung dari kurva Figure I-12 untuk Coverage C = ${coverages[i]?.toFixed(2)} pada pencarian ke-${searchNumber || 1}.`} tableRef={{ name: "Figure I-12", no: "Appendix I hal. 11" }}>
                      <TableValue
                        disabled={readOnly}
                        request={{
                          docId: 'appendix-i',
                          page: 11,
                          tableId: 'FIG-I-12',
                          sourceLabel: 'Worksheet 2 — POD (Figure I-12)',
                          currentValue: p,
                          currentValueLabel: `${p.toFixed(2)}%`,
                          allowOverride: false,
                          curvePoint: { coverage: coverages[i] ?? 0, pod: p, searchNumber: searchNumber || undefined },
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

              {/* Row 9: Search Area A */}
              <tr>
                <td className="py-1.5 px-3 font-medium text-slate-800 border-r border-slate-300">
                  Search Area A (SQ NM) <span className="text-[9px] text-slate-500 font-mono">(dari Worksheet 1)</span>
                </td>
                {heights.map((_, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-slate-900">
                    <WsTip kind="number" title="Search Area A (SQ NM)" emptyHint="Isi Worksheet 1 terlebih dahulu hingga Radius R didapat. Search Area Ao = (2R)² akan diwariskan otomatis ke baris ini." text="Luas area pencarian Ao (NM²) — diwariskan dari perhitungan Worksheet 1: Ao = (2R)²">
                      <span>{searchAreaAo}</span>
                    </WsTip>
                  </td>
                ))}
              </tr>

              {/* Row 10: Search Hours (T) Required at 120 KTS */}
              <tr className="bg-slate-100/70 border-b-2 border-slate-900">
                <td className="py-1.5 px-3 font-bold text-slate-900 border-r border-slate-300">
                  <div>Search Hours (T) Required at {searchTas} KTS (V)</div>
                  <div className="text-[9px] text-slate-600 font-mono">T = A/VS</div>
                </td>
                {hoursRequired.map((t, i) => (
                  <td key={i} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-900 text-[9px]">
                    <WsTip kind="formula" title={`Search Hours Required T (${heights[i]} ft)`} emptyHint="Masukkan Search Platform TAS (V), pilih Search Object & MET Visibility di atas, dan pastikan Search Area Ao dari Worksheet 1 sudah ada agar T = A / (V × S) dapat dihitung." formula={{ expr: "T = A / (V × S)", steps: [`A = ${searchAreaAo} NM²`, `V = ${searchTas} kts`, `S = ${trackSpacings[i]?.toFixed(2)} NM`, `V × S = ${(searchTas * (trackSpacings[i] ?? 1)).toFixed(1)} NM²/jam`, `T = ${searchAreaAo} / ${(searchTas * (trackSpacings[i] ?? 1)).toFixed(1)} = ${t.toFixed(1)} jam`] }}>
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
                Total Search Hours Available at {searchTas} KTS:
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
                ? <span className="font-medium text-slate-600">hrs — dari Worksheet Alokasi Aset SRU (EST alut udara{estSourceName ? ` · ${estSourceName}` : ''}) · sinkron otomatis per SRU</span>
                : <span className="font-medium text-slate-600">hrs — dari Worksheet Alokasi Aset SRU (lembar EST alut udara) · lengkapi EST SRU ini di tab Alokasi Aset agar tersinkron otomatis</span>}
            </div>
            <span className="text-[9px] text-slate-500 font-mono italic">
              Area Search Planning & Trade-offs
            </span>
          </div>

          {/* Area Options A, B, C, D */}
          <div className="p-3 space-y-2.5 text-[9px] font-mono">
            {/* Option A */}
            <div className="border border-slate-300 rounded p-2 bg-white">
              <div className="font-sans font-bold text-slate-800 text-[9px] mb-1">
                A. Whole Area Calculated at a Search Height of{' '}
                <span className="text-blue-900 font-bold underline">1000</span> FT{' '}
                <span className="font-normal text-slate-500">(A = TVS, C = W/S, S = W/C)</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-[9px]">
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">A (SQ. NM)</span>
                  <WsTip kind="number" title="Option A - Area A (SQ. NM)" text="Seluruh luas area pencarian (Ao dari WS1)">
                    <span className="font-bold text-blue-900">{optA_Area}</span>
                  </WsTip>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">S (NM)</span>
                  <WsTip kind="number" title="Option A - Track Spacing S (NM)" text="Spasi lintasan terpilih pada ketinggian 1000 ft">
                    <span className="font-bold text-blue-900">{optA_S.toFixed(1)}</span>
                  </WsTip>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">C</span>
                  <WsTip kind="formula" title="Option A - Coverage C" formula={{ expr: "C = W / S", steps: [`C = ${optA_C.toFixed(2)}`] }}>
                    <span className="font-bold text-blue-900">{optA_C.toFixed(2)}</span>
                  </WsTip>
                </div>
                <div className="border border-slate-300 p-1 rounded bg-slate-50">
                  <span className="text-slate-500 block text-[9px]">P (%)</span>
                  <WsTip kind="table" title="Option A - POD (%)" text={`POD = ${optA_P}% dibaca dari Figure I-12 untuk C = ${optA_C.toFixed(2)}`}>
                    <span className="font-bold text-emerald-800">{optA_P}%</span>
                  </WsTip>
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
                  <span className="font-bold text-blue-900">{searchAreaAo}</span>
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
            <span className="font-bold font-mono">K-3</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
