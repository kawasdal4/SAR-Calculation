'use client';

import { printActiveWorksheetFit } from '@/lib/sar/printFit';
import React, { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Printer, Eye, Trees } from 'lucide-react';
import { toast } from 'sonner';
import type { LatLng } from '@/lib/sar/sarCalculations';
import { readFigureI12, type SearchNumber } from '@/lib/sar/wscPodTables';
import {
  LAND_SEARCH_HEIGHTS,
  LAND_SEARCH_TARGETS,
  LAND_SEARCH_VISIBILITIES,
  lookupLandFv,
  lookupLandWu,
  nearestLandTrackSpacing,
  type LandSearchPlatform,
  type LandSearchTarget,
  type LandVegetation,
} from '@/lib/sar/landSearchTables';
import TableValue from '@/components/sar/TableValue';
import TableRefText from '@/components/sar/TableRefText';
import { WsTip } from '@/components/sar/WsTip';

export interface Worksheet3InitialState {
  caseTitle?: string;
  /** Nama SRU/alut pemilik lembar ini (multi-SRU: 1 alut = 1 lembar). Komponen mengabaikannya. */
  sruName?: string;
  searchObject?: string;
  visibilityKm?: number;
  vegetationType?: LandVegetation | '15-60' | '60-85' | '+85' | '-';
  isFatigue?: boolean | null;
  searchPlatform?: LandSearchPlatform;
  searchNumber?: SearchNumber;
  searchSpeedKts?: number;
  /** Legacy AI field; used only to initialize Search Speed (V). */
  searchTas?: number;
  hoursAvailable?: number;
  searchAreaNm2?: number;
  /** Override nilai tabel appendix oleh planner (klik nilai → panel verifikasi).
   *  fv per lembar; wuOverrides per ketinggian (kunci '500'..'2000'). 0 = kembali ke tabel. */
  fvOverride?: number;
  wuOverrides?: Record<string, number>;
}

interface Worksheet3Props {
  readOnly?: boolean;
  initialState?: Worksheet3InitialState;
  /** Nilai A hasil hitung Worksheet 4 (Search Radius — darat): total trapesium
   *  antar fix / lingkaran possibility (NM²). Sumber UTAMA nilai A lembar ini
   *  (sinkron otomatis dari WS 4); fallback: nilai dari data kasus (AI) / input manual.
   *  Worksheet 3 TIDAK bergantung pada Worksheet 1 (Datum) — semua input hanya
   *  dari soal kasus yang dianalisa AI asisten atau diisi planner. */
  ws4AreaNm2?: number | null;
  /** EST (Effective Search Time, jam) SRU pemilik lembar ini dari Worksheet
   *  Alokasi Aset — sumber otomatis "Total Search Hours Available" lembar darat
   *  (disesuaikan per SRU udara pemilik lembar, sinkron tiap alokasi berubah). */
  estHoursFromAllocation?: number;
  /** Nama SRU sumber EST (untuk teks keterangan). */
  estSourceName?: string;
  onTrackSpacingChange?: (result: { platform: LandSearchPlatform | null; heights: readonly number[]; spacingByHeight: Array<number | null> }) => void;
  /** Search number kasus (1..5, Figure I-12) — sinkron otomatis antar WS 1 (fs)
   *  /WS 2/WS 3/WS 8. Bila diubah di worksheet mana pun, lembar lain mengikuti. */
  caseSearchNumber?: SearchNumber;
  /** Laporkan perubahan search number ke halaman agar worksheet lain ikut. */
  onSearchNumberChange?: (n: SearchNumber) => void;
  /** Mirror seluruh input lembar ke induk (sheet.data) — dasar save case
   *  lengkap & recalculate otomatis antar worksheet. */
  onStateChange?: (data: Worksheet3InitialState) => void;
  /** Koordinat area cari (LKP — Point A worksheet 1) — lokasi tombol ambil
   *  MET visibility & vegetasi live. */
  searchPos?: LatLng | null;
}

function asLandTarget(value?: string): LandSearchTarget | null {
  if (LAND_SEARCH_TARGETS.some((target) => target.id === value)) return value as LandSearchTarget;
  const normalized = value?.toLowerCase().trim();
  if (normalized === 'aircraft <5700kg' || normalized === 'aircraft < 5700 kg') return 'aircraft-under-5700';
  if (normalized === 'aircraft >5700kg' || normalized === 'aircraft > 5700 kg') return 'aircraft-over-5700';
  return null;
}

function asVegetation(value?: Worksheet3InitialState['vegetationType']): LandVegetation | null {
  if (value === 'under-15' || value === '15-60' || value === '60-85' || value === 'over-85') return value;
  if (value === '+85') return 'over-85';
  return null;
}

