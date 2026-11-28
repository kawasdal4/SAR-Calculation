/**
 * W3 — Logika murni panel Pola & Plotting IAMSAR (tab `search-pattern`):
 * pola geometrik VS/SS/PS/CS/CSC (IAMSAR Vol II §5.5) + track line
 * TSR/TSN (§5.6) + scene plotting (points/tracks/area) untuk SVG.
 *
 * Pemisahan §5b: state mandiri (localStorage `sar.iamsar.pattern.v1`);
 * parser koordinat dipakai ulang dari iamsarWs1State (murni).
 */

import {
  buildIamsarSearchPattern,
  buildTrackLineReturn,
  buildTrackLineNonReturn,
  IAMSAR_PATTERN_EDITION,
  type IamsarPatternCode,
  type IamsarPatternResult,
} from '@/methods/iamsar/patternsN';
import {
  buildIamsarPlotScene,
  type IamsarSceneInput,
  type PlotScene,
} from '@/methods/iamsar/plotSceneN';
import { parseDegText } from '@/lib/sar/iamsarWs1State';
import { bearingDeg, distanceNm, type LatLng } from './geo';
import type { IamsarFormStore } from './iamsarFormState';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';

export type GeometricCode = 'VS' | 'SS' | 'PS' | 'CS' | 'CSC';

export interface IamsarPatternInputs {
  /** SRU IAMSAR yang dipilih dari lembar alokasi aset untuk pola peta. */
  assetRef?: string;
  /** Datum pencarian (terima desimal / derajat-menit + belahan). */
  lat: string;
  lng: string;
  /** Sumber geometri: pola terencana atau jalur pesawat/kapal hilang. */
  mode: 'pattern' | 'trackline';
  /** Kode pola geometrik (mode = pattern). */
  code: GeometricCode;
  trackSpacingNm: string;
  speedKts: string;
  orientationDeg: string;
  /** PS/CS/CSC — persegi panjang; SS — sisi persegi. */
  lengthNm: string;
  widthNm: string;
  /** VS/SS — arah putar. */
  turnDirection: 'right' | 'left';
  /** VS — sektor. */
  sectorAngleDeg: string;
  sectorLegLengthNm: string;
  sectorLegCount: string;
  /** Track line (mode = trackline). */
  tlLatStart: string;
  tlLngStart: string;
  tlLatEnd: string;
  tlLngEnd: string;
  variant: 'TSR' | 'TSN';
  side: 'right' | 'left';
}

/** Default = contoh kerja uji engine: PS 30×12 NM, orientasi 45°, S 3 NM pada datum 3.55N 127.35E. */
export const IAMSAR_PATTERN_DEFAULTS: IamsarPatternInputs = {
  lat: '3.55',
  lng: '127.35',
  mode: 'pattern',
  code: 'PS',
  trackSpacingNm: '3',
  speedKts: '6',
  orientationDeg: '45',
  lengthNm: '30',
  widthNm: '12',
  turnDirection: 'right',
  sectorAngleDeg: '120',
  sectorLegLengthNm: '15',
  sectorLegCount: '3',
  tlLatStart: '3.55',
  tlLngStart: '127.35',
  tlLatEnd: '4.55',
  tlLngEnd: '128.35',
  variant: 'TSR',
  side: 'right',
};

/**
 * Kondisi BERSIH worksheet pola pencarian (permintaan operator: setelah login /
 * "Bersihkan Semua" semua worksheet bersih) — koordinat '-', angka '0', kode
 * pola/varian/sisi belum diputuskan ('' — select kosong; cast union). Engine
 * `buildSceneInput` mengembalikan null untuk input ini → TIDAK ada pola contoh
 * yang tergambar di worksheet/peta. IAMSAR_PATTERN_DEFAULTS TETAP fixture uji.
 */
