/**
 * W2 — Logika murni panel WS 2 Maritime IAMSAR: sweep width (Tabel N-4/N-7),
 * upaya & coverage (App. L baris 1–8) dan alokasi/optimal (App. L baris 9–16).
 *
 * Pemisahan §5b: state panel mandiri (localStorage `sar.iamsar.ws2.v1`);
 * rantai hulu→hilir WS 1 → WS 2 dilakukan HANYA lewat snapshot tersimpan
 * (read-only saat mount, tanpa mutasi state WS 1).
 */

import {
  computeCorrectedSweepWidthNm,
  lookupFwN7,
  lookupWuN4,
  selectMarineVisibilityBandNm,
  type MarineObjectN4,
  type WeatherBandN7,
} from '@/methods/iamsar/sweepWidthN';
import {
  computeAreaSearchedNm2,
  computeCoverageFactor,
  computeCoverageFactorParallelSweep,
  computeEffortFactor,
  computeOptimalCoverageFactor,
  computeOptimalSearchAreaNm2,
  computeOptimalSearchRadiusNm,
  computeOptimalTrackSpacingNm,
  computeRelativeEffort,
  computeCumulativeRelativeEffort,
  computeSearchEffortNm2,
  computeSearchEnduranceH,
  computeTotalAvailableEffortNm2,
  lookupOptimalSearchFactorLine,
  lookupOptimalSearchFactorPoint,
  lookupPodIdeal,
  type DatumKindEffort,
} from '@/methods/iamsar/podEffort';
import { matchIamsarSearchObjectOption } from '@/methods/iamsar/searchObjectCatalog';

export const IAMSAR_WS2_STORAGE_KEY = 'sar.iamsar.ws2.v1';
export const IAMSAR_WS2_SEARCH_OBJECT_EVENT = 'sar:iamsar-ws2-search-object-updated';

/** Map only objects represented by the maritime N-4 worksheet. */
export function mapIamsarSearchObjectToWs2(raw: string): MarineObjectN4 | null {
  const option = matchIamsarSearchObjectOption(raw);
  if (!option) return null;
  const label = option.label.toLowerCase();
  if (label === 'person in water') return 'piw';
  const raft = label.match(/(?:^(\d+)\s*[- ]?person\s*liferaft$|^raft\s*(\d+)\s*[- ]?person$)/);
  const raftSize = raft?.[1] ?? raft?.[2];
  if (raftSize && ['4', '6', '15', '25'].includes(raftSize)) return `liferaft-${raftSize}` as MarineObjectN4;
  if (/^boat\s*<\s*5\s*m/.test(label)) return 'boat-lt5m';
  const boat = label.match(/^boat\s*(7|12|24)\s*m/);
  if (boat) return `boat-${boat[1]}m` as MarineObjectN4;
  return null;
}

/** Keep the standalone WS2 panel in sync with the shared IAMSAR case identity. */
export function syncIamsarWs2SearchObject(storage: Pick<Storage, 'getItem' | 'setItem'>, raw: string): MarineObjectN4 | '' {
  const object = mapIamsarSearchObjectToWs2(raw) ?? '';
  try {
    const parsed = JSON.parse(storage.getItem(IAMSAR_WS2_STORAGE_KEY) ?? 'null') as
      | { inputs?: Partial<IamsarWs2Inputs>; snapshot?: unknown }
      | null;
    const inputs = { ...IAMSAR_WS2_CLEAN_INPUTS, ...(parsed?.inputs ?? {}), object };
    storage.setItem(IAMSAR_WS2_STORAGE_KEY, JSON.stringify({ inputs, snapshot: parsed?.snapshot ?? null }));
  } catch {
    /* invalid/unavailable storage: the mounted panel still receives the event */
  }
  return object;
}

export interface IamsarWs2Inputs {
  /** Tabel N-4 — tipe objek laut. */
  object: MarineObjectN4;
  /** Visibilitas (NM) → band otomatis [3/5/10/15/20]. */
  visibilityNm: string;
  /** Tabel N-7 — cuaca (laut). */
  weather: WeatherBandN7;
  /** Baris 11 — kelelahan signifikan → ff 0.9, else 1.0. */
  fatigue: boolean;
  /** Laju pencarian (kts). */
  speedKts: string;
  /** Endurance on-scene & siang hari (jam) → T = 0.85 × min. */
  onSceneH: string;
  daylightH: string;
  /** Track spacing S (NM). */
  spacingNm: string;
  /** App. L — datum: titik (opsional divergensi leeway) / garis. */
  datumKind: DatumKindEffort;
  divergenceNm: string;
  lineLengthNm: string;
  /** E total (worksheet E, dari WS 1) — NM. */
  eTotalNm: string;
  /** Kondisi graf Fs optimal. */
  conditions: 'ideal' | 'normal';
  /** Daftar upaya aset tersedia (NM²), dipisah koma — mis. "5193.5, 1200". */
  assetEfforts: string;
}

