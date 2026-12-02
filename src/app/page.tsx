'use client';

import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import Image from 'next/image';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Ship,
  Wind,
  Map as MapIcon,
  Mountain,
  Compass,
  Calculator,
  FileText,
  Printer,
  BookOpen,
  Target,
  Plane,
  Layers,
  FileCheck,
  Split,
  Route,
  ClipboardList,
  Navigation,
  Anchor,
  Sparkles,
  LogOut,
  Users,
  Trash2,
  MapPinPlus,
  MousePointer2,
  Ruler,
  Undo2,
  Maximize2,
  Minimize2,
  RefreshCw,
  Flag,
} from 'lucide-react';
import {
  getActiveProfile,
  getActiveProfileId,
  initializeActiveProfile,
  listProfiles,
  setActiveProfileId,
} from '@/methods/activeProfile';
import type { ProfileId } from '@/methods/profile';

// MONTE CARLO — pintu masuk profil ketiga (layar penuh, TIDAK bagian toggle).
// Penambahan murni: komponen dimuat dinamis (ssr:false, memakai `dynamic`
// yang sudah diimpor di blok impor bawah), state lokal mcOpen, satu tombol
// di header, satu overlay render. Tidak ada baris lain diubah.
const MonteCarloScreen = dynamic(() => import('@/montecarlo/components/MonteCarloScreen'), { ssr: false });
import IamsarTabPanel from '@/components/sar/IamsarTabPanel';
import AusSarTabsList from '@/components/sar/AusSarTabsList';
import AWAWorksheet, {
  type AWAData,
  type AWAInitialState,
  type AWAObservation,
} from '@/components/sar/AWAWorksheet';
import type { AeroDriftInitialState } from '@/components/sar/AeronauticalDriftWorksheet';
import ASWWorksheet, {
  type ASWData,
  type ASWInitialState,
  type ASWObservation,
} from '@/components/sar/ASWWorksheet';
import { buildAswObservationsFromCase, toBasarnasTimeFormat } from '@/lib/sar/aswTime';
import DatumWorksheet, {
  type DatumData,
  type DatumResults,
  type DatumInitialState,
} from '@/components/sar/DatumWorksheet';
import DatumPositionCard from '@/components/sar/DatumPositionCard';
import SearchPlanWorksheet, {
  type SearchPlanResults,
  type SearchPlanInitialState,
} from '@/components/sar/SearchPlanWorksheet';
import type { Ws1Derived, Ws1Measured } from '@/components/sar/worksheets/Worksheet1';
import CaseManager from '@/components/sar/CaseManager';
import AusSarManualDialog from '@/components/sar/AusSarManualDialog';
import AusSarOriginalWorksheet from '@/components/sar/AusSarOriginalWorksheet';
import {
  buildAwaOverlays,
  buildAdwOverlays,
  buildAswOverlays,
  buildWs1Overlays,
  buildWs2Overlays,
  buildWs3Overlays,
  buildWs4Overlays,
  buildWs8Overlays,
  buildEstOverlays,
  worksheetFilledDate,
} from '@/methods/aussar/originalWorksheets';
import IamsarManualDialog from '@/components/sar/IamsarManualDialog';
import IamsarDecisionCenter from '@/components/sar/iamsarForm/IamsarDecisionCenter';
import IamsarErrorBoundary from '@/components/sar/iamsarForm/IamsarErrorBoundary';
import IamsarMultiUnitPlanner from '@/components/sar/iamsar/IamsarMultiUnitPlanner';
import { SourceNavContext, TableRefContext, type SourceNavRequest, type TableRefRequest } from '@/components/sar/TableRefContext';
import ExportButtons from '@/components/sar/ExportButtons';
import CopyrightFooter from '@/components/sar/CopyrightFooter';
import WeatherPanel from '@/components/sar/WeatherPanel';
import { toast } from 'sonner';
import { buildSearchActionPlanData } from '@/lib/sar/searchActionPlan';
import {
  type LatLng,
  computeAWA,
  computeASW,
  normalizeAwaWindRows,
  rectangleCorners,
  distanceNm,
  bearingDeg,
  computeWs1SearchArea,
  WS1_FS_OPTIONS,
  WS1_DEFAULT_DRIFT_ERROR_PERCENT,
  TABLE_J_DEFAULT_GPS_ERROR_NM,
  LEEWAY_OBJECT_TYPES,
} from '@/lib/sar/sarCalculations';
import type { SearchNumber } from '@/lib/sar/wscPodTables';
import { W2_TARGET_OPTIONS, W8_TARGET_OPTIONS } from '@/methods/aussar/tables';
import { LAND_SEARCH_TARGETS } from '@/methods/aussar/landTables';
import { formatDMS } from '@/lib/sar/coordFormat';
import { installPrintFooterListener, setPrintFooterUser } from '@/lib/sar/printFooter';
import { computeDatumWs1, ws1DatumDtgUtc } from '@/lib/sar/datumWs1';
import { leewayTableGroupKey } from '@/methods/aussar/manualTables';
import type { MapMarker, MapLine, MapPolygon, MapCircle } from '@/components/sar/SeaMap';
import BasicCalculation from '@/components/sar/BasicCalculation';
import ChartDistanceGuide from '@/components/sar/chart-distance/ChartDistanceGuide';
import ScenarioGeneratorPanel from '@/components/sar/ScenarioGeneratorPanel';
import { selectiveWorkspaceContext, workflowPlanText, type ContextEntry } from '@/lib/sar/workspaceContext';
import { buildChangeRows, planUndo, undoRowsToSetFieldsValues, invertRows, postChangeLogBatch, type AiBatchInfo } from '@/lib/ai/changeLog';
import SeaMapMount from '@/components/sar/SeaMapMount';
import { FullscreenToggleButton } from '@/components/sar/FullscreenToggleButton';
import SarMapCoordBox from '@/components/sar/SarMapCoordBox';
import { useFullscreen } from '@/hooks/use-fullscreen';

// Worksheet navigation and training tools
import ManeuveringBoard from '@/components/sar/ManeuveringBoard';
import type { BoardVector } from '@/lib/sar/maneuveringBoard';
import UPSPlotter from '@/components/sar/UPSPlotter';
import AdwUpsSheet from '@/components/sar/AdwUpsSheet';
import { PrintScopeController } from '@/components/sar/SheetPrintMenu';
import AeronauticalDriftWorksheet from '@/components/sar/AeronauticalDriftWorksheet';
import type { AeroDriftResult } from '@/lib/sar/aeroDriftCalculations';
import type { SetFieldsApplied, SetFieldsWorksheet } from '@/lib/ai/tools/setFields';
import { emitIamsarAiFieldUpdate, emitIamsarFormStoreReplace } from '@/lib/sar/iamsarAiBridge';
import { clearIamsarTabData, clearIamsarWorkspaceData, loadIamsarFormStore, saveIamsarFormStore, withIamsarStoreEdited } from '@/lib/sar/iamsarFormState';
import { isIamsarCaseState, parseIamsarStorePayload, readIamsarPatternPayload, writeIamsarPatternPayload } from '@/lib/sar/caseProfile';
import type { CaseApplyStep } from '@/lib/ai/parseCase';
import { buildDocumentSnapshot } from '@/lib/sar/fillForm';
import InterceptWorksheet from '@/components/sar/InterceptWorksheet';
import type { InterceptInput } from '@/lib/sar/interceptCalculations';
import Worksheet1 from '@/components/sar/worksheets/Worksheet1';
import Worksheet2, { type Worksheet2InitialState } from '@/components/sar/worksheets/Worksheet2';
import Worksheet3, { type Worksheet3InitialState } from '@/components/sar/worksheets/Worksheet3';
import Worksheet4, { type Worksheet4InitialState } from '@/components/sar/worksheets/Worksheet4';
import Worksheet8, { type Worksheet8InitialState } from '@/components/sar/worksheets/Worksheet8';
import WorksheetSheetBar, { type WorksheetSheet } from '@/components/sar/worksheets/WorksheetSheetBar';
import BriefingForm from '@/components/sar/BriefingForm';
import RenopsForm from '@/components/sar/RenopsForm';
import DocumentWorkbench from '@/components/sar/DocumentWorkbench';
import AllWorksheetsView, { type AllWsSection } from '@/components/sar/AllWorksheetsView';
import PrintMapA3 from '@/components/sar/PrintMapA3';
import PrintCompanionMap from '@/components/sar/PrintCompanionMap';
import dynamic from 'next/dynamic';
import type { ScanPrintBoxData } from '@/lib/sar/scanPrint';

/** Studio peta hasil scan (unggahan) — client-only, dipakai di kartu Peta Laut. */
const ScannedChartStudioMount = dynamic(
  () => import('@/components/sar/ScannedChartStudio'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 items-center justify-center text-xs text-slate-500">
        Memuat studio peta hasil scan&hellip;
      </div>
    ),
  },
);
import { printActiveWorksheetFit } from '@/lib/sar/printFit';
import AIChatPanel from '@/components/sar/AIChatPanel';
import {
  generateSearchPattern,
  clipSearchPatternToSquare,
  type SearchPatternType,
  type SearchPatternResult,
  type SearchPatternPlanInitialState,
} from '@/lib/sar/searchPatterns';
import {
  generateMultiUnitPattern,
  assignSruColors,
  MULTI_UNIT_MODE_LABELS,
  type MultiUnitPatternMode,
  type MultiUnitPatternResult,
  type MultiUnitSruInput,
} from '@/lib/sar/multiUnitPatterns';
import { detectSeaLand, pointIsOnLand, preloadSeaLandData, type SeaLandVerdict } from '@/lib/sar/seaLandDetection';
import AssetAllocationWorksheet, {
  SRU_BASE_PRESETS,
} from '@/components/sar/AssetAllocationWorksheet';
import { matchSruBaseFacility } from '@/lib/sar/sruBases';
import {
  type SruAssetInput,
  type AssetAllocationCaseInput,
  assetDomain,
  calculateAssetAllocationSummary,
  calculateSruAsset,
} from '@/lib/sar/assetAllocation';
import { deepEqualValue, firstFilledSnapshot, mergeAswSnapshot, hasFilledValue, describeRestoredCaseSections } from '@/lib/sar/stateSync';
import {
  IAMSAR_ASSET_CASE_EVENT,
  iamsarAssetAllocationTab,
  mergeIamsarAssetAllocCase,
  readIamsarAssetAllocPersist,
  writeIamsarAssetAllocPersist,
} from '@/lib/sar/iamsarAssetAllocStore';
// Pencocokan pangkalan bank penuh (copy data AusSAR: bandara/pelabuhan/
// terminal-dermaga + kantor SAR) — fallback ke-3 setelah preset & CSV.
import { matchIamsarBaseLocation as matchIamsarBankLocation } from '@/lib/sar/iamsarAssetBank';
import { IAMSAR_WS2_CASE_EVENT, iamsarLandWStoreKey, iamsarWs2MetaStoreKey, iamsarWs2WStoreKey } from '@/lib/sar/iamsarWs2State';
import {
  SAR_DOMAINS,
  type SarDomain,
  domainFromTabValue,
  emptyDomainRecord,
} from '@/lib/sar/sarDomains';
import WorksheetMindMap, { type WorksheetDataFlow } from '@/components/sar/WorksheetMindMap';

const DEFAULT_CENTER: LatLng = { lat: 0, lng: 0 };

/** Tab default per profil — dua profil TERPISAH TOTAL (tidak ada wiring
 *  antar tab bar), sehingga saat toggle berpindah, tab aktif ikut di-reset.
 *  Konstanta modul (stabil) — dipakai handleProfileSwitch tanpa deps. */
const PROFILE_DEFAULT_TAB: Record<ProfileId, string> = {
  aussar: 'all-worksheets',
  iamsar: 'all-worksheets',
};

/**
 * PETA ALUR DATA WORKSHEET (mind map) — dirangkum dari WORKSHEET_DATA_EDGES
 * (worksheetDependency.ts) ke nilai tab baru: tab sumber (produsen data)
 * → tab penerima (konsumen data). Dipakai animasi WorksheetMindMap:
 * kometa data bergerak dari tab sumber melalui node grup & pusat menuju
 * tab penerima.
 */
/** Kelas dasar chip tab navigasi — ukuran, hover, dan highlight aktif
 *  SERAGAM untuk semua tab di kedua profil (AusSAR & IAMSAR). Highlight
 *  aktif satu gaya (slate gelap); identitas tab lewat warna ikonnya,
 *  identitas kategori lewat badge heading berwarna. Chip memakai lebar
 *  konten (tinggi dinormalkan CSS #worksheet-tabs-host [data-tab-value]). */
const NAV_TAB_BASE =
  'text-xs px-2.5 py-1.5 font-semibold rounded-md bg-white/95 border border-slate-300/90 text-slate-700 shadow-sm hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 transition-colors data-[state=active]:bg-slate-900 data-[state=active]:text-white data-[state=active]:border-slate-900';

const WORKSHEET_DATA_FLOWS: WorksheetDataFlow[] = [
  // Rantai udara: AWA → ADW (angin glide)
  { from: 'awa', to: 'aero', tone: 'sky', note: 'Angin glide AWA → ADW (drift angin)' },
  // Rantai laut: ASW → WS 1 (interval drift = total hours ASW)
  { from: 'asw', to: 'ws1', tone: 'blue', note: 'Total hours ASW → interval drift Datum WS 1' },
  // Luas area (Ao) dari WS 1 → lembar WSC & POD
  { from: 'ws1', to: 'ws2', tone: 'blue', note: 'Ao (WS 1) → WS 2' },
  { from: 'ws1', to: 'ws8', tone: 'blue', note: 'Ao (WS 1) → WS 8' },
  // Jalur darat: E + divergensi leeway → WS 4; luas trapesium → WS 3
  { from: 'ws1', to: 'ws4', tone: 'amber', note: 'E & divergensi leeway (Datum) → WS 4' },
  { from: 'ws4', to: 'ws3', tone: 'amber', note: 'Luas trapesium WS 4 → WS 3 (darat)' },
  { from: 'ws1', to: 'ws3', tone: 'amber', note: 'Ao (WS 1) → WS 3 (darat)' },
  // Alokasi Aset per domain: S (sweep width) WS 2/8 + Ao
  { from: 'ws2', to: 'asset-allocation-udara', tone: 'violet', note: 'S (WS 2) → sweep width aset udara' },
  { from: 'ws8', to: 'asset-allocation-laut', tone: 'violet', note: 'S (WS 8) → sweep width aset laut' },
  { from: 'ws1', to: 'asset-allocation-udara', tone: 'violet', note: 'Ao (WS 1) → target alokasi aset udara' },
  { from: 'ws1', to: 'asset-allocation-laut', tone: 'violet', note: 'Ao (WS 1) → target alokasi aset laut' },
  // Pola & Rute: orientasi dari bearing LKP→Datum + EST aset
  { from: 'ws1', to: 'search-pattern', tone: 'emerald', note: 'Bearing LKP→Datum → orientasi pola pencarian' },
  { from: 'asset-allocation-udara', to: 'search-pattern', tone: 'emerald', note: 'EST & S aset udara → rencana pencarian' },
  { from: 'asset-allocation-laut', to: 'search-pattern', tone: 'emerald', note: 'EST & S aset laut → rencana pencarian' },
  // Dokumen komando: hasil rencana → briefing/de-briefing → RENOPS per domain
  { from: 'search-pattern', to: 'briefing-debrief', tone: 'emerald', note: 'Rencana pencarian → Briefing & De-briefing' },
  { from: 'ws1', to: 'briefing-debrief', tone: 'emerald', note: 'Hasil Datum WS 1 → Briefing & De-briefing' },
  { from: 'briefing-debrief', to: 'renops-udara', tone: 'rose', note: 'Bank dokumen → RENOPS Udara' },
  { from: 'briefing-debrief', to: 'renops-laut', tone: 'rose', note: 'Bank dokumen → RENOPS Laut' },
  { from: 'briefing-debrief', to: 'renops-darat', tone: 'rose', note: 'Bank dokumen → RENOPS Darat' },
];

// === Lembar worksheet per-SRU (WS 2/3/8): 1 alut/SRU = 1 lembar ===

/** Normalisasi lembar worksheet yang dimuat dari kasus tersimpan (validasi bentuk).
 *  Kasus lama (satu objek ws2/ws3/ws8) dimigrasi menjadi satu lembar default. */
function normalizeLoadedSheets<T>(value: unknown, legacy: T | undefined): Array<WorksheetSheet<T>> {
  const raw = Array.isArray(value) ? value : [];
  const sheets = raw
    .filter((entry): entry is WorksheetSheet<T> =>
      !!entry && typeof entry === 'object'
      && typeof (entry as WorksheetSheet<T>).key === 'string'
      && typeof (entry as WorksheetSheet<T>).data === 'object' && (entry as WorksheetSheet<T>).data !== null)
    .map((entry) => ({
      key: entry.key,
      label: typeof entry.label === 'string' && entry.label.trim() !== '' ? entry.label : 'SRU',
      assetId: typeof entry.assetId === 'string' ? entry.assetId : null,
      data: entry.data ?? ({} as T),
    }));
  if (sheets.length > 0) return sheets;
  return [{ key: 'default', label: 'SRU 1', assetId: null, data: (legacy ?? {}) as T }];
}

/** id pilihan Search object (kartu AI / WS2/WS3/WS8) → label terbaca untuk
 *  header worksheet ADW (mis. 'raft6' → 'Raft 6 person'); nilai bebas lolos. */
function searchObjectLabel(value: string): string {
  const id = value.trim().toLowerCase();
  return (
    W2_TARGET_OPTIONS.find((option) => option.id === id)?.label ??
    LAND_SEARCH_TARGETS.find((option) => option.id === id)?.label ??
    W8_TARGET_OPTIONS.find((option) => option.id === id)?.label ??
    value.trim()
  );
}

/** Lembar baru: label dari nama aset bila terikat ke SRU, atau "SRU n" bila bebas. */
function appendWorksheetSheet<T>(prev: Array<WorksheetSheet<T>>, assetId: string | undefined, assets: SruAssetInput[]): Array<WorksheetSheet<T>> {
  const asset = assetId ? assets.find((a) => a.id === assetId) : undefined;
  const label = asset?.name?.trim() || `SRU ${prev.length + 1}`;
  return [...prev, {
    key: `sheet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label,
    assetId: asset?.id ?? null,
    data: {} as T,
  }];
}
const SEARCH_PATTERN_COLORS: Record<SearchPatternType, string> = {
  PS: '#9a3412',
  CS: '#c026d3',
  SS: '#0d9488',
  VS: '#65a30d',
  TS: '#475569',
};
const SEARCH_CONNECTOR_COLOR = '#a16207';

export default function Home() {
  // Profil metode aktif (TAHAP 4: toggle AusSAR/IAMSAR di header; pilihan
  // dipersist di localStorage `sar.activeProfile` dan divalidasi di modul).
  // Render pertama (server & klien) SELALU membaca profil default 'aussar'
  // agar deterministik — pilihan tersimpan diterapkan setelah mount lewat
  // initializeActiveProfile(); `profileVersion` memicu render ulang setelah
  // profil di variabel modul berganti (profil dihitung ulang tiap render).
  const activeProfile = getActiveProfile();
  const [profileVersion, setProfileVersion] = useState(0);
  const [mcOpen, setMcOpen] = useState(false); // MONTE CARLO — mode layar penuh terpisah
  useEffect(() => {
    initializeActiveProfile();
    setProfileVersion((v) => v + 1);
  }, []);
  // handleProfileSwitch didefinisikan di bawah (setelah resetWorkspaceState):
  // toggle profil = pemisahan total antar profil — SELURUH hasil worksheet &
  // penggambaran peta profil sebelumnya di-reset (permintaan pemilik: peta
  // tidak membawa gambar dari profil lain).
  // Layar penuh kartu Peta Laut & Alokasi Vektor (kolom kanan).
  const { ref: petaLautFsRef, isFullscreen: petaLautFullscreen, toggle: togglePetaLautFullscreen } = useFullscreen<HTMLDivElement>();

  // Footer stempel SEMUA hasil print: "SAR Calculator App - <tanggal jam>".
  // beforeprint memperbarui waktu tiap pencetakan (mencakup jalur window.print
  // langsung: dokumen, peta A3, studio peta scan; jalur lain dicover eksplisit).
  useEffect(() => installPrintFooterListener(), []);
  // AWA & ASW states
  // Data AWA yang di-report worksheet saat tab AWA aktif (authoritative saat user mengedit).
  const [awaWorksheet, setAwaWorksheet] = useState<AWAData>({ aswDirFrom: 0, aswSpeed: 0, isValid: false });
  const [aswLive, setAswLive] = useState<ASWData>({
    aswDirFrom: 0,
    aswSpeed: 0,
    aswErr: 0,
    aswdve: 0,
    totalHours: 0,
    distressTime: '',
  });

  const [aswState, setAswState] = useState<{
    observations: ASWObservation[];
    aswErr: number;
    distressTime?: string;
    datumTime?: string;
    obsIntervalMode?: '6h' | '3h';
    caseTitle?: string;
    caseNumber?: string;
    plannerName?: string;
    date?: string;
    datumNumber?: string;
  }>({ observations: [], aswErr: 0 });
  const [datumState, setDatumState] = useState<DatumInitialState | null>(null);
  const [searchState, setSearchState] = useState<SearchPlanInitialState | null>(null);
  /** Draf edit manual worksheet ADW — dipertahankan antar remount tab agar hitungan tidak hilang. */
  const [aeroDraft, setAeroDraft] = useState<AeroDriftInitialState | null>(null);

  const [loadedInitialState, setLoadedInitialState] = useState<{
    awa?: AWAInitialState;
    aero?: AeroDriftInitialState;
    asw?: ASWInitialState;
    datum?: DatumInitialState;
    search?: SearchPlanInitialState;
    ws2?: Worksheet2InitialState;
    ws8?: Worksheet8InitialState;
    ws3?: Worksheet3InitialState;
    lkp?: LatLng;
  } | null>(null);

  /** Input worksheet ADW (header lembar + B.1/B.2/B.4) — draf live atau kasus termuat. */
  const aeroInputs = aeroDraft ?? loadedInitialState?.aero ?? null;

  // === Ringkasan ASW EFEKTIF (saling berkesinambungan antar worksheet) ===
  // TabsContent meng-unmount tab non-aktif: bila tab ASW belum pernah dibuka
  // setelah load kasus / apply AI, `aswLive` (hasil onDataChange worksheet)
  // masih nol dan Datum WS 1 menghitung arus angin dari angin 0 — salah.
  // Ringkasan ASW murni turunan observasi (computeASW, satu sumber rumus dengan
  // worksheet), jadi hitung ulang di level page dari mirror aswState yang
  // di-seed saat load kasus / apply AI dan diperbarui live oleh worksheet.
  // Hasilnya: perubahan observasi angin di ASW langsung mengalir ke Datum WS 1,
  // panduan pencarian, peta, dan panel cuaca tanpa harus membuka tab ASW.
  const asw = useMemo<ASWData>(() => {
    const obs = aswState.observations;
    if (obs.length === 0) return aswLive;
    const err = aswState.aswErr || aswLive.aswErr;
    const summary = computeASW(obs);
    return {
      aswDirFrom: summary.aswDirFrom,
      aswSpeed: Number(summary.aswSpeed.toFixed(2)),
      aswErr: err,
      aswdve: Number((err * 0.08).toFixed(2)),
      totalHours: summary.totalHours,
      distressTime: aswState.distressTime || aswLive.distressTime,
    };
  }, [aswLive, aswState]);


  // Marine Datum & Search results
  const [datumData, setDatumData] = useState<DatumData | null>(null);
  const [datumResults, setDatumResults] = useState<DatumResults | null>(null);
  /** Hasil internal DatumWorksheet untuk tampilan kartu Datum di luar worksheet. */
  const [datumDisplay, setDatumDisplay] = useState<DatumResults | null>(null);
  const [searchResults, setSearchResults] = useState<SearchPlanResults | null>(null);
  const [, setWorksheet1Ao] = useState(0);
  const [worksheet1Fs, setWorksheet1Fs] = useState(1.1);
  // Search plan (A/B/C) bersama satu kasus — sinkron antar worksheet AWA/ADW/ASW.
  // Default 'A' (pencarian pertama) sesuai konvensi worksheet Basarnas.
  const [searchPlanCase, setSearchPlanCase] = useState<'A' | 'B' | 'C'>('A');
  // Search number kasus (Figure I-12, 1..5) — sinkron antar WS 1 (fs)/WS 2/WS 3/WS 8:
  // mengubah fs di WS 1 mengubah urutan pencarian di lembar lain, dan sebaliknya.
  const [caseSearchNumber, setCaseSearchNumber] = useState<SearchNumber>(1);
  // Mirror pengukuran peta dari Worksheet 1 (jarak L/R terukur + persen de).
  // Dilaporkan Worksheet1 selagi tabnya terpasang; null saat unmount — nilai
  // lokal Worksheet 1 memang hilang dan kembali dihitung analitik.
  const [ws1Measured, setWs1Measured] = useState<Ws1Measured | null>(null);
  // === Lembar worksheet per-SRU (WS 2/3/8): 1 alut/SRU = 1 lembar.
  // Kasus dengan 1 fixed wing + 1 helikopter → Worksheet 2 berisi 2 lembar. ===
  const [ws2Sheets, setWs2Sheets] = useState<Array<WorksheetSheet<Worksheet2InitialState>>>([]);
  const [ws3Sheets, setWs3Sheets] = useState<Array<WorksheetSheet<Worksheet3InitialState>>>([]);
  const [ws8Sheets, setWs8Sheets] = useState<Array<WorksheetSheet<Worksheet8InitialState>>>([]);
  const [activeWs2Key, setActiveWs2Key] = useState('');
  const [activeWs3Key, setActiveWs3Key] = useState('');
  const [activeWs8Key, setActiveWs8Key] = useState('');
  // Track spacing hasil tiap lembar, dikunci ke key lembar pemiliknya.
  const [ws2TrackSpacings, setWs2TrackSpacings] = useState<Record<string, { platform: 'fixed-wing' | 'helicopter' | null; spacingNm: number; selection: string }>>({});
  const [ws3TrackSpacings, setWs3TrackSpacings] = useState<Record<string, { platform: 'fixed-wing' | 'helicopter' | null; heights: readonly number[]; spacingByHeight: Array<number | null> }>>({});
  const [ws8TrackSpacings, setWs8TrackSpacings] = useState<Record<string, { spacingNm: number; selection: string }>>({});
  // Latest-ref mirror lembar WS 2/3/8 untuk apply re-entrant. AI dapat mengirim
  // BEBERAPA langkah ws2/ws3/ws8 (satu langkah per SRU) yang diterapkan
  // BERURUTAN dalam satu tick — baik tombol "Terapkan" maupun tool-call chat.
  // State closure `ws2Sheets` masih stale pada panggilan kedua, sehingga lembar
  // SRU kedua MENIMPA lembar SRU pertama (bug: kasus 2 SRU udara mis. HR-3604 +
  // PK-ELS hanya menampilkan 1 lembar WS 2). Handler apply membaca ref ini —
  // diperbarui sinkron oleh panggilan sebelumnya dalam batch yang sama (di
  // handler) dan oleh effect di bawah setiap commit (tambah/hapus lembar UI,
  // open case, reset) — untuk memutuskan: perbarui lembar ada / pakai
  // placeholder / tambah lembar baru.
  const ws2SheetsRef = useRef(ws2Sheets);
  const ws3SheetsRef = useRef(ws3Sheets);
  const ws8SheetsRef = useRef(ws8Sheets);
  useEffect(() => {
    ws2SheetsRef.current = ws2Sheets;
    ws3SheetsRef.current = ws3Sheets;
    ws8SheetsRef.current = ws8Sheets;
  });

  // Controlled LKP
  const [lkp, setLkp] = useState<LatLng>({ lat: 0, lng: 0 });
  const [isLkpSet, setIsLkpSet] = useState(false);

  // SATU SUMBER gambar peta untuk rantai Worksheet 1: hitung rantai Panduan
  // langsung dari state halaman — SELALU segar, dari tab mana pun. Sebelumnya
  // ws1Map = ws1Derived ?? ws1Computed: ws1Derived hanya diperbarui selagi tab
  // WS 1 terpasang lalu MBEKU setelah tab ditutup (Radix unmount), sehingga
  // perubahan Fs dari tool AI (setWorksheet1Fs) maupun data ASW/Datum yang
  // baru tidak pernah menggambar ulang lingkaran R & kotak Ao di peta laut.
  const ws1Computed = useMemo<Ws1Derived>(() => {
    const hours = asw.totalHours && asw.totalHours > 0 ? asw.totalHours : (datumData?.driftInterval ?? 0);
    const r = computeDatumWs1({
      lkp,
      hours,
      seaCurrentDir: datumData?.seaCurrent.dir ?? 0,
      seaCurrentSpeed: datumData?.seaCurrent.mag ?? 0,
      windFrom: asw.aswSpeed > 0 ? asw.aswDirFrom : 0,
      windSpeed: asw.aswSpeed,
      leewayRate: datumResults?.lw?.objectType?.leewayRate ?? 0,
      leewayModifier: datumResults?.lw?.objectType?.leewayModifier ?? 0,
      leewayDivergenceDeg: datumResults?.lw?.divergenceAngle ?? 0,
      x: datumResults?.X ?? 0,
      y: datumResults?.Y ?? 0,
      fs: worksheet1Fs > 0 ? worksheet1Fs : undefined,
      searchNumber: 1,
      useWindCurrent: datumData?.useWindCurrent !== false,
    });
    // Override hasil ukur peta — logika identik Worksheet 1 (§4.7.61): bila
    // jarak terukur diisi di Worksheet 1, de(L)/de(R)/L–R mengikuti ukuran itu.
    const numericOverride = (value: string | undefined, fallback: number) =>
      value !== undefined && value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0
        ? Number(value)
        : fallback;
    const distL = numericOverride(ws1Measured?.left, r.dL);
    const distR = numericOverride(ws1Measured?.right, r.dR);
    const distLR = numericOverride(ws1Measured?.leftRight, r.LR);
    const dePercent = ws1Measured?.driftErrorPercent ?? WS1_DEFAULT_DRIFT_ERROR_PERCENT;
    const deL = distL * dePercent / 100;
    const deR = distR * dePercent / 100;
    const De = (deL + deR + distLR) / 2;
    const { E, R: RUp, Ao } = computeWs1SearchArea({
      De,
      X: datumResults?.X ?? 0,
      Y: datumResults?.Y ?? 0,
      fs: worksheet1Fs,
    });
    const useWindCurrent = datumData?.useWindCurrent !== false;
    // Field pendukung overlay Worksheet 1 cetak (baris reciprocal / WC / leeway).
    const windRecip = asw.aswSpeed > 0 ? (asw.aswDirFrom + 180) % 360 : 0;
    const wcSpeedEff = useWindCurrent ? (datumResults?.wc?.wcDrift ?? r.wcSpeed) : 0;
    const wcDirEff = datumResults?.wc?.wcSet ?? r.wcVector.dir;
    const lwMult = datumResults?.lw?.objectType?.leewayRate ?? 0;
    const lwMod = datumResults?.lw?.objectType?.leewayModifier ?? 0;
    const lwDivAngle = datumResults?.lw?.divergenceAngle ?? 0;
    const lwProduct = lwMult * (asw.aswSpeed || 0);
    const extraWarnings: string[] = [];
    if (hours <= 0) {
      extraWarnings.push('Hours of drift (a) = 0 — isi Total Hours (D) di worksheet ASW atau Drift Interval di Worksheet Datum.');
    }
    if (useWindCurrent && asw.aswSpeed > 0 && r.wcSpeed === 0) {
      extraWarnings.push('Arus angin (WC) = 0 — cek worksheet ASW.');
    }
    return {
      P1: r.P1,
      P2: r.P2,
      L: r.L,
      R: r.R,
      datumB: r.datumB,
      bearingAB: r.bearingAB,
      distanceAB: r.distanceAB,
      dL: r.dL,
      dR: r.dR,
      LR: r.LR,
      deL,
      deR,
      De,
      E,
      fs: worksheet1Fs,
      RUp,
      areaCircleNM2: Math.PI * RUp * RUp,
      areaSquareNM2: Ao,
      hours,
      datumDtg: ws1DatumDtgUtc(asw.distressTime, hours),
      useWindCurrent,
      lwClampedToZero: r.lwClampedToZero,
      seaVectorDir: r.seaVector.dir,
      windRecip,
      wcSpeedEff,
      wcDirEff,
      lwMult,
      lwMod,
      lwDivAngle,
      lwProduct,
      lwSpeedEff: r.lwSpeed,
      warnings: [...r.warnings.filter((w) => !w.startsWith('Jika lingkaran radius')), ...extraWarnings],
      assumptions: r.assumptions,
    };
  }, [lkp, asw, datumData, datumResults, worksheet1Fs, ws1Measured]);
  const ws1Map: Ws1Derived = ws1Computed;
  const [pickMode, setPickMode] = useState<boolean>(false);
  const [pickSruMode, setPickSruMode] = useState<boolean>(false);
  /** Sumber peta laut kartu kanan: digital (Leaflet) atau hasil scan unggahan. */
  const [seaMapMode, setSeaMapMode] = useState<'digital' | 'scan'>('digital');
  const [mainMapToolMode, setMainMapToolMode] = useState<'pan' | 'drop' | 'measure'>('pan');
  const [mainMapDroppedPoints, setMainMapDroppedPoints] = useState<Array<{ id: string; position: LatLng }>>([]);
  const [selectedMainMapPointId, setSelectedMainMapPointId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>('all-worksheets');
  // Deep-link pengujian/deep-link cetak: ?printTarget=...&printTab=ups
  // (di useEffect agar SSR & render pertama klien identik — bebas hydration mismatch)
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('printTab');
    if (requested) setActiveTab(requested);
  }, []);
  const [tabClearVersions, setTabClearVersions] = useState<Record<string, number>>({});
  const [isPrintA3Open, setIsPrintA3Open] = useState<boolean>(false);
  const [isAusSarManualOpen, setIsAusSarManualOpen] = useState<boolean>(false);
  /** Dialog Referensi IAMSAR (Vol I–III R2) — dibuka dari tombol Manual saat
   *  profil IAMSAR aktif (langkah 4 checklist §8). */
  const [isIamsarManualOpen, setIsIamsarManualOpen] = useState<boolean>(false);
  /** Dokumen yang ditampilkan saat dialog Manual SAR AUS dibuka dari rujukan
   *  worksheet (mis. Table I-1/I-2 leeway di Worksheet 1 → 'appendix-i'). */
  const [ausSarManualInitialDoc, setAusSarManualInitialDoc] = useState<string | undefined>(undefined);
  /** Verifikasi nilai: klik nilai worksheet yang bersumber dari tabel appendix
   *  → dialog Manual terbuka pada tabel dirujuk (sel blinking) + override nilai. */
  const [tableRefRequest, setTableRefRequest] = useState<TableRefRequest | null>(null);
  const openTableRef = useCallback((req: TableRefRequest) => {
    setTableRefRequest(req);
    setAusSarManualInitialDoc(req.docId);
    setIsAusSarManualOpen(true);
  }, []);
  /** Perintah perubahan seleksi Worksheet Datum dari klik rujukan tabel pada
   *  Worksheet 1 (kategori leeway Table I-1/I-2, x & y Table J-1/J-2).
   *  Diteruskan ke DatumWorksheet via prop externalSelection (ts monoton). */
  const [datumSelectionCmd, setDatumSelectionCmd] = useState<{ ts: number; leewayObjectId?: string; X?: number; Y?: number } | null>(null);
  /** Kategori leeway yang DIPILIH USER secara EKSPLISIT — kartu pemilihan object
   *  chat AI (Fase E, tombol "Konfirmasi & Terapkan"), klik baris Table I-1/I-2
   *  (Worksheet 1 / dialog Appendix / dropdown Worksheet Datum).
   *  Dipakai handleApplyDatum agar tebakan `leewayObjectId` milik model yang
   *  selalu terbawa di payload kasus ekstraksi (field wajib tool set_datum_case)
   *  TIDAK menimpa pilihan user — akar masalah "Search target (description) WS 1
   *  tidak sesuai pilihan di chat AI". */
  const leewayUserPickRef = useRef<{ id: string; ts: number } | null>(null);
  const markLeewayUserPick = useCallback((id: string) => {
    leewayUserPickRef.current = { id, ts: Date.now() };
  }, []);
  /** Search object yang DIPILIH USER secara EKSPLISIT — kartu konfirmasi object
   *  chat AI (pilihan WS2/WS3/WS8 & kategori leeway Tabel I-1/I-2) atau suntingan
   *  manual kotak "Search object" header ADW. Dipakai handleApplyAeroDrift &
   *  apply set_fields 'aero' agar nilai derivasi soal milik model (mis.
   *  "Cessna 208 Caravan PK-TAL" dari craftType+callsign) TIDAK menimpa pilihan
   *  kartu — akar masalah "Search object ADW tidak sesuai pilihan kartu AI". */
  const objectPickRef = useRef<{ label: string; ts: number } | null>(null);
  const markObjectPick = useCallback((label: string) => {
    const trimmed = label.trim();
    if (!trimmed) return;
    objectPickRef.current = { label: trimmed, ts: Date.now() };
  }, []);
  /** Samakan pilihan Search object (kartu AI / pilihan object leeway) ke
   *  worksheet ADW: catat sebagai pilihan eksplisit (anti-timpa) + tulis ke
   *  mirror draf ADW dan initialState halaman sekaligus. */
  const syncAeroSearchObject = useCallback((objectLabel: string) => {
    const trimmed = objectLabel.trim();
    if (!trimmed) return;
    markObjectPick(trimmed);
    setAeroDraft((prev) => ({ ...(prev ?? {}), searchObject: trimmed }));
    setLoadedInitialState((prev) => ({
      ...prev,
      aero: { ...(prev?.aero ?? {}), searchObject: trimmed },
    }));
  }, [markObjectPick]);
  /** Pilihan eksplisit menang atas derivasi model: bila user sudah memilih
   *  object (kartu konfirmasi / suntingan manual) dan payload AI membawa nilai
   *  BERBEDA, pakai pilihan user. Nilai AI identik / payload tanpa searchObject
   *  lolos tanpa diubah. */
  const resolveAeroSearchObject = useCallback((payloadObject: unknown): string | undefined => {
    const pick = objectPickRef.current?.label;
    if (typeof payloadObject !== 'string' || payloadObject.trim() === '' || payloadObject.trim() === pick) {
      return typeof payloadObject === 'string' ? payloadObject : undefined;
    }
    return pick ?? payloadObject;
  }, []);
  const handleAusSarManualOpenChange = useCallback((open: boolean) => {
    setIsAusSarManualOpen(open);
    if (!open) setTableRefRequest(null);
  }, []);
  const [isAiChatOpen, setIsAiChatOpen] = useState<boolean>(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState<boolean>(false);
  // Pintasan worksheet → AI asisten (profil IAMSAR): tombol "Isi via AI (soal
  // kasus)" di toolbar form asli men-dispatch event; listener di sini membuka
  // panel chat AI (dekopling — tanpa prop drilling ke semua tab).
  useEffect(() => {
    const open = () => setIsAiChatOpen(true);
    window.addEventListener('sar:open-ai-assistant', open);
    return () => window.removeEventListener('sar:open-ai-assistant', open);
  }, []);
  // Link antar-worksheet profil IAMSAR (IamsarTabLink): keterangan "isi di
  // worksheet X" pada peringatan/panel membawa operator ke tab tujuan —
  // event detail.tab → setActiveTab (dekopling, pola sama di atas).
  useEffect(() => {
    const goto = (e: Event) => {
      const tab = (e as CustomEvent<{ tab?: string }>).detail?.tab;
      if (typeof tab === 'string' && tab) setActiveTab(tab);
    };
    window.addEventListener('sar:iamsar-goto-tab', goto);
    return () => window.removeEventListener('sar:iamsar-goto-tab', goto);
  }, []);

  // Role + nama pengguna portal (dari cookie sesi, via /api/auth/me)
  const [userRole, setUserRole] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [userAvatar, setUserAvatar] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setUserRole(d?.r ?? null);
        setUserName(d?.name ?? d?.u ?? null);
        setUserAvatar(d?.avatarUrl ?? null);
      })
      .catch(() => setUserRole(null));
  }, []);
  // Footer print memakai nama akun yang login (Printed by: ...).
  useEffect(() => setPrintFooterUser(userName), [userName]);
  // Tanggal worksheet diisi — stabil per sesi halaman.
  const wsFillDate = useMemo(() => worksheetFilledDate(), []);
  const [aiInterceptInput, setAiInterceptInput] = useState<InterceptInput | null>(null);
  const [interceptCaseVersion, setInterceptCaseVersion] = useState(0);

  // Aeronautical Drift State & auto-sync to LKP
  const [aeroResults, setAeroResults] = useState<AeroDriftResult | null>(null);
  const [adwSyncLkp, setAdwSyncLkp] = useState<boolean>(true);
  // Waktu distress turunan ADW (A.1 + B.7, format Basarnas) — otomatis mengisi
  // Distress Time worksheet ASW (aturan workflow: distress ASW = ADW A.1 + B.7).
  const [adwDerivedDistressTime, setAdwDerivedDistressTime] = useState<string | null>(null);
  // Bila true: saat hasil ADW valid, otomatis pindah ke tab UPS untuk melihat hasil gambaran.
  const [focusUpsOnAeroValid, setFocusUpsOnAeroValid] = useState<boolean>(false);

  // SRU Asset Allocation State (Multi-Asset Fleet)
  const [assets, setAssets] = useState<SruAssetInput[]>([]);

  // Aset dikelompokkan per domain untuk tab Alokasi Aset Udara/Laut/Darat.
  // Daftar aset TETAP SATU sumber (state `assets`) — tab domain hanya menyaring;
  // perubahan pada tab domain digabung kembali ke daftar utama per domain.
  const assetsByDomain = useMemo(() => ({
    udara: assets.filter((a) => assetDomain(a.type) === 'udara'),
    laut: assets.filter((a) => assetDomain(a.type) === 'laut'),
    darat: assets.filter((a) => assetDomain(a.type) === 'darat'),
  }), [assets]);
  const handleDomainAssetsChange = useCallback((domain: SarDomain, updated: SruAssetInput[]) => {
    setAssets((prev) => [...prev.filter((a) => assetDomain(a.type) !== domain), ...updated]);
  }, []);

  // === Worksheet Asli Alokasi Aset (EST udara/laut): 1 lembar = 1 SRU. ===
  // Lembar dipilih dari daftar aset domain; lembar baru = SRU tambahan.
  const [estAirAssetId, setEstAirAssetId] = useState<string>('');
  const [estMarAssetId, setEstMarAssetId] = useState<string>('');
  const estAirAsset = assetsByDomain.udara.find((a) => a.id === estAirAssetId) ?? assetsByDomain.udara[0];
  const estMarAsset = assetsByDomain.laut.find((a) => a.id === estMarAssetId) ?? assetsByDomain.laut[0];
  /** Tambah lembar SRU baru pada lembar asli alokasi aset — membuat aset baru
   *  pada daftar domain (nama sementara, lengkapi di worksheet interaktif). */
  const addEstDomainAsset = useCallback((domain: 'udara' | 'laut') => {
    const list = domain === 'udara' ? assetsByDomain.udara : assetsByDomain.laut;
    const newAsset: SruAssetInput = {
      id: `sru-${Date.now()}`,
      name: `SRU ${list.length + 1}`,
      type: domain === 'udara' ? 'helicopter' : 'rescue-vessel',
      homeBaseName: '-',
      homeBasePos: lkp,
      transitSpeedKts: 0,
      searchSpeedKts: 0,
      enduranceHours: 0,
      sweepWidthNm: 0,
    };
    handleDomainAssetsChange(domain, [...list, newAsset]);
    if (domain === 'udara') setEstAirAssetId(newAsset.id);
    else setEstMarAssetId(newAsset.id);
  }, [assetsByDomain, handleDomainAssetsChange, lkp]);

  // Primary SRU for quick controls
  const primarySru = assets[0] || {
    name: '-',
    homeBasePos: { lat: 0, lng: 0 },
    transitSpeedKts: 0,
  };

  // Search Pattern Settings
  const [patternType, setPatternType] = useState<SearchPatternType>('PS');
  const [patternAssetId, setPatternAssetId] = useState('');
  const [patternTurn, setPatternTurn] = useState<'right' | 'left'>('right');
  const [tsReturn, setTsReturn] = useState<boolean>(false);
  const [patternOrientationText, setPatternOrientationText] = useState('');
  const [patternEnvironment, setPatternEnvironment] = useState<'' | 'water' | 'land'>('');
  const [patternWorksheetSource, setPatternWorksheetSource] = useState<'' | 'ws2' | 'ws3' | 'ws8'>('');
  const [patternLandHeight, setPatternLandHeight] = useState<number | null>(null);
  const [lkpOnLand, setLkpOnLand] = useState<boolean | null>(null);
  const [sectorAngleText, setSectorAngleText] = useState('');
  const [sectorLegLengthText, setSectorLegLengthText] = useState('');
  const [sectorLegCountText, setSectorLegCountText] = useState('');
  const [trackLineLengthText, setTrackLineLengthText] = useState('');
  const [tsReturnOffsetText, setTsReturnOffsetText] = useState('');

  // Multi-Unit Search Pattern (AusSAR §5.4.19–5.4.26 / §5.5.44–5.5.46):
  // mode formasi, peran kapal (search vs rescue-only), SRU acuan OSC, dan
  // roster SRU yang dinonaktifkan operator. '' = mode tunggal (pola lama).
  const [multiPatternMode, setMultiPatternMode] = useState<'' | MultiUnitPatternMode>('');
  const [multiSruRoles, setMultiSruRoles] = useState<Record<string, 'search' | 'rescue-only'>>({});
  const [multiOscAssetId, setMultiOscAssetId] = useState('');
  const [multiSruDisabled, setMultiSruDisabled] = useState<Record<string, boolean>>({});

  // Raw state snapshots for saving cases
  const [awaObservations, setAwaObservations] = useState<AWAObservation[]>([]);
  const [awaContext, setAwaContext] = useState<Pick<AWAInitialState, 'distressAltFt' | 'forecastSource' | 'forecastValidTime' | 'plannerName' | 'date'> & {
    caseTitle?: string;
    caseNumber?: string;
    datumNumber?: string;
  }>({ distressAltFt: 0 });

  // AWA hasil perhitungan langsung dari observasi. TabsContent meng-unmount tab non-aktif,
  // jadi pada alur AI beruntun (AWA → ADW → UPS) worksheet AWA bisa tidak sempat dirender;
  // dengan perhitungan di level page, angin AWA tetap mengalir ke ADW tanpa harus membuka tab AWA.
  const awaComputed = useMemo(() => {
    const summary = computeAWA(awaObservations, awaContext.distressAltFt ?? 0);
    return {
      aswDirFrom: summary.isValid ? summary.awaDirFrom : 0,
      aswSpeed: summary.isValid ? summary.awaSpeed : 0,
      vectorSumKts: summary.vectorSumKts,
      totalAltLossKft: summary.totalAltLossKft,
      directionDefined: summary.directionDefined,
      isValid: summary.isValid,
      rows: summary.rows,
    } satisfies AWAData;
  }, [awaObservations, awaContext.distressAltFt]);
  const awa = awaWorksheet.isValid ? awaWorksheet : awaComputed;
  const [caseVersion, setCaseVersion] = useState<number>(0);

  // === Persistence input manual worksheet (save case lengkap + recalculate) ===
  // Setiap worksheet melaporkan input-nya ke halaman via onStateChange; nilai
  // TERAKHIR dipulihkan sebagai initialState saat remount (pindah tab, bump
  // caseVersion, load kasus) sehingga editan manual tidak pernah hilang dan
  // worksheet terkait selalu menghitung ulang dari nilai terbaru.
  const [ws4State, setWs4State] = useState<Worksheet4InitialState | null>(null);
  // Intercept & RENOPS BER-DOMAIN (udara/laut/darat): setiap domain punya
  // instansi worksheet + state mandiri. Briefing & De-briefing tetap satu
  // dokumen komando bersama (tanpa kelompok) sesuai alur perban.
  const [interceptStates, setInterceptStates] = useState<Record<SarDomain, InterceptInput | null>>(() => emptyDomainRecord(null));
  const [briefingState, setBriefingState] = useState<Record<string, string> | null>(null);
  const [renopsStates, setRenopsStates] = useState<Record<SarDomain, Record<string, string> | null>>(() => emptyDomainRecord(null));

  // Handler onStateChange yang STABIL per domain — InterceptWorksheet dan
  // RenopsForm memanggil onStateChange di dalam useEffect yang bergantung pada
  // referensi handler; handler inline yang dibuat ulang tiap render akan
  // memicu loop set-state → render tanpa henti.
  const interceptChangeHandlers = useMemo(() => ({
    udara: (input: InterceptInput) => setInterceptStates((prev) => ({ ...prev, udara: input })),
    laut: (input: InterceptInput) => setInterceptStates((prev) => ({ ...prev, laut: input })),
    darat: (input: InterceptInput) => setInterceptStates((prev) => ({ ...prev, darat: input })),
  }), []);
  const renopsChangeHandlers = useMemo(() => ({
    udara: (data: Record<string, string>) => setRenopsStates((prev) => ({ ...prev, udara: data })),
    laut: (data: Record<string, string>) => setRenopsStates((prev) => ({ ...prev, laut: data })),
    darat: (data: Record<string, string>) => setRenopsStates((prev) => ({ ...prev, darat: data })),
  }), []);

  // === SAR Workflow Memory & Context Manager ===
  // Workspace aktif = SarCase yang dimuat/di-save (CaseManager) — bukan entitas baru.
  const [activeSarCase, setActiveSarCase] = useState<{ id: string; title: string } | null>(null);
  const [wsContextEntries, setWsContextEntries] = useState<ContextEntry[]>([]);

  // Overrides from WeatherPanel
  const [windOverride, setWindOverride] = useState<{ dirFrom: number; speed: number; hours: number; ts: number } | null>(null);
  const [seaCurrentOverride, setSeaCurrentOverride] = useState<{ dir: number; speed: number; ts: number } | null>(null);
  const [visibilityOverride, setVisibilityOverride] = useState<{ nm: number; ts: number } | null>(null);
  const [driftIntervalForWeather, setDriftIntervalForWeather] = useState<number>(6);

  // Auto-sync ADW landing pos to LKP when enabled
  useEffect(() => {
    if (aeroResults && adwSyncLkp) {
      const nextLkp = aeroResults.positionValid ? aeroResults.landingPos : aeroResults.incidentPos;
      setLkp((prev) => {
        if (
          Math.abs(prev.lat - nextLkp.lat) < 1e-6 &&
          Math.abs(prev.lng - nextLkp.lng) < 1e-6
        ) {
          return prev;
        }
        return nextLkp;
      });
    }
  }, [aeroResults, adwSyncLkp]);

  // Alur beruntun AWA → ADW → UPS: saat penghitungan ADW selesai (valid) dan permintaan
  // berasal dari AI, otomatis tampilkan tab UPS tempat hasil digambar.
  useEffect(() => {
    if (focusUpsOnAeroValid && aeroResults?.positionValid) {
      setFocusUpsOnAeroValid(false);
      setActiveTab('peta-ups');
    }
  }, [focusUpsOnAeroValid, aeroResults]);

  /** Build state for saving — snapshot LENGKAP seluruh worksheet bernilai:
   *  input manual tiap worksheet (AWA/ADW/ASW/WS1/Datum/Search/WS2/WS3/WS8/WS4/
   *  Intercept/Briefing/Renops), aset, pola pencarian, overrides cuaca. */
  const buildState = useCallback(() => {
    return {
      title: '',
      state: {
        awa: { observations: awaObservations, ...awaContext },
        // ASW digabung per-bidang: mirror (worksheet terpasang) menang bila
        // berisi, bagian kosong diisi data awal (AI/kasus) — waktu distress/
        // datum sebelumnya hilang karena hanya ada di state lokal worksheet.
        asw: mergeAswSnapshot(aswState, loadedInitialState?.asw),
        // PHASE 3: draf input Aero Drift (ADW) ikut disimpan agar rantai
        // penerbangan ditching tidak hilang saat kasus dimuat ulang
        // (hasil dihitung ulang dari draf saat tab ADW dibuka — pola yang
        // sama dengan observasi AWA/ASW). Fallback ke data awal AI/kasus
        // bila tab ADW belum pernah dibuka (mirror draf masih kosong).
        aero: aeroDraft ?? loadedInitialState?.aero ?? undefined,
        // Datum/Search: mirror tab terpasang menang; bila tab belum pernah
        // dibuka, pakai data awal (AI/kasus) agar tidak tersimpan kosong.
        datum: firstFilledSnapshot(datumState, loadedInitialState?.datum) ?? {},
        search: firstFilledSnapshot(searchState, loadedInitialState?.search) ?? {},
        // Worksheet 1: Fs, drift error %, jarak terukur peta (input manual).
        ws1: { fs: worksheet1Fs, measured: ws1Measured ?? undefined },
        lkp,
        assets,
        patternType,
        patternAssetId,
        patternTurn,
        tsReturn,
        patternOrientationText,
        patternEnvironment,
        patternWorksheetSource,
        patternLandHeight,
        multiPatternMode,
        multiSruRoles,
        multiOscAssetId,
        multiSruDisabled,
        sectorAngleText,
        sectorLegLengthText,
        sectorLegCountText,
        trackLineLengthText,
        tsReturnOffsetText,
        // Overrides cuaca (WeatherPanel) + interval drift — memengaruhi hitungan
        // Datum/Search, wajib ikut tersimpan agar kasus termuat identik.
        weather: {
          windOverride,
          seaCurrentOverride,
          visibilityOverride,
          driftIntervalHours: driftIntervalForWeather,
        },
        adwSyncLkp,
        // Lembar worksheet per-SRU (1 alut = 1 lembar): sheet.data kini selalu
        // segar dari mirror onStateChange (input manual ikut tersimpan) +
        // hasil track spacing per lembar.
        ws2Sheets,
        land: activeProfile.id === 'iamsar' ? loadIamsarFormStore().values : undefined,
        ws3Sheets,
        ws8Sheets,
        ws2TrackSpacings,
        ws3TrackSpacings,
        ws8TrackSpacings,
        // Worksheet mandiri & dokumen: input lengkap ikut disimpan.
        ws4: ws4State ?? undefined,
        // Intercept & RENOPS ber-domain. `intercept`/`renops` (domain udara)
        // dipertahankan untuk kompatibilitas pembaca lama (AI/ekspor);
        // snapshot baru menyimpan peta lengkap per domain.
        intercept: interceptStates.udara ?? (aiInterceptInput ?? undefined),
        interceptByDomain: interceptStates,
        briefing: briefingState ?? undefined,
        renops: renopsStates.udara ?? undefined,
        renopsByDomain: renopsStates,
      },
    };
  }, [awaObservations, awaContext, aswState, loadedInitialState, aeroDraft, datumState, searchState, worksheet1Fs, ws1Measured, lkp, assets, patternType, patternAssetId, patternTurn, tsReturn, patternOrientationText, patternEnvironment, patternWorksheetSource, patternLandHeight, multiPatternMode, multiSruRoles, multiOscAssetId, multiSruDisabled, sectorAngleText, sectorLegLengthText, sectorLegCountText, trackLineLengthText, tsReturnOffsetText, windOverride, seaCurrentOverride, visibilityOverride, driftIntervalForWeather, adwSyncLkp, ws2Sheets, ws3Sheets, ws8Sheets, ws2TrackSpacings, ws3TrackSpacings, ws8TrackSpacings, ws4State, interceptStates, aiInterceptInput, briefingState, renopsStates, activeProfile.id]);

  // PEMISAHAN PROFIL Save/Load Case: payload buildState sesuai profil aktif —
  // AusSAR = snapshot worksheet (buildState); IAMSAR = store form asli
  // App. K/L/M (values/overrides/snapshots) dengan marker profile. Kontrol
  // pada toggle profil; state AusSAR tidak pernah ikut dalam kasus IAMSAR.
  const buildCaseState = useCallback(() => {
    if (activeProfile.id === 'iamsar') {
      return {
        title: '',
        state: {
          profile: 'iamsar' as const,
          iamsarStore: loadIamsarFormStore(),
          // State pola & plotting (CSP/pola/S) ikut kasus — T13 Save/Load identik.
          iamsarPattern: readIamsarPatternPayload(),
        },
      };
    }
    return buildState();
  }, [activeProfile.id, buildState]);

  // Fase 2 AI Copilot: snapshot state untuk tool server-side (get_state /
  // run_pipeline / validate_plan). Stabil per perubahan state — identitas
  // objek hanya berubah bila salah satu dependensi buildState berubah.
  const aiStateSnapshot = useMemo(() => buildState().state, [buildState]);

  // === Fase 2: change-log + undo per-batch AI (keputusan no.9 & 10) ===
  // Setiap "Konfirmasi & Terapkan" = satu batch: capture state sebelum →
  // handler apply (satu mekanisme setter) → diff field terdaftar → POST
  // /api/ai/change-log (transaksi atomic di server) → tersedia untuk Undo.
  const buildStateRef = useRef(buildState);
  const activeCaseIdRef = useRef<string | null>(null);
  const pendingAiBatchRef = useRef<{ batchId: string; before: Record<string, unknown>; worksheets: string[]; at: number } | null>(null);
  const [aiBatches, setAiBatches] = useState<AiBatchInfo[]>([]);
  const aiBatchesRef = useRef<AiBatchInfo[]>([]);
  const [aiFilledWorksheets, setAiFilledWorksheets] = useState<Record<string, number>>({});
  const [aiBatchUiTick, setAiBatchUiTick] = useState(0);
  // Didefinisikan di bawah (setelah handleApplySetFields) — assignment latest-ref
  // dilakukan di sana agar tidak menyentuh konstanta sebelum dideklarasikan.
  const handleApplySetFieldsRef = useRef<(applied: SetFieldsApplied) => boolean>(() => false);
  // Latest-ref ditulis di effect (aturan react-hooks: ref tidak boleh diakses
  // saat render) — selalu segar sebelum effect/timer lain berjalan.
  useEffect(() => {
    buildStateRef.current = buildState;
    activeCaseIdRef.current = activeSarCase?.id ?? null;
    aiBatchesRef.current = aiBatches;
  });

  const handleAiBatchStart = useCallback(() => {
    pendingAiBatchRef.current = {
      batchId: `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      before: buildStateRef.current().state,
      worksheets: [],
      at: Date.now(),
    };
  }, []);

  const handleAiBatchEnd = useCallback((appliedWorksheets: string[], applied: boolean) => {
    const pending = pendingAiBatchRef.current;
    if (!pending) return;
    if (!applied || appliedWorksheets.length === 0) {
      pendingAiBatchRef.current = null;
      return;
    }
    pending.worksheets = appliedWorksheets;
    // Memicu effect flush SETELAH React commit update state dari handler apply
    // (diff butuh state pasca-apply; handler memakai setState asinkron).
    setAiBatchUiTick((tick) => tick + 1);
  }, []);

  // Flush batch AI: diff before/after per field terdaftar → simpan + badge.
  useEffect(() => {
    const pending = pendingAiBatchRef.current;
    if (!pending) return;
    const timer = setTimeout(() => {
      const captured = pendingAiBatchRef.current;
      pendingAiBatchRef.current = null;
      if (!captured) return;
      const after = buildStateRef.current().state;
      const rows = buildChangeRows(captured.before, after, captured.worksheets);
      if (rows.length === 0) return;
      const batchInfo: AiBatchInfo = {
        batchId: captured.batchId,
        at: captured.at,
        worksheets: [...new Set(rows.map((row) => row.worksheet))],
        changedCount: rows.length,
        rows,
      };
      setAiBatches((prev) => [batchInfo, ...prev].slice(0, 10));
      setAiFilledWorksheets((prev) => {
        const next = { ...prev };
        for (const worksheet of batchInfo.worksheets) next[worksheet] = (next[worksheet] ?? 0) + 1;
        return next;
      });
      // Audit di DB (keputusan no.9) — best-effort; undo sesi berjalan tetap
      // jalan dari memori bila DB tidak tersedia.
      void postChangeLogBatch({
        batchId: captured.batchId,
        caseId: activeCaseIdRef.current,
        source: 'ai-apply',
        rows,
      });
    }, 120);
    return () => clearTimeout(timer);
  }, [aiBatchUiTick]);

  /** Undo satu batch AI (keputusan no.10): hanya field yang nilai saat ini
   *  MASIH sama dengan valueAfter batch — perubahan manual setelah batch
   *  tidak pernah ditimpa. Restore lewat handleApplySetFields (satu mekanisme). */
  const handleUndoAiBatch = useCallback((batchId: string) => {
    const batch = aiBatchesRef.current.find((entry) => entry.batchId === batchId);
    if (!batch || batch.undone) return;
    const current = buildStateRef.current().state;
    const plan = planUndo(batch.rows, current);
    const skipped = plan.skippedManual.length + plan.skippedUnsupported.length;
    const restoredBatches = plan.ok ? undoRowsToSetFieldsValues(plan.undoable) : [];
    let restoredFields = 0;
    for (const entry of restoredBatches) {
      // planUndo menyingkirkan worksheet di luar registry set_fields (mis. ws1),
      // jadi cast di sini aman — hanya SetFieldsWorksheet yang tersisa.
      const ok = handleApplySetFieldsRef.current({
        worksheet: entry.worksheet as SetFieldsWorksheet,
        sruName: entry.sruName,
        values: entry.values,
      });
      if (ok) restoredFields += Object.keys(entry.values).length;
    }
    const undoBatchId = `undo-${batchId}`;
    setAiBatches((prev) => prev.map((entry) => (entry.batchId === batchId
      ? { ...entry, undone: { batchId: undoBatchId, undoneCount: restoredFields, skippedManual: skipped, at: Date.now() } }
      : entry)));
    if (restoredFields > 0) {
      setAiFilledWorksheets((prev) => {
        const next = { ...prev };
        for (const worksheet of batch.worksheets) {
          const remaining = (next[worksheet] ?? 1) - 1;
          if (remaining > 0) next[worksheet] = remaining;
          else delete next[worksheet];
        }
        return next;
      });
      void postChangeLogBatch({
        batchId: undoBatchId,
        caseId: activeCaseIdRef.current,
        source: 'undo',
        rows: invertRows(plan.undoable),
      });
      setCaseVersion((version) => version + 1);
    }
  }, []);

  // Fase 2 (keputusan no.9/10): badge "diisi AI" — chip kecil pada tab worksheet
  // yang baru diisi batch AI (bersih saat batch di-undo).
  const AI_BADGE_TAB_KEYS: Record<string, string[]> = {
    asw: ['asw'], awa: ['awa'], aero: ['aero'], ups: ['aero'], 'peta-ups': ['aero'],
    ws1: ['datum'], ws2: ['ws2'], ws8: ['ws8'], 'search-pattern': ['pattern'],
    ws3: ['ws3'], ws4: ['ws4'],
    // Tab varian domain: badge AI sama dengan worksheet sumbernya.
    'intercept-udara': ['intercept'], 'intercept-laut': ['intercept'], 'intercept-darat': ['intercept'],
    'asset-allocation-udara': ['assets'], 'asset-allocation-laut': ['assets'], 'asset-allocation-darat': ['assets'],
    'briefing-debrief': ['briefing'],
    'renops-udara': ['renops'], 'renops-laut': ['renops'], 'renops-darat': ['renops'],
  };
  const aiBadgeDot = (tabValue: string) => {
    const keys = AI_BADGE_TAB_KEYS[tabValue] ?? [];
    if (keys.length === 0 || !keys.some((key) => aiFilledWorksheets[key])) return null;
    return (
      <span
        className="inline-flex ml-1 px-1 py-0.5 rounded text-[9px] font-bold bg-sky-100 text-sky-700 border border-sky-300 print:hidden"
        title="Worksheet baru saja diisi oleh AI — buka panel AI Assistant untuk Undo per batch"
      >
        AI
      </span>
    );
  };

  /** Apply loaded state */
  const applyState = useCallback((state: Record<string, unknown>) => {
    const awa = (state.awa ?? {}) as AWAInitialState;
    const asw = (state.asw ?? {}) as ASWInitialState;
    // PHASE 3: pulihkan draf ADW (aero) — hasil dihitung ulang saat tab dibuka.
    const aeroLoaded = (state.aero ?? undefined) as AeroDriftInitialState | undefined;
    const datum = (state.datum ?? {}) as DatumInitialState;
    const search = (state.search ?? {}) as SearchPlanInitialState;
    const lkpLoaded = state.lkp as LatLng | undefined;
    const assetsLoaded = state.assets as SruAssetInput[] | undefined;
    if (state.patternType) setPatternType(state.patternType as SearchPatternType);
    if (typeof state.patternAssetId === 'string') setPatternAssetId(state.patternAssetId);
    if (typeof state.patternOrientationText === 'string') setPatternOrientationText(state.patternOrientationText);
    if (state.patternEnvironment === 'land' || state.patternEnvironment === 'water') setPatternEnvironment(state.patternEnvironment);
    if (state.patternWorksheetSource === 'ws2' || state.patternWorksheetSource === 'ws3' || state.patternWorksheetSource === 'ws8') setPatternWorksheetSource(state.patternWorksheetSource);
    if (typeof state.patternLandHeight === 'number') setPatternLandHeight(state.patternLandHeight);
    // Multi-unit pattern: mode formasi + peran kapal + OSC + roster nonaktif.
    if (state.multiPatternMode === 'parallel-multi' || state.multiPatternMode === 'creeping-multi'
      || state.multiPatternMode === 'coordinated-overlay' || state.multiPatternMode === 'emu-hop') {
      setMultiPatternMode(state.multiPatternMode);
    }
    if (state.multiSruRoles && typeof state.multiSruRoles === 'object') {
      setMultiSruRoles(state.multiSruRoles as Record<string, 'search' | 'rescue-only'>);
    }
    if (typeof state.multiOscAssetId === 'string') setMultiOscAssetId(state.multiOscAssetId);
    if (state.multiSruDisabled && typeof state.multiSruDisabled === 'object') {
      setMultiSruDisabled(state.multiSruDisabled as Record<string, boolean>);
    }
    if (typeof state.sectorAngleText === 'string') setSectorAngleText(state.sectorAngleText);
    if (typeof state.sectorLegLengthText === 'string') setSectorLegLengthText(state.sectorLegLengthText);
    if (typeof state.sectorLegCountText === 'string') setSectorLegCountText(state.sectorLegCountText);
    if (typeof state.trackLineLengthText === 'string') setTrackLineLengthText(state.trackLineLengthText);
    if (typeof state.tsReturnOffsetText === 'string') setTsReturnOffsetText(state.tsReturnOffsetText);
    if (state.patternTurn === 'right' || state.patternTurn === 'left') setPatternTurn(state.patternTurn);
    if (typeof state.tsReturn === 'boolean') setTsReturn(state.tsReturn);

    // Worksheet 1: pulihkan Fs + drift error % + jarak terukur (input manual);
    // tanpa nilai tersimpan kembali ke default (1.1 / null).
    const ws1Saved = (state.ws1 ?? {}) as { fs?: unknown; measured?: Ws1Measured | null };
    setWorksheet1Ao(0);
    setWorksheet1Fs(typeof ws1Saved.fs === 'number' && Number.isFinite(ws1Saved.fs) && ws1Saved.fs > 0 ? ws1Saved.fs : 1.1);
    const measuredSaved = ws1Saved.measured;
    setWs1Measured(
      measuredSaved && typeof measuredSaved === 'object'
      && typeof measuredSaved.left === 'string' && typeof measuredSaved.right === 'string'
      && typeof measuredSaved.leftRight === 'string' && typeof measuredSaved.driftErrorPercent === 'number'
        ? { left: measuredSaved.left, right: measuredSaved.right, leftRight: measuredSaved.leftRight, driftErrorPercent: measuredSaved.driftErrorPercent }
        : null,
    );
    if (assetsLoaded && Array.isArray(assetsLoaded)) setAssets(assetsLoaded);

    // Overrides cuaca + interval drift + sinkronisasi ADW→LKP (ikut kasus).
    const weatherSaved = (state.weather ?? {}) as {
      windOverride?: { dirFrom: number; speed: number; hours: number; ts: number } | null;
      seaCurrentOverride?: { dir: number; speed: number; ts: number } | null;
      visibilityOverride?: { nm: number; ts: number } | null;
      driftIntervalHours?: number;
    };
    setWindOverride(weatherSaved.windOverride ?? null);
    setSeaCurrentOverride(weatherSaved.seaCurrentOverride ?? null);
    setVisibilityOverride(weatherSaved.visibilityOverride ?? null);
    setDriftIntervalForWeather(typeof weatherSaved.driftIntervalHours === 'number' && Number.isFinite(weatherSaved.driftIntervalHours) ? weatherSaved.driftIntervalHours : 6);
    if (typeof state.adwSyncLkp === 'boolean') setAdwSyncLkp(state.adwSyncLkp);

    // Lembar worksheet per-SRU: muat array lembar tersimpan; kasus lama (satu
    // objek ws2/ws3/ws8) dimigrasi menjadi satu lembar default.
    const ws2SheetsLoaded = normalizeLoadedSheets<Worksheet2InitialState>(state.ws2Sheets, state.ws2 as Worksheet2InitialState | undefined);
    const ws3SheetsLoaded = normalizeLoadedSheets<Worksheet3InitialState>(state.ws3Sheets, state.ws3 as Worksheet3InitialState | undefined);
    const ws8SheetsLoaded = normalizeLoadedSheets<Worksheet8InitialState>(state.ws8Sheets, state.ws8 as Worksheet8InitialState | undefined);
    setWs2Sheets(ws2SheetsLoaded);
    setWs3Sheets(ws3SheetsLoaded);
    setWs8Sheets(ws8SheetsLoaded);
    setActiveWs2Key(ws2SheetsLoaded[0]?.key ?? '');
    setActiveWs3Key(ws3SheetsLoaded[0]?.key ?? '');
    setActiveWs8Key(ws8SheetsLoaded[0]?.key ?? '');
    setWs2TrackSpacings((state.ws2TrackSpacings && typeof state.ws2TrackSpacings === 'object' ? state.ws2TrackSpacings : {}) as Record<string, { platform: 'fixed-wing' | 'helicopter' | null; spacingNm: number; selection: string }>);
    setWs3TrackSpacings((state.ws3TrackSpacings && typeof state.ws3TrackSpacings === 'object' ? state.ws3TrackSpacings : {}) as Record<string, { platform: 'fixed-wing' | 'helicopter' | null; heights: readonly number[]; spacingByHeight: Array<number | null> }>);
    setWs8TrackSpacings((state.ws8TrackSpacings && typeof state.ws8TrackSpacings === 'object' ? state.ws8TrackSpacings : {}) as Record<string, { spacingNm: number; selection: string }>);

    // ADW: muat draf dari kasus, atau bersihkan bila kasus tidak memilikinya
    // (hindari kebocoran data antarkasus). Hasil lama tidak dibawa — dihitung
    // ulang dari draf oleh worksheet saat tab ADW dibuka.
    if (aeroLoaded && typeof aeroLoaded === 'object') {
      setAeroDraft(aeroLoaded);
      setAeroResults(null);
    } else {
      setAeroDraft(null);
      setAeroResults(null);
    }

    setLoadedInitialState({ awa, asw, aero: aeroLoaded, datum, search, lkp: lkpLoaded });
    setAwaContext({ distressAltFt: awa.distressAltFt, forecastSource: awa.forecastSource, forecastValidTime: awa.forecastValidTime });
    if (lkpLoaded) setLkp(lkpLoaded);

    // Seed mirror page-level dari snapshot kasus. TabsContent meng-unmount tab
    // non-aktif — tanpa seed ini, simpan ulang kasus yang baru dimuat (tanpa
    // membuka setiap tab) mengosongkan worksheet yang tidak pernah terpasang,
    // dan worksheet hilir (Datum WS 1) menghitung dari angin/observasi nol.
    setAwaObservations(Array.isArray(awa.observations) ? awa.observations : []);
    setAswState({
      observations: Array.isArray(asw.observations) ? asw.observations : [],
      aswErr: typeof asw.aswErr === 'number' ? asw.aswErr : 0,
      distressTime: asw.distressTime,
      datumTime: asw.datumTime,
      obsIntervalMode: asw.obsIntervalMode,
      caseTitle: asw.caseTitle,
    });
    setDatumState(hasFilledValue(datum) ? datum : null);
    setSearchState(hasFilledValue(search) ? search : null);

    // Worksheet mandiri & dokumen: pulihkan input tersimpan (null bila kasus
    // tidak memilikinya — hindari kebocoran data antarkasus).
    const ws4Saved = state.ws4 as Worksheet4InitialState | undefined;
    setWs4State(ws4Saved && typeof ws4Saved === 'object' ? ws4Saved : null);
    // Intercept & RENOPS ber-domain: snapshot baru menyimpan peta per domain;
    // kasus lama (single `intercept`/`renops`) dimuat ke domain UDARA.
    const isValidIntercept = (v: unknown): v is InterceptInput =>
      !!v && typeof v === 'object' && (v as InterceptInput).target !== undefined && (v as InterceptInput).sru !== undefined;
    setInterceptStates(() => {
      const next = emptyDomainRecord<InterceptInput | null>(null);
      const byDomain = state.interceptByDomain as Record<string, unknown> | undefined;
      if (byDomain && typeof byDomain === 'object') {
        for (const domain of SAR_DOMAINS) {
          const savedDomain = byDomain[domain];
          if (isValidIntercept(savedDomain)) next[domain] = savedDomain;
        }
      } else if (isValidIntercept(state.intercept)) {
        next.udara = state.intercept as InterceptInput;
      }
      return next;
    });
    setAiInterceptInput(null);
    const briefingSaved = state.briefing as Record<string, string> | undefined;
    setBriefingState(briefingSaved && typeof briefingSaved === 'object' ? briefingSaved : null);
    setRenopsStates(() => {
      const next = emptyDomainRecord<Record<string, string> | null>(null);
      const byDomain = state.renopsByDomain as Record<string, unknown> | undefined;
      if (byDomain && typeof byDomain === 'object') {
        for (const domain of SAR_DOMAINS) {
          const savedDomain = byDomain[domain];
          if (savedDomain && typeof savedDomain === 'object') next[domain] = savedDomain as Record<string, string>;
        }
      } else if (state.renops && typeof state.renops === 'object') {
        next.udara = state.renops as Record<string, string>;
      }
      return next;
    });

    // Info kelengkapan kasus: kasus versi lama (sebelum save-case lengkap)
    // hanya menyimpan sebagian worksheet — beri tahu pengguna bagian mana
    // yang berisi dan mana yang tidak ada di kasus, agar tidak bingung saat
    // membuka tab yang tetap kosong.
    const restored = describeRestoredCaseSections(state);
    if (restored.filled.length === 0) {
      toast.warning('Kasus dimuat tanpa data worksheet (kasus lama/kosong) — semua lembar tetap kosong.');
    } else if (restored.empty.length > 0) {
      toast.info(
        `Kasus dimuat — bagian berisi: ${restored.filled.join(', ')}. Tidak tersimpan di kasus ini: ${restored.empty.join(', ')}.`,
        { duration: 8000 },
      );
    }

    setCaseVersion((v) => v + 1);
  }, []);

  /** PEMISAHAN PROFIL Save/Load Case: applyState per profil aktif — payload
   *  IAMSAR (marker profile + iamsarStore) hanya dimuat di profil IAMSAR dan
   *  dipulihkan penuh via bridge (values/overrides/snapshots); payload AusSAR
   *  (termasuk kasus lama tanpa marker) hanya di profil AusSAR. Return false
   *  + toast bila profil tidak cocok (CaseManager membatalkan flow). */
  const handleApplyCaseState = useCallback((state: Record<string, unknown>): boolean => {
    if (isIamsarCaseState(state)) {
      if (activeProfile.id !== 'iamsar') {
        toast.error('Kasus IAMSAR — ganti profil ke IAMSAR lewat toggle, lalu Open Case lagi.');
        return false;
      }
      const store = parseIamsarStorePayload(state);
      if (!store) {
        toast.error('Data kasus IAMSAR tidak valid (store form tidak terbaca).');
        return false;
      }
      emitIamsarFormStoreReplace(store);
      // State pola & plotting opsional (kasus lama tanpa field ini tetap sah).
      if ('iamsarPattern' in state) {
        writeIamsarPatternPayload(state['iamsarPattern']);
      }
      return true;
    }
    if (activeProfile.id !== 'aussar') {
      toast.error('Kasus AusSAR — ganti profil ke AusSAR lewat toggle, lalu Open Case lagi.');
      return false;
    }
    applyState(state);
    return true;
  }, [activeProfile.id, applyState]);

  // Lembar worksheet per-SRU selalu minimal satu: seed lembar default dari data
  // kasus yang dimuat (atau kosong) agar tab WS 2/3/8 tidak pernah tanpa lembar.
  useEffect(() => {
    setWs2Sheets((prev) => prev.length > 0 ? prev : [{ key: 'default', label: 'SRU 1', assetId: null, data: loadedInitialState?.ws2 ?? {} }]);
    setWs3Sheets((prev) => prev.length > 0 ? prev : [{ key: 'default', label: 'SRU 1', assetId: null, data: loadedInitialState?.ws3 ?? {} }]);
    setWs8Sheets((prev) => prev.length > 0 ? prev : [{ key: 'default', label: 'SRU 1', assetId: null, data: loadedInitialState?.ws8 ?? {} }]);
  }, [loadedInitialState]);

  // --- SAR Workflow Memory: muat konteks, snapshot, catat percakapan ---
  // Konteks workspace dimuat saat workspace aktif berpindah (isolasi antar workspace).
  useEffect(() => {
    if (!activeSarCase) { setWsContextEntries([]); return; }
    let cancelled = false;
    fetch(`/api/workspace-context?caseId=${encodeURIComponent(activeSarCase.id)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { entries: [] }))
      .then((d) => { if (!cancelled) setWsContextEntries((d.entries ?? []) as ContextEntry[]); })
      .catch(() => { /* konteks opsional — jangan blokir aplikasi */ });
    return () => { cancelled = true; };
  }, [activeSarCase]);

  // Blok konteks selektif untuk AI: prioritas entry terstruktur CURRENT,
  // STALE hanya peringatan + rencana tahapan (bukan seluruh DB/riwayat).
  const workspaceContextBlock = useMemo(() => {
    if (!activeSarCase) return undefined;
    const retrieval = selectiveWorkspaceContext(wsContextEntries, activeSarCase.id);
    const plan = workflowPlanText(wsContextEntries, activeSarCase.id);
    const warn = retrieval.staleWarnings.length ? `\n\n${retrieval.staleWarnings.join('\n')}` : '';
    return `${retrieval.block}\n\n${plan}${warn}`;
  }, [activeSarCase, wsContextEntries]);

  // Simpan snapshot state aplikasi → konteks workspace (versi baru hanya bila input berubah).
  const handleSaveWorkspaceSnapshot = useCallback(async (): Promise<boolean> => {
    if (!activeSarCase) return false;
    try {
      const payload = buildState();
      if (!payload) return false;
      const res = await fetch('/api/workspace-context', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caseId: activeSarCase.id, action: 'snapshot', state: payload.state }),
      });
      if (!res.ok) return false;
      const d = await res.json();
      setWsContextEntries((d.entries ?? []) as ContextEntry[]);
      return true;
    } catch {
      return false;
    }
  }, [activeSarCase, buildState]);

  // Catat keputusan/koreksi/konfirmasi pengguna ke konteks (category E — bukan sumber nilai).
  const handleLogConversation = useCallback((kind: 'decision' | 'correction' | 'pending-question' | 'approved-action' | 'note', text: string) => {
    if (!activeSarCase) return;
    fetch('/api/workspace-context', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseId: activeSarCase.id, action: 'conversation', kind, text }),
    }).catch(() => { /* pencatatan percakapan opsional */ });
  }, [activeSarCase]);

  /** Reset SELURUH state worksheet & peta ke kondisi awal (persis kondisi
   *  mount): hasil hitungan, lembar per-SRU, pola pencarian, aset, titik
   *  jatuh peta, override cuaca, snapshot kasus, dan batch AI.
   *  DIPAKAI DUA TEMPAT: toggle profil (pemisahan total antar profil —
   *  penggambaran & hasil profil sebelumnya tidak boleh terbawa ke peta
   *  profil baru) dan tombol "Bersihkan Semua".
   *  Catatan nilai reset = nilai useState awal: worksheet1Fs 1.1 (bukan 0)
   *  dan driftIntervalForWeather 6 — sebelumnya handleClearAll men-set 0,
   *  menyimpang dari kondisi mount. */
  const resetWorkspaceState = useCallback(() => {
    // Reset AWA & ASW
    setAwaWorksheet({ aswDirFrom: 0, aswSpeed: 0, isValid: false });
    setAswLive({ aswDirFrom: 0, aswSpeed: 0, aswErr: 0, aswdve: 0, totalHours: 0, distressTime: '' });
    setAswState({ observations: [], aswErr: 0 });
    setAwaObservations([]);
    setAwaContext({ distressAltFt: 0 });

    // Reset Datum & Search
    setDatumData(null);
    setDatumResults(null);
    setDatumDisplay(null);
    setSearchResults(null);
    setWorksheet1Ao(0);
    setWorksheet1Fs(1.1);
    setWs1Measured(null);
    setSearchPlanCase('A');
    setCaseSearchNumber(1);
    // Lembar per-SRU kembali ke satu lembar default kosong
    setWs2Sheets([{ key: 'default', label: 'SRU 1', assetId: null, data: {} }]);
    setWs3Sheets([{ key: 'default', label: 'SRU 1', assetId: null, data: {} }]);
    setWs8Sheets([{ key: 'default', label: 'SRU 1', assetId: null, data: {} }]);
    setActiveWs2Key('default');
    setActiveWs3Key('default');
    setActiveWs8Key('default');
    setWs2TrackSpacings({});
    setWs3TrackSpacings({});
    setWs8TrackSpacings({});
    setDatumState(null);
    setSearchState(null);

    // Reset persistence worksheet mandiri & dokumen (save case lengkap)
    setWs4State(null);
    setInterceptStates(emptyDomainRecord(null));
    setBriefingState(null);
    setRenopsStates(emptyDomainRecord(null));
    setLkp(DEFAULT_CENTER);
    setIsLkpSet(false);
    setAeroResults(null);
    setAeroDraft(null); // PHASE 3: bersihkan draf ADW juga
    setAdwSyncLkp(true);
    setAdwDerivedDistressTime(null);
    setFocusUpsOnAeroValid(false);
    setPickMode(false);
    setPickSruMode(false);
    setMainMapToolMode('pan');
    setMainMapDroppedPoints([]);
    setSelectedMainMapPointId(null);
    setDatumSelectionCmd(null);
    leewayUserPickRef.current = null;
    objectPickRef.current = null;

    // Reset overrides
    setWindOverride(null);
    setSeaCurrentOverride(null);
    setVisibilityOverride(null);
    setDriftIntervalForWeather(6);

    // Explicitly set clean empty initialState so worksheets won't fall back to example datasets!
    setLoadedInitialState({
      awa: { observations: [], distressAltFt: 0, caseTitle: '-' },
      asw: { observations: [], distressTime: '', datumTime: '', caseTitle: '-', aswErr: 0 },
      datum: {},
      search: {},
      ws3: { caseTitle: '-', searchObject: '-', visibilityKm: 0, vegetationType: '-', isFatigue: null, searchTas: 0, hoursAvailable: 0, searchAreaNm2: 0 },
      lkp: DEFAULT_CENTER,
    });

    // Reset Pattern & Assets
    setPatternType('PS');
    setPatternAssetId('');
    setPatternTurn('right');
    setTsReturn(false);
    setPatternOrientationText('');
    setPatternEnvironment('');
    setPatternWorksheetSource('');
    setPatternLandHeight(null);
    setSectorAngleText('');
    setSectorLegLengthText('');
    setSectorLegCountText('');
    setTrackLineLengthText('');
    setTsReturnOffsetText('');
    setAssets([]);
    setAiInterceptInput(null);

    // Reset batch AI (change-log/undo) — workspace baru, riwayat batch lama
    // tidak relevan lagi.
    setAiBatches([]);
    setAiFilledWorksheets({});
    setAiBatchUiTick((t) => t + 1);

    // Increment caseVersion to force re-mount of all keyed worksheets
    setCaseVersion((v) => v + 1);
  }, []);

  /** Toggle profil — pemisahan total antar profil: tab kembali ke default
   *  profil, SELURUH state worksheet & peta profil sebelumnya di-reset
   *  (tidak ada penggambaran/hasil yang terbawa), dan semua worksheet
   *  di-remount via caseVersion. */
  const handleProfileSwitch = useCallback((id: ProfileId) => {
    if (id === getActiveProfileId()) return;
    setActiveProfileId(id);
    setActiveTab(PROFILE_DEFAULT_TAB[id]);
    resetWorkspaceState();
    setProfileVersion((v) => v + 1);
  }, [resetWorkspaceState]);

  /** Clear all worksheets — dipisah PER PROFIL (dikontrol toggle switch
   *  profil): profil AusSAR mereset state worksheet AusSAR; profil IAMSAR
   *  mengosongkan store form asli IAMSAR (values/overrides/snapshots/
   *  aiFilled) + broadcast `sar:iamsar-store-changed` agar semua tab form,
   *  peta, dan UPS IAMSAR ikut kosong, lalu remount tab IAMSAR. */
  const handleClearAll = useCallback(() => {
    setIsClearConfirmOpen(false);
    if (activeProfile.id === 'iamsar') {
      // Kondisi bersih = PERSIS kondisi setelah login (permintaan operator):
      // satu fungsi yang sama menghapus semua kunci instansi worksheet IAMSAR
      // (forms.v2, ws1, ws2, pattern, forms v1, escort, alokasi aset) dan
      // memberi sinyal ke komponen yang ter-mount.
      clearIamsarWorkspaceData();
      setProfileVersion((v) => v + 1);
      toast.success('Seluruh worksheet profil IAMSAR berhasil dikosongkan!');
      return;
    }
    resetWorkspaceState();
    toast.success('Seluruh lembar kerja berhasil dikosongkan!');
  }, [activeProfile.id, resetWorkspaceState]);

  const handleClearActiveTab = useCallback(() => {
    // Profil IAMSAR: id tab ('awa','asw','aero','ws1','ws2',...) BERNAMA SAMA
    // dengan tab AusSAR — tanpa cabang ini tombol "Bersihkan Tab Ini" yang
    // dibuka di profil IAMSAR ikut menghapus state worksheet AusSAR
    // (permintaan operator: pembersihan hanya profil yang sedang aktif).
    if (activeProfile.id === 'iamsar') {
      if (clearIamsarTabData(activeTab)) {
        setProfileVersion((v) => v + 1); // remount tab → store bersih dimuat ulang
        toast.success('Worksheet pada tab ini (profil IAMSAR) berhasil dikosongkan!');
      } else {
        toast.info('Tab ini tidak menyimpan worksheet terpisah — gunakan "Bersihkan Semua" untuk mengosongkan seluruh profil IAMSAR.');
      }
      return;
    }
    if (activeTab === 'all-worksheets') {
      setIsClearConfirmOpen(true);
      return;
    }

    switch (activeTab) {
      case 'awa':
        setAwaWorksheet({ aswDirFrom: 0, aswSpeed: 0, isValid: false });
        setAwaObservations([]);
        setAwaContext({ distressAltFt: 0 });
        setLoadedInitialState((prev) => ({ ...(prev ?? {}), awa: { observations: [], distressAltFt: 0, caseTitle: '-' } }));
        break;
      case 'aero':
        setAeroResults(null);
        setFocusUpsOnAeroValid(false);
        setLoadedInitialState((prev) => ({ ...(prev ?? {}), aero: {} }));
        setLkp({ lat: 0, lng: 0 });
        setIsLkpSet(false);
        break;
      case 'ups':
      case 'peta-ups':
        setLkp({ lat: 0, lng: 0 });
        setIsLkpSet(false);
        break;
      case 'asw':
        setAswLive({ aswDirFrom: 0, aswSpeed: 0, aswErr: 0, aswdve: 0, totalHours: 0, distressTime: '' });
    setAswState({ observations: [], aswErr: 0 });
        setAswState({ observations: [], aswErr: 0 });
        setLoadedInitialState((prev) => ({ ...(prev ?? {}), asw: { observations: [], distressTime: '', datumTime: '', caseTitle: '-', aswErr: 0 } }));
        break;
      case 'ws1':
        setDatumData(null);
        setDatumResults(null);
        setSearchResults(null);
        setWorksheet1Ao(0);
        setWorksheet1Fs(0);
        setWs1Measured(null);
        setDatumState(null);
        setSearchState(null);
        setLkp({ lat: 0, lng: 0 });
        setIsLkpSet(false);
        setLoadedInitialState((prev) => ({ ...(prev ?? {}), datum: {}, search: {}, lkp: { lat: 0, lng: 0 } }));
        break;
      case 'ws2':
        setWs2TrackSpacings({});
        setPatternWorksheetSource((source) => source === 'ws2' ? '' : source);
        setWs2Sheets([{ key: 'default', label: 'SRU 1', assetId: null, data: { caseTitle: '-', searchTas: 0, visibilityIndex: -1 } }]);
        setActiveWs2Key('default');
        break;
      case 'ws8':
        setWs8TrackSpacings({});
        setPatternWorksheetSource((source) => source === 'ws8' ? '' : source);
        setWs8Sheets([{ key: 'default', label: 'SRU 1', assetId: null, data: { caseTitle: '-', visibilityKm: '', vesselSpeedKts: 0 } }]);
        setActiveWs8Key('default');
        break;
      case 'search-pattern':
        setPatternType('PS');
        setPatternAssetId('');
        setPatternTurn('right');
        setTsReturn(false);
        setPatternOrientationText('');
        setPatternEnvironment('');
        setPatternWorksheetSource('');
        setPatternLandHeight(null);
        setSectorAngleText('');
        setSectorLegLengthText('');
        setSectorLegCountText('');
        setTrackLineLengthText('');
        setTsReturnOffsetText('');
        break;
      case 'ws3':
        setWs3TrackSpacings({});
        setPatternWorksheetSource((source) => source === 'ws3' ? '' : source);
        setWs3Sheets([{ key: 'default', label: 'SRU 1', assetId: null, data: { caseTitle: '-', searchObject: '-', visibilityKm: 0, vegetationType: '-', isFatigue: null, searchTas: 0, hoursAvailable: 0, searchAreaNm2: 0 } }]);
        setActiveWs3Key('default');
        break;
      case 'ws4':
        setWs4State({ caseTitle: '-', searchDate: '-', callsign: '-', searchNo: '0', commenceUtc: '-', latitude: 0, longitude: 0, distressTimeUtc: '-', trList: [0, 0, 0, 0], fixErrors: [0, 0, 0, 0], yNavError: 0 });
        break;
      case 'intercept-udara':
      case 'intercept-laut':
      case 'intercept-darat': {
        const domain = domainFromTabValue(activeTab, 'intercept');
        setAiInterceptInput(null);
        setInterceptStates((prev) => ({ ...prev, [domain ?? 'udara']: null }));
        setInterceptCaseVersion((version) => version + 1);
        break;
      }
      case 'asset-allocation-udara':
      case 'asset-allocation-laut': {
        const domain = domainFromTabValue(activeTab, 'asset-allocation');
        if (domain) setAssets((prev) => prev.filter((a) => assetDomain(a.type) !== domain));
        break;
      }
      case 'asset-allocation-darat':
        // Belum ada tipe alut darat pada bank aset — tidak ada yang dibersihkan.
        break;
      case 'briefing-debrief':
        setBriefingState(null);
        break;
      case 'renops-udara':
      case 'renops-laut':
      case 'renops-darat': {
        const domain = domainFromTabValue(activeTab, 'renops');
        setRenopsStates((prev) => ({ ...prev, [domain ?? 'udara']: null }));
        break;
      }
      case 'basic-calc-udara':
      case 'basic-calc-laut':
      case 'basic-calc-darat':
        // Kalkulator mandiri — remount via tabClearVersions mengosongkan state internal.
        break;
      default:
        break;
    }

    setTabClearVersions((versions) => ({ ...versions, [activeTab]: (versions[activeTab] ?? 0) + 1 }));
    toast.success('Input pada tab aktif berhasil dibersihkan.');
  }, [activeTab, activeProfile.id]);

  // AI Assistant Callbacks
  const handleApplyASW = useCallback((data: {
    distressTime: string;
    datumTime: string;
    intervalMode: '6h' | '3h';
    windData: { obsTime?: string; windDirFrom: number; windSpeed: number }[];
    caseTitle?: string;
    plannerName?: string;
    date?: string;
  }) => {
    // Konversi format tanggal/waktu apa pun dari soal → Basarnas MMDD.HHMM Z
    // (aturan workflow); bila tidak bisa diparse, pakai nilai asli.
    const distressBasarnas = toBasarnasTimeFormat(data.distressTime);
    const datumBasarnas = toBasarnasTimeFormat(data.datumTime);
    const distressTime = distressBasarnas ? `${distressBasarnas} Z` : data.distressTime;
    const datumTime = datumBasarnas ? `${datumBasarnas} Z` : data.datumTime;

    // Waktu baris dihitung langsung di sini (parser liberal: "07.00 UTC",
    // "17 Nov 2026 07.00 UTC", "1117.0700 Z", ...). Jangan mengandalkan
    // regenerasi worksheet saja — kolom waktu ASW read-only, kalau kosong
    // pengguna tidak bisa memperbaikinya manual (bug kasus EXE FAKFAK 2026).
    // Catatan konvensi grid: baris observasi & jam angin dipasangkan per
    // label jam (grid BMKG 00/06/12/18) — angin tidak digeser zona sendiri.
    const obsWithWind = buildAswObservationsFromCase(
      distressTime,
      datumTime,
      data.intervalMode,
      data.windData,
    );

    setLoadedInitialState((prev) => ({
      ...prev,
      asw: {
        distressTime,
        datumTime,
        obsIntervalMode: data.intervalMode,
        observations: obsWithWind,
        caseTitle: data.caseTitle,
        plannerName: data.plannerName,
        date: data.date,
      },
    }));
    // Seed mirror ASW dari data AI: tab ASW mungkin belum pernah dibuka saat
    // kasus disimpan — tanpa seed ini observasi + waktu ASW hilang di snapshot.
    // aswErr/aswdve manual pengguna dipertahankan (AI tidak mengirim nilai itu).
    setAswState((prev) => ({
      observations: obsWithWind,
      aswErr: prev.aswErr,
      distressTime,
      datumTime,
      obsIntervalMode: data.intervalMode,
      caseTitle: data.caseTitle,
      plannerName: data.plannerName,
      date: data.date,
    }));
    setCaseVersion((v) => v + 1);
    setActiveTab('asw');
  }, []);

  const handleApplyAWA = useCallback((data: {
    distressAltFt: number;
    /** Dari tool set_awa_case (chat AI). */
    windData?: { altObs: string; windDirFrom: number; windSpeed: number }[];
    /** Dari buildApplyPlan/parse-case (seeds.awa memakai kunci `observations`).
     *  Sebelumnya handler HANYA membaca windData → langkah AWA hasil ekstraksi
     *  "applied" tapi worksheet tetap KOSONG (bug: nilai tidak masuk meski
     *  pengguna sudah konfirmasi). */
    observations?: { altObs: string; windDirFrom: number; windSpeed: number }[];
    caseTitle?: string;
    plannerName?: string;
    date?: string;
  }) => {
    const windData = normalizeAwaWindRows(
      ((data.windData ?? data.observations ?? []) as unknown),
    );
    setLoadedInitialState((prev) => ({
      ...prev,
      awa: {
        distressAltFt: data.distressAltFt,
        observations: windData,
        caseTitle: data.caseTitle,
        plannerName: data.plannerName,
        date: data.date,
      },
    }));
    // Observasi & konteks langsung ke state page agar alur beruntun AI (AWA → ADW → UPS)
    // tetap mengalir walau tab AWA tidak sempat dirender (TabsContent meng-unmount tab non-aktif).
    setAwaObservations(windData);
    setAwaContext({ distressAltFt: data.distressAltFt, forecastSource: '', forecastValidTime: '', plannerName: data.plannerName, date: data.date });

    // SINKRONISASI KE PROFIL IAMSAR: Form asli iamsar-awa (K-10) diisi baris observasi +
    // interval midpoint (intFrom/intTo/kft) dan arah/laju angin, sehingga bila pengguna
    // berada di profil IAMSAR (atau beralih ke IAMSAR), tabel AWA langsung terisi & terhitung.
    const awaIamsarValues: Record<string, string> = {};
    const summary = computeAWA(windData, data.distressAltFt);
    windData.slice(0, 8).forEach((obs, i) => {
      const r = i + 1;
      const row = summary.rows.find((item) => item.inputIndex === i);
      // normalizeAwaWindRows selalu mengembalikan altObs sebagai string angka
      // ("0" = permukaan) — 0 dirender "Surface" (pola isian form K-10).
      const altNum = Number(obs.altObs);
      const altStr = obs.altObs !== '' ? (Number.isFinite(altNum) && altNum === 0 ? 'Surface' : obs.altObs) : '';
      if (altStr) awaIamsarValues[`awa.A.1-r${r}-alt`] = altStr;
      if (row && row.intervalHighFt !== null && row.intervalLowFt !== null) {
        awaIamsarValues[`awa.A.1-r${r}-intFrom`] = String(Math.round(row.intervalHighFt));
        awaIamsarValues[`awa.A.1-r${r}-intTo`] = String(Math.round(row.intervalLowFt));
        awaIamsarValues[`awa.A.1-r${r}-kft`] = Number.isInteger(row.altitudeKft) ? String(row.altitudeKft) : row.altitudeKft.toFixed(1);
      }
      if (Number.isFinite(obs.windDirFrom)) {
        awaIamsarValues[`awa.A.1-r${r}-dir`] = String(Math.round(obs.windDirFrom)).padStart(3, '0');
      }
      if (Number.isFinite(obs.windSpeed)) {
        awaIamsarValues[`awa.A.1-r${r}-spd`] = String(obs.windSpeed);
      }
    });
    if (Object.keys(awaIamsarValues).length > 0) {
      emitIamsarAiFieldUpdate({ formId: 'iamsar-awa', values: awaIamsarValues });
    }

    setCaseVersion((v) => v + 1);
    setActiveTab('awa');
  }, []);

  const handleApplyLKP = useCallback((data: { lat: number; lng: number }) => {
    setLkp(data);
    setIsLkpSet(true);
  }, []);

  // AI menerapkan data ADW: worksheet ADW dihitung sampai selesai (angin AWA otomatis),
  // landing position menjadi LKP (sinkron otomatis), lalu hasil digambar di UPS.
  const handleApplyAeroDrift = useCallback((rawData: AeroDriftInitialState) => {
    // Search object dari AI dinormalkan ke label terbaca (id kategori seperti
    // 'aircraft-under-5700' → 'Aircraft < 5700 kg') supaya worksheet asli ADW
    // SAMA dengan ekstraksi/kartu AI Asisten — nilai bebas lolos apa adanya.
    const mapped = typeof rawData.searchObject === 'string' && rawData.searchObject.trim() !== ''
      ? searchObjectLabel(rawData.searchObject)
      : rawData.searchObject;
    let data: AeroDriftInitialState = mapped !== rawData.searchObject ? { ...rawData, searchObject: mapped } : rawData;
    // Pilihan Search object EKSPLISIT user (kartu konfirmasi object chat AI /
    // suntingan manual) TIDAK boleh ditimpa derivasi soal milik model (mis.
    // "Cessna 208 Caravan PK-TAL") yang selalu terbawa payload langkah ADW —
    // pilihan kartu menang, model hanya mengisi bila user belum memilih.
    const resolvedObject = resolveAeroSearchObject(data.searchObject);
    if (typeof resolvedObject === 'string' && resolvedObject !== data.searchObject) {
      data = { ...data, searchObject: resolvedObject };
    }
    // MERGE (bukan replace): payload parsial (mis. langkah header tanpa data
    // glide, atau AI yang tidak mengirim searchObject) TIDAK BOLEH menghapus
    // nilai yang sudah diterapkan AI sebelumnya di header ADW.
    setLoadedInitialState((prev) => ({ ...prev, aero: { ...(prev?.aero ?? {}), ...data } }));
    // Draf ikut diisi dari data AI: bila tab ADW belum pernah dibuka saat
    // kasus disimpan, draf ADW tetap masuk snapshot (aeroDraft ?? aero awal).
    setAeroDraft((prev) => ({ ...(prev ?? {}), ...data }));
    if (data.incidentPos && Number.isFinite(data.incidentPos.lat) && Number.isFinite(data.incidentPos.lng)) {
      setLkp({ lat: data.incidentPos.lat, lng: data.incidentPos.lng });
      setIsLkpSet(true);
    }
    setFocusUpsOnAeroValid(true);
    setCaseVersion((v) => v + 1);
    setActiveTab('aero');
  }, [resolveAeroSearchObject]);

  const handleApplyDatum = useCallback((data: {
    latitude?: number;
    lkp?: LatLng;
    lkpSource?: 'adw-landing' | 'explicit';
    driftInterval: number;
    seaCurrentDir: number;
    seaCurrentSpeed: number;
    seaCurrentErr?: number;
    leewayObjectId?: string;
    /** ID alat navigasi distress craft (Table J-1, mis. 'gps') — sudah dipetakan ke X oleh AIChatPanel. */
    xNavAid?: string;
    X?: number;
    /** ID alat navigasi SRU pencari (Table J-1, mis. 'gps') — sudah dipetakan ke Y oleh AIChatPanel. */
    yNavAid?: string;
    Y?: number;
    /** Safety factor (circle) hasil analisis soal: pencarian ke-1 → 1.1, ke-2 → 1.6, dst. */
    fs?: number;
  }) => {
    // Rantai penerbangan (ADW → Datum): bila LKP otomatis dari posisi ditching
    // hasil ADW, jangan timpa LKP di sini — sinkronisasi ADW (adwSyncLkp) yang
    // mengisinya setelah worksheet ADW selesai dihitung.
    if (data.lkpSource !== 'adw-landing' && data.lkp && Number.isFinite(data.lkp.lat) && Number.isFinite(data.lkp.lng)) {
      setLkp(data.lkp);
      setIsLkpSet(true);
    }
    if (data.fs !== undefined && (WS1_FS_OPTIONS as readonly number[]).includes(data.fs)) {
      setWorksheet1Fs(data.fs);
      // fs = pencarian ke-n (1.1 ke-1, 1.6 ke-2, …) — search number lembar
      // WS 2/WS 3/WS 8 ikut mengikuti (satu keputusan kasus).
      const fsIdx = (WS1_FS_OPTIONS as readonly number[]).indexOf(data.fs);
      if (fsIdx >= 0) setCaseSearchNumber((fsIdx + 1) as SearchNumber);
    }
    // Hanya field yang BENAR-BENAR ada di payload yang menimpa state —
    // kategori leeway / nilai x/y yang SUDAH dipilih planner (kartu pemilihan
    // object di chat AI, klik baris Table J/I-1, atau input manual) tidak boleh
    // hilang ketika langkah "Datum" kasus ekstraksi diterapkan belakangan.
    // Kategori leeway: pilihan EKSPLISIT user (kartu pemilihan object / klik
    // baris Table I-1/I-2 / dropdown Datum) MENANG atas id milik model —
    // payload set_datum_case wajib membawa leewayObjectId (tebakan model),
    // dan bila dibiarkan selalu menimpa, Search target (description) WS 1
    // kembali ke tebakan model padahal user sudah konfirmasi di kartu chat.
    const payloadLeewayOk = data.leewayObjectId !== undefined
      && (leewayUserPickRef.current === null || data.leewayObjectId === leewayUserPickRef.current.id);
    const datumInit: DatumInitialState = {
      ...(data.latitude !== undefined ? { latitude: data.latitude } : {}),
      driftInterval: data.driftInterval,
      seaCurrentDir: data.seaCurrentDir,
      seaCurrentSpeed: data.seaCurrentSpeed,
      seaCurrentErr: data.seaCurrentErr ?? 0,
      ...(data.leewayObjectId && payloadLeewayOk ? { leewayObjectId: data.leewayObjectId } : {}),
      ...(data.X !== undefined ? { X: data.X } : {}),
      ...(data.Y !== undefined ? { Y: data.Y } : {}),
    };
    setLoadedInitialState((prev) => {
      const merged: DatumInitialState = { ...(prev?.datum ?? {}), ...datumInit };
      // Default galat posisi = Table J-1 GPS (0.1 NM) bila belum pernah diisi.
      if (merged.X === undefined) merged.X = TABLE_J_DEFAULT_GPS_ERROR_NM;
      if (merged.Y === undefined) merged.Y = TABLE_J_DEFAULT_GPS_ERROR_NM;
      return { ...prev, datum: merged };
    });
    // Seed mirror Datum: bila tab WS 1 belum pernah dibuka saat kasus
    // disimpan, input arus/leeway dari AI ikut tersimpan di snapshot.
    setDatumState((prev) => {
      const merged: DatumInitialState = { ...(prev ?? {}), ...datumInit };
      if (merged.X === undefined) merged.X = TABLE_J_DEFAULT_GPS_ERROR_NM;
      if (merged.Y === undefined) merged.Y = TABLE_J_DEFAULT_GPS_ERROR_NM;
      return merged;
    });
    setCaseVersion((version) => version + 1);
    setActiveTab('ws1');
  }, []);

  const handleApplyWS2 = useCallback((data: Worksheet2InitialState) => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(IAMSAR_WS2_CASE_EVENT, { detail: data }));
    }
    // 1 alut = 1 lembar: perbarui lembar milik sruName bila sudah ada, selain
    // itu tambah lembar baru (terikat ke SRU daftar aset dengan platform cocok
    // yang belum punya lembar). Lembar SRU lain tidak tersentuh.
    //
    // RE-ENTRANT: apply kasus AI (batch "Terapkan"/tool-call) memanggil handler
    // ini beberapa kali BERURUTAN dalam satu tick — satu langkah ws2 per SRU.
    // Keputusan (lembar sudah ada? placeholder dipakai? tambah baru?) dibaca
    // dari REF yang diperbarui sinkron oleh panggilan sebelumnya, bukan dari
    // state closure `ws2Sheets` yang stale pada panggilan kedua (dulu: lembar
    // HR-3604 dibuat panggilan ke-1 lalu DITIMPA lembar PK-ELS panggilan ke-2
    // karena keduanya melihat placeholder 'default' yang sama → hanya 1 lembar
    // WS 2 yang muncul padahal 2 SRU udara).
    const sruName = (data.sruName ?? '').trim();
    const requiredAssetType = data.searchPlatform === 'helicopter' ? 'helicopter' : 'fixed-wing-aircraft';
    const prevSheets = ws2SheetsRef.current;
    const existing = sruName !== ''
      ? prevSheets.find((sheet) => sheet.label.trim().toLowerCase() === sruName.toLowerCase())
      : undefined;
    let nextSheets: Array<WorksheetSheet<Worksheet2InitialState>>;
    let focusAssetId: string | null = null;
    if (existing) {
      nextSheets = prevSheets.map((sheet) => (sheet.key === existing.key ? { ...sheet, data } : sheet));
      setActiveWs2Key(existing.key);
      focusAssetId = existing.assetId;
    } else {
      const boundIds = new Set(prevSheets.map((sheet) => sheet.assetId).filter((id): id is string => id !== null));
      const asset = assets.find((a) => a.type === requiredAssetType && !boundIds.has(a.id));
      const newSheet: WorksheetSheet<Worksheet2InitialState> = {
        key: `sheet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: sruName || asset?.name?.trim() || `SRU ${prevSheets.length + 1}`,
        assetId: asset?.id ?? null,
        data,
      };
      focusAssetId = newSheet.assetId;
      // Lembar placeholder bawaan (auto-seed saat mount dengan data kosong)
      // DIPAKAI untuk lembar SRU pertama — kalau tidak, lembar kosong "SRU 1"
      // tetap nempel di depan dan tab WS 2 tampak "tidak terisi" setelah apply
      // kasus AI padahal datanya masuk ke lembar di belakangnya.
      const placeholder = prevSheets.find((sheet) => sheet.key === 'default'
        && !sheet.data.sruName && !sheet.data.searchPlatform && !sheet.data.searchObject);
      if (placeholder) {
        nextSheets = prevSheets.map((sheet) => (sheet.key === placeholder.key ? { ...newSheet, key: placeholder.key } : sheet));
        setActiveWs2Key(placeholder.key);
      } else {
        nextSheets = [...prevSheets, newSheet];
        setActiveWs2Key(newSheet.key);
      }
    }
    // Sinkronkan ref SEBELUM panggilan berikutnya dalam batch yang sama.
    ws2SheetsRef.current = nextSheets;
    setWs2Sheets(nextSheets);
    setPatternEnvironment('water');
    setPatternWorksheetSource('ws2');
    const matchingAsset = (focusAssetId ? assets.find((asset) => asset.id === focusAssetId) : undefined)
      ?? assets.find((asset) => asset.type === requiredAssetType);
    setPatternAssetId(matchingAsset?.id ?? '__case-derived__');
    setCaseVersion((version) => version + 1);
    setActiveTab('ws2');
  }, [assets]);

  const handleApplyWS3 = useCallback((data: Worksheet3InitialState) => {
    // 1 alut = 1 lembar (lihat handleApplyWS2 — RE-ENTRANT via latest-ref:
    // beberapa langkah ws3 dalam satu batch tidak saling menimpa).
    const sruName = (data.sruName ?? '').trim();
    const requiredAssetType = data.searchPlatform === 'helicopter' ? 'helicopter' : 'fixed-wing-aircraft';
    const prevSheets = ws3SheetsRef.current;
    const existing = sruName !== ''
      ? prevSheets.find((sheet) => sheet.label.trim().toLowerCase() === sruName.toLowerCase())
      : undefined;
    let nextSheets: Array<WorksheetSheet<Worksheet3InitialState>>;
    let focusAssetId: string | null = null;
    if (existing) {
      nextSheets = prevSheets.map((sheet) => (sheet.key === existing.key ? { ...sheet, data } : sheet));
      setActiveWs3Key(existing.key);
      focusAssetId = existing.assetId;
    } else {
      const boundIds = new Set(prevSheets.map((sheet) => sheet.assetId).filter((id): id is string => id !== null));
      const asset = assets.find((a) => a.type === requiredAssetType && !boundIds.has(a.id));
      const newSheet: WorksheetSheet<Worksheet3InitialState> = {
        key: `sheet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: sruName || asset?.name?.trim() || `SRU ${prevSheets.length + 1}`,
        assetId: asset?.id ?? null,
        data,
      };
      focusAssetId = newSheet.assetId;
      nextSheets = [...prevSheets, newSheet];
      setActiveWs3Key(newSheet.key);
    }
    // Sinkronkan ref SEBELUM panggilan berikutnya dalam batch yang sama.
    ws3SheetsRef.current = nextSheets;
    setWs3Sheets(nextSheets);
    setPatternEnvironment('land');
    setPatternWorksheetSource('ws3');
    const matchingAsset = (focusAssetId ? assets.find((asset) => asset.id === focusAssetId) : undefined)
      ?? assets.find((asset) => asset.type === requiredAssetType);
    setPatternAssetId(matchingAsset?.id ?? '__case-derived__');
    setCaseVersion((version) => version + 1);
    setActiveTab('ws3');
  }, [assets]);

  const handleApplyWS4 = useCallback((data: Worksheet4InitialState) => {
    setWs4State(data);
    setCaseVersion((version) => version + 1);
    setActiveTab('ws4');
  }, []);

  const handleApplyWS8 = useCallback((data: Worksheet8InitialState) => {
    // 1 alut = 1 lembar (lihat handleApplyWS2 — RE-ENTRANT via latest-ref:
    // beberapa langkah ws8 / beberapa kapal dalam satu batch tidak saling
    // menimpa).
    const sruName = (data.sruName ?? '').trim();
    const prevSheets = ws8SheetsRef.current;
    const existing = sruName !== ''
      ? prevSheets.find((sheet) => sheet.label.trim().toLowerCase() === sruName.toLowerCase())
      : undefined;
    let nextSheets: Array<WorksheetSheet<Worksheet8InitialState>>;
    let focusAssetId: string | null = null;
    if (existing) {
      nextSheets = prevSheets.map((sheet) => (sheet.key === existing.key ? { ...sheet, data } : sheet));
      setActiveWs8Key(existing.key);
      focusAssetId = existing.assetId;
    } else {
      const boundIds = new Set(prevSheets.map((sheet) => sheet.assetId).filter((id): id is string => id !== null));
      const asset = assets.find((a) => a.type === data.sruType && !boundIds.has(a.id));
      const newSheet: WorksheetSheet<Worksheet8InitialState> = {
        key: `sheet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: sruName || asset?.name?.trim() || `SRU ${prevSheets.length + 1}`,
        assetId: asset?.id ?? null,
        data,
      };
      focusAssetId = newSheet.assetId;
      // Lembar placeholder bawaan (data kosong) DIPAKAI untuk lembar SRU pertama
      // — lihat catatan handleApplyWS2 (tab WS 8 jangan tampak kosong setelah apply).
      const placeholder = prevSheets.find((sheet) => sheet.key === 'default'
        && !sheet.data.sruName && !sheet.data.eyeHeight && !sheet.data.searchObject);
      if (placeholder) {
        nextSheets = prevSheets.map((sheet) => (sheet.key === placeholder.key ? { ...newSheet, key: placeholder.key } : sheet));
        setActiveWs8Key(placeholder.key);
      } else {
        nextSheets = [...prevSheets, newSheet];
        setActiveWs8Key(newSheet.key);
      }
    }
    // Sinkronkan ref SEBELUM panggilan berikutnya dalam batch yang sama.
    ws8SheetsRef.current = nextSheets;
    setWs8Sheets(nextSheets);
    setPatternEnvironment('');
    setPatternWorksheetSource('ws8');
    const matchingAsset = (focusAssetId ? assets.find((asset) => asset.id === focusAssetId) : undefined)
      ?? assets.find((asset) => asset.type === data.sruType);
    setPatternAssetId(matchingAsset?.id ?? '__case-derived__');
    setCaseVersion((version) => version + 1);
    setActiveTab('ws8');
  }, [assets]);

  const handleApplyAssetAllocation = useCallback((data: AssetAllocationCaseInput) => {
    // Worksheet Alokasi Aset: 1 alut = 1 lembar — tambahkan/perbarui aset milik
    // sruName saja; lembar SRU lain tidak tersentuh. AI mengklasifikasi udara/
    // laut lewat sruType dan menentukan pangkalan dari soal; bila soal tidak
    // memberi koordinat, AI meresolusi nama bandara/dermaga pada peta ONC dan
    // mengirim homeBaseLat/homeBaseLng hasil pembacaan chart (asumsi).
    const sruName = (data.sruName ?? '').trim();
    const isAir = assetDomain(data.sruType) === 'udara';
    const hasCoords = Number.isFinite(data.homeBaseLat) && Number.isFinite(data.homeBaseLng)
      && (data.homeBaseLat !== 0 || data.homeBaseLng !== 0);
    const preset = SRU_BASE_PRESETS.find((p) => p.name.toLowerCase() === data.homeBaseName.trim().toLowerCase());
    // Pangkalan dari soal/AI yang bukan preset dipetakan ke bank data fasilitas
    // (pelabuhan/dermaga/bandara VERIFIED dari CSV pemilik, lalu KANSAR
    // representatif) supaya marker pangkalan SRU muncul di peta, bukan (0,0)
    // yang di-skip. Tanpa kecocokan → null (perilaku lama: koordinat manual).
    const facilityMatch = preset ? null : matchSruBaseFacility(data.homeBaseName);
    setAssets((prev) => {
      const existing = sruName !== ''
        ? prev.find((asset) => asset.name.trim().toLowerCase() === sruName.toLowerCase())
        : undefined;
      const next: SruAssetInput = {
        id: existing?.id ?? `sru-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: sruName || existing?.name?.trim() || 'SRU',
        type: data.sruType,
        homeBaseName: data.homeBaseName.trim(),
        homeBasePos: hasCoords
          ? { lat: data.homeBaseLat ?? 0, lng: data.homeBaseLng ?? 0 }
          : existing?.homeBasePos
            ?? preset?.pos
            ?? (facilityMatch ? { lat: facilityMatch.entry.lat, lng: facilityMatch.entry.lng } : null)
            ?? { lat: 0, lng: 0 },
        transitSpeedKts: data.transitSpeedKts ?? existing?.transitSpeedKts ?? 0,
        searchSpeedKts: data.searchSpeedKts ?? existing?.searchSpeedKts ?? 0,
        enduranceHours: data.enduranceHours ?? existing?.enduranceHours ?? 0,
        sweepWidthNm: data.sweepWidthNm ?? existing?.sweepWidthNm ?? 0,
        assignedSubArea: data.assignedSubArea ?? existing?.assignedSubArea ?? '-',
        airEngineType: isAir ? data.airEngineType ?? existing?.airEngineType : undefined,
        tafCondition: isAir ? data.tafCondition ?? existing?.tafCondition : undefined,
        // CAPTAIN / PIC header lembar EST — dari soal via AI (mis. PK-TAL).
        pic: data.pic?.trim() || existing?.pic,
      };
      return existing
        ? prev.map((asset) => (asset.id === existing.id ? next : asset))
        : [...prev, next];
    });
    setCaseVersion((version) => version + 1);
    // Buka tab Alokasi Aset sesuai domain alut yang diterapkan AI.
    setActiveTab(assetDomain(data.sruType) === 'udara' ? 'asset-allocation-udara' : 'asset-allocation-laut');
  }, []);

  const handleApplyIamsarAssetAllocation = useCallback((data: AssetAllocationCaseInput) => {
    // Profil IAMSAR — Worksheet Alokasi Aset SRU: 1 alut/SRU di soal kasus =
    // 1 lembar. Ekstraksi AI memanggil tool SEKALI PER SRU; lembar ditambah/
    // diperbarui pada INSTANSI domain alutnya (fixed wing/helikopter → tab
    // udara, kapal/perahu → tab laut) tanpa menyentuh state profil AusSAR
    // (pemisahan profil §5b). Pangkalan diresolusi bertingkat: koordinat soal
    // apa adanya → preset Basarnas → fasilitas CSV → bank lokasi penuh
    // (bandara/pelabuhan/dermaga/kantor SAR) → 0,0.
    const tab = iamsarAssetAllocationTab(data.sruType);
    if (tab === null) return; // alut darat belum punya lembar alokasi
    const hasCoords = Number.isFinite(data.homeBaseLat) && Number.isFinite(data.homeBaseLng)
      && (data.homeBaseLat !== 0 || data.homeBaseLng !== 0);
    const preset = SRU_BASE_PRESETS.find((p) => p.name.toLowerCase() === data.homeBaseName.trim().toLowerCase());
    const facilityMatch = preset ? null : matchSruBaseFacility(data.homeBaseName);
    // Fallback ke-3: bank lokasi IAMSAR (bandara/pelabuhan/terminal-dermaga
    // locations.json + kantor SAR audit) — nama pangkalan bebas dari soal/AI.
    const bankBaseMatch = preset || facilityMatch ? null : matchIamsarBankLocation(data.homeBaseName);
    const basePos = hasCoords
      ? { lat: data.homeBaseLat ?? 0, lng: data.homeBaseLng ?? 0 }
      : preset?.pos
        ?? (facilityMatch ? { lat: facilityMatch.entry.lat, lng: facilityMatch.entry.lng } : null)
        ?? (bankBaseMatch ? bankBaseMatch.pos : null)
        ?? { lat: 0, lng: 0 };
    const domain = assetDomain(data.sruType) === 'udara' ? 'udara' as const : 'laut' as const;
    const { persist, asset } = mergeIamsarAssetAllocCase(domain, data, basePos);
    writeIamsarAssetAllocPersist(domain, persist);
    // Sinkron instansi yang sedang ter-mount (tab domain itu terbuka) —
    // instansi domain lain memuat ulang dari localStorage saat di-mount.
    window.dispatchEvent(new CustomEvent(IAMSAR_ASSET_CASE_EVENT, { detail: { domain, asset } }));
    // Buka tab Alokasi Aset sesuai domain alut yang diterapkan AI.
    setActiveTab(tab);
  }, []);

  const handleApplySearchPattern = useCallback((data: SearchPatternPlanInitialState) => {
    setPatternType(data.patternType);
    setPatternOrientationText(String(data.orientationDeg));
    if (data.turnDirection) setPatternTurn(data.turnDirection);
    if (data.sectorAngleDeg !== undefined) setSectorAngleText(String(data.sectorAngleDeg));
    if (data.sectorLegLengthNm !== undefined) setSectorLegLengthText(String(data.sectorLegLengthNm));
    if (data.sectorLegCount !== undefined) setSectorLegCountText(String(data.sectorLegCount));
    if (data.trackLineLengthNm !== undefined) setTrackLineLengthText(String(data.trackLineLengthNm));
    if (data.tsReturn !== undefined) setTsReturn(data.tsReturn);
    if (data.tsReturnOffsetNm !== undefined) setTsReturnOffsetText(String(data.tsReturnOffsetNm));
    setActiveTab('search-pattern');
    setIsAiChatOpen(false);
    toast.success('Rencana search pattern dari analisis kasus telah dimasukkan ke peta.');
  }, []);

  // === Operasi lembar worksheet per-SRU: tambah / hapus lembar ===
  const addWs2Sheet = useCallback((assetId?: string) => setWs2Sheets((prev) => appendWorksheetSheet(prev, assetId, assets)), [assets]);
  const addWs3Sheet = useCallback((assetId?: string) => setWs3Sheets((prev) => appendWorksheetSheet(prev, assetId, assets)), [assets]);
  const addWs8Sheet = useCallback((assetId?: string) => setWs8Sheets((prev) => appendWorksheetSheet(prev, assetId, assets)), [assets]);
  const removeWs2Sheet = useCallback((key: string) => {
    setWs2Sheets((prev) => (prev.length <= 1 ? prev : prev.filter((sheet) => sheet.key !== key)));
    setWs2TrackSpacings((prev) => { if (!(key in prev)) return prev; const next = { ...prev }; delete next[key]; return next; });
    setActiveWs2Key((prev) => (prev === key ? '' : prev));
  }, []);
  const removeWs3Sheet = useCallback((key: string) => {
    setWs3Sheets((prev) => (prev.length <= 1 ? prev : prev.filter((sheet) => sheet.key !== key)));
    setWs3TrackSpacings((prev) => { if (!(key in prev)) return prev; const next = { ...prev }; delete next[key]; return next; });
    setActiveWs3Key((prev) => (prev === key ? '' : prev));
  }, []);
  const removeWs8Sheet = useCallback((key: string) => {
    setWs8Sheets((prev) => (prev.length <= 1 ? prev : prev.filter((sheet) => sheet.key !== key)));
    setWs8TrackSpacings((prev) => { if (!(key in prev)) return prev; const next = { ...prev }; delete next[key]; return next; });
    setActiveWs8Key((prev) => (prev === key ? '' : prev));
  }, []);

  // Hasil Track Spacing dicatat per lembar pemiliknya (bukan satu slot global).
  const handleWS2TrackSpacingChange = useCallback((sheetKey: string, result: { platform: 'fixed-wing' | 'helicopter' | null; spacingNm: number; selection: string }) => {
    setWs2TrackSpacings((prev) => {
      const current = prev[sheetKey];
      // Bail out bila nilainya sama: prop onTrackSpacingChange adalah arrow
      // inline (identitas baru tiap render), tanpa guard ini effect worksheet
      // menembak ulang setiap render → loop update tak berhingga (React #185)
      // saat lembar dimuat dari kasus tersimpan.
      if (current && current.platform === result.platform && current.spacingNm === result.spacingNm && current.selection === result.selection) {
        return prev;
      }
      return { ...prev, [sheetKey]: result };
    });
  }, []);
  const handleWS3TrackSpacingChange = useCallback((sheetKey: string, result: { platform: 'fixed-wing' | 'helicopter' | null; heights: readonly number[]; spacingByHeight: Array<number | null> }) => {
    setWs3TrackSpacings((prev) => {
      const current = prev[sheetKey];
      const sameHeights = current
        && current.heights.length === result.heights.length
        && result.heights.every((value, index) => value === current.heights[index]);
      const sameSpacing = current
        && current.spacingByHeight.length === result.spacingByHeight.length
        && result.spacingByHeight.every((value, index) => value === current.spacingByHeight[index]);
      if (current && sameHeights && sameSpacing && current.platform === result.platform) {
        return prev;
      }
      return { ...prev, [sheetKey]: result };
    });
  }, []);
  const handleWS8TrackSpacingChange = useCallback((sheetKey: string, result: { spacingNm: number; selection: string }) => {
    setWs8TrackSpacings((prev) => {
      const current = prev[sheetKey];
      if (current && current.spacingNm === result.spacingNm && current.selection === result.selection) {
        return prev;
      }
      return { ...prev, [sheetKey]: result };
    });
  }, []);

  // === Mirror input manual lembar WS 2/3/8 → sheet.data ===
  // Worksheet melaporkan seluruh input-nya tiap perubahan (onStateChange);
  // tulis hanya bila isinya berubah (deepEqual) agar tidak loop re-render
  // (pola guard sama dengan handler Track Spacing di atas). sheet.data yang
  // selalu segar inilah yang disimpan buildState & dipulihkan saat load kasus.
  // Mirror state lengkap worksheet ASW → aswState (guard deepEqual mencegah
  // loop re-render karena identitas objek baru tiap laporan; pola sama dengan
  // mirror sheet WS 2/3/8 di bawah). Snapshot save case & ringkasan ASW efektif
  // (memo `asw`) membaca mirror ini.
  const handleAswMirror = useCallback((data: {
    observations: ASWObservation[];
    aswErr: number;
    distressTime?: string;
    datumTime?: string;
    obsIntervalMode?: '6h' | '3h';
    caseTitle?: string;
    caseNumber?: string;
    plannerName?: string;
    date?: string;
    datumNumber?: string;
  }) => {
    setAswState((prev) => (deepEqualValue(prev as unknown as Record<string, unknown>, data as unknown as Record<string, unknown>)
      ? prev
      : {
        observations: data.observations,
        aswErr: data.aswErr,
        distressTime: data.distressTime,
        datumTime: data.datumTime,
        obsIntervalMode: data.obsIntervalMode,
        caseTitle: data.caseTitle,
        caseNumber: data.caseNumber,
        plannerName: data.plannerName,
        date: data.date,
        datumNumber: data.datumNumber,
      }));
  }, []);

  const handleWS2SheetData = useCallback((sheetKey: string, data: Worksheet2InitialState) => {
    setWs2Sheets((prev) => {
      const current = prev.find((sheet) => sheet.key === sheetKey);
      if (current && deepEqualValue(current.data as Record<string, unknown>, data as Record<string, unknown>)) {
        return prev;
      }
      return prev.map((sheet) => (sheet.key === sheetKey ? { ...sheet, data } : sheet));
    });
  }, []);
  const handleWS3SheetData = useCallback((sheetKey: string, data: Worksheet3InitialState) => {
    setWs3Sheets((prev) => {
      const current = prev.find((sheet) => sheet.key === sheetKey);
      if (current && deepEqualValue(current.data as Record<string, unknown>, data as Record<string, unknown>)) {
        return prev;
      }
      return prev.map((sheet) => (sheet.key === sheetKey ? { ...sheet, data } : sheet));
    });
  }, []);
  const handleWS8SheetData = useCallback((sheetKey: string, data: Worksheet8InitialState) => {
    setWs8Sheets((prev) => {
      const current = prev.find((sheet) => sheet.key === sheetKey);
      if (current && deepEqualValue(current.data as Record<string, unknown>, data as Record<string, unknown>)) {
        return prev;
      }
      return prev.map((sheet) => (sheet.key === sheetKey ? { ...sheet, data } : sheet));
    });
  }, []);

  // Recalculate manual: remount seluruh worksheet (bump caseVersion) sehingga
  // semua lembar menghitung ulang dari nilai input terbaru (manual maupun dari
  // worksheet lain). Nilai antar worksheet yang saling terhubung (angin ASW,
  // arus laut, Ao, Fs, track spacing, aset) sudah mengalir otomatis via props.
  const handleRecalculateAll = useCallback(() => {
    setCaseVersion((version) => version + 1);
    toast.success('Semua worksheet dihitung ulang dari nilai input terbaru.');
  }, []);

  const handleApplyIntercept = useCallback((data: InterceptInput) => {
    setAiInterceptInput(data);
    setInterceptCaseVersion((version) => version + 1);
    // Kasus intercept dari AI menjadi seed: setiap tab intercept domain akan
    // memakainya sebagai input awal selama domain itu belum punya state sendiri.
    setActiveTab('intercept-udara');
    setIsAiChatOpen(false);
    toast.success('Data kasus otomatis dimasukkan ke worksheet Intercept (domain udara — tab domain lain memakai seed yang sama selama belum diisi).');
    return true;
  }, []);

  // === Fase 2: tool `set_fields` (keputusan no.5) ============================
  // Isi beberapa field TERDAFTAR sekaligus. Satu mekanisme update: merge lewat
  // setter state yang SAMA dengan handler apply AI lain (tidak ada jalur kedua).
  // Validasi nama field/tipe/enum sudah dilakukan parseSetFieldsArgs di client
  // (registry src/lib/ai/tools/setFields.ts); di sini cukup merge + guard tipis.
  // Profil IAMSAR: hasil ekstraksi AI (set_iamsar_fields) dialirkan ke form
  // asli IAMSAR lewat bridge — persist localStorage + broadcast ke form yang
  // ter-mount. TIDAK menyentuh state AusSAR (pemisahan profil tetap total).
  const handleApplyIamsarFields = useCallback((applied: { formId: string; values: Record<string, string> }): boolean => {
    if (!applied.values || Object.keys(applied.values).length === 0) return false;
    emitIamsarAiFieldUpdate(applied);
    return true;
  }, []);

  const handleApplySetFields = useCallback((applied: SetFieldsApplied): boolean => {
    const { worksheet, sruName, values } = applied;
    if (!values || Object.keys(values).length === 0) return false;
    const count = Object.keys(values).length;
    switch (worksheet) {
      case 'asw': {
        setLoadedInitialState((prev) => ({ ...prev, asw: { ...(prev?.asw ?? {}), ...values } }));
        setAswState((prev) => ({ ...prev, ...values } as typeof prev));
        break;
      }
      case 'awa': {
        setLoadedInitialState((prev) => ({ ...prev, awa: { ...(prev?.awa ?? {}), ...values } }));
        if (Array.isArray(values['observations'])) setAwaObservations(values['observations'] as AWAObservation[]);
        if (typeof values['distressAltFt'] === 'number' || typeof values['forecastSource'] === 'string' || typeof values['forecastValidTime'] === 'string') {
          setAwaContext((prev) => ({
            distressAltFt: typeof values['distressAltFt'] === 'number' ? values['distressAltFt'] as number : prev.distressAltFt,
            forecastSource: typeof values['forecastSource'] === 'string' ? values['forecastSource'] as string : prev.forecastSource,
            forecastValidTime: typeof values['forecastValidTime'] === 'string' ? values['forecastValidTime'] as string : prev.forecastValidTime,
          }));
        }
        break;
      }
      case 'aero': {
        // Search object dari AI dipetakan ke label terbaca (id kategori seperti
        // 'raft6' → 'Raft 6 person') supaya header Search object worksheet ADW
        // SAMA dengan ekstraksi AI asisten — bukan kode id mentah.
        const aeroValues = { ...values } as Record<string, unknown>;
        if (typeof aeroValues['searchObject'] === 'string' && aeroValues['searchObject'].trim() !== '') {
          aeroValues['searchObject'] = searchObjectLabel(aeroValues['searchObject'] as string);
          // Pilihan eksplisit user menang atas derivasi model (paritas
          // handleApplyAeroDrift) — kartu konfirmasi object tidak boleh
          // ditimpa nilai craftType+callsign dari payload AI.
          const resolvedObject = resolveAeroSearchObject(aeroValues['searchObject'] as string);
          if (typeof resolvedObject === 'string') {
            aeroValues['searchObject'] = resolvedObject;
          }
        }
        setAeroDraft((prev) => ({ ...(prev ?? {}), ...aeroValues } as AeroDriftInitialState));
        setLoadedInitialState((prev) => ({ ...prev, aero: { ...(prev?.aero ?? {}), ...aeroValues } } as typeof prev));
        const pos = values['incidentPos'] as { lat?: number; lng?: number } | undefined;
        if (pos && Number.isFinite(pos.lat) && Number.isFinite(pos.lng)) {
          setLkp({ lat: pos.lat as number, lng: pos.lng as number });
          setIsLkpSet(true);
        }
        break;
      }
      case 'datum': {
        // Kategori leeway yang ditulis lewat set_fields (kartu pemilihan object
        // Fase E / permintaan user di chat) = pilihan eksplisit → tandai agar
        // apply kasus berikutnya tidak menimpanya dengan tebakan model.
        const leewayPick = values['leewayObjectId'];
        if (typeof leewayPick === 'string' && LEEWAY_OBJECT_TYPES.some((t) => t.id === leewayPick)) {
          markLeewayUserPick(leewayPick);
          // Kartu konfirmasi object (kategori leeway Tabel I-1/I-2) juga
          // mengisi kotak "Search object" header ADW (permintaan operator:
          // ADW mengikuti pilihan kartu, bukan derivasi craftType+callsign).
          const leewayLabel = LEEWAY_OBJECT_TYPES.find((t) => t.id === leewayPick)?.label
            .replace(/\s*\((?:Table I-1|Table I-2)\)\s*$/i, '')
            .trim();
          if (leewayLabel) syncAeroSearchObject(leewayLabel);
        }
        setDatumState((prev) => ({ ...(prev ?? {}), ...values } as DatumInitialState));
        setLoadedInitialState((prev) => ({ ...prev, datum: { ...(prev?.datum ?? {}), ...values } } as typeof prev));
        break;
      }
      case 'land': {
        if (activeProfile.id !== 'iamsar') {
          toast.error('Worksheet land N-9/N-10 IAMSAR hanya tersedia pada profile IAMSAR.');
          break;
        }
        const current = loadIamsarFormStore();
        const next = { ...current.values };
        if (typeof values['searchObject'] === 'string') next['land.searchObject'] = values['searchObject'] as string;
        if (typeof values['heightFt'] === 'number') next['land.heightFt'] = String(values['heightFt']);
        if (typeof values['visibilityNm'] === 'number') next['land.visibilityNm'] = String(values['visibilityNm']);
        if (typeof values['terrainBandN10'] === 'string') next['land.terrainBandN10'] = values['terrainBandN10'] as string;
        if (typeof values['fatigueAssessment'] === 'string') next['land.fatigueAssessment'] = values['fatigueAssessment'] as string;
        const sruName = String(values['sruName'] ?? '').trim().toLowerCase();
        let targetColumn: number | null = null;
        if (sruName) {
          for (let column = 1; column <= 20; column += 1) {
            const designation = (next[`zta.c${column}.r1`] ?? '').trim().toLowerCase();
            const facility = (next[`zta.c${column}.r2`] ?? '').trim().toLowerCase();
            if (designation === sruName || facility === sruName) { targetColumn = column; break; }
          }
          if (!targetColumn) {
            window.alert(`SRU “${values['sruName']}” belum cocok dengan facility pada Zta. Nilai Land tersimpan sebagai input kasus, tetapi W belum diarahkan ke kolom mana pun.`);
          }
        }
        const explicitColumn = typeof values['ztaColumn'] === 'number' && Number.isInteger(values['ztaColumn'])
          && (values['ztaColumn'] as number) >= 1 && (values['ztaColumn'] as number) <= 20
          ? values['ztaColumn'] as number : null;
        if (sruName && !targetColumn && !explicitColumn) {
          saveIamsarFormStore(withIamsarStoreEdited({ ...current, values: next }));
          break;
        }
        if (explicitColumn) targetColumn = explicitColumn;
        const col = targetColumn ?? (Number(next['land.ztaColumn']) || 1);
        next['land.ztaColumn'] = String(col);
        next[`zta.c${col}.searchEnvironment`] = 'land';
        if (typeof values['fatigueAssessment'] === 'string') next[`land.c${col}.fatigue`] = values['fatigueAssessment'] as string;
        const targetLabels = [next[`zta.c${col}.r1`], next[`zta.c${col}.r2`]].map((value) => (value ?? '').trim().toLowerCase());
        for (const domain of ['udara', 'laut'] as const) {
          for (const asset of readIamsarAssetAllocPersist(domain).assets) {
            if (!targetLabels.includes(asset.name.trim().toLowerCase())) continue;
            const staleW = iamsarWs2WStoreKey(asset.id, asset.assignedSubArea ?? '');
            delete next[staleW];
            delete next[iamsarWs2MetaStoreKey(asset.id, asset.assignedSubArea ?? '')];
          }
        }
        saveIamsarFormStore(withIamsarStoreEdited({ ...current, values: next }));
        break;
      }
      case 'ws2':
      case 'ws3':
      case 'ws8': {
        if (worksheet === 'ws2' && activeProfile.id === 'iamsar') {
          const current = loadIamsarFormStore();
          const linked = { ...current.values };
          const assignmentName = (sruName ?? String(values['sruName'] ?? '')).trim().toLowerCase();
          if (values['searchEnvironment'] === 'maritime' || values['searchEnvironment'] === 'land') {
            let matchedAssignment = false;
            for (let column = 1; column <= 20; column += 1) {
              if (assignmentName && (linked[`zta.c${column}.r2`] ?? '').trim().toLowerCase() === assignmentName) {
                linked[`zta.c${column}.searchEnvironment`] = values['searchEnvironment'] as string;
                if (values['searchEnvironment'] === 'maritime') {
                  delete linked[iamsarLandWStoreKey(column)];
                  delete linked[`land.meta.zta.c${column}`];
                } else {
                  delete linked[iamsarLandWStoreKey(column)];
                  delete linked[`land.meta.zta.c${column}`];
                }
                matchedAssignment = true;
              }
            }
            if (!matchedAssignment) linked['zta.searchEnvironment'] = values['searchEnvironment'] as string;
          }
          if (typeof values['searchObject'] === 'string') linked['id.searchObject'] = values['searchObject'] as string;
          if (typeof values['visibilityIndex'] === 'number' && Number.isInteger(values['visibilityIndex'])) {
            const km = [2, 5, 10, 20, 30, 40][values['visibilityIndex'] as number];
            if (km) linked['zta.visNm'] = String(km / 1.852);
          }
          if (typeof values['selectedHeight'] === 'number') {
            const needle = assignmentName;
            for (let column = 1; column <= 20; column += 1) {
              if (needle && linked[`zta.c${column}.r2`]?.trim().toLowerCase() === needle) linked[`zta.c${column}.r7`] = String(values['selectedHeight']);
            }
          }
          if (typeof values['searchTas'] === 'number') {
            const needle = assignmentName;
            for (let column = 1; column <= 20; column += 1) {
              if (needle && linked[`zta.c${column}.r2`]?.trim().toLowerCase() === needle) linked[`zta.c${column}.r3`] = String(values['searchTas']);
            }
          }
          if (typeof values['caseWindSpeed'] === 'number' || typeof values['caseWaveHeightM'] === 'number') {
            if (window.confirm('Apakah cuaca pada soal ini adalah kondisi waktu/lokasi operasi pencarian (bukan observasi drift historis)?')) {
              if (typeof values['caseWindSpeed'] === 'number') linked['zta.windSpeedKts'] = String(values['caseWindSpeed']);
              if (typeof values['caseWaveHeightM'] === 'number') linked['zta.seaStateM'] = String(values['caseWaveHeightM']);
              if (typeof values['caseWindDirFrom'] === 'number') linked['zta.windDirectionFromDeg'] = String(values['caseWindDirFrom']);
            }
          }
          saveIamsarFormStore(withIamsarStoreEdited({ ...current, values: linked }));
        }
        // Pilihan Search object di kartu AI Asisten → SAMAKAN ke seluruh
        // worksheet ber-header object (WS2/WS3/WS8) + worksheet ADW
        // (permintaan operator: "disamakan isinya dengan yang dipilih dari
        // kartu pemilihan object"). Hanya lembar yang masih KOSONG yang diisi
        // agar pilihan spesifik per lembar tidak tertimpa; id dipetakan ke
        // label terbaca untuk header ADW.
        const caseSearchObject = typeof values['searchObject'] === 'string' ? values['searchObject'].trim() : '';
        if (caseSearchObject) {
          const validW2 = W2_TARGET_OPTIONS.some((option) => option.id === caseSearchObject);
          const validLand = LAND_SEARCH_TARGETS.some((option) => option.id === caseSearchObject);
          const validW8 = W8_TARGET_OPTIONS.some((option) => option.id === caseSearchObject);
          const fillEmpty = (current: string | undefined) => current || caseSearchObject;
          if (validW2) setWs2Sheets((prev) => prev.map((sheet) => ({ ...sheet, data: { ...sheet.data, searchObject: fillEmpty(sheet.data.searchObject) as Worksheet2InitialState['searchObject'] } })));
          if (validLand) setWs3Sheets((prev) => prev.map((sheet) => ({ ...sheet, data: { ...sheet.data, searchObject: fillEmpty(sheet.data.searchObject) } })));
          if (validW8) setWs8Sheets((prev) => prev.map((sheet) => ({ ...sheet, data: { ...sheet.data, searchObject: fillEmpty(sheet.data.searchObject) as Worksheet8InitialState['searchObject'] } })));
          const objectLabel = searchObjectLabel(caseSearchObject);
          // Worksheet ADW SELALU mengikuti pilihan kartu AI Asisten (pilihan
          // operator eksplisit = otoritatif) — tidak hanya bila masih kosong,
          // agar nilai header Search object selalu sama dengan ekstraksi AI.
          // syncAeroSearchObject juga mencatat pilihan eksplisit agar langkah
          // ADW berikutnya (derivasi craftType+callsign) tidak menimpanya.
          syncAeroSearchObject(objectLabel);
        }
        const setter = worksheet === 'ws2' ? setWs2Sheets : worksheet === 'ws3' ? setWs3Sheets : setWs8Sheets;
        setter((prev) => {
          if (prev.length === 0) return prev;
          const needle = (sruName ?? (typeof values['sruName'] === 'string' ? values['sruName'] as string : '')).toLowerCase();
          const idx = needle
            ? prev.findIndex((sheet) => sheet.label.trim().toLowerCase() === needle
              || (typeof sheet.data.sruName === 'string' && sheet.data.sruName.toLowerCase() === needle))
            : 0;
          if (idx >= 0) {
            return prev.map((sheet, i) => i === idx ? { ...sheet, data: { ...sheet.data, ...values } } : sheet);
          }
          // sruName disebut AI tetapi belum punya lembar (mis. set_fields menyusul
          // langkah ws2 yang gagal/gates) → buat lembar SRU tsb sendiri, JANGAN
          // digabung ke lembar pertama (dulu: target = 0 sehingga data SRU lain
          // salah lembar). Functional updater → aman untuk beberapa panggilan
          // set_fields dalam satu batch.
          const blank = {} as (typeof prev)[number]['data'];
          return [...prev, {
            key: `sheet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            label: needle,
            assetId: null,
            data: { ...blank, ...values },
          }];
        });
        // Search number (Figure I-12) = keputusan SATU kasus: bila AI mengisi
        // searchNumber di satu lembar, lembar SRU lain + fs Worksheet 1 ikut
        // berubah otomatis (fs 1.1 = pencarian ke-1, 1.6 ke-2, dst.).
        const searchNumberValue = values['searchNumber'];
        if (typeof searchNumberValue === 'number' && Number.isInteger(searchNumberValue) && searchNumberValue >= 1 && searchNumberValue <= 5) {
          const n = searchNumberValue as SearchNumber;
          setCaseSearchNumber(n);
          const fsForN = (WS1_FS_OPTIONS as readonly number[])[n - 1];
          if (fsForN !== undefined) setWorksheet1Fs(fsForN);
          if (worksheet !== 'ws2') setWs2Sheets((prev) => prev.map((sheet) => ({ ...sheet, data: { ...sheet.data, searchNumber: n } })));
          if (worksheet !== 'ws3') setWs3Sheets((prev) => prev.map((sheet) => ({ ...sheet, data: { ...sheet.data, searchNumber: n } })));
          if (worksheet !== 'ws8') setWs8Sheets((prev) => prev.map((sheet) => ({ ...sheet, data: { ...sheet.data, searchNumber: n } })));
        }
        break;
      }
      case 'ws4': {
        setWs4State((prev) => ({ ...(prev ?? {}), ...values } as Worksheet4InitialState));
        break;
      }
      case 'assets': {
        setAssets((prev) => {
          const name = (sruName ?? (typeof values['name'] === 'string' ? values['name'] as string : '')).toLowerCase();
          if (!name) return prev;
          return prev.map((asset) => asset.name.toLowerCase() === name.toLowerCase() ? { ...asset, ...values } : asset);
        });
        break;
      }
      case 'pattern': {
        for (const [key, value] of Object.entries(values)) {
          if (key === 'patternType' && typeof value === 'string') setPatternType(value as SearchPatternType);
          else if (key === 'patternTurn' && (value === 'right' || value === 'left')) setPatternTurn(value);
          else if (key === 'tsReturn' && typeof value === 'boolean') setTsReturn(value);
          else if (key === 'patternLandHeight' && typeof value === 'number') setPatternLandHeight(value);
          else if (key === 'patternOrientationText' && typeof value === 'string') setPatternOrientationText(value);
          else if (key === 'patternEnvironment' && (value === 'water' || value === 'land')) setPatternEnvironment(value);
          else if (key === 'sectorAngleText' && typeof value === 'string') setSectorAngleText(value);
          else if (key === 'sectorLegLengthText' && typeof value === 'string') setSectorLegLengthText(value);
          else if (key === 'sectorLegCountText' && typeof value === 'string') setSectorLegCountText(value);
          else if (key === 'trackLineLengthText' && typeof value === 'string') setTrackLineLengthText(value);
          else if (key === 'tsReturnOffsetText' && typeof value === 'string') setTsReturnOffsetText(value);
        }
        break;
      }
      case 'intercept': {
        // AI menulis ke domain tab intercept yang SEDANG dibuka (default udara).
        const domain = domainFromTabValue(activeTab, 'intercept') ?? 'udara';
        setInterceptStates((prev) => {
          const merged = { ...(prev[domain] ?? {}), ...values } as InterceptInput;
          return merged.target && merged.sru ? { ...prev, [domain]: merged } : prev;
        });
        setAiInterceptInput(null);
        break;
      }
      case 'lkp': {
        const lat = typeof values['lat'] === 'number' ? values['lat'] as number : Number.NaN;
        const lng = typeof values['lng'] === 'number' ? values['lng'] as number : Number.NaN;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
        setLkp({ lat, lng });
        setIsLkpSet(true);
        break;
      }
      case 'briefing': {
        setBriefingState((prev) => ({ ...(prev ?? {}), ...values } as Record<string, string>));
        break;
      }
      case 'renops': {
        // AI menulis RENOPS ke domain tab yang sedang dibuka (default udara).
        const domain = domainFromTabValue(activeTab, 'renops') ?? 'udara';
        setRenopsStates((prev) => ({ ...prev, [domain]: { ...(prev[domain] ?? {}), ...values } as Record<string, string> }));
        break;
      }
      default:
        return false;
    }
    setCaseVersion((v) => v + 1);
    toast.success(`AI mengisi ${count} field pada ${worksheet.toUpperCase()}${sruName ? ` (${sruName})` : ''}.`);
    return true;
  }, [activeTab, markLeewayUserPick, syncAeroSearchObject]);
  // Latest-ref untuk undo batch AI (effect — ref tidak boleh ditulis saat render).
  useEffect(() => {
    handleApplySetFieldsRef.current = handleApplySetFields;
  });

  // === Fase 3: terapkan langkah hasil parse-case (buildApplyPlan) lewat handler
  // apply yang SAMA di atas (keputusan no.5 — satu mekanisme update; payload
  // langkah PERSIS bentuk payload handler). Urutan mengikuti rantai worksheet:
  // ASW → AWA → ADW → Datum → lembar WS 2/WS 8 → Alokasi Aset.
  const handleApplyCaseSteps = useCallback((steps: CaseApplyStep[]): { applied: string[]; failed: string[] } => {
    const applied: string[] = [];
    const failed: string[] = [];
    for (const step of steps) {
      try {
        switch (step.worksheet) {
          case 'asw':
            handleApplyASW(step.payload as Parameters<typeof handleApplyASW>[0]);
            break;
          case 'awa':
            handleApplyAWA(step.payload as Parameters<typeof handleApplyAWA>[0]);
            break;
          case 'aero':
            handleApplyAeroDrift(step.payload as AeroDriftInitialState);
            break;
          case 'datum': {
            const payload = step.payload as Parameters<typeof handleApplyDatum>[0];
            // Pengaman ganda: drift interval WAJIB angka (hasil fungsi resmi
            // computeASW di buildApplyPlan — tidak pernah dikarang).
            if (!Number.isFinite(payload.driftInterval) || (payload.driftInterval ?? 0) <= 0) {
              failed.push(step.id);
              continue;
            }
            handleApplyDatum(payload);
            break;
          }
          case 'ws2':
            handleApplyWS2(step.payload as Worksheet2InitialState);
            break;
          case 'ws3':
            handleApplyWS3(step.payload as Worksheet3InitialState);
            break;
          case 'ws8':
            handleApplyWS8(step.payload as Worksheet8InitialState);
            break;
          case 'assets':
            handleApplyAssetAllocation(step.payload as unknown as AssetAllocationCaseInput);
            break;
          default:
            failed.push(step.id);
            continue;
        }
        applied.push(step.id);
      } catch (error) {
        console.warn(`[parse-case apply] Langkah ${step.id} gagal:`, error);
        failed.push(step.id);
      }
    }
    if (applied.length > 0) {
      toast.success(`Kasus ekstraksi diterapkan: ${applied.length} langkah (${[...new Set(steps.filter((s) => applied.includes(s.id)).map((s) => s.worksheet))].join(', ')}).`);
    }
    return { applied, failed };
  }, [handleApplyASW, handleApplyAWA, handleApplyAeroDrift, handleApplyDatum, handleApplyWS2, handleApplyWS3, handleApplyWS8, handleApplyAssetAllocation]);

  // === Sinkronisasi nilai bersama antar worksheet (satu keputusan kasus) ===
  // 1) fs Worksheet 1 ↔ search number Figure I-12 (WS 2/WS 3/WS 8):
  //    fs 1.1 = pencarian ke-1 (First), 1.6 = ke-2 (Second), 2.0 = ke-3,
  //    2.3 = ke-4, 2.5 = ke-5. Mengubah fs di WS 1 mengubah urutan pencarian
  //    di lembar lain, dan sebaliknya.
  const handleWorksheet1FsChange = useCallback((fs: number) => {
    setWorksheet1Fs(fs);
    const idx = (WS1_FS_OPTIONS as readonly number[]).indexOf(fs);
    if (idx >= 0) setCaseSearchNumber((idx + 1) as SearchNumber);
  }, []);
  const handleCaseSearchNumberChange = useCallback((n: SearchNumber) => {
    setCaseSearchNumber(n);
    const fsForN = (WS1_FS_OPTIONS as readonly number[])[n - 1];
    if (fsForN !== undefined) setWorksheet1Fs(fsForN);
  }, []);
  // 2) Search plan A/B/C bersama: AWA/ASW/ADW menampilkan pilihan yang sama —
  //    default 'A' (pencarian pertama); klik di salah satu worksheet diteruskan
  //    ke dua worksheet lain lewat state halaman (searchPlanCase).


  useEffect(() => {
    if (datumState?.driftInterval) {
      setDriftIntervalForWeather(datumState.driftInterval);
    }
  }, [datumState?.driftInterval]);

  // Luas Search Area dari Worksheet 1 (Ao) — diambil dari ws1Computed (satu
  // sumber gambar peta) agar SELALU segar: state worksheet1Ao hanya diperbarui
  // selagi tab WS 1 terpasang, jadi Ao/kotak hijau/pola akan beku bila Fs atau
  // data datum berubah dari jalur lain (tool AI, tab lain).
  const ws1Ao = ws1Computed.areaSquareNM2;

  // Titik Datum B (Panduan Datum Worksheet 1 §4.7.60): midpoint geodesik garis
  // L–R dari Worksheet 1; fallback ke rata-rata Datum Left/Right (K-13).
  const datumCenterPoint: LatLng = useMemo(() => {
    if (ws1Map) return ws1Map.datumB;
    if (!datumResults) return lkp;
    return {
      lat: (datumResults.datumLeft.lat + datumResults.datumRight.lat) / 2,
      lng: (datumResults.datumLeft.lng + datumResults.datumRight.lng) / 2,
    };
  }, [datumResults, lkp, ws1Map]);

  // Arah drift dari LKP ke titik Datum (°T)
  const driftOrientationDeg = useMemo(() => {
    if (!datumResults) return 90;
    const dist = distanceNm(lkp, datumCenterPoint);
    if (dist < 0.01) return 90;
    return bearingDeg(lkp, datumCenterPoint);
  }, [lkp, datumCenterPoint, datumResults]);

  // Heading pola (°T) otomatis disamakan dengan kemiringan kotak Search Area
  // (searah drift LKP → Datum) — pengguna tidak perlu menyalin manual dari
  // planner; setiap perubahan arah drift langsung mengikuti ke field ini.
  // Field tetap bisa diisi manual, tapi akan tersinkron ulang saat drift berubah.
  useEffect(() => {
    setPatternOrientationText(driftOrientationDeg.toFixed(1));
  }, [driftOrientationDeg]);

  // Ukuran sisi Search Area berbentuk persegi (Square: Panjang = Lebar = Sisi S).
  // Ao Worksheet 1 adalah sumber kanonik (dipakai WS 2/WS 8/Alokasi Aset) —
  // perubahan Fs di WS 1 langsung mengubah ukuran pola di peta laut. Ao WS 3
  // hanya fallback bila WS 1 belum menghitung (ws1Ao = 0).
  const searchSquareSide = useMemo(() => {
    if (ws1Ao > 0) {
      return Number(Math.sqrt(ws1Ao).toFixed(2));
    }
    if (searchResults?.Ao && searchResults.Ao > 0) {
      return Number(Math.sqrt(searchResults.Ao).toFixed(2));
    }
    if (searchResults?.searchAreaLength && searchResults?.searchAreaWidth) {
      return Number(Math.max(searchResults.searchAreaLength, searchResults.searchAreaWidth).toFixed(2));
    }
    return 0;
  }, [searchResults, ws1Ao]);

  // Search Area parameters (Persegi dengan kemiringan searah drift dari LKP ke Datum)
  const searchAreaCenter = ws1Ao > 0 ? datumCenterPoint : (searchResults?.searchAreaCenter ?? datumCenterPoint);
  const searchAreaLength = searchSquareSide;
  const searchAreaWidth = searchSquareSide;
  const searchAreaOrientation = driftOrientationDeg;
  const patternSruRecord = patternAssetId === '__case-derived__' ? undefined : assets.find((asset) => asset.id === patternAssetId) ?? assets[0];
  // Lembar aktif per worksheet (tampilan tab): lembar terpilih pengguna, atau lembar pertama.
  const shownWs2Key = ws2Sheets.some((sheet) => sheet.key === activeWs2Key) ? activeWs2Key : ws2Sheets[0]?.key ?? '';
  const shownWs3Key = ws3Sheets.some((sheet) => sheet.key === activeWs3Key) ? activeWs3Key : ws3Sheets[0]?.key ?? '';
  const shownWs8Key = ws8Sheets.some((sheet) => sheet.key === activeWs8Key) ? activeWs8Key : ws8Sheets[0]?.key ?? '';
  // === Resolusi lembar per-SRU untuk tab Search Pattern ===
  // Pilih lembar yang cocok dengan SRU terpilih: ikatan assetId langsung
  // terlebih dahulu, lalu kecocokan jenis/platform, lalu lembar pertama
  // (turunan kasus). 1 alut = 1 lembar — tiap SRU memakai S dari lembar sendiri.
  const patternWs2Sheet = patternSruRecord
    ? ws2Sheets.find((sheet) => sheet.assetId === patternSruRecord.id)
      ?? ws2Sheets.find((sheet) => (sheet.data.searchPlatform === 'helicopter' ? 'helicopter' : sheet.data.searchPlatform === 'fixed-wing' ? 'fixed-wing-aircraft' : undefined) === patternSruRecord.type)
      ?? ws2Sheets[0]
    : ws2Sheets[0];
  const patternWs3Sheet = patternSruRecord
    ? ws3Sheets.find((sheet) => sheet.assetId === patternSruRecord.id)
      ?? ws3Sheets.find((sheet) => (sheet.data.searchPlatform === 'helicopter' ? 'helicopter' : sheet.data.searchPlatform === 'fixed-wing' ? 'fixed-wing-aircraft' : undefined) === patternSruRecord.type)
      ?? ws3Sheets[0]
    : ws3Sheets[0];
  const patternWs8Sheet = patternSruRecord
    ? ws8Sheets.find((sheet) => sheet.assetId === patternSruRecord.id)
      ?? ws8Sheets.find((sheet) => sheet.data.sruType === patternSruRecord.type)
      ?? ws8Sheets[0]
    : ws8Sheets[0];
  // Nilai track spacing efektif per worksheet — diambil dari lembar SRU terpilih.
  const ws2TrackSpacing = patternWs2Sheet ? ws2TrackSpacings[patternWs2Sheet.key] ?? null : null;
  const ws3TrackSpacing = patternWs3Sheet ? ws3TrackSpacings[patternWs3Sheet.key] ?? null : null;
  const ws8TrackSpacing = patternWs8Sheet ? ws8TrackSpacings[patternWs8Sheet.key] ?? null : null;
  // Spacing (S) per aset dari worksheet sumbernya sesuai routing Panduan Agent:
  // alat udara (fixed-wing/helikopter) → lembar WS 2, alat laut (kapal/RIB/Sea
  // Rider) → lembar WS 8. Dipakai Worksheet Alokasi Aset untuk mengisi Track
  // Spacing S per SRU otomatis. Urutan pencocokan lembar: (1) terikat assetId,
  // (2) platform/jenis alut sama, (3) bila domain itu punya tepat 1 lembar dan
  // tepat 1 aset (kasus tunggal, lembar default "SRU 1" tak terikat).
  const assetWorksheetSpacing = useMemo<Record<string, { spacingNm: number; source: 'ws2' | 'ws3' | 'ws8'; sourceLabel: string }>>(() => {
    const map: Record<string, { spacingNm: number; source: 'ws2' | 'ws3' | 'ws8'; sourceLabel: string }> = {};
    const countByDomain = (domain: 'udara' | 'laut') => assets.filter((a) => assetDomain(a.type) === domain).length;
    for (const asset of assets) {
      const isAir = assetDomain(asset.type) === 'udara';
      // Routing S sesuai Panduan (permintaan operator): SRU udara pencarian di
      // LAUT → Worksheet 2, SRU udara pencarian di DARAT → Worksheet 3,
      // SRU laut → Worksheet 8.
      const useWs3 = isAir && lkpOnLand === true;
      // Cabang WS 2 (udara laut), WS 3 (udara darat) dan WS 8 (laut) dipisah
      // agar tipe data lembar tetap tepat (Worksheet2/3/8InitialState).
      const sheet = !isAir
        ? ws8Sheets.find((s) => s.assetId === asset.id)
          ?? ws8Sheets.find((s) => s.data.sruType === asset.type)
          ?? (ws8Sheets.length === 1 && countByDomain('laut') === 1 ? ws8Sheets[0] : undefined)
        : useWs3
          ? ws3Sheets.find((s) => s.assetId === asset.id)
            ?? ws3Sheets.find((s) => (s.data.searchPlatform === 'helicopter' ? 'helicopter' : s.data.searchPlatform === 'fixed-wing' ? 'fixed-wing-aircraft' : undefined) === asset.type)
            ?? (ws3Sheets.length === 1 && countByDomain('udara') === 1 ? ws3Sheets[0] : undefined)
          : ws2Sheets.find((s) => s.assetId === asset.id)
            ?? ws2Sheets.find((s) => (s.data.searchPlatform === 'helicopter' ? 'helicopter' : s.data.searchPlatform === 'fixed-wing' ? 'fixed-wing-aircraft' : undefined) === asset.type)
            ?? (ws2Sheets.length === 1 && countByDomain('udara') === 1 ? ws2Sheets[0] : undefined);
      if (!sheet) continue;
      if (useWs3) {
        // WS 3: S per ketinggian (spacingByHeight) — pakai ketinggian pola aktif
        // (patternLandHeight); bila tidak ada, ketinggian pertama yang berisi S.
        const ts3 = ws3TrackSpacings[sheet.key];
        if (ts3) {
          const idx = ts3.heights.indexOf(patternLandHeight ?? -1);
          const candidate = idx >= 0 ? ts3.spacingByHeight[idx] ?? null : null;
          const fallbackIdx = candidate == null ? ts3.spacingByHeight.findIndex((v) => typeof v === 'number' && v > 0) : -1;
          const s3 = candidate ?? (fallbackIdx >= 0 ? ts3.spacingByHeight[fallbackIdx] : null);
          if (typeof s3 === 'number' && s3 > 0) {
            const heightFt = idx >= 0 ? ts3.heights[idx] : fallbackIdx >= 0 ? ts3.heights[fallbackIdx] : null;
            map[asset.id] = {
              spacingNm: s3,
              source: 'ws3',
              sourceLabel: `Worksheet 3${heightFt != null ? ` · ${heightFt.toLocaleString('id-ID')} ft` : ''}`,
            };
          }
        }
        continue;
      }
      const ts = isAir ? ws2TrackSpacings[sheet.key] : ws8TrackSpacings[sheet.key];
      if (ts && ts.spacingNm > 0) {
        const source = isAir ? 'ws2' : 'ws8';
        const selection = (ts as { selection?: string }).selection ?? '';
        map[asset.id] = {
          spacingNm: ts.spacingNm,
          source,
          sourceLabel: `Worksheet ${source === 'ws2' ? '2' : '8'}${selection ? ` · ${selection}` : ''}`,
        };
      }
    }
    return map;
  }, [assets, ws2Sheets, ws3Sheets, ws8Sheets, ws2TrackSpacings, ws3TrackSpacings, ws8TrackSpacings, lkpOnLand, patternLandHeight]);
  const caseDerivedSruType = patternWorksheetSource === 'ws8'
    ? patternWs8Sheet?.data.sruType
    : patternWorksheetSource === 'ws2'
      ? patternWs2Sheet?.data.searchPlatform === 'helicopter' ? 'helicopter' : patternWs2Sheet?.data.searchPlatform === 'fixed-wing' ? 'fixed-wing-aircraft' : undefined
      : patternWorksheetSource === 'ws3'
        ? patternWs3Sheet?.data.searchPlatform === 'helicopter' ? 'helicopter' : patternWs3Sheet?.data.searchPlatform === 'fixed-wing' ? 'fixed-wing-aircraft' : undefined
        : undefined;
  const patternSruType = patternSruRecord?.type ?? caseDerivedSruType;
  const patternAssetIsAir = patternSruType === 'helicopter' || patternSruType === 'fixed-wing-aircraft';
  const selectedPatternSource = patternSruRecord
    ? patternAssetIsAir
      ? patternEnvironment === 'land' ? 'ws3' : patternEnvironment === 'water' ? 'ws2' : patternWorksheetSource === 'ws2' || patternWorksheetSource === 'ws3' ? patternWorksheetSource : ''
      : 'ws8'
    : patternWorksheetSource;
  const primaryIsAir = selectedPatternSource === 'ws2' || selectedPatternSource === 'ws3' || (!selectedPatternSource && patternAssetIsAir);
  const primaryWorksheetPlatform = patternSruType === 'helicopter' ? 'helicopter'
    : patternSruType === 'fixed-wing-aircraft' ? 'fixed-wing'
      : selectedPatternSource === 'ws2' ? ws2TrackSpacing?.platform ?? null
        : selectedPatternSource === 'ws3' ? ws3TrackSpacing?.platform ?? null : null;
  const ws3HeightIndex = ws3TrackSpacing?.heights.indexOf(patternLandHeight ?? -1) ?? -1;
  const ws3SelectedSpacing = ws3HeightIndex >= 0 ? ws3TrackSpacing?.spacingByHeight[ws3HeightIndex] ?? null : null;
  const wsPlatformMatches = (worksheetPlatform: 'fixed-wing' | 'helicopter' | null | undefined) => !patternSruRecord || (patternAssetIsAir && worksheetPlatform === primaryWorksheetPlatform);
  const trackSpacing = selectedPatternSource === 'ws2' && wsPlatformMatches(ws2TrackSpacing?.platform)
    ? ws2TrackSpacing?.spacingNm ?? 0
    : selectedPatternSource === 'ws3' && wsPlatformMatches(ws3TrackSpacing?.platform)
      ? ws3SelectedSpacing ?? 0
      : selectedPatternSource === 'ws8' && (!patternSruRecord || !patternAssetIsAir)
        ? ws8TrackSpacing?.spacingNm ?? 0
        : 0;
  const patternSpacingSource = trackSpacing > 0
    ? selectedPatternSource === 'ws2' ? `Worksheet 2 · ${ws2TrackSpacing?.selection ?? ''}`
      : selectedPatternSource === 'ws3' ? `Worksheet 3 · ${patternLandHeight ?? ''} ft`
        : selectedPatternSource === 'ws8' ? `Worksheet 8 · ${ws8TrackSpacing?.selection ?? ''}` : ''
    : '';
  const caseSruTypeName: Record<string, string> = {
    'fixed-wing-aircraft': 'Pesawat fixed wing', helicopter: 'Helikopter',
    'rescue-vessel': 'Kapal SAR', 'patrol-boat': 'Kapal patroli', rib: 'RIB', 'sea-rider': 'Sea Rider',
  };
  // Opsi SRU untuk bar lembar worksheet: udara → WS 2/WS 3, kapal/perahu → WS 8.
  const airAssetOptions = assets
    .filter((asset) => asset.type === 'helicopter' || asset.type === 'fixed-wing-aircraft')
    .map((asset) => ({ id: asset.id, label: asset.name?.trim() || caseSruTypeName[asset.type] || asset.type }));
  const vesselAssetOptions = assets
    .filter((asset) => asset.type === 'rescue-vessel' || asset.type === 'patrol-boat' || asset.type === 'rib' || asset.type === 'sea-rider')
    .map((asset) => ({ id: asset.id, label: asset.name?.trim() || caseSruTypeName[asset.type] || asset.type }));
  const patternSruName = patternSruRecord?.name ?? (patternSruType ? caseSruTypeName[patternSruType] ?? 'SRU dari analisis kasus' : 'SRU dari analisis kasus');
  const patternSpeedKts = patternSruRecord?.transitSpeedKts ?? 0;
  // Field kosong (mis. setelah reset kasus tanpa perubahan drift) tetap
  // mengikuti kemiringan kotak search area — konsisten dengan sinkronisasi
  // otomatis di atas.
  const patternOrientation = patternOrientationText.trim() === '' ? driftOrientationDeg : Number(patternOrientationText);

  // === Multi-Unit Search Pattern (AusSAR) ===
  // Roster SRU multi-unit: tiap SRU memakai S dari lembar worksheet sumbernya
  // (WS 2 udara di laut / WS 8 kapal). Kapal tanpa S default rescue-only
  // (rute tengah, tanpa S). Pencarian darat (WS 3 per-SRU) belum masuk formasi
  // multi-unit — pola tunggal tetap menangani itu dengan S WS 3.
  const multiPatternSruInputs = useMemo<MultiUnitSruInput[]>(() => {
    const colors = assignSruColors(assets.map((asset) => asset.id));
    return assets.map((asset) => {
      const domain = assetDomain(asset.type);
      const spacing = assetWorksheetSpacing[asset.id] ?? null;
      const defaultRole: 'search' | 'rescue-only' = domain === 'laut' && !spacing ? 'rescue-only' : 'search';
      return {
        id: asset.id,
        callsign: asset.name?.trim() || asset.id,
        domain,
        role: multiSruRoles[asset.id] ?? defaultRole,
        trackSpacingNm: spacing?.spacingNm ?? null,
        worksheetSource: spacing?.sourceLabel ?? null,
        searchSpeedKts: asset.searchSpeedKts || asset.transitSpeedKts || 0,
        color: colors[asset.id] ?? '#0e7490',
      };
    });
  }, [assets, assetWorksheetSpacing, multiSruRoles]);

  const multiPatternResult: MultiUnitPatternResult | null = useMemo(() => {
    if (!multiPatternMode) return null;
    const included = multiPatternSruInputs.filter((sru) => !multiSruDisabled[sru.id]);
    if (included.length === 0) return null;
    return generateMultiUnitPattern({
      mode: multiPatternMode,
      center: searchAreaCenter,
      lengthNm: searchAreaLength,
      widthNm: searchAreaWidth,
      // Kemiringan pola mengikuti arah drift LKP → Datum (field heading pola
      // tetap bisa dioverride operator — nilai yang sama dipakai pola tunggal).
      orientationDeg: Number.isFinite(patternOrientation) ? patternOrientation : driftOrientationDeg,
      srus: included,
      oscSruId: multiOscAssetId || null,
    });
  }, [multiPatternMode, multiPatternSruInputs, multiSruDisabled, searchAreaCenter, searchAreaLength, searchAreaWidth, patternOrientation, driftOrientationDeg, multiOscAssetId]);
  const multiPatternActive = !!multiPatternResult && multiPatternResult.tracks.length > 0;

  // Sumber navigasi worksheet asli → vektor peta (blink oranye). DIDEKLARASI
  // DI AWAL karena dipakai companion peta pada tab Semua Worksheet (memo
  // allWsSections di bawah).
  const [blinkSource, setBlinkSource] = useState<{ target: string; vectorId: string; ts: number } | null>(null);

  // Search Pattern generation
  const searchPatternResult: SearchPatternResult = useMemo(() => {
    if (!(searchSquareSide > 0)) {
      return {
        type: patternType,
        name: '-',
        code: '-',
        csp: searchAreaCenter,
        exitPoint: searchAreaCenter,
        waypoints: [],
        segments: [],
        totalDistanceNm: 0,
        estimatedHours: 0,
        description: 'Search Area persegi belum tersedia dari Worksheet 1.',
      };
    }
    if (patternOrientation === null || !Number.isFinite(patternOrientation) || patternOrientation < 0 || patternOrientation >= 360) {
      return {
        type: patternType, name: 'Search Pattern', code: patternType, csp: searchAreaCenter, exitPoint: searchAreaCenter,
        waypoints: [], segments: [], totalDistanceNm: 0, estimatedHours: 0,
        description: 'Masukkan heading True pola dari rencana planner (0° sampai kurang dari 360°).',
      };
    }
    const generated = generateSearchPattern(
      {
        type: patternType,
        center: searchAreaCenter,
        lengthNm: searchAreaLength,
        widthNm: searchAreaWidth,
        orientationDeg: patternOrientation,
        trackSpacingNm: trackSpacing,
        turnDirection: patternTurn,
        tsReturn,
        sectorAngleDeg: Number(sectorAngleText) || undefined,
        sectorLegLengthNm: Number(sectorLegLengthText) || undefined,
        sectorLegCount: Number(sectorLegCountText) || undefined,
        trackLineLengthNm: Number(trackLineLengthText) || undefined,
        tsReturnOffsetNm: Number(tsReturnOffsetText) || undefined,
      },
      patternSpeedKts
    );
    const clipped = clipSearchPatternToSquare(generated, searchAreaCenter, searchSquareSide, searchAreaOrientation);
    return clipped.segments.length > 0
      ? {
        ...clipped,
        description: `${clipped.description} CSP: ${formatDMS(clipped.csp.lat, false)}, ${formatDMS(clipped.csp.lng, true)}. Exit Point: ${formatDMS(clipped.exitPoint.lat, false)}, ${formatDMS(clipped.exitPoint.lng, true)}.`,
      }
      : { ...clipped, description: `${generated.description} Tidak ada segmen lintasan yang berada di dalam Search Area persegi.` };
  }, [
    patternType,
    searchAreaCenter,
    searchAreaLength,
    searchAreaWidth,
    searchSquareSide,
    searchAreaOrientation,
    patternOrientation,
    trackSpacing,
    patternTurn,
    tsReturn,
    sectorAngleText,
    sectorLegLengthText,
    sectorLegCountText,
    trackLineLengthText,
    tsReturnOffsetText,
    patternSpeedKts,
  ]);

  const csp = searchPatternResult.csp;
  const exitPoint = searchPatternResult.exitPoint;

  // === DETEKSI OTOMATIS LAUT/DARAT (permintaan operator: apabila SRU hanya
  // mencari di area laut, Worksheet 3 darat tidak perlu diisi). Sampel
  // koordinat SEARCH PATTERN — CSP, exit, waypoint, ujung + tengah tiap leg
  // (pola tunggal & multi-SRU) — diuji ke polygon darat Natural Earth
  // (seaLandDetection: "di cek di peta" tanpa server peta eksternal).
  const seaLandSamplePoints = useMemo(() => {
    const pts: Array<{ lat: number; lng: number }> = [];
    const push = (p: { lat: number; lng: number } | null | undefined) => {
      if (p && Number.isFinite(p.lat) && Number.isFinite(p.lng)) pts.push({ lat: p.lat, lng: p.lng });
    };
    const pushLeg = (from: { lat: number; lng: number }, to: { lat: number; lng: number }) => {
      push(from);
      push(to);
      push({ lat: (from.lat + to.lat) / 2, lng: (from.lng + to.lng) / 2 });
    };
    for (const seg of searchPatternResult.segments) pushLeg(seg.from, seg.to);
    searchPatternResult.waypoints.forEach(push);
    push(searchPatternResult.csp);
    push(searchPatternResult.exitPoint);
    if (multiPatternActive && multiPatternResult) {
      for (const track of multiPatternResult.tracks) {
        track.legs.forEach((leg) => pushLeg(leg.from, leg.to));
        track.waypoints.forEach(push);
        push(track.csp);
        push(track.exitPoint);
      }
    }
    return pts;
  }, [searchPatternResult, multiPatternResult, multiPatternActive]);

  const [seaLandCheck, setSeaLandCheck] = useState<{ status: 'idle' | 'loading' | 'done' | 'error'; verdict: SeaLandVerdict | null }>({ status: 'idle', verdict: null });
  useEffect(() => {
    if (seaLandSamplePoints.length === 0) {
      setSeaLandCheck((cur) => (cur.status === 'idle' && cur.verdict === null ? cur : { status: 'idle', verdict: null }));
      return;
    }
    let cancelled = false;
    setSeaLandCheck({ status: 'loading', verdict: null });
    detectSeaLand(seaLandSamplePoints)
      .then((verdict) => {
        if (!cancelled) setSeaLandCheck(verdict ? { status: 'done', verdict } : { status: 'error', verdict: null });
      })
      .catch(() => {
        if (!cancelled) setSeaLandCheck({ status: 'error', verdict: null });
      });
    return () => {
      cancelled = true;
    };
  }, [seaLandSamplePoints]);

  // Konteks pencarian udara otomatis dari hasil deteksi peta — HANYA bila
  // operator/AI belum memilih (state kosong); pilihan eksplisit tak ditimpa.
  useEffect(() => {
    const verdict = seaLandCheck.verdict;
    if (seaLandCheck.status !== 'done' || !verdict) return;
    setPatternEnvironment((cur) => (cur === '' ? verdict : cur));
  }, [seaLandCheck]);

  // Deteksi otomatis peta: LKP (hasil ADW) di darat? — menentukan urutan
  // tab "Semua Worksheet" versi DARAT (AWA → ADW → WS 4 → WS 3 → Alokasi
  // Aset Udara → Renops → Briefing). Deteksi pakai polygon darat Natural
  // Earth (seaLandDetection — mekanisme yang sama dengan banner WS 3).
  useEffect(() => {
    let cancelled = false;
    preloadSeaLandData()
      .then((rings) => {
        if (cancelled) return;
        setLkpOnLand(rings ? pointIsOnLand(lkp.lat, lkp.lng, rings) : null);
      })
      .catch(() => {
        if (!cancelled) setLkpOnLand(null);
      });
    return () => {
      cancelled = true;
    };
  }, [lkp.lat, lkp.lng]);


  // Complete Asset Allocation Summary
  const assetSummary = useMemo(() => {
    return calculateAssetAllocationSummary(assets, csp, exitPoint, ws1Ao);
  }, [assets, csp, exitPoint, ws1Ao]);

  // === EST (Effective Search Time, jam) per SRU dari Worksheet Alokasi Aset ===
  // Sumber nilai "Total Search Hours Available" WS 2/WS 3 (alut udara) & WS 8
  // (alut laut): EST dihitung per alut di lembar alokasi (0.85 × OSE) lalu
  // disinkronkan ke lembar worksheet SRU pemiliknya.
  const assetEstHours = useMemo<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const asset of assets) {
      const est = calculateSruAsset(asset, csp, exitPoint).effectiveSearchHours;
      if (Number.isFinite(est) && est > 0) map[asset.id] = est;
    }
    return map;
  }, [assets, csp, exitPoint]);

  // Pencocokan lembar worksheet → aset alokasi (pola sama dengan
  // assetWorksheetSpacing): (1) ikatan assetId langsung, (2) kecocokan
  // platform/jenis alut, (3) fallback kasus tunggal (1 lembar & 1 aset pada
  // domain itu). Hasilnya EST + nama SRU per lembar untuk sinkronisasi otomatis.
  const sheetEstFromAssets = useCallback(
    (sheets: Array<{ key: string; assetId: string | null; data: { searchPlatform?: string; sruType?: string } }>, domain: 'udara' | 'laut') => {
      const map: Record<string, { hours: number; assetName: string }> = {};
      const domainAssets = assets.filter((a) => assetDomain(a.type) === domain);
      for (const sheet of sheets) {
        const asset = domainAssets.find((a) => a.id === sheet.assetId)
          ?? domainAssets.find((a) => domain === 'udara'
            ? (sheet.data.searchPlatform === 'helicopter' ? 'helicopter' : sheet.data.searchPlatform === 'fixed-wing' ? 'fixed-wing-aircraft' : undefined) === a.type
            : sheet.data.sruType === a.type)
          ?? (sheets.length === 1 && domainAssets.length === 1 ? domainAssets[0] : undefined);
        const hours = asset ? assetEstHours[asset.id] : undefined;
        if (asset && hours && hours > 0) {
          map[sheet.key] = { hours, assetName: asset.name?.trim() || caseSruTypeName[asset.type] || asset.type };
        }
      }
      return map;
    },
    [assets, assetEstHours]
  );
  const ws2SheetEst = useMemo(() => sheetEstFromAssets(ws2Sheets, 'udara'), [sheetEstFromAssets, ws2Sheets]);
  const ws3SheetEst = useMemo(() => sheetEstFromAssets(ws3Sheets, 'udara'), [sheetEstFromAssets, ws3Sheets]);
  const ws8SheetEst = useMemo(() => sheetEstFromAssets(ws8Sheets, 'laut'), [sheetEstFromAssets, ws8Sheets]);

  // Map view center
  const mapCenter: LatLng = useMemo(() => {
    if (datumData && datumResults) {
      return {
        lat: (datumData.start.lat + datumCenterPoint.lat * 2) / 3,
        lng: (datumData.start.lng + datumCenterPoint.lng * 2) / 3,
      };
    }
    return lkp;
  }, [datumData, datumResults, lkp, datumCenterPoint]);

  // Click on map to set LKP or SRU Base
  const handleMapClick = useCallback(
    (latlng: LatLng) => {
      if (pickMode) {
        setLkp(latlng);
        setIsLkpSet(true);
        setPickMode(false);
      } else if (pickSruMode) {
        // Update home base of primary SRU
        setAssets((prev) =>
          prev.map((a, i) => (i === 0 ? { ...a, homeBasePos: latlng } : a))
        );
        setPickSruMode(false);
      }
    },
    [pickMode, pickSruMode]
  );

  const handleInteractiveMapClick = useCallback((latlng: LatLng) => {
    if (mainMapToolMode === 'drop') {
      const id = `worksheet-map-point-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setMainMapDroppedPoints((points) => [...points, { id, position: latlng }]);
      setSelectedMainMapPointId(id);
      return;
    }
    handleMapClick(latlng);
  }, [mainMapToolMode, handleMapClick]);

  // Map markers: LKP, Titik L/R, Datum B, CSP, Exit Point, dan SRU Home Bases.
  // Label permanen dibuat singkat (permintaan pengguna); rincian koordinat
  // tetap tersedia pada tooltip hover & kotak koordinat cetak peta A3.
  const markers: MapMarker[] = useMemo(() => {
    const list: MapMarker[] = [];
    // LKP — hanya saat benar-benar ditetapkan (isLkpSet): sebelumnya marker
    // LKP & Datum selalu digambar di (0,0) walau tanpa data — terlihat seperti
    // sisa gambaran yang terbawa saat peta di-reset (ganti profil/clear all).
    if (isLkpSet) {
      list.push({
        position: lkp,
        label: 'LKP',
        color: '#0ea5e9',
        isStart: true,
      });
    }

    if (datumResults) {
      list.push({
        position: datumResults.datumLeft,
        label: 'L',
        color: '#f97316',
        isDatum: true,
      });
      list.push({
        position: datumResults.datumRight,
        label: 'R',
        color: '#f97316',
        isDatum: true,
      });
    }

    // Datum B — penanda silang merah menonjol di titik tengah garis L–R.
    // Label permanen di peta cukup "Datum" (permintaan pengguna); rincian
    // koordinat tetap tersedia pada tooltip saat hover. Digambar hanya bila
    // ada hasil hitungan (datumResults) atau LKP aktif — bukan selalu.
    if (ws1Map && (isLkpSet || datumResults)) {
      list.push({
        position: ws1Map.datumB,
        label: 'Datum',
        color: '#dc2626',
        isDatum: true,
        cross: true,
        showLabel: true,
      });
    }

    // SRU Home Bases — dilewati bila posisi pangkalan belum valid (0,0):
    // pangkalan dari AI (bandara/dermaga via ONC) atau preset dipetakan di sini.
    assets.forEach((asset) => {
      if (asset.homeBasePos.lat === 0 && asset.homeBasePos.lng === 0) return;
      list.push({
        position: asset.homeBasePos,
        label: asset.name,
        color: assetDomain(asset.type) === 'udara' ? '#7c3aed' : '#0284c7',
      });
    });

    if (!multiPatternActive && searchPatternResult.segments.length > 0) {
      list.push({
        position: csp,
        label: 'CSP',
        color: '#10b981',
        showLabel: true,
      });
      list.push({
        position: exitPoint,
        label: 'EXIT',
        color: '#f97316',
        showLabel: true,
      });
      searchPatternResult.waypoints.forEach((position, index) => {
        list.push({
          position,
          label: `WP ${index + 1}`,
          color: SEARCH_PATTERN_COLORS[patternType],
          sequence: index + 1,
        });
      });
    }

    // Multi-unit: CSP & Exit tiap SRU (berlabel callsign) bila formasi aktif.
    if (multiPatternActive && multiPatternResult) {
      multiPatternResult.tracks.forEach((track) => {
        if (track.csp) {
          list.push({
            position: track.csp,
            label: `CSP ${track.callsign}${track.isOsc ? ' · OSC' : ''}`,
            color: track.color,
            showLabel: true,
          });
        }
        if (track.exitPoint) {
          list.push({
            position: track.exitPoint,
            label: `EXIT ${track.callsign}`,
            color: track.color,
            showLabel: true,
          });
        }
        if (track.isPivot && track.csp) {
          list.push({
            position: track.csp,
            label: `PIVOT ${track.callsign}`,
            color: '#be123c',
            cross: true,
            showLabel: true,
          });
        }
      });
    }

    return list;
  }, [lkp, isLkpSet, datumResults, ws1Map, assets, csp, exitPoint, searchPatternResult.waypoints, searchPatternResult.segments.length, patternType, multiPatternActive, multiPatternResult]);

  const interactiveMapMarkers: MapMarker[] = useMemo(() => [
    ...markers,
    ...mainMapDroppedPoints.map((point, index): MapMarker => ({
      position: point.position,
      label: `T${index + 1}`,
      color: point.id === selectedMainMapPointId ? '#e11d48' : '#7c3aed',
      sequence: index + 1,
      onClick: () => setSelectedMainMapPointId(point.id),
    })),
  ], [markers, mainMapDroppedPoints, selectedMainMapPointId]);

  // Asset Transit Lines
  const assetTransitLines: MapLine[] = useMemo(() => {
    const list: MapLine[] = [];
    const palette = ['#8b5cf6', '#0284c7', '#0d9488', '#d97706'];

    assetSummary.perAsset.forEach((calc, idx) => {
      // Lembar tanpa pangkalan valid (0,0) belum punya rute transit.
      if (calc.asset.homeBasePos.lat === 0 && calc.asset.homeBasePos.lng === 0) return;
      const hasCsp = csp.lat !== 0 || csp.lng !== 0;
      const hasExit = exitPoint.lat !== 0 || exitPoint.lng !== 0;
      const col = palette[idx % palette.length];
      // Transit Go: Base -> CSP — id dipakai SourceNav lembar EST
      // (klik S go pada worksheet asli → blink vektor ini di peta).
      if (hasCsp) {
        list.push({
          id: `transit-go-${calc.asset.id}`,
          from: calc.asset.homeBasePos,
          to: csp,
          color: col,
          label: `${calc.asset.name} Go - ${calc.transitGoDistanceNm.toFixed(1)} nm`,
        });
      }
      // Transit Back: Exit Point -> Base
      if (hasExit) {
        list.push({
          id: `transit-back-${calc.asset.id}`,
          from: exitPoint,
          to: calc.asset.homeBasePos,
          color: col,
          dashed: true,
          label: `${calc.asset.name} Back - ${calc.transitBackDistanceNm.toFixed(1)} nm`,
        });
      }
    });
    return list;
  }, [assetSummary.perAsset, csp, exitPoint]);

  // Map lines: Drift, TWC, Search Pattern Tracks, Transit Go & Transit Back
  // Label vektor dibuat singkat (permintaan pengguna), contoh: "SC - 27°/25 nm".
  // Jarak dibulatkan: 25.0 → 25, 12.34 → 12.3.
  const fmtMapNm = (v: number) => {
    const rounded = Math.round(v * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  };
  const lines: MapLine[] = useMemo(() => {
    const list: MapLine[] = [];

    // Draw the pattern first; Worksheet 1 vectors are appended above it so they
    // retain visual priority where the two geometries cross.
    // Multi-unit aktif → jalur pola tunggal diganti formasi per-SRU agar tidak
    // dobel menggambar di area yang sama.
    if (multiPatternActive && multiPatternResult) {
      multiPatternResult.tracks.forEach((track) => {
        track.legs.forEach((leg) => {
          const isSearchLeg = leg.kind === 'search';
          const bearing = bearingDeg(leg.from, leg.to);
          list.push({
            from: leg.from,
            to: leg.to,
            color: track.color,
            arrow: isSearchLeg || leg.kind === 'rescue',
            dashed: !isSearchLeg,
            // Rute rescue tengah kapal: putus-putus oranye (bukan search leg).
            weight: isSearchLeg ? 2 : leg.kind === 'rescue' ? 2.5 : 1.5,
            opacity: isSearchLeg ? 0.72 : 0.9,
            labelClassName: 'sar-pattern-label',
            label: `${track.callsign} ${isSearchLeg
              ? `Leg ${leg.legIndex}`
              : leg.kind === 'rescue'
                ? 'Rescue Route'
                : leg.kind === 'reposition'
                  ? 'Reposisi'
                  : 'Cross'} - ${bearing.toFixed(0)}°/${fmtMapNm(leg.distanceNm)} nm${!isSearchLeg && leg.kind === 'rescue' ? ' (bukan search leg)' : ''}`,
          });
        });
      });
    } else {
      searchPatternResult.segments.forEach((seg) => {
        const segmentIndex = seg.legIndex - 1;
        const isConnector = patternType === 'PS' || patternType === 'CS'
          ? segmentIndex % 2 === 1
          : patternType === 'TS' && segmentIndex === 1;
        const color = isConnector ? SEARCH_CONNECTOR_COLOR : SEARCH_PATTERN_COLORS[patternType];
        const bearing = bearingDeg(seg.from, seg.to);
        list.push({
          from: seg.from,
          to: seg.to,
          color,
          arrow: true,
          dashed: isConnector,
          weight: isConnector ? 1.5 : 2,
          opacity: 0.58,
          labelClassName: 'sar-pattern-label',
          label: `${isConnector ? 'Cross' : `Leg ${seg.legIndex}`} - ${bearing.toFixed(0)}°/${fmtMapNm(seg.distanceNm)} nm`,
        });
      });
    }

    // Worksheet 1 vector components, each plotted in a distinct color. The
    // drift chain is drawn head-to-tail IN SEQUENCE from LKP: sea current →
    // wind current → leeway (L/R) → datum. The TWC resultant is intentionally
    // NOT drawn (permintaan pengguna) — its endpoint is still used as the
    // chain junction (TWC = SC + WC) so leeway starts exactly where the
    // water-current chain ends.
    if (datumData && datumResults) {
      const lkpPoint = datumData.start;
      const driftHours = Math.max(0, datumData.driftInterval);
      // Rantai Panduan Datum Worksheet 1 (bagian 5): A → P1 (arus laut, biru,
      // tebal) → P2 (arus angin, hijau, tebal) → L / R (leeway, oranye,
      // berpanah) + garis L–R (abu-abu) + d(L)/d(R) dari LKP (putus-putus).
      const downwindDir = (datumData.aswDirFrom + 180) % 360;
      // Titik rantai resmi dari Worksheet 1 (Panduan) bila tersedia.
      // Garis bantu ASW (downwind) dari LKP sengaja TIDAK digambar — bukan
      // bagian dari penggambaran peta (permintaan pengguna).
      const p1 = ws1Map.P1;
      const p2 = ws1Map.P2;
      const pointL = ws1Map.L;
      const pointR = ws1Map.R;

      list.push({
        from: lkpPoint,
        to: p1,
        color: '#2563eb',
        weight: 3,
        arrow: true,
        label: `SC - ${datumData.seaCurrent.dir.toFixed(0)}°/${fmtMapNm(datumData.seaCurrent.mag * driftHours)} nm`,
      });
      list.push({
        from: p1,
        to: p2,
        color: '#16a34a',
        weight: 3,
        arrow: true,
        label: `WC - ${(datumData.useWindCurrent === false ? downwindDir : datumResults.wc.wcSet).toFixed(0)}°/${fmtMapNm(ws1Map ? distanceNm(ws1Map.P1, ws1Map.P2) : datumResults.wc.wcDrift * driftHours)} nm`,
      });
      list.push({
        id: 'drift-left',
        from: p2,
        to: pointL,
        color: '#f97316',
        weight: 3,
        arrow: true,
        label: `LWL - ${datumData.lwLeftDir.toFixed(0)}°/${fmtMapNm(datumData.lwSpeed * driftHours)} nm`,
      });
      list.push({
        id: 'drift-right',
        from: p2,
        to: pointR,
        color: '#ea580c',
        weight: 3,
        arrow: true,
        label: `LWR - ${datumData.lwRightDir.toFixed(0)}°/${fmtMapNm(datumData.lwSpeed * driftHours)} nm`,
      });
      list.push({
        id: 'datum-sep',
        from: pointL,
        to: pointR,
        color: '#64748b',
        dashed: true,
        weight: 2,
        label: `L-R - ${fmtMapNm(distanceNm(pointL, pointR))} nm`,
      });
      list.push({
        id: 'drift-left',
        from: lkpPoint,
        to: pointL,
        color: '#111827',
        dashed: true,
        label: `d(L) - ${bearingDeg(lkpPoint, pointL).toFixed(0)}°/${fmtMapNm(distanceNm(lkpPoint, pointL))} nm`,
      });
      list.push({
        id: 'drift-right',
        from: lkpPoint,
        to: pointR,
        color: '#64748b',
        dashed: true,
        label: `d(R) - ${bearingDeg(lkpPoint, pointR).toFixed(0)}°/${fmtMapNm(distanceNm(lkpPoint, pointR))} nm`,
      });
    }

    // Add all SRU Transit Go & Back lines
    list.push(...assetTransitLines);

    return list;
  }, [
    datumData,
    datumResults,
    ws1Map,
    searchPatternResult.segments,
    patternType,
    trackSpacing,
    patternSruName,
    patternSpacingSource,
    assetTransitLines,
    multiPatternActive,
    multiPatternResult,
  ]);

  // Circles — sesuai tabel elemen Panduan Datum Worksheet 1 (bagian 5):
  //   • lingkaran de(L) & de(R) di titik L/R, radius de(L)/de(R) — oranye
  //     putus-putus, tipis (tooltip)
  //   • lingkaran De di datum B, radius De — abu titik-titik (tooltip)
  //   • lingkaran radius pencarian di datum B, radius R bulat — merah solid,
  //     isi transparan ±10%, label singkat "R - n nm"
  const circles: MapCircle[] = useMemo(() => {
    if (!datumResults) return [];
    const list: MapCircle[] = [];

    if (ws1Map) {
      const { L, R, datumB, deL, deR, De, RUp } = ws1Map;
      if (deL > 0) {
        list.push({
          id: 'drift-left',
          center: L,
          radiusNm: deL,
          color: '#f97316',
          fillColor: '#f97316',
          fillOpacity: 0.02,
          weight: 1,
          dashArray: '6 5',
          label: `de(L) - ${fmtMapNm(deL)} nm`,
        });
      }
      if (deR > 0) {
        list.push({
          id: 'drift-right',
          center: R,
          radiusNm: deR,
          color: '#f97316',
          fillColor: '#f97316',
          fillOpacity: 0.02,
          weight: 1,
          dashArray: '6 5',
          label: `de(R) - ${fmtMapNm(deR)} nm`,
        });
      }
      if (De > 0) {
        list.push({
          id: 'datum-sep',
          center: datumB,
          radiusNm: De,
          color: '#6b7280',
          fillColor: '#6b7280',
          fillOpacity: 0.015,
          weight: 1.5,
          dashArray: '1.5 5',
          label: `De - ${fmtMapNm(De)} nm`,
        });
      }
      if (RUp > 0) {
        list.push({
          center: datumB,
          radiusNm: RUp,
          color: '#dc2626',
          fillColor: '#dc2626',
          fillOpacity: 0.1,
          weight: 2.5,
          dashArray: null,
          label: `R - ${fmtMapNm(RUp)} nm`,
        });
      }
    }
    return list;
  }, [datumResults, ws1Map]);

  // Worksheet 1 area and the separate Worksheet 3 planning area are both squares,
  // oriented along the bearing from LKP to the datum midpoint.
  const polygons: MapPolygon[] = useMemo(() => {
    const list: MapPolygon[] = [];
    if (datumResults && ws1Ao > 0) {
      const side = Math.sqrt(ws1Ao);
      // Label teks "Worksheet 1 Search Area …" di tengah kotak dihapus
      // (permintaan pengguna) — kotaknya tetap digambar.
      list.push({
        points: rectangleCorners(datumCenterPoint, side, side, driftOrientationDeg),
        color: '#16a34a',
        fillColor: '#16a34a',
        fillOpacity: 0.12,
      });
    }
    if (searchResults?.Ao && searchResults.Ao > 0) {
      const side = Math.sqrt(searchResults.Ao);
      const sameAsWorksheet1 = ws1Ao > 0 && Math.abs(searchResults.Ao - ws1Ao) < 0.01;
      if (!sameAsWorksheet1) {
        list.push({
          points: rectangleCorners(searchResults.searchAreaCenter ?? datumCenterPoint, side, side, driftOrientationDeg),
          color: '#0891b2',
          fillColor: '#0891b2',
          fillOpacity: 0.08,
          label: `Worksheet 3 Search Area · persegi ${side.toFixed(2)} × ${side.toFixed(2)} NM\nAo = ${searchResults.Ao.toFixed(2)} NM² | Arah LKP → Datum = ${driftOrientationDeg.toFixed(1)}°T\nPOD = ${(searchResults.POD * 100).toFixed(2)}%`,
        });
      }
    }
    return list;
  }, [
    datumResults,
    searchResults,
    datumCenterPoint,
    driftOrientationDeg,
    ws1Ao,
  ]);

  const searchAreaCornerMarkers: MapMarker[] = useMemo(() => polygons.flatMap((area, areaIndex) => {
    if (area.points.length !== 4) return [];
    const center = {
      lat: area.points.reduce((sum, point) => sum + point.lat, 0) / 4,
      lng: area.points.reduce((sum, point) => sum + point.lng, 0) / 4,
    };
    const clockwise = area.points.map((position) => {
      const distance = distanceNm(center, position);
      const bearing = (bearingDeg(center, position) * Math.PI) / 180;
      const x = distance * Math.sin(bearing);
      const y = distance * Math.cos(bearing);
      return { position, x, y, angle: (Math.atan2(x, y) * 180 / Math.PI + 360) % 360 };
    }).sort((a, b) => a.angle - b.angle);
    const startIndex = clockwise.reduce((best, point, index, points) => {
      const score = point.y - point.x;
      const bestScore = points[best].y - points[best].x;
      return score > bestScore ? index : best;
    }, 0);
    const cornerOrder = [...clockwise.slice(startIndex), ...clockwise.slice(0, startIndex)];
    // Nama area diambil dari warna garis karena label teks polygon WS1
    // sudah dihapus (permintaan pengguna): hijau = WS1, cyan = WS3.
    const areaName = area.color === '#16a34a' ? 'WS1' : area.color === '#0891b2' ? 'WS3' : `Area ${areaIndex + 1}`;
    return cornerOrder.map(({ position }, index): MapMarker => ({
      position,
      label: `${String.fromCharCode(65 + index)} · ${areaName}`,
      color: '#0f172a',
      showLabel: true,
    }));
  }), [polygons]);

  const searchAreaCornerDescriptions = useMemo(() => {
    const groups = new Map<string, MapMarker[]>();
    searchAreaCornerMarkers.forEach((marker) => {
      const areaName = marker.label.split(' · ')[1] ?? 'Search Area';
      groups.set(areaName, [...(groups.get(areaName) ?? []), marker]);
    });
    return [...groups.entries()].map(([areaName, corners]) => `${areaName}: ${corners.map((corner) => {
      const letter = corner.label.split(' · ')[0];
      return `${letter}: (${formatDMS(corner.position.lat, false)}, ${formatDMS(corner.position.lng, true)})`;
    }).join('; ')}`);
  }, [searchAreaCornerMarkers]);

  const mainMapMarkers = useMemo(
    () => [...interactiveMapMarkers, ...searchAreaCornerMarkers],
    [interactiveMapMarkers, searchAreaCornerMarkers],
  );

  // Text box pojok cetak/PDF untuk Peta Laut hasil scan: LKP, titik A–D,
  // Datum, CSP & Exit Point tiap SRU (permintaan tampilan cetak minimal).
  const seaScanPrintData: ScanPrintBoxData = useMemo(() => ({
    lkp: isLkpSet ? lkp : null,
    datum: datumResults ? ws1Map.datumB : null,
    corners: searchAreaCornerMarkers.map((marker) => ({ label: marker.label, pos: marker.position })),
    sruCsp: (csp.lat !== 0 || csp.lng !== 0)
      ? assetSummary.perAsset.map((calc) => ({ sru: calc.asset.name, pos: csp }))
      : [],
    sruExit: (exitPoint.lat !== 0 || exitPoint.lng !== 0)
      ? assetSummary.perAsset.map((calc) => ({ sru: calc.asset.name, pos: exitPoint }))
      : [],
  }), [isLkpSet, lkp, datumResults, ws1Map, searchAreaCornerMarkers, assetSummary, csp, exitPoint]);

  const seaScanLegendItems = [
    { color: '#0ea5e9', label: 'LKP', shape: 'dot' as const },
    { color: '#dc2626', label: 'Datum', shape: 'dot' as const },
    { color: '#f59e0b', label: 'Drift (SC/TWC/LW)', shape: 'dot' as const },
    { color: '#16a34a', label: 'Search Area', shape: 'dot' as const },
    // Multi-unit aktif → legend per SRU (warna jalur konsisten dengan peta).
    ...(multiPatternActive && multiPatternResult
      ? [
        ...multiPatternResult.tracks
          .filter((track) => track.role === 'search')
          .map((track) => ({ color: track.color, label: `${track.callsign} · S ${track.spacingNm ? `${track.spacingNm.toFixed(2)} NM` : '—'}${track.isOsc ? ' (OSC)' : ''}${track.isPivot ? ' (pivot)' : ''}`, shape: 'line' as const })),
        ...multiPatternResult.tracks
          .filter((track) => track.role === 'rescue-only')
          .map((track) => ({ color: track.color, label: `${track.callsign} · Rescue Route (bukan search leg)`, shape: 'line' as const, dashed: true })),
      ]
      : [{ color: SEARCH_PATTERN_COLORS[patternType], label: `Search Pattern (${patternSruName})`, shape: 'line' as const }]),
    { color: '#9333ea', label: 'Transit Go', shape: 'line' as const },
    { color: '#f97316', label: 'Transit Back', dashed: true, shape: 'line' as const },
  ];

  // Vectors for Maneuvering Board in AWA tab (sesuai materi slide I Kadek Dedi K.)
  const awaBoardVectors: BoardVector[] = useMemo(() => {
    const rows = awa.rows ?? [];
    const list: BoardVector[] = rows
      .filter((row) => row.contributionKts > 0)
      .map((row, index) => ({
        id: `awa-obs-${row.inputIndex}`,
        label: `W${index + 1} (${(row.altitudeFt / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}k, ${row.contributionKts.toFixed(1)} kts)`,
        dirDeg: row.windDirFrom,
        mag: row.contributionKts,
        color: '#38bdf8',
      }));
    if (awa.isValid && awa.vectorSumKts && awa.vectorSumKts > 0) {
      list.push({
        id: 'awa-result',
        label: `Vector Sum (${awa.aswDirFrom.toFixed(1)}°T / ${awa.vectorSumKts.toFixed(2)} kts, AWA: ${awa.aswSpeed.toFixed(2)} kts)`,
        dirDeg: awa.aswDirFrom,
        mag: awa.vectorSumKts,
        color: '#ef4444',
      });
    }
    return list;
  }, [awa]);

  // Vectors for Maneuvering Board in ASW tab (sesuai materi slide M. Fuadunnas)
  const aswBoardVectors: BoardVector[] = useMemo(() => {
    const list: BoardVector[] = [];
    let totalHours = 0;
    aswState.observations.forEach((obs, idx) => {
      totalHours += obs.hours;
      const contrib = obs.hours * obs.windSpeed;
      list.push({
        id: `asw-obs-${idx}`,
        label: `Obs ${idx + 1} (${obs.timeObs ?? obs.timeStart}, ${contrib.toFixed(1)} NM)`,
        dirDeg: obs.windDirFrom, // Plotting wind direction (°T) per documentation
        mag: contrib,
        color: '#0284c7',
      });
    });
    const vectorSumNm = totalHours > 0 ? Number((asw.aswSpeed * totalHours).toFixed(1)) : asw.aswSpeed;
    if (vectorSumNm > 0) {
      list.push({
        id: 'asw-result',
        label: `Vector Sum (${asw.aswDirFrom}°T / ${vectorSumNm} NM, ASW: ${asw.aswSpeed} kts)`,
        dirDeg: asw.aswDirFrom,
        mag: vectorSumNm,
        color: '#059669',
      });
    }
    if (datumResults?.twc) {
      list.push({
        id: 'asw-twc',
        label: 'TWC (Total Current)',
        dirDeg: datumResults.twc.twc.dir,
        mag: datumResults.twc.twc.mag * 5,
        color: '#dc2626',
        // mag di papan diskalakan 5× agar muat di ring; badge memakai nilai asli (kt)
        badge: `${Math.round(datumResults.twc.twc.dir) % 360}°/${datumResults.twc.twc.mag} kt`,
      });
    }
    return list;
  }, [aswState.observations, asw, datumResults]);

  // ---------------------------------------------------------------------------
  // TAB "SEMUA WORKSHEET" — susunan seksi worksheet asli (versi LAUT vs DARAT).
  // Darat: LKP hasil ADW terdeteksi di darat (deteksi peta otomatis) →
  // AWA → ADW → WS 4 → WS 3 → Alokasi Aset Udara → Renops → Briefing.
  // Laut : AWA → ADW → ASW → WS 1 → WS 2/3/8 (yang dipakai) → Alokasi Udara →
  // Alokasi Laut → Renops → Briefing.
  // ---------------------------------------------------------------------------
  const allWsSections: AllWsSection[] = useMemo(() => {
    // --- Overlay lembar asli (builder sama dengan tab interaktif masing-masing)
    const awaValues = buildAwaOverlays({
      observations: awaObservations,
      rows: awa.rows,
      awaDirFrom: awa.aswDirFrom,
      awaSpeed: awa.aswSpeed,
      awaValid: awa.isValid,
      caseTitle: awaContext.caseTitle,
      caseNumber: awaContext.caseNumber,
      date: aeroInputs?.date,
      plannerName: awaContext.plannerName || userName || undefined,
      datumNumber: awaContext.datumNumber,
      searchPlan: searchPlanCase,
    });
    const adwValues = buildAdwOverlays({
      caseTitle: aeroInputs?.caseTitle,
      caseNumber: aeroInputs?.caseNumber || '01',
      date: aeroInputs?.date,
      plannerName: aeroInputs?.plannerName || userName || undefined,
      datumNumber: aeroInputs?.datumNumber || '01',
      searchPlan: searchPlanCase,
      searchObject: aeroInputs?.searchObject,
      incidentTime: aeroInputs?.incidentTime,
      endOfGlideTime: adwDerivedDistressTime,
      aircraft: aeroResults?.positionValid && aeroResults.aircraftActive
        ? {
          incidentPos: aeroResults.incidentPos,
          altMaxFt: aeroInputs?.aircraftAltMaxFt ?? null,
          altMinFt: aeroInputs?.aircraftAltMinFt ?? null,
          glideRatio: aeroInputs?.aircraftGlideRatio ?? null,
          altLossFt: aeroResults.aircraftAltLossFt,
          rateOfDescent: aeroResults.aircraftRateOfDescentFtMin,
          timeOfDescentMin: aeroResults.aircraftTimeOfDescentMin,
          glideDistanceNm: aeroResults.aircraftGlideDistanceNm,
          glideDir: aeroResults.aircraftGlideVector?.dir ?? null,
          windDir: aeroResults.aircraftWindVector?.dir ?? null,
          windDisplacementNm: aeroResults.aircraftWindDisplacementNm,
          displacementDir: aeroResults.aircraftGlideDisplacementVector?.dir ?? null,
          displacementNm: aeroResults.aircraftGlideDisplacementVector?.mag ?? null,
          descentHeading: aeroResults.aircraftDescentHeadingTrueDeg,
          awaDir: awa.aswDirFrom,
          awaSpeed: awa.aswSpeed,
          landingPos: aeroResults.landingPos,
        }
        : null,
      parachute: aeroResults?.positionValid && aeroResults.parachuteActive
        ? {
          incidentPos: aeroResults.incidentPos,
          altMaxFt: aeroInputs?.parachuteAltMaxFt ?? null,
          altMinFt: aeroInputs?.parachuteTerrainAltFt ?? null,
          glideRatio: aeroInputs?.parachuteGlideRatio ?? null,
          altLossFt: aeroResults.parachuteAltLossFt,
          rateOfDescent: aeroResults.parachuteRateOfDescentFtMin,
          timeOfDescentMin: aeroResults.parachuteTimeOfDescentMin,
          glideDistanceNm: aeroResults.parachuteGlideDistanceNm,
          glideDir: aeroResults.parachuteGlideVector?.dir ?? null,
          windDir: aeroResults.parachuteWindVector?.dir ?? null,
          windDisplacementNm: aeroResults.parachuteWindDisplacementNm,
          displacementDir: aeroResults.parachuteDisplacementVector?.dir ?? null,
          displacementNm: aeroResults.parachuteDisplacementVector?.mag ?? null,
          descentHeading: aeroResults.parachuteDescentHeadingTrueDeg,
          awaDir: awa.aswDirFrom,
          awaSpeed: awa.aswSpeed,
          landingPos: aeroResults.landingPos,
        }
        : null,
    });
    const aswValues = buildAswOverlays({
      observations: aswState.observations,
      aswDirFrom: asw.aswDirFrom,
      aswSpeed: asw.aswSpeed,
      aswErr: asw.aswErr,
      aswdve: asw.aswdve,
      totalHours: asw.totalHours,
      caseTitle: aswState.caseTitle,
      caseNumber: aswState.caseNumber,
      date: aeroInputs?.date,
      plannerName: aswState.plannerName || userName || undefined,
      datumNumber: aswState.datumNumber,
      searchPlan: searchPlanCase,
    });
    const ws1Values = buildWs1Overlays({
      lkp,
      incidentTime: asw.distressTime ?? undefined,
      totalHours: asw.totalHours,
      seaCurrentDir: datumData?.seaCurrent?.dir ?? null,
      seaCurrentSpeed: datumData?.seaCurrent?.mag ?? null,
      aswDirFrom: asw.aswDirFrom,
      aswSpeed: asw.aswSpeed,
      leewaySpeed: datumResults?.lw?.leewaySpeed ?? null,
      leewayDivLeft: datumResults?.lw?.lwLeftDir ?? null,
      leewayDivRight: datumResults?.lw?.lwRightDir ?? null,
      leewayObjectLabel: datumResults?.lw?.objectType?.label ?? null,
      dL: ws1Map?.dL ?? null,
      dR: ws1Map?.dR ?? null,
      deL: ws1Map?.deL ?? null,
      deR: ws1Map?.deR ?? null,
      De: ws1Map.De > 0 ? ws1Map.De : (datumResults?.De ?? null),
      xErr: datumResults?.X ?? null,
      yErr: datumResults?.Y ?? null,
      E: ws1Map.E > 0 ? ws1Map.E : (datumResults?.E ?? null),
      fs: worksheet1Fs ?? null,
      R: ws1Map.E > 0 && worksheet1Fs ? ws1Map.E * worksheet1Fs : null,
      Ao: ws1Ao ?? null,
      seaVectorDir: ws1Map.seaVectorDir ?? null,
      windRecip: ws1Map.windRecip ?? null,
      wcSpeedEff: ws1Map.wcSpeedEff ?? null,
      wcDirEff: ws1Map.wcDirEff ?? null,
      lwMult: ws1Map.lwMult ?? null,
      lwMod: ws1Map.lwMod ?? null,
      lwDivAngle: ws1Map.lwDivAngle ?? null,
      lwProduct: ws1Map.lwProduct ?? null,
      lwSpeedFinal: ws1Map.lwSpeedEff ?? null,
      distLR: ws1Map.LR > 0 ? ws1Map.LR : null,
      leewayGroup: datumResults?.lw?.objectType ? leewayTableGroupKey(datumResults.lw.objectType) : undefined,
      leewayRowId: datumResults?.lw?.objectType?.id,
    });
    // WS 2 / WS 3 / WS 8 — SEMUA lembar SRU (1 SRU = 1 lembar)
    const ws2SheetsOverlay = ws2Sheets.map((sheet, index) => {
      const boundAsset = assets.find((a) => a.id === sheet.assetId);
      return {
        key: sheet.key,
        label: `Lembar SRU ${index + 1}: ${sheet.label || `SRU ${index + 1}`}`,
        values: buildWs2Overlays({
          platform: sheet.data.searchPlatform ?? '',
          tasKts: sheet.data.searchTas,
          target: sheet.data.searchObject ?? '',
          sruName: boundAsset?.name || sheet.data.sruName || sheet.label,
          assetType: boundAsset?.type,
          visibilityIndex: sheet.data.visibilityIndex,
          windKts: asw.aswSpeed,
          windDirFrom: asw.aswDirFrom,
          caseWindKts: sheet.data.caseWindSpeed,
          caseWindDirFrom: sheet.data.caseWindDirFrom,
          caseWaveHeightM: sheet.data.caseWaveHeightM,
          fatigue: sheet.data.isFatigue ?? '',
          searchNumber: sheet.data.searchNumber ?? caseSearchNumber,
          piwFlotationKnown: sheet.data.piwFlotationKnown,
          areaAoNm2: ws1Ao,
          hoursAvailable: sheet.data.hoursAvailable,
          fwOverride: sheet.data.fwOverride,
          fsOverride: sheet.data.fsOverride,
          wuOverrides: sheet.data.wuOverrides,
          selectedHeight: sheet.data.selectedHeight,
          plannerName: userName || undefined,
          date: wsFillDate,
        }),
      };
    });
    const ws3SheetsOverlay = ws3Sheets.map((sheet, index) => ({
      key: sheet.key,
      label: `Lembar SRU ${index + 1}: ${sheet.label || `SRU ${index + 1}`}`,
      values: buildWs3Overlays({
        platform: sheet.data.searchPlatform ?? '',
        target: (sheet.data.searchObject ?? '') as Parameters<typeof buildWs3Overlays>[0]['target'],
        visibilityKm: sheet.data.visibilityKm,
        vegetation: sheet.data.vegetationType,
        fatigue: (sheet.data.isFatigue === true ? 'Yes' : sheet.data.isFatigue === false ? 'No' : null),
        searchNumber: sheet.data.searchNumber ?? caseSearchNumber ?? null,
        searchSpeedKts: sheet.data.searchSpeedKts,
        areaA: ws4State?.searchAreaNm2 ?? sheet.data.searchAreaNm2 ?? null,
        hoursAvailable: sheet.data.hoursAvailable,
        fvOverride: sheet.data.fvOverride,
        wuOverrides: sheet.data.wuOverrides,
        plannerName: userName || undefined,
        date: wsFillDate,
      }),
    }));
    const ws8SheetsOverlay = ws8Sheets.map((sheet, index) => {
      const boundAsset = assets.find((a) => a.id === sheet.assetId);
      return {
        key: sheet.key,
        label: `Lembar SRU ${index + 1}: ${sheet.label || `SRU ${index + 1}`}`,
        values: buildWs8Overlays({
          target: sheet.data.searchObject ?? '',
          eyeHeight: sheet.data.eyeHeight ?? '',
          visibilityKm: sheet.data.visibilityKm ?? '',
          sruName: boundAsset?.name || sheet.data.sruName || sheet.label,
          assetType: boundAsset?.type ?? sheet.data.sruType,
          windKts: asw.aswSpeed || (datumData?.aswSpeed ?? 0),
          windDirFrom: asw.aswDirFrom || (datumData?.aswDirFrom ?? 0),
          caseWindKts: sheet.data.caseWindSpeed,
          caseWindDirFrom: sheet.data.caseWindDirFrom,
          caseWaveHeightM: sheet.data.caseWaveHeightM,
          fatigue: sheet.data.isFatigue ?? '',
          searchNumber: sheet.data.searchNumber ?? caseSearchNumber,
          vesselSpeedKts: sheet.data.vesselSpeedKts,
          areaAoNm2: ws1Ao,
          hoursAvailable: sheet.data.hoursAvailable,
          fwOverride: sheet.data.fwOverride,
          wuOverrides: sheet.data.wuOverrides,
          plannerName: userName || undefined,
          date: wsFillDate,
        }),
      };
    });
    const ws4Values = buildWs4Overlays({
      trList: ws4State?.trList,
      fixErrors: ws4State?.fixErrors,
      yNavError: ws4State?.yNavError,
      safetyFactor: ws4State?.safetyFactor,
    });
    // Alokasi aset — semua lembar SRU (udara & laut)
    const estAirSheets = assetsByDomain.udara.map((asset, index) => {
      const sNm = assetWorksheetSpacing[asset.id]?.spacingNm ?? asset.sweepWidthNm;
      const calc = calculateSruAsset({ ...asset, sweepWidthNm: sNm }, csp, exitPoint);
      return {
        key: asset.id,
        label: `Lembar SRU ${index + 1}: ${asset.name || 'SRU'}`,
        values: buildEstOverlays({
          air: true,
          sruName: asset.name,
          pic: asset.pic,
          enduranceMins: asset.enduranceHours * 60,
          transitSpeedKts: asset.transitSpeedKts,
          searchSpeedKts: asset.searchSpeedKts,
          transitGoMins: calc.transitGoHours * 60,
          transitBackMins: calc.transitBackHours * 60,
          transitGoNm: calc.transitGoDistanceNm,
          transitBackNm: calc.transitBackDistanceNm,
          totalTransitMins: calc.totalTransitHours * 60,
          variableTransitMins: calc.variableTransitMinutes,
          reserveMins: calc.reserveMinutes,
          tafMins: calc.tafMinutes,
          tsfMins: calc.totalSafetyFuelMinutes,
          oseMins: calc.onSceneEnduranceMinutes,
          estHours: calc.effectiveSearchHours,
          sweepWidthNm: sNm,
          sweepAreaNm2: calc.sweepAreaNm2,
          assignedAreaNm2: asset.assignedAreaNm2 ?? null,
          airEngine: asset.type === 'helicopter' ? 'helicopter' : asset.airEngineType,
          tafCondition: asset.tafCondition,
          homeBaseLabel: asset.homeBaseName,
          vectorIdGo: `transit-go-${asset.id}`,
          vectorIdBack: `transit-back-${asset.id}`,
        }),
      };
    });
    const estMarSheets = assetsByDomain.laut.map((asset, index) => {
      const sNm = assetWorksheetSpacing[asset.id]?.spacingNm ?? asset.sweepWidthNm;
      const calc = calculateSruAsset({ ...asset, sweepWidthNm: sNm }, csp, exitPoint);
      return {
        key: asset.id,
        label: `Lembar SRU ${index + 1}: ${asset.name || 'SRU'}`,
        values: buildEstOverlays({
          air: false,
          sruName: asset.name,
          pic: asset.pic,
          enduranceMins: asset.enduranceHours * 60,
          transitSpeedKts: asset.transitSpeedKts,
          searchSpeedKts: asset.searchSpeedKts,
          transitGoMins: calc.transitGoHours * 60,
          transitBackMins: calc.transitBackHours * 60,
          transitGoNm: calc.transitGoDistanceNm,
          transitBackNm: calc.transitBackDistanceNm,
          totalTransitMins: calc.totalTransitHours * 60,
          tsfMins: calc.totalSafetyFuelMinutes,
          oseMins: calc.onSceneEnduranceMinutes,
          estHours: calc.effectiveSearchHours,
          sweepWidthNm: sNm,
          sweepAreaNm2: calc.sweepAreaNm2,
          assignedAreaNm2: asset.assignedAreaNm2 ?? null,
          homeBaseLabel: asset.homeBaseName,
          vectorIdGo: `transit-go-${asset.id}`,
          vectorIdBack: `transit-back-${asset.id}`,
        }),
      };
    });

    // --- Companion vektor (layar saja)
    const awaMobo = (
      <ManeuveringBoard
        printTargetId="awv-mobo-awa"
        title="Papan Manuver Angin Atas (AWA Maneuvering Board)"
        subtitle="Plotting Vektor Angin pada Berbagai Ketinggian & Hasil Resultan AWA (Appendix K-10)"
        vectors={awaBoardVectors}
        unitLabel="kts"
        autoFitOrigin
        embedded
      />
    );
    const adwUps = aeroResults?.positionValid && (aeroResults.aircraftActive || aeroResults.parachuteActive) ? (
      <div className="space-y-4">
        <AdwUpsSheet
          datum={aeroResults.incidentPos}
          dg={aeroResults.aircraftActive ? aeroResults.aircraftGlideVector : undefined}
          dd={aeroResults.aircraftActive ? aeroResults.aircraftWindVector : undefined}
          pg={aeroResults.parachuteActive ? aeroResults.parachuteGlideVector : undefined}
          pw={aeroResults.parachuteActive ? aeroResults.parachuteWindVector : undefined}
          pp={aeroResults.parachuteActive ? aeroResults.parachuteDisplacementVector : undefined}
        />
        {/* UPS scan asli VP-OS — hasil ADW tergambar sama seperti UPS digital:
            auto scale, pelabelan vektor, titik awal di mana saja & koordinat. */}
        <UPSPlotter
          title="Universal Plotting Sheet (Scan Asli VP-OS) — Hasil ADW"
          lkp={lkp}
          aeroIncidentPos={aeroResults.incidentPos}
          aeroEndGlidePos={aeroResults.aircraftActive ? aeroResults.aircraftEndGlidePos : undefined}
          aeroLandingPos={aeroResults.landingPos}
          aeroAircraftGlideVector={aeroResults.aircraftActive ? aeroResults.aircraftGlideVector : undefined}
          aeroAircraftWindVector={aeroResults.aircraftActive ? aeroResults.aircraftWindVector : undefined}
          aeroParachuteGlideVector={aeroResults.parachuteActive ? aeroResults.parachuteGlideVector : undefined}
          aeroParachuteWindVector={aeroResults.parachuteActive ? aeroResults.parachuteWindVector : undefined}
          aeroParachuteResultVector={aeroResults.parachuteActive ? aeroResults.parachuteDisplacementVector : undefined}
        />
      </div>
    ) : null;
    const aswMobo = (
      <ManeuveringBoard
        printTargetId="awv-mobo-asw"
        title="Papan Manuver Vektor Permukaan (ASW & Water Current)"
        subtitle="Plotting Vektor Angin Permukaan (ASW), Arus Laut (SC), dan Vektor Arus Total (TWC)"
        vectors={aswBoardVectors}
        unitLabel="NM"
        autoFitOrigin
        embedded
      />
    );
    const ws1SeaMap = (
      <div>
        {/* Tombol print DI ATAS PETA — mekanisme sama dengan halaman peta
            sumbernya: membuka dialog Cetak A3 (PrintMapA3) yang mencetak peta
            beserta overlay vektornya (fit kertas, checklist overlay). */}
        <div className="flex items-center justify-between gap-2 mb-2 print:hidden">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 bg-slate-100 border border-slate-200 px-2 py-1 rounded">
            Peta Laut — vektor Worksheet 1 &amp; rute transit SRU
          </span>
          <button
            type="button"
            onClick={() => setIsPrintA3Open(true)}
            className="flex items-center gap-2 text-[11px] bg-slate-900 hover:bg-slate-800 text-white font-semibold px-3 py-1.5 rounded-lg shadow-sm transition-colors"
            title="Cetak peta (mekanisme Cetak A3 pada halaman peta sumbernya)"
          >
            <Printer className="h-3.5 w-3.5" /> Cetak Peta
          </button>
        </div>
        <SeaMapMount
          center={mapCenter}
          zoom={8}
          markers={mainMapMarkers}
          lines={lines}
          polygons={polygons}
          circles={circles}
          height="460px"
          preferenceKey="worksheet-main"
          highlightId={blinkSource?.target === 'map' ? blinkSource.vectorId : null}
          autoFitTo={{
            points: [lkp, ws1Map.datumB],
            radiusNm: ws1Map.RUp,
            key: `${ws1Map.datumB.lat.toFixed(5)},${ws1Map.datumB.lng.toFixed(5)},${ws1Map.RUp}`,
          }}
        />
      </div>
    );

    // --- Flag "worksheet terpakai"
    const usedFlags = {
      awa: awaObservations.length > 0,
      adw: aeroResults?.positionValid === true,
      asw: aswState.observations.length > 0,
      ws1: datumResults != null || datumData != null,
      ws2: ws2SheetsOverlay.length > 0 && ws1Ao > 0,
      // WS 3 (Land Search) HANYA untuk pencarian darat — kotak search area di
      // laut tidak boleh memunculkan WS 3 (permintaan operator).
      ws3: lkpOnLand === true && (ws3SheetsOverlay.length > 0 || (ws4State?.searchAreaNm2 ?? 0) > 0),
      ws8: ws8SheetsOverlay.length > 0 && ws1Ao > 0,
      ws4: (ws4State?.trList?.length ?? 0) > 0 || (ws4State?.searchAreaNm2 ?? 0) > 0,
      estAir: estAirSheets.length > 0,
      estMar: estMarSheets.length > 0,
      forms: datumResults != null || searchResults != null,
    };

    const secAwa: AllWsSection = { id: 'awa', docId: 'awa', used: usedFlags.awa, title: 'Worksheet AWA — Average Wind Aloft (Appendix K-10)', sheets: [{ key: 'awa', label: '', values: awaValues }], companion: awaMobo };
    const secAdw: AllWsSection = { id: 'adw', docId: 'adw', used: usedFlags.adw, title: 'Worksheet ADW — Aeronautical Drift (Appendix K-6)', sheets: [{ key: 'adw', label: '', values: adwValues }], companion: adwUps ?? undefined };
    const secAsw: AllWsSection = { id: 'asw', docId: 'asw', used: usedFlags.asw, title: 'Worksheet ASW — Average Surface Wind (Appendix K-19)', sheets: [{ key: 'asw', label: '', values: aswValues }], companion: aswMobo };
    const secWs1: AllWsSection = { id: 'ws1', docId: 'ws1', used: usedFlags.ws1, title: 'Worksheet 1 — Maritime Planning: Datum & Search Area (Appendix K-2)', sheets: [{ key: 'ws1', label: '', values: ws1Values }], companion: ws1SeaMap };
    const secWs2: AllWsSection = { id: 'ws2', docId: 'ws2', used: usedFlags.ws2, title: 'Worksheet 2 — Maritime Sweep Width & Sub-area (Appendix K-3)', sheets: ws2SheetsOverlay };
    const secWs3: AllWsSection = { id: 'ws3', docId: 'ws3', used: usedFlags.ws3, title: 'Worksheet 3 — Land Search (Appendix K-4)', sheets: ws3SheetsOverlay };
    const secWs8: AllWsSection = { id: 'ws8', docId: 'ws8', used: usedFlags.ws8, title: 'Worksheet 8 — Vessel Sweep Width (Appendix K-9)', sheets: ws8SheetsOverlay };
    const secWs4: AllWsSection = { id: 'ws4', docId: 'ws4', used: usedFlags.ws4, title: 'Worksheet 4 — Search Radius (Appendix K-5)', sheets: [{ key: 'ws4', label: '', values: ws4Values }] };
    const secEstAir: AllWsSection = { id: 'est-air', docId: 'est-air', used: usedFlags.estAir, title: 'Worksheet Alokasi Aset Udara — semua lembar SRU', sheets: estAirSheets };
    const secEstMar: AllWsSection = { id: 'est-maritime', docId: 'est-maritime', used: usedFlags.estMar, title: 'Worksheet Alokasi Aset Laut — semua lembar SRU', sheets: estMarSheets };
    const secRenops: AllWsSection = { id: 'renops', docId: null, used: usedFlags.forms, title: 'Form Renops (Rencana Operasi SAR)', sheets: [], form: 'renops' };
    const secBriefing: AllWsSection = { id: 'briefing', docId: null, used: usedFlags.forms, title: 'Form Briefing & De-Briefing', sheets: [], form: 'briefing' };

    // Urutan DARAT: LKP hasil ADW terdeteksi di darat (kasus ditching/jatuh/
    // rusak mesin dengan lokasi ADW di darat) — deteksi peta otomatis.
    if (lkpOnLand === true) {
      return [secAwa, secAdw, secWs4, secWs3, secEstAir, secRenops, secBriefing];
    }
    // Urutan LAUT (default) — TANPA WS 3 (Land Search hanya saat LKP di darat):
    return [secAwa, secAdw, secAsw, secWs1, secWs2, secWs8, secEstAir, secEstMar, secRenops, secBriefing];
  }, [
    awaObservations, awa, awaContext, aeroInputs, searchPlanCase, userName, adwDerivedDistressTime,
    aeroResults, aswState, asw, datumData, datumResults, ws1Map, worksheet1Fs, ws1Ao, lkp,
    ws2Sheets, ws3Sheets, ws8Sheets, caseSearchNumber, wsFillDate, ws4State, assets,
    assetsByDomain, assetWorksheetSpacing, csp, exitPoint, awaBoardVectors, aswBoardVectors,
    mapCenter, mainMapMarkers, lines, polygons, circles, lkpOnLand, blinkSource,
  ]);


  // Search Action Plan payload
  const searchActionPlanData = useMemo(() => {
    if (!datumResults || !searchResults || !datumData) return null;
    return buildSearchActionPlanData({
      caseTitle: 'SAR Search Action Plan',
      lkp,
      datumLeft: datumResults.datumLeft,
      datumRight: datumResults.datumRight,
      driftDistanceNm: datumResults.driftDistance,
      divergenceDistanceNm: datumResults.divergenceDistance,
      E_nm: datumResults.E,
      Zta_nm2: searchResults.Zta,
      Ro_nm: searchResults.Ro,
      Ao_nm2: searchResults.Ao,
      coverageFactor: searchResults.C,
      POD_pct: searchResults.POD * 100,
      trackSpacing_nm: searchResults.trackSpacing,
      searchAreaLength_nm: searchResults.searchAreaLength,
      searchAreaWidth_nm: searchResults.searchAreaWidth,
      searchAreaCenter: searchResults.searchAreaCenter,
      searchAreaOrientationDeg: searchResults.orientationDeg,
      aswDirFrom: asw.aswDirFrom,
      aswSpeedKts: asw.aswSpeed,
      awaDirFrom: awa.aswDirFrom,
      awaSpeedKts: awa.aswSpeed,
      twcDir: datumData.twc.dir,
      twcSpeed: datumData.twc.mag,
      lwLeftDir: datumData.lwLeftDir,
      lwRightDir: datumData.lwRightDir,
      lwSpeed: datumData.lwSpeed,
      facilities: assets.map((a) => ({
        name: a.name,
        speed: a.searchSpeedKts,
      })),
    });
  }, [datumResults, searchResults, datumData, lkp, asw, awa, assets, assetSummary]);

  // Fase 4: snapshot dokumen untuk tool fill_form (panel AI) — SATU sumber
  // dengan DocumentWorkbench (buildDocumentSnapshot) sehingga dokumen yang
  // disusun AI identik dengan dokumen UI; hanya-dibaca, dikirim per POST.
  const docSnapshot = useMemo(() => buildDocumentSnapshot({
    lkp,
    isLkpSet: isLkpSet,
    datumResults: datumResults,
    searchResults: searchResults,
    asw,
    awa,
    ws2TrackSpacingNm: ws2TrackSpacing?.spacingNm ?? null,
    ws3TrackSpacingNm: ws3TrackSpacing
      ? (patternLandHeight !== null && ws3TrackSpacing.heights.includes(patternLandHeight)
        ? ws3TrackSpacing.spacingByHeight[ws3TrackSpacing.heights.indexOf(patternLandHeight)]
        : ws3TrackSpacing.spacingByHeight.find((s) => s !== null) ?? null)
      : null,
    ws8TrackSpacingNm: ws8TrackSpacing?.spacingNm ?? null,
    pattern: {
      type: patternType,
      orientation: patternOrientationText,
      environment: patternEnvironment,
      worksheetSource: patternWorksheetSource,
      trackLineLengthText: trackLineLengthText,
    },
    worksheet1Fs,
    assets,
  }), [lkp, isLkpSet, datumResults, searchResults, asw, awa, ws2TrackSpacing, ws3TrackSpacing, ws8TrackSpacing, patternLandHeight, patternType, patternOrientationText, patternEnvironment, patternWorksheetSource, trackLineLengthText, worksheet1Fs, assets]);

  // Scroll ulang beberapa kali: konten tab tujuan baru di-mount TabsContent dan
  // layoutnya masih tumbuh (render PDF/worksheet/MOBO) — scroll tunggal di 120 ms
  // sering meleset karena target terdorong turun setelah scroll dijalankan.
  const scrollToElementStable = useCallback((id: string) => {
    const tryScroll = (attempt: number) => {
      const el = document.getElementById(id);
      if (!el) {
        if (attempt < 10) window.setTimeout(() => tryScroll(attempt + 1), 200);
        return;
      }
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (attempt < 4) window.setTimeout(() => tryScroll(attempt + 1), 350);
    };
    tryScroll(0);
  }, []);

  const handleNavigateSource = useCallback((req: SourceNavRequest) => {
    setBlinkSource({ target: req.target, vectorId: req.vectorId, ts: Date.now() });
    if (req.target === 'map') {
      // Peta laut (Peta Laut & Alokasi Vektor) adalah aside DI BAWAH container
      // worksheet — selalu ter-render pada profil AusSAR. Tab 'peta-ups' hanya
      // punya konten di profil IAMSAR, jadi JANGAN pindah tab: cukup gulir ke
      // kartu peta; garis/lingkaran tujuan ber-blink orange via highlightId.
      scrollToElementStable('sar-main-map');
    } else if (req.target === 'ups') {
      setActiveTab('ups');
      scrollToElementStable('ups-plotter');
    } else if (req.target === 'mobo-awa') {
      setActiveTab('awa');
      scrollToElementStable('mobo-awa');
    } else if (req.target === 'mobo-asw') {
      setActiveTab('asw');
      scrollToElementStable('mobo-asw');
    }
  }, [scrollToElementStable]);

  return (
    <TableRefContext.Provider value={openTableRef}>
      <SourceNavContext.Provider value={handleNavigateSource}>
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900" data-sar-profile={activeProfile.id} data-profile-version={profileVersion}>
      {/* Top Header */}
      <header className="bg-slate-900 text-white shadow-md border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <Image
                src="/images/logo-sar-basarnas.png"
                alt="Logo SAR Calculator Basarnas"
                width={72}
                height={72}
                className="w-18 h-18 object-contain logo-glow-pulse"
              />
              <div>
                <h1 className="text-base sm:text-lg font-bold tracking-tight">
                  Sistem Kalkulasi Search Area - SAR Planning
                </h1>
                <p className="text-xs text-slate-300">
                  {activeProfile.id === 'aussar'
                    ? 'Alur: AWA → ADW (LKP) → ASW → WS 1 (Ao) → WS 2 & 8 → Alokasi Aset SRU & Pola Pencarian'
                    : `Profil ${activeProfile.label} — ${activeProfile.edition}`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {/* Toggle profil metode (TAHAP 4): AusSAR penuh / IAMSAR kerangka.
                  Pilihan dipersist di localStorage `sar.activeProfile`; profil
                  kerangka merender halaman kerangka per tab (lihat konten Tabs). */}
              <div
                role="group"
                aria-label="Pilih profil metode SAR"
                title={`Profil aktif: ${activeProfile.label} · ${activeProfile.edition}`}
                className="inline-flex items-center rounded-lg border border-slate-600/60 bg-slate-800/70 p-0.5"
              >
                {listProfiles().map((profile) => (
                  <button
                    key={profile.id}
                    type="button"
                    onClick={() => handleProfileSwitch(profile.id)}
                    aria-pressed={activeProfile.id === profile.id}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition ${
                      activeProfile.id === profile.id
                        ? 'bg-emerald-600 text-white shadow'
                        : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
                    }`}
                  >
                    {profile.label}
                  </button>
                ))}
              </div>
              {/* MONTE CARLO — tombol khusus TERPISAH dari toggle (aturan mutlak §1 no.3).
                  Toggle tetap hanya memuat AusSAR & IAMSAR; tombol ini bergaya
                  berbeda (violet) dan membuka layar penuh Monte Carlo. */}
              <button
                type="button"
                onClick={() => setMcOpen(true)}
                title="Profil Monte Carlo — simulasi drift partikel (layar penuh)"
                className="px-2.5 py-1 text-xs font-bold rounded-md transition bg-violet-600 text-white shadow hover:bg-violet-500 border border-violet-300"
              >
                Monte Carlo
              </button>
              {/* Tombol Kelola Akun (khusus role developer) */}
              {userRole === 'developer' && (
                <a
                  href="/akun"
                  title="Tambah / kelola akun portal"
                  className="flex items-center gap-1.5 text-xs bg-orange-500/15 text-orange-300 hover:bg-orange-500/30 hover:text-orange-200 font-bold px-3 py-1.5 rounded-lg shadow transition-all border border-orange-400/30"
                >
                  <Users className="h-3.5 w-3.5" /> Kelola Akun
                </a>
              )}
              {/* Tombol Profil Saya — avatar + nama, semua role */}
              <a
                href="/profil"
                title="Profil saya — avatar, nama, WhatsApp, email"
                className="flex items-center gap-2 text-xs bg-slate-700/60 hover:bg-slate-600 text-slate-100 hover:text-white font-bold px-2.5 py-1.5 rounded-lg shadow transition-all border border-slate-500/40"
              >
                {userAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={userAvatar}
                    alt="Avatar"
                    className="h-5 w-5 rounded-full object-cover ring-1 ring-slate-400"
                  />
                ) : (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-orange-500 text-[10px] text-white">
                    {(userName ?? 'U').trim().charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="hidden max-w-[140px] truncate sm:inline">{userName ?? 'Profil'}</span>
              </a>
              {/* Badge role pengguna (portal login) */}
              <span
                title="Masuk sebagai developer"
                className="flex items-center gap-1.5 text-xs bg-emerald-500/10 text-emerald-300 font-bold px-2.5 py-1.5 rounded-lg border border-emerald-400/30"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Developer
              </span>
              {/* Tombol Keluar (logout) */}
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/auth/logout', { method: 'POST' });
                  window.location.href = '/login';
                }}
                title="Keluar dari portal"
                className="flex items-center gap-1.5 text-xs bg-slate-700/60 hover:bg-red-600 text-slate-200 hover:text-white font-bold px-3 py-1.5 rounded-lg shadow transition-all border border-slate-500/40"
              >
                <LogOut className="h-3.5 w-3.5" /> Keluar
              </button>
              {/* Tombol AI Assistant */}
              <button
                type="button"
                onClick={() => setIsAiChatOpen((prev) => !prev)}
                className="flex items-center gap-1.5 text-xs bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold px-3 py-1.5 rounded-lg shadow transition-all border border-emerald-400/30"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-200" /> AI Assistant
              </button>
              {/* Tombol Manual referensi (per profil): AusSAR → Manual SAR AUS
                  (Combined + Appendix I/J/K); IAMSAR → Referensi IAMSAR Vol I–III (R2). */}
              {activeProfile.id === 'iamsar' ? (
                <>
                  {/* Pengaman render (laporan operator produksi: klik tombol
                      notifikasi keputusan memicu client-side exception yang
                      mematikan seluruh halaman) — batasi ledakan pada komponen
                      keputusan; aplikasi & worksheet lain tetap berjalan. */}
                  <IamsarErrorBoundary label="Pusat Keputusan IAMSAR">
                    <IamsarDecisionCenter />
                  </IamsarErrorBoundary>
                  {/* Planner Multi-Unit (Bagian A–E) — satu instansi page-level,
                      dibuka lewat event dari panel worksheet/DecisionCenter. */}
                  <IamsarMultiUnitPlanner />
                  <button
                    type="button"
                    onClick={() => setIsIamsarManualOpen(true)}
                    title="Buka referensi IAMSAR Manual 2022 (Vol I Organisasi, Vol II Mission Coordination + App. N/L, Vol III Mobile Facilities + App. D/E/F)"
                    className="flex items-center gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-1.5 rounded-lg shadow transition-colors border border-blue-400/40"
                  >
                    <BookOpen className="h-3.5 w-3.5" /> Manual IAMSAR
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsAusSarManualOpen(true)}
                  title="Buka Australian SAR Manual (Combined + Appendix I Tables & Graphs, Appendix J Errors of Position, Appendix K Worksheets) — referensi nilai tabel untuk worksheet"
                  className="flex items-center gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-1.5 rounded-lg shadow transition-colors border border-blue-400/40"
                >
                  <BookOpen className="h-3.5 w-3.5" /> Manual SAR AUS
                </button>
              )}
              {/* Tombol Cetak Peta A3 */}
              <button
                type="button"
                onClick={() => setIsPrintA3Open(true)}
                className="flex items-center gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-lg shadow transition-colors"
              >
                <Printer className="h-3.5 w-3.5" /> Cetak Peta A3
              </button>
              {/* Tombol Recalculate: hitung ulang seluruh worksheet dari nilai
                  input terbaru — nilai antar worksheet yang saling bersambung
                  (angin ASW, arus laut, Ao, Fs, track spacing, aset) sudah
                  diperbarui otomatis; tombol ini memaksa remount penuh. */}
              <button
                type="button"
                onClick={handleRecalculateAll}
                title="Hitung ulang seluruh worksheet dari nilai input terbaru (perubahan manual di satu worksheet otomatis diteruskan ke worksheet terkait)"
                className="flex items-center gap-1.5 text-xs bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-3 py-1.5 rounded-lg shadow transition-colors border border-indigo-400/40"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Recalculate
              </button>
              {/* Tombol Bersihkan Semua / Clear All */}
              <button
                type="button"
                onClick={() => setIsClearConfirmOpen(true)}
                className="flex items-center gap-1.5 text-xs bg-rose-700 hover:bg-rose-600 text-white font-bold px-3 py-1.5 rounded-lg shadow transition-colors border border-rose-500/40"
                title="Bersihkan semua data di seluruh tab untuk memulai kasus soal baru"
              >
                <Trash2 className="h-3.5 w-3.5" /> Bersihkan Semua
              </button>
              <button
                type="button"
                onClick={handleClearActiveTab}
                className="flex items-center gap-1.5 text-xs bg-amber-600 hover:bg-amber-500 text-white font-bold px-3 py-1.5 rounded-lg shadow transition-colors border border-amber-400/40"
                title="Bersihkan input pada tab yang sedang dibuka"
              >
                <Trash2 className="h-3.5 w-3.5" /> Bersihkan Tab Ini
              </button>
              <CaseManager
                buildState={buildCaseState}
                applyState={handleApplyCaseState}
                onActiveCaseChange={setActiveSarCase}
                activeCaseId={activeSarCase?.id ?? null}
                profileId={activeProfile.id}
              />
              <ExportButtons data={searchActionPlanData} caseTitle="SAR_Search_Action_Plan" />
              {/* Copyright pojok kanan bawah header (klik → modal hak cipta) */}
              <CopyrightFooter align="right" className="ml-auto py-0" />
            </div>
          </div>
        </div>
      </header>

      {/* Controller Print Mode lembar plotting (dukungan deep-link ?printTarget=...) */}
      <PrintScopeController />

      {/* Main Container — SATU KOLOM TERPADU (kanan-kiri digabung):
          kontainer worksheet (tab bar + konten tab) membentang lebar penuh,
          peta Leaflet + panel cuaca + ringkasan misi digeser ke BAWAH
          kontainer worksheet (berlaku untuk kedua profil AusSAR & IAMSAR). */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-5 flex flex-col gap-6">
        {/* Kontainer Terpadu: Worksheets & Tools (lebar penuh) */}
        <section className="space-y-4">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            {/* Navigation Tabs List — NAVIGASI TERPADU SATU CONTAINER dengan
                EMPAT KATEGORI sebagai section heading (KOMANDO / UDARA /
                LAUT / DARAT). Worksheet Intercept, Alokasi Aset, Hitung
                Dasar, dan Renops punya instansi per domain dengan state
                mandiri; Briefing & De-briefing, Pola & Rute, Generator Soal,
                dan ringkasan tetap tanpa kelompok domain. SEMUA tab tampil
                (wrap per baris), tanpa scroll samping. TIDAK ada card/border
                per kategori — satu background, satu pembungkus; badge kategori
                hanya heading berwarna + garis halus. Lebar 100% kolom kiri
                (gutter kiri 32 px untuk rel dekoratif). WorksheetMindMap
                menggambar REL VERTIKAL tunggal yang menyambung keempat
                heading + bus ke setiap tab — pulsa data (kometa) bergerak
                dari tab sumber melalui rel menuju tab penerima sesuai
                WORKSHEET_DATA_FLOWS. */}
            <div className="relative mb-3" id="worksheet-tabs-host">
              {/* TAB BAR PER PROFIL — DUA VERSI TERPISAH TANPA WIRING:
                  AusSAR = bar navigasi asli persis commit df81e87;
                  IAMSAR = bar container terpadu persis commit 5891951
                  (konten via dispatcher IamsarTabPanel). Toggle profil →
                  bar & tab aktif berganti. */}
              {activeProfile.id === 'aussar' ? (
                <AusSarTabsList aiBadgeDot={aiBadgeDot} />
              ) : (
              <TabsList className="w-full min-w-0 flex flex-col h-auto items-stretch gap-0 rounded-xl border border-slate-300/80 bg-gradient-to-b from-slate-100/90 to-slate-200/70 p-2 pl-8 shadow-inner">
                {/* Baris komando lintas domain: ringkasan + alat lintas domain */}
                <div data-mm-group="umum" className="px-1 py-1.5">
                  {/* Section heading kategori — badge berwarna + garis halus,
                      TANPA card/border/background sendiri */}
                  <div className="flex items-center gap-2">
                    <span
                      data-mm-badge="umum"
                      className="relative z-30 inline-flex select-none items-center gap-1 rounded-md bg-slate-600 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-sm print:hidden"
                      title="Tab komando lintas domain: ringkasan, pola & rute, briefing & de-briefing, generator soal, UPS plotting, hitung dasar (semua grup di bar ini lintas domain udara/laut/darat)"
                    >
                      <Flag className="h-3 w-3" /> Komando
                    </span>
                    <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-slate-400/60 to-transparent" />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <TabsTrigger
                    value="all-worksheets"
                    className={NAV_TAB_BASE}
                    data-tab-value="all-worksheets"
                  >
                    <FileCheck className="h-3.5 w-3.5 mr-1 text-emerald-300" /> Semua Worksheet
                  </TabsTrigger>
                  <TabsTrigger
                    value="search-pattern"
                    className={NAV_TAB_BASE}
                    data-tab-value="search-pattern"
                  >
                    <Navigation className="h-3.5 w-3.5 mr-1 text-emerald-600" /> Search Pattern{aiBadgeDot('search-pattern')}
                  </TabsTrigger>
                  <TabsTrigger
                    value="briefing-debrief"
                    className={NAV_TAB_BASE}
                    data-tab-value="briefing-debrief"
                  >
                    <ClipboardList className="h-3.5 w-3.5 mr-1 text-indigo-600" /> Briefing &amp; De-briefing{aiBadgeDot('briefing-debrief')}
                  </TabsTrigger>
                  <TabsTrigger
                    value="generator"
                    className={NAV_TAB_BASE}
                    data-tab-value="generator"
                  >
                    <Sparkles className="h-3.5 w-3.5 mr-1 text-violet-500" /> Generator Soal
                  </TabsTrigger>
                  <TabsTrigger
                    value="peta-ups"
                    className={NAV_TAB_BASE}
                    data-tab-value="peta-ups"
                  >
                    <MapIcon className="h-3.5 w-3.5 mr-1" /> Peta dan UPS{aiBadgeDot('peta-ups')}
                  </TabsTrigger>
                  {/* Hitung Dasar — alat bantu konversi (jarak, kecepatan,
                      waktu, zona waktu, S·V·T) dicopy dari AusSAR; komponen
                      mandiri tanpa state profil (BasicCalculation). */}
                  <TabsTrigger
                    value="basic-calc"
                    className={NAV_TAB_BASE}
                    data-tab-value="basic-calc"
                  >
                    <Calculator className="h-3.5 w-3.5 mr-1" /> Hitung Dasar
                  </TabsTrigger>
                  </div>
                </div>

                {/* KELOMPOK 1 — DOMAIN UDARA — worksheet udara IAMSAR Vol II
                    App. K: AWA (K-10) + Aero Drift (K-6/K-7). Alat lintas
                    domain (UPS, Hitung Dasar) ada di Komando; Intercept &
                    Renops TIDAK ada worksheet-nya di IAMSAR (inventaris §5).
                    Alokasi Aset DITAMBAH sebagai COPY FITUR dari profil
                    AusSAR (tanpa penghitungan EST — permintaan operator). */}
                <div data-mm-group="udara" className="px-1 py-1.5">
                  {/* Section heading kategori — badge berwarna + garis halus,
                      TANPA card/border/background sendiri */}
                  <div className="flex items-center gap-2">
                    <span
                      data-mm-badge="udara"
                      className="relative z-30 inline-flex select-none items-center gap-1 rounded-md bg-sky-700 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-sm print:hidden"
                      title="Domain udara: worksheet aeronautical IAMSAR — AWA (K-10), Aeronautical Drift (K-6/K-7), Intercept & Escort (Sec. 19), Alokasi Aset (copy AusSAR, tanpa EST)"
                    >
                      <Plane className="h-3 w-3" /> Udara
                    </span>
                    <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-sky-400/60 to-transparent" />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <TabsTrigger value="awa" className={NAV_TAB_BASE} data-tab-value="awa">
                    <Wind className="h-3.5 w-3.5 mr-1" /> 1. AWA (K-10){aiBadgeDot('awa')}
                  </TabsTrigger>
                  <TabsTrigger value="aero" className={NAV_TAB_BASE} data-tab-value="aero">
                    <Plane className="h-3.5 w-3.5 mr-1" /> 2. ADW (K-6/K-7){aiBadgeDot('aero')}
                  </TabsTrigger>
                  {/* Escort Pesawat — Aircraft Intercept & Escort (IAMSAR Vol III
                      2022 Sec. 19, hlm. 19-1..19-10): head-on/overtaking/offset/
                      DF/MTTSI + hasil digambar ke UPS sebagai vektor berlabel. */}
                  <TabsTrigger value="escort" className={NAV_TAB_BASE} data-tab-value="escort">
                    <Target className="h-3.5 w-3.5 mr-1" /> 3. Intercept &amp; Escort (Sec. 19){aiBadgeDot('escort')}
                  </TabsTrigger>
                  {/* Alokasi Aset — COPY FITUR dari AusSAR (transit/OSE/luas
                      sapuan per alut) TANPA penghitungan EST; instansi
                      mandiri IAMSAR via IamsarTabPanel. */}
                  <TabsTrigger value="asset-allocation-udara" className={NAV_TAB_BASE} data-tab-value="asset-allocation-udara">
                    <Anchor className="h-3.5 w-3.5 mr-1 text-purple-500" /> 4. Alokasi Aset
                  </TabsTrigger>
                  </div>
                </div>

                {/* KELOMPOK 2 — DOMAIN LAUT — worksheet marine IAMSAR Vol II
                    App. K: ASW (K-19) → Sweep Width laut (N-4/N-7) → Datum
                    (K-13/K-14 + rantai current). WS 8 tidak ada di IAMSAR
                    (isi sweep width sudah tercakup N-4/N-7); perencanaan
                    App. L/M pindah ke grup lintas domainnya sendiri. */}
                <div data-mm-group="laut" className="px-1 py-1.5">
                  {/* Section heading kategori — badge berwarna + garis halus,
                      TANPA card/border/background sendiri */}
                  <div className="flex items-center gap-2">
                    <span
                      data-mm-badge="laut"
                      className="relative z-30 inline-flex select-none items-center gap-1 rounded-md bg-blue-800 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-sm print:hidden"
                      title="Domain laut: worksheet marine IAMSAR — ASW (K-19), Sweep Width (N-4/N-7), Datum K-13/K-14 + rantai current (TWC K-22, WC K-26, LW K-28), Alokasi Aset (copy AusSAR, tanpa EST)"
                    >
                      <Ship className="h-3 w-3" /> Laut
                    </span>
                    <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-blue-400/60 to-transparent" />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <TabsTrigger value="asw" className={NAV_TAB_BASE} data-tab-value="asw">
                    <Wind className="h-3.5 w-3.5 mr-1" /> 1. ASW (K-19){aiBadgeDot('asw')}
                  </TabsTrigger>
                  <TabsTrigger value="ws2" className={NAV_TAB_BASE} data-tab-value="ws2">
                    <Split className="h-3.5 w-3.5 mr-1" /> 2. Sweep Width (N-4/N-7){aiBadgeDot('ws2')}
                  </TabsTrigger>
                  <TabsTrigger value="ws1" className={NAV_TAB_BASE} data-tab-value="ws1">
                    <Ship className="h-3.5 w-3.5 mr-1" /> 3. Datum (K-13/K-14){aiBadgeDot('ws1')}
                  </TabsTrigger>
                  {/* Datum lanjutan — rantai App. K: TWC (K-22), WC (K-26),
                      LW (K-28), E (K-31/K-32) — tab tersendiri (permintaan
                      operator), satu store bersama dengan tab Datum. */}
                  <TabsTrigger value="datum-chain" className={NAV_TAB_BASE} data-tab-value="datum-chain">
                    <Ship className="h-3.5 w-3.5 mr-1" /> 4. Datum Lanjutan (TWC/WC/LW/E){aiBadgeDot('datum-chain')}
                  </TabsTrigger>
                  <TabsTrigger value="asset-allocation-laut" className={NAV_TAB_BASE} data-tab-value="asset-allocation-laut">
                    <Anchor className="h-3.5 w-3.5 mr-1 text-purple-500" /> 5. Alokasi Aset
                  </TabsTrigger>
                  </div>
                </div>

                {/* KELOMPOK 3 — DOMAIN DARAT — pencarian darat IAMSAR:
                    Tabel N-9 (sweep width visual land) + N-10 (koreksi
                    vegetasi/terrain). Tab AusSAR WS 3 (Land)/WS 4 (Radius)
                    TIDAK ada di IAMSAR (inventaris §5) → diganti tab ini;
                    hasil W darat lanjut ke grup Perencanaan App. L/M. */}
                <div data-mm-group="darat" className="px-1 py-1.5">
                  {/* Section heading kategori — badge berwarna + garis halus,
                      TANPA card/border/background sendiri */}
                  <div className="flex items-center gap-2">
                    <span
                      data-mm-badge="darat"
                      className="relative z-30 inline-flex select-none items-center gap-1 rounded-md bg-amber-600 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-sm print:hidden"
                      title="Domain darat: pencarian darat IAMSAR — sweep width Tabel N-9 + koreksi vegetasi/terrain N-10, lanjut App. L"
                    >
                      <Mountain className="h-3 w-3" /> Darat
                    </span>
                    <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-amber-400/60 to-transparent" />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <TabsTrigger value="land" className={NAV_TAB_BASE} data-tab-value="land">
                    <Mountain className="h-3.5 w-3.5 mr-1" /> 1. Land (N-9/N-10){aiBadgeDot('land')}
                  </TabsTrigger>
                  </div>
                </div>

                {/* KELOMPOK 4 — PERENCANAAN APP. L/M (LINTAS DOMAIN):
                    worksheet perencanaan IAMSAR environment-agnostic — datum
                    hulu bisa dari laut (K-13/K-14), udara (K-6/K-7), atau
                    garis/area darat (App. L); bukan tab khusus laut. */}
                <div data-mm-group="applan" className="px-1 py-1.5">
                  {/* Section heading kategori — badge berwarna + garis halus,
                      TANPA card/border/background sendiri */}
                  <div className="flex items-center gap-2">
                    <span
                      data-mm-badge="applan"
                      className="relative z-30 inline-flex select-none items-center gap-1 rounded-md bg-emerald-700 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-sm print:hidden"
                      title="Perencanaan App. L/M — lintas domain: Zta, Datums Diverging, Effort Allocation, EA Generalized, Action Plan, Evaluation, Initial Probability Maps"
                    >
                      <Layers className="h-3 w-3" /> App. L/M
                    </span>
                    <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-emerald-400/60 to-transparent" />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <TabsTrigger value="zta" className={NAV_TAB_BASE} data-tab-value="zta">
                    <Layers className="h-3.5 w-3.5 mr-1" /> 1. Zta (L-1){aiBadgeDot('zta')}
                  </TabsTrigger>
                  <TabsTrigger value="wdd" className={NAV_TAB_BASE} data-tab-value="wdd">
                    <Layers className="h-3.5 w-3.5 mr-1" /> 2. Datums Diverging (L-4){aiBadgeDot('wdd')}
                  </TabsTrigger>
                  <TabsTrigger value="ea" className={NAV_TAB_BASE} data-tab-value="ea">
                    <Layers className="h-3.5 w-3.5 mr-1" /> 3. Effort Allocation (L-7/L-8){aiBadgeDot('ea')}
                  </TabsTrigger>
                  <TabsTrigger value="ea-gen" className={NAV_TAB_BASE} data-tab-value="ea-gen">
                    <Layers className="h-3.5 w-3.5 mr-1" /> 4. EA Generalized (L-18/L-19){aiBadgeDot('ea-gen')}
                  </TabsTrigger>
                  <TabsTrigger value="sap" className={NAV_TAB_BASE} data-tab-value="sap">
                    <Layers className="h-3.5 w-3.5 mr-1" /> 5. Action Plan (L-23/24){aiBadgeDot('sap')}
                  </TabsTrigger>
                  <TabsTrigger value="eval" className={NAV_TAB_BASE} data-tab-value="eval">
                    <Layers className="h-3.5 w-3.5 mr-1" /> 6. Evaluation (L-28){aiBadgeDot('eval')}
                  </TabsTrigger>
                  <TabsTrigger value="mpm" className={NAV_TAB_BASE} data-tab-value="mpm">
                    <Layers className="h-3.5 w-3.5 mr-1" /> 7. Initial Prob. Maps (App. M){aiBadgeDot('mpm')}
                  </TabsTrigger>
                  </div>
                </div>
              </TabsList>
              )}

              {/* Animasi peta pikiran: pulsa data bergerak dari tab sumber
                  melalui node grup & pusat menuju tab penerima yang berkaitan */}
              <WorksheetMindMap hostId="worksheet-tabs-host" flows={WORKSHEET_DATA_FLOWS} activeTab={activeTab} />
            </div>

            {/* TAHAP 4: profil kerangka (notPopulated, mis. IAMSAR) merender
                halaman kerangka saja — seluruh konten worksheet profil sumber
                (AusSAR) tidak dirender dan state-nya tidak tersentuh. */}
            {!activeProfile.notPopulated ? (
              <>
            {/* TAB: SEMUA WORKSHEET (SUMMARY VIEW) */}
            <TabsContent value="all-worksheets" key={`all-tab-${caseVersion}-${tabClearVersions['all-worksheets'] ?? 0}`} className="mt-0">
              <AllWorksheetsView
                key={`all-${caseVersion}`}
                sections={allWsSections}
                lkp={lkp}
                datumResults={datumResults}
                searchResults={searchResults}
                aswDirFrom={asw.aswDirFrom}
                aswSpeed={asw.aswSpeed}
              />
            </TabsContent>

            {/* TAB 1: AWA + MANEUVERING BOARD */}
            <TabsContent value="awa" key={`awa-tab-${caseVersion}-${tabClearVersions.awa ?? 0}`} className="aussar-print-tab mt-0 space-y-4">
              <AusSarOriginalWorksheet
                docId="awa"
                values={buildAwaOverlays({
                  observations: awaObservations,
                  rows: awa.rows,
                  awaDirFrom: awa.aswDirFrom,
                  awaSpeed: awa.aswSpeed,
                  awaValid: awa.isValid,
                  caseTitle: awaContext.caseTitle,
                  caseNumber: awaContext.caseNumber,
                  date: aeroInputs?.date,
                  plannerName: awaContext.plannerName || userName || undefined,
                  datumNumber: awaContext.datumNumber,
                  searchPlan: searchPlanCase,
                })}
              />
              <AWAWorksheet
                key={`awa-${caseVersion}`}
                onDataChange={setAwaWorksheet}
                onObservationsChange={setAwaObservations}
                onContextChange={setAwaContext}
                initialState={loadedInitialState?.awa}
                searchPlan={searchPlanCase}
                onSearchPlanChange={setSearchPlanCase}
                /* Koordinat ADW point A.2 — lokasi tombol "Ambil Angin
                   Ketinggian (Live)" di worksheet AWA. Diambil dari draft
                   ADW yang sedang diedit (update saat mengetik), fallback
                   ke initialState kasus yang dimuat. */
                incidentPos={aeroDraft?.incidentPos ?? loadedInitialState?.aero?.incidentPos ?? undefined}
                authUserName={userName ?? undefined}
              />
              <div className="print-companion-page" id="mobo-awa">
                <ManeuveringBoard
                  key={`awa-mobo-${caseVersion}`}
                  printTargetId="mobo-awa"
                  highlightVectorId={blinkSource?.target === 'mobo-awa' ? blinkSource.vectorId : null}
                  title="Papan Manuver Angin Atas (AWA Maneuvering Board)"
                  subtitle="Plotting Vektor Angin pada Berbagai Ketinggian & Hasil Resultan AWA (Appendix K-10)"
                  vectors={awaBoardVectors}
                  unitLabel="kts"
                  autoFitOrigin
                  embedded
                />
              </div>
            </TabsContent>

            {/* TAB 2: AERONAUTICAL DRIFT WORKSHEET (ADW) -> PRODUCES LKP */}
            <TabsContent value="aero" key={`aero-tab-${caseVersion}-${tabClearVersions.aero ?? 0}`} className="aussar-print-tab mt-0 space-y-4">
              <AusSarOriginalWorksheet
                docId="adw"
                values={buildAdwOverlays({
                  caseTitle: aeroInputs?.caseTitle,
                  // Default "01" (editable di worksheet interaktif ADW).
                  caseNumber: aeroInputs?.caseNumber || '01',
                  date: aeroInputs?.date,
                  plannerName: aeroInputs?.plannerName || userName || undefined,
                  datumNumber: aeroInputs?.datumNumber || '01',
                  searchPlan: searchPlanCase,
                  searchObject: aeroInputs?.searchObject,
                  incidentTime: aeroInputs?.incidentTime,
                  endOfGlideTime: adwDerivedDistressTime,
                  aircraft: aeroResults?.positionValid && aeroResults.aircraftActive
                    ? {
                      incidentPos: aeroResults.incidentPos,
                      altMaxFt: aeroInputs?.aircraftAltMaxFt ?? null,
                      altMinFt: aeroInputs?.aircraftAltMinFt ?? null,
                      glideRatio: aeroInputs?.aircraftGlideRatio ?? null,
                      altLossFt: aeroResults.aircraftAltLossFt,
                      rateOfDescent: aeroResults.aircraftRateOfDescentFtMin,
                      timeOfDescentMin: aeroResults.aircraftTimeOfDescentMin,
                      glideDistanceNm: aeroResults.aircraftGlideDistanceNm,
                      glideDir: aeroResults.aircraftGlideVector?.dir ?? null,
                      windDir: aeroResults.aircraftWindVector?.dir ?? null,
                      windDisplacementNm: aeroResults.aircraftWindDisplacementNm,
                      displacementDir: aeroResults.aircraftGlideDisplacementVector?.dir ?? null,
                      displacementNm: aeroResults.aircraftGlideDisplacementVector?.mag ?? null,
                      descentHeading: aeroResults.aircraftDescentHeadingTrueDeg,
                      awaDir: awa.aswDirFrom,
                      awaSpeed: awa.aswSpeed,
                      landingPos: aeroResults.landingPos,
                    }
                    : null,
                  parachute: aeroResults?.positionValid && aeroResults.parachuteActive
                    ? {
                      incidentPos: aeroResults.incidentPos,
                      altMaxFt: aeroInputs?.parachuteAltMaxFt ?? null,
                      altMinFt: aeroInputs?.parachuteTerrainAltFt ?? null,
                      glideRatio: aeroInputs?.parachuteGlideRatio ?? null,
                      altLossFt: aeroResults.parachuteAltLossFt,
                      rateOfDescent: aeroResults.parachuteRateOfDescentFtMin,
                      timeOfDescentMin: aeroResults.parachuteTimeOfDescentMin,
                      glideDistanceNm: aeroResults.parachuteGlideDistanceNm,
                      glideDir: aeroResults.parachuteGlideVector?.dir ?? null,
                      windDir: aeroResults.parachuteWindVector?.dir ?? null,
                      windDisplacementNm: aeroResults.parachuteWindDisplacementNm,
                      displacementDir: aeroResults.parachuteDisplacementVector?.dir ?? null,
                      displacementNm: aeroResults.parachuteDisplacementVector?.mag ?? null,
                      descentHeading: aeroResults.parachuteDescentHeadingTrueDeg,
                      awaDir: awa.aswDirFrom,
                      awaSpeed: awa.aswSpeed,
                      landingPos: aeroResults.landingPos,
                    }
                    : null,
                })}
              />
              <div className="bg-sky-50 border border-sky-200 rounded-lg p-3 text-xs flex flex-wrap items-center justify-between gap-2 print:hidden">
                <div className="flex items-center gap-2">
                  <Plane className="h-5 w-5 text-sky-700" />
                  <div>
                    <span className="font-bold text-sky-950">Integrasi Alur Operasional Basarnas:</span>
                    <p className="text-sky-800 text-[11px]">
                      Input Angin Atas diambil otomatis dari <strong>AWA</strong> ({awa.isValid ? `${awa.aswDirFrom.toFixed(1)}°T / ${awa.aswSpeed.toFixed(2)} kts` : 'belum tersedia; lengkapi data AWA terlebih dahulu'}).
                      Hasil koordinat pendaratan (Landing Position) digunakan sebagai <strong>LKP</strong> operasi selanjutnya.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-xs text-sky-900 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={adwSyncLkp}
                      onChange={(e) => setAdwSyncLkp(e.target.checked)}
                      className="rounded text-sky-600" suppressHydrationWarning
                    />
                    Sinkron Otomatis ke LKP
                  </label>
                  {aeroResults?.positionValid && (
                    <button
                      type="button"
                      onClick={() => setLkp(aeroResults.landingPos)}
                      className="bg-sky-600 hover:bg-sky-700 text-white font-bold px-2.5 py-1 rounded text-xs transition"
                    >
                      Terapkan Jadi LKP
                    </button>
                  )}
                </div>
              </div>

              <AeronauticalDriftWorksheet
                key={`aero-${caseVersion}`}
                initialLkp={lkp}
                awaDirFrom={awa.aswDirFrom}
                awaSpeedKts={awa.aswSpeed}
                awaIsValid={awa.isValid}
                initialState={aeroDraft ?? loadedInitialState?.aero}
                onResults={setAeroResults}
                onStateChange={(s) => {
                  setAeroDraft(s);
                  // Suntingan manual kotak "Search object" = keputusan terakhir
                  // planner — catat agar apply AI berikutnya tidak menimpanya.
                  if (typeof s.searchObject === 'string' && s.searchObject.trim() !== ''
                    && s.searchObject !== (aeroDraft ?? loadedInitialState?.aero)?.searchObject) {
                    markObjectPick(s.searchObject);
                  }
                }}
                onDerivedDistressTime={setAdwDerivedDistressTime}
                searchPlan={searchPlanCase}
                onSearchPlanChange={setSearchPlanCase}
              />
              <PrintCompanionMap
                title="LAMPIRAN: PETA PLOTTING AERONAUTICAL DRIFT & LKP"
                worksheetRef="ADW (AERONAUTICAL DRIFT)"
                lkp={lkp}
                mapCenter={mapCenter}
                markers={markers}
                lines={lines}
                polygons={polygons}
                circles={circles}
                searchAreaLength={searchAreaLength}
                searchAreaWidth={searchAreaWidth}
                searchAreaOrientation={searchAreaOrientation}
                ws1Ao={ws1Ao}
              />
            </TabsContent>

            {/* TAB: UNIVERSAL PLOTTING SHEET (UPS) */}
            <TabsContent value="ups" key={`ups-tab-${caseVersion}-${tabClearVersions.ups ?? 0}`} className="mt-0 space-y-4">
              {aeroResults?.positionValid && (aeroResults.aircraftActive || aeroResults.parachuteActive) && (
                <div className="print-companion-page">
                  <AdwUpsSheet
                    datum={aeroResults.incidentPos}
                    dg={aeroResults.aircraftActive ? aeroResults.aircraftGlideVector : undefined}
                    dd={aeroResults.aircraftActive ? aeroResults.aircraftWindVector : undefined}
                    pg={aeroResults.parachuteActive ? aeroResults.parachuteGlideVector : undefined}
                    pw={aeroResults.parachuteActive ? aeroResults.parachuteWindVector : undefined}
                    pp={aeroResults.parachuteActive ? aeroResults.parachuteDisplacementVector : undefined}
                  />
                </div>
              )}
              <div id="ups-plotter">
                <UPSPlotter
                  key={`ups-${caseVersion}`}
                  highlightVectorId={blinkSource?.target === 'ups' ? blinkSource.vectorId : null}
                lkp={lkp}
                aeroIncidentPos={aeroResults?.positionValid ? aeroResults.incidentPos : undefined}
                aeroEndGlidePos={aeroResults?.positionValid && aeroResults.aircraftActive ? aeroResults.aircraftEndGlidePos : undefined}
                aeroLandingPos={aeroResults?.positionValid ? aeroResults.landingPos : undefined}
                aeroAircraftGlideVector={aeroResults?.positionValid && aeroResults.aircraftActive ? aeroResults.aircraftGlideVector : undefined}
                aeroAircraftWindVector={aeroResults?.positionValid && aeroResults.aircraftActive ? aeroResults.aircraftWindVector : undefined}
                aeroParachuteGlideVector={aeroResults?.positionValid && aeroResults.parachuteActive ? aeroResults.parachuteGlideVector : undefined}
                aeroParachuteWindVector={aeroResults?.positionValid && aeroResults.parachuteActive ? aeroResults.parachuteWindVector : undefined}
                aeroParachuteResultVector={aeroResults?.positionValid && aeroResults.parachuteActive ? aeroResults.parachuteDisplacementVector : undefined}
                datumLeft={datumResults?.datumLeft}
                datumRight={datumResults?.datumRight}
                searchAreaCenter={searchResults?.searchAreaCenter}
                searchAreaLength={searchResults?.searchAreaLength}
                searchAreaWidth={searchResults?.searchAreaWidth}
                searchAreaOrientation={searchResults?.orientationDeg}
                />
              </div>
            </TabsContent>

            {/* TAB 3: ASW + VECTOR MANEUVERING BOARD */}
            <TabsContent value="asw" key={`asw-tab-${caseVersion}-${tabClearVersions.asw ?? 0}`} className="aussar-print-tab mt-0 space-y-4">
              <AusSarOriginalWorksheet
                docId="asw"
                values={buildAswOverlays({
                  observations: aswState.observations,
                  aswDirFrom: asw.aswDirFrom,
                  aswSpeed: asw.aswSpeed,
                  aswErr: asw.aswErr,
                  aswdve: asw.aswdve,
                  totalHours: asw.totalHours,
                  caseTitle: aswState.caseTitle,
                  caseNumber: aswState.caseNumber,
                  date: aeroInputs?.date,
                  plannerName: aswState.plannerName || userName || undefined,
                  datumNumber: aswState.datumNumber,
                  searchPlan: searchPlanCase,
                })}
              />
              <ASWWorksheet
                key={`asw-${caseVersion}`}
                onDataChange={setAswLive}
                onStateChange={handleAswMirror}
                windOverride={windOverride}
                initialState={loadedInitialState?.asw}
                derivedDistressTime={adwDerivedDistressTime}
                searchPlan={searchPlanCase}
                onSearchPlanChange={setSearchPlanCase}
                /* Koordinat LKP — Point A worksheet 1 (Datum) — lokasi tombol
                   "Ambil Angin Permukaan (Live)" di worksheet ASW. */
                lkpPos={lkp}
                authUserName={userName ?? undefined}
              />
              <div className="print-companion-page" id="mobo-asw">
                <ManeuveringBoard
                  key={`asw-mobo-${caseVersion}`}
                  printTargetId="mobo-asw"
                  highlightVectorId={blinkSource?.target === 'mobo-asw' ? blinkSource.vectorId : null}
                  title="Papan Manuver Vektor Permukaan (ASW & Water Current)"
                  subtitle="Plotting Vektor Angin Permukaan (ASW), Arus Laut (SC), dan Vektor Arus Total (TWC)"
                  vectors={aswBoardVectors}
                  unitLabel="NM"
                  autoFitOrigin
                  embedded
                />
              </div>
            </TabsContent>

            {/* TAB 4: WORKSHEET 1 (MARINE DATUM & SEARCH AREA AO) */}
            <TabsContent value="ws1" key={`ws1-tab-${caseVersion}-${tabClearVersions.ws1 ?? 0}`} className="aussar-print-tab mt-0 space-y-4">
              <AusSarOriginalWorksheet
                docId="ws1"
                values={buildWs1Overlays({
                  lkp,
                  incidentTime: asw.distressTime ?? undefined,
                  totalHours: asw.totalHours,
                  seaCurrentDir: datumData?.seaCurrent?.dir ?? null,
                  seaCurrentSpeed: datumData?.seaCurrent?.mag ?? null,
                  aswDirFrom: asw.aswDirFrom,
                  aswSpeed: asw.aswSpeed,
                  leewaySpeed: datumResults?.lw?.leewaySpeed ?? null,
                  leewayDivLeft: datumResults?.lw?.lwLeftDir ?? null,
                  leewayDivRight: datumResults?.lw?.lwRightDir ?? null,
                  leewayObjectLabel: datumResults?.lw?.objectType?.label ?? null,
                  dL: ws1Map?.dL ?? null,
                  dR: ws1Map?.dR ?? null,
                  deL: ws1Map?.deL ?? null,
                  deR: ws1Map?.deR ?? null,
                  De: ws1Map.De > 0 ? ws1Map.De : (datumResults?.De ?? null),
                  xErr: datumResults?.X ?? null,
                  yErr: datumResults?.Y ?? null,
                  E: ws1Map.E > 0 ? ws1Map.E : (datumResults?.E ?? null),
                  fs: worksheet1Fs ?? null,
                  // R exact = E × fs (pembulatan ke atas dilakukan pada baris R rounded).
                  R: ws1Map.E > 0 && worksheet1Fs ? ws1Map.E * worksheet1Fs : null,
                  Ao: ws1Ao ?? null,
                  seaVectorDir: ws1Map.seaVectorDir ?? null,
                  windRecip: ws1Map.windRecip ?? null,
                  wcSpeedEff: ws1Map.wcSpeedEff ?? null,
                  wcDirEff: ws1Map.wcDirEff ?? null,
                  lwMult: ws1Map.lwMult ?? null,
                  lwMod: ws1Map.lwMod ?? null,
                  lwDivAngle: ws1Map.lwDivAngle ?? null,
                  lwProduct: ws1Map.lwProduct ?? null,
                  lwSpeedFinal: ws1Map.lwSpeedEff ?? null,
                  distLR: ws1Map.LR > 0 ? ws1Map.LR : null,
                  leewayGroup: datumResults?.lw?.objectType ? leewayTableGroupKey(datumResults.lw.objectType) : undefined,
                  leewayRowId: datumResults?.lw?.objectType?.id,
                })}
              />
              <Worksheet1
                key={`ws1-${caseVersion}`}
                lkp={lkp}
                datumData={datumData}
                datumResults={datumResults}
                aswDirFrom={asw.aswDirFrom}
                aswSpeed={asw.aswSpeed}
                aswDistressTime={asw.distressTime}
                aswTotalHours={asw.totalHours}
                onAoChange={setWorksheet1Ao}
                onMeasuredChange={setWs1Measured}
                initialMeasured={ws1Measured}
                selectedFs={worksheet1Fs}
                onFsChange={handleWorksheet1FsChange}
                onLeewayObjectChange={(leewayObjectId) => {
                  markLeewayUserPick(leewayObjectId);
                  setDatumSelectionCmd({ ts: Date.now(), leewayObjectId });
                }}
                onXChange={(x) => setDatumSelectionCmd({ ts: Date.now(), X: x })}
                onYChange={(y) => setDatumSelectionCmd({ ts: Date.now(), Y: y })}
                onSeaCurrentChange={(dirToDeg, speedKts) => {
                  // Tombol "Ambil Arus Laut (Live)" worksheet 1 — terapkan via
                  // mekanisme seaCurrentOverride yang sama dengan WeatherPanel.
                  setSeaCurrentOverride({ dir: dirToDeg, speed: speedKts, ts: Date.now() });
                }}
              />
              <DatumWorksheet
                aswDirFrom={asw.aswDirFrom}
                aswSpeed={asw.aswSpeed}
                aswErr={asw.aswErr}
                aswdve={asw.aswdve}
                aswTotalHours={asw.totalHours}
                startLat={lkp.lat}
                startLng={lkp.lng}
                onLKPChange={(lat, lng) => {
                  setLkp({ lat, lng });
                  setIsLkpSet(true);
                }}
                onRequestMapPick={() => {
                  setPickMode(true);
                  setActiveTab('ws1');
                }}
                pickMode={pickMode}
                seaCurrentOverride={seaCurrentOverride}
                onResults={setDatumResults}
                onDisplayResults={setDatumDisplay}
                onDataChange={setDatumData}
                onStateChange={setDatumState}
                initialState={loadedInitialState?.datum}
                externalSelection={datumSelectionCmd}
                onUserPickLeeway={markLeewayUserPick}
                key={`datum-${caseVersion}`}
              />
              <PrintCompanionMap
                title="LAMPIRAN: PETA OPERASI SAR — WORKSHEET 1 (MARINE DATUM & SEARCH AREA)"
                worksheetRef="WORKSHEET 1 (MARINE DATUM)"
                lkp={lkp}
                mapCenter={mapCenter}
                markers={markers}
                lines={lines}
                polygons={polygons}
                circles={circles}
                searchAreaLength={searchAreaLength}
                searchAreaWidth={searchAreaWidth}
                searchAreaOrientation={searchAreaOrientation}
                ws1Ao={ws1Ao}
                driftDistance={datumResults?.driftDistance}
                E={datumResults?.E}
              />
              {/* Penjabaran hitungan Datum Position & Search Area lingkaran (π × R²) —
                  DIKELUARKAN dari worksheet (form asli tidak memuatnya); hitungan
                  berjalan di belakang layar untuk peta laut, penjabaran di bawah ini. */}
              <DatumPositionCard datum={datumResults ?? datumDisplay} derived={ws1Map} />
            </TabsContent>

            {/* TAB 5: WORKSHEET 2 (LEEWAY DIVERGENCE & SUB-AREA DECISION USING AO) */}
            <TabsContent value="ws2" key={`ws2-tab-${caseVersion}-${tabClearVersions.ws2 ?? 0}`} className="aussar-print-tab mt-0 space-y-4">
              <WorksheetSheetBar
                title="Lembar WS 2 — 1 SRU = 1 lembar"
                sheets={ws2Sheets.map((sheet, index) => ({ key: sheet.key, label: sheet.label || `SRU ${index + 1}`, bound: sheet.assetId !== null }))}
                activeKey={shownWs2Key}
                assets={airAssetOptions}
                boundAssetIds={ws2Sheets.map((sheet) => sheet.assetId).filter((id): id is string => id !== null)}
                onSelect={setActiveWs2Key}
                onAddBlank={() => addWs2Sheet()}
                onAddAsset={(assetId) => addWs2Sheet(assetId)}
                onRemove={removeWs2Sheet}
              />
              <AusSarOriginalWorksheet
                docId="ws2"
                onCircleToggle={(id) => {
                  // Lingkaran header Fatigue Factor editable — toggle Yes/No ke
                  // state lembar aktif (Ff baris & dropdown worksheet klasik ikut).
                  if (id !== 'fatigue') return;
                  const active = ws2Sheets.find((s) => s.key === shownWs2Key) ?? ws2Sheets[0];
                  if (!active) return;
                  handleWS2SheetData(active.key, { ...active.data, isFatigue: active.data.isFatigue === 'Yes' ? 'No' : 'Yes' });
                }}
                values={(() => {
                  const activeWs2 = ws2Sheets.find((s) => s.key === shownWs2Key) ?? ws2Sheets[0];
                  const ws2BoundAsset = assets.find((a) => a.id === activeWs2?.assetId);
                  return buildWs2Overlays({
                    platform: activeWs2?.data.searchPlatform ?? '',
                    tasKts: activeWs2?.data.searchTas,
                    target: activeWs2?.data.searchObject ?? '',
                    // Header Search Platform = 'jenis SRU + Call Sign' (mis.
                    // 'Helikopter HR-3604'): jenis dari aset terikat / enum
                    // platform lembar, call sign dari nama aset / sruName AI.
                    sruName: ws2BoundAsset?.name || activeWs2?.data.sruName || activeWs2?.label,
                    assetType: ws2BoundAsset?.type,
                    visibilityIndex: activeWs2?.data.visibilityIndex,
                    windKts: asw.aswSpeed,
                    windDirFrom: asw.aswDirFrom,
                    caseWindKts: activeWs2?.data.caseWindSpeed,
                    // Header Wind WS2 = angin SOAL KASUS dari AI Asisten
                    // (contoh kasus PK-TAL); fallback ASW di builder.
                    caseWindDirFrom: activeWs2?.data.caseWindDirFrom,
                    caseWaveHeightM: activeWs2?.data.caseWaveHeightM,
                    fatigue: activeWs2?.data.isFatigue ?? '',
                    searchNumber: activeWs2?.data.searchNumber ?? caseSearchNumber,
                    piwFlotationKnown: activeWs2?.data.piwFlotationKnown,
                    areaAoNm2: ws1Ao,
                    hoursAvailable: activeWs2?.data.hoursAvailable,
                    fwOverride: activeWs2?.data.fwOverride,
                    fsOverride: activeWs2?.data.fsOverride,
                    wuOverrides: activeWs2?.data.wuOverrides,
                    selectedHeight: activeWs2?.data.selectedHeight,
                    plannerName: userName || undefined,
                    date: wsFillDate,
                  });
                })()}
              />
              {ws2Sheets.map((sheet) => (
                <div key={sheet.key} className={sheet.key === shownWs2Key ? '' : 'hidden'}>
                  <Worksheet2
                    key={`ws2-${caseVersion}-${sheet.key}`}
                    lkp={lkp}
                    datumData={datumData}
                    datumResults={datumResults}
                    aswDirFrom={asw.aswDirFrom}
                    aswSpeedKts={asw.aswSpeed}
                    ws1Ao={ws1Ao}
                    initialState={sheet.data}
                    estHoursFromAllocation={ws2SheetEst[sheet.key]?.hours}
                    estSourceName={ws2SheetEst[sheet.key]?.assetName}
                    onTrackSpacingChange={(result) => handleWS2TrackSpacingChange(sheet.key, result)}
                    caseSearchNumber={caseSearchNumber}
                    onSearchNumberChange={handleCaseSearchNumberChange}
                    onStateChange={(data) => handleWS2SheetData(sheet.key, data)}
                  />
                </div>
              ))}
              <PrintCompanionMap
                title="LAMPIRAN: PETA OPERASI SAR — WORKSHEET 2 (SUB-AREA & LEEWAY DIVERGENCE)"
                worksheetRef="WORKSHEET 2 (SUB-AREA PLANNING)"
                lkp={lkp}
                mapCenter={mapCenter}
                markers={markers}
                lines={lines}
                polygons={polygons}
                circles={circles}
                searchAreaLength={searchAreaLength}
                searchAreaWidth={searchAreaWidth}
                searchAreaOrientation={searchAreaOrientation}
                ws1Ao={ws1Ao}
                driftDistance={datumResults?.driftDistance}
                E={datumResults?.E}
              />
            </TabsContent>

            {/* TAB 6: WORKSHEET 8 (CUMULATIVE POSC USING AO) */}
            <TabsContent value="ws8" key={`ws8-tab-${caseVersion}-${tabClearVersions.ws8 ?? 0}`} className="aussar-print-tab mt-0 space-y-4">
              <WorksheetSheetBar
                title="Lembar WS 8 — 1 SRU = 1 lembar"
                sheets={ws8Sheets.map((sheet, index) => ({ key: sheet.key, label: sheet.label || `SRU ${index + 1}`, bound: sheet.assetId !== null }))}
                activeKey={shownWs8Key}
                assets={vesselAssetOptions}
                boundAssetIds={ws8Sheets.map((sheet) => sheet.assetId).filter((id): id is string => id !== null)}
                onSelect={setActiveWs8Key}
                onAddBlank={() => addWs8Sheet()}
                onAddAsset={(assetId) => addWs8Sheet(assetId)}
                onRemove={removeWs8Sheet}
              />
              <AusSarOriginalWorksheet
                docId="ws8"
                onCircleToggle={(id) => {
                  // Lingkaran header Fatigue Factor editable — toggle Yes/No ke
                  // state lembar aktif (Ff baris & dropdown worksheet klasik ikut).
                  if (id !== 'fatigue') return;
                  const active = ws8Sheets.find((s) => s.key === shownWs8Key) ?? ws8Sheets[0];
                  if (!active) return;
                  handleWS8SheetData(active.key, { ...active.data, isFatigue: active.data.isFatigue === 'Yes' ? 'No' : 'Yes' });
                }}
                values={(() => {
                  const activeWs8 = ws8Sheets.find((s) => s.key === shownWs8Key) ?? ws8Sheets[0];
                  const ws8BoundAsset = assets.find((a) => a.id === activeWs8?.assetId);
                  return buildWs8Overlays({
                    target: activeWs8?.data.searchObject ?? '',
                    eyeHeight: activeWs8?.data.eyeHeight ?? '',
                    visibilityKm: activeWs8?.data.visibilityKm ?? '',
                    // Header Search Platform WS8 = 'jenis + call sign' — mekanisme
                    // sama dengan WS2 (aset terikat / sruName dari AI Asisten).
                    sruName: ws8BoundAsset?.name || activeWs8?.data.sruName || activeWs8?.label,
                    assetType: ws8BoundAsset?.type ?? activeWs8?.data.sruType,
                    windKts: asw.aswSpeed || (datumData?.aswSpeed ?? 0),
                    // Header Wind WS8 = HASIL ASW (arah + laju).
                    windDirFrom: asw.aswDirFrom || (datumData?.aswDirFrom ?? 0),
                    caseWindKts: activeWs8?.data.caseWindSpeed,
                    caseWindDirFrom: activeWs8?.data.caseWindDirFrom,
                    caseWaveHeightM: activeWs8?.data.caseWaveHeightM,
                    fatigue: activeWs8?.data.isFatigue ?? '',
                    searchNumber: activeWs8?.data.searchNumber ?? caseSearchNumber,
                    vesselSpeedKts: activeWs8?.data.vesselSpeedKts,
                    areaAoNm2: ws1Ao,
                    hoursAvailable: activeWs8?.data.hoursAvailable,
                    fwOverride: activeWs8?.data.fwOverride,
                    wuOverrides: activeWs8?.data.wuOverrides,
                    plannerName: userName || undefined,
                    date: wsFillDate,
                  });
                })()}
              />
              {ws8Sheets.map((sheet) => (
                <div key={sheet.key} className={sheet.key === shownWs8Key ? '' : 'hidden'}>
                  <Worksheet8
                    key={`ws8-${caseVersion}-${sheet.key}`}
                    ws1Ao={ws1Ao}
                    windKts={asw.aswSpeed || (datumData?.aswSpeed ?? 0)}
                    windDirFrom={asw.aswDirFrom}
                    initialC={searchResults?.C ?? 0}
                    initialPod={searchResults?.POD ?? 0}
                    initialState={sheet.data}
                    estHoursFromAllocation={ws8SheetEst[sheet.key]?.hours}
                    estSourceName={ws8SheetEst[sheet.key]?.assetName}
                    onTrackSpacingChange={(result) => handleWS8TrackSpacingChange(sheet.key, result)}
                    caseSearchNumber={caseSearchNumber}
                    onSearchNumberChange={handleCaseSearchNumberChange}
                    onStateChange={(data) => handleWS8SheetData(sheet.key, data)}
                  />
                </div>
              ))}
            </TabsContent>

            {/* TAB 7 (per domain): PENGHITUNGAN ALOKASI ASET SRU — UDARA / LAUT / DARAT.
                Satu daftar aset (state `assets`) disaring per domain; perubahan pada
                tab domain digabung kembali ke daftar utama. */}
            <TabsContent value="asset-allocation-udara" key={`assets-udara-tab-${caseVersion}-${tabClearVersions['asset-allocation-udara'] ?? 0}`} className="mt-0 space-y-4">
              <WorksheetSheetBar
                title="Lembar Worksheet Alokasi Aset Udara — 1 SRU = 1 lembar"
                sheets={assetsByDomain.udara.map((asset) => ({ key: asset.id, label: asset.name || 'SRU', bound: true }))}
                activeKey={estAirAsset?.id ?? ''}
                assets={assetsByDomain.udara.map((asset) => ({ id: asset.id, label: asset.name || 'SRU' }))}
                boundAssetIds={assetsByDomain.udara.map((asset) => asset.id)}
                onSelect={setEstAirAssetId}
                onAddBlank={() => addEstDomainAsset('udara')}
                onAddAsset={() => addEstDomainAsset('udara')}
                onRemove={() => {}}
              />
              <AusSarOriginalWorksheet
                docId="est-air"
                values={(() => {
                  const selAir = estAirAsset;
                  if (!selAir) return [];
                  // S (track spacing) hasil lembar WS 2 SRU terkait menimpa S awal aset.
                  const sNm = assetWorksheetSpacing[selAir.id]?.spacingNm ?? selAir.sweepWidthNm;
                  const calc = calculateSruAsset({ ...selAir, sweepWidthNm: sNm }, csp, exitPoint);
                  return buildEstOverlays({
                    air: true,
                    sruName: selAir.name,
                    pic: selAir.pic,
                    enduranceMins: selAir.enduranceHours * 60,
                    transitSpeedKts: selAir.transitSpeedKts,
                    searchSpeedKts: selAir.searchSpeedKts,
                    transitGoMins: calc.transitGoHours * 60,
                    transitBackMins: calc.transitBackHours * 60,
                    transitGoNm: calc.transitGoDistanceNm,
                    transitBackNm: calc.transitBackDistanceNm,
                    totalTransitMins: calc.totalTransitHours * 60,
                    variableTransitMins: calc.variableTransitMinutes,
                    reserveMins: calc.reserveMinutes,
                    tafMins: calc.tafMinutes,
                    tsfMins: calc.totalSafetyFuelMinutes,
                    oseMins: calc.onSceneEnduranceMinutes,
                    estHours: calc.effectiveSearchHours,
                    sweepWidthNm: sNm,
                    sweepAreaNm2: calc.sweepAreaNm2,
                    assignedAreaNm2: selAir.assignedAreaNm2 ?? null,
                    airEngine: selAir.type === 'helicopter' ? 'helicopter' : selAir.airEngineType,
                    tafCondition: selAir.tafCondition,
                    homeBaseLabel: selAir.homeBaseName,
                    vectorIdGo: `transit-go-${selAir.id}`,
                    vectorIdBack: `transit-back-${selAir.id}`,
                  });
                })()}
              />
              <AssetAllocationWorksheet
                key={`assets-udara-${caseVersion}`}
                domain="udara"
                csp={csp}
                exitPoint={exitPoint}
                ws1Ao={ws1Ao}
                assets={assetsByDomain.udara}
                worksheetSpacing={assetWorksheetSpacing}
                onAssetsChange={(updated) => handleDomainAssetsChange('udara', updated)}
              />
              <PrintCompanionMap
                title="LAMPIRAN: PETA ALOKASI ASET SRU UDARA & RUTE TRANSIT"
                worksheetRef="ALOKASI ASET SRU — UDARA"
                lkp={lkp}
                mapCenter={mapCenter}
                markers={markers}
                lines={lines}
                polygons={polygons}
                circles={circles}
                searchAreaLength={searchAreaLength}
                searchAreaWidth={searchAreaWidth}
                searchAreaOrientation={searchAreaOrientation}
                ws1Ao={ws1Ao}
                driftDistance={datumResults?.driftDistance}
                E={datumResults?.E}
              />
            </TabsContent>

            <TabsContent value="asset-allocation-laut" key={`assets-laut-tab-${caseVersion}-${tabClearVersions['asset-allocation-laut'] ?? 0}`} className="mt-0 space-y-4">
              <WorksheetSheetBar
                title="Lembar Worksheet Alokasi Aset Laut — 1 SRU = 1 lembar"
                sheets={assetsByDomain.laut.map((asset) => ({ key: asset.id, label: asset.name || 'SRU', bound: true }))}
                activeKey={estMarAsset?.id ?? ''}
                assets={assetsByDomain.laut.map((asset) => ({ id: asset.id, label: asset.name || 'SRU' }))}
                boundAssetIds={assetsByDomain.laut.map((asset) => asset.id)}
                onSelect={setEstMarAssetId}
                onAddBlank={() => addEstDomainAsset('laut')}
                onAddAsset={() => addEstDomainAsset('laut')}
                onRemove={() => {}}
              />
              <AusSarOriginalWorksheet
                docId="est-maritime"
                values={(() => {
                  const selMar = estMarAsset;
                  if (!selMar) return [];
                  const sNm = assetWorksheetSpacing[selMar.id]?.spacingNm ?? selMar.sweepWidthNm;
                  const calc = calculateSruAsset({ ...selMar, sweepWidthNm: sNm }, csp, exitPoint);
                  return buildEstOverlays({
                    air: false,
                    sruName: selMar.name,
                    pic: selMar.pic,
                    enduranceMins: selMar.enduranceHours * 60,
                    transitSpeedKts: selMar.transitSpeedKts,
                    searchSpeedKts: selMar.searchSpeedKts,
                    transitGoMins: calc.transitGoHours * 60,
                    transitBackMins: calc.transitBackHours * 60,
                    transitGoNm: calc.transitGoDistanceNm,
                    transitBackNm: calc.transitBackDistanceNm,
                    totalTransitMins: calc.totalTransitHours * 60,
                    tsfMins: calc.totalSafetyFuelMinutes,
                    oseMins: calc.onSceneEnduranceMinutes,
                    estHours: calc.effectiveSearchHours,
                    sweepWidthNm: sNm,
                    sweepAreaNm2: calc.sweepAreaNm2,
                    assignedAreaNm2: selMar.assignedAreaNm2 ?? null,
                    homeBaseLabel: selMar.homeBaseName,
                    vectorIdGo: `transit-go-${selMar.id}`,
                    vectorIdBack: `transit-back-${selMar.id}`,
                  });
                })()}
              />
              <AssetAllocationWorksheet
                key={`assets-laut-${caseVersion}`}
                domain="laut"
                csp={csp}
                exitPoint={exitPoint}
                ws1Ao={ws1Ao}
                assets={assetsByDomain.laut}
                worksheetSpacing={assetWorksheetSpacing}
                onAssetsChange={(updated) => handleDomainAssetsChange('laut', updated)}
              />
              <PrintCompanionMap
                title="LAMPIRAN: PETA ALOKASI ASET SRU LAUT & RUTE TRANSIT"
                worksheetRef="ALOKASI ASET SRU — LAUT"
                lkp={lkp}
                mapCenter={mapCenter}
                markers={markers}
                lines={lines}
                polygons={polygons}
                circles={circles}
                searchAreaLength={searchAreaLength}
                searchAreaWidth={searchAreaWidth}
                searchAreaOrientation={searchAreaOrientation}
                ws1Ao={ws1Ao}
                driftDistance={datumResults?.driftDistance}
                E={datumResults?.E}
              />
            </TabsContent>

            {/* Domain darat: bank aset belum memiliki tipe alut darat — tampilkan
                panduan alih-alih lembar EST kosong (WS 3/WS 4 mengelola perencanaan darat). */}
            <TabsContent value="asset-allocation-darat" key={`assets-darat-tab-${caseVersion}-${tabClearVersions['asset-allocation-darat'] ?? 0}`} className="mt-0 space-y-4">
              <Card className="border-amber-300 shadow-sm bg-white overflow-hidden">
                <CardHeader className="bg-amber-50 border-b border-amber-200 py-3.5 px-4">
                  <div className="flex items-center gap-2">
                    <Anchor className="h-5 w-5 text-amber-700" />
                    <div>
                      <CardTitle className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                        ALOKASI ASET SRU — DOMAIN DARAT
                      </CardTitle>
                      <p className="text-[11px] text-slate-500 font-mono">
                        Perencanaan pencarian darat (tim KANSAR / tim SAR darat)
                      </p>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-4 space-y-3">
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Bank aset saat ini belum memiliki tipe alut darat, sehingga lembar OSE/EST darat belum tersedia.
                    Perencanaan pencarian di darat dikelola melalui worksheet berikut:
                  </p>
                  <ul className="text-xs text-slate-700 list-disc pl-5 space-y-1">
                    <li><span className="font-bold">WS 3 (Land)</span> — WSC &amp; POD pencarian darat (tab kelompok Darat).</li>
                    <li><span className="font-bold">WS 4 (Radius)</span> — radius pencarian &amp; luas area trapesium darat.</li>
                    <li><span className="font-bold">Intercept</span> &amp; <span className="font-bold">Renops Darat</span> — konstruksi intercept dan dokumen RENOPS tim darat.</li>
                  </ul>
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                    Bila tipe alut darat (mis. Tim KANSAR, kendaraan sar) ditambahkan ke bank aset, lembar alokasi aset darat akan tampil otomatis di tab ini.
                  </p>
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB 8: POLA PENCARIAN & TRANSIT ASET SRU */}
            <TabsContent value="search-pattern" key={`search-pattern-tab-${caseVersion}-${tabClearVersions['search-pattern'] ?? 0}`} className="mt-0 space-y-4">
              <Card className="border-slate-300 shadow-sm bg-white overflow-hidden">
                <CardHeader className="bg-slate-100 border-b border-slate-300 py-3 px-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Navigation className="h-5 w-5 text-emerald-700" />
                      <div>
                        <CardTitle className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                          SEARCH PATTERN &amp; SEARCH LEGS (POLA PENCARIAN &amp; LINTASAN KAKI)
                        </CardTitle>
                        <p className="text-[11px] text-slate-500 font-mono">
                          Berdasarkan Materi Diklat Basarnas dan panduan perencanaan SAR
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={printActiveWorksheetFit}
                        className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-white font-medium px-2.5 py-1 rounded shadow-2xs transition-colors print:hidden"
                      >
                        <Printer className="h-3.5 w-3.5" /> Cetak Lembar Ini
                      </button>
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-300 font-bold">
                        {searchPatternResult.code}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="p-4 space-y-4">
                  {/* Pattern Selection Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Left: Search Pattern Type */}
                    <div className="space-y-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                      <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <Route className="h-4 w-4 text-emerald-600" /> 1. Search Pattern Configuration (Konfigurasi Pola)
                      </h3>

                      {assets.length > 0 && (
                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1">SRU / asset yang polanya ditampilkan</label>
                          <select value={patternSruRecord?.id ?? (patternWorksheetSource ? '__case-derived__' : '')} onChange={(e) => setPatternAssetId(e.target.value)} className="w-full text-xs bg-white border border-slate-300 rounded p-1.5">
                            {patternWorksheetSource && !patternSruRecord && <option value="__case-derived__">{patternSruName} · dipilih dari analisis AI</option>}
                            {assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.name} · {asset.type}</option>)}
                          </select>
                          {assets.length > 1 && <p className="mt-1 text-[10px] text-amber-800">Pilih satu SRU per tampilan. Geometri sub-area terpisah per SRU belum ditentukan, jadi lintasan tidak digandakan pada batas area yang sama.</p>}
                        </div>
                      )}

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Jenis pola (Search pattern type):
                        </label>
                        <select
                          value={patternType}
                          onChange={(e) => setPatternType(e.target.value as SearchPatternType)}
                          className="w-full text-xs bg-white border border-slate-300 rounded p-1.5 font-semibold text-slate-800"
                        >
                          <option value="PS">Parallel track search (PS) — IAMSAR §5.5.8–5.5.10</option>
                          <option value="CS">Creeping line search (CS) — IAMSAR §5.5.11</option>
                          <option value="SS">Expanding square search (SS) — IAMSAR §5.5.4–5.5.5</option>
                          <option value="VS">Sector search (VS) — IAMSAR §5.5.1–5.5.3</option>
                          <option value="TS">Track line search (TS) — IAMSAR §5.6</option>
                        </select>
                      </div>

                      {primaryIsAir && (
                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1">Konteks pencarian SRU udara</label>
                          <select value={patternEnvironment} onChange={(e) => {
                            const value = e.target.value as '' | 'water' | 'land';
                            setPatternEnvironment(value);
                            setPatternWorksheetSource(value === 'water' ? 'ws2' : value === 'land' ? 'ws3' : '');
                          }} className="w-full text-xs bg-white border border-slate-300 rounded p-1.5">
                            <option value="">Pilih search area</option>
                            <option value="water">Di laut — gunakan Worksheet 2</option>
                            <option value="land">Di darat — gunakan Worksheet 3</option>
                          </select>
                          {/* Hasil deteksi otomatis peta dari koordinat search
                              pattern — panduan operator memilih konteks. */}
                          {seaLandCheck.status === 'loading' && (
                            <div className="mt-1 text-[10px] font-semibold text-sky-700">Deteksi peta: sedang mengecek koordinat search pattern…</div>
                          )}
                          {seaLandCheck.status === 'done' && seaLandCheck.verdict && (
                            <div className={`mt-1 text-[10px] font-bold ${seaLandCheck.verdict === 'water' ? 'text-emerald-700' : 'text-amber-700'}`}>
                              Deteksi peta (koordinat search pattern): {seaLandCheck.verdict === 'water' ? 'di laut — Worksheet 2, Worksheet 3 tidak perlu diisi' : 'menyentuh darat — Worksheet 3 perlu diisi'}
                            </div>
                          )}
                        </div>
                      )}
                      {primaryIsAir && patternEnvironment === 'land' && (
                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1">Ketinggian observasi dari Worksheet 3</label>
                          <select value={patternLandHeight ?? ''} onChange={(e) => setPatternLandHeight(e.target.value ? Number(e.target.value) : null)} className="w-full text-xs bg-white border border-slate-300 rounded p-1.5">
                            <option value="">Pilih kolom ketinggian Worksheet 3</option>
                            {ws3TrackSpacing?.heights.map((height) => <option key={height} value={height}>{height.toLocaleString('id-ID')} ft</option>)}
                          </select>
                        </div>
                      )}

                      <div className="rounded border border-slate-200 bg-white p-2 text-[11px]">
                        <div className="font-semibold text-slate-700">Track Spacing S untuk {patternSruName}</div>
                        <div className={trackSpacing > 0 && patternSpacingSource ? 'font-mono font-bold text-emerald-800' : 'text-amber-800'}>
                          {trackSpacing > 0 && patternSpacingSource ? `${trackSpacing.toFixed(2)} NM · ${patternSpacingSource}` : 'Belum tersedia. Lengkapi worksheet sumber dan pilih konteks pencarian.'}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[11px] font-semibold text-slate-700">Pattern orientation (°T)
                          <input type="number" min="0" max="359.999" step="0.1" value={patternOrientationText} onChange={(e) => setPatternOrientationText(e.target.value)} placeholder="Mengikuti kemiringan search area" className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono" />
                        </label>
                      </div>

                      {patternType === 'VS' && (
                        <div className="grid grid-cols-3 gap-2">
                          <label className="text-[11px] font-semibold text-slate-700">Sector angle (°)<input type="number" min="0" max="359.9" value={sectorAngleText} onChange={(e) => setSectorAngleText(e.target.value)} placeholder="Planner" className="mt-1 w-full rounded border border-slate-300 px-2 py-1" /></label>
                          <label className="text-[11px] font-semibold text-slate-700">Panjang leg (NM)<input type="number" min="0" value={sectorLegLengthText} onChange={(e) => setSectorLegLengthText(e.target.value)} placeholder="Planner" className="mt-1 w-full rounded border border-slate-300 px-2 py-1" /></label>
                          <label className="text-[11px] font-semibold text-slate-700">Jumlah leg<input type="number" min="1" step="1" value={sectorLegCountText} onChange={(e) => setSectorLegCountText(e.target.value)} placeholder="Planner" className="mt-1 w-full rounded border border-slate-300 px-2 py-1" /></label>
                        </div>
                      )}

                      {patternType === 'TS' && (
                        <div className="grid grid-cols-2 gap-2">
                          <label className="text-[11px] font-semibold text-slate-700">Panjang Track Line (NM)<input type="number" min="0" value={trackLineLengthText} onChange={(e) => setTrackLineLengthText(e.target.value)} placeholder="Dari rencana rute" className="mt-1 w-full rounded border border-slate-300 px-2 py-1" /></label>
                          {tsReturn && <label className="text-[11px] font-semibold text-slate-700">Offset jalur pulang (NM)<input type="number" min="0" value={tsReturnOffsetText} onChange={(e) => setTsReturnOffsetText(e.target.value)} placeholder="Dari planner" className="mt-1 w-full rounded border border-slate-300 px-2 py-1" /></label>}
                        </div>
                      )}

                      {(patternType === 'SS' || patternType === 'VS') && (
                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1">
                            Arah Belokan (Turn Direction):
                          </label>
                          <select
                            value={patternTurn}
                            onChange={(e) => setPatternTurn(e.target.value as 'right' | 'left')}
                            className="w-full text-xs bg-white border border-slate-300 rounded p-1.5 font-medium"
                          >
                            <option value="right">Belok Kanan (Starboard / Right Turn)</option>
                            <option value="left">Belok Kiri (Port / Left Turn)</option>
                          </select>
                        </div>
                      )}

                      {patternType === 'TS' && (
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="checkbox"
                            id="tsReturnCb"
                            checked={tsReturn}
                            onChange={(e) => setTsReturn(e.target.checked)}
                            className="rounded text-emerald-600" suppressHydrationWarning
                          />
                          <label htmlFor="tsReturnCb" className="text-xs font-semibold text-slate-700 cursor-pointer">
                            Jalur Pulang-Pergi (Return Track / TSR)
                          </label>
                        </div>
                      )}

                      <div className="text-[11px] text-slate-600 bg-white p-2 rounded border border-slate-200">
                        {searchPatternResult.description}
                      </div>
                    </div>

                    {/* Right: Primary SRU Status */}
                    <div className="space-y-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                          <Anchor className="h-4 w-4 text-purple-600" /> 2. SRU Terpilih ({patternSruName})
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setMainMapToolMode('pan');
                            setPickSruMode(!pickSruMode);
                            setPickMode(false);
                          }}
                          className={`text-[10px] px-2 py-0.5 rounded font-bold transition ${
                            pickSruMode
                              ? 'bg-purple-600 text-white'
                              : 'bg-white border border-purple-300 text-purple-700 hover:bg-purple-100'
                          }`}
                        >
                          {pickSruMode ? 'Klik di Peta...' : 'Pilih Posisi di Peta'}
                        </button>
                      </div>

                      <div className="text-xs space-y-1.5 text-slate-700">
                        <div>
                          Pangkalan Asal: <strong>{patternSruRecord?.homeBaseName ?? '-'}</strong>
                        </div>
                        <div className="font-mono text-[11px] text-slate-600">
                          {patternSruRecord ? `${formatDMS(patternSruRecord.homeBasePos.lat, false)}, ${formatDMS(patternSruRecord.homeBasePos.lng, true)}` : '—'}
                        </div>
                        <div className="flex justify-between pt-1 text-[11px]">
                          <span>Kecepatan Transit: <strong>{patternSpeedKts || '—'} kts</strong></span>
                          <span>Kecepatan Cari: <strong>{patternSruRecord?.searchSpeedKts ?? 0} kts</strong></span>
                        </div>
                      </div>

                      <div className="bg-purple-50 p-2 rounded border border-purple-200 text-[11px] text-purple-900">
                        Sweep Width Area SRU Terpilih: <strong>{assetSummary.perAsset.find((result) => result.asset.id === patternSruRecord?.id)?.sweepAreaNm2.toFixed(2) || 0} NM²</strong>
                      </div>
                    </div>
                  </div>

                  {/* Summary of Total Sortie */}
                  <div className="p-3 bg-slate-900 text-white rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase tracking-wider">
                        Total Search Track:
                      </span>
                      <span className="text-base font-mono font-bold text-emerald-400">
                        {searchPatternResult.totalDistanceNm.toFixed(1)} NM ({searchPatternResult.segments.length} Search legs)
                      </span>
                    </div>
                    <div className="text-right text-[11px] font-mono text-slate-300">
                      {searchPatternResult.segments.length > 0 ? <>
                        <div>CSP: {formatDMS(csp.lat, false)}, {formatDMS(csp.lng, true)}</div>
                        <div>Exit: {formatDMS(exitPoint.lat, false)}, {formatDMS(exitPoint.lng, true)}</div>
                        <div>Heading: {patternOrientation?.toFixed(1)}°T</div>
                        <div>S: {trackSpacing > 0 ? `${trackSpacing.toFixed(2)} NM · ${patternSpacingSource}` : 'tidak dipakai'}</div>
                      </> : <div>Lengkapi input planner dan worksheet sumber untuk menggambar pola.</div>}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* MULTI-UNIT SEARCH PATTERN (AusSAR §5.4.19–5.4.26, §5.5.44–5.5.46,
                  Glossary p. xiii): formasi beberapa SRU pada Search Area yang
                  sama — kemiringan pola mengikuti arah drift LKP → Datum.
                  Mode dibedakan sesuai manual; nilai yang tidak ditetapkan
                  manual ditandai sebagai skema perlu persetujuan SMC/OSC. */}
              <Card className="border-emerald-300 shadow-sm bg-white overflow-hidden print:hidden">
                <CardHeader className="bg-emerald-50 border-b border-emerald-200 py-3 px-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Users className="h-5 w-5 text-emerald-700" />
                      <div>
                        <CardTitle className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                          MULTI-UNIT SEARCH PATTERN — FORMASI BERSAMA (AUSsar)
                        </CardTitle>
                        <p className="text-[11px] text-slate-500 font-mono">
                          Parallel Track Multi-Unit §5.4.19–21 · Creeping Line Multi-Unit §5.4.22–24 · Coordinated (Glossary) · Emu-hop §5.5.44–46
                        </p>
                      </div>
                    </div>
                    {multiPatternResult && (
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-300 font-bold">
                        {multiPatternResult.valid ? `${multiPatternResult.tracks.length} jalur SRU` : 'belum dapat digambar'}
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="p-4 space-y-3">
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                    {/* Konfigurasi mode */}
                    <div className="space-y-2.5 p-3 bg-slate-50 rounded-lg border border-slate-200">
                      <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">1. Mode Formasi</h3>
                      <select
                        value={multiPatternMode}
                        onChange={(e) => setMultiPatternMode(e.target.value as '' | MultiUnitPatternMode)}
                        className="w-full text-xs bg-white border border-slate-300 rounded p-1.5 font-semibold text-slate-800"
                      >
                        <option value="">Nonaktif — pola tunggal (SRU terpilih) saja</option>
                        {(Object.keys(MULTI_UNIT_MODE_LABELS) as MultiUnitPatternMode[]).map((mode) => (
                          <option key={mode} value={mode}>{MULTI_UNIT_MODE_LABELS[mode]}</option>
                        ))}
                      </select>
                      <div className="rounded border border-emerald-200 bg-white p-2 text-[11px]">
                        <div className="font-semibold text-slate-700">Kemiringan pola (arah drift LKP → Datum)</div>
                        <div className="font-mono font-bold text-emerald-800">{driftOrientationDeg.toFixed(1)}°T</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Otomatis mengikuti bearing LKP→Datum; heading dapat dioverride pada field &quot;Heading pola&quot; di kartu atas dan formasi ikut berputar.
                        </div>
                      </div>
                      {(multiPatternMode === 'parallel-multi' || multiPatternMode === 'creeping-multi') && (
                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1">SRU acuan OSC (turn &amp; jarak manuver)</label>
                          <select value={multiOscAssetId} onChange={(e) => setMultiOscAssetId(e.target.value)} className="w-full text-xs bg-white border border-slate-300 rounded p-1.5">
                            <option value="">Belum ditetapkan (pilih kapal OSC)</option>
                            {assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.name || asset.id}</option>)}
                          </select>
                          <p className="mt-1 text-[10px] text-slate-500">§5.4.21: seluruh turn dan jarak manuver formasi diukur dari posisi kapal OSC.</p>
                        </div>
                      )}
                      {multiPatternResult && multiPatternResult.valid && (
                        <div className="rounded border border-slate-200 bg-white p-2 text-[11px] space-y-0.5 font-mono">
                          {multiPatternResult.formationSpacingNm !== null && (
                            <div>Sform (skema): <strong>{multiPatternResult.formationSpacingNm.toFixed(2)} NM</strong> — konfirmasi SMC/OSC</div>
                          )}
                          {multiPatternResult.sweeps !== null && <div>Sweep: <strong>{multiPatternResult.sweeps}</strong></div>}
                          <div>Total jarak search: <strong>{multiPatternResult.totalSearchDistanceNm.toFixed(1)} NM</strong></div>
                        </div>
                      )}
                    </div>

                    {/* Roster SRU */}
                    <div className="lg:col-span-2 space-y-2">
                      <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">2. Roster SRU (S dari lembar worksheet masing-masing)</h3>
                      {multiPatternSruInputs.length === 0 ? (
                        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                          Belum ada SRU pada Alokasi Aset — tambahkan alut udara/laut terlebih dahulu.
                        </p>
                      ) : (
                        <div className="overflow-x-auto rounded-lg border border-slate-200">
                          <table className="w-full text-[11px] border-collapse">
                            <thead>
                              <tr className="bg-slate-100 text-slate-700">
                                <th className="px-2 py-1.5 text-left border-b border-slate-200">Aktif</th>
                                <th className="px-2 py-1.5 text-left border-b border-slate-200">Callsign</th>
                                <th className="px-2 py-1.5 text-left border-b border-slate-200">Jenis</th>
                                <th className="px-2 py-1.5 text-left border-b border-slate-200">Peran</th>
                                <th className="px-2 py-1.5 text-left border-b border-slate-200">S (provenance)</th>
                                <th className="px-2 py-1.5 text-right border-b border-slate-200">Leg</th>
                                <th className="px-2 py-1.5 text-right border-b border-slate-200">Jarak</th>
                                <th className="px-2 py-1.5 text-right border-b border-slate-200">Est. jam</th>
                              </tr>
                            </thead>
                            <tbody>
                              {multiPatternSruInputs.map((sru) => {
                                const track = multiPatternResult?.tracks.find((entry) => entry.sruId === sru.id);
                                const disabled = !!multiSruDisabled[sru.id];
                                const isVessel = sru.domain === 'laut';
                                return (
                                  <tr key={sru.id} className={disabled ? 'opacity-50' : ''}>
                                    <td className="px-2 py-1.5 border-b border-slate-100">
                                      <input
                                        type="checkbox"
                                        className="rounded text-emerald-600"
                                        checked={!disabled}
                                        onChange={(e) => setMultiSruDisabled((prev) => ({ ...prev, [sru.id]: !e.target.checked }))}
                                        suppressHydrationWarning
                                      />
                                    </td>
                                    <td className="px-2 py-1.5 border-b border-slate-100 font-semibold whitespace-nowrap">
                                      <span className="inline-block w-2.5 h-2.5 rounded-sm mr-1.5 align-middle" style={{ backgroundColor: sru.color }} />
                                      {sru.callsign}
                                    </td>
                                    <td className="px-2 py-1.5 border-b border-slate-100">{sru.domain === 'udara' ? 'Udara' : sru.domain === 'laut' ? 'Laut' : 'Darat'}</td>
                                    <td className="px-2 py-1.5 border-b border-slate-100">
                                      {isVessel ? (
                                        <select
                                          value={sru.role}
                                          onChange={(e) => setMultiSruRoles((prev) => ({ ...prev, [sru.id]: e.target.value as 'search' | 'rescue-only' }))}
                                          className="text-[10px] bg-white border border-slate-300 rounded px-1 py-0.5"
                                        >
                                          <option value="search">Search</option>
                                          <option value="rescue-only">Rescue-only</option>
                                        </select>
                                      ) : (
                                        <span className="text-slate-600">Search</span>
                                      )}
                                    </td>
                                    <td className="px-2 py-1.5 border-b border-slate-100 font-mono">
                                      {sru.trackSpacingNm
                                        ? `${sru.trackSpacingNm.toFixed(2)} NM · ${sru.worksheetSource ?? ''}`
                                        : <span className={sru.role === 'rescue-only' ? 'text-slate-500' : 'text-amber-800'}>{sru.role === 'rescue-only' ? '— (tanpa S)' : 'belum ada'}</span>}
                                    </td>
                                    <td className="px-2 py-1.5 border-b border-slate-100 text-right font-mono">{track?.searchLegCount ?? '—'}</td>
                                    <td className="px-2 py-1.5 border-b border-slate-100 text-right font-mono">{track ? `${track.totalDistanceNm.toFixed(1)} NM` : '—'}</td>
                                    <td className="px-2 py-1.5 border-b border-slate-100 text-right font-mono">{track && track.estimatedHours > 0 ? track.estimatedHours.toFixed(2) : '—'}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                      <p className="text-[10px] text-slate-500">
                        Kapal tanpa S otomatis berperan Rescue-only (rute tengah evakuasi — tanpa Track Spacing, tanpa kontribusi POD). Pencarian darat (WS 3 per-SRU) memakai pola tunggal di kartu atas.
                      </p>
                    </div>
                  </div>

                  {/* Warning formasi (skema vs manual) */}
                  {multiPatternResult && multiPatternResult.warnings.length > 0 && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
                      <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wider mb-1.5">Catatan Operasional &amp; Batas Sumber (SMC/OSC)</h4>
                      <ul className="text-[11px] text-amber-900 space-y-1 list-disc pl-4">
                        {multiPatternResult.warnings.map((warning, index) => <li key={index}>{warning}</li>)}
                      </ul>
                    </div>
                  )}

                  {/* Ringkasan formasi */}
                  {multiPatternResult && multiPatternResult.valid && (
                    <div className="p-3 bg-slate-900 text-white rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase tracking-wider">Formasi {multiPatternResult.modeLabel}</span>
                        <span className="text-base font-mono font-bold text-emerald-400">
                          {multiPatternResult.tracks.length} jalur · {multiPatternResult.totalSearchDistanceNm.toFixed(1)} NM search
                        </span>
                      </div>
                      <div className="text-right text-[11px] font-mono text-slate-300 space-y-0.5">
                        {multiPatternResult.tracks.slice(0, 4).map((track) => (
                          <div key={`sum-${track.sruId}`}>
                            {track.callsign}: CSP {track.csp ? formatDMS(track.csp.lat, false) : '—'} · Exit {track.exitPoint ? formatDMS(track.exitPoint.lat, false) : '—'}
                            {track.isOsc ? ' · OSC' : ''}{track.isPivot ? ' · PIVOT' : ''}
                          </div>
                        ))}
                        {multiPatternResult.tracks.length > 4 && <div>+{multiPatternResult.tracks.length - 4} SRU lainnya…</div>}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
              <PrintCompanionMap
                title={`LAMPIRAN: PETA POLA PENCARIAN & TRACK (${multiPatternActive && multiPatternResult ? multiPatternResult.modeLabel : searchPatternResult.name})`}
                worksheetRef={`POLA PENCARIAN (${multiPatternActive && multiPatternResult ? 'MULTI-UNIT' : searchPatternResult.code})`}
                lkp={lkp}
                mapCenter={mapCenter}
                markers={markers}
                lines={lines}
                polygons={polygons}
                circles={circles}
                searchAreaLength={searchAreaLength}
                searchAreaWidth={searchAreaWidth}
                searchAreaOrientation={searchAreaOrientation}
                ws1Ao={ws1Ao}
                driftDistance={datumResults?.driftDistance}
                E={datumResults?.E}
              />

              {/* Rencana Area Pencarian (Effort Allocation) — lembar perencanaan
                  maritim berbasis datum WS 1; rumah alaminya di tab Pola & Rute
                  (bukan di tab WS 3 Darat yang berdiri sendiri). */}
              {datumResults && (
                <SearchPlanWorksheet
                  E={datumResults.E}
                  datumLeft={datumResults.datumLeft}
                  datumRight={datumResults.datumRight}
                  divergenceDistance={datumResults.divergenceDistance}
                  driftLeftDir={driftOrientationDeg}
                  aswDirFrom={asw.aswDirFrom}
                  onResults={setSearchResults}
                  onStateChange={setSearchState}
                  visibilityOverride={visibilityOverride}
                  initialState={loadedInitialState?.search}
                  key={`search-${caseVersion}`}
                />
              )}
            </TabsContent>

            {/* TAB: WORKSHEET 3 (LAND) — darat, berdiri sendiri dari WS 1 Datum:
                input hanya dari data kasus (AI) / WS 4 / planner */}
            <TabsContent value="ws3" key={`ws3-tab-${caseVersion}-${tabClearVersions.ws3 ?? 0}`} className="aussar-print-tab mt-0 space-y-4">
              <WorksheetSheetBar
                title="Lembar WS 3 — 1 SRU = 1 lembar"
                sheets={ws3Sheets.map((sheet, index) => ({ key: sheet.key, label: sheet.label || `SRU ${index + 1}`, bound: sheet.assetId !== null }))}
                activeKey={shownWs3Key}
                assets={airAssetOptions}
                boundAssetIds={ws3Sheets.map((sheet) => sheet.assetId).filter((id): id is string => id !== null)}
                onSelect={setActiveWs3Key}
                onAddBlank={() => addWs3Sheet()}
                onAddAsset={(assetId) => addWs3Sheet(assetId)}
                onRemove={removeWs3Sheet}
              />
              {/* Deteksi otomatis laut/darat dari koordinat search pattern —
                  permintaan operator: bila SRU hanya mencari di laut, WS 3
                  tidak perlu diisi (hasil cek koordinat ke polygon darat). */}
              {seaLandCheck.status === 'loading' && (
                <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-semibold text-sky-800">
                  Mengecek koordinat search pattern di peta (laut/darat)…
                </div>
              )}
              {seaLandCheck.status === 'done' && seaLandCheck.verdict === 'water' && (
                <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-900">
                  Deteksi otomatis peta (koordinat search pattern): seluruh area pencarian berada DI LAUT — Worksheet 3 (darat) tidak perlu diisi.
                </div>
              )}
              {seaLandCheck.status === 'done' && seaLandCheck.verdict === 'land' && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900">
                  Deteksi otomatis peta (koordinat search pattern): area pencarian menyentuh DARAT — Worksheet 3 (darat) perlu diisi.
                </div>
              )}
              {seaLandCheck.status === 'error' && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600">
                  Deteksi otomatis laut/darat belum dapat dijalankan (data polygon darat gagal dimuat) — isi Worksheet 3 manual bila area pencarian menyentuh darat.
                </div>
              )}
              <AusSarOriginalWorksheet
                docId="ws3"
                onCircleToggle={(id) => {
                  // Lingkaran header Fatigue Factor editable — toggle Yes/No ke
                  // state lembar aktif (Ff baris & dropdown worksheet klasik ikut).
                  if (id !== 'fatigue') return;
                  const active = ws3Sheets.find((s) => s.key === shownWs3Key) ?? ws3Sheets[0];
                  if (!active) return;
                  handleWS3SheetData(active.key, { ...active.data, isFatigue: !(active.data.isFatigue === true) });
                }}
                values={(() => {
                  const activeWs3 = ws3Sheets.find((s) => s.key === shownWs3Key) ?? ws3Sheets[0];
                  return buildWs3Overlays({
                    platform: activeWs3?.data.searchPlatform ?? '',
                    target: (activeWs3?.data.searchObject ?? '') as Parameters<typeof buildWs3Overlays>[0]['target'],
                    visibilityKm: activeWs3?.data.visibilityKm,
                    vegetation: activeWs3?.data.vegetationType,
                    fatigue: (activeWs3?.data.isFatigue === true ? 'Yes' : activeWs3?.data.isFatigue === false ? 'No' : null),
                    searchNumber: activeWs3?.data.searchNumber ?? caseSearchNumber ?? null,
                    searchSpeedKts: activeWs3?.data.searchSpeedKts,
                    areaA: ws4State?.searchAreaNm2 ?? activeWs3?.data.searchAreaNm2 ?? null,
                    hoursAvailable: activeWs3?.data.hoursAvailable,
                    fvOverride: activeWs3?.data.fvOverride,
                    wuOverrides: activeWs3?.data.wuOverrides,
                    plannerName: userName || undefined,
                    date: wsFillDate,
                  });
                })()}
              />
              {ws3Sheets.map((sheet) => (
                <div key={sheet.key} className={sheet.key === shownWs3Key ? '' : 'hidden'}>
                  <Worksheet3
                    key={`ws3-${caseVersion}-${sheet.key}`}
                    initialState={sheet.data}
                    ws4AreaNm2={ws4State?.searchAreaNm2 ?? null}
                    searchPos={lkp}
                    estHoursFromAllocation={ws3SheetEst[sheet.key]?.hours}
                    estSourceName={ws3SheetEst[sheet.key]?.assetName}
                    onTrackSpacingChange={(result) => handleWS3TrackSpacingChange(sheet.key, result)}
                    caseSearchNumber={caseSearchNumber}
                    onSearchNumberChange={handleCaseSearchNumberChange}
                    onStateChange={(data) => handleWS3SheetData(sheet.key, data)}
                  />
                </div>
              ))}
            </TabsContent>

            {/* TAB: WORKSHEET 4 (SEARCH RADIUS — DARAT, STANDALONE) — input hanya
                dari data kasus hasil analisa AI (set_fields "ws4") / planner;
                tidak ada prop dari Worksheet 1 Datum */}
            <TabsContent value="ws4" key={`ws4-tab-${caseVersion}-${tabClearVersions.ws4 ?? 0}`} className="aussar-print-tab mt-0">
              <AusSarOriginalWorksheet
                docId="ws4"
                values={buildWs4Overlays({
                  trList: ws4State?.trList,
                  fixErrors: ws4State?.fixErrors,
                  yNavError: ws4State?.yNavError,
                  safetyFactor: ws4State?.safetyFactor,
                })}
              />
              <Worksheet4
                key={`ws4-${caseVersion}`}
                initialState={ws4State ?? undefined}
                onStateChange={setWs4State}
                /* Peta darat (hanya WS 4): pola darat digambar memakai nilai
                   track spacing S hasil Worksheet 3 (jalur existing — nilai
                   di bawah ini adalah nilai yang sama yang sudah dipakai
                   penggambar pola di peta ONC/Peta Laut). */
                landPattern={selectedPatternSource === 'ws3' && searchPatternResult.segments.length > 0
                  ? {
                    segments: searchPatternResult.segments,
                    patternType: searchPatternResult.type,
                    spacingNm: trackSpacing,
                    spacingLabel: patternSpacingSource,
                    sruName: patternSruName,
                  }
                  : null}
              />
            </TabsContent>

            {/* TAB: INTERCEPT CALCULATOR (per domain — state mandiri udara/laut/darat) */}
            {SAR_DOMAINS.map((domain) => (
              <TabsContent
                key={`intercept-${domain}-tab-${caseVersion}-${tabClearVersions[`intercept-${domain}`] ?? 0}`}
                value={`intercept-${domain}`}
                className="mt-0"
              >
                <InterceptWorksheet
                  key={`intercept-${domain}-${caseVersion}-${interceptCaseVersion}`}
                  initialInput={aiInterceptInput ?? interceptStates[domain]}
                  onStateChange={interceptChangeHandlers[domain]}
                />
              </TabsContent>
            ))}

            {/* TAB: BRIEFING & DE-BRIEFING (PERBAN 3/2020) — tanpa kelompok domain
                (dokumen komando lintas domain); cetak alami multi-halaman
                (data-print-flow): jumlah halaman mengikuti banyak keterangan */}
            <TabsContent value="briefing-debrief" key={`briefing-tab-${caseVersion}-${tabClearVersions['briefing-debrief'] ?? 0}`} className="mt-0 space-y-6" data-print-flow>
              {/* BANK DATA & GENERATOR DOKUMEN — Panduan Agent RENOPS/Briefing/De-Briefing */}
              <DocumentWorkbench
                lkp={lkp}
                isLkpSet={isLkpSet}
                datumResults={datumResults}
                searchResults={searchResults}
                asw={asw}
                awa={awa}
                ws2TrackSpacingNm={ws2TrackSpacing?.spacingNm ?? null}
                ws3TrackSpacingNm={
                  ws3TrackSpacing
                    ? (patternLandHeight !== null && ws3TrackSpacing.heights.includes(patternLandHeight)
                      ? ws3TrackSpacing.spacingByHeight[ws3TrackSpacing.heights.indexOf(patternLandHeight)]
                      : ws3TrackSpacing.spacingByHeight.find((s) => s !== null) ?? null)
                    : null
                }
                ws8TrackSpacingNm={ws8TrackSpacing?.spacingNm ?? null}
                assets={assets}
                pattern={{
                  type: patternType,
                  orientation: patternOrientationText,
                  environment: patternEnvironment,
                  worksheetSource: patternWorksheetSource,
                  trackLineLengthText: trackLineLengthText,
                }}
                worksheet1Fs={worksheet1Fs}
              />
              <BriefingForm
                key={`briefing-${caseVersion}`}
                lkp={lkp}
                datumResults={datumResults}
                searchResults={searchResults}
                aswDirFrom={asw.aswDirFrom}
                aswSpeed={asw.aswSpeed}
                initialState={briefingState}
                onStateChange={setBriefingState}
              />
              <PrintCompanionMap
                title="LAMPIRAN: PETA OPERASI SAR (BRIEFING & DE-BRIEFING)"
                worksheetRef="PERBAN 3/2020 BASARNAS"
                lkp={lkp}
                mapCenter={mapCenter}
                markers={markers}
                lines={lines}
                polygons={polygons}
                circles={circles}
                searchAreaLength={searchAreaLength}
                searchAreaWidth={searchAreaWidth}
                searchAreaOrientation={searchAreaOrientation}
                ws1Ao={ws1Ao}
                driftDistance={datumResults?.driftDistance}
                E={datumResults?.E}
              />
            </TabsContent>

            {/* TAB: RENOPS per domain (udara/laut/darat) — dokumen Rencana Operasi
                dengan isi mandiri per domain; RENOPS udara tidak menimpa laut, dst. */}
            {SAR_DOMAINS.map((domain) => (
              <TabsContent
                key={`renops-${domain}-tab-${caseVersion}-${tabClearVersions[`renops-${domain}`] ?? 0}`}
                value={`renops-${domain}`}
                className="mt-0 space-y-6"
                data-print-flow
              >
                <RenopsForm
                  key={`renops-${domain}-${caseVersion}`}
                  lkp={lkp}
                  datumResults={datumResults}
                  searchResults={searchResults}
                  initialState={renopsStates[domain]}
                  onStateChange={renopsChangeHandlers[domain]}
                />
              </TabsContent>
            ))}

            {/* TAB: HITUNG DASAR (per domain — instansi mandiri per kelompok) */}
            {SAR_DOMAINS.map((domain) => (
              <TabsContent
                key={`basic-${domain}-tab-${caseVersion}-${tabClearVersions[`basic-calc-${domain}`] ?? 0}`}
                value={`basic-calc-${domain}`}
                className="mt-0 space-y-4"
              >
                <BasicCalculation key={`calc-${domain}-${caseVersion}`} />
                {/* PHASE 4: panduan + kalkulator jarak peta laut & peta udara (1 menit = 1 NM) */}
                <ChartDistanceGuide key={`chart-dist-${domain}-${caseVersion}`} />
              </TabsContent>
            ))}

            {/* TAB: GENERATOR SOAL (Fase 5a — parameter ber-seed + bank lokasi/aset) */}
            <TabsContent value="generator" className="mt-0 space-y-4" key="generator-tab">
              <ScenarioGeneratorPanel onApplyCaseSteps={handleApplyCaseSteps} />
            </TabsContent>
              </>
            ) : (
              // key profileVersion: "Bersihkan Semua" IAMSAR me-remount seluruh
              // tab supaya panel ber-state sendiri (WS1/WS2/pattern/escort/
              // SITREP legacy) memuat ulang store bersih dari localStorage.
              <IamsarTabPanel key={`iamsar-${profileVersion}`} activeTab={activeTab} />
            )}
          </Tabs>
        </section>

        {/* Kontainer Peta Leaflet, Cuaca & Ringkasan Misi — digeser ke bawah
            kontainer worksheet (lebar penuh, tanpa sticky). */}
        <aside className="space-y-4 print:hidden">
          {isLkpSet && <WeatherPanel
            lkp={lkp}
            driftIntervalHours={driftIntervalForWeather}
            onApplyAsw={(dirFrom, speed) =>
              setWindOverride({ dirFrom, speed, hours: driftIntervalForWeather, ts: Date.now() })
            }
            onApplyVisibility={(nm) => setVisibilityOverride({ nm, ts: Date.now() })}
            onApplySeaCurrent={(dir, speed) =>
              setSeaCurrentOverride({ dir, speed, ts: Date.now() })
            }
          />}

          {/* Interactive Sea Chart Card — layar penuh hanya menampilkan peta
              beserta fitur & vektornya (header, alat, chip titik, banner mode,
              legenda, dan koordinat sudut disembunyikan).
              TAB ADW (IAMSAR) menyembunyikan kartu ini — kontainer "Media Plot
              Worksheet" sudah memuat ketiga peta (Peta Laut + Darat + ONC),
              sehingga HANYA SATU peta laut yang muncul (permintaan operator). */}
          {!(activeProfile.id !== 'aussar' && activeTab === 'aero') && (
          <div
            id="sar-main-map"
            ref={petaLautFsRef}
            className={`fs-target ${petaLautFullscreen ? 'flex flex-col' : ''}`}
          >
          <Card className={`overflow-hidden border-slate-200 shadow-sm ${petaLautFullscreen ? 'flex-1 min-h-0 py-0 gap-0' : ''}`}>
            <CardHeader className={`bg-slate-50 pb-3 ${petaLautFullscreen ? 'hidden' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <MapIcon className="h-4 w-4 text-slate-600" /> Peta Laut & Alokasi Vektor
                </CardTitle>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMainMapToolMode('pan');
                      setPickMode((p) => !p);
                      setPickSruMode(false);
                    }}
                    className={`text-xs font-bold px-2.5 py-1 rounded shadow-2xs transition flex items-center gap-1 ${
                      pickMode
                        ? 'bg-emerald-600 text-white animate-pulse'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100'
                    }`}
                  >
                    <Compass className="h-3.5 w-3.5" />
                    {pickMode ? '◉ Klik Peta...' : 'Pilih LKP di Peta'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPrintA3Open(true)}
                    className="text-xs text-emerald-700 font-bold hover:underline flex items-center gap-1"
                  >
                    <Printer className="h-3 w-3" /> Cetak A3
                  </button>
                  <FullscreenToggleButton
                    isFullscreen={petaLautFullscreen}
                    onToggle={togglePetaLautFullscreen}
                    label="Layar Penuh"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className={`p-0 ${petaLautFullscreen ? 'flex-1 min-h-0 flex flex-col' : ''}`}>
              <div className={`flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white p-2.5 ${petaLautFullscreen ? 'hidden' : ''}`} aria-label="Alat peta Worksheet 1">
                <span className="mr-1 text-[10px] font-bold text-slate-700">Alat Peta Worksheet 1</span>
                <button type="button" disabled={pickMode || pickSruMode} onClick={() => setMainMapToolMode('pan')} aria-pressed={mainMapToolMode === 'pan'} className={`inline-flex items-center gap-1 rounded border px-2.5 py-1.5 text-[10px] disabled:opacity-40 ${mainMapToolMode === 'pan' ? 'border-slate-700 bg-slate-700 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
                  <MousePointer2 className="h-3.5 w-3.5" /> Geser / pilih
                </button>
                <button type="button" disabled={pickMode || pickSruMode} onClick={() => setMainMapToolMode((mode) => mode === 'drop' ? 'pan' : 'drop')} aria-pressed={mainMapToolMode === 'drop'} className={`inline-flex items-center gap-1 rounded border px-2.5 py-1.5 text-[10px] disabled:opacity-40 ${mainMapToolMode === 'drop' ? 'border-rose-600 bg-rose-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
                  <MapPinPlus className="h-3.5 w-3.5" /> {mainMapToolMode === 'drop' ? 'Klik peta untuk titik' : 'Taruh titik'}
                </button>
                <button type="button" disabled={pickMode || pickSruMode} onClick={() => setMainMapToolMode((mode) => mode === 'measure' ? 'pan' : 'measure')} aria-pressed={mainMapToolMode === 'measure'} className={`inline-flex items-center gap-1 rounded border px-2.5 py-1.5 text-[10px] disabled:opacity-40 ${mainMapToolMode === 'measure' ? 'border-red-600 bg-red-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
                  <Ruler className="h-3.5 w-3.5" /> Ukur jarak
                </button>
                <button type="button" disabled={!selectedMainMapPointId} onClick={() => {
                  setMainMapDroppedPoints((points) => points.filter((point) => point.id !== selectedMainMapPointId));
                  setSelectedMainMapPointId(null);
                }} className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2.5 py-1.5 text-[10px] text-rose-700 disabled:opacity-40">
                  <Trash2 className="h-3.5 w-3.5" /> Hapus titik terpilih
                </button>
                <button type="button" disabled={mainMapDroppedPoints.length === 0} onClick={() => {
                  const lastPoint = mainMapDroppedPoints[mainMapDroppedPoints.length - 1];
                  setMainMapDroppedPoints((points) => points.slice(0, -1));
                  if (selectedMainMapPointId === lastPoint?.id) setSelectedMainMapPointId(null);
                }} className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[10px] text-slate-700 disabled:opacity-40">
                  <Undo2 className="h-3.5 w-3.5" /> Urungkan titik terakhir
                </button>
                <button type="button" disabled={mainMapDroppedPoints.length === 0} onClick={() => {
                  setMainMapDroppedPoints([]);
                  setSelectedMainMapPointId(null);
                }} className="rounded border border-rose-300 bg-white px-2.5 py-1.5 text-[10px] text-rose-700 disabled:opacity-40">Bersihkan titik tambahan</button>
                <span className="ml-auto text-[10px] text-slate-500">{mainMapDroppedPoints.length} titik tambahan · {pickMode ? 'pilih LKP' : pickSruMode ? 'pilih pangkalan SRU' : mainMapToolMode === 'drop' ? 'klik peta untuk menaruh titik' : mainMapToolMode === 'measure' ? 'klik titik; klik ganda untuk hapus pengukuran' : 'mode geser aktif'}</span>
              </div>
              {mainMapDroppedPoints.length > 0 && <div className={`flex flex-wrap gap-1.5 border-b border-slate-200 bg-white px-2.5 py-2 ${petaLautFullscreen ? 'hidden' : ''}`}>
                {mainMapDroppedPoints.map((point, index) => (
                  <button key={point.id} type="button" onClick={() => setSelectedMainMapPointId(point.id)} aria-pressed={selectedMainMapPointId === point.id} className={`rounded border px-2 py-1 text-[10px] ${selectedMainMapPointId === point.id ? 'border-rose-500 bg-rose-50 text-rose-800' : 'border-slate-200 bg-white text-slate-600'}`}>
                    Titik {index + 1}: {formatDMS(point.position.lat, false)} · {formatDMS(point.position.lng, true)}
                  </button>
                ))}
              </div>}
              {pickMode && (
                <div className={`px-3 py-2 bg-emerald-600 text-white text-[10px] font-medium flex items-center justify-between ${petaLautFullscreen ? 'hidden' : ''}`}>
                  <span>◉ Mode pilih LKP aktif — klik pada peta laut untuk menetapkan titik LKP</span>
                  <button
                    type="button"
                    onClick={() => { setPickMode(false); setMainMapToolMode('pan'); }}
                    className="text-emerald-100 hover:text-white underline"
                  >
                    Batal
                  </button>
                </div>
              )}
              {pickSruMode && (
                <div className={`px-3 py-2 bg-purple-600 text-white text-[10px] font-medium flex items-center justify-between ${petaLautFullscreen ? 'hidden' : ''}`}>
                  <span>◉ Mode pilih Pangkalan SRU — klik pada peta untuk menetapkan posisi pangkalan</span>
                  <button
                    type="button"
                    onClick={() => { setPickSruMode(false); setMainMapToolMode('pan'); }}
                    className="text-purple-100 hover:text-white underline"
                  >
                    Batal
                  </button>
                </div>
              )}

              {/* Sumber peta: digital (Leaflet) atau peta cetak hasil scan (unggahan).
                  Keduanya menggambar hasil yang sama: worksheet, pola pencarian,
                  Transit Go/Back — hanya basemap-nya yang berbeda. */}
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-2.5 py-1.5" role="group" aria-label="Sumber peta laut">
                <span className="text-[10px] font-bold text-slate-700">Sumber Peta:</span>
                <button
                  type="button"
                  onClick={() => setSeaMapMode('digital')}
                  aria-pressed={seaMapMode === 'digital'}
                  className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[10px] font-medium ${seaMapMode === 'digital' ? 'border-slate-700 bg-slate-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
                >
                  Peta Digital
                </button>
                <button
                  type="button"
                  onClick={() => setSeaMapMode('scan')}
                  aria-pressed={seaMapMode === 'scan'}
                  className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[10px] font-medium ${seaMapMode === 'scan' ? 'border-slate-700 bg-slate-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
                >
                  Peta Hasil Scan (Upload)
                </button>
                {seaMapMode === 'scan' && (
                  <span className="text-[10px] text-slate-500">
                    Upload peta laut cetak hasil scan → kalibrasi 2+ titik → hasil hitungan, pola, dan transit tergambar otomatis.
                  </span>
                )}
              </div>

              {/* isolate = stacking context sendiri: pane Leaflet (z-index 200–1000)
                  tidak lagi ikut root stacking → tidak bisa menembus overlay
                  layar penuh Monte Carlo (mcScreen, position:fixed z-60) saat
                  halaman di-scroll (bug "peta laut profil ikut muncul di MC"). */}
              <div className={`relative isolate ${pickMode ? 'ring-2 ring-emerald-500 ring-inset' : pickSruMode ? 'ring-2 ring-purple-500 ring-inset' : ''} ${petaLautFullscreen ? 'flex-1 min-h-0' : ''}`}>
                {/* Tombol layar penuh melayang di atas peta (tengah atas) —
                    selalu terlihat, tidak bertabrakan dengan kontrol Leaflet
                    (layer kanan-atas, koordinat kiri-atas, Tampilan kanan-bawah).
                    Saat layar penuh menjadi tombol "Keluar". */}
                <button
                  type="button"
                  onClick={togglePetaLautFullscreen}
                  title={petaLautFullscreen ? 'Keluar layar penuh (Esc)' : 'Tampilkan layar penuh'}
                  aria-pressed={petaLautFullscreen}
                  className="absolute left-1/2 top-2 z-[1300] -translate-x-1/2 print:hidden inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-slate-700 shadow-md hover:bg-slate-100"
                >
                  {petaLautFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  {petaLautFullscreen ? 'Keluar layar penuh' : 'Layar Penuh'}
                </button>
                {/* Kotak koordinat kiri-atas saat LAYAR PENUH (permintaan operator:
                    layar penuh peta = peta + vektor/label/area/pola + text box
                    LKP, A-D, Datum, CSP & Exit tiap SRU; cetak A3 memakai data
                    yang sama). */}
                {petaLautFullscreen && seaMapMode === 'digital' && (
                  <SarMapCoordBox box={seaScanPrintData} />
                )}
                {seaMapMode === 'digital' ? (
                  <SeaMapMount
                    center={mapCenter}
                    zoom={8}
                    markers={mainMapMarkers}
                    lines={lines}
                    polygons={polygons}
                    circles={circles}
                    /* SourceNav worksheet asli → vektor hasil penggambaran peta
                       (LWL/LWR, d(L)/d(R), L–R, de(L)/de(R)/De) blink orange. */
                    highlightId={blinkSource?.target === 'map' ? blinkSource.vectorId : null}
                    height={petaLautFullscreen ? '100%' : '460px'}
                    pickMode={pickMode || pickSruMode || mainMapToolMode === 'drop'}
                    measureMode={mainMapToolMode === 'measure'}
                    preferenceKey="worksheet-main"
                    onMapClick={handleInteractiveMapClick}
                    autoFitTo={{
                      points: [lkp, ws1Map.datumB],
                      radiusNm: ws1Map.RUp,
                      key: `${ws1Map.datumB.lat.toFixed(5)},${ws1Map.datumB.lng.toFixed(5)},${ws1Map.RUp}`,
                    }}
                  />
                ) : (
                  <ScannedChartStudioMount
                    title="Peta Laut Hasil Scan · hasil worksheet, pola pencarian & Transit Go/Back"
                    instanceKey="sea"
                    markers={mainMapMarkers}
                    lines={lines}
                    polygons={polygons}
                    circles={circles}
                    legendItems={seaScanLegendItems}
                    printData={seaScanPrintData}
                    height={petaLautFullscreen ? '100%' : '460px'}
                  />
                )}
              </div>

              {/* Map Legend — disembunyikan saat layar penuh (hanya peta) */}
              <div className={`px-3 py-2 bg-slate-50 border-t border-slate-200 text-[10px] text-slate-600 flex flex-wrap gap-x-3 gap-y-1 ${petaLautFullscreen ? 'hidden' : ''}`}>
                <span className="font-semibold text-slate-800">Legenda:</span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" /> LKP
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" /> Datum
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-amber-500 inline-block" /> Drift
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-emerald-600 inline-block" /> Search Area
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-4 border-t-2 inline-block" style={{ borderColor: SEARCH_PATTERN_COLORS[patternType] }} />
                  Search Pattern {searchPatternResult.segments.length ? `(${patternSruName})` : ''}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-purple-600 inline-block" /> Transit Go
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-orange-500 inline-block" /> Transit Back
                </span>
              </div>
              {searchAreaCornerDescriptions.length > 0 && (
                <div className={`px-3 py-2 bg-white border-t border-slate-200 text-[10px] leading-relaxed text-slate-700 ${petaLautFullscreen ? 'hidden' : ''}`}>
                  <strong className="text-slate-900">Koordinat sudut Search Area (A → B → C → D searah jarum jam):</strong>
                  {searchAreaCornerDescriptions.map((description) => <div key={description} className="font-mono">{description}</div>)}
                </div>
              )}
            </CardContent>
          </Card>
          </div>
          )}

          {/* Mission Summary Panel */}
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="bg-slate-50 pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="h-4 w-4 text-slate-600" /> Ringkasan Misi & Alokasi SAR
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-3 grid grid-cols-2 gap-2 text-xs">
              <SummaryItem
                label="AWA Aloft"
                value={awa.aswSpeed > 0 ? `${awa.aswDirFrom.toFixed(0)}°T / ${awa.aswSpeed.toFixed(1)} kt` : '—'}
              />
              <SummaryItem
                label="ASW Permukaan"
                value={asw.aswSpeed > 0 ? `${asw.aswDirFrom.toFixed(0)}°T / ${asw.aswSpeed.toFixed(1)} kt` : '—'}
              />
              <SummaryItem
                label="LKP Aktif"
                value={`${formatDMS(lkp.lat, false)}, ${formatDMS(lkp.lng, true)}`}
                accent
              />
              <SummaryItem
                label="Datum Kiri"
                value={datumResults ? `${formatDMS(datumResults.datumLeft.lat, false)}, ${formatDMS(datumResults.datumLeft.lng, true)}` : '—'}
              />
              <SummaryItem
                label="Jarak Drift"
                value={datumResults ? `${datumResults.driftDistance.toFixed(2)} NM` : '—'}
              />
              <SummaryItem
                label="Galat E"
                value={datumResults ? `${datumResults.E.toFixed(2)} NM` : '—'}
                accent
              />
              <SummaryItem
                label="Target Area Ao (WS 1)"
                value={`${ws1Ao.toFixed(0)} NM²`}
                accent
              />
              <SummaryItem
                label="Kapasitas Aset (Σ Ai)"
                value={`${assetSummary.totalSweepAreaNm2.toFixed(2)} NM²`}
                accent
              />
              <SummaryItem
                label="Status Kapasitas Sweep Area"
                value={assets.length === 0 || !assetSummary.perAsset.some((result) => result.isValid) || ws1Ao <= 0 ? 'INPUT BELUM LENGKAP' : assetSummary.isSufficient ? 'MEMENUHI' : `DEFISIT (-${assetSummary.deficitAreaNm2.toFixed(2)} NM²)`}
                accent
              />
              <SummaryItem
                label="Coverage Kapasitas (Σ A / Ao)"
                value={assets.length === 0 || ws1Ao <= 0 ? '-' : `${(assetSummary.coverageRatio * 100).toFixed(2)}%`}
              />
            </CardContent>
          </Card>
        </aside>
      </main>

      {/* Print Map A3 Modal */}
      <PrintMapA3
        isOpen={isPrintA3Open}
        onClose={() => setIsPrintA3Open(false)}
        lkp={lkp}
        datumData={datumData}
        datumResults={datumResults}
        searchResults={searchResults}
        searchPatternSegments={searchPatternResult.segments}
        csp={csp}
        exitPoint={exitPoint}
        sruBase={primarySru.homeBasePos}
        sruName={primarySru.name}
        transitLines={assetTransitLines}
        sruPoints={multiPatternActive
          ? multiPatternResult.tracks.map((track) => ({
              callsign: track.callsign,
              csp: track.csp ?? null,
              exitPoint: track.exitPoint ?? null,
            }))
          : [{ callsign: primarySru.name, csp, exitPoint }]}
      />

      {/* Manual SAR Australia (Combined + Appendix I/J/K) — referensi tabel worksheet */}
      <AusSarManualDialog open={isAusSarManualOpen} onOpenChange={handleAusSarManualOpenChange} initialDocId={ausSarManualInitialDoc} initialRef={tableRefRequest} />

      {/* Referensi IAMSAR (Vol I–III, R2 profil) — tombol Manual saat profil IAMSAR */}
      <IamsarManualDialog open={isIamsarManualOpen} onOpenChange={setIsIamsarManualOpen} />

      {/* Dialog Konfirmasi Bersihkan Semua Lembar Kerja */}
      {isClearConfirmOpen && (
        <div className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 border border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
                <Trash2 className="h-5 w-5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Bersihkan Seluruh Lembar Kerja?
                </h3>
                <p className="text-xs text-slate-500">
                  Reset data ke kondisi awal untuk soal/kasus baru
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-200">
              {activeProfile.id === 'iamsar'
                ? 'Tindakan ini akan mengosongkan SELURUH store form asli profil IAMSAR (ASW K-19, AWA K-10, ADW K-6/K-7, Datum K-13/K-14, WC, TWC, LW, Total E, MPM) beserta override, snapshot, dan penanda isian AI — peta/UPS profil IAMSAR ikut kosong. HANYA profil yang sedang aktif yang dibersihkan — state profil AusSAR tidak tersentuh.'
                : 'Tindakan ini akan mengosongkan seluruh data kalkulasi di semua tab profil AusSAR (AWA, ADW/LKP, ASW, Worksheet 1 Datum, WS 2, WS 8, Alokasi Aset SRU, Pola Pencarian, Briefing, Renops, dll.) sehingga lembar kerja siap dan bersih untuk menyelesaikan soal latihan berikutnya. HANYA profil yang sedang aktif yang dibersihkan — data profil IAMSAR tidak tersentuh.'}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsClearConfirmOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs transition"
              >
                Ya, Bersihkan Semua Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Assistant Chat Panel */}
      <AIChatPanel
        isOpen={isAiChatOpen}
        onToggle={setIsAiChatOpen}
        profileId={activeProfile.id}
        onApplyASW={handleApplyASW}
        onApplyAWA={handleApplyAWA}
        onApplyAeroDrift={handleApplyAeroDrift}
        onApplyLKP={handleApplyLKP}
        onApplyDatum={handleApplyDatum}
        onApplyWS2={handleApplyWS2}
        onApplyWS3={handleApplyWS3}
        onApplyWS4={handleApplyWS4}
        onApplyWS8={handleApplyWS8}
        onApplyAssetAllocation={handleApplyAssetAllocation}
        onApplyIamsarAssetAllocation={handleApplyIamsarAssetAllocation}
        onApplySearchPattern={handleApplySearchPattern}
        onApplyIntercept={handleApplyIntercept}
        onApplySetFields={handleApplySetFields}
        onApplyIamsarFields={handleApplyIamsarFields}
        stateSnapshot={aiStateSnapshot}
        onAiBatchStart={handleAiBatchStart}
        onAiBatchEnd={handleAiBatchEnd}
        aiBatches={aiBatches}
        onUndoAiBatch={handleUndoAiBatch}
        onFocusWorksheet={(worksheet) => setActiveTab(worksheet === 'datum' ? 'ws1' : worksheet)}
        onApplyCaseSteps={handleApplyCaseSteps}
        documentSnapshot={docSnapshot}
        activeWorkspace={activeSarCase}
        workspaceEntries={wsContextEntries}
        workspaceContextBlock={workspaceContextBlock}
        onSaveWorkspaceSnapshot={handleSaveWorkspaceSnapshot}
        onLogConversation={handleLogConversation}
      />

      {/* MONTE CARLO — overlay layar penuh; tombol "Kembali" di dalamnya
          menutup overlay sehingga tampilan awal AusSAR/IAMSAR pulih PERSIS
          seperti sebelum masuk (state halaman tidak pernah di-unmount). */}
      {mcOpen && <MonteCarloScreen onClose={() => setMcOpen(false)} />}

      <footer className="mt-auto bg-slate-900 text-slate-400 text-xs">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <p>
            Platform Operasional & Kalkulasi SAR Terpadu — Berdasarkan panduan operasi SAR & Peraturan No. 3 Tahun 2020.{' '}
            <span className="text-slate-300">
              Dilengkapi Worksheet 1, 2, 3, 4, 8, Papan Manuver Polar, Universal Plotting Sheet (UPS), Intercept Solver, Pola Pencarian & Penghitungan Alokasi Aset SRU.
            </span>
          </p>
        </div>
      </footer>
    </div>
      </SourceNavContext.Provider>
    </TableRefContext.Provider>
  );
}

function SummaryItem({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`p-2 rounded border ${accent ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-slate-200'}`}>
      <div className="text-[9px] uppercase tracking-wide text-slate-500 mb-0.5">{label}</div>
      <div className={`text-xs font-mono font-semibold ${accent ? 'text-emerald-700' : 'text-slate-800'}`}>{value}</div>
    </div>
  );
}