export const IAMSAR_PATTERN_CLEAN_INPUTS: IamsarPatternInputs = {
  assetRef: '',
  lat: '-',
  lng: '-',
  mode: 'pattern',
  code: '' as IamsarPatternInputs['code'],
  trackSpacingNm: '0',
  speedKts: '0',
  orientationDeg: '0',
  lengthNm: '0',
  widthNm: '0',
  turnDirection: '' as IamsarPatternInputs['turnDirection'],
  sectorAngleDeg: '0',
  sectorLegLengthNm: '0',
  sectorLegCount: '0',
  tlLatStart: '-',
  tlLngStart: '-',
  tlLatEnd: '-',
  tlLngEnd: '-',
  variant: '' as IamsarPatternInputs['variant'],
  side: '' as IamsarPatternInputs['side'],
};

export const IAMSAR_PATTERN_STORAGE_KEY = 'sar.iamsar.pattern.v1';

/** Bentuk persist panel pola (inputs + snapshot hasil disahkan planner). */
export interface IamsarPatternPersistedState {
  inputs: IamsarPatternInputs;
  snapshot: {
    inputsKey: string;
    result: string;
    at: number;
  } | null;
}

/**
 * Baca state panel pola dari localStorage (SSR-safe — server → kondisi bersih).
 * MURNI — dipakai lintas tab (mis. auto-wiring CSP/Exit Point ke lembar
 * Alokasi Aset dari pattern yang SUDAH tergambar di tab Pola & Plotting).
 */
export function readPersistedIamsarPatternPanel(): IamsarPatternPersistedState {
  if (typeof window === 'undefined') return { inputs: IAMSAR_PATTERN_CLEAN_INPUTS, snapshot: null };
  try {
    const raw = window.localStorage.getItem(IAMSAR_PATTERN_STORAGE_KEY);
    if (!raw) return { inputs: IAMSAR_PATTERN_CLEAN_INPUTS, snapshot: null };
    const parsed = JSON.parse(raw) as Partial<IamsarPatternPersistedState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.inputs) {
      return { inputs: IAMSAR_PATTERN_CLEAN_INPUTS, snapshot: null };
    }
    return {
      inputs: { ...IAMSAR_PATTERN_CLEAN_INPUTS, ...parsed.inputs },
      snapshot: parsed.snapshot ?? null,
    };
  } catch {
    return { inputs: IAMSAR_PATTERN_CLEAN_INPUTS, snapshot: null };
  }
}

/**
 * CSP & Exit Point hasil pattern yang SUDAH tergambar pada tab Pola &
 * Plotting (state panel `sar.iamsar.pattern.v1`), dihitung dengan engine yang
 * SAMA (computeIamsarPattern). Null bila pattern belum tergambar/tidak valid
 * — pemanggil TIDAK boleh mengarang titik pengganti.
 */
export function computedIamsarPatternPoints(): {
  code: string;
  csp: LatLng;
  exit: LatLng;
  trackSpacingNm: number;
} | null {
  const { inputs } = readPersistedIamsarPatternPanel();
  const computed = computeIamsarPattern(inputs);
  if (!computed.result) return null;
  return {
    code: inputs.mode === 'trackline' ? inputs.variant : inputs.code,
    csp: computed.result.csp,
    exit: computed.result.exitPoint,
    trackSpacingNm: Number(inputs.trackSpacingNm) || 0,
  };
}

export function applyIamsarPatternInputPatch(patch: Partial<IamsarPatternInputs>): IamsarPatternInputs {
  if (typeof window === 'undefined') return { ...IAMSAR_PATTERN_CLEAN_INPUTS, ...patch };
  let saved: { inputs?: Partial<IamsarPatternInputs>; [key: string]: unknown } = {};
  try {
    saved = JSON.parse(window.localStorage.getItem(IAMSAR_PATTERN_STORAGE_KEY) ?? '{}');
  } catch {
    saved = {};
  }
  const inputs = { ...IAMSAR_PATTERN_CLEAN_INPUTS, ...(saved.inputs ?? {}), ...patch };
  window.localStorage.setItem(IAMSAR_PATTERN_STORAGE_KEY, JSON.stringify({ ...saved, inputs, snapshot: null }));
  window.dispatchEvent(new CustomEvent('sar:iamsar-pattern-input-updated', { detail: inputs }));
  return inputs;
}