/**
 * Default = rantan contoh resmi: liferaft-6 @15 NM (Tabel N-4) + N-7
 * moderate kolom kiri (piw/raft/perahu <10 m) → fw 0.5 → W 3.1 NM; alokasi
 * App. Q F/V SAMPLE (E = 31.646, DD 37.5, upaya tersedia 5193.5 →
 * ZR 5.18 → Fs ≈ 1.10 → Ro ≈ 34.83 → Ao ≈ 7465.6 → Co ≈ 0.7).
 */
export const IAMSAR_WS2_DEFAULTS: IamsarWs2Inputs = {
  object: 'liferaft-6',
  visibilityNm: '15',
  weather: 'moderate',
  fatigue: false,
  speedKts: '6',
  onSceneH: '3.5',
  daylightH: '6',
  spacingNm: '3',
  datumKind: 'point',
  divergenceNm: '37.5',
  lineLengthNm: '',
  eTotalNm: '31.646',
  conditions: 'normal',
  assetEfforts: '5193.5',
};

/**
 * Kondisi BERSIH worksheet Sweep Width (permintaan operator: setelah login /
 * "Bersihkan Semua" semua worksheet bersih) — angka '0', pilih katalog kosong
 * (string kosong — TANPA contoh liferaft-6/moderate), teks '-'. Cast union
 * karena select yang belum diputuskan operator sengaja dibiarkan tanpa nilai.
 * IAMSAR_WS2_DEFAULTS TETAP dipakai fixture uji rantan resmi.
 */
export const IAMSAR_WS2_CLEAN_INPUTS: IamsarWs2Inputs = {
  object: '' as MarineObjectN4,
  visibilityNm: '0',
  weather: '' as WeatherBandN7,
  fatigue: false,
  speedKts: '0',
  onSceneH: '0',
  daylightH: '0',
  spacingNm: '0',
  datumKind: '' as DatumKindEffort,
  divergenceNm: '0',
  lineLengthNm: '',
  eTotalNm: '0',
  conditions: '' as IamsarWs2Inputs['conditions'],
  assetEfforts: '0',
};

/** Konteks WS 1 yang terbawa (read-only dari snapshot `sar.iamsar.ws1.v1`). */
export interface Ws1CarryContext {
  eNm: number;
  ddNm: number;
  at: number;
}

/** Baca snapshot WS 1 (read-only); null bila tak ada/tak valid/bukan snapshot. */
export function readWs1CarryContext(storage: Pick<Storage, 'getItem'>): Ws1CarryContext | null {
  let raw: string | null = null;
  try {
    raw = storage.getItem('sar.iamsar.ws1.v1');
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { snapshot?: { result?: string; at?: number } | null };
    const result = parsed?.snapshot?.result;
    if (!result || typeof parsed?.snapshot?.at !== 'number') return null;
    const r = JSON.parse(result) as { e?: { E?: number }; ddNm?: number };
    const eNm = r?.e?.E;
    const ddNm = r?.ddNm;
    if (typeof eNm !== 'number' || !Number.isFinite(eNm) || eNm <= 0) return null;
    if (typeof ddNm !== 'number' || !Number.isFinite(ddNm) || ddNm <= 0) return null;
    return { eNm, ddNm, at: parsed.snapshot!.at };
  } catch {
    return null;
  }
}

export interface Ws2SweepResult {
  wuNm: number;
  fw: number;
  ff: number;
  wNm: number;
}

export interface Ws2EffortResult {
  enduranceH: number;
  zNm2: number;
  aNm2: number;
  cFactor: number;
  cParallel: number;
  podIdeal: number | null;
}

export interface Ws2AllocationResult {
  effortFactorNm2: number;
  effortsNm2: number[];
  totalAvailableNm2: number;
  relatives: number[];
  cumulatives: number[];
  zrTotal: number;
  fsOptimal: number | null;
  roNm: number | null;
  aoNm2: number | null;
  coOptimal: number | null;
  soOptimalNm: number | null;
}

export interface Ws2Results {
  sweep: Ws2SweepResult;
  effort: Ws2EffortResult | null;
  allocation: Ws2AllocationResult | null;
}

/** Kelas objek Tabel N-7: PIW/raft/perahu kecil vs lainnya. */
export function objectClassN7(object: MarineObjectN4): 'piw-raft-small-boat' | 'other' {
  return ['piw', 'liferaft-4', 'liferaft-6', 'liferaft-15', 'liferaft-25', 'boat-lt5m'].includes(object)
    ? 'piw-raft-small-boat'
    : 'other';
}

const num = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) ? v : null;
};

/** Faktor kelelahan ff (baris 11 worksheet App. L). */
export function fatigueFactor(fatigue: boolean): number {
  return fatigue ? 0.9 : 1.0;
}

/** Parse daftar upaya aset "5193.5, 1200" → angka > 0; ada yang tak valid → null. */
export function parseAssetEfforts(raw: string): number[] | null {
  const parts = raw.split(',').map((s) => s.trim()).filter((s) => s !== '');
  if (parts.length === 0) return null;
  const values = parts.map((p) => parseFloat(p));
  if (values.some((v) => !Number.isFinite(v) || v <= 0)) return null;
  return values;
}