/** Koersi angka aman: nilai mirror/AI/JSON lama bisa berupa string — tanpa ini
 *  render crash (mis. `x.toFixed` pada string). Selalu angka finite (default 0). */
function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Search Number valid Tabel/Figure I-12 = 1..5. Di luar rentang (0, 6,
 *  string aneh) → null: POD tidak dibaca, TIDAK crash. */
function asSearchNumber(value: unknown): SearchNumber | null {
  const n = asNumber(value, NaN);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? (n as SearchNumber) : null;
}

export default function Worksheet3({ readOnly = false, initialState, ws4AreaNm2, estHoursFromAllocation, estSourceName, onTrackSpacingChange, caseSearchNumber, onSearchNumberChange, onStateChange, searchPos }: Worksheet3Props) {
  const [caseTitle, setCaseTitle] = useState(initialState?.caseTitle ?? '-');
  const [plannerName, setPlannerName] = useState('-');
  const [searchDate, setSearchDate] = useState('-');
  // Default dari soal kasus Diklat XL 2026 (editable): objek = pesawat
  // Cessna 208 (< 5700 kg); MET visibility 10 km (soal, tabel SRU);
  // vegetasi tidak disebut soal → kategori terdekat "under-15" (laut/pantai).
  const [searchObject, setSearchObject] = useState<LandSearchTarget | null>(
    asLandTarget(initialState?.searchObject) ?? 'aircraft-under-5700',
  );
  const [visibilityKm, setVisibilityKm] = useState(asNumber(initialState?.visibilityKm, 10));
  const [vegetationType, setVegetationType] = useState<LandVegetation | null>(
    asVegetation(initialState?.vegetationType) ?? 'under-15',
  );

  // ===== MET visibility + vegetasi live (koordinat area cari) =====
  const [liveHeightFt, setLiveHeightFt] = useState<number>(LAND_SEARCH_HEIGHTS[1] ?? 1000);
  const [visLiveLoading, setVisLiveLoading] = useState(false);
  const [visLiveStatus, setVisLiveStatus] = useState<string | null>(null);
  const [vegLiveLoading, setVegLiveLoading] = useState(false);
  const [vegLiveStatus, setVegLiveStatus] = useState<string | null>(null);

  const fetchPos = searchPos && Number.isFinite(searchPos.lat) && Number.isFinite(searchPos.lng) ? searchPos : null;

  const handleFetchVisibility = async () => {
    if (visLiveLoading || !fetchPos) return;
    setVisLiveLoading(true);
    setVisLiveStatus(null);
    try {
      const res = await fetch(
        `/api/weather/visibility?lat=${fetchPos.lat}&lng=${fetchPos.lng}&heightFt=${liveHeightFt}`,
        { cache: 'no-store' },
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error ?? `HTTP ${res.status}`);
      if (json.status !== 'ok' || typeof json.visibilityKm !== 'number') {
        throw new Error(json.error ?? 'layanan visibility tidak merespons');
      }
      // Petakan km hasil live ke kolom km terdekat lembar darat (5/10/20/30/40).
      let best: number = LAND_SEARCH_VISIBILITIES[0];
      let bestDiff = Number.POSITIVE_INFINITY;
      for (const option of LAND_SEARCH_VISIBILITIES) {
        const diff = Math.abs(option - json.visibilityKm);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = option;
        }
      }
      setVisibilityKm(best);
      setVisLiveStatus(
        `MET visibility live: ${json.visibilityKm} km → kolom "${best} km" · sumber: ${json.source}` +
          `${json.location?.desa ? ` (${json.location.desa})` : ''} · ketinggian dipilih: ${liveHeightFt} ft — catatan: visibility model = permukaan`,
      );
      toast.success(`MET visibility live: ${json.visibilityKm} km`, {
        description: `Diisi ke kolom "${best} km" · ${json.source}`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'gagal mengambil MET visibility';
      setVisLiveStatus(`Gagal mengambil MET visibility live: ${message}`);
      toast.error('Ambil MET visibility gagal', { description: message });
    } finally {
      setVisLiveLoading(false);
    }
  };

  const handleFetchVegetation = async () => {
    if (vegLiveLoading || !fetchPos) return;
    setVegLiveLoading(true);
    setVegLiveStatus(null);
    try {
      const res = await fetch(
        `/api/geo/vegetation?lat=${fetchPos.lat}&lng=${fetchPos.lng}&heightFt=${liveHeightFt}`,
        { cache: 'no-store' },
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error ?? `HTTP ${res.status}`);
      if (json.status !== 'ok' || !json.vegetation) {
        setVegLiveStatus(
          `Vegetasi live tidak tersedia — ${json.error ?? 'sumber resmi tidak dapat dijangkau'}. ${json.note ?? ''}`,
        );
        toast.warning('Data vegetasi resmi belum tersedia', {
          description: 'Pilih kategori persentase tutupan vegetasi manual dari peta resmi KLHK/BRIN.',
        });
        return;
      }
      setVegetationType(json.vegetation as LandVegetation);
      setVegLiveStatus(
        `Vegetasi live: "${json.rawClass}" → kategori IAMSAR "${json.vegetation}" · sumber: ${json.source} · ${json.note}`,
      );
      toast.success('Vegetasi live terisi', {
        description: `Kategori ${json.vegetation} · ${json.source}`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'gagal mengambil data vegetasi';
      setVegLiveStatus(`Gagal mengambil vegetasi live: ${message}`);
      toast.error('Ambil vegetasi gagal', { description: message });
    } finally {
      setVegLiveLoading(false);
    }
  };
  // Fatigue default "No" (Ff = 1.0) — editable; pilih "Yes" → Ff = 0.9.
  const [isFatigue, setIsFatigue] = useState<boolean | null>(initialState?.isFatigue ?? false);
  const [searchPlatform, setSearchPlatform] = useState<LandSearchPlatform | null>(initialState?.searchPlatform ?? null);
  // Search number default 1 (1st search — kurva pertama Figure I-12); sinkron
  // dengan pilihan di Worksheet 1 (fs)/WS 2/WS 8.
  const [searchNumber, setSearchNumber] = useState<SearchNumber | null>(asSearchNumber(initialState?.searchNumber) ?? 1);
  useEffect(() => {
    if (caseSearchNumber && caseSearchNumber !== searchNumber) setSearchNumber(caseSearchNumber);
  }, [caseSearchNumber, searchNumber]);
  /** Ganti search number lokal + laporkan ke halaman (sinkron antar worksheet). */
  const changeSearchNumber = (n: SearchNumber | null) => {
    setSearchNumber(n);
    if (n !== null && n >= 1) onSearchNumberChange?.(n);
  };
  const [searchSpeed, setSearchSpeed] = useState(asNumber(initialState?.searchSpeedKts ?? initialState?.searchTas));
  const [hoursAvailable, setHoursAvailable] = useState(asNumber(initialState?.hoursAvailable));
  // "Total Search Hours Available" lembar darat didapat dari Worksheet Alokasi
  // Aset (EST = 0.85 × OSE, jam) yang disesuaikan dengan SRU udara pemilik
  // lembar ini. Sinkron otomatis tiap kalkulasi alokasi berubah; input tetap
  // bisa diedit manual di antara sinkronisasi.
  useEffect(() => {
    if (readOnly) return;
    if (typeof estHoursFromAllocation !== 'number' || !(estHoursFromAllocation > 0)) return;
    setHoursAvailable(Number(estHoursFromAllocation.toFixed(2)));
  }, [estHoursFromAllocation, readOnly]);
  // Override nilai tabel appendix (klik nilai → panel verifikasi → Terapkan).
  const [fvOverride, setFvOverride] = useState<number | undefined>(() => {
    const n = initialState?.fvOverride;
    return n === undefined ? undefined : asNumber(n);
  });
  const [wuOverrides, setWuOverrides] = useState<Record<string, number>>(() => {
    const entries = Object.entries(initialState?.wuOverrides ?? {});
    return entries.length === 0 ? {} : Object.fromEntries(entries.map(([k, v]) => [k, asNumber(v)]));
  });

  const heights = LAND_SEARCH_HEIGHTS;
  const fvTable = lookupLandFv(searchObject, vegetationType);
  const fv = fvOverride !== undefined && fvOverride > 0 ? fvOverride : fvTable;
  const ff = isFatigue === null ? null : isFatigue ? 0.9 : 1.0;
  const wuList = heights.map((height) => {
    const ov = wuOverrides[String(height)];
    if (ov !== undefined && ov > 0) return ov;
    return lookupLandWu(searchObject, height, visibilityKm);
  });
  const wFactors = wuList.map((wu) => wu !== null && fv !== null && ff !== null ? Number((wu * fv * ff).toFixed(2)) : null);
  // Worksheet 3 has its own practical-spacing rule. It is intentionally independent of Worksheet 2.
  const trackSpacings = wFactors.map((width) => width !== null && searchPlatform ? nearestLandTrackSpacing(width, searchPlatform) : null);
  const trackSpacingSignature = trackSpacings.map((spacing) => spacing ?? '').join(',');
  useEffect(() => {
    onTrackSpacingChange?.({
      platform: searchPlatform,
      heights,
      spacingByHeight: trackSpacingSignature ? trackSpacingSignature.split(',').map((spacing) => spacing === '' ? null : Number(spacing)) : [],
    });
  }, [onTrackSpacingChange, searchPlatform, trackSpacingSignature]);

  // Mirror input lembar ke induk tiap perubahan (deps primitif → tanpa loop).
  useEffect(() => {
    onStateChange?.({
      caseTitle,
      sruName: initialState?.sruName,
      searchObject: searchObject ?? undefined,
      visibilityKm,
      vegetationType: vegetationType ?? undefined,
      isFatigue,
      searchPlatform: searchPlatform ?? undefined,
      searchNumber: searchNumber ?? undefined,
      searchSpeedKts: searchSpeed,
      hoursAvailable,
      searchAreaNm2: initialState?.searchAreaNm2,
      fvOverride,
      wuOverrides,
    });
  }, [
    onStateChange, caseTitle, searchObject, visibilityKm, vegetationType,
    isFatigue, searchPlatform, searchNumber, searchSpeed, hoursAvailable,
    initialState?.sruName, initialState?.searchAreaNm2, fvOverride, wuOverrides,
  ]);
  const coverages = wFactors.map((width, index) => width !== null && trackSpacings[index] ? width / trackSpacings[index]! : null);
  const pods = coverages.map((coverage) => coverage !== null && searchNumber !== null ? readFigureI12(coverage, searchNumber) : null);
  // Nilai A lembar darat — PRIORITAS: hasil hitung Worksheet 4 (Search Radius,
  // sinkron otomatis via mirror) → nilai dari data kasus (AI) / input manual lembar.
  // Tidak ada fallback ke Worksheet 1: WS 3 darat tidak berhubungan dengan WS 1 Datum.
  const ws4Area = typeof ws4AreaNm2 === 'number' && Number.isFinite(ws4AreaNm2) && ws4AreaNm2 > 0 ? ws4AreaNm2 : null;
  const searchAreaA = ws4Area ?? asNumber(initialState?.searchAreaNm2);
  const hasSearchArea = searchAreaA > 0;
  const hoursRequired = trackSpacings.map((spacing) => spacing && searchSpeed > 0 && hasSearchArea
    ? Number((searchAreaA / (searchSpeed * spacing)).toFixed(1))
    : null);
  const hasBaseInputs = searchObject !== null && visibilityKm > 0 && vegetationType !== null && isFatigue !== null;
  const isCalculationReady = hasBaseInputs && searchPlatform !== null;
  const hasLowCoverage = coverages.some((coverage) => coverage !== null && coverage < 0.5);
  const print = () => { if (typeof window !== 'undefined') printActiveWorksheetFit(); };

  const renderValue = (value: number | null, digits = 2, unit?: string) => (
    <>
      <span>{value === null ? (hasBaseInputs ? '—' : '0') : value.toFixed(digits)}</span>
      {unit && <span className="ml-1 text-[10px] font-normal text-slate-500">{unit}</span>}
    </>
  );

  return (
    <Card className="border-slate-800 shadow-sm bg-white overflow-hidden text-slate-900 font-sans print:border-none">
      <CardContent className="p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b-2 border-slate-800 pb-1 text-[10px] font-bold text-slate-700">
          <span>Appendix K – Worksheets</span>
          <button type="button" onClick={print} className="flex items-center gap-1 text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-800 px-2 py-0.5 rounded border border-slate-300 print:hidden transition-colors">
            <Printer className="h-3 w-3" /> Cetak Lembar Ini
          </button>
        </div>

        <div className="border-2 border-slate-900 rounded bg-white text-[10px]">
          <div className="grid grid-cols-12 border-b-2 border-slate-900">
            <div className="col-span-3 p-2.5 border-r border-slate-800 flex flex-col justify-between">
              <span className="font-bold text-slate-700 uppercase tracking-wide text-[10px]">Incident Reference</span>
              <input type="text" value={caseTitle} disabled={readOnly} onChange={(e) => setCaseTitle(e.target.value)} className="font-bold text-blue-900 bg-blue-50/50 border-b border-dotted border-slate-500 px-1 py-0.5 text-[10px] w-full mt-1" />
            </div>
            <div className="col-span-5 p-2.5 text-center flex flex-col items-center justify-center border-r border-slate-800 bg-slate-50/70">
              <div className="text-[10px] font-black tracking-wide text-slate-950 uppercase">Search and Rescue</div>
              <div className="text-[10px] font-bold text-slate-800 uppercase mt-0.5">Worksheet No. 3 (Land)</div>
            </div>
            <div className="col-span-4 p-2.5 flex flex-col justify-between text-[10px] space-y-1">
              <label><span className="text-slate-600">Compiled By: </span><input type="text" value={plannerName} disabled={readOnly} onChange={(e) => setPlannerName(e.target.value)} className="font-bold text-blue-900 bg-blue-50/50 border-b border-dotted border-slate-500 px-1 py-0.5 text-[10px] w-2/3" /></label>
              <label><span className="text-slate-600">Date: </span><input type="text" value={searchDate} disabled={readOnly} onChange={(e) => setSearchDate(e.target.value)} className="font-bold text-blue-900 bg-blue-50/50 border-b border-dotted border-slate-500 px-1 py-0.5 text-[10px] w-2/3 font-mono" /></label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-b-2 border-slate-900 p-2.5 bg-slate-50/40 text-[10px] gap-2">
            <label><span className="text-slate-600">Search Object: </span>
              <select value={searchObject ?? ''} disabled={readOnly} onChange={(e) => setSearchObject((e.target.value || null) as LandSearchTarget | null)} className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[10px]">
                <option value="">-</option>{LAND_SEARCH_TARGETS.map((target) => <option key={target.id} value={target.id}>{target.label}</option>)}
              </select>
            </label>
            <label><span className="text-slate-600">MET Visibility: </span>
              <select value={visibilityKm || ''} disabled={readOnly} onChange={(e) => setVisibilityKm(Number(e.target.value) || 0)} className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[10px]">
                <option value="">-</option>{LAND_SEARCH_VISIBILITIES.map((km) => <option key={km} value={km}>{km} km</option>)}
              </select>
              {!readOnly && (
                <button
                  type="button"
                  onClick={handleFetchVisibility}
                  disabled={visLiveLoading || !fetchPos}
                  title="Ambil MET visibility live (BMKG bila tercakup, bila tidak model GFS via Open-Meteo) pada koordinat area cari, dipetakan ke kolom km terdekat. Pilih ketinggian kolom di sebelah kiri; catatan jujur: visibility model = permukaan."
                  className="ml-1 text-[10px] bg-sky-600 hover:bg-sky-700 text-white font-bold px-1.5 py-0.5 rounded border border-sky-700 inline-flex items-center gap-1 shadow-2xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 print:hidden"
                >
                  <Eye className="h-3 w-3" /> {visLiveLoading ? 'Mengambil…' : 'Ambil (Live)'}
                </button>
              )}
            </label>
            <label><span className="text-slate-600">Vegetation: </span>
              <select value={vegetationType ?? ''} disabled={readOnly} onChange={(e) => setVegetationType((e.target.value || null) as LandVegetation | null)} className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[10px]">
                <option value="">-</option><option value="under-15">&lt;15% open/scattered timber</option><option value="15-60">15–60% medium forest/scrub</option><option value="60-85">60–85% dense forest/scrub</option><option value="over-85">&gt;85% rain forest</option>
              </select>
              {!readOnly && (
                <button
                  type="button"
                  onClick={handleFetchVegetation}
                  disabled={vegLiveLoading || !fetchPos}
                  title="Ambil data vegetasi hutan Indonesia dari Kementerian/Instansi berwenang (KLHK penutupan lahan / geoportal BRIN) pada koordinat area cari, dipetakan ke kategori persentase tutupan IAMSAR. Bila sumber resmi tidak dapat dijangkau, nilai TIDAK dikarang — pilih manual."
                  className="ml-1 text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-1.5 py-0.5 rounded border border-emerald-700 inline-flex items-center gap-1 shadow-2xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 print:hidden"
                >
                  <Trees className="h-3 w-3" /> {vegLiveLoading ? 'Mengambil…' : 'Ambil (Live)'}
                </button>
              )}
            </label>
            {!readOnly && (
              <label><span className="text-slate-600">Ketinggian kolom: </span>
                <select
                  value={liveHeightFt}
                  onChange={(e) => setLiveHeightFt(Number(e.target.value))}
                  title="Pilih ketinggian kolom pengisian (500/1000/1500/2000 ft) untuk pengambilan data live"
                  className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[10px]"
                >
                  {LAND_SEARCH_HEIGHTS.map((height) => <option key={height} value={height}>{height} ft</option>)}
                </select>
              </label>
            )}
            <label><span className="text-slate-600">Fatigue: </span>
              <select value={isFatigue === null ? '' : isFatigue ? 'Yes' : 'No'} disabled={readOnly} onChange={(e) => setIsFatigue(e.target.value === 'Yes' ? true : e.target.value === 'No' ? false : null)} className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[10px]">
                <option value="">-</option><option value="No">No (Ff 1.0)</option><option value="Yes">Yes (Ff 0.9)</option>
              </select>
            </label>
            <label><span className="text-slate-600">Search Platform: </span>
              <select value={searchPlatform ?? ''} disabled={readOnly} onChange={(e) => setSearchPlatform((e.target.value || null) as LandSearchPlatform | null)} className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[10px]">
                <option value="">-</option><option value="fixed-wing">Fixed Wing (S interval 0.5 NM)</option><option value="helicopter">Helicopter (S interval 0.25 NM)</option>
              </select>
            </label>
            <label><span className="text-slate-600">Search Number: </span>
              <select value={searchNumber ?? ''} disabled={readOnly} onChange={(e) => changeSearchNumber(e.target.value ? Number(e.target.value) as SearchNumber : null)} className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[10px]" title="Urutan pencarian Figure I-12 — tersinkron dengan fs Worksheet 1, WS 2, dan WS 8">
                <option value="">-</option>{([1, 2, 3, 4, 5] as const).map((number) => <option key={number} value={number}>{number}{number === 1 ? 'st' : number === 2 ? 'nd' : number === 3 ? 'rd' : 'th'} Search</option>)}
              </select>
            </label>
            <label><span className="text-slate-600">Search Speed V: </span><input type="number" min="0" value={searchSpeed} disabled={readOnly} onChange={(e) => setSearchSpeed(Number(e.target.value) || 0)} className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-600 px-1 w-16 text-right font-mono" /> <span className="font-semibold text-slate-700">Kts</span></label>
          </div>

          {(visLiveStatus || vegLiveStatus) && (
            <div className="p-2 bg-sky-50 border border-sky-300 rounded text-[10px] text-sky-950 print:hidden space-y-0.5">
              {visLiveStatus && <div>{visLiveStatus}</div>}
              {vegLiveStatus && <div className={vegLiveStatus.includes('tidak tersedia') || vegLiveStatus.includes('Gagal') ? 'text-amber-900' : ''}>{vegLiveStatus}</div>}
              {fetchPos && (
                <div className="text-slate-500">
                  Lokasi ambil data: koordinat area cari — LKP — Point A worksheet 1 ({fetchPos.lat.toFixed(4)}, {fetchPos.lng.toFixed(4)}).
                </div>
              )}
            </div>
          )}

          <table className="w-full border-collapse text-[10px] table-fixed">
            <thead><tr className="bg-slate-200/90 text-slate-900 font-bold border-b-2 border-slate-800">
              <th className="py-2 px-3 text-left w-[40%] border-r border-slate-300">Search Height (AGL)</th>
              {heights.map((height) => <th key={height} className="py-2 px-2 text-center w-[15%] border-r border-slate-300 last:border-r-0">{height} ft</th>)}
            </tr></thead>
            <tbody className="divide-y divide-slate-300 text-[10px]">
              <tr><td className="py-1.5 px-3 font-medium border-r border-slate-300">Uncorrected Sweep Width Wu — {'\u200b'}<TableRefText
                disabled={readOnly || !searchObject || !visibilityKm}
                request={{
                  docId: 'appendix-i',
                  page: 17,
                  tableId: 'I-9',
                  groupKey: String(heights[0] ?? 500),
                  rowKey: searchObject ?? undefined,
                  colKey: visibilityKm ? String(visibilityKm) : undefined,
                  sourceLabel: 'Worksheet 3 — Wu (Table I-9)',
                  currentValueLabel: `${wuList[0] ?? '—'} NM (500 ft)`,
                }}
              >Table I-9</TableRefText></td>{wuList.map((wu, i) => <td key={heights[i]} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-bold text-blue-900 font-mono"><TableValue
                disabled={readOnly || !searchObject || !visibilityKm}
                request={{
                  docId: 'appendix-i',
                  page: 17,
                  tableId: 'I-9',
                  groupKey: String(heights[i]),
                  rowKey: searchObject ?? undefined,
                  colKey: visibilityKm ? String(visibilityKm) : undefined,
                  sourceLabel: `Worksheet 3 — Wu (Table I-9 · ${heights[i]} ft)`,
                  currentValue: wu,
                  currentValueLabel: wu === null ? 'N/A' : `${wu.toFixed(1)} NM`,
                  allowOverride: true,
                  applyOverride: (v) => setWuOverrides((prev) => ({ ...prev, [String(heights[i])]: v > 0 ? v : 0 })),
                }}
              >{wu === null ? (searchObject === 'person' && heights[i] >= 1500 ? 'N/A' : '0') : wu.toFixed(1)}</TableValue>{wu !== null && <span className="ml-1 text-[10px] font-normal text-slate-500">NM</span>}</td>)}</tr>
              <tr><td className="py-1.5 px-3 border-r border-slate-300">Vegetation/Terrain Factor Fv — {'\u200b'}<TableRefText
                disabled={readOnly || !searchObject || !vegetationType}
                request={{
                  docId: 'appendix-i',
                  page: 17,
                  tableId: 'I-10',
                  rowKey: searchObject ?? undefined,
                  colKey: vegetationType ?? undefined,
                  sourceLabel: 'Worksheet 3 — Fv (Table I-10)',
                  currentValueLabel: fv === null ? '—' : `Fv ${fv.toFixed(2)}`,
                }}
              >Table I-10</TableRefText></td>{heights.map((height) => <td key={height} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-900"><TableValue
                disabled={readOnly || !searchObject || !vegetationType}
                request={{
                  docId: 'appendix-i',
                  page: 17,
                  tableId: 'I-10',
                  rowKey: searchObject ?? undefined,
                  colKey: vegetationType ?? undefined,
                  sourceLabel: 'Worksheet 3 — Fv (Table I-10)',
                  currentValue: fv,
                  currentValueLabel: fv === null ? '—' : fv.toFixed(2),
                  allowOverride: true,
                  applyOverride: (v) => setFvOverride(v > 0 ? v : 0),
                }}
              >{fv === null ? '0' : fv.toFixed(2)}</TableValue></td>)}</tr>
              <tr><td className="py-1.5 px-3 border-r border-slate-300">Fatigue Factor Ff</td>{heights.map((height) => <td key={height} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-900">{ff === null ? '0' : ff.toFixed(2)}</td>)}</tr>
              <tr className="bg-blue-50/40"><td className="py-1.5 px-3 font-bold border-r border-slate-300">Corrected Sweep Width W = Wu × Fv × Ff</td>{wFactors.map((width, i) => <td key={heights[i]} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-950"><WsTip kind="formula" title={`Corrected Sweep Width W (${heights[i]} ft)`} emptyHint="Pilih Search Object dan MET Visibility di atas untuk menentukan Wu (Table I-9) agar W dapat dihitung." formula={{ expr: "W = Wu × Fv × Ff", steps: [`Wu = ${wuList[i] ?? '—'} NM (Table I-9)`, `Fv = ${fv ?? '—'} (Table I-10)`, `Ff = ${ff ?? '—'}`, `W = ${renderValue(width, 2)}`] }}><span>{renderValue(width, 2, width === null ? undefined : 'NM')}</span></WsTip></td>)}</tr>
              <tr><td className="py-1.5 px-3 border-r border-slate-300">Practical Track Spacing S (Worksheet 3 rule)</td>{trackSpacings.map((spacing, i) => <td key={heights[i]} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-slate-800"><WsTip kind="formula" title={`Practical Track Spacing S (${heights[i]} ft)`} emptyHint="Pilih Search Platform, Search Object, dan Visibility agar Sweep Width W dan spasi lintasan S dapat dihitung." formula={{ expr: "S = nearest assignable spacing", steps: [`W = ${renderValue(wFactors[i], 2)}`, `S = ${renderValue(spacing, 2)}`] }}><span>{renderValue(spacing, 2, spacing === null ? undefined : 'NM')}</span></WsTip></td>)}</tr>
              <tr><td className="py-1.5 px-3 border-r border-slate-300">Coverage Factor C = W/S</td>{coverages.map((coverage, i) => <td key={heights[i]} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-indigo-900"><WsTip kind="formula" title={`Coverage Factor C (${heights[i]} ft)`} emptyHint="Coverage C = W / S. Nilai Sweep Width W dan Track Spacing S harus terisi terlebih dahulu." formula={{ expr: "C = W / S", steps: [`C = ${renderValue(coverage)}`] }}><span>{renderValue(coverage)}</span></WsTip></td>)}</tr>
              <tr className="bg-emerald-50/50"><td className="py-1.5 px-3 font-bold text-emerald-950 border-r border-slate-300">Probability of Detection (POD) — {'\u200b'}<TableRefText
                disabled={readOnly}
                request={{
                  docId: 'appendix-i',
                  page: 11,
                  tableId: 'FIG-I-12',
                  sourceLabel: 'Worksheet 3 — POD (Figure I-12)',
                  currentValueLabel: `POD ${pods[0] === null || pods[0] === undefined ? '—' : pods[0].toFixed(2) + '%'} (C = ${coverages[0] ?? 0})`,
                  curvePoint: { coverage: coverages[0] ?? 0, pod: pods[0] ?? 0, searchNumber: searchNumber ?? undefined },
                }}
              >Figure I-12</TableRefText></td>{pods.map((pod, i) => <td key={heights[i]} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-black text-emerald-900"><WsTip kind="table" title={`POD (${heights[i]} ft)`} emptyHint="POD dibaca dari Figure I-12 setelah Coverage C (W/S) terhitung dan Search Number dipilih." text={`POD dibaca dari Figure I-12 untuk Coverage C = ${renderValue(coverages[i])}`} tableRef={{ name: "Figure I-12", no: "Appendix I hal. 11" }}><TableValue
                disabled={readOnly}
                request={{
                  docId: 'appendix-i',
                  page: 11,
                  tableId: 'FIG-I-12',
                  sourceLabel: 'Worksheet 3 — POD (Figure I-12)',
                  currentValue: pod,
                  currentValueLabel: pod === null ? '—' : `${pod.toFixed(2)}%`,
                  allowOverride: false,
                  curvePoint: { coverage: coverages[i] ?? 0, pod: pod ?? 0, searchNumber: searchNumber ?? undefined },
                }}
                title="Klik untuk lihat Figure I-12 (POD) di Appendix"
              >{pod === null ? (hasBaseInputs ? '—' : '0') : pod.toFixed(2)}</TableValue>{pod === null ? '' : '%'}</WsTip></td>)}</tr>
              <tr><td className="py-1.5 px-3 border-r border-slate-300">Search Area A (from Worksheet 4) — NM²</td>{heights.map((height) => <td key={height} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-slate-900"><WsTip kind="number" title="Search Area A (NM²)" emptyHint="Isi Worksheet 4 (Land Search Area) terlebih dahulu agar luas area pencarian darat diwariskan ke baris ini." text="Luas area pencarian darat diwariskan dari Worksheet 4"><span>{hasSearchArea ? searchAreaA.toFixed(2) : hasBaseInputs ? '—' : 0}</span></WsTip></td>)}</tr>
              <tr className="bg-slate-100/70 border-b-2 border-slate-900"><td className="py-1.5 px-3 font-bold border-r border-slate-300"><div>Search Hours T Required</div><div className="text-[10px] text-slate-600 font-mono">T = A/(V × S)</div></td>{hoursRequired.map((hours, i) => <td key={heights[i]} className="py-1.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-900"><WsTip kind="formula" title={`Search Hours Required T (${heights[i]} ft)`} emptyHint="Masukkan True Airspeed (TAS), pilih Search Object & Visibility, dan isi Worksheet 4 (Area A) agar T = A / (V × S) dapat dihitung." formula={{ expr: "T = A / (V × S)", steps: [`T = ${hours !== null ? hours.toFixed(1) : '—'} jam`] }}><span>{hours === null ? (hasBaseInputs ? '—' : '0') : hours.toFixed(1)}{hours !== null && <span className="ml-1 text-[10px] font-normal text-slate-600">hrs</span>}</span></WsTip></td>)}</tr>
            </tbody>
          </table>

          {hasLowCoverage && <div role="alert" className="mx-3 mt-2 rounded border border-amber-400 bg-amber-50 px-3 py-2 text-[10px] font-semibold text-amber-900">Coverage C &lt; 0.5 pada satu atau lebih ketinggian. Panduan menyatakan pencarian di bawah C = 0.5 tidak memuaskan dan tidak direkomendasikan.</div>}
          {hasBaseInputs && !searchPlatform && <div className="mx-3 mt-2 text-[10px] text-amber-800">Pilih platform untuk menghitung S dengan aturan Worksheet 3.</div>}
          {isCalculationReady && searchNumber === null && <div className="mx-3 mt-2 text-[10px] text-amber-800">Pilih Search Number untuk membaca POD dari{'\u200b'} <TableRefText request={{ docId: 'appendix-i', page: 11, tableId: 'FIG-I-12', sourceLabel: 'Worksheet 3 — POD (Figure I-12)' }}>Figure I-12</TableRefText>.</div>}

          <div className="p-2.5 bg-slate-50 border-b-2 border-slate-900 text-[10px] flex flex-wrap items-center justify-between gap-2">
            <div><span className="font-bold text-slate-800">Total Search Hours Available:</span>{' '}<input type="number" step="0.1" value={hoursAvailable} disabled={readOnly} onChange={(e) => setHoursAvailable(Number(e.target.value) || 0)} className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-2 py-0.5 w-16 text-right font-mono" />{' '}{typeof estHoursFromAllocation === 'number' && estHoursFromAllocation > 0
              ? <span className="font-medium text-slate-600">hrs — dari Worksheet Alokasi Aset SRU (EST alut udara{estSourceName ? ` · ${estSourceName}` : ''}) · sinkron otomatis per SRU</span>
              : <span className="font-medium text-slate-600">hrs — dari Worksheet Alokasi Aset SRU (lembar EST alut udara) · lengkapi EST SRU ini di tab Alokasi Aset agar tersinkron otomatis</span>}</div>
            <span className="text-[10px] text-slate-500 font-mono italic">Land Search Worksheet</span>
          </div>
          <div className="px-3 py-2 text-[10px] text-slate-500 italic">Opsi A–D tidak dihitung pada Worksheet 3. T dihitung hanya jika Search Area A dan Search Speed V tersedia.</div>
          <div className="p-2 border-t border-slate-800 bg-slate-100 flex items-center justify-between text-[10px] text-slate-600"><span className="italic">Land Search Worksheet</span><span className="font-bold font-mono">K-4</span></div>
        </div>
      </CardContent>
    </Card>
  );
}
