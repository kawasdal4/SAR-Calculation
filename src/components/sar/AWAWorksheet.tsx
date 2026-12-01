'use client';

import { worksheetFilledDate } from '@/methods/aussar/originalWorksheets';
import { normalizeWorksheetDate } from '@/lib/sar/dateFormat';
import { printActiveWorksheetFit } from '@/lib/sar/printFit';
import React, { useState, useMemo, useEffect } from 'react';
import { Plus, Trash2, Printer, CheckCircle2, Plane, Wind } from 'lucide-react';
import { toast } from 'sonner';
import { computeAWA, parseAltitudeFt, type AWAObservation, type AWAResult } from '@/lib/sar/sarCalculations';
import type { LatLng } from '@/lib/sar/geo';

export type { AWAObservation };

export interface AWAData {
  aswDirFrom: number;
  aswSpeed: number;
  vectorSumKts?: number;
  totalAltLossKft?: number;
  directionDefined?: boolean;
  isValid?: boolean;
  rows?: AWAResult['rows'];
}

export interface AWAInitialState {
  observations?: AWAObservation[];
  distressAltFt?: number;
  caseTitle?: string;
  /** Nomor kasus & nomor datum header worksheet (default "01" — editable). */
  caseNumber?: string;
  datumNumber?: string;
  forecastSource?: string;
  forecastValidTime?: string;
  /** Planner's name — hasil ekstraksi AI atau isian manual (header worksheet). */
  plannerName?: string;
  /** Tanggal header worksheet — bulan dipakai tiga huruf (mis. "19 Nov 2026"). */
  date?: string;
}

interface AWAWorksheetProps {
  onDataChange: (data: AWAData) => void;
  onObservationsChange?: (observations: AWAObservation[]) => void;
  onContextChange?: (context: Pick<AWAInitialState, 'distressAltFt' | 'forecastSource' | 'forecastValidTime'> & {
    caseTitle?: string;
    caseNumber?: string;
    plannerName?: string;
    datumNumber?: string;
  }) => void;
  initialState?: AWAInitialState | null;
  readOnly?: boolean;
  className?: string;
  /** Search plan (A/B/C) bersama satu kasus — sinkron otomatis antar worksheet
   *  AWA/ADW/ASW. Default 'A' (pencarian pertama) sesuai konvensi worksheet.
   *  Bila prop tidak diberikan, komponen memakai state lokal (default 'A'). */
  searchPlan?: 'A' | 'B' | 'C';
  /** Laporkan pilihan Search plan ke halaman agar worksheet lain mengikuti. */
  onSearchPlanChange?: (plan: 'A' | 'B' | 'C') => void;
  /** Koordinat ADW point A.2 (Incident latitude/longitude) dari worksheet ADW —
   *  lokasi pengambilan angin ketinggian live (tombol "Ambil Angin Ketinggian"). */
  incidentPos?: LatLng | null;
  /** Nama akun yang login — default Planner's name bila tidak ada nilai lain. */
  authUserName?: string;
}

const AWA_OBSERVATION_LEVELS_FT = [0, 3000, 6000, 9000, 12000, 18000, 24000, 30000] as const;

function getObservationAltitude(observation: AWAObservation): number {
  return typeof observation.altObs === 'string'
    ? parseAltitudeFt(observation.altObs)
    : observation.altitudeFt ?? observation.altLow ?? Number.NaN;
}