/**
 * Hitung rantai WS 2 penuh. Bila ada field tak valid → null per bagian
 * (sweep null hanya bila visibilitas tak valid; allocation null bila
 * E/upaya tidak valid).
 */
export function computeWs2Results(inputs: IamsarWs2Inputs): Ws2Results | null {
  const vis = num(inputs.visibilityNm);
  if (vis === null || vis <= 0) return null;
  const band = selectMarineVisibilityBandNm(vis);
  const wuNm = lookupWuN4(inputs.object, band);
  const fw = lookupFwN7(inputs.weather, objectClassN7(inputs.object));
  const ff = fatigueFactor(inputs.fatigue);
  // Marine tidak memakai fs (Tabel N-8 khusus pesawat) — fs = 1.
  const wNm = computeCorrectedSweepWidthNm(wuNm, fw, ff);
  const sweep: Ws2SweepResult = { wuNm, fw, ff, wNm };

  const speed = num(inputs.speedKts);
  const onScene = num(inputs.onSceneH);
  const daylight = num(inputs.daylightH);
  const spacing = num(inputs.spacingNm);
  if (
    speed === null || speed <= 0 || onScene === null || onScene < 0 ||
    daylight === null || daylight < 0 || spacing === null || spacing <= 0
  ) {
    return { sweep, effort: null, allocation: null };
  }
  const enduranceH = computeSearchEnduranceH(onScene, daylight);
  const zNm2 = computeSearchEffortNm2(speed, enduranceH, wNm);
  const aNm2 = computeAreaSearchedNm2(speed, enduranceH, spacing);
  const cFactor = computeCoverageFactor(zNm2, aNm2);
  const effort: Ws2EffortResult = {
    enduranceH,
    zNm2,
    aNm2,
    cFactor,
    cParallel: computeCoverageFactorParallelSweep(wNm, spacing),
    podIdeal: lookupPodIdeal(cFactor),
  };

  // Alokasi App. L — butuh E valid.
  const eNm = num(inputs.eTotalNm);
  const efforts = parseAssetEfforts(inputs.assetEfforts);
  if (eNm === null || eNm <= 0 || efforts === null) {
    return { sweep, effort, allocation: null };
  }
  const effortFactorNm2 = computeEffortFactor(
    inputs.datumKind,
    eNm,
    inputs.datumKind === 'line' ? num(inputs.lineLengthNm) ?? undefined : undefined,
  );
  const totalAvailableNm2 = computeTotalAvailableEffortNm2(efforts);
  const relatives = efforts.map((z) => computeRelativeEffort(z, effortFactorNm2));
  let prevZrc = 0;
  const cumulatives = relatives.map((zr) => {
    prevZrc = computeCumulativeRelativeEffort(prevZrc, zr);
    return prevZrc;
  });
  const zrTotal = cumulatives.length > 0 ? cumulatives[cumulatives.length - 1] : 0;
  const fsOptimal =
    inputs.datumKind === 'point'
      ? lookupOptimalSearchFactorPoint(zrTotal, inputs.conditions)
      : lookupOptimalSearchFactorLine(zrTotal, inputs.conditions);
  let roNm: number | null = null;
  let aoNm2: number | null = null;
  let coOptimal: number | null = null;
  let soOptimalNm: number | null = null;
  if (fsOptimal !== null) {
    roNm = computeOptimalSearchRadiusNm(fsOptimal, eNm);
    const dd = inputs.datumKind === 'point' ? num(inputs.divergenceNm) : undefined;
    const lineLength = inputs.datumKind === 'line' ? num(inputs.lineLengthNm) : undefined;
    const kind: 'point' | 'leeway' | 'line' =
      inputs.datumKind === 'point' ? (dd !== null && dd !== undefined && dd > 0 ? 'leeway' : 'point') : 'line';
    const ddNum = kind === 'leeway' && dd !== null && dd !== undefined && dd > 0 ? dd : undefined;
    const llNum =
      kind === 'line' && lineLength !== null && lineLength !== undefined && lineLength > 0
        ? lineLength
        : undefined;
    if (kind === 'leeway' && ddNum === undefined) {
      aoNm2 = null;
    } else if (kind === 'line' && llNum === undefined) {
      aoNm2 = null;
    } else {
      aoNm2 = computeOptimalSearchAreaNm2(kind, roNm, {
        divergenceDistanceNm: ddNum,
        lineLengthNm: llNum,
      });
      coOptimal = computeOptimalCoverageFactor(totalAvailableNm2, aoNm2);
      soOptimalNm = computeOptimalTrackSpacingNm(wNm, coOptimal);
    }
  }
  const allocation: Ws2AllocationResult = {
    effortFactorNm2,
    effortsNm2: efforts,
    totalAvailableNm2,
    relatives,
    cumulatives,
    zrTotal,
    fsOptimal,
    roNm,
    aoNm2,
    coOptimal,
    soOptimalNm,
  };
  return { sweep, effort, allocation };
}
