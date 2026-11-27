'use client';

import { printActiveWorksheetFit } from '@/lib/sar/printFit';
import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Card, CardContent } from '@/components/ui/card';
import { Minimize2, Printer } from 'lucide-react';
import CoordinateFieldPopup from '@/components/sar/CoordinateFieldPopup';
import { FullscreenToggleButton } from '@/components/sar/FullscreenToggleButton';
import { useFullscreen } from '@/hooks/use-fullscreen';
import { bearingDeg, distanceNm, project, type LatLng } from '@/lib/sar/sarCalculations';
import type { MapCircle, MapLine, MapMarker, MapPolygon } from '@/components/sar/SeaMap';
import {
  LAND_FS_OPTIONS,
  LAND_SRU_NAV_OPTIONS,
  LAND_X0_NM,
  computeLegTrapezoid,
  computePointRadius,
  possibilityCircleAreaSqNm,
} from '@/lib/sar/landSearchRadius.mjs';

const Worksheet4Map = dynamic(() => import('@/components/sar/worksheets/Worksheet4MapLibre'), { ssr: false });
// Peta darat OpenTopoMap — HANYA Worksheet 4, dirender di bawah peta ONC embed.
const Worksheet4LandMap = dynamic(() => import('@/components/sar/worksheets/Worksheet4LandMap'), { ssr: false });
// Studio peta hasil scan (unggahan) — versi scan untuk peta ONC & peta darat.
const ScannedChartStudioMount = dynamic(() => import('@/components/sar/ScannedChartStudio'), {
  ssr: false,
  loading: () => <div className="flex h-64 items-center justify-center text-[9px] text-slate-500">Memuat studio peta hasil scan&hellip;</div>,
});
import type { LandPatternForMap } from '@/components/sar/worksheets/Worksheet4LandMap';
import type { ScanPrintBoxData } from '@/lib/sar/scanPrint';
import TableRefText from '@/components/sar/TableRefText';

export type Worksheet4TrStartMode = 'manual' | 'elapsed-time';
// Panduan Land Search: navigasi pesawat target hanya GPS (x₀ 5 NM) atau non-GPS
// (x₀ 10 NM) dari Tabel J-2; 'custom' disediakan untuk kebijakan SMC (Appendix J
// menyebut nilai minimum boleh dinaikkan). Nilai lama dipetakan otomatis:
// self-contained → gps, other-aircraft/dead-reckoning → non-gps.
export type Worksheet4TargetNavigation = 'gps' | 'non-gps' | 'custom' | 'self-contained' | 'other-aircraft' | 'dead-reckoning';

const LEGACY_TARGET_NAV: Partial<Record<Worksheet4TargetNavigation, Worksheet4TargetNavigation>> = {
  'self-contained': 'gps',
  'other-aircraft': 'non-gps',
  'dead-reckoning': 'non-gps',
};

function normalizeTargetNavigation(value: Worksheet4TargetNavigation | null | undefined): Worksheet4TargetNavigation | null {
  if (!value) return null;
  return LEGACY_TARGET_NAV[value] ?? value;
}

function normalizeSafetyFactor(value: number | undefined): number {
  if (!value || value <= 0) return 0;
  if (LAND_FS_OPTIONS.includes(value)) return value;
  // Nilai lama 1.6/2.5 dipetakan ke daftar fs panduan terdekat.
  const legacyMap: Record<number, number> = { 1.6: 1.8, 2.5: 2.6 };
  if (legacyMap[value]) return legacyMap[value];
  return LAND_FS_OPTIONS.reduce((best, option) => (Math.abs(option - value) < Math.abs(best - value) ? option : best), LAND_FS_OPTIONS[0]);
}
export interface Worksheet4Waypoint {
  name: string;
  lat: number;
  lng: number;
  active: boolean;
}

export interface Worksheet4InitialState {
  caseTitle?: string;
  searchDate?: string;
  callsign?: string;
  searchNo?: string;
  commenceUtc?: string;
  latitude?: number;
  longitude?: number;
  distressTimeUtc?: string;
  trStartMode?: Worksheet4TrStartMode;
  initialTrNm?: number;
  elapsedMinutesSinceLastFix?: number;
  targetTasKts?: number;
  routeLegDistancesNm?: [number, number, number];
  routePoints?: [Worksheet4Waypoint, Worksheet4Waypoint, Worksheet4Waypoint, Worksheet4Waypoint];
  trList?: [number, number, number, number];
  fixErrors?: [number, number, number, number];
  targetNavigationType?: Worksheet4TargetNavigation;
  yNavError?: number;
  /** fs pencarian ke-1..5 sesuai panduan: 1.1 / 1.8 / 2.0 / 2.3 / 2.6. Nilai lama dipetakan otomatis. */
  safetyFactor?: number;
  /** Hasil hitung: luas Search Area A (NM²) — total trapesium antar fix / luas
   *  lingkaran possibility. Dilaporkan ke induk tiap mirror (bukan input).
   *  Dipakai Worksheet 3 (Land) sebagai nilai A lembar darat. */
  searchAreaNm2?: number;
}

interface Worksheet4Props {
  readOnly?: boolean;
  initialState?: Worksheet4InitialState;
  /** Mirror seluruh input worksheet ke induk — dasar save case lengkap &
   *  recalculate otomatis antar worksheet. */
  onStateChange?: (data: Worksheet4InitialState) => void;
  /** Pola darat hasil hitung Worksheet 3 (segment + nilai track spacing S)
   *  dari page.tsx — digambar di peta darat (amber). Opsional; undefined =
   *  pola belum dikonfigurasi. Komponen worksheet lain tidak terpengaruh. */
  landPattern?: LandPatternForMap | null;
}

/** Worksheet 4 (Search Radius — darat) berdiri sendiri: TIDAK menerima props
 *  dari Worksheet 1 (Datum). Seluruh input (posisi, rute, target, galat navigasi)
 *  berasal dari data kasus hasil analisa AI asisten (set_fields "ws4") atau
 *  diisi langsung oleh planner. */
