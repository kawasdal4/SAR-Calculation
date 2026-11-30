/**
 * WS2 — Logika murni sweep width maritim (N-4/N-5/N-6/N-7/N-8).
 *
 * Pemisahan §5b: state panel mandiri (localStorage `sar.iamsar.ws2.v1`);
 * rantai hulu→hilir WS 1 → WS 2 dilakukan HANYA lewat snapshot tersimpan
 * (read-only saat mount, tanpa mutasi state WS 1).
 */

import {
  computeCorrectedSweepWidthNm,
  lookupFwN7,
  lookupFsN8,
  lookupWuN4,
  lookupWuN5,
  lookupWuN6,
  type AirAltitudeFt,
  type AirObjectN56,
  type MarineObjectN4,
  type WeatherBandN7,
  type MarineVisibilityBandNm,
  type AirVisibilityBandNm,
  type ObjectClassN8,
} from '@/methods/iamsar/sweepWidthN';
import { matchIamsarSearchObjectOption } from '@/methods/iamsar/searchObjectCatalog';

export const IAMSAR_WS2_STORAGE_KEY = 'sar.iamsar.ws2.v1';
export const IAMSAR_WS2_ROSTER_KEY = 'sar.iamsar.ws2.roster.v1';
export const IAMSAR_WS2_CASE_EVENT = 'sar:iamsar-ws2-case-applied';

/** Map only objects represented by the maritime N-4 worksheet. */
export type Ws2Platform = 'marine' | 'helicopter' | 'fixed-wing';
export type Ws2SearchObject = MarineObjectN4 | AirObjectN56;
/** Padanan entri leeway Figure N-2/N-3 (lw.entry) → kategori tabel sweep
 *  width. Entri leeway soal yang lazim (aviation raft 4–6 orang, PIW)
 *  mempunyai baris ekuivalen eksplisit pada Table N-4 (marine) dan N-5/N-6
 *  (air); entri tanpa padanan (mis. sea rescue kit) dibiarkan null
 *  (fail-closed). Padanan konservatif: raft aviation 46-person → baris
 *  raft terbesar tabel (25) — Wu lebih kecil, cakupan terjamin. */
const LEEWAY_ID_ALIASES: Record<string, Ws2SearchObject> = {
  'n2-aviation-4-6-person-no-drogue': 'liferaft-6',
  'n2-aviation-46-person-evac-slide': 'liferaft-25',
  'n2-piw-position-gear-unknown': 'piw',
  'n2-piw-survival-suit-or-deceased': 'piw',
  'n2-piw-scuba-suit': 'piw',
  'n2-piw-vertical': 'piw',
};