const num = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) ? v : null;
};

/** Validasi & bangun IamsarSceneInput dari state panel; null bila tak valid. */
export function buildSceneInput(inputs: IamsarPatternInputs): IamsarSceneInput | null {
  const lat = parseDegText(inputs.lat);
  const lng = parseDegText(inputs.lng);
  if (lat === null || lng === null) return null;
  const datum = { lat, lng };
  const s = num(inputs.trackSpacingNm);
  const speed = num(inputs.speedKts);
  if (s === null || s <= 0 || speed === null || speed <= 0) return null;

  if (inputs.mode === 'trackline') {
    const [tLatA, tLngA, tLatB, tLngB] = [
      parseDegText(inputs.tlLatStart),
      parseDegText(inputs.tlLngStart),
      parseDegText(inputs.tlLatEnd),
      parseDegText(inputs.tlLngEnd),
    ];
    if (tLatA === null || tLngA === null || tLatB === null || tLngB === null) return null;
    return {
      datum,
      trackLine: {
        start: { lat: tLatA, lng: tLngA },
        end: { lat: tLatB, lng: tLngB },
        trackSpacingNm: s,
        variant: inputs.variant,
        side: inputs.side,
        speedKts: speed,
      },
    };
  }

  const orientation = num(inputs.orientationDeg);
  if (orientation === null || orientation < 0 || orientation >= 360) return null;
  const pattern: NonNullable<IamsarSceneInput['pattern']> = {
    code: inputs.code,
    trackSpacingNm: s,
    speedKts: speed,
    orientationDeg: orientation,
  };
  if (inputs.code === 'VS') {
    const angle = num(inputs.sectorAngleDeg);
    const legLen = num(inputs.sectorLegLengthNm);
    const legs = num(inputs.sectorLegCount);
    if (angle === null || legLen === null || legLen <= 0 || legs === null || legs < 3) return null;
    pattern.sectorAngleDeg = angle;
    pattern.sectorLegLengthNm = legLen;
    pattern.sectorLegCount = Math.round(legs);
    pattern.turnDirection = inputs.turnDirection;
  } else {
    const length = num(inputs.lengthNm);
    if (length === null || length <= 0) return null;
    pattern.lengthNm = length;
    if (inputs.code === 'PS' || inputs.code === 'CS' || inputs.code === 'CSC') {
      const width = num(inputs.widthNm);
      if (width === null || width <= 0) return null;
      pattern.widthNm = width;
    }
    if (inputs.code === 'SS') {
      pattern.turnDirection = inputs.turnDirection;
    }
  }
  return { datum, pattern };
}

export interface IamsarPatternComputed {
  result: IamsarPatternResult | null;
  scene: PlotScene | null;
  /** Pesan bila input pola tidak lengkap untuk kode terpilih. */
  error: string | null;
}

/**
 * Hitung pola + scene plotting. Hasil pola hanya untuk mode geometrik;
 * track line TSR/TSN dirender dari jalur (hasil pola = null).
 */
