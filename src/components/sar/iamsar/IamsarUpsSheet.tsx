'use client';

/**
 * IamsarUpsSheet — UPS (Universal Plotting Sheet) profil IAMSAR — fork
 * fitur UPSPlotter (profil AusSAR). SESUAI PERMINTAAN PLANNER: HANYA
 * COPY FITUR — state internal sendiri, TANPA wiring ke AusSAR (semua
 * props opsional; tanpa props = lembar plotting bersih). Dipasang di
 * worksheet IAMSAR yang memakai UPS per spesifikasi §B: AWA (K-10,
 * plot vektor angin) dan Marine Datum (K-13/K-14, posisi datum & DD);
 * tab Komando "UPS Plotter" IAMSAR juga memakai fitur yang sama.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Map as MapIcon,
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Layers,
  Info,
  PanelRightOpen,
  X,
} from 'lucide-react';
import { type LatLng, type Vector } from '@/lib/sar/sarCalculations';
import { latLonToUPS } from '@/lib/sar/upsGrid';
import { formatDmsFull, formatDmsPair } from '@/methods/iamsar/forms/overlay';
import CoordinateFieldPopup from '../CoordinateFieldPopup';
import { upsDirect, upsInverse } from '@/lib/sar/upsGeodesic';
import {
  placeAlongLineLabels,
  splitLabelLines,
  type BoxObstacle,
  type LabelPlacement,
} from '@/lib/sar/labelPlacement';
import SheetPrintMenu from '../SheetPrintMenu';
import { FullscreenToggleButton } from '../FullscreenToggleButton';
import { useFullscreen } from '@/hooks/use-fullscreen';
import { usePrintScope, paperContentMm } from '@/lib/sar/printSheets';
import type { EscortPlotPoint, EscortPlotSeg } from '@/methods/iamsar/engine/escortI19';

/* ===== Kalibrasi scan asli VP-OS (ukuran px pada scan native 4252x3898) ===== */
const VB_WIDTH = 4252;
const VB_HEIGHT = 3898;
const UPS_CX = 2133;
const UPS_CY = 1891;
const UPS_ROSE_R = 900; // = 60 menit busur = 60 NM
/** Radius rose dalam menit busur — skala asli lembar (1 tick = 1' = 1 NM). */
const UPS_ROSE_SPAN_MIN = 60;

// Cache-busting ?v= agar browser tidak memakai scan lama dari cache.
const TEMPLATE_SCREEN = '/templates/ups_vpos_original_web.jpg?v=2';
const TEMPLATE_PRINT = '/templates/ups_vpos_original_print.jpg?v=2';

/** Preset skala (menit busur) — termasuk opsi kecil ala ADW agar cluster
 *  kecil mengisi kertas (fit-to-paper, salinan sistem selectUpsScale). */
export const UPS_SPAN_PRESETS = [120, 90, 60, 45, 30, 20, 15, 10, 8, 6, 5, 4, 3, 2];
/** Radius rose dalam px viewBox — dipakai test auto-fit. */
export const UPS_ROSE_RADIUS_PX = 900;
/** Target isi rose pada auto skala: konten terjauh menempati ≤ 90% radius rose. */
export const UPS_FIT_TARGET_RATIO = 0.9;
/** Batas zoom tampilan lembar (transform scale) — tombol, roda mouse, dan layar penuh. */
const UPS_ZOOM_MIN = 0.5;
const UPS_ZOOM_MAX = 6;
const UPS_ZOOM_STEP_BUTTON = 0.25;
const UPS_ZOOM_STEP_WHEEL = 0.15;
const UPS_FIT_TARGET = UPS_FIT_TARGET_RATIO;

/* ---- Tick skala adaptif: pilihan langkah menit agar tick selalu terbaca ---- */
const TICK_STEPS = [1, 2, 5, 10, 15, 30, 60];
const TICK_MAJOR_STEPS = [5, 10, 15, 30, 60, 120];

/** Langkah tick minor terkecil yang jaraknya ≥ minGapPx pada skala terpakai. */
function pickTickStep(pxPerMin: number, minGapPx: number): number {
  return TICK_STEPS.find((step) => step * pxPerMin >= minGapPx) ?? 120;
}

/** Langkah label (tick major) terkecil > minor yang jaraknya ≥ minGapPx. */
function pickMajorStep(minorStep: number, pxPerMin: number, minGapPx: number): number {
  return TICK_MAJOR_STEPS.find((step) => step > minorStep && step * pxPerMin >= minGapPx) ?? minorStep * 5;
}

/**
 * Auto skala dari analisis soal kasus: preset terkecil yang memuat radius konten
 * pada ≤ UPS_FIT_TARGET radius rose — pas di lembar, tidak overflow, tidak terlalu kecil.
 * (export untuk test auto-fit; komponen memakai fungsi yang sama.)
 */
export function autoSpanNm(radiusNm: number): number {
  const ascending = [...UPS_SPAN_PRESETS].sort((a, b) => a - b);
  const need = radiusNm / UPS_FIT_TARGET;
  return ascending.find((preset) => preset >= need) ?? ascending[ascending.length - 1];
}

/** Salinan sistem skala UPS ADW (src/lib/sar/upsAdw.mjs — selectUpsScale):
 *  pusat rose BEBAS (disnapping ke grid menit terdekat dari tengah bbox
 *  konten), lalu pilih skala TERKECIL yang memuat seluruh konten di dalam
 *  batas kertas berguna. Konten otomatis mengisi lembar penuh. */

/** Batas horizontal kertas berguna, satuan radius rose R=900px:
 *  (2133−140)/900 ≈ 2.21 R (menghindari kolom tick lintang kiri/kanan). */
export const UPS_X_LIMIT_FACTOR = 1993 / UPS_ROSE_R;
/** Batas vertikal: (3898−barcode bawah 3140)/900 ≈ 1.39 R (sisi sempit). */
export const UPS_Y_LIMIT_FACTOR = 1249 / UPS_ROSE_R;

export interface UpsBBoxNm { minX: number; maxX: number; minY: number; maxY: number }

/** Pusat rose bebas yang disnapping ke grid menit: C = (i·S·cosφm, j·S) NM. */
export function snappedCenterNm(
  bbox: UpsBBoxNm | null,
  scaleMin: number,
  cosMidLat: number,
): { xNm: number; yNm: number } {
  if (!bbox) return { xNm: 0, yNm: 0 };
  const xMid = (bbox.minX + bbox.maxX) / 2;
  const yMid = (bbox.minY + bbox.maxY) / 2;
  return {
    xNm: Math.round(xMid / (scaleMin * cosMidLat)) * scaleMin * cosMidLat,
    yNm: Math.round(yMid / scaleMin) * scaleMin,
  };
}

export interface UpsScalePick {
  scaleMin: number;
  centerNm: { xNm: number; yNm: number };
  fits: boolean;
  cosMidLat: number;
}

/** Skala tersedia — sama dengan preset selector (opsi kecil ala ADW). */
export const UPS_SCALE_OPTIONS = UPS_SPAN_PRESETS;

/**
 * Pilih skala terkecil yang memuat bbox konten (deviasi terjauh tiap sumbu
 * dari pusat snapped ≤ faktor kertas × S). Bila tak ada yang lolos (konten
 * super besar), pakai skala terbesar dengan pusat snapped tengah bbox.
 */
export function selectSheetScale(bbox: UpsBBoxNm | null, centerLat: number): UpsScalePick {
  const cosMidLat = Math.max(0.05, Math.cos((centerLat * Math.PI) / 180));
  if (!bbox) return { scaleMin: 10, centerNm: { xNm: 0, yNm: 0 }, fits: false, cosMidLat };
  let last: UpsScalePick | null = null;
  // Iterasi dari skala TERKECIL (sistem ADW selectUpsScale) — array preset
  // tersimpan menurun (120→2), jadi urutkan dahulu.
  for (const scaleMin of [...UPS_SCALE_OPTIONS].sort((a, b) => a - b)) {
    const centerNm = snappedCenterNm(bbox, scaleMin, cosMidLat);
    const maxDevXNm = Math.max(bbox.maxX - centerNm.xNm, centerNm.xNm - bbox.minX);
    const maxDevYNm = Math.max(bbox.maxY - centerNm.yNm, centerNm.yNm - bbox.minY);
    last = { scaleMin, centerNm, fits: false, cosMidLat };
    if (
      maxDevXNm <= UPS_X_LIMIT_FACTOR * scaleMin + 1e-9 &&
      maxDevYNm <= UPS_Y_LIMIT_FACTOR * scaleMin + 1e-9
    ) {
      return { ...last, fits: true };
    }
  }
  // Tidak ada skala yang memuat (konten super besar) → skala terbesar,
  // pusat snapped tengah bbox (setara fits=false pada sistem ADW).
  const largest = Math.max(...UPS_SCALE_OPTIONS);
  return { scaleMin: largest, centerNm: snappedCenterNm(bbox, largest, cosMidLat), fits: false, cosMidLat };
}

/**
 * Kumpulkan bounding box (NM relatif pusat lembar) dari titik + ujung vektor
 * + SEMUA sudut kotak search area (rect dirotasi — sudutnya yang menentukan).
 */
export function contentBBoxNm(
  pts: Array<{ pos: { lat: number; lng: number } }>,
  segs: Array<{ from: { lat: number; lng: number }; to: { lat: number; lng: number } }>,
  searchArea: { center: { lat: number; lng: number }; lengthNm: number; widthNm: number; orientationDeg: number } | null,
  centerLat: number,
  centerLon: number,
  toUps: (pos: { lat: number; lng: number }, lat: number, lon: number) => { xNm: number; yNm: number },
): UpsBBoxNm | null {
  const xs: number[] = [];
  const ys: number[] = [];
  const add = (pos: { lat: number; lng: number }) => {
    const { xNm, yNm } = toUps(pos, centerLat, centerLon);
    xs.push(xNm);
    ys.push(yNm);
  };
  pts.forEach((p) => add(p.pos));
  segs.forEach((s) => { add(s.from); add(s.to); });
  if (searchArea) {
    const c = toUps(searchArea.center, centerLat, centerLon);
    const rad = (searchArea.orientationDeg * Math.PI) / 180;
    const hl = searchArea.lengthNm / 2;
    const hw = searchArea.widthNm / 2;
    for (const [dx, dy] of [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]] as const) {
      xs.push(c.xNm + dx * Math.cos(rad) - dy * Math.sin(rad));
      ys.push(c.yNm + dx * Math.sin(rad) + dy * Math.cos(rad));
    }
  }
  if (xs.length === 0) return null;
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

type UserPlotPoint = {
  id: string;
  label: string;
  /** Label pendek untuk ditampilkan di lembar (anti tumpang tindih); label lengkap tetap di daftar. */
  short?: string;
  desc: string;
  pos: LatLng;
  color: string;
  fill: string;
  source: string;
  leg?: { fromId: string; bearingDeg: number; distanceNm: number };
};

