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

export type GeometricCode = 'VS' | 'SS' | 'PS' | 'CS' | 'CSC';

export interface IamsarPatternInputs {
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