export function computeIamsarPattern(inputs: IamsarPatternInputs): IamsarPatternComputed {
  const sceneInput = buildSceneInput(inputs);
  if (!sceneInput) {
    return { result: null, scene: null, error: 'Ada input yang tidak valid — periksa datum, S, laju, dan dimensi pola.' };
  }
  let scene: PlotScene | null = null;
  try {
    scene = buildIamsarPlotScene(sceneInput);
  } catch (err) {
    return { result: null, scene: null, error: `Scene gagal dibangun: ${(err as Error).message}` };
  }
  if (inputs.mode === 'trackline') {
    const tl = sceneInput.trackLine!;
    const params = {
      trackStart: tl.start,
      trackEnd: tl.end,
      trackSpacingNm: tl.trackSpacingNm,
      side: tl.side,
      speedKts: tl.speedKts,
    };
    const result = inputs.variant === 'TSR' ? buildTrackLineReturn(params) : buildTrackLineNonReturn(params);
    return { result, scene, error: null };
  }
  const built = buildIamsarSearchPattern({
    code: inputs.code as IamsarPatternCode,
    center: sceneInput.datum,
    lengthNm: sceneInput.pattern!.lengthNm ?? 0,
    widthNm: sceneInput.pattern!.widthNm ?? 0,
    orientationDeg: sceneInput.pattern!.orientationDeg,
    trackSpacingNm: sceneInput.pattern!.trackSpacingNm,
    turnDirection: sceneInput.pattern!.turnDirection,
    sectorAngleDeg: sceneInput.pattern!.sectorAngleDeg,
    sectorLegLengthNm: sceneInput.pattern!.sectorLegLengthNm,
    sectorLegCount: sceneInput.pattern!.sectorLegCount,
    startPoint: undefined,
  });
  if ('guide' in built) {
    return { result: null, scene, error: 'Kode pola bukan geometrik — gunakan mode track line untuk TSR/TSN.' };
  }
  return { result: built, scene, error: null };
}

/** Referensi edisi pola (untuk banner panel). */
export const PATTERN_EDITION = IAMSAR_PATTERN_EDITION;

/* ============================================================
 * ARAH LKP → DATUM (permintaan operator: kemiringan search pattern
 * dan kotak search area disamakan dengan arah dari titik LKP
 * worksheet Datum menuju Titik Datum). MURNI — dipakai panel pola,
 * keputusan EA, dan panel peta area dari store/engine yang SAMA.
 * ========================================================== */

export interface IamsarLkpDatumVector {
  /** Arah LKP → Datum (°T, 0-360) — null bila LKP/datum belum ada. */
  bearingDegT: number | null;
  /** Jarak LKP → Datum (NM) — null bila belum ada. */
  distanceNm: number | null;
  lkp: LatLng | null;
  /** Titik datum acuan: titik tengah DD (kiri/kanan) atau datum tunggal. */
  datum: LatLng | null;
}

/** Baca LKP dari kunci store yang sama dengan overlay peta (lat/lng atau ADW A.2). */
function readLkpCoord(store: IamsarFormStore): LatLng | null {
  const candidates: Array<readonly [string, string]> = [
    ['lat', 'lng'],
    ['adw.A.2-lat', 'adw.A.2-lng'],
  ];
  for (const [latKey, lngKey] of candidates) {
    const lat = parseDegText(store.values[latKey] ?? '');
    const lng = parseDegText(store.values[lngKey] ?? '');
    if (lat !== null && lng !== null) return { lat, lng };
  }
  return null;
}

/**
 * Arah acuan kemiringan pola/area: dari titik LKP (worksheet Datum A.3 /
 * ADW A.2) menuju Titik Datum (G.1/G.2 — titik tengah DD bila leeway
 * divergence; datum tunggal bila point datum). Null bila belum terhitung.
 */
export function iamsarLkpDatumBearing(
  store: IamsarFormStore,
  results: IamsarEngineResults,
): IamsarLkpDatumVector {
  const lkp = readLkpCoord(store);
  const dl = results.datum?.datumLeft ?? null;
  const dr = results.datum?.datumRight ?? null;
  let datum: LatLng | null = null;
  if (dl && dr) {
    datum = { lat: (dl.lat + dr.lat) / 2, lng: (dl.lng + dr.lng) / 2 };
  } else {
    datum = dl ?? dr;
  }
  if (!lkp || !datum) {
    return { bearingDegT: null, distanceNm: null, lkp, datum };
  }
  return {
    bearingDegT: ((bearingDeg(lkp, datum) % 360) + 360) % 360,
    distanceNm: distanceNm(lkp, datum),
    lkp,
    datum,
  };
}