/** Segmen garis vektor pada lembar (koordinat geodetik, dipetakan di view). */
interface UpsVectorSeg {
  key: string;
  /** Nama pendek vektor untuk label (contoh: "SC - 50°/60 NM"). */
  name?: string;
  from: LatLng;
  to: LatLng;
  color: string;
  width: number;
  dash?: string;
  marker: string;
  halo?: boolean;
}

interface UpsSearchArea {
  center: LatLng;
  lengthNm: number;
  widthNm: number;
  orientationDeg: number;
}

interface IamsarUpsSheetProps {
  title?: string;
  lkp?: LatLng;
  datumLeft?: LatLng;
  datumRight?: LatLng;
  searchAreaCenter?: LatLng;
  searchAreaLength?: number;
  searchAreaWidth?: number;
  searchAreaOrientation?: number;
  aeroIncidentPos?: LatLng;
  aeroEndGlidePos?: LatLng;
  aeroLandingPos?: LatLng;
  aeroAircraftGlideVector?: Vector;
  aeroAircraftWindVector?: Vector;
  aeroParachuteGlideVector?: Vector;
  aeroParachuteWindVector?: Vector;
  aeroParachuteResultVector?: Vector;
  /** Info kasus (prompt §4.3.1): judul, datum no, waktu Z, environment, tipe titik awal. */
  caseInfo?: {
    caseTitle?: string;
    datumNo?: string;
    timeZ?: string;
    environment?: string;
    originType?: string;
    northRef?: string;
  };
  /** Jarak DD datum kiri–kanan (NM) — garis pengukuran divergence (§4.3.5). */
  ddNm?: number;
  /** Catatan validasi (§4.3.6): mis. domain LKP belum diputuskan. */
  validationNote?: string;
  /** Titik eksternal (mis. hasil engine Escort Sec. 19) — digabung ke lembar. */
  externalPoints?: EscortPlotPoint[];
  /** Segmen vektor eksternal (garis konstruksi/track/intercept) — digabung. */
  externalSegs?: EscortPlotSeg[];
  /** Pusat lembar eksplisit (mis. titik tengah A–B escort). */
  externalCenter?: LatLng;
  /** false = jangan gambar titik LKP default (mis. tab Escort punya titik A/B sendiri). */
  showDefaultLkp?: boolean;
  width?: number;
  height?: number;
  className?: string;
}