export default function Worksheet4({
  readOnly = false,
  initialState,
  onStateChange,
  landPattern = null,
}: Worksheet4Props) {
  // Case & Metadata state
  const [caseTitle, setCaseTitle] = useState(initialState?.caseTitle ?? '-');
  const [plannerName, setPlannerName] = useState('-');
  const [searchDate, setSearchDate] = useState(initialState?.searchDate ?? '-');
  const [callsign, setCallsign] = useState(initialState?.callsign ?? '-');
  const [searchNo, setSearchNo] = useState(initialState?.searchNo ?? '0');
  const [commenceUtc, setCommenceUtc] = useState(initialState?.commenceUtc ?? '-');
  const [prevSearchNo, setPrevSearchNo] = useState('-');
  const [prevCommenceUtc, setPrevCommenceUtc] = useState('-');

  // Layar penuh Peta ONC (Worksheet 4 · OpenAIP): pembungkus peta memenuhi viewport.
  const { ref: oncFsRef, isFullscreen: oncFullscreen, toggle: toggleOncFullscreen } = useFullscreen<HTMLDivElement>();

  // Sumber peta per kartu: digital (OpenAIP/OpenTopo) atau hasil scan unggahan.
  const [ws4OncMode, setWs4OncMode] = useState<'digital' | 'scan'>('digital');
  const [ws4LandMode, setWs4LandMode] = useState<'digital' | 'scan'>('digital');

  // Position fixes / reports
  const [latitude, setLatitude] = useState(initialState?.latitude ?? 0);
  const [longitude, setLongitude] = useState(initialState?.longitude ?? 0);
  const [distressTimeUtc, setDistressTimeUtc] = useState(initialState?.distressTimeUtc ?? '-');
  const [trStartMode, setTrStartMode] = useState<Worksheet4TrStartMode>(initialState?.trStartMode ?? 'manual');
  const [initialTrNm, setInitialTrNm] = useState(initialState?.initialTrNm ?? initialState?.trList?.[0] ?? 0);
  const [elapsedMinutesSinceLastFix, setElapsedMinutesSinceLastFix] = useState(initialState?.elapsedMinutesSinceLastFix ?? 0);
  const [targetTasKts, setTargetTasKts] = useState(initialState?.targetTasKts ?? 0);
  const legacyRouteLegs: [number, number, number] | undefined = initialState?.trList
    ? [initialState.trList[1] - initialState.trList[0], initialState.trList[2] - initialState.trList[1], initialState.trList[3] - initialState.trList[2]]
    : undefined;
  const initialRouteLegs: [number, number, number] = initialState?.routeLegDistancesNm?.some((distance) => distance > 0)
    ? initialState.routeLegDistancesNm
    : legacyRouteLegs ?? initialState?.routeLegDistancesNm ?? [0, 0, 0];
  const [routeLegDistancesNm, setRouteLegDistancesNm] = useState<[number, number, number]>(initialRouteLegs);
  const [routePoints, setRoutePoints] = useState<[Worksheet4Waypoint, Worksheet4Waypoint, Worksheet4Waypoint, Worksheet4Waypoint]>(initialState?.routePoints ?? [
    { name: 'Initial point / lost contact', lat: 0, lng: 0, active: false },
    { name: 'Last Reported Position', lat: 0, lng: 0, active: false },
    { name: 'Missed Position', lat: 0, lng: 0, active: false },
    { name: 'Next Position / Destination', lat: 0, lng: 0, active: false },
  ]);
  const [fixErrors, setFixErrors] = useState<[number, number, number, number]>(initialState?.fixErrors ?? [0, 0, 0, 0]);
  const [targetNavigationType, setTargetNavigationType] = useState<Worksheet4TargetNavigation | null>(normalizeTargetNavigation(initialState?.targetNavigationType));
  const [yNavError, setYNavError] = useState(initialState?.yNavError ?? 0);
  const [ySource, setYSource] = useState(() => LAND_SRU_NAV_OPTIONS.find((option) => option.value === (initialState?.yNavError ?? 0))?.id ?? 'custom');
  const [safetyFactor, setSafetyFactor] = useState(normalizeSafetyFactor(initialState?.safetyFactor));

  const pointDerivedLegs = routePoints.slice(0, 3).map((point, index) => {
    const next = routePoints[index + 1];
    return point.active && next.active ? distanceNm(point, next) : 0;
  }) as [number, number, number];
  const effectiveLegDistances = routeLegDistancesNm.map((distance, index) => distance > 0 ? distance : pointDerivedLegs[index]) as [number, number, number];
  const trA = trStartMode === 'elapsed-time'
    ? Number((targetTasKts * elapsedMinutesSinceLastFix / 60).toFixed(2))
    : initialTrNm;
  const trList: [number, number, number, number] = [
    trA,
    trA + effectiveLegDistances[0],
    trA + effectiveLegDistances[0] + effectiveLegDistances[1],
    trA + effectiveLegDistances[0] + effectiveLegDistances[1] + effectiveLegDistances[2],
  ].map((value) => Number(value.toFixed(2))) as [number, number, number, number];
  // Worksheet No. 4 per titik (panduan Land Search):
  // x = x₀ + 0.1 × Tr (Tabel J-2 + DR 10% Tabel J-3), y dari Tabel J-1,
  // e = √(x² + y²), R = e × fs, dibulatkan ke atas ke bilangan bulat NM.
  const pointResults = trList.map((tr, i) => {
    if (targetNavigationType === 'gps' || targetNavigationType === 'non-gps') {
      return computePointRadius({ trNm: tr, x0Nm: LAND_X0_NM[targetNavigationType], yNm: yNavError, fs: safetyFactor || 0 });
    }
    if (targetNavigationType === 'custom') {
      return computePointRadius({ trNm: 0, x0Nm: fixErrors[i], yNm: yNavError, fs: safetyFactor || 0 });
    }
    return null;
  });
  const xValues = pointResults.map((result) => result?.xNm ?? 0);
  const eValues = pointResults.map((result) => result?.eNm ?? 0);
  const rValues = pointResults.map((result) => result?.rNm ?? 0);
  const roundedRValues = pointResults.map((result) => result?.rRoundedNm ?? 0);

  const mappedPoints = routePoints.map((point, index) => point.active && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180
    ? { point: { lat: point.lat, lng: point.lng }, index, name: point.name }
    : null);
  const activeMappedPoints = mappedPoints.filter((item) => item !== null) as Array<{ point: LatLng; index: number; name: string }>;

  const mapSpanNm = activeMappedPoints.reduce((maxDistance, item, index) => Math.max(
    maxDistance,
    ...activeMappedPoints.slice(index + 1).map((next) => distanceNm(item.point, next.point)),
  ), 0);
  const mapCenter = activeMappedPoints.length
    ? {
      lat: activeMappedPoints.reduce((sum, item) => sum + item.point.lat, 0) / activeMappedPoints.length,
      lng: activeMappedPoints.reduce((sum, item) => sum + item.point.lng, 0) / activeMappedPoints.length,
    }
    : { lat: -2.5, lng: 118 };
  const mapZoom = mapSpanNm <= 45 ? 10 : mapSpanNm <= 180 ? 8 : mapSpanNm <= 500 ? 6 : 4;
  const ws4Markers: MapMarker[] = activeMappedPoints.map(({ point, index, name }) => ({
    position: point, label: `${String.fromCharCode(65 + index)} · ${name}`, showLabel: true,
    color: ['#dc2626', '#ea580c', '#7c3aed', '#2563eb'][index], sequence: index + 1,
  }));
  const ws4Circles: MapCircle[] = activeMappedPoints.filter(({ index }) => roundedRValues[index] > 0).map(({ point, index }) => ({
    center: point, radiusNm: roundedRValues[index], color: ['#dc2626', '#ea580c', '#7c3aed', '#2563eb'][index],
    fillColor: ['#dc2626', '#ea580c', '#7c3aed', '#2563eb'][index], fillOpacity: 0.08,
    label: `${String.fromCharCode(65 + index)} · Rounded Radius ${roundedRValues[index]} NM`,
  }));
  const ws4Lines: MapLine[] = activeMappedPoints.slice(1).map((item, i) => ({
    from: activeMappedPoints[i].point, to: item.point, color: '#334155', label: `Route ${String.fromCharCode(65 + activeMappedPoints[i].index)}–${String.fromCharCode(65 + item.index)}`,
  }));
  // Search area per leg (panduan slide 9/13): dua garis singgung luar lingkaran
  // A(R_A) dan B(R_B) + dua garis penutup tegak lurus garis rute yang menyinggung
  // sisi luar lingkaran. Radius memakai nilai R bulat worksheet.
  interface LegGeometry {
    labelA: string;
    labelB: string;
    dNm: number;
    rANm: number;
    rBNm: number;
    trap: ReturnType<typeof computeLegTrapezoid>;
    aPoint: LatLng;
    bPoint: LatLng;
  }
  const legGeometries: LegGeometry[] = [];
  for (let i = 0; i < activeMappedPoints.length - 1; i++) {
    const a = activeMappedPoints[i];
    const b = activeMappedPoints[i + 1];
    const rA = roundedRValues[a.index];
    const rB = roundedRValues[b.index];
    if (rA <= 0 || rB <= 0) continue;
    legGeometries.push({
      labelA: String.fromCharCode(65 + a.index),
      labelB: String.fromCharCode(65 + b.index),
      dNm: distanceNm(a.point, b.point),
      rANm: rA,
      rBNm: rB,
      trap: computeLegTrapezoid(distanceNm(a.point, b.point), rA, rB),
      aPoint: a.point,
      bPoint: b.point,
    });
  }
  const singlePointIndex = activeMappedPoints.length === 1 ? activeMappedPoints[0].index : null;
  const totalSearchAreaSqNm = singlePointIndex !== null
    ? possibilityCircleAreaSqNm(roundedRValues[singlePointIndex])
    : legGeometries.reduce((sum, leg) => sum + (leg.trap.valid ? leg.trap.areaSqNm : 0), 0);

  // Mirror seluruh input ke induk tiap perubahan (deps primitif → tanpa loop).
  // trList hasil hitungan ikut dilaporkan demi kompatibilitas skema lama;
  // remount memakai initialTrNm + routeLegDistancesNm sebagai sumber kebenaran.
  // searchAreaNm2 = hasil hitung Search Area A (NM²) — sumber nilai A
  // Worksheet 3 (Land); primitive number → effect hanya berjalan saat A berubah.
  // GUARD signature: deps array (routeLegDistancesNm/trList/fixErrors) beridentitas
  // baru tiap render, jadi effect bisa menyala tiap render — payload yang SAMA
  // tidak boleh dikirim dua kali (setState → re-render → loop React #185).
  const lastMirrorSignatureRef = useRef('');
  useEffect(() => {
    const payload = {
      caseTitle,
      searchDate,
      callsign,
      searchNo,
      commenceUtc,
      latitude,
      longitude,
      distressTimeUtc,
      trStartMode,
      initialTrNm,
      elapsedMinutesSinceLastFix,
      targetTasKts,
      routeLegDistancesNm,
      routePoints,
      trList,
      fixErrors,
      targetNavigationType: targetNavigationType ?? undefined,
      yNavError,
      safetyFactor,
      searchAreaNm2: totalSearchAreaSqNm > 0 ? Number(totalSearchAreaSqNm.toFixed(2)) : undefined,
    };
    const signature = JSON.stringify(payload);
    if (signature === lastMirrorSignatureRef.current) return;
    lastMirrorSignatureRef.current = signature;
    onStateChange?.(payload);
  }, [
    onStateChange, caseTitle, searchDate, callsign, searchNo, commenceUtc,
    latitude, longitude, distressTimeUtc, trStartMode, initialTrNm,
    elapsedMinutesSinceLastFix, targetTasKts, routeLegDistancesNm, routePoints,
    trList, fixErrors, targetNavigationType, yNavError, safetyFactor,
    totalSearchAreaSqNm,
  ]);
  const ws4Polygons: MapPolygon[] = (() => {
    const polygons: MapPolygon[] = [];
    for (const leg of legGeometries) {
      if (!leg.trap.valid) continue;
      const course = bearingDeg(leg.aPoint, leg.bPoint);
      const baseA = project(leg.aPoint, (course + 180) % 360, leg.rANm);
      const baseB = project(leg.bPoint, course, leg.rBNm);
      const left = (course + 270) % 360;
      const right = (course + 90) % 360;
      polygons.push({
        points: [
          project(baseA, left, leg.trap.wANm),
          project(baseB, left, leg.trap.wBNm),
          project(baseB, right, leg.trap.wBNm),
          project(baseA, right, leg.trap.wANm),
        ],
        color: '#0f766e', fillColor: '#0f766e', fillOpacity: 0.06,
        label: `Search Area ${leg.labelA}–${leg.labelB} · trapesium ${leg.trap.areaSqNm.toFixed(2)} NM²`,
      });
    }
    return polygons;
  })();

  // Pola darat (WS 3) sebagai garis + marker CSP/Exit — dipakai studio scan
  // (peta darat & ONC) yang tidak menerima props Leaflet langsung.
  const ws4PatternLines: MapLine[] = landPattern
    ? landPattern.segments.map((seg, index) => {
        const isConnector = (landPattern.patternType === 'PS' || landPattern.patternType === 'CS') && index % 2 === 1;
        return {
          from: seg.from,
          to: seg.to,
          color: '#d97706',
          arrow: !isConnector,
          dashed: isConnector,
          weight: isConnector ? 1.5 : 2,
          label: isConnector ? undefined : `Leg ${seg.legIndex} · ${seg.distanceNm.toFixed(1)} nm`,
        };
      })
    : [];
  const ws4PatternMarkers: MapMarker[] = landPattern && landPattern.segments.length > 0
    ? [
        {
          position: landPattern.segments[0].from,
          label: `CSP ${landPattern.sruName}`,
          color: '#d97706',
          showLabel: true,
          isStart: true,
        },
        {
          position: landPattern.segments[landPattern.segments.length - 1].to,
          label: `EXIT ${landPattern.sruName}`,
          color: '#b45309',
          showLabel: true,
        },
      ]
    : [];

  // Text box pojok cetak/PDF untuk studio scan WS 4: LKP = posisi distress,
  // titik A–D = waypoint rute, CSP/Exit dari pola darat WS 3 (bila ada).
  const ws4ScanPrintData: ScanPrintBoxData = {
    lkp: (latitude !== 0 || longitude !== 0) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
      ? { lat: latitude, lng: longitude }
      : null,
    datum: null,
    corners: activeMappedPoints.map(({ point, index, name }) => ({
      label: `${String.fromCharCode(65 + index)} · ${name}`,
      pos: point,
    })),
    sruCsp: landPattern && landPattern.segments.length > 0
      ? [{ sru: landPattern.sruName, pos: landPattern.segments[0].from }]
      : [],
    sruExit: landPattern && landPattern.segments.length > 0
      ? [{ sru: landPattern.sruName, pos: landPattern.segments[landPattern.segments.length - 1].to }]
      : [],
  };

  const ws4RouteLegendItems = [
    { color: '#334155', label: 'Rute A–D', shape: 'line' as const },
    { color: '#0f766e', label: 'Area trapesium', shape: 'line' as const },
    { color: '#dc2626', label: 'Fix A', shape: 'dot' as const },
    { color: '#ea580c', label: 'Fix B', shape: 'dot' as const },
    { color: '#7c3aed', label: 'Fix C', shape: 'dot' as const },
    { color: '#2563eb', label: 'Fix D', shape: 'dot' as const },
  ];
  const ws4LandLegendItems = [
    ...ws4RouteLegendItems,
    { color: '#d97706', label: 'Pola darat WS 3 (CSP/Exit)', shape: 'line' as const },
  ];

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
              <input
                type="text"
                value={caseTitle}
                disabled={readOnly}
                suppressHydrationWarning
                onChange={(e) => setCaseTitle(e.target.value)}
                className="font-bold text-blue-900 bg-blue-50/50 border-b border-dotted border-slate-500 px-1 py-0.5 text-[9px] w-full mt-1"
              />
            </div>

            {/* Center: Search and Rescue - Worksheet No. 4 (Search Radius) */}
            <div className="col-span-5 p-2.5 text-center flex flex-col items-center justify-center border-r border-slate-800 bg-slate-50/70">
              <div className="text-[9px] font-black tracking-wide text-slate-950 uppercase">
                Search and Rescue
              </div>
              <div className="text-[9px] font-bold text-slate-800 uppercase mt-0.5">
                Worksheet No. 4 (Search Radius)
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

          {/* Top 4-Column Box: Distress Position & Search Identification */}
          <div className="grid grid-cols-1 md:grid-cols-4 border-b-2 border-slate-900 text-[9px]">
            {/* Box 1: Reported Distress Position */}
            <div className="p-2.5 border-r border-slate-800 space-y-1 bg-slate-50/30">
              <span className="font-bold text-slate-800 block">Reported Distress Position:</span>
              <div className="font-mono">
                <CoordinateFieldPopup axis="lat" value={latitude} onChange={setLatitude} disabled={readOnly} aria-label="Latitude distress" className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-500 px-1 w-full" />
              </div>
              <div className="font-mono">
                <CoordinateFieldPopup axis="lng" value={longitude} onChange={setLongitude} disabled={readOnly} aria-label="Longitude distress" className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-500 px-1 w-full" />
              </div>
              <div>
                <span className="text-slate-500 font-sans">Time: </span>
                <input
                  type="text"
                  value={distressTimeUtc}
                  disabled={readOnly}
                  suppressHydrationWarning
                  onChange={(e) => setDistressTimeUtc(e.target.value)}
                  className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-500 px-1 w-24 font-mono"
                />
              </div>
            </div>

            {/* Box 2: [or] Fix Positions 1, 2, 3, 4 */}
            <div className="p-2.5 border-r border-slate-800 space-y-1 bg-white">
              <span className="text-[9px] text-slate-500 font-bold block">[ or Positions ]</span>
              <div className="truncate">
                <span className="text-slate-600">A. Initial point: </span>
                <span className="font-bold text-blue-900 font-mono text-[9px]">{routePoints[0].name}</span>
              </div>
              <div className="truncate">
                <span className="text-slate-600">B. Last Reported Posn: </span>
                <span className="font-bold text-blue-900 font-mono text-[9px]">{routePoints[1].name}</span>
              </div>
              <div className="truncate">
                <span className="text-slate-600">C. Missed position: </span>
                <span className="font-bold text-blue-900 font-mono text-[9px]">{routePoints[2].name}</span>
              </div>
              <div className="truncate">
                <span className="text-slate-600">D. Next Posn / Destination: </span>
                <span className="font-bold text-blue-900 font-mono text-[9px]">{routePoints[3].name}</span>
              </div>
            </div>

            {/* Box 3: Search No. & Commencing Times */}
            <div className="p-2.5 border-r border-slate-800 space-y-1 bg-slate-50/30">
              <div>
                <span className="text-slate-600">Search No. </span>
                <input
                  type="text"
                  value={searchNo}
                  disabled={readOnly}
                  suppressHydrationWarning
                  onChange={(e) => setSearchNo(e.target.value)}
                  className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-500 px-1 w-12 text-center"
                />
              </div>
              <div>
                <span className="text-slate-600">Radius Computed: </span>
                <span className="font-bold text-blue-900 font-mono">{roundedRValues[0]} NM</span>
              </div>
              <div>
                <span className="text-slate-600">For Search Commencing: </span>
                <input
                  type="text"
                  value={commenceUtc}
                  disabled={readOnly}
                  suppressHydrationWarning
                  onChange={(e) => setCommenceUtc(e.target.value)}
                  className="font-bold text-blue-900 bg-white border-b border-dotted border-slate-500 px-1 w-20 font-mono"
                />
              </div>
              <div className="text-[9px] text-slate-500 pt-0.5 border-t border-slate-200">
                <span>Prev Search: </span>
                <span className="font-mono">{prevSearchNo} ({prevCommenceUtc})</span>
              </div>
            </div>

            {/* Box 4: Distress Craft Callsign / Identity */}
            <div className="p-2.5 flex flex-col justify-between bg-white">
              <span className="font-bold text-slate-700 block">Distress Craft Callsign / Identity:</span>
              <input
                type="text"
                value={callsign}
                disabled={readOnly}
                suppressHydrationWarning
                onChange={(e) => setCallsign(e.target.value)}
                className="font-bold text-blue-900 bg-blue-50/60 border border-slate-300 rounded px-2 py-1 text-[9px] w-full font-mono mt-1"
              />
              <label className="text-[9px] text-slate-600 font-mono mt-1 flex items-center gap-1">
                Nav Error (y):
                <select
                  value={ySource}
                  disabled={readOnly}
                  onChange={(e) => {
                    const id = e.target.value;
                    setYSource(id);
                    if (id !== 'custom') {
                      const option = LAND_SRU_NAV_OPTIONS.find((item) => item.id === id);
                      if (option) setYNavError(option.value);
                    }
                  }}
                  className="border-b border-dotted border-slate-500 bg-white px-1 text-right font-bold text-blue-900"
                >
                  {LAND_SRU_NAV_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>{option.label}</option>
                  ))}
                  <option value="custom">Custom (SMC)…</option>
                </select>
                {ySource === 'custom' && (
                  <input type="number" min="0" step="0.1" value={yNavError} disabled={readOnly} onChange={(e) => setYNavError(Number(e.target.value) || 0)} className="w-14 border-b border-dotted border-slate-500 bg-white px-1 text-right font-bold text-blue-900" />
                )}
                NM
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 border-b-2 border-slate-900 bg-slate-50/50 p-3 text-[9px]">
            <section className="space-y-2">
              <h3 className="font-bold text-slate-800">Perhitungan Tr Kumulatif</h3>
              <label className="flex flex-wrap items-center gap-2">
                <span>Sumber Tr A:</span>
                <select value={trStartMode} disabled={readOnly} onChange={(e) => setTrStartMode(e.target.value as Worksheet4TrStartMode)} className="rounded border border-slate-300 bg-white px-2 py-1 font-semibold text-blue-900">
                  <option value="manual">Jarak langsung sejak Last Positive Fix</option>
                  <option value="elapsed-time">TAS × waktu sejak Last Positive Fix</option>
                </select>
              </label>
              {trStartMode === 'elapsed-time' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <label>TAS target (kts) <input type="number" min="0" step="1" value={targetTasKts} disabled={readOnly} onChange={(e) => setTargetTasKts(Number(e.target.value) || 0)} className="w-20 rounded border border-slate-300 px-1 py-0.5 text-right font-mono" /></label>
                  <label>Waktu sejak last fix (menit) <input type="number" min="0" step="1" value={elapsedMinutesSinceLastFix} disabled={readOnly} onChange={(e) => setElapsedMinutesSinceLastFix(Number(e.target.value) || 0)} className="w-16 rounded border border-slate-300 px-1 py-0.5 text-right font-mono" /></label>
                  <span className="font-bold text-blue-900">Tr A = V × T/60 = {trA.toFixed(2)} NM</span>
                </div>
              ) : (
                <label>Tr A (initial distance) <input type="number" min="0" step="0.1" value={initialTrNm} disabled={readOnly} onChange={(e) => setInitialTrNm(Number(e.target.value) || 0)} className="w-20 rounded border border-slate-300 px-1 py-0.5 text-right font-mono" /> NM <span className="text-slate-500">(lost contact saat baru take off: 0 NM)</span></label>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {([0, 1, 2] as const).map((legIndex) => (
                  <label key={legIndex} className="rounded border border-slate-200 bg-white p-2">
                    Jarak {String.fromCharCode(65 + legIndex)}→{String.fromCharCode(66 + legIndex)} (NM)
                    <input type="number" min="0" step="0.1" value={routeLegDistancesNm[legIndex] > 0 ? routeLegDistancesNm[legIndex] : Number(pointDerivedLegs[legIndex].toFixed(2))} disabled={readOnly} onChange={(e) => setRouteLegDistancesNm((prev) => { const next = [...prev] as [number, number, number]; next[legIndex] = Number(e.target.value) || 0; return next; })} className="mt-1 w-full rounded border border-slate-300 px-1 py-0.5 text-right font-mono" />
                    {routeLegDistancesNm[legIndex] === 0 && pointDerivedLegs[legIndex] > 0 && <span className="text-[9px] text-slate-500">Dihitung dari koordinat waypoint</span>}
                  </label>
                ))}
              </div>
              <p className="text-[9px] text-slate-500">Tr B = Tr A + jarak A–B; Tr C dan D meneruskan penjumlahan setiap segmen rute.</p>
            </section>

            <section className="space-y-2">
              <h3 className="font-bold text-slate-800">Navigational Error Target (x) —{'\u200b'}
                <TableRefText
                  disabled={readOnly}
                  request={{
                    docId: 'appendix-j',
                    page: 1,
                    tableId: 'J-2',
                    rowKey: targetNavigationType === 'gps' ? 'gps' : undefined,
                    colKey: 'error',
                    sourceLabel: 'Worksheet 4 — x₀ target (Tabel J-2)',
                    currentValueLabel: targetNavigationType === 'gps' ? 'GPS/self-contained 5 NM' : targetNavigationType === 'non-gps' ? 'Non-GPS 10 NM' : 'pilih navigasi target',
                  }}
                >
                  Tabel J-2
                </TableRefText>
                {'\u200b'}+{'\u200b'}
                <TableRefText
                  disabled={readOnly}
                  request={{
                    docId: 'appendix-j',
                    page: 1,
                    tableId: 'J-3',
                    rowKey: 'aircraft',
                    colKey: 'dre',
                    sourceLabel: 'Worksheet 4 — DR error (Tabel J-3)',
                    currentValueLabel: 'Aircraft: galat fix terakhir + 10% jarak (DR)',
                  }}
                >
                  J-3
                </TableRefText>
              </h3>
              <label className="flex flex-wrap items-center gap-2">
                <span>Navigasi pesawat target:</span>
                <select value={targetNavigationType ?? ''} disabled={readOnly} onChange={(e) => setTargetNavigationType((e.target.value || null) as Worksheet4TargetNavigation | null)} className="rounded border border-slate-300 bg-white px-2 py-1 font-semibold text-blue-900">
                  <option value="">-</option>
                  <option value="gps">GPS → x₀ = 5 NM (Tabel J-2)</option>
                  <option value="non-gps">Non-GPS → x₀ = 10 NM (Tabel J-2)</option>
                  <option value="custom">Nilai x₀ manual planner (SMC)</option>
                </select>
              </label>
              {targetNavigationType === 'custom' && <div className="text-[9px] text-slate-600">Masukkan x₀ tiap posisi di baris x (Appendix J: nilai minimum boleh dinaikkan SMC). DR 10% × Tr tidak ditambahkan otomatis pada mode ini.</div>}
              {targetNavigationType === 'gps' && <p className="text-[9px] text-slate-600">x = 5 NM + 10% × Tr (DR{'\u200b'} <TableRefText disabled={readOnly} request={{ docId: 'appendix-j', page: 1, tableId: 'J-3', rowKey: 'aircraft', colKey: 'dre', sourceLabel: 'Worksheet 4 — DR error pesawat (Tabel J-3)', currentValueLabel: 'Aircraft: galat fix terakhir + 10% jarak (DR)' }}>Tabel J-3</TableRefText> pesawat, tetap diterapkan).</p>}
              {targetNavigationType === 'non-gps' && <p className="text-[9px] text-slate-600">x = 10 NM + 10% × Tr (DR{'\u200b'} <TableRefText disabled={readOnly} request={{ docId: 'appendix-j', page: 1, tableId: 'J-3', rowKey: 'aircraft', colKey: 'dre', sourceLabel: 'Worksheet 4 — DR error pesawat (Tabel J-3)', currentValueLabel: 'Aircraft: galat fix terakhir + 10% jarak (DR)' }}>Tabel J-3</TableRefText> pesawat, tetap diterapkan).</p>}
              <p className="text-[9px] text-slate-500">x₀ mengikuti{'\u200b'} <TableRefText disabled={readOnly} request={{ docId: 'appendix-j', page: 1, tableId: 'J-2', colKey: 'error', sourceLabel: 'Worksheet 4 — x₀ (Tabel J-2)' }}>Tabel J-2</TableRefText> (pesawat): GPS/self-contained 5 NM, non-GPS 10 NM. Error navigasi SRU (y) diisi dari{'\u200b'} <TableRefText disabled={readOnly} request={{ docId: 'appendix-j', page: 1, tableId: 'J-1', colKey: 'error', sourceLabel: 'Worksheet 4 — y navigasi SRU (Tabel J-1)' }}>Tabel J-1</TableRefText>.</p>
            </section>
          </div>

          <section className="border-b-2 border-slate-900 p-3">
            <h3 className="mb-2 text-[9px] font-bold text-slate-800">Waypoint / posisi kandidat untuk peta ONC</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
              {routePoints.map((waypoint, index) => (
                <div key={index} className="space-y-1 rounded border border-slate-200 bg-white p-2 text-[9px]">
                  <label className="block font-semibold text-slate-700">Posisi {String.fromCharCode(65 + index)}
                    <input type="text" value={waypoint.name} disabled={readOnly} onChange={(e) => setRoutePoints((prev) => { const next = [...prev] as typeof prev; next[index] = { ...next[index], name: e.target.value, active: true }; return next; })} className="ml-1 w-[70%] border-b border-dotted border-slate-400 px-1 text-blue-900" />
                  </label>
                  <CoordinateFieldPopup axis="lat" value={waypoint.lat} disabled={readOnly} aria-label={`Latitude posisi ${String.fromCharCode(65 + index)}`} onChange={(lat) => setRoutePoints((prev) => { const next = [...prev] as typeof prev; next[index] = { ...next[index], lat, active: true }; return next; })} className="w-full border-b border-dotted border-slate-400 px-1 font-mono text-blue-900" />
                  <CoordinateFieldPopup axis="lng" value={waypoint.lng} disabled={readOnly} aria-label={`Longitude posisi ${String.fromCharCode(65 + index)}`} onChange={(lng) => setRoutePoints((prev) => { const next = [...prev] as typeof prev; next[index] = { ...next[index], lng, active: true }; return next; })} className="w-full border-b border-dotted border-slate-400 px-1 font-mono text-blue-900" />
                </div>
              ))}
            </div>
          </section>

          {/* Main Calculation Table: Positions A, B, C, D */}
          <table className="w-full border-collapse text-[9px] table-fixed">
            <thead>
              <tr className="bg-slate-200/90 text-slate-900 font-bold border-b-2 border-slate-800">
                <th className="py-2 px-3 text-left w-[44%] border-r border-slate-300">
                  Position / Parameter
                </th>
                <th className="py-2 px-2 text-center w-[14%] border-r border-slate-300">
                  A (Initial)
                </th>
                <th className="py-2 px-2 text-center w-[14%] border-r border-slate-300">
                  B (Last Pos)
                </th>
                <th className="py-2 px-2 text-center w-[14%] border-r border-slate-300">
                  C (Missed)
                </th>
                <th className="py-2 px-2 text-center w-[14%] border-r-0">
                  D (Next/Dest)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300 text-[9px]">
              {/* Row 1: Track distance since last Positive Fix (Tr) */}
              <tr>
                <td className="py-2 px-3 font-medium text-slate-800 border-r border-slate-300">
                  Track distance since last Positive Fix (Tr)
                </td>
                {trList.map((tr, i) => (
                  <td key={i} className="py-2 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono">
                    <span className="font-bold text-blue-900">{tr.toFixed(2)}</span>{' '}
                    <span className="text-slate-500 text-[9px]">NM</span>
                  </td>
                ))}
              </tr>

              {/* Row 2: Distress Craft Position Error (x₀ + 10%Tr) (x) */}
              <tr>
                <td className="py-2 px-3 font-medium text-slate-800 border-r border-slate-300">
                  <div>Target Navigation Error (x)</div>
                  <div className="text-[9px] text-slate-500 font-mono">
                    {targetNavigationType === 'gps' ? 'x = 5 NM + 0.10 × Tr (Tabel J-2 + J-3)' : targetNavigationType === 'non-gps' ? 'x = 10 NM + 0.10 × Tr (Tabel J-2 + J-3)' : targetNavigationType === 'custom' ? 'x = x₀ manual planner (SMC)' : 'Pilih navigasi pesawat target'}
                  </div>
                </td>
                {xValues.map((x, i) => (
                  <td key={i} className="py-2 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-900">
                    <div>{x.toFixed(1)} <span className="text-[9px] font-normal text-slate-600">NM</span></div>
                    {targetNavigationType === 'custom' && <label className="mt-1 flex items-center justify-center gap-1 text-[9px] font-normal text-slate-500">
                      x₀
                      <input type="number" min="0" step="0.1" value={fixErrors[i]} disabled={readOnly} onChange={(e) => {
                        const value = Number(e.target.value) || 0;
                        setFixErrors((prev) => { const next = [...prev] as [number, number, number, number]; next[i] = value; return next; });
                      }} className="w-12 border-b border-dotted border-slate-500 bg-white px-1 text-center font-mono font-bold text-blue-900" />
                    </label>}
                  </td>
                ))}
              </tr>

              {/* Row 3: Search Craft Navigation Error (y) */}
              <tr>
                <td className="py-2 px-3 font-medium text-slate-800 border-r border-slate-300">
                  Search Craft Navigation Error (y)
                </td>
                {trList.map((_, i) => (
                  <td key={i} className="py-2 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-blue-900">
                    {yNavError.toFixed(1)} <span className="text-[9px] font-normal text-slate-600">NM</span>
                  </td>
                ))}
              </tr>

              {/* Row 4: Probable Error of Position (e = sqrt(x^2 + y^2)) */}
              <tr className="bg-indigo-50/30">
                <td className="py-2.5 px-3 font-bold text-indigo-950 border-r border-slate-300">
                  <div className="flex items-center gap-2">
                    <span>Probable Error of Position (e)</span>
                    <span className="text-[9px] font-mono font-bold bg-white px-2 py-0.5 rounded border border-indigo-200">
                      e = √(x² + y²)
                    </span>
                  </div>
                </td>
                {eValues.map((eVal, i) => (
                  <td key={i} className="py-2.5 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-bold text-indigo-900 text-[9px]">
                    <div>√({xValues[i]}² + {yNavError}²)</div>
                    <div className="text-blue-950 font-black mt-0.5">{eVal.toFixed(2)} NM</div>
                  </td>
                ))}
              </tr>

              {/* Row 5: Safety Factor (fs) — pencarian ke-n */}
              <tr>
                <td className="py-2 px-3 font-medium text-slate-800 border-r border-slate-300">
                  <div>Safety Factor for this search (fs)</div>
                  <div className="text-[9px] text-slate-500 font-mono">Pencarian ke-1…ke-5: 1.1; 1.8; 2.0; 2.3; 2.6</div>
                </td>
                {trList.map((_, i) => (
                  <td key={i} className="py-2 px-2 text-center border-r border-slate-300 last:border-r-0">
                    {i === 0 ? (
                      <select
                        value={safetyFactor}
                        disabled={readOnly}
                        suppressHydrationWarning
                        onChange={(e) => setSafetyFactor(Number(e.target.value) || 0)}
                        className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-1 py-0.5 text-[9px] font-mono"
                      >
                        <option value="0">-</option>
                        {LAND_FS_OPTIONS.map((option, index) => (
                          <option key={option} value={option}>ke-{index + 1} (fs {option.toFixed(1)})</option>
                        ))}
                      </select>
                    ) : (
                      <span className="font-bold text-blue-900 font-mono">{safetyFactor || '-'}</span>
                    )}
                  </td>
                ))}
              </tr>

              {/* Row 6: Search Radius (R) = (e) x (fs) */}
              <tr className="bg-emerald-50/50">
                <td className="py-2 px-3 font-bold text-emerald-950 border-r border-slate-300">
                  Search Radius (R) = (e) × (fs) (R)
                </td>
                {rValues.map((r, i) => (
                  <td key={i} className="py-2 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-black text-emerald-900 text-[9px]">
                    {r.toFixed(2)} <span className="text-[9px] font-normal text-slate-600">NM</span>
                  </td>
                ))}
              </tr>

              {/* Row 7: Rounded up Radius */}
              <tr className="bg-slate-100 font-bold border-b-2 border-slate-900">
                <td className="py-2 px-3 text-slate-900 border-r border-slate-300">
                  Rounded up Radius
                </td>
                {roundedRValues.map((rr, i) => (
                  <td key={i} className="py-2 px-2 text-center border-r border-slate-300 last:border-r-0 font-mono font-black text-blue-950 text-[9px]">
                    {rr} <span className="text-[9px] font-normal text-slate-600">NM</span>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>

          {(!targetNavigationType || yNavError <= 0 || safetyFactor <= 0 || (targetNavigationType === 'custom' && fixErrors.some((value) => value <= 0))) && <div role="status" className="border-b border-amber-300 bg-amber-50 px-3 py-2 text-[9px] text-amber-900">
            {[
              !targetNavigationType && 'Pilih navigasi pesawat target (Tabel J-2).',
              targetNavigationType === 'custom' && fixErrors.some((value) => value <= 0) && 'Masukkan x₀ manual pada setiap posisi untuk mode SMC.',
              yNavError <= 0 && 'Pilih sarana navigasi SRU (y) dari Tabel J-1 atau isi nilai custom.',
              safetyFactor <= 0 && 'Pilih nomor pencarian (fs) sebelum radius dianggap selesai.',
            ].filter(Boolean).join(' ')}
          </div>}

          <section className="border-b-2 border-slate-900 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[9px] font-bold text-slate-900">Bentuk &amp; Luas Search Area (Trapesium)</h3>
                <p className="text-[9px] text-slate-600">Possibility area: lingkaran R di tiap titik. Search area: trapesium dari dua garis singgung luar + dua garis penutup tegak lurus rute (slide 9 &amp; 13), bukan persegi 2R.</p>
              </div>
              <div className="rounded bg-teal-50 border border-teal-200 px-3 py-1.5 text-right">
                <div className="text-[9px] font-semibold text-teal-800 uppercase tracking-wide">Total luas search area</div>
                <div className="text-[9px] font-black font-mono text-teal-900">{totalSearchAreaSqNm.toFixed(2)} NM²</div>
              </div>
            </div>
            {singlePointIndex !== null && roundedRValues[singlePointIndex] > 0 && (
              <p className="text-[9px] text-slate-700">Satu titik aktif ({String.fromCharCode(65 + singlePointIndex)}): possibility area = lingkaran R = {roundedRValues[singlePointIndex]} NM, luas = πR² = {possibilityCircleAreaSqNm(roundedRValues[singlePointIndex]).toFixed(2)} NM².</p>
            )}
            {legGeometries.length > 0 && (
              <table className="w-full border-collapse text-[9px] mt-1">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="border border-slate-300 px-2 py-1 text-left">Leg</th>
                    <th className="border border-slate-300 px-2 py-1 text-right">d (NM)</th>
                    <th className="border border-slate-300 px-2 py-1 text-right">R_A (NM)</th>
                    <th className="border border-slate-300 px-2 py-1 text-right">R_B (NM)</th>
                    <th className="border border-slate-300 px-2 py-1 text-right">a (NM)</th>
                    <th className="border border-slate-300 px-2 py-1 text-right">b (NM)</th>
                    <th className="border border-slate-300 px-2 py-1 text-right">h (NM)</th>
                    <th className="border border-slate-300 px-2 py-1 text-right">L = (a+b)×h/2 (NM²)</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {legGeometries.map((leg, i) => (
                    <tr key={`${leg.labelA}-${leg.labelB}`} className={i % 2 === 1 ? 'bg-slate-50' : ''}>
                      <td className="border border-slate-300 px-2 py-1 font-bold">{leg.labelA}–{leg.labelB}{leg.trap.degenerate && <span className="ml-1 text-[9px] text-amber-700">(degenerate)</span>}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right">{leg.dNm.toFixed(2)}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right">{leg.rANm}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right">{leg.rBNm}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right">{leg.trap.valid ? leg.trap.aNm.toFixed(2) : '-'}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right">{leg.trap.valid ? leg.trap.bNm.toFixed(2) : '-'}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right">{leg.trap.valid ? leg.trap.hNm.toFixed(2) : '-'}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-bold">{leg.trap.valid ? leg.trap.areaSqNm.toFixed(2) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="mt-2 text-[9px] text-slate-500">a, b, dan h dihitung dari geometri trapesium eksak (setara pengukuran trapesium di peta dengan skala sesuai langkah gambar 1–7 panduan), bukan dari 2R. Rute lebih dari dua titik: luas tiap trapesium dihitung terpisah lalu dijumlahkan.</p>
          </section>

          <section className="border-b-2 border-slate-900 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[9px] font-bold text-slate-900">Peta udara Worksheet 4 · OpenAIP</h3>
                <p className="text-[9px] text-slate-600">Peta ini berdiri sendiri dan tidak berbagi layer dengan peta Worksheet 1. Lingkaran memakai Rounded up Radius; trapesium search area digambar dari garis singgung luar kedua lingkaran.</p>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <div className="inline-flex overflow-hidden rounded border border-slate-300 text-[9px]" role="group" aria-label="Sumber peta ONC">
                  <button
                    type="button"
                    onClick={() => setWs4OncMode('digital')}
                    aria-pressed={ws4OncMode === 'digital'}
                    className={`px-2.5 py-1 font-medium ${ws4OncMode === 'digital' ? 'bg-slate-700 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                  >
                    Digital (OpenAIP)
                  </button>
                  <button
                    type="button"
                    onClick={() => setWs4OncMode('scan')}
                    aria-pressed={ws4OncMode === 'scan'}
                    className={`px-2.5 py-1 font-medium ${ws4OncMode === 'scan' ? 'bg-slate-700 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                  >
                    Hasil Scan (Upload)
                  </button>
                </div>
                <FullscreenToggleButton
                  isFullscreen={oncFullscreen}
                  onToggle={toggleOncFullscreen}
                  label="Layar Penuh"
                />
              </div>
            </div>
            <div
              ref={oncFsRef}
              className={`fs-target relative rounded-md ${oncFullscreen ? 'flex flex-col' : ''}`}
            >
              {oncFullscreen && (
                <button
                  type="button"
                  onClick={toggleOncFullscreen}
                  title="Keluar layar penuh (Esc)"
                  className="print:hidden absolute top-2 right-14 z-[1300] inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[9px] font-semibold text-slate-700 shadow hover:bg-slate-100"
                >
                  <Minimize2 className="h-3.5 w-3.5" /> Keluar layar penuh
                </button>
              )}
              {ws4OncMode === 'digital' ? (
                <Worksheet4Map
                  center={mapCenter}
                  zoom={activeMappedPoints.length ? mapZoom : 4}
                  markers={ws4Markers}
                  lines={ws4Lines}
                  polygons={ws4Polygons}
                  circles={ws4Circles}
                  // Saat fullscreen: tinggi persentase (100%) tidak dihitung ulang
                  // pada elemen :fullscreen di Chromium — pakai tinggi eksplisit
                  // 100vh (padding .fs-target sudah 0).
                  height={oncFullscreen ? '100vh' : '520px'}
                />
              ) : (
                <ScannedChartStudioMount
                  title="Peta ONC Hasil Scan · hasil Worksheet 4 di atas peta ONC cetak"
                  instanceKey="ws4-onc"
                  markers={ws4Markers}
                  lines={ws4Lines}
                  polygons={ws4Polygons}
                  circles={ws4Circles}
                  legendItems={ws4RouteLegendItems}
                  printData={ws4ScanPrintData}
                  height={oncFullscreen ? '100vh' : '520px'}
                />
              )}
            </div>
            {activeMappedPoints.length === 0 && <p className="mt-2 text-[9px] text-amber-800">Masukkan koordinat waypoint A–D agar radius dan area koridor dapat ditampilkan.</p>}
            <p className="mt-2 text-[9px] text-slate-500">Garis dan jarak segmen dapat ditelusuri dari waypoint. Trapesium search area (hijau) dibentuk dari dua garis singgung luar lingkaran possibility area dan dua garis penutup tegak lurus garis rute.</p>
            <p className="mt-1 text-[9px] text-amber-800">OpenAIP dikelola komunitas. Verifikasi data dengan AIP Indonesia; peta ini alat bantu dan tidak menggantikan penilaian SAR Mission Coordinator maupun prosedur resmi.</p>
          </section>

          {/* PETA DARAT — hanya Worksheet 4 (instansi Leaflet sendiri, basemap
              OpenTopoMap). Berdiri DI BAWAH peta ONC di atas; tidak berbagi
              instance/layer dengan peta ONC, Peta Laut, maupun worksheet lain.
              Hasil WS 4 (teal) + pola darat nilai S dari WS 3 (amber)
              digambar di sini lewat adapter, bukan rewrite logika worksheet. */}
          <section className="border-b-2 border-slate-900 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[9px] font-bold text-slate-900">Peta darat Worksheet 4 · OpenTopoMap (skala 1:25.000)</h3>
                <p className="text-[9px] text-slate-600">Instansi peta sendiri — hanya ada di Worksheet 4, di bawah peta ONC. Memuat grid UTM + graticule + label tepi, skala cetak 1:25.000 (1.000 m = 40 mm), legenda, panah utara, Kantor SAR, dan Batas KANSAR. Hasil WS 4 (teal) dan pola darat dari nilai S Worksheet 3 (amber) digambar pada peta ini selain pada peta ONC di atas.</p>
              </div>
              <div className="inline-flex overflow-hidden rounded border border-slate-300 text-[9px] print:hidden" role="group" aria-label="Sumber peta darat">
                <button
                  type="button"
                  onClick={() => setWs4LandMode('digital')}
                  aria-pressed={ws4LandMode === 'digital'}
                  className={`px-2.5 py-1 font-medium ${ws4LandMode === 'digital' ? 'bg-slate-700 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                >
                  Digital (OpenTopo)
                </button>
                <button
                  type="button"
                  onClick={() => setWs4LandMode('scan')}
                  aria-pressed={ws4LandMode === 'scan'}
                  className={`px-2.5 py-1 font-medium ${ws4LandMode === 'scan' ? 'bg-slate-700 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                >
                  Hasil Scan (Upload)
                </button>
              </div>
            </div>
            {ws4LandMode === 'digital' ? (
              <Worksheet4LandMap
                center={mapCenter}
                zoom={activeMappedPoints.length ? mapZoom : 4}
                markers={ws4Markers}
                lines={ws4Lines}
                polygons={ws4Polygons}
                circles={ws4Circles}
                pattern={landPattern}
                height="560px"
              />
            ) : (
              <ScannedChartStudioMount
                title="Peta Darat Hasil Scan · hasil Worksheet 4 & pola WS 3 di atas peta topografi cetak"
                instanceKey="ws4-land"
                markers={[...ws4Markers, ...ws4PatternMarkers]}
                lines={[...ws4Lines, ...ws4PatternLines]}
                polygons={ws4Polygons}
                circles={ws4Circles}
                legendItems={ws4LandLegendItems}
                printData={ws4ScanPrintData}
                height="560px"
              />
            )}
            {activeMappedPoints.length === 0 && <p className="mt-2 text-[9px] text-amber-800">Masukkan koordinat waypoint A–D agar hasil WS 4 tampil di peta darat.</p>}
            {landPattern && landPattern.segments.length > 0 && <p className="mt-2 text-[9px] text-slate-500">Pola darat (amber) digambar dari nilai track spacing S Worksheet 3 — {landPattern.sruName}{landPattern.spacingNm > 0 ? ` · S ${landPattern.spacingNm} NM (${landPattern.spacingLabel})` : ''}. Konfigurasi pola di tab Pola &amp; Rute.</p>}
            {!landPattern && <p className="mt-2 text-[9px] text-slate-500">Pola darat nilai S dari Worksheet 3 belum dikonfigurasi — pola muncul di sini dan di peta ONC setelah diatur di tab Pola &amp; Rute (sumber Worksheet 3).</p>}
            <p className="mt-1 text-[9px] text-slate-500">© OpenTopoMap (CC-BY-SA), data © OpenStreetMap contributors — peta darat ini tidak menggantikan penilaian SMC maupun prosedur resmi.</p>
          </section>

          {/* Form Footer */}
          <div className="p-2 bg-slate-100 flex items-center justify-between text-[9px] text-slate-600">
            <span className="italic">Appendix K-5</span>
            <span className="font-bold font-mono">K-5</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