/* ============================================================
 * OVERLAY POLA KE PETA (prompt "Penggambaran search pattern di
 * dalam sub-area" + §8.2 rendering): pola terhitung engine
 * patternsN (CSP ½S, leg S) dipetakan ke geometri marker/garis
 * format overlay peta (iamsarMapOverlay) — sinkron dengan label
 * lineage worksheet/field per elemen.
 * ========================================================== */

const PATTERN_COLOR = '#7c3aed';
const PATTERN_TURN_COLOR = '#a855f7';

export interface IamsarPatternOverlayLine {
  from: { lat: number; lng: number };
  to: { lat: number; lng: number };
  color: string;
  label?: string;
  dashed?: boolean;
  arrow?: boolean;
  weight?: number;
  source?: string;
}

export interface IamsarPatternOverlayMarker {
  position: { lat: number; lng: number };
  label: string;
  color?: string;
  showLabel?: boolean;
  isStart?: boolean;
  source?: string;
}

export interface IamsarPatternOverlay {
  lines: IamsarPatternOverlayLine[];
  markers: IamsarPatternOverlayMarker[];
  /** Ringkasan satu baris (legenda). */
  summary: string;
}

/** Sumber lineage pola per kode (Vol II §5.5/§5.6; Vol III §12). */
const patternSource = (code: string, s: number, mode: 'pattern' | 'trackline'): string =>
  mode === 'trackline'
    ? `Track line ${code} — Vol II §5.6 (kaki ±½S jalur); S = ${s} NM dari worksheet/Effort Allocation`
    : `Pola ${code} — Vol II §5.5 (Fig 5-1..5-6); CSP ½S di dalam dua sisi sudut; antar-leg S = ${s} NM (EA baris 10); legs sejajar orientasi keputusan operator`;

/**
 * Bangun overlay pola dari hasil engine. MURNI — dipakai kontainer media
 * untuk menggambar pola di peta (laut/darat/ONC) tanpa mengubah worksheet.
 */
export function buildIamsarPatternOverlay(
  inputs: IamsarPatternInputs,
  computed: { result: IamsarPatternResult | null; error: string | null },
): IamsarPatternOverlay | null {
  const result = computed.result;
  if (!result) return null;
  const lines: IamsarPatternOverlayLine[] = [];
  const markers: IamsarPatternOverlayMarker[] = [];
  const src = patternSource(inputs.code, Number(inputs.trackSpacingNm) || 0, inputs.mode);
  for (const seg of result.segments) {
    lines.push({
      from: seg.from,
      to: seg.to,
      color: PATTERN_COLOR,
      arrow: true,
      weight: 2,
      label: `Leg ${seg.legIndex} — ${seg.distanceNm.toFixed(1)} nm`,
      source: src,
    });
  }
  markers.push({
    position: result.csp,
    label: `CSP (${inputs.code})`,
    color: PATTERN_COLOR,
    showLabel: true,
    isStart: true,
    source: src,
  });
  // Turn points/waypoints antara (bukan CSP/exit yang sudah ber-marker).
  result.waypoints.forEach((wp, i) => {
    if (i === 0 || i === result.waypoints.length - 1) return;
    markers.push({
      position: wp,
      label: `Turn ${i}`,
      color: PATTERN_TURN_COLOR,
      showLabel: false,
      source: src,
    });
  });
  markers.push({
    position: result.exitPoint,
    label: `Exit (${inputs.code})`,
    color: PATTERN_TURN_COLOR,
    showLabel: true,
    source: src,
  });
  const summary = `${inputs.code} — ${result.segments.length} leg, total ${result.totalDistanceNm.toFixed(1)} nm, estimasi ${result.estimatedHours.toFixed(1)} jam @ ${inputs.speedKts} kts`;
  return { lines, markers, summary };
}