export default function IamsarUpsSheet({
  title = 'Universal Plotting Sheet (Scan Asli VP-OS)',
  lkp = { lat: -6.1, lng: 106.8 },
  datumLeft,
  datumRight,
  searchAreaCenter,
  searchAreaLength,
  searchAreaWidth,
  searchAreaOrientation = 0,
  aeroIncidentPos,
  aeroEndGlidePos,
  aeroLandingPos,
  aeroAircraftGlideVector,
  aeroAircraftWindVector,
  aeroParachuteGlideVector,
  aeroParachuteWindVector,
  aeroParachuteResultVector,
  caseInfo,
  ddNm,
  validationNote,
  externalPoints = [],
  externalSegs = [],
  externalCenter,
  showDefaultLkp = true,
  className = '',
}: IamsarUpsSheetProps) {
  // Pusat koordinat = titik tengah posisi yang relevan
  const centerLat = useMemo(() => {
    if (externalCenter) return externalCenter.lat;
    if (aeroIncidentPos && aeroLandingPos) {
      return (aeroIncidentPos.lat + aeroLandingPos.lat) / 2;
    }
    if (datumLeft && datumRight) {
      return (lkp.lat + datumLeft.lat + datumRight.lat) / 3;
    }
    return lkp.lat;
  }, [lkp, datumLeft, datumRight, aeroIncidentPos, aeroLandingPos, externalCenter]);

  const centerLon = useMemo(() => {
    if (externalCenter) return externalCenter.lng;
    if (aeroIncidentPos && aeroLandingPos) {
      return (aeroIncidentPos.lng + aeroLandingPos.lng) / 2;
    }
    if (datumLeft && datumRight) {
      return (lkp.lng + datumLeft.lng + datumRight.lng) / 3;
    }
    return lkp.lng;
  }, [lkp, datumLeft, datumRight, aeroIncidentPos, aeroLandingPos, externalCenter]);

  const aeroPlotPositions = useMemo(() => {
    const aircraftGlideTip = aeroIncidentPos && aeroAircraftGlideVector
      ? upsDirect(aeroIncidentPos, aeroAircraftGlideVector.dir, aeroAircraftGlideVector.mag)
      : undefined;
    const aircraftWindTip = aircraftGlideTip && aeroAircraftWindVector
      ? upsDirect(aircraftGlideTip, aeroAircraftWindVector.dir, aeroAircraftWindVector.mag)
      : undefined;
    const parachuteStart = aeroEndGlidePos ?? aeroIncidentPos;
    const parachuteGlideTip = parachuteStart && aeroParachuteGlideVector
      ? upsDirect(parachuteStart, aeroParachuteGlideVector.dir, aeroParachuteGlideVector.mag)
      : undefined;
    const parachuteWindTip = parachuteGlideTip && aeroParachuteWindVector
      ? upsDirect(parachuteGlideTip, aeroParachuteWindVector.dir, aeroParachuteWindVector.mag)
      : undefined;
    const parachuteResult = parachuteStart && aeroParachuteResultVector
      ? upsDirect(parachuteStart, aeroParachuteResultVector.dir, aeroParachuteResultVector.mag)
      : undefined;
    return { aircraftGlideTip, aircraftWindTip, parachuteGlideTip, parachuteWindTip, parachuteResult };
  }, [
    aeroIncidentPos,
    aeroEndGlidePos,
    aeroAircraftGlideVector,
    aeroAircraftWindVector,
    aeroParachuteGlideVector,
    aeroParachuteWindVector,
    aeroParachuteResultVector,
  ]);

  // Daftar titik terplot (worksheet + manual). `short` = label pendek di lembar.
  const points = useMemo(() => {
    const list: {
      id: string;
      label: string;
      short?: string;
      desc: string;
      pos: LatLng;
      color: string;
      fill: string;
    }[] = [];

    if (aeroIncidentPos) {
      list.push({ id: 'aero-inc', label: 'Incident position', short: 'Incident', desc: 'Titik awal darurat udara (aerial distress initial point)', pos: aeroIncidentPos, color: '#9333ea', fill: '#f3e8ff' });
    }
    if (aeroEndGlidePos) {
      list.push({ id: 'aero-glide', label: 'Aircraft resultant (B.12)', short: 'B.12 Aircraft', desc: 'Vector sum of aircraft glide (dg) dan wind drift (dd)', pos: aeroEndGlidePos, color: '#2563eb', fill: '#dbeafe' });
    }
    if (aeroPlotPositions.aircraftGlideTip && (aeroAircraftGlideVector?.mag ?? 0) > 0) {
      list.push({ id: 'air-glide-tip', label: 'Aircraft glide end (B.8)', short: 'B.8 Aircraft', desc: 'Posisi setelah glide vector sebelum wind drift', pos: aeroPlotPositions.aircraftGlideTip, color: '#2563eb', fill: '#dbeafe' });
    }
    if (aeroPlotPositions.aircraftWindTip && (aeroAircraftWindVector?.mag ?? 0) > 0) {
      list.push({ id: 'air-wind-tip', label: 'Aircraft drift end (B.11)', short: 'B.11 Aircraft', desc: 'Posisi setelah wind drift vector selama glide', pos: aeroPlotPositions.aircraftWindTip, color: '#f97316', fill: '#ffedd5' });
    }
    if (aeroPlotPositions.parachuteGlideTip && (aeroParachuteGlideVector?.mag ?? 0) > 0) {
      list.push({ id: 'para-glide-tip', label: 'Parachute glide end (B.8)', short: 'B.8 Parachute', desc: 'Posisi setelah parachute glide vector', pos: aeroPlotPositions.parachuteGlideTip, color: '#7c3aed', fill: '#ede9fe' });
    }
    if (aeroPlotPositions.parachuteWindTip && (aeroParachuteWindVector?.mag ?? 0) > 0) {
      list.push({ id: 'para-wind-tip', label: 'Parachute drift end (B.11)', short: 'B.11 Parachute', desc: 'Posisi setelah wind drift vector saat descent', pos: aeroPlotPositions.parachuteWindTip, color: '#0891b2', fill: '#cffafe' });
    }
    if (aeroPlotPositions.parachuteResult && aeroParachuteResultVector) {
      list.push({ id: 'para-result', label: 'Parachute resultant (B.12)', short: 'B.12 Parachute', desc: 'Vector sum of parachute glide dan wind drift', pos: aeroPlotPositions.parachuteResult, color: '#0f766e', fill: '#ccfbf1' });
    }
    if (aeroLandingPos) {
      list.push({ id: 'aero-land', label: 'Landing position (LKP)', short: 'LKP', desc: 'Menjadi LKP operasi maritim (maritime datum)', pos: aeroLandingPos, color: '#0284c7', fill: '#e0f2fe' });
    } else if (showDefaultLkp) {
      list.push({ id: 'lkp', label: 'LKP (Last Known Position)', short: 'LKP', desc: 'Last Known Position — posisi terakhir diketahui', pos: lkp, color: '#0284c7', fill: '#e0f2fe' });
    }

    if (datumLeft) {
      list.push({ id: 'dl', label: 'Datum L (left)', short: 'Datum L', desc: 'Leeway drift — left datum', pos: datumLeft, color: '#dc2626', fill: '#fee2e2' });
    }
    if (datumRight) {
      list.push({ id: 'dr', label: 'Datum R (right)', short: 'Datum R', desc: 'Leeway drift — right datum', pos: datumRight, color: '#ea580c', fill: '#ffedd5' });
    }
    if (searchAreaCenter) {
      list.push({ id: 'sac', label: 'Search area center', short: 'SA center', desc: 'Datum pusat adjusted search area', pos: searchAreaCenter, color: '#16a34a', fill: '#dcfce7' });
    }
    // Titik eksternal (mis. escort/intercept Sec. 19) — digabung tanpa duplikasi id
    const knownIds = new Set(list.map((p) => p.id));
    for (const p of externalPoints) {
      if (knownIds.has(p.id)) continue;
      list.push({ id: p.id, label: p.label, short: p.short, desc: p.desc, pos: p.pos, color: p.color, fill: p.fill });
    }
    return list;
  }, [
    lkp, datumLeft, datumRight, searchAreaCenter, aeroIncidentPos, aeroEndGlidePos,
    aeroLandingPos, aeroPlotPositions, aeroAircraftGlideVector, aeroAircraftWindVector,
    aeroParachuteGlideVector, aeroParachuteWindVector, aeroParachuteResultVector,
    externalPoints, showDefaultLkp,
  ]);

  const [manualPoints, setManualPoints] = useState<UserPlotPoint[]>([]);
  // Kondisi bersih (permintaan operator): kotak CSP mulai dari 0/0, bukan
  // prefilled pusat Indonesia — operator mengetik sendiri titik awal plot.
  const [startLat, setStartLat] = useState(0);
  const [startLng, setStartLng] = useState(0);
  const [bearingInput, setBearingInput] = useState('0');
  const [distanceInput, setDistanceInput] = useState('0');
  const [legFromId, setLegFromId] = useState('');
  const [measureFromId, setMeasureFromId] = useState('');
  const [measureToId, setMeasureToId] = useState('');
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [measureResult, setMeasureResult] = useState<string | null>(null);
  const [plotError, setPlotError] = useState<string | null>(null);
  const displayPoints = useMemo(() => [
    ...points.map((point) => ({ ...point, source: 'Worksheet', leg: undefined as UserPlotPoint['leg'] })),
    ...manualPoints,
  ], [points, manualPoints]);

  // Jarak maksimum titik ke pusat (NM) — untuk auto-fit skala & info
  const maxDistanceNm = useMemo(() => {
    let maxD = 8;
    displayPoints.forEach((p) => {
      const { xNm, yNm } = latLonToUPS(p.pos, centerLat, centerLon);
      const d = Math.hypot(xNm, yNm);
      if (d > maxD) maxD = d;
    });
    return maxD;
  }, [displayPoints, centerLat, centerLon]);

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showCoordsBadge, setShowCoordsBadge] = useState(true);
  // PANEL PLOT mengambang (permintaan operator "UPS full container, tanpa
  // tulisan di sampingnya"): kontrol plot manual & daftar posisi menjadi
  // overlay di atas lembar — tertutup secara default.
  const [panelOpen, setPanelOpen] = useState(false);

  // Layar penuh: seluruh kartu UPS (header + lembar + panel titik) memenuhi viewport.
  const { ref: fsRef, isFullscreen, toggle: toggleFullscreen } = useFullscreen<HTMLDivElement>();
  const sheetRef = useRef<HTMLDivElement | null>(null);

  // Segmen vektor (geodetik) — dipetakan ke px oleh UpsSheetView sesuai skala
  const vectorSegs = useMemo<UpsVectorSeg[]>(() => {
    const segs: UpsVectorSeg[] = [];
    const lkpBase = aeroLandingPos ?? lkp;

    // ADW: B.8 glide, B.11 wind, B.12 resultants, dan lintasan final ke LKP
    if (aeroIncidentPos) {
      const { aircraftGlideTip, aircraftWindTip, parachuteGlideTip, parachuteWindTip, parachuteResult } = aeroPlotPositions;
      if (aircraftGlideTip && (aeroAircraftGlideVector?.mag ?? 0) > 0) {
        segs.push({ key: 'air-glide', name: 'B.8 Aircraft', from: aeroIncidentPos, to: aircraftGlideTip, color: '#2563eb', width: 5, marker: 'blue' });
      }
      if (aircraftGlideTip && aircraftWindTip && (aeroAircraftWindVector?.mag ?? 0) > 0) {
        segs.push({ key: 'air-wind', name: 'B.11 Aircraft', from: aircraftGlideTip, to: aircraftWindTip, color: '#f97316', width: 5, dash: '12 7', marker: 'wind' });
      }
      if (aeroEndGlidePos) {
        segs.push({ key: 'air-result', name: 'B.12 Aircraft', from: aeroIncidentPos, to: aeroEndGlidePos, color: '#0f766e', width: 4, dash: '4 6', marker: 'result' });
      }
      const parachuteStart = aeroEndGlidePos ?? aeroIncidentPos;
      if (parachuteStart && parachuteGlideTip && (aeroParachuteGlideVector?.mag ?? 0) > 0) {
        segs.push({ key: 'para-glide', name: 'B.8 Parachute', from: parachuteStart, to: parachuteGlideTip, color: '#7c3aed', width: 5, marker: 'para' });
      }
      const driftStart = parachuteGlideTip ?? parachuteStart;
      if (driftStart && parachuteWindTip && (aeroParachuteWindVector?.mag ?? 0) > 0) {
        segs.push({ key: 'para-wind', name: 'B.11 Parachute', from: driftStart, to: parachuteWindTip, color: '#0284c7', width: 5, dash: '6 6', marker: 'cyan' });
      }
      if (parachuteStart && parachuteResult && aeroParachuteResultVector) {
        segs.push({ key: 'para-result', name: 'B.12 Parachute', from: parachuteStart, to: parachuteResult, color: '#0f766e', width: 4, dash: '4 6', marker: 'result' });
      }
      // Lintasan final ke LKP hanya bila berbeda dari kedua resultan (>0,05 NM)
      if (aeroLandingPos) {
        const nearResultant = (ref?: LatLng) => {
          if (!ref) return false;
          const { distanceNm } = upsInverse(aeroLandingPos, ref);
          return distanceNm <= 0.05;
        };
        const sameAsAircraft = nearResultant(aeroEndGlidePos);
        const sameAsParachute = nearResultant(parachuteResult);
        if (!sameAsAircraft && !sameAsParachute) {
          segs.push({ key: 'final-track', name: 'Final track', from: aeroIncidentPos, to: aeroLandingPos, color: '#b91c1c', width: 4, dash: '15 8', marker: 'red' });
        }
      }
    }

    // Hanyutan laut: LKP -> Datum L / Datum R + garis pengukuran DD
    if (datumLeft && lkpBase) {
      segs.push({ key: 'lkp-dl', name: 'Datum L', from: lkpBase, to: datumLeft, color: '#dc2626', width: 5, marker: 'red', halo: true });
    }
    if (datumRight && lkpBase) {
      segs.push({ key: 'lkp-dr', name: 'Datum R', from: lkpBase, to: datumRight, color: '#ea580c', width: 5, marker: 'red', halo: true });
    }
    // Garis pengukuran DD antara kedua datum (prompt §4.3.5 — marine leeway
    // divergence: kedua posisi datum dan garis pengukuran DD).
    if (datumLeft && datumRight) {
      segs.push({
        key: 'dd-line',
        name: ddNm != null ? `DD ${ddNm.toFixed(1)} NM` : 'DD',
        from: datumLeft,
        to: datumRight,
        color: '#64748b',
        width: 3,
        dash: '8 6',
        marker: 'result',
      });
    }

    // Leg manual (bearing & jarak WGS-84)
    manualPoints.forEach((point) => {
      if (!point.leg) return;
      const from = displayPoints.find((candidate) => candidate.id === point.leg?.fromId);
      if (!from) return;
      segs.push({ key: `route-${point.id}`, name: point.short ?? point.label, from: from.pos, to: point.pos, color: '#0369a1', width: 4, marker: 'cyan' });
    });

    // Segmen eksternal (mis. escort/intercept Sec. 19) — geometri IAMSAR dari engine
    for (const seg of externalSegs) {
      segs.push({
        key: `ext-${seg.key}`,
        name: seg.name,
        from: seg.from,
        to: seg.to,
        color: seg.color,
        width: seg.width ?? 4,
        dash: seg.dash,
        marker: 'cyan',
      });
    }

    return segs;
  }, [
    lkp, aeroLandingPos, aeroIncidentPos, aeroEndGlidePos, aeroPlotPositions,
    aeroAircraftGlideVector, aeroAircraftWindVector, aeroParachuteGlideVector,
    aeroParachuteWindVector, aeroParachuteResultVector, datumLeft, datumRight,
    ddNm, manualPoints, displayPoints, externalSegs,
  ]);

  const searchArea = useMemo<UpsSearchArea | null>(() => {
    if (!searchAreaCenter || !searchAreaLength || !searchAreaWidth) return null;
    return {
      center: searchAreaCenter,
      lengthNm: searchAreaLength,
      widthNm: searchAreaWidth,
      orientationDeg: searchAreaOrientation,
    };
  }, [searchAreaCenter, searchAreaLength, searchAreaWidth, searchAreaOrientation]);

  /* ==== Analisis skala dari soal kasus (auto fit pada lembar UPS) ==== */
  // Radius area pencarian dari pusat rose: jarak pusat SA + setengah diagonal rect.
  const searchRadiusNm = useMemo(() => {
    if (!searchArea) return 0;
    const c = latLonToUPS(searchArea.center, centerLat, centerLon);
    return Math.hypot(c.xNm, c.yNm) + Math.hypot(searchArea.lengthNm, searchArea.widthNm) / 2;
  }, [searchArea, centerLat, centerLon]);

  // Radius seluruh konten (termasuk titik manual) — dipakai panel info skala.
  const contentRadiusNm = useMemo(
    () => Math.max(maxDistanceNm, searchRadiusNm),
    [maxDistanceNm, searchRadiusNm],
  );

  // SALINAN SISTEM SKALA UPS ADW (selectUpsScale, upsAdw.mjs): pusat rose
  // BEBAS disnapping ke grid menit terdekat dari tengah bbox konten (bukan
  // terkunci pusat lembar — permintaan operator "ga harus dari pusat, bebas
  // dari mana saja, sesuaikan skalanya"), lalu skala TERKECIL yang memuat
  // seluruh konten di batas kertas berguna → konten mengisi lembar penuh.
  const worksheetBBox = useMemo(
    () => contentBBoxNm(points, vectorSegs, searchArea, centerLat, centerLon, latLonToUPS),
    [points, vectorSegs, searchArea, centerLat, centerLon],
  );
  // BBox penuh (termasuk titik manual) — dipakai tombol Auto & anchor aktif.
  const fullBBox = useMemo(
    () => contentBBoxNm(displayPoints, vectorSegs, searchArea, centerLat, centerLon, latLonToUPS),
    [displayPoints, vectorSegs, searchArea, centerLat, centerLon],
  );
  const scaleWork = useMemo(
    () => selectSheetScale(worksheetBBox, centerLat),
    [worksheetBBox, centerLat],
  );
  const scaleFull = useMemo(
    () => selectSheetScale(fullBBox, centerLat),
    [fullBBox, centerLat],
  );

  // Skala awal: terkecil yang memuat konten worksheet (fit kertas penuh).
  const [spanNm, setSpanNm] = useState<number>(() => scaleWork.scaleMin);

  // Skala selalu dianalisis ulang dari soal kasus saat data worksheet atau
  // ujung vektor berubah (fit penuh — titik + vektor + area pencarian).
  // PENTING: sig juga memasukkan PUSAT lembar (centerLat/centerLon) — radius
  // konten diukur dari pusat; pergeseran pusat (datum baru, LKP edit) mengubah
  // radius TANPA mengubah koordinat relatif segmen, dan dulu span jadi stale
  // (laporan operator "vektor & kotak search area masih belum auto scale").
  const worksheetFitSig = useMemo(
    () => `${centerLat.toFixed(5)},${centerLon.toFixed(5)}#${points.map((p) => `${p.id}:${p.pos.lat.toFixed(5)},${p.pos.lng.toFixed(5)}`).join('|')}#${
      searchArea
        ? `${searchArea.center.lat.toFixed(5)},${searchArea.center.lng.toFixed(5)},${searchArea.lengthNm},${searchArea.widthNm},${searchArea.orientationDeg}`
        : '-'
    }#${vectorSegs
      .map((s) => `${s.key}:${s.from.lat.toFixed(5)},${s.from.lng.toFixed(5)}>${s.to.lat.toFixed(5)},${s.to.lng.toFixed(5)}`)
      .join('|')}`,
    [centerLat, centerLon, points, searchArea, vectorSegs],
  );
  useEffect(() => {
    setSpanNm(scaleWork.scaleMin);
  }, [worksheetFitSig, scaleWork]);

  const applyAutoSpan = () => setSpanNm(scaleFull.scaleMin);
  const isAutoSpan = spanNm === scaleWork.scaleMin || spanNm === scaleFull.scaleMin;
  // Pusat rose aktif: snapped ke grid menit utk bbox penuh pada skala aktif —
  // konten selalu terpusat di lembar, apa pun sumber skala (auto/manual).
  const activeCenterNm = useMemo(
    () => snappedCenterNm(fullBBox ?? worksheetBBox, spanNm, scaleFull.cosMidLat),
    [fullBBox, worksheetBBox, spanNm, scaleFull.cosMidLat],
  );

  // Info skala aktif untuk panel samping (padanan perhitungan tick di UpsSheetView).
  const pxPerMinScreen = UPS_ROSE_R / spanNm;
  const pxPerMinLonScreen = pxPerMinScreen * Math.max(0.05, Math.cos((centerLat * Math.PI) / 180));
  const rulerMinorLat = pickTickStep(pxPerMinScreen, 13);
  const rulerMajorLat = pickMajorStep(rulerMinorLat, pxPerMinScreen, 52);
  const rulerMinorLon = pickTickStep(pxPerMinLonScreen, 13);

  // Mouse pan handlers (screen)
  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleZoom = (delta: number) => {
    setZoom((prev) => Math.min(UPS_ZOOM_MAX, Math.max(UPS_ZOOM_MIN, prev + delta)));
  };

  // Zoom roda mouse langsung di atas lembar. Listener native (bukan React
  // onWheel) karena React memasang wheel sebagai passive — preventDefault
  // akan diabaikan dan halaman ikut tergulir.
  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setZoom((prev) =>
        Math.min(UPS_ZOOM_MAX, Math.max(UPS_ZOOM_MIN, prev + (event.deltaY < 0 ? UPS_ZOOM_STEP_WHEEL : -UPS_ZOOM_STEP_WHEEL))),
      );
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const plotStart = () => {
    const point: UserPlotPoint = { id: `ups-${Date.now()}`, label: `Titik ${manualPoints.length + 1}`, desc: 'Titik awal manual', pos: { lat: startLat, lng: startLng }, color: '#b91c1c', fill: '#fee2e2', source: 'Koordinat manual' };
    setManualPoints((current) => [...current, point]); setLegFromId(point.id); setPlotError(null);
  };

  const plotLeg = () => {
    const from = displayPoints.find((point) => point.id === legFromId) ?? manualPoints.at(-1);
    const bearing = Number(bearingInput), distance = Number(distanceInput);
    if (!from || !Number.isFinite(bearing) || bearing < 0 || bearing > 360 || !Number.isFinite(distance) || distance <= 0) { setPlotError('Pilih titik asal, bearing 0–360°T, dan jarak lebih dari 0 NM.'); return; }
    try {
      const pos = upsDirect(from.pos, bearing % 360, distance);
      const point: UserPlotPoint = { id: `ups-${Date.now()}`, label: `Titik ${manualPoints.length + 1}`, desc: `Dari ${from.label} • ${String(Math.round(bearing) % 360).padStart(3, '0')}°T • ${distance} NM`, pos, color: '#0369a1', fill: '#e0f2fe', source: 'Hasil bearing dan jarak WGS-84', leg: { fromId: from.id, bearingDeg: bearing % 360, distanceNm: distance } };
      setManualPoints((current) => [...current, point]); setLegFromId(point.id); setPlotError(null);
    } catch (error) { setPlotError(error instanceof Error ? error.message : 'Gagal menghitung titik tujuan.'); }
  };

  const measurePoints = () => {
    const from = displayPoints.find((point) => point.id === measureFromId), to = displayPoints.find((point) => point.id === measureToId);
    if (!from || !to) { setMeasureResult('Pilih kedua titik.'); return; }
    const result = upsInverse(from.pos, to.pos);
    setMeasureResult(`${String(Math.round(result.bearingDeg) % 360).padStart(3, '0')}°T • ${result.distanceNm.toFixed(2)} NM`);
  };

  const printScope = usePrintScope('ups-plotter');

  return (
    <>
      <div
        ref={fsRef}
        className={`fs-target ${isFullscreen ? 'flex flex-col' : ''} ${className}`}
      >
      <Card className={`border-slate-300 shadow-sm bg-white overflow-hidden ${isFullscreen ? 'flex-1 min-h-0 py-0 gap-0' : ''}`}>
        <CardHeader className={`bg-slate-100/90 border-b border-slate-300 py-3 px-4 print:hidden ${isFullscreen ? 'hidden' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-[10px] sm:text-[10px] font-bold flex items-center gap-2 text-slate-900">
                <MapIcon className="h-4 w-4 text-sky-700" /> {title}
              </CardTitle>
              <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                Mid-Latitude: {formatDmsFull(centerLat, 'lat')} | Central Meridian: {formatDmsFull(centerLon, 'lng')}
              </p>
              {/* Info kasus (prompt §4.3.1): judul, datum no, waktu Z, environment,
                  tipe titik awal, referensi utara True North — satu blok kecil. */}
              {caseInfo && (
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-600">
                  {caseInfo.caseTitle && <span><b>Kasus:</b> {caseInfo.caseTitle}</span>}
                  {caseInfo.datumNo && <span><b>Datum No:</b> {caseInfo.datumNo}</span>}
                  {caseInfo.timeZ && <span><b>Waktu:</b> {caseInfo.timeZ}</span>}
                  {caseInfo.environment && <span><b>Environment:</b> {caseInfo.environment}</span>}
                  {caseInfo.originType && <span><b>Titik awal:</b> {caseInfo.originType}</span>}
                  <span><b>North:</b> {caseInfo.northRef ?? 'True North (°T dari worksheet)'}</span>
                </div>
              )}
              {validationNote && (
                <div className="mt-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-900">
                  {validationNote}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Skala selector + auto fit-to-paper (sistem ADW: skala terkecil
                  yang memuat konten, pusat rose bebas snapped grid menit) */}
              <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded border border-slate-300 text-[10px] shadow-2xs">
                <span className="text-slate-600 font-medium">Skala =</span>
                <select
                  value={spanNm}
                  onChange={(e) => setSpanNm(Number(e.target.value))}
                  className="font-bold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
                >
                  {UPS_SPAN_PRESETS.map((preset) => (
                    <option key={preset} value={preset}>
                      {preset}′{preset === UPS_ROSE_SPAN_MIN ? ' (skala asli lembar)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={applyAutoSpan}
                title="Skala otomatis fit-to-paper (sistem UPS ADW): skala terkecil yang memuat seluruh konten, pusat rose bebas mengikuti tengah konten"
                className={`p-1.5 rounded border text-[10px] flex items-center gap-1 transition-colors ${
                  isAutoSpan
                    ? 'bg-emerald-600 text-white border-emerald-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Auto</span>
              </button>

              {/* Toggle badges */}
              <button
                type="button"
                onClick={() => setShowCoordsBadge(!showCoordsBadge)}
                className={`p-1.5 rounded border text-[10px] flex items-center gap-1 transition-colors ${
                  showCoordsBadge
                    ? 'bg-sky-600 text-white border-sky-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Label Posisi</span>
              </button>

              {/* Zoom Controls */}
              <div className="flex items-center border border-slate-300 rounded bg-white shadow-2xs overflow-hidden">
                <button
                  type="button"
                  onClick={() => handleZoom(0.25)}
                  title="Perbesar"
                  className="p-1.5 text-slate-700 hover:bg-slate-100 border-r border-slate-200"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <span className="text-[10px] font-mono px-2 text-slate-600 font-semibold">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => handleZoom(-0.25)}
                  title="Perkecil"
                  className="p-1.5 text-slate-700 hover:bg-slate-100 border-l border-slate-200"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={resetView}
                title="Reset Tampilan"
                className="p-1.5 text-slate-700 hover:bg-slate-100 border border-slate-300 rounded bg-white shadow-2xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <FullscreenToggleButton
                isFullscreen={isFullscreen}
                onToggle={toggleFullscreen}
                label="Layar Penuh"
              />

              <SheetPrintMenu targetId="ups-plotter" docTitle="UPS VP-OS" />
            </div>
          </div>
        </CardHeader>

        <CardContent className={`flex flex-col items-center gap-0 justify-center ${isFullscreen ? 'flex-1 min-h-0 w-full p-0' : 'p-4'}`}>
          {/* Lembar UPS interaktif (screen) — saat layar penuh memenuhi viewport
              tanpa rasio terkunci; SVG viewBox (xMidYMid meet) menjaga proporsi
              lembar sehingga selalu maksimal dan tidak gepeng. */}
          <div
            ref={sheetRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            className={`screen-only relative bg-white overflow-hidden select-none cursor-grab active:cursor-grabbing flex items-center justify-center ${
              isFullscreen
                ? 'w-full h-full flex-1 min-h-0 max-w-none rounded-none'
                // FIT TO PAPER (laporan operator "belum auto scale fit"): kartu
                // preview diperbesar mengikuti lebar kolom yang tersedia —
                // lembar mengisi area pandang, bukan terkunci 620px.
                : 'rounded-xl border border-slate-400 shadow-inner w-full'
            }`}
            style={isFullscreen ? undefined : { aspectRatio: `${VB_WIDTH} / ${VB_HEIGHT}` }}
          >
            <div
              className="sheet-zoom-wrap relative w-full h-full"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
                transition: isDragging ? 'none' : 'transform 0.1s ease-out',
              }}
            >
              <UpsSheetView
                centerLat={centerLat}
                centerLon={centerLon}
                displayPoints={displayPoints}
                vectorSegs={vectorSegs}
                searchArea={searchArea}
                spanNm={spanNm}
                centerOffsetNm={activeCenterNm}
                variant="screen"
                showLabels={showCoordsBadge}
                selectedPointId={selectedPointId}
                fit="fill"
              />
            </div>

            {/* Bottom Overlay Badge on Map */}
            <div className="absolute bottom-2 left-2 bg-slate-900/85 backdrop-blur-xs text-white text-[10px] px-2.5 py-1 rounded border border-slate-700 shadow-sm flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
              <span className="font-semibold">Universal Plotting Sheet (VP-OS asli)</span>
              <span className="text-slate-400 font-mono">
                {spanNm === UPS_ROSE_SPAN_MIN ? 'skala asli 1′ = 1 NM' : `skala ${spanNm}′ (fit kertas · pusat bebas)`}
              </span>
            </div>

            {/* Kontrol zoom mengambang: zoom in/out langsung di lembar (roda mouse
                juga didukung). Saat layar penuh ditambah Reset + Keluar karena
                header toolbar disembunyikan. */}
            <div className="absolute bottom-2 right-2 print:hidden flex items-center gap-0.5 bg-white/95 border border-slate-300 rounded shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => handleZoom(UPS_ZOOM_STEP_BUTTON)}
                title="Perbesar (roda mouse ke atas di atas lembar)"
                aria-label="Perbesar lembar UPS"
                className="p-1.5 text-slate-700 hover:bg-slate-100"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <span className="text-[10px] font-mono px-1.5 text-slate-600 font-semibold select-none">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => handleZoom(-UPS_ZOOM_STEP_BUTTON)}
                title="Perkecil (roda mouse ke bawah di atas lembar)"
                aria-label="Perkecil lembar UPS"
                className="p-1.5 text-slate-700 hover:bg-slate-100"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPanelOpen((open) => !open)}
                title="Panel plot & posisi terplot (overlay di atas lembar)"
                aria-label="Buka/tutup panel plot"
                className={`p-1.5 border-l border-slate-200 ${panelOpen ? 'bg-sky-600 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
              >
                <PanelRightOpen className="h-3.5 w-3.5" />
              </button>
              {isFullscreen && (
                <>
                  <button
                    type="button"
                    onClick={resetView}
                    title="Reset zoom & geseran"
                    aria-label="Reset tampilan lembar UPS"
                    className="p-1.5 text-slate-700 hover:bg-slate-100 border-l border-slate-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    title="Keluar layar penuh (Esc)"
                    aria-label="Keluar layar penuh"
                    className="p-1.5 text-slate-700 hover:bg-slate-100 border-l border-slate-200 flex items-center gap-1 text-[10px] font-semibold"
                  >
                    <Minimize2 className="h-3.5 w-3.5" /> Keluar
                  </button>
                </>
              )}
            </div>
          {/* PANEL PLOT mengambang (permintaan operator "semua tampilan UPS
              full container, jangan sampai ada tulisan/text lain di sampingnya"):
              seluruh kontrol plot manual, daftar posisi terplot, dan petunjuk
              pindah ke overlay DI ATAS lembar — bisa dibuka/tutup; tertutup
              secara default sehingga lembar UPS tampil penuh bersih. */}
          {panelOpen && (
          <div
            className="screen-only print:hidden absolute inset-y-2 right-2 z-20 w-[330px] max-w-[88%] overflow-y-auto bg-white/97 rounded-lg border border-slate-300 shadow-xl p-2.5 pr-8 space-y-3"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              title="Tutup panel plot (lembar UPS penuh)"
              aria-label="Tutup panel plot"
              className="absolute right-1.5 top-1.5 z-10 p-1.5 rounded bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 shadow-2xs"
            >
              <X className="h-3.5 w-3.5" />
            </button>
            <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-3">
              <h4 className="text-[10px] font-bold text-slate-800 uppercase tracking-wider">Plot titik dan rute UPS</h4>
              <div className="rounded border border-slate-200 bg-slate-50 p-2">
                <div className="flex justify-between text-[10px] text-slate-600">
                  <span>Skala aktif: radius rose {spanNm}′ = {spanNm} NM</span>
                  <span className={isAutoSpan ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>
                    {isAutoSpan ? 'auto · dari kasus' : 'manual'}
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] leading-snug text-slate-500">
                  Analisis soal kasus: konten terjauh <strong>{contentRadiusNm.toFixed(1)} NM</strong> → skala {spanNm}′
                  (fit-to-paper sistem ADW — skala terkecil yang memuat konten, pusat rose bebas snapped grid menit). Tick kecil: lintang
                  {' '}{rulerMinorLat}′ / bujur {rulerMinorLon}′ · label tiap {rulerMajorLat}′.
                </p>
                <svg
                  viewBox="0 0 240 24"
                  className="mt-1 h-6 w-full"
                  role="img"
                  aria-label={`Ruler skala aktif: tick minor tiap ${rulerMinorLat} menit busur, label tiap ${rulerMajorLat} menit`}
                >
                  <line x1="4" y1="19" x2="236" y2="19" stroke="#334155" strokeWidth="1" />
                  {Array.from({ length: (rulerMajorLat / rulerMinorLat) * 2 + 1 }, (_, index) => {
                    const major = index % (rulerMajorLat / rulerMinorLat) === 0;
                    const x = 4 + index * (232 / ((rulerMajorLat / rulerMinorLat) * 2));
                    return <line key={index} x1={x} y1={major ? 3 : 12} x2={x} y2="20" stroke={major ? '#9d174d' : '#d946ef'} strokeWidth={major ? 1.5 : 0.75} />;
                  })}
                  {[0, 1, 2].map((j) => (
                    <text
                      key={`lbl-${j}`}
                      x={j === 0 ? 4 : j === 2 ? 236 : 120}
                      y="11"
                      fontSize="7"
                      textAnchor={j === 0 ? 'start' : j === 2 ? 'end' : 'middle'}
                      fill="#9d174d"
                      fontWeight="bold"
                    >
                      {j * rulerMajorLat}′
                    </text>
                  ))}
                </svg>
              </div>
              <div className="grid grid-cols-1 gap-2">
                <CoordinateFieldPopup
                  axis="lat"
                  value={startLat}
                  onChange={setStartLat}
                  label="Titik awal manual UPS — Latitude"
                  aria-label="Koordinat lintang titik awal"
                />
                <CoordinateFieldPopup
                  axis="lng"
                  value={startLng}
                  onChange={setStartLng}
                  label="Titik awal manual UPS — Longitude"
                  aria-label="Koordinat bujur titik awal"
                />
              </div>
              <button type="button" onClick={plotStart} className="w-full rounded bg-red-700 px-2 py-1.5 text-[10px] font-semibold text-white hover:bg-red-800">Plot Titik Awal</button>
              <label className="block text-[10px] text-slate-600">Titik asal leg
                <select value={legFromId} onChange={(event) => setLegFromId(event.target.value)} className="mt-1 w-full rounded border border-slate-300 bg-white p-1.5 text-[10px]">
                  <option value="">Pilih titik asal</option>{displayPoints.map((point) => <option key={point.id} value={point.id}>{point.label}</option>)}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[10px] text-slate-600">Bearing °T<input type="number" min="0" max="360" value={bearingInput} onChange={(event) => setBearingInput(event.target.value)} className="mt-1 w-full rounded border border-slate-300 p-1.5 text-[10px]" /></label>
                <label className="text-[10px] text-slate-600">Jarak NM<input type="number" min="0" step="0.1" value={distanceInput} onChange={(event) => setDistanceInput(event.target.value)} className="mt-1 w-full rounded border border-slate-300 p-1.5 text-[10px]" /></label>
              </div>
              <button type="button" onClick={plotLeg} className="w-full rounded bg-sky-700 px-2 py-1.5 text-[10px] font-semibold text-white hover:bg-sky-800">Plot Leg / Titik Tujuan</button>
              {plotError && <p role="alert" className="text-[10px] text-red-700">{plotError}</p>}
              <div className="grid grid-cols-2 gap-2">
                <select aria-label="Titik awal pengukuran" value={measureFromId} onChange={(event) => setMeasureFromId(event.target.value)} className="rounded border border-slate-300 p-1.5 text-[10px]"><option value="">Dari titik</option>{displayPoints.map((point) => <option key={point.id} value={point.id}>{point.label}</option>)}</select>
                <select aria-label="Titik akhir pengukuran" value={measureToId} onChange={(event) => setMeasureToId(event.target.value)} className="rounded border border-slate-300 p-1.5 text-[10px]"><option value="">Ke titik</option>{displayPoints.map((point) => <option key={point.id} value={point.id}>{point.label}</option>)}</select>
              </div>
              <button type="button" onClick={measurePoints} className="w-full rounded border border-slate-300 bg-slate-50 px-2 py-1.5 text-[10px] font-medium text-slate-700">Ukur bearing dan jarak WGS-84</button>
              {measureResult && <p className="text-center font-mono text-[10px] text-slate-800">{measureResult}</p>}
              <button type="button" disabled={!manualPoints.length} onClick={() => { if (window.confirm('Hapus semua titik dan leg manual UPS?')) setManualPoints([]); }} className="w-full rounded border border-slate-300 px-2 py-1 text-[10px] text-slate-600 disabled:opacity-40">Bersihkan plot manual</button>
              <p className="text-[10px] leading-relaxed text-amber-800">
                Koordinat dihitung pada elipsoid WGS-84. Kalibrasi lembar (pusat rose, radius 60′,
                pitch 1′ = 1 NM) diukur langsung dari scan asli VP-OS sehingga jarak terplot sesuai
                skala cetak lembar.
              </p>
            </div>
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <h4 className="text-[10px] font-bold text-slate-800 uppercase tracking-wider mb-2.5 flex items-center justify-between">
                <span>Posisi Terplot di UPS</span>
                <span className="text-[10px] font-normal text-slate-500 font-mono">
                  {displayPoints.length} Titik
                </span>
              </h4>

              <div className="space-y-2">
                {displayPoints.map((p) => {
                  const { xNm, yNm } = latLonToUPS(p.pos, centerLat, centerLon);
                  const distNm = Math.hypot(xNm, yNm);
                  return (
                    <div
                      key={p.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedPointId(p.id)}
                      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelectedPointId(p.id); }}
                      className={`p-2 rounded bg-white border shadow-2xs text-[10px] cursor-pointer ${selectedPointId === p.id ? 'border-amber-400 ring-1 ring-amber-300' : 'border-slate-200'}`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3.5 h-3.5 rounded-full inline-block shrink-0 shadow-xs border border-white"
                          style={{ backgroundColor: p.color }}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-slate-900 truncate">{p.label}</div>
                          <div className="text-[10px] text-slate-500">{p.desc}</div>
                        </div>
                      </div>
                      <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex items-center justify-between font-mono text-[10px] text-slate-700">
                        <span>{formatDmsFull(p.pos.lat, 'lat')}</span>
                        <span>{formatDmsFull(p.pos.lng, 'lng')}</span>
                      </div>
                      {distNm > 0 && (
                        <div className="mt-0.5 text-right font-mono text-[10px] text-slate-400">
                          Jarak ke Pusat: {distNm.toFixed(1)} NM
                        </div>
                      )}
                      {p.source && <div className="mt-1 text-[10px] text-slate-500">Sumber: {p.source}</div>}
                      {p.leg && <div className="mt-1 text-[10px] text-slate-600">Leg {String(Math.round(p.leg.bearingDeg) % 360).padStart(3, '0')}°T / {p.leg.distanceNm} NM</div>}
                      {manualPoints.some((item) => item.id === p.id) && <button type="button" onClick={() => { if (window.confirm(`Hapus ${p.label} beserta leg terkait?`)) setManualPoints((current) => current.filter((item) => item.id !== p.id && item.leg?.fromId !== p.id)); }} className="mt-1 text-[10px] text-red-700 underline">Hapus titik</button>}
                    </div>
                  );
                })}
              </div>
              {selectedPointId && (() => {
                const selected = displayPoints.find((point) => point.id === selectedPointId);
                if (!selected) return null;
                return <div className="mt-2 rounded border border-amber-200 bg-amber-50 p-2 text-[10px] text-slate-700"><strong>{selected.label}</strong><div>{formatDmsPair(selected.pos.lat, selected.pos.lng)}</div><div>Sumber: {selected.source ?? 'Worksheet'}</div>{selected.leg && <div>Leg dari {displayPoints.find((point) => point.id === selected.leg?.fromId)?.label}: {String(Math.round(selected.leg.bearingDeg) % 360).padStart(3, '0')}°T / {selected.leg.distanceNm} NM</div>}</div>;
              })()}
              {aeroIncidentPos && (
                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-slate-200 pt-2 text-[10px] text-slate-700">
                  <div className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-blue-600" /> Aircraft glide (B.8)</div>
                  <div className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-orange-500" /> Wind drift (B.11)</div>
                  <div className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dotted border-teal-700" /> Resultant (B.12)</div>
                  <div className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-violet-600" /> Parachute glide (B.8)</div>
                  <div className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-cyan-600" /> Parachute wind drift (B.11)</div>
                  <div className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-red-700" /> Resultant total (B.14, jika berbeda)</div>
                </div>
              )}
            </div>

            {/* Instructions */}
            <div className="text-[10px] text-slate-600 leading-relaxed bg-sky-50/70 p-3 rounded-lg border border-sky-200">
              <div className="flex items-center gap-1.5 font-bold text-sky-900 mb-1">
                <Info className="h-3.5 w-3.5 text-sky-700" />
                <span>Petunjuk Template Universal Plotting Sheet:</span>
              </div>
              <ul className="list-disc list-inside space-y-1 text-slate-700">
                <li>Scan asli lembar <strong>VP-OS (Celestaire Universal Plotting Sheet)</strong> — landscape, 300 DPI.</li>
                <li>Skala asli lembar: <strong>1 tick = 1′ = 1 NM</strong>; tombol <strong>Auto</strong> = fit-to-paper sistem UPS ADW — skala terkecil yang memuat seluruh konten dengan pusat rose BEBAS (disnapping ke grid menit terdekat dari tengah konten), sehingga gambar mengisi lembar penuh. Tick skala adaptif warna <strong>magenta</strong>: lintang di tepi kiri/kanan lembar, bujur di sepanjang paralel — spacing menyesuaikan skala aktif; fan <strong>Longitude Scale</strong> asli tetap tersedia untuk pembanding.</li>
                <li>Hasil Aeronautical Drift (Glide & Parachute) memplot lintasan ke <strong>LKP</strong>; dari LKP lanjut ke <strong>Datum Left & Right</strong>.</li>
                <li><strong>Drag/geser</strong> untuk memindah lembar, <strong>zoom</strong> untuk detail kompas, <strong>Cetak lembar</strong> untuk PDF vektor A3/A4.</li>
              </ul>
            </div>
          </div>
          )}
          </div>

          {/* Blok cetak fluid (Ctrl+P bawaan): HANYA lembar UPS penuh —
              tanpa header/tulisan lain (permintaan operator "full container,
              tanpa tulisan di sampingnya"); skala = span aktif (auto fit). */}
          <div className="print-only print-companion-page w-full">
            <UpsSheetView
              centerLat={centerLat}
              centerLon={centerLon}
              displayPoints={displayPoints}
              vectorSegs={vectorSegs}
              searchArea={searchArea}
              spanNm={spanNm}
              centerOffsetNm={activeCenterNm}
              variant="print"
              showLabels
              fit="auto"
            />
          </div>
        </CardContent>
      </Card>
      </div>

      {/* Print Mode terpisah (menu Cetak lembar): portal blok cetak ke <body> */}
      {printScope && createPortal(
        <UpsPrintPortalBlock
          paper={printScope.paper}
          title={title}
          centerLat={centerLat}
          centerLon={centerLon}
          displayPoints={displayPoints}
          vectorSegs={vectorSegs}
          searchArea={searchArea}
          maxDistanceNm={maxDistanceNm}
          spanNm={spanNm}
          centerOffsetNm={activeCenterNm}
        />,
        document.body,
      )}
    </>
  );
}

/* ==========================================================================
   UpsSheetView — lembar UPS (scan asli + overlay SVG vektor).
   variant 'screen': tampilan interaktif; variant 'print': selalu skala asli
   lembar (radius rose 60' = 1 tick = 1 NM) dengan ukuran label dicetak besar.
   ========================================================================== */

interface UpsSheetViewProps {
  centerLat: number;
  centerLon: number;
  displayPoints: UserPlotPoint[];
  vectorSegs: UpsVectorSeg[];
  searchArea: UpsSearchArea | null;
  spanNm: number;
  variant: 'screen' | 'print';
  showLabels: boolean;
  selectedPointId?: string | null;
  /** fill: isi kotak (aspek sama); height: tinggi penuh lebar otomatis; auto: lebar penuh tinggi otomatis; explicit: ukuran mm eksplisit */
  fit: 'fill' | 'height' | 'auto' | 'explicit';
  /** Ukuran eksplisit (mm) saat fit='explicit' — anti-quirk sizing svg. */
  explicitSizeMm?: { width: number; height: number };
  /** Pusat rose BEBAS (sistem ADW): offset pusat lembar dalam NM relatif
   *  (centerLat, centerLon) — hasil snappedCenterNm. Kosong = pusat lembar. */
  centerOffsetNm?: { xNm: number; yNm: number } | null;
}

/** View SVG murni (tanpa efek) — export untuk test rendering auto-fit/label. */
export function UpsSheetView({
  centerLat,
  centerLon,
  displayPoints,
  vectorSegs,
  searchArea,
  variant,
  showLabels,
  selectedPointId = null,
  fit,
  explicitSizeMm,
  spanNm,
  centerOffsetNm,
}: UpsSheetViewProps) {
  const isPrint = variant === 'print';
  // AUTO SCALE FIT-TO-PAPER (salinan sistem UPS ADW): skala terkecil yang
  // memuat seluruh konten di batas kertas berguna, dengan pusat rose BEBAS
  // (centerOffsetNm — snapped grid menit dari tengah bbox konten). Konten
  // mengisi lembar penuh di layar DAN di kertas; tick skala adaptif magenta
  // tetap terbaca pada skala aktif (fan Longitude Scale asli = pembanding).
  const effectiveSpan = spanNm;
  const pxPerNm = UPS_ROSE_R / effectiveSpan; // 1 NM = 1 menit busur
  const k = isPrint ? 2 : 1; // pengali ketebalan/ukuran untuk cetak
  const offXNm = centerOffsetNm?.xNm ?? 0;
  const offYNm = centerOffsetNm?.yNm ?? 0;

  const toPx = (pos: LatLng) => {
    const { xNm, yNm } = latLonToUPS(pos, centerLat, centerLon);
    return {
      x: UPS_CX + (xNm - offXNm) * pxPerNm,
      y: UPS_CY - (yNm - offYNm) * pxPerNm,
      xNm,
      yNm,
    };
  };

  const pointPixels = displayPoints.map((p) => ({ ...p, ...toPx(p.pos) }));

  // ---- Penempatan badge titik anti-tumpuk (laporan operator "label masih
  // berantakan" — beberapa titik berdekatan di tengah lembar membuat badge
  // Incident/LKP/Datum bertumpuk): badge disusun vertikal — offset 0 lalu
  // bergantian ±1 langkah, ±2 langkah … diambil kandidat pertama yang kotaknya
  // bebas tabrakan terhadap badge yang sudah ditempatkan. Hasil dipakai juga
  // sebagai obstacle statis untuk label vektor agar tidak saling menutup.
  const badgeText = (p: { short?: string; label: string }) => p.short ?? p.label;
  const BADGE_H = isPrint ? 44 * 1.3 : 64;
  const badgeW = (text: string) => (isPrint ? text.length * 44 * 0.62 + 16 : Math.max(140, text.length * 30 + 44));
  const badgeStepY = isPrint ? 60 : 72;
  const badgeCenterY = (p: { x: number; y: number }, dy: number) =>
    isPrint ? p.y - 26 - BADGE_H * 0.35 + dy : p.y - 18 - 74 + BADGE_H / 2 + dy;
  const placedBadgeBoxes: { x: number; y: number; w: number; h: number }[] = [];
  const badgeDy = new Map<string, number>();
  [...pointPixels]
    .sort((a, b) => a.x - b.x || a.y - b.y)
    .forEach((p) => {
      const w = badgeW(badgeText(p));
      let chosen = 0;
      outer: for (let i = 0; i < 6; i++) {
        for (const s of (i === 0 ? [0] : [i, -i])) {
          const dy = s * badgeStepY;
          const box = { x: p.x, y: badgeCenterY(p, dy), w, h: BADGE_H };
          const collides = placedBadgeBoxes.some((b) =>
            Math.abs(b.x - box.x) < (b.w + box.w) / 2 && Math.abs(b.y - box.y) < (b.h + box.h) / 2);
          if (!collides) { chosen = dy; break outer; }
        }
      }
      badgeDy.set(p.id, chosen);
      placedBadgeBoxes.push({ x: p.x, y: badgeCenterY(p, chosen), w, h: BADGE_H });
    });

  // ---- Label vektor: rotasi mengikuti arah segmen, hindari tabrakan ----
  // Format: "Nama - arah/jarak" (contoh "Datum L - 50°/12.3 NM"), font proporsional
  // agar tidak tumpang tindih; segmen pendek digeser ke samping garisnya.
  const segLabelFont = isPrint ? 40 : 38;
  const segPixels = vectorSegs.map((seg) => ({
    seg,
    a: toPx(seg.from),
    b: toPx(seg.to),
    inv: upsInverse(seg.from, seg.to),
  }));
  const segPlacements: Map<string, LabelPlacement> = new Map();
  const segLabelText: Map<string, string> = new Map();
  if (segPixels.length > 0) {
    // Nama vektor yang sama dengan badge titik TIDAK diulang di label vektor
    // (laporan operator "label vektornya masih berantakan"): badge "Datum R"
    // sudah ada di ujung vektor, label sepanjang garis cukup "299°/12.2 NM"
    // — kotak label jadi ramping dan jarang bertabrakan dengan badge.
    const badgeTexts = new Set(
      pointPixels.map((p) => (p.short ?? p.label).trim().toLowerCase()),
    );
    const items = segPixels.map(({ seg, a, b, inv }) => {
      const dupName = seg.name ? badgeTexts.has(seg.name.trim().toLowerCase()) : false;
      const text = `${seg.name && !dupName ? `${seg.name} - ` : ''}${Math.round(inv.bearingDeg) % 360}°/${inv.distanceNm.toFixed(1)} NM`;
      segLabelText.set(seg.key, splitLabelLines(text).join('\n'));
      // Dua baris bila panjang (mis. "B.11 Aircraft - 130°/5.0 NM") — kotak
      // label lebih ramping, tidak menutupi vektor lain (laporan operator
      // "label vektor masih berantakan").
      return {
        id: seg.key,
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        label: text,
        lines: splitLabelLines(text),
      };
    });
    const obstacleSegments = segPixels.map(({ seg, a, b }) => ({
      id: seg.key,
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
    }));
    // Kotak tetap: badge titik SUDAH ditempatkan anti-tumpuk (badgeDy) —
    // label vektor wajib menghindari kotak hasil penempatan final.
    const staticObstacles: BoxObstacle[] = pointPixels.map((p) => {
      const shortLabel = p.short ?? p.label;
      const dy = badgeDy.get(p.id) ?? 0;
      if (isPrint) {
        // Cetak: teks halo horizontal, baseline di (p.x, p.y - 26)
        const w = shortLabel.length * 44 * 0.62 + 16;
        return { id: `pt-${p.id}`, x: p.x, y: p.y - 26 + dy - 44 * 0.35, w, h: 44 * 1.3 };
      }
      // Layar: badge di atas pin — translate(p.x, p.y-18+dy), rect y=-74..-10
      const w = Math.max(140, shortLabel.length * 30 + 44);
      return { id: `pt-${p.id}`, x: p.x, y: p.y - 58 + dy, w, h: 64 };
    });
    for (const pl of placeAlongLineLabels(items, {
      fontSize: segLabelFont,
      minPad: 10,
      obstacleSegments,
      staticObstacles,
      sceneCenter: { x: UPS_CX, y: UPS_CY },
    })) {
      segPlacements.set(pl.id, pl);
    }
  }

  const searchBox = useMemo(() => {
    if (!searchArea) return null;
    const c = toPx(searchArea.center);
    return {
      ...c,
      halfL: (searchArea.lengthNm / 2) * pxPerNm,
      halfW: (searchArea.widthNm / 2) * pxPerNm,
      angle: searchArea.orientationDeg,
    };
  }, [searchArea, pxPerNm, centerLat, centerLon, toPx]);

  const svgStyle = fit === 'fill'
    ? { width: '100%', height: '100%' }
    : fit === 'explicit'
      ? { width: `${explicitSizeMm?.width ?? 100}mm`, height: `${explicitSizeMm?.height ?? 100}mm` }
      : fit === 'height'
        ? { height: '100%', width: 'auto' }
        : { width: '100%', height: 'auto' };

  /* ---- Tick skala adaptif (magenta): garis kecil-kecil lintang & bujur sesuai skala aktif ----
     Lintang: kolom tick di tepi kiri & kanan lembar (bukan hanya tengah). Bujur: tick di
     sepanjang kelima paralel. Spacing dihitung dari effectiveSpan sehingga selalu cocok
     dengan skala yang dipakai menggambar (hasil analisis soal kasus). */
  const SCALE_TICK = '#be185d';
  const SCALE_LABEL = '#9d174d';
  const SCALE_LABEL_FONT = 36;
  const pxPerMinLat = pxPerNm; // 1' lintang = 1 NM
  const pxPerMinLon = pxPerNm * Math.max(0.05, Math.cos((centerLat * Math.PI) / 180));
  const tickGap = isPrint ? 12 : 13;
  const latMinor = pickTickStep(pxPerMinLat, tickGap);
  const latMajor = pickMajorStep(latMinor, pxPerMinLat, tickGap * 4);
  const lonMinor = pickTickStep(pxPerMinLon, tickGap);
  // Label bujur berjajar horizontal: jarak antarlabel ≥ lebar teks terpanjang (digit terjauh + tanda menit).
  const lonLabelGap = SCALE_LABEL_FONT * 0.62 * (String(Math.round(Math.min(UPS_CX - 90, VB_WIDTH - 90 - UPS_CX) / pxPerMinLon)).length + 1) + 16;
  const lonMajor = pickMajorStep(lonMinor, pxPerMinLon, Math.max(tickGap * 4, lonLabelGap));

  // Lima paralel printed scan (jarak 900 px = 60' skala asli) — dipakai sebagai baris tick bujur.
  const PARALLEL_YS = [UPS_CY - 1800, UPS_CY - 900, UPS_CY, UPS_CY + 900, UPS_CY + 1800];
  const latHalfMin = Math.floor(1800 / pxPerMinLat / latMinor) * latMinor;
  const lonHalfMin = Math.floor(Math.min(UPS_CX - 90, VB_WIDTH - 90 - UPS_CX) / pxPerMinLon / lonMinor) * lonMinor;

  const latTicks: { y: number; min: number; major: boolean }[] = [];
  for (let m = -latHalfMin; m <= latHalfMin; m += latMinor) {
    latTicks.push({ y: UPS_CY - m * pxPerMinLat, min: m, major: m % latMajor === 0 });
  }
  const lonTicks: { x: number; min: number; major: boolean }[] = [];
  for (let m = -lonHalfMin; m <= lonHalfMin; m += lonMinor) {
    lonTicks.push({ x: UPS_CX + m * pxPerMinLon, min: m, major: m % lonMajor === 0 });
  }
  // Zona fan Longitude Scale & barcode scan — tick/label tidak digambar di atasnya.
  const inFanBox = (x: number, y: number) => x > 2850 && y > 2740;
  const inBarcodeBox = (y: number) => y > 3180 && y < 3560;
  const LAT_COLS = [
    { key: 'lat-l', x: 72, labelX: 108, anchor: 'start' as const, skipLabel: inBarcodeBox },
    { key: 'lat-r', x: VB_WIDTH - 72, labelX: VB_WIDTH - 108, anchor: 'end' as const, skipLabel: (y: number) => y > 2740 },
  ];

  return (
    <svg
      viewBox={`0 0 ${VB_WIDTH} ${VB_HEIGHT}`}
      preserveAspectRatio="xMidYMid meet"
      style={svgStyle}
      className={fit === 'fill' ? 'absolute inset-0 pointer-events-none' : 'block'}
      role="img"
      aria-label="Universal Plotting Sheet VP-OS asli dengan vektor hasil worksheet"
    >
      <defs>
        <filter id={`ups-glow-${variant}`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1" stdDeviation="3" floodColor="#000000" floodOpacity="0.35" />
        </filter>
        {[
          ['blue', '#2563eb'],
          ['cyan', '#0284c7'],
          ['red', '#dc2626'],
          ['wind', '#f97316'],
          ['para', '#7c3aed'],
          ['result', '#0f766e'],
        ].map(([id, color]) => (
          <marker
            key={id}
            id={`ups-arrow-${id}-${variant}`}
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth={isPrint ? 8 : 6}
            markerHeight={isPrint ? 8 : 6}
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill={color} />
          </marker>
        ))}
      </defs>

      {/* Scan asli VP-OS: versi layar & versi cetak (native 300 DPI, tanpa filter) */}
      <image
        href={TEMPLATE_SCREEN}
        className="sheet-img-screen"
        x="0"
        y="0"
        width={VB_WIDTH}
        height={VB_HEIGHT}
        preserveAspectRatio="none"
      />
      <image
        href={TEMPLATE_PRINT}
        className="sheet-img-print"
        x="0"
        y="0"
        width={VB_WIDTH}
        height={VB_HEIGHT}
        preserveAspectRatio="none"
      />

      {/* ===== Tick skala adaptif (magenta) — mengikuti skala aktif, bukan skala cetak asli ===== */}
      <g aria-hidden="true">
        {/* Skala lintang: kolom tick di tepi kiri & kanan lembar */}
        {LAT_COLS.map((col) => (
          <g key={col.key}>
            <line x1={col.x} y1={PARALLEL_YS[0]} x2={col.x} y2={PARALLEL_YS[4]} stroke={SCALE_TICK} strokeWidth={1.4 * k} opacity={0.45} />
            {latTicks.map((t) => (
              <line
                key={`${col.key}-t${t.min}`}
                x1={col.x - (t.major ? 24 : 13) * k}
                y1={t.y}
                x2={col.x + (t.major ? 24 : 13) * k}
                y2={t.y}
                stroke={SCALE_TICK}
                strokeWidth={t.major ? 3.2 * k : 2.2 * k}
                opacity={t.major ? 0.95 : 0.6}
              />
            ))}
            {latTicks.filter((t) => t.major && !col.skipLabel(t.y)).map((t) => (
              <text
                key={`${col.key}-l${t.min}`}
                x={col.labelX}
                y={t.y + 10}
                textAnchor={col.anchor}
                fontSize={SCALE_LABEL_FONT}
                fontWeight="bold"
                fill={SCALE_LABEL}
                stroke="#ffffff"
                strokeWidth={7}
                paintOrder="stroke"
                style={{ paintOrder: 'stroke' }}
              >
                {`${Math.abs(t.min)}′`}
              </text>
            ))}
          </g>
        ))}
        {/* Skala bujur: tick di sepanjang kelima paralel */}
        {PARALLEL_YS.map((py) => (
          <g key={`lon-${py}`}>
            {lonTicks.filter((t) => !inFanBox(t.x, py)).map((t) => (
              <line
                key={`lon-${py}-t${t.min}`}
                x1={t.x}
                y1={py - (t.major ? 20 : 11) * k}
                x2={t.x}
                y2={py + (t.major ? 20 : 11) * k}
                stroke={SCALE_TICK}
                strokeWidth={t.major ? 3.2 * k : 2.2 * k}
                opacity={t.major ? 0.95 : 0.6}
              />
            ))}
          </g>
        ))}
        {/* Label menit bujur — hanya pada paralel tengah agar lembar tetap bersih */}
        {lonTicks.filter((t) => t.major && !inFanBox(t.x, UPS_CY)).map((t) => (
          <text
            key={`lon-l${t.min}`}
            x={t.x}
            y={UPS_CY + 50}
            textAnchor="middle"
            fontSize={SCALE_LABEL_FONT}
            fontWeight="bold"
            fill={SCALE_LABEL}
            stroke="#ffffff"
            strokeWidth={7}
            paintOrder="stroke"
            style={{ paintOrder: 'stroke' }}
          >
            {`${Math.abs(t.min)}′`}
          </text>
        ))}
        {/* GARIS BUJUR (meridian) + ANGKA SKALA ABSOLUT (laporan operator:
            "garis bujurnya belum tergambarkan beserta angka skalanya"): garis
            vertikal pada setiap tick bujur MAJOR, membentang antara paralel
            atas dan bawah lembar — konvensi lembar VP-OS (equirectangular
            mid-latitude, sama dengan latLonToUPS). Label = nilai bujur
            absolut (derajat–menit E/W) di tepi atas & bawah lembar. */}
        {lonTicks.filter((t) => t.major && !inFanBox(t.x, UPS_CY)).map((t) => {
          const lon = centerLon + t.min / 60;
          const hemi = lon >= 0 ? 'E' : 'W';
          const absDeg = Math.abs(lon);
          const deg = Math.floor(absDeg + 1e-9);
          const min = Math.round((absDeg - deg) * 60);
          const lonLabel = `${min === 60 ? deg + 1 : deg}°${min > 0 && min !== 60 ? ` ${min}′` : ''} ${hemi}`;
          return (
            <g key={`mer-${t.min}`}>
              <line
                x1={t.x}
                y1={PARALLEL_YS[0]}
                x2={t.x}
                y2={PARALLEL_YS[4]}
                stroke={SCALE_TICK}
                strokeWidth={2.4 * k}
                opacity={0.5}
              />
              <text
                x={t.x}
                y={PARALLEL_YS[0] - 26}
                textAnchor="middle"
                fontSize={SCALE_LABEL_FONT}
                fontWeight="bold"
                fill={SCALE_LABEL}
                stroke="#ffffff"
                strokeWidth={7}
                paintOrder="stroke"
                style={{ paintOrder: 'stroke' }}
              >
                {lonLabel}
              </text>
              {!inBarcodeBox(PARALLEL_YS[4] + 58) && (
                <text
                  x={t.x}
                  y={PARALLEL_YS[4] + 58}
                  textAnchor="middle"
                  fontSize={SCALE_LABEL_FONT}
                  fontWeight="bold"
                  fill={SCALE_LABEL}
                  stroke="#ffffff"
                  strokeWidth={7}
                  paintOrder="stroke"
                  style={{ paintOrder: 'stroke' }}
                >
                  {lonLabel}
                </text>
              )}
            </g>
          );
        })}
        {/* Garis LATITUDE horizontal tiap tick (laporan operator "garis
            lintangnya masih kurang, supaya membentuk grid/karvak persegi" —
            konvensi UPS IAMSAR: paralel digambar tiap interval menit yang
            SAMA dengan skala bujur sehingga grid persegi). Minor = tipis
            tiap latMinor, major = tebal; label tetap di kolom tepi
            kiri/kanan (LAT_COLS) — tidak digambar di atas fan/barcode. */}
        {latTicks
          .filter((t) => t.y > PARALLEL_YS[0] && t.y < PARALLEL_YS[4] && !inBarcodeBox(t.y))
          .map((t) => (
            <line
              key={`par-${t.min}`}
              x1={90}
              y1={t.y}
              x2={VB_WIDTH - 90}
              y2={t.y}
              stroke={SCALE_TICK}
              strokeWidth={(t.major ? 2.4 : 1.2) * k}
              opacity={t.major ? 0.5 : 0.28}
            />
          ))}
      </g>

      {/* Segmen vektor — tanpa filter saat cetak agar tetap murni vektor di PDF */}
      <g filter={isPrint ? undefined : `url(#ups-glow-${variant})`}>
        {segPixels.map(({ seg, a, b }) => (
          <g key={seg.key}>
            {seg.halo && (
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ffffff" strokeWidth={seg.width * k + 4} opacity={0.9} />
            )}
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={seg.color}
              strokeWidth={seg.width * k}
              strokeDasharray={seg.dash}
              markerEnd={`url(#ups-arrow-${seg.marker}-${variant})`}
            />
          </g>
        ))}
      </g>

      {/* Label vektor — dirotasi mengikuti arah segmen; segmen pendek digeser
          ke samping agar tidak menutupi vektor/label lain */}
      <g filter={isPrint ? undefined : `url(#ups-glow-${variant})`}>
        {segPixels.map(({ seg }) => {
          const pl = segPlacements.get(seg.key);
          if (!pl) return null;
          // Label rapih (laporan operator "label vektornya masih belum
          // rapih"): rotasi mengikuti segmen dinormalisasi ke [-90°, 90°]
          // — teks tidak pernah terbalik/menunduk; arah baca tetap konsisten
          // kiri→kanan. Penempatan anti-tumpuk tetap dari placeAlongLineLabels.
          let lblAngle = pl.angleDeg;
          if (lblAngle > 90) lblAngle -= 180;
          if (lblAngle < -90) lblAngle += 180;
          return (
            <g key={`seglbl-${seg.key}`} transform={`translate(${pl.x}, ${pl.y}) rotate(${lblAngle})`}>
              <rect
                x={-pl.widthPx / 2}
                y={-pl.heightPx / 2}
                width={pl.widthPx}
                height={pl.heightPx}
                rx={8 * k}
                fill="#0f172a"
                fillOpacity="0.85"
                stroke={seg.color}
                strokeWidth={2 * k}
              />
              <text
                x="0"
                textAnchor="middle"
                fill="#ffffff"
                fontSize={segLabelFont}
                fontWeight="bold"
              >
                {(segLabelText.get(seg.key) ?? '').split('\n').length > 1
                  // Label dua baris (splitLabelLines) — tiap baris satu tspan.
                  ? (() => {
                      const lines = segLabelText.get(seg.key)!.split('\n');
                      const lh = segLabelFont * 1.18;
                      const y0 = -((lines.length - 1) * lh) / 2 + segLabelFont * 0.36;
                      return lines.map((line, i) => (
                        <tspan key={i} x="0" y={y0 + i * lh}>{line}</tspan>
                      ));
                    })()
                  : segLabelText.get(seg.key) ?? ''}
              </text>
            </g>
          );
        })}
      </g>

      {/* Area pencarian */}
      {searchBox && (
        <g transform={`rotate(${searchBox.angle}, ${searchBox.x}, ${searchBox.y})`} filter={isPrint ? undefined : `url(#ups-glow-${variant})`}>
          <rect
            x={searchBox.x - searchBox.halfL}
            y={searchBox.y - searchBox.halfW}
            width={searchBox.halfL * 2}
            height={searchBox.halfW * 2}
            fill="#10b981"
            fillOpacity="0.12"
            stroke="#059669"
            strokeWidth={5 * k}
            strokeDasharray="16 10"
          />
          <line
            x1={searchBox.x - searchBox.halfL}
            y1={searchBox.y}
            x2={searchBox.x + searchBox.halfL}
            y2={searchBox.y}
            stroke="#059669"
            strokeWidth={2.5 * k}
            strokeDasharray="6 6"
            opacity={0.6}
          />
        </g>
      )}

      {/* Pin posisi & label */}
      {pointPixels.map((p) => (
        <g key={`pin-${p.id}`} filter={isPrint ? undefined : `url(#ups-glow-${variant})`}>
          {selectedPointId === p.id && (
            <circle cx={p.x} cy={p.y} r={15 * k} fill="none" stroke="#facc15" strokeWidth={4 * k} />
          )}
          <circle cx={p.x} cy={p.y} r={9 * k} fill={p.color} stroke="#ffffff" strokeWidth={2.5 * k} />
          <circle cx={p.x} cy={p.y} r={3 * k} fill="#ffffff" />
          {showLabels && (isPrint ? (
            // Cetak: label pendek horizontal di atas pin (terbaca normal pada lembar landscape)
            <text
              x={p.x}
              y={p.y - 26 + (badgeDy.get(p.id) ?? 0)}
              textAnchor="middle"
              fontSize={44}
              fontWeight="bold"
              fill="#0f172a"
              stroke="#ffffff"
              strokeWidth={10}
              paintOrder="stroke"
              style={{ paintOrder: 'stroke' }}
            >
              {p.short ?? p.label}
            </text>
          ) : (
            <g transform={`translate(${p.x}, ${p.y - 18 + (badgeDy.get(p.id) ?? 0)})`}>
              <rect
                x={-Math.max(140, (p.short ?? p.label).length * 30 + 44) / 2}
                y={-74}
                width={Math.max(140, (p.short ?? p.label).length * 30 + 44)}
                height={64}
                rx={10}
                fill="#0f172a"
                fillOpacity="0.9"
                stroke={p.color}
                strokeWidth="3"
              />
              <text x="0" y="-30" textAnchor="middle" fill="#ffffff" fontSize="48" fontWeight="bold">
                {p.short ?? p.label}
              </text>
            </g>
          ))}
        </g>
      ))}

      {/* Crosshair pusat rose */}
      <circle cx={UPS_CX} cy={UPS_CY} r={6 * k} fill="#dc2626" opacity={0.6} />
      <line x1={UPS_CX - 15 * k} y1={UPS_CY} x2={UPS_CX + 15 * k} y2={UPS_CY} stroke="#dc2626" strokeWidth={1.5 * k} />
      <line x1={UPS_CX} y1={UPS_CY - 15 * k} x2={UPS_CX} y2={UPS_CY + 15 * k} stroke="#dc2626" strokeWidth={1.5 * k} />
    </svg>
  );
}

/* ==========================================================================
   Header & blok cetak UPS
   ========================================================================== */

interface UpsPrintPortalProps {
  paper: 'a3' | 'a4';
  title: string;
  centerLat: number;
  centerLon: number;
  displayPoints: UserPlotPoint[];
  vectorSegs: UpsVectorSeg[];
  searchArea: UpsSearchArea | null;
  maxDistanceNm: number;
  /** Skala aktif (auto skala kasus) — vektor fit-to-paper. */
  spanNm: number;
  /** Pusat rose bebas (sistem ADW) — offset NM relatif pusat geodetik. */
  centerOffsetNm?: { xNm: number; yNm: number } | null;
}

function UpsPrintPortalBlock({
  paper,
  centerLat,
  centerLon,
  displayPoints,
  vectorSegs,
  searchArea,
  spanNm,
  centerOffsetNm,
}: UpsPrintPortalProps) {
  const [wmm, hmm] = paperContentMm(paper);
  // Cetak HANYA satu lembar UPS penuh (permintaan pengguna): tanpa header,
  // tabel posisi terplot, atau keterangan lain. Lembar mengisi seluruh area
  // kertas landscape dengan proporsi asli (fit sisi terbatas).
  const PAD_MM = 4;
  const innerW = wmm - PAD_MM * 2;
  const innerH = hmm - PAD_MM * 2;
  const aspect = VB_WIDTH / VB_HEIGHT;
  let sheetH = innerH;
  let sheetW = sheetH * aspect;
  if (sheetW > innerW) {
    sheetW = innerW;
    sheetH = sheetW / aspect;
  }

  return (
    <div
      className="portal-print-sheet print-avoid-break bg-white text-slate-900 flex items-center justify-center"
      style={{ width: `${wmm}mm`, height: `${hmm}mm`, padding: `${PAD_MM}mm`, overflow: 'hidden' }}
    >
      <UpsSheetView
        centerLat={centerLat}
        centerLon={centerLon}
        displayPoints={displayPoints}
        vectorSegs={vectorSegs}
        searchArea={searchArea}
        spanNm={spanNm}
        centerOffsetNm={centerOffsetNm}
        variant="print"
        showLabels
        fit="explicit"
        explicitSizeMm={{ width: sheetW, height: sheetH }}
      />
    </div>
  );
}