export function mapIamsarSearchObjectToWs2(raw: string, platform: Ws2Platform = 'marine'): Ws2SearchObject | null {
  // Entri leeway (lw.entry, Figure N-2/N-3) — dipakai sebagai sumber objek
  // ketika id.searchObject belum dikonfirmasi operator (kartu chat): tanpa
  // padanan ini kartu WS2 menampilkan "category unavailable" padahal jenis
  // objek sudah diketahui dari worksheet LW.
  const leewayAlias = LEEWAY_ID_ALIASES[(raw ?? '').trim().toLowerCase()];
  if (leewayAlias) return leewayAlias;
  const option = matchIamsarSearchObjectOption(raw);
  if (!option) return null;
  const label = option.label.toLowerCase();
  if (label === 'person in water') return 'piw';
  if (platform !== 'marine') {
    const raft = label.match(/(?:^(\d+)\s*[- ]?person\s*liferaft$|^raft\s*(\d+)\s*[- ]?person$)/);
    const raftSize = raft?.[1] ?? raft?.[2];
    if (raftSize && ['1', '4', '6', '8', '10', '15', '20', '25'].includes(raftSize)) return `liferaft-${raftSize}` as AirObjectN56;
    const powerBoat = label.match(/^power boat\s*(?:<\s*5|6|10|16|24)/);
    if (powerBoat) {
      if (powerBoat[0].includes('<')) return 'power-boat-lt5m';
      const size = powerBoat[0].match(/(10|16|24|6)$/)?.[1];
      if (size) return `power-boat-${size}m` as AirObjectN56;
    }
    const sailBoat = label.match(/^sail boat\s*(5|8|12|15|21|25)/);
    if (sailBoat) return `sail-boat-${sailBoat[1]}m` as AirObjectN56;
    const ship = label.match(/^ship\s*(?:27\s*[–-]\s*46|46\s*[–-]\s*91|>\s*91)/);
    if (ship) {
      if (ship[0].includes('27')) return 'ship-27-46m';
      if (ship[0].includes('46')) return 'ship-46-91m';
      return 'ship-gt91m';
    }
    // Padanan N-4 yang setara di N-5/N-6.
    const marineRaft = label.match(/^(\d+)\s*[- ]?person\s*liferaft$/);
    if (marineRaft && ['4', '6', '15', '25'].includes(marineRaft[1])) return `liferaft-${marineRaft[1]}` as AirObjectN56;
    if (/^boat\s*<\s*5\s*m/.test(label)) return 'power-boat-lt5m';
    // PADANAN KONSERVATIF N-4 → N-5/N-6 (permintaan operator "user tidak
    // perlu cari-cari nilai di table/kurva, semua harus berjalan otomatis"):
    // objek N-4 tanpa baris eksplisit di tabel udara (Boat 7 m / Boat 12 m)
    // memakai kategori Power boat N-5/N-6 terdekat DI SISI KECIL (Wu lebih
    // kecil = konservatif, cakupan terjamin). Padanan tampil pada kartu WS2
    // sebagai rationale sistem; planner tetap dapat menimpa lewat pilihan
    // objek pada Datum/Case Data.
    const marineBoat = label.match(/^boat\s*(7|12|24)\s*m/);
    if (marineBoat) {
      if (marineBoat[1] === '7') return 'power-boat-6m';
      if (marineBoat[1] === '12') return 'power-boat-10m';
      return 'power-boat-24m';
    }
    return null;
  }
  const raft = label.match(/(?:^(\d+)\s*[- ]?person\s*liferaft$|^raft\s*(\d+)\s*[- ]?person$)/);
  const raftSize = raft?.[1] ?? raft?.[2];
  if (raftSize && ['4', '6', '15', '25'].includes(raftSize)) return `liferaft-${raftSize}` as MarineObjectN4;
  if (/^boat\s*<\s*5\s*m/.test(label)) return 'boat-lt5m';
  const boat = label.match(/^boat\s*(7|12|24)\s*m/);
  if (boat) return `boat-${boat[1]}m` as MarineObjectN4;
  if (/^power boat\s*<\s*5/.test(label)) return 'boat-lt5m';
  return null;
}

export type Ws2FatigueAssessment = 'significant' | 'not-significant' | 'not-assessed';
export type Ws2VisibilityPolicy = 'not-selected' | 'lower' | 'upper';

/** Persistent WS2 planner decisions only. All case and assignment inputs are linked. */
export interface IamsarWs2Inputs {
  platform: Ws2Platform;
  /**
   * Pilihan altitude planner (kartu DRAFT tanpa kolom Zta — assignment sudah
   * memakai zta.c{n}.r7 dari Pusat Keputusan/sistem). Hanya baris sah
   * Tabel N-5/N-6: 500/1000/2000 ft ('' = belum dipilih).
   */
  altitudeFt: '' | '500' | '1000' | '2000';
  surfaceN4ClassificationConfirmed: boolean;
  surfaceN4ClassificationRationale: string;
  fatigueAssessment: Ws2FatigueAssessment;
  weatherPolicyBand: WeatherBandN7 | 'not-selected';
  weatherPolicyApprovedForSignature: string;
  weatherPolicyRationale: string;
  visibilityPolicy: Ws2VisibilityPolicy;
  visibilityPolicyApprovedForNm: string;
  visibilityPolicyRationale: string;
}

/** Test fixture only; the live profile uses clean, unassessed state. */
export const IAMSAR_WS2_DEFAULTS: IamsarWs2Inputs = {
  platform: 'marine',
  altitudeFt: '',
  surfaceN4ClassificationConfirmed: true,
  surfaceN4ClassificationRationale: 'N-4 classification asserted for calculation fixture',
  fatigueAssessment: 'not-significant',
  weatherPolicyBand: 'not-selected',
  weatherPolicyApprovedForSignature: '',
  weatherPolicyRationale: '',
  visibilityPolicy: 'not-selected',
  visibilityPolicyApprovedForNm: '',
  visibilityPolicyRationale: '',
};

