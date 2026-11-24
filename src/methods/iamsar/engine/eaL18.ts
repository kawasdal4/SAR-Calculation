/**
 * ENGINE Effort allocation generalized distribution (L-18/L-19) IAMSAR.
 *
 * Rumus PERSIS form (hlm 404-405) + instruksi L-20, engine podEffort:
 *  - trial 1/2/3: area (input) → coverage C = Zta / A_t (≈1.0 / 0.5 / 1.5
 *    sesuai target tercetak);
 *  - POD per trial: Ideal (lookupPodIdeal, Figure N-10) atau Normal
 *    (computePodNormal, 1 − e^(−C)) — pilihan I/P per trial (keputusan
 *    operator, lingkaran tercetak);
 *  - POC per trial (input dari peta probabilitas) → POS = POC × POD;
 *  - baris 20: best trial = POS tertinggi (engine) — dikonfirmasi operator
 *    dengan lingkaran 1/2/3 (peringatan bila pilihan ≠ hasil engine);
 *  - 21 Ao = area trial terbaik; 22 Co = Zta/Ao; 23 So = W/Co (W baca-balik
 *    baris 12 Zta — input);
 *  - 24 S per kolom (input) → 25 A = V × S × T (V/T dari Zta kolom sama).
 */
import {
  computeAreaSearchedNm2,
  computeCoverageFactor,
  computeOptimalCoverageFactor,
  computeOptimalTrackSpacingNm,
  computePodNormal,
  computePos,
  lookupPodIdeal,
} from '@/methods/iamsar/podEffort';

export type IamsarEgConditions = 'I' | 'P' | '';

export interface IamsarEgTrialInput {
  /** area trial (NM²). */
  area: string;
  /** POC trial (0..1, dari peta probabilitas). */
  poc: string;
  /** pilihan kurva (lingkaran I/P). */
  mode: IamsarEgConditions;
}

export interface IamsarEgTrialResult {
  coverage: number | null;
  podIdeal: number | null;
  podNormal: number | null;
  pod: number | null;
  poc: number | null;
  pos: number | null;
}

export interface IamsarEgInput {
  ztaNm2: string;
  /** lebar/tinggi sel peta (baris 3). */
  cellW: string;
  cellH: string;
  /** baris 4 — area satu sel. */
  cellArea: string;
  trials: [IamsarEgTrialInput, IamsarEgTrialInput, IamsarEgTrialInput];
  /** baris 20 — best trial pilihan operator ('1'|'2'|'3'|''). */
  bestChosen: string;
  /** W baca-balik baris 12 Zta (NM). */
  wNm: string;
  /** baris 24 — S per kolom (5). */
  sByColumn: string[];
  /** V per kolom (dari Zta). */
  vByColumn: (number | null)[];
  /** T per kolom (dari Zta). */
  tByColumn: (number | null)[];
}

export interface IamsarEgResult {
  ztaNm2: number | null;
  trials: IamsarEgTrialResult[];
  /** baris 20 — trial dengan POS tertinggi (engine; 1|2|3|null). */
  bestComputed: number | null;
  /** true bila pilihan operator ≠ hasil engine. */
  bestMismatch: boolean;
  aoNm2: number | null;
  co: number | null;
  soNm: number | null;
  /** baris 24/25 per kolom. */
  sByColumn: (number | null)[];
  aByColumn: (number | null)[];
  atNm2: number | null;
}

const num = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) ? v : null;
};

const podOf = (mode: IamsarEgConditions, c: number): number | null => {
  try {
    return mode === 'I' ? lookupPodIdeal(c) : mode === 'P' ? computePodNormal(c) : null;
  } catch {
    return null;
  }
};

/** Engine L-18/L-19 — fungsi murni. */
export function computeIamsarEaGeneralized(input: IamsarEgInput): IamsarEgResult {
  const zta = num(input.ztaNm2);
  const trials: IamsarEgTrialResult[] = input.trials.map((t) => {
    const area = num(t.area);
    const poc = num(t.poc);
    const coverage = zta !== null && area !== null && area > 0 ? computeCoverageFactor(zta, area) : null;
    const podIdeal = coverage !== null ? podOf('I', coverage) : null;
    const podNormal = coverage !== null ? podOf('P', coverage) : null;
    const pod = coverage !== null ? podOf(t.mode, coverage) : null;
    const pos = poc !== null && pod !== null ? computePos(poc, pod) : null;
    return { coverage, podIdeal, podNormal, pod, poc, pos };
  });
  const posVals = trials.map((t) => t.pos);
  const bestIdx = posVals.reduce<number | null>(
    (best, v, i) => (v !== null && (best === null || (posVals[best] as number) < v) ? i : best),
    null,
  );
  const bestComputed = bestIdx === null ? null : bestIdx + 1;
  const bestMismatch =
    input.bestChosen !== '' && bestComputed !== null && input.bestChosen !== String(bestComputed);
  const bestArea = bestIdx !== null ? num(input.trials[bestIdx].area) : null;
  const co = zta !== null && bestArea !== null && bestArea > 0 ? computeOptimalCoverageFactor(zta, bestArea) : null;
  const w = num(input.wNm);
  const so = w !== null && co !== null && co > 0 ? computeOptimalTrackSpacingNm(w, co) : null;
  const sByColumn = input.sByColumn.map((s) => num(s));
  const aByColumn = input.sByColumn.map((s, i) => {
    const sv = num(s);
    const v = input.vByColumn[i] ?? null;
    const t = input.tByColumn[i] ?? null;
    if (sv === null || v === null || t === null) return null;
    try {
      return computeAreaSearchedNm2(v, t, sv);
    } catch {
      return null;
    }
  });
  const areas = aByColumn.filter((a): a is number => a !== null);
  return {
    ztaNm2: zta,
    trials,
    bestComputed,
    bestMismatch,
    aoNm2: bestArea,
    co,
    soNm: so,
    sByColumn,
    aByColumn,
    atNm2: areas.length ? areas.reduce((s, x) => s + x, 0) : null,
  };
}