export default function AWAWorksheet({
  onDataChange,
  onObservationsChange,
  onContextChange,
  initialState,
  readOnly = false,
  className = '',
  searchPlan,
  onSearchPlanChange,
  incidentPos,
  authUserName,
}: AWAWorksheetProps) {
  // CONTOH 1 (Slide Basarnas I Kadek Dedi K.: Pesawat tempur PD-ABC bail out 10.000 ft)
  const defaultObsEx1: AWAObservation[] = [
    { altObs: '0', windDirFrom: 70, windSpeed: 5 },
    { altObs: '3000', windDirFrom: 120, windSpeed: 10 },
    { altObs: '6000', windDirFrom: 10, windSpeed: 15 },
    { altObs: '9000', windDirFrom: 260, windSpeed: 22 },
    { altObs: '12000', windDirFrom: 215, windSpeed: 34 },
  ];

  // LATIHAN 1 (Slide Basarnas: B737 PD-DEF trouble engine FL 260 / 26.000 ft)
  const defaultObsLat1: AWAObservation[] = [
    { altObs: '0', windDirFrom: 350, windSpeed: 10 },
    { altObs: '3000', windDirFrom: 35, windSpeed: 40 },
    { altObs: '6000', windDirFrom: 120, windSpeed: 15 },
    { altObs: '9000', windDirFrom: 90, windSpeed: 20 },
    { altObs: '12000', windDirFrom: 200, windSpeed: 15 },
    { altObs: '18000', windDirFrom: 240, windSpeed: 25 },
    { altObs: '24000', windDirFrom: 260, windSpeed: 35 },
    { altObs: '30000', windDirFrom: 300, windSpeed: 45 },
  ];

  // LATIHAN 2 (Slide Basarnas: C130 FL 160 / 16.000 ft)
  const defaultObsLat2: AWAObservation[] = [
    { altObs: '0', windDirFrom: 290, windSpeed: 7 },
    { altObs: '3000', windDirFrom: 330, windSpeed: 21 },
    { altObs: '6000', windDirFrom: 355, windSpeed: 21 },
    { altObs: '9000', windDirFrom: 25, windSpeed: 26 },
    { altObs: '12000', windDirFrom: 30, windSpeed: 32 },
    { altObs: '16000', windDirFrom: 65, windSpeed: 36 },
  ];

  const [observations, setObservations] = useState<AWAObservation[]>(
    () => initialState?.observations ?? []
  );
  const [distressAltFt, setDistressAltFt] = useState<number>(() => {
    // initialState bisa berasal dari argumen AI (distressAltFt kadang string
    // "10000") — koerce agar computeAWA dan input number menerima angka.
    const parsed = parseAltitudeFt(initialState?.distressAltFt);
    return Number.isFinite(parsed) ? parsed : 0;
  });
  const [forecastSource, setForecastSource] = useState(initialState?.forecastSource ?? '');
  const [forecastValidTime, setForecastValidTime] = useState(initialState?.forecastValidTime ?? '');

  // Default header dari soal kasus Diklat XL 2026 (PK-TAL ditching) — semua
  // field tetap EDITABLE; nilai ekstraksi AI/isian planner menimpa default.
  const [caseTitle, setCaseTitle] = useState(initialState?.caseTitle ?? 'PK-TAL Rusak Mesin');
  const [caseNumber, setCaseNumber] = useState(initialState?.caseNumber ?? '01');
  const [searchDate, setSearchDate] = useState(
    () => normalizeWorksheetDate(initialState?.date) || worksheetFilledDate(),
  );
  const [plannerName, setPlannerName] = useState(initialState?.plannerName || '-');
  // Planner's name default = nama akun yang login (arrive async — sinkronkan
  // hanya saat masih '-' agar nilai ekstraksi/isian manual tidak tertimpa).
  useEffect(() => {
    if (authUserName) {
      setPlannerName((prev) => (prev === '-' ? authUserName : prev));
    }
  }, [authUserName]);
  const [datumNumber, setDatumNumber] = useState(initialState?.datumNumber ?? '01');
  // Search plan default 'A' (pencarian pertama) — sinkron antar AWA/ADW/ASW.
  const [searchPlanLocal, setSearchPlanLocal] = useState<'A' | 'B' | 'C' | ''>('A');
  const searchPlanActive = searchPlan ?? searchPlanLocal;

  useEffect(() => {
    onObservationsChange?.(observations);
  }, [observations, onObservationsChange]);

  const summary = useMemo(() => computeAWA(observations, distressAltFt), [observations, distressAltFt]);
  const detailedRows = useMemo(() => {
    const layersByInput = new Map<number, AWAResult['rows'][number]>(
      summary.rows.map((row) => [row.inputIndex, row] as const),
    );
    const rows = observations
      .map((observation, inputIndex) => {
        const calculated = layersByInput.get(inputIndex);
        const altitudeText = typeof observation.altObs === 'string'
          ? observation.altObs
          : String(observation.altitudeFt ?? observation.altLow ?? '');
        const parsedAltitude = parseAltitudeFt(altitudeText);
        return {
          ...observation,
          inputIndex,
          altitudeFt: calculated?.altitudeFt ?? parsedAltitude,
          intervalLowFt: calculated?.intervalLowFt ?? null,
          intervalHighFt: calculated?.intervalHighFt ?? null,
          kft: calculated?.altitudeKft ?? 0,
          contrib: calculated?.contributionKts ?? 0,
          windDirFrom: observation.windDirFrom,
          windSpeed: observation.windSpeed,
        };
      });
    if (summary.rows.length === 0) return rows;
    return rows.sort((a, b) => {
      if (!Number.isFinite(a.altitudeFt) && !Number.isFinite(b.altitudeFt)) return 0;
      if (!Number.isFinite(a.altitudeFt)) return 1;
      if (!Number.isFinite(b.altitudeFt)) return -1;
      return a.altitudeFt - b.altitudeFt;
    });
  }, [observations, summary.rows]);

  useEffect(() => {
    onDataChange({
      aswDirFrom: summary.isValid ? summary.awaDirFrom : 0,
      aswSpeed: summary.isValid ? summary.awaSpeed : 0,
      vectorSumKts: summary.vectorSumKts,
      totalAltLossKft: summary.totalAltLossKft,
      directionDefined: summary.directionDefined,
      isValid: summary.isValid,
      rows: summary.rows,
    });
  }, [summary, onDataChange]);

  useEffect(() => {
    onContextChange?.({
      distressAltFt,
      forecastSource,
      forecastValidTime,
      caseTitle,
      caseNumber,
      plannerName,
      datumNumber,
    });
  }, [distressAltFt, forecastSource, forecastValidTime, caseTitle, caseNumber, plannerName, datumNumber, onContextChange]);

  const update = (idx: number, key: keyof AWAObservation, value: any) => {
    const next = observations.map((o, i) => (i === idx ? { ...o, [key]: value } : o));
    setObservations(next);
  };

  const addRow = () => {
    const levels = new Set(observations.map(getObservationAltitude).filter(Number.isFinite));
    const newAltitude = AWA_OBSERVATION_LEVELS_FT.find((altitude) => !levels.has(altitude));
    if (newAltitude === undefined) return;
    const next = [...observations, { altObs: String(newAltitude), windDirFrom: 0, windSpeed: 0 }]
      .sort((a, b) => getObservationAltitude(a) - getObservationAltitude(b));
    setObservations(next);
  };

  const hasAvailableObservationLevel = AWA_OBSERVATION_LEVELS_FT.some((altitude) =>
    !observations.some((observation) => getObservationAltitude(observation) === altitude),
  );

  const removeRow = (idx: number) => {
    if (observations.length <= 1) return;
    setObservations(observations.filter((_, i) => i !== idx));
  };

  const loadPreset = (
    preset: AWAObservation[],
    title: string,
    planner: string,
    altFt: number
  ) => {
    setObservations(preset);
    setCaseTitle(title);
    setPlannerName(planner);
    setDistressAltFt(altFt);
    setForecastSource('');
    setForecastValidTime('');
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined') printActiveWorksheetFit();
  };

  // ===== Angin ketinggian live (koordinat ADW point A.2) =====
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const liveLat = incidentPos?.lat;
  const liveLng = incidentPos?.lng;
  const hasLiveCoordinate = Number.isFinite(liveLat) && Number.isFinite(liveLng);

  /** Altitude (ft) sebuah baris pengamatan — kolom "Altitude of observation". */
  const rowAltitudeFt = (observation: AWAObservation): number =>
    parseAltitudeFt(
      typeof observation.altObs === 'string'
        ? observation.altObs
        : String(observation.altitudeFt ?? observation.altLow ?? ''),
    );

  const handleFetchLiveWind = async () => {
    if (!hasLiveCoordinate || liveLoading) return;
    const lat = Number(liveLat);
    const lng = Number(liveLng);
    setLiveLoading(true);
    setLiveStatus(null);
    try {
      // Level permintaan = ketinggian baris yang ADA di lembar ini
      // ("sesuai interval ketinggian pada worksheet AWA"). Bila lembar
      // masih kosong, buat baris standar Surface sampai level pada/di atas
      // ketinggian bail out (atau 12.000 ft bila bail out belum diisi).
      let rows = observations;
      let requestedLevels = Array.from(
        new Set(rows.map(rowAltitudeFt).filter((alt) => Number.isFinite(alt))),
      ).sort((a, b) => a - b);
      if (requestedLevels.length === 0) {
        const cap =
          distressAltFt > 0
            ? (AWA_OBSERVATION_LEVELS_FT.find((level) => level >= distressAltFt) ?? 30000)
            : 12000;
        rows = AWA_OBSERVATION_LEVELS_FT.filter((level) => level <= cap).map(
          (level) => ({ altObs: String(level), windDirFrom: Number.NaN, windSpeed: Number.NaN }) as AWAObservation,
        );
        requestedLevels = rows.map(rowAltitudeFt);
      }

      const res = await fetch(
        `/api/weather/wind-aloft?lat=${lat}&lng=${lng}&levels=${requestedLevels.join(',')}`,
        { cache: 'no-store' },
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error ?? `HTTP ${res.status}`);
      }
      if (json.status !== 'ok') {
        throw new Error(json.error ?? 'layanan data angin tidak merespons');
      }

      const byLevel = new Map<number, { dir: number; speed: number }>(
        (json.levels as Array<{ levelFt: number; dirFromDeg: number; speedKts: number }>).map((entry) => [
          entry.levelFt,
          { dir: entry.dirFromDeg, speed: entry.speedKts },
        ]),
      );

      // Aturan repo: arah angin DARI (0–360°T), kecepatan knots — dipakai
      // apa adanya, aplikasi tidak menambah 180°.
      const merged = rows.map((observation) => {
        const hit = byLevel.get(rowAltitudeFt(observation));
        if (!hit) return observation;
        return {
          ...observation,
          windDirFrom: Math.round(hit.dir),
          windSpeed: Math.round(hit.speed * 10) / 10,
        };
      });
      const next = [...merged].sort((a, b) => getObservationAltitude(a) - getObservationAltitude(b));
      setObservations(next);
      setForecastSource(json.source ?? 'Open-Meteo · model GFS (live)');
      setForecastValidTime(json.validTime ?? '');

      const filled = byLevel.size;
      const missing = (json.missingLevels as number[]) ?? [];
      const missingText = missing.length > 0 ? ` · tidak tersedia: ${missing.join(', ')} ft` : '';
      setLiveStatus(
        `Angin live terisi ${filled} level di koordinat A.2 (${lat.toFixed(4)}, ${lng.toFixed(4)})` +
          ` · sumber: ${json.source} · valid: ${json.validTime || '-'}${missingText}`,
      );
      toast.success(`Angin ketinggian live terisi untuk ${filled} level`, {
        description: `Koordinat ADW A.2: ${lat.toFixed(4)}, ${lng.toFixed(4)}${missingText}`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'gagal mengambil data angin live';
      setLiveStatus(`Gagal mengambil angin live: ${message}`);
      toast.error('Ambil angin ketinggian gagal', { description: message });
    } finally {
      setLiveLoading(false);
    }
  };

  const liveButtonTitle = !hasLiveCoordinate
    ? 'Isi dulu koordinat A.2 (Incident latitude/longitude) di worksheet ADW — tab "2. Aero Drift (ADW)" — lalu tombol ini aktif'
    : 'Ambil angin live sesuai ketinggian tiap baris lembar ini, di koordinat ADW point A.2. ' +
      'Catatan sumber: API terbuka BMKG belum menyediakan angin ketinggian berbentuk data titik ' +
      '(produk BMKG berupa peta), sehingga data diambil dari model global GFS via Open-Meteo; ' +
      'sumber dan waktu valid tercatat otomatis pada kolom Forecast.';

  return (
    <div className={`space-y-4 ${className} text-slate-900 font-sans`}>
      {/* Printable / Viewable Official Appendix K Header */}
      <div className="flex items-center justify-between border-b-2 border-slate-900 pb-1 text-[10px] font-bold text-slate-700">
        <span className="tracking-wide">Appendix K – Determining datum</span>
        <div className="flex items-center gap-3">
          <span className="font-mono text-slate-900">K-10</span>
          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1 text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-800 px-2 py-0.5 rounded border border-slate-300 print:hidden transition-colors"
          >
            <Printer className="h-3 w-3" /> Cetak Lembar Ini
          </button>
        </div>
      </div>

      {/* Main Authentic Document Sheet Container */}
      <div className="border-2 border-slate-900 rounded bg-white shadow-xs p-4 sm:p-6 space-y-4 text-[10px]">
        {/* Document Title (Appendix K-10 Authentic Title) */}
        <div className="border-b-2 border-slate-900 pb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-[10px] sm:text-[10px] font-black tracking-tight uppercase text-slate-950 font-serif">
              Average wind aloft (AWA) worksheet
            </h1>
            <p className="text-[10px] text-slate-500 font-mono">
              Average Wind Aloft (AWA)
            </p>
          </div>
          <span className="text-[10px] bg-sky-100 text-sky-950 font-bold px-3 py-1 rounded border border-sky-300 font-mono">
            AWA: {summary.isValid ? `${summary.awaDirFrom.toFixed(1)}°T / ${summary.awaSpeed.toFixed(2)} kts` : 'belum valid'}
          </span>
        </div>

        {/* Operational Context: Aircraft Distress / Bailout Altitude */}
        <div className="bg-sky-50/70 border border-sky-300 rounded p-2.5 flex flex-wrap items-center justify-between gap-3 text-[10px]">
          <div className="flex items-center gap-2">
            <Plane className="h-4 w-4 text-sky-800" />
            <span className="font-bold text-sky-950">Ketinggian Bail Out / Mesin Mati:</span>
            <div className="flex items-center gap-1 font-mono">
              <input
                type="number"
                step="1000"
                value={distressAltFt}
                disabled={readOnly}
                suppressHydrationWarning
                spellCheck={false}
                data-ms-editor="true"
                onChange={(e) => setDistressAltFt(Number(e.target.value) || 0)}
                title="Asal angka: laporan pilot/ATC — ketinggian bail out/mesin mati (feet). Menentukan lapisan angin mana yang dipotong target: interval dihitung dari Surface/0 ft sampai level pengamatan di atau di atas target."
                className="w-24 text-center font-bold text-blue-900 bg-white border border-sky-300 rounded px-1.5 py-0.5 shadow-2xs cursor-help"
              />
              <span className="font-sans text-sky-900 font-semibold">feet</span>
            </div>
          </div>
          <div className="text-[10px] text-sky-800 italic">
            Target memotong lapisan; masukkan level Surface/0 ft dan level pengamatan di atau di atas target.
          </div>
        </div>
        <p className="-mt-2 text-[10px] text-slate-600">
          Arah angin pada kolom B adalah bearing True dan dipakai langsung untuk vektor; aplikasi tidak menambahkan 180°. Kecepatan harus dalam knots.
        </p>

        {/* Metadata Block: Case title, Case number, Date, Planner, Datum, Search plan */}
        <div className="space-y-2 border-b-2 border-slate-900 pb-3 text-[10px]">
          {/* Row 1 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-700 font-semibold shrink-0">Case title:</span>
              <input
                type="text"
                value={caseTitle}
                disabled={readOnly}
                suppressHydrationWarning
                spellCheck={false}
                data-ms-editor="true"
                onChange={(e) => setCaseTitle(e.target.value)}
                className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-600 px-1 w-full"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-700 font-semibold shrink-0">Case number:</span>
              <input
                type="text"
                value={caseNumber}
                disabled={readOnly}
                suppressHydrationWarning
                spellCheck={false}
                data-ms-editor="true"
                onChange={(e) => setCaseNumber(e.target.value)}
                className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-600 px-1 w-full font-mono"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-700 font-semibold shrink-0">Date:</span>
              <input
                type="text"
                value={searchDate}
                disabled={readOnly}
                suppressHydrationWarning
                spellCheck={false}
                data-ms-editor="true"
                onChange={(e) => setSearchDate(e.target.value)}
                className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-600 px-1 w-full font-mono"
              />
            </div>
          </div>

          {/* Row 2 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-700 font-semibold shrink-0">Planner’s name:</span>
              <input
                type="text"
                value={plannerName}
                disabled={readOnly}
                suppressHydrationWarning
                spellCheck={false}
                data-ms-editor="true"
                onChange={(e) => setPlannerName(e.target.value)}
                className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-600 px-1 w-full"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-700 font-semibold shrink-0">Datum number:</span>
              <input
                type="text"
                value={datumNumber}
                disabled={readOnly}
                suppressHydrationWarning
                spellCheck={false}
                data-ms-editor="true"
                onChange={(e) => setDatumNumber(e.target.value)}
                className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-600 px-1 w-16 text-center font-mono"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-700 font-semibold shrink-0">Search plan:</span>
              {(['A', 'B', 'C'] as const).map((plan) => (
                <button
                  key={plan}
                  type="button"
                  disabled={readOnly}
                  onClick={() => { setSearchPlanLocal(plan); onSearchPlanChange?.(plan); }}
                  title={`Search plan ${plan} — pilihan ini disinkronkan ke worksheet ASW & ADW`}
                  className={`w-6 h-6 rounded-full font-bold flex items-center justify-center transition-colors ${
                    searchPlanActive === plan
                      ? 'border-2 border-slate-900 bg-blue-100 text-blue-900 ring-2 ring-blue-500'
                      : 'border border-slate-400 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {plan}
                </button>
              ))}
              <span className="text-[10px] text-slate-500 italic">(Circle one — tersinkron AWA/ASW/ADW)</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center gap-1.5">
              <span className="text-slate-700 font-semibold shrink-0">Forecast source:</span>
              <input
                type="text"
                value={forecastSource}
                disabled={readOnly}
                onChange={(e) => setForecastSource(e.target.value)}
                placeholder="Contoh: BMKG Aviation"
                className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-600 px-1 w-full"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-slate-700 font-semibold shrink-0">Forecast valid time:</span>
              <input
                type="text"
                value={forecastValidTime}
                disabled={readOnly}
                onChange={(e) => setForecastValidTime(e.target.value)}
                placeholder="Waktu UTC yang sama untuk semua level"
                className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-600 px-1 w-full font-mono"
              />
            </label>
          </div>
        </div>

        {/* Action Buttons */}
        {!readOnly && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 print:hidden">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-slate-500 font-medium">Contoh Soal:</span>
              <button
                type="button"
                onClick={() => loadPreset(defaultObsLat1, 'LATIHAN 1 (B737 FL 260)', 'Instruktur Basarnas', 26000)}
                className="text-[10px] bg-sky-50 hover:bg-sky-100 text-sky-800 font-semibold px-2 py-0.5 rounded border border-sky-300 transition-colors"
              >
                Latihan 1 (FL 260)
              </button>
              <button
                type="button"
                onClick={() => loadPreset(defaultObsLat2, 'LATIHAN 2 (C130 FL 160)', 'Instruktur Basarnas', 16000)}
                className="text-[10px] bg-sky-50 hover:bg-sky-100 text-sky-800 font-semibold px-2 py-0.5 rounded border border-sky-300 transition-colors"
              >
                Latihan 2 (FL 160)
              </button>
              <button
                type="button"
                onClick={() => loadPreset(defaultObsEx1, 'EXAMPLE 1 (K-10)', 'Contoh', 10000)}
                className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-2 py-0.5 rounded border border-slate-300 transition-colors"
              >
                Contoh
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleFetchLiveWind}
                disabled={readOnly || liveLoading || !hasLiveCoordinate}
                title={liveButtonTitle}
                className="text-[10px] bg-sky-600 hover:bg-sky-700 text-white font-bold px-2.5 py-1 rounded border border-sky-700 flex items-center gap-1 shadow-2xs transition-colors disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Wind className="h-3 w-3" /> {liveLoading ? 'Mengambil angin…' : 'Ambil Angin Ketinggian (Live)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setObservations([]);
                }}
                className="text-[10px] bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold px-2.5 py-1 rounded border border-rose-300 flex items-center gap-1 shadow-2xs transition-colors"
                title="Kosongkan seluruh baris pengamatan di tab AWA"
              >
                <Trash2 className="h-3 w-3 text-rose-600" /> Kosongkan Baris (Clear)
              </button>
              <button
                type="button"
                onClick={addRow}
                disabled={!hasAvailableObservationLevel}
                title={hasAvailableObservationLevel ? 'Tambah level berikutnya: Surface, 3000, 6000, 9000, 12000, 18000, 24000, 30000 ft' : 'Semua level ketinggian pengamatan yang tersedia sudah ditambahkan'}
                className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold px-2.5 py-1 rounded border border-slate-400 flex items-center gap-1 shadow-2xs transition-colors disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="h-3 w-3 text-emerald-600" /> {hasAvailableObservationLevel ? 'Tambah Ketinggian Pengamatan' : 'Semua Ketinggian Ditambahkan'}
              </button>
            </div>
          </div>
        )}

        {liveStatus && (
          <div className="p-2 bg-sky-50 border border-sky-300 rounded text-[10px] text-sky-950 print:hidden">
            {liveStatus} — API terbuka BMKG belum menyediakan angin ketinggian (data titik); sumber live dipakai dan dicatat jujur pada Forecast source.
          </div>
        )}

        {/* Authentic Appendix K-10 Main Table */}
        <div className="border border-slate-800 rounded overflow-hidden">
          <table className="w-full border-collapse text-[10px] table-fixed">
            <thead>
              <tr className="bg-slate-200/90 text-slate-950 font-bold border-b-2 border-slate-800 text-[10px]">
                {/* Kolom 1: Altitude of observation - HANYA SATU NILAI KETINGGIAN */}
                <th className="py-2 px-2 text-center w-[18%] border-r border-slate-400">
                  <div>Altitude of</div>
                  <div>observation</div>
                </th>
                {/* Kolom 2: Altitude interval derived from adjacent observation midpoints */}
                <th className="py-2 px-2 text-center w-[20%] border-r border-slate-400">
                  <div>Altitude</div>
                  <div>interval (A)</div>
                </th>
                {/* Kolom 3: Thousands of feet (A) */}
                <th className="py-2 px-2 text-center w-[14%] border-r border-slate-400">
                  <div>Thousands</div>
                  <div>of feet (A)</div>
                </th>
                {/* Kolom 4: Wind direction (B) */}
                <th className="py-2 px-2 text-center w-[16%] border-r border-slate-400">
                  <div>Wind</div>
                  <div>direction (B)</div>
                </th>
                {/* Kolom 5: Wind speed (C) */}
                <th className="py-2 px-2 text-center w-[14%] border-r border-slate-400">
                  <div>Wind</div>
                  <div>speed (C)</div>
                </th>
                {/* Kolom 6: Wind contribution (A x C) */}
                <th className="py-2 px-2 text-center w-[18%] bg-blue-50/70 border-r border-slate-400">
                  <div>Wind</div>
                  <div>contribution (A × C)</div>
                </th>
                {!readOnly && <th className="py-2 px-1 text-center w-[8%] print:hidden">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300 text-[10px] font-mono">
              {detailedRows.length === 0 ? (
                <tr>
                  <td colSpan={readOnly ? 6 : 7} className="py-6 text-center text-slate-500 font-sans text-[10px] bg-slate-50">
                    Belum ada baris pengamatan angin. Klik <strong>"+ Tambah Ketinggian Pengamatan"</strong> atau pilih <strong>Contoh Soal</strong> di atas untuk mulai mengisi data.
                  </td>
                </tr>
              ) : (
                detailedRows.map((row) => (
                <tr key={row.inputIndex} className="hover:bg-slate-50">
                  {/* Altitude of observation (HANYA SATU KETINGGIAN: 0, 3000, 6000, dst.) */}
                  <td className="py-2 px-2 text-center border-r border-slate-300 font-bold text-slate-900">
                    {readOnly ? (
                      <span>{Number.isFinite(row.altitudeFt) && row.altitudeFt === 0 ? 'Surface' : row.altObs ?? (Number.isFinite(row.altitudeFt) ? row.altitudeFt : '—')}</span>
                    ) : (
                      <input
                        type="text"
                        value={row.altObs ?? (Number.isFinite(row.altitudeFt) ? String(row.altitudeFt) : '')}
                        suppressHydrationWarning
                        spellCheck={false}
                        data-ms-editor="true"
                        onChange={(e) => update(row.inputIndex, 'altObs', e.target.value)}
                        placeholder="3000"
                        title="Ketinggian pengamatan angin (feet) — satu ketinggian per baris: 0 (Surface), 3000, 6000, dst. Sumber: winds aloft briefing/forecast meteorologi. Interval (A) dihitung engine dari titik tengah antar level yang dipotong target."
                        className="w-16 text-center font-bold text-blue-900 bg-white border-b border-dotted border-slate-600 px-1 font-mono cursor-help"
                      />
                    )}
                  </td>

                  {/* Altitude interval derived from midpoints and clipped to target */}
                  <td className="py-2 px-2 text-center border-r border-slate-300">
                    {row.intervalLowFt !== null && row.intervalHighFt !== null ? (
                      <span className="font-bold text-slate-800">
                        {(row.intervalLowFt / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} – {(row.intervalHighFt / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })}
                      </span>
                    ) : (
                      <span className="text-slate-400">
                        {summary.rows.length > 0 && row.altitudeFt > distressAltFt ? 'Di atas target' : '—'}
                      </span>
                    )}
                  </td>

                  {/* Thousands of feet (A) */}
                  <td className="py-2 px-2 text-center border-r border-slate-300 font-bold text-slate-900">
                    {summary.rows.length > 0 ? row.kft.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—'}
                  </td>

                  {/* Wind direction (B) */}
                  <td className="py-2 px-2 text-center border-r border-slate-300">
                    {readOnly ? (
                      <span className="font-bold text-blue-900">{Number.isFinite(row.windDirFrom) ? `${String(row.windDirFrom).padStart(3, '0')}°T` : '—'}</span>
                    ) : (
                      <div className="flex items-center justify-center gap-1">
                        <input
                          type="number"
                          min="0"
                          max="360"
                          value={Number.isFinite(row.windDirFrom) ? row.windDirFrom : ''}
                          suppressHydrationWarning
                          spellCheck={false}
                          data-ms-editor="true"
                          onChange={(e) => update(row.inputIndex, 'windDirFrom', e.target.value === '' ? Number.NaN : Number(e.target.value))}
                          title="Kolom B — arah angin FROM (True, derajat) pada lapisan ini; dipakai langsung sebagai vektor (aplikasi TIDAK menambah 180°). Kontribusi vektor = kft × kecepatan (Appendix K-10)."
                          className="w-14 text-center font-bold text-blue-900 bg-blue-50/50 border-b border-dotted border-slate-600 cursor-help"
                        />
                        <span className="text-slate-600 font-sans">°T</span>
                      </div>
                    )}
                  </td>

                  {/* Wind speed (C) */}
                  <td className="py-2 px-2 text-center border-r border-slate-300">
                    {readOnly ? (
                      <span className="font-bold text-blue-900">{Number.isFinite(row.windSpeed) ? `${row.windSpeed} kts` : '—'}</span>
                    ) : (
                      <div className="flex items-center justify-center gap-1">
                        <input
                          type="number"
                          min="0"
                          value={Number.isFinite(row.windSpeed) ? row.windSpeed : ''}
                          suppressHydrationWarning
                          spellCheck={false}
                          data-ms-editor="true"
                          onChange={(e) => update(row.inputIndex, 'windSpeed', e.target.value === '' ? Number.NaN : Number(e.target.value))}
                          title="Kolom C — kecepatan angin (kts) pada lapisan ini; dari winds aloft briefing. Kontribusi vektor baris = kft × kecepatan ini (Appendix K-10); resultan E/F → AWA arah & laju."
                          className="w-12 text-center font-bold text-blue-900 bg-blue-50/50 border-b border-dotted border-slate-600 cursor-help"
                        />
                        <span className="text-slate-600 font-sans">kts</span>
                      </div>
                    )}
                  </td>

                  {/* Wind contribution (A x C) */}
                  <td className="py-2 px-2 text-center border-r border-slate-300 font-bold text-blue-950 bg-blue-50/40">
                    {summary.rows.length > 0 ? row.contrib.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—'} <span className="font-normal text-slate-500 text-[10px]">kts</span>
                  </td>

                  {/* Aksi */}
                  {!readOnly && (
                    <td className="py-2 px-1 text-center print:hidden">
                      <button
                        type="button"
                        onClick={() => removeRow(row.inputIndex)}
                        className="text-slate-400 hover:text-rose-600 transition-colors"
                        title="Hapus baris"
                      >
                        <Trash2 className="h-3.5 w-3.5 mx-auto" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}

              {/* Total Altitude Loss & Vector Sum of Contributions Row */}
              <tr className="bg-slate-100 font-bold border-t-2 border-slate-800 text-slate-900">
                <td colSpan={2} className="py-2.5 px-3 text-right border-r border-slate-300 font-sans">
                  Total altitude loss (thousands of feet) (D):
                </td>
                <td className="py-2.5 px-2 text-center border-r border-slate-300 text-blue-950 text-[10px]">
                  {summary.rows.length > 0 ? `${summary.totalAltLossKft.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} (D)` : '—'}
                </td>
                <td colSpan={2} className="py-2.5 px-2 text-right border-r border-slate-300 font-sans">
                  Vector sum of contributions (E) °T & (F) kts:
                </td>
                <td className="py-2.5 px-2 text-center border-r border-slate-300 text-blue-950 text-[10px] bg-blue-100/60">
                  <div>{summary.directionDefined ? `${summary.awaDirFrom.toFixed(1)}°T (E)` : '— (E)'}</div>
                  <div>{summary.rows.length > 0 ? `${summary.vectorSumKts.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kts (F)` : '— (F)'}</div>
                </td>
                {!readOnly && <td className="print:hidden" />}
              </tr>

              {/* Final AWA Result Line */}
              <tr className="bg-sky-50 font-black border-t border-slate-800 text-[10px]">
                <td colSpan={3} className="py-2.5 px-3 font-sans text-slate-900 uppercase">
                  Average wind aloft [(E)°T (F/D) kts]
                </td>
                <td colSpan={readOnly ? 3 : 4} className="py-2.5 px-3 text-right font-mono text-[10px] text-blue-950">
                  AWA = <span className="text-sky-900 underline">{summary.isValid ? `${summary.awaDirFrom.toFixed(1)}°T` : '—'}</span> /{' '}
                  <span className="text-sky-900 underline">{summary.isValid ? `${summary.awaSpeed.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kts` : '—'}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {observations.length > 0 && summary.errors.length > 0 && (
          <div className="p-3 bg-amber-50 border border-amber-300 rounded text-[10px] text-amber-950">
            <div className="font-bold mb-1">Perlu perbaikan data AWA</div>
            <ul className="list-disc pl-5 space-y-0.5">
              {summary.errors.map((error, index) => <li key={`${index}-${error}`}>{error}</li>)}
            </ul>
          </div>
        )}
        {observations.length > 0 && (!forecastSource.trim() || !forecastValidTime.trim()) && (
          <div className="p-2 bg-slate-50 border border-slate-200 rounded text-[10px] text-slate-600">
            Catat sumber forecast dan waktu valid yang sama untuk semua level agar input dapat ditelusuri.
          </div>
        )}

        {/* Handover Banner to Aeronautical Drift Worksheet */}
        {observations.length > 0 && <div className={`p-3 rounded text-[10px] flex items-center justify-between gap-2 ${summary.isValid ? 'bg-emerald-50 border border-emerald-300' : 'bg-slate-50 border border-slate-200'}`}>
          <div className="flex items-center gap-2">
            <CheckCircle2 className={`h-4 w-4 shrink-0 ${summary.isValid ? 'text-emerald-700' : 'text-slate-400'}`} />
            <span className={`${summary.isValid ? 'text-emerald-950' : 'text-slate-700'} font-medium`}>
              {summary.isValid ? (
                <>Hasil AWA (<span className="font-bold">{summary.awaDirFrom.toFixed(1)}°T / {summary.awaSpeed.toFixed(2)} kts</span>) diteruskan ke ADW dan dipetakan pada Maneuvering Board.</>
              ) : 'Nilai AWA belum diteruskan karena input atau cakupan altitude belum valid.'}
            </span>
          </div>
          <span className="text-[10px] font-mono font-bold bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-700 shrink-0">
            Appendix K-10
          </span>
        </div>}

        {/* Form Running Footer */}
        <div className="pt-2 border-t-2 border-slate-900 flex items-center justify-between text-[10px] font-bold text-slate-800">
          <span className="font-mono">K-10</span>
          <span className="tracking-wide">AVERAGE WIND ALOFT</span>
        </div>
      </div>
    </div>
  );
}