export const IAMSAR_WS2_CLEAN_INPUTS: IamsarWs2Inputs = {
  platform: 'marine',
  altitudeFt: '',
  surfaceN4ClassificationConfirmed: false,
  surfaceN4ClassificationRationale: '',
  fatigueAssessment: 'not-assessed',
  weatherPolicyBand: 'not-selected',
  weatherPolicyApprovedForSignature: '',
  weatherPolicyRationale: '',
  visibilityPolicy: 'not-selected',
  visibilityPolicyApprovedForNm: '',
  visibilityPolicyRationale: '',
};

/** Assignment identity shared by WS2 persistence and the L-1 readback. */
export function iamsarWs2AssignmentId(assetId: string, subArea: string): string {
  return `${assetId}@${subArea.trim().toLowerCase()}`;
}

export function iamsarWs2WStoreKey(assetId: string, subArea: string): string {
  return `ws2.w.${encodeURIComponent(iamsarWs2AssignmentId(assetId, subArea))}`;
}
export function iamsarWs2MetaStoreKey(assetId: string, subArea: string): string {
  return `ws2.meta.${encodeURIComponent(iamsarWs2AssignmentId(assetId, subArea))}`;
}

/** Result land per kolom facility Zta; worksheet Land owns N-9/N-10 lookup. */
export const iamsarLandWStoreKey = (ztaColumn: number) => `land.w.zta.c${ztaColumn}`;

/** Kelompok N-7 (koreksi cuaca) — diekspor untuk parity test & dokumentasi. */
export function objectClassN7(object: Ws2SearchObject): 'piw-raft-small-boat' | 'other' {
  return ['piw', 'liferaft-1', 'liferaft-4', 'liferaft-6', 'liferaft-8', 'liferaft-10', 'liferaft-15', 'liferaft-20', 'liferaft-25', 'boat-lt5m', 'boat-7m', 'power-boat-lt5m', 'power-boat-6m', 'sail-boat-5m', 'sail-boat-8m'].includes(object)
    ? 'piw-raft-small-boat' : 'other';
}

function objectClassN8(object: AirObjectN56): ObjectClassN8 {
  if (object === 'piw') return 'piw';
  if (object.startsWith('liferaft-')) return ['liferaft-1', 'liferaft-4'].includes(object) ? 'raft-1-4' : 'raft-6-25';
  if (object.startsWith('power-boat-')) return object === 'power-boat-lt5m' || object === 'power-boat-6m' ? 'power-boat-lt8m' : object as unknown as ObjectClassN8;
  if (object.startsWith('sail-boat-')) {
    const size = Number(object.match(/(\d+)m$/)?.[1] ?? 0);
    return size <= 8 ? 'sail-boat-lt8m' : size <= 15 ? 'sail-boat-12m' : 'sail-boat-25m';
  }
  return 'ship-gt27m';
}

function speedCorrection(platform: Exclude<Ws2Platform, 'marine'>, object: AirObjectN56, speedKts: number): number | null {
  const limits = platform === 'helicopter' ? [60, 90, 120, 140] as const : [150, 180, 210] as const;
  const band = limits.find((limit) => speedKts <= limit);
  return band === undefined ? null : lookupFsN8(platform, objectClassN8(object), band);
}
export interface Ws2SweepWidthInput {
  platform: Ws2Platform;
  searchEnvironment: 'maritime' | 'land' | '';
  object: Ws2SearchObject | '';
  altitudeFt: string;
  visibilityNm: string;
  weather: WeatherBandN7 | '';
  speedKts: string;
  fatigueAssessment: Ws2FatigueAssessment;
  surfaceN4ClassificationConfirmed: boolean;
  surfaceN4ClassificationRationale: string;
  visibilityPolicy: Ws2VisibilityPolicy;
  visibilityPolicyApprovedForNm: string;
  visibilityPolicyRationale: string;
}

export interface Ws2SweepWidthOutput {
  table: 'N-4' | 'N-5' | 'N-6';
  correctionTable: 'N-7';
  correctionFactor: number;
  visibilityReference: string;
  altitudeReference: string | null;
  speedReference: string | null;
  wuNm: number;
  weatherFactor: number;
  velocityFactor: number;
  fatigueFactor: number;
  correctedSweepWidthNm: number;
  sources: string[];
}

export type Ws2SweepWidthResolution =
  | { status: 'ready'; output: Ws2SweepWidthOutput }
  | { status: 'environment-required' | 'land-route-required' | 'search-object-required' | 'search-object-unavailable' | 'visibility-required' | 'visibility-review-required' | 'altitude-required' | 'weather-required' | 'weather-review-required' | 'fatigue-required' | 'classification-required' | 'search-speed-required' | 'speed-out-of-range'; detail?: string };

/**
 * WS2-owned calculation only: Appendix N lookup and corrected W.
 * L-1 remains the sole owner of OSE/T/Z/Zta; L-7 owns fs/So/S/area.
 */
export function resolveWs2SweepWidth(input: Ws2SweepWidthInput): Ws2SweepWidthResolution {
  if (!input.searchEnvironment) return { status: 'environment-required' };
  if (input.searchEnvironment === 'land') return { status: 'land-route-required', detail: 'Gunakan worksheet Land N-9/N-10.' };
  if (!input.object) return { status: 'search-object-required' };
  const visibility = Number(input.visibilityNm);
  if (!Number.isFinite(visibility) || visibility <= 0) return { status: 'visibility-required' };
  let wu: number;
  let table: Ws2SweepWidthOutput['table'];
  let visibilityReference: string;
  let altitudeReference: string | null = null;
  let speedReference: string | null = null;
  let fv = 1;
  const correctionTable: Ws2SweepWidthOutput['correctionTable'] = 'N-7';
  let correctionFactor = 1;

  if (input.platform === 'marine') {
    if (!input.surfaceN4ClassificationConfirmed || !input.surfaceN4ClassificationRationale.trim()) return { status: 'classification-required' };
    const bands: MarineVisibilityBandNm[] = [3, 5, 10, 15, 20];
    if (!['piw', 'liferaft-4', 'liferaft-6', 'liferaft-15', 'liferaft-25', 'boat-lt5m', 'boat-7m', 'boat-12m', 'boat-24m'].includes(input.object)) {
      return { status: 'search-object-unavailable' };
    }
    table = 'N-4';
    let visBand: MarineVisibilityBandNm;
    if (bands.includes(visibility as MarineVisibilityBandNm)) visBand = visibility as MarineVisibilityBandNm;
    else {
      const lower = [...bands].reverse().find((band) => band < visibility);
      const upper = bands.find((band) => band > visibility);
      if (lower === undefined || upper === undefined) return { status: 'visibility-review-required', detail: `Actual ${visibility} NM is outside N-4 columns ${bands.join(', ')} NM; extrapolation is not allowed.` };
      const lowWu = lookupWuN4(input.object as MarineObjectN4, lower);
      const highWu = lookupWuN4(input.object as MarineObjectN4, upper);
      const approved = input.visibilityPolicyApprovedForNm === input.visibilityNm
        && input.visibilityPolicy !== 'not-selected' && !!input.visibilityPolicyRationale.trim();
      if (!approved) return { status: 'visibility-review-required', detail: `Actual ${visibility} NM; N-4 ${lower} NM Wu=${lowWu} NM, ${upper} NM Wu=${highWu} NM. Planner must choose a reference and record rationale.` };
      visBand = input.visibilityPolicy === 'lower' ? lower : upper;
    }
    visibilityReference = `${visBand} NM${visibility === visBand ? '' : ` (actual ${visibility} NM; approved ${input.visibilityPolicy} column)`}`;
    wu = lookupWuN4(input.object as MarineObjectN4, visBand);
  } else {
    const bands: AirVisibilityBandNm[] = [1, 3, 5, 10, 15, 20];
    if (!['500', '1000', '2000'].includes(input.altitudeFt)) return { status: 'altitude-required' };
    if (!['piw', 'liferaft-1', 'liferaft-4', 'liferaft-6', 'liferaft-8', 'liferaft-10', 'liferaft-15', 'liferaft-20', 'liferaft-25', 'power-boat-lt5m', 'power-boat-6m', 'power-boat-10m', 'power-boat-16m', 'power-boat-24m', 'sail-boat-5m', 'sail-boat-8m', 'sail-boat-12m', 'sail-boat-15m', 'sail-boat-21m', 'sail-boat-25m', 'ship-27-46m', 'ship-46-91m', 'ship-gt91m'].includes(input.object)) {
      return { status: 'search-object-unavailable' };
    }
    let visBand: AirVisibilityBandNm;
    if (visibility > 20) visBand = 20; // printed N-5/N-6 category is >20 NM
    else if (bands.includes(visibility as AirVisibilityBandNm)) visBand = visibility as AirVisibilityBandNm;
    else {
      const lower = [...bands].reverse().find((band) => band < visibility);
      const upper = bands.find((band) => band > visibility);
      if (lower === undefined || upper === undefined) return { status: 'visibility-review-required', detail: `Actual ${visibility} NM is outside N-5/N-6 visibility columns 1, 3, 5, 10, 15, >20 NM; extrapolation is not allowed.` };
      const altitude = Number(input.altitudeFt) as AirAltitudeFt;
      const getWu = (band: AirVisibilityBandNm) => input.platform === 'helicopter'
        ? lookupWuN5(input.object as AirObjectN56, altitude, band)
        : lookupWuN6(input.object as AirObjectN56, altitude, band);
      const lowWu = getWu(lower);
      const highWu = getWu(upper);
      const approved = input.visibilityPolicyApprovedForNm === input.visibilityNm
        && input.visibilityPolicy !== 'not-selected' && !!input.visibilityPolicyRationale.trim();
      if (!approved) return { status: 'visibility-review-required', detail: `Actual ${visibility} NM; ${lower} NM Wu=${lowWu} NM, ${upper} NM Wu=${highWu} NM. Planner must choose a reference and record rationale.` };
      visBand = input.visibilityPolicy === 'lower' ? lower : upper;
    }
    const altitude = Number(input.altitudeFt) as AirAltitudeFt;
    table = input.platform === 'helicopter' ? 'N-5' : 'N-6';
    visibilityReference = visibility > 20 ? '>20 NM' : `${visBand} NM${visibility === visBand ? '' : ` (actual ${visibility} NM; approved ${input.visibilityPolicy} column)`}`;
    altitudeReference = `${altitude} ft`;
    wu = input.platform === 'helicopter'
      ? lookupWuN5(input.object as AirObjectN56, altitude, visBand)
      : lookupWuN6(input.object as AirObjectN56, altitude, visBand);
    const speed = Number(input.speedKts);
    if (!Number.isFinite(speed) || speed <= 0) return { status: 'search-speed-required' };
    const limits = input.platform === 'helicopter' ? [60, 90, 120, 140] as const : [150, 180, 210] as const;
    const bracket = limits.find((limit) => speed <= limit);
    if (!bracket) return { status: 'speed-out-of-range', detail: `Search speed ${speed} kt exceeds N-8 limits (${limits.join(', ')} kt)` };
    const airObject = input.object as AirObjectN56;
    fv = speedCorrection(input.platform, airObject, speed) ?? 1;
    speedReference = `N-8 ≤${bracket} kt (actual ${speed} kt)`;
  }

  if (!input.weather) return { status: 'weather-required' };
  if (input.fatigueAssessment === 'not-assessed') return { status: 'fatigue-required' };
  const fw = lookupFwN7(input.weather as WeatherBandN7, objectClassN7(input.object));
  correctionFactor = fw;
  const ff = input.fatigueAssessment === 'significant' ? 0.9 : 1;
  return {
    status: 'ready',
    output: {
      table,
      correctionTable,
      correctionFactor,
      visibilityReference,
      altitudeReference,
      speedReference,
      wuNm: wu,
      weatherFactor: fw,
      velocityFactor: fv,
      fatigueFactor: ff,
      correctedSweepWidthNm: computeCorrectedSweepWidthNm(wu, fw, fv * ff),
      sources: [
        `Table ${table}: ${input.object}, visibility ${visibilityReference}${altitudeReference ? `, altitude ${altitudeReference}` : ''}`,
        `Table N-7: ${input.weather}, object group ${objectClassN7(input.object)}`,
        ...(speedReference ? [`Table N-8: ${speedReference}`] : ['Appendix L-3: vessel fv = 1.0']),
        `Appendix L-3: fatigue ${input.fatigueAssessment}, ff=${ff}`,
      ],
    },
  };
}
