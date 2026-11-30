/**
 * ENGINE Search evaluation (L-28) IAMSAR — pembaruan peta probabilitas.
 *
 * Rumus PERSIS form (hlm 414) + instruksi L-29, engine podEffort:
 *  - baris 10: C = W / S per sub-area (computeCoverageFactorParallelSweep);
 *  - baris 11: POD per sub-area — lingkaran I/P (keputusan operator):
 *    I = lookupPodIdeal (Figure N-10), P = computePodNormal (1 − e^(−C));
 *  - baris 12: MPOC = 1 − POD (updatePocAfterUnsuccessfulSearch inti);
 *  - baris 13: POCnew = MPOC × POCold per sel (di peta — check);
 *  - baris 14: POCt-new (total setelah pencarian — input dari peta);
 *  - baris 15: POS = POCt-old − POCt-new (rumus tercetak);
 *  - baris 16: POSc = kumulatif.
 */
import {
  computeCoverageFactorParallelSweep,
  computePodNormal,
  lookupPodIdeal,
} from '@/methods/iamsar/podEffort';
import type { IamsarEgConditions } from './eaL18';

export interface IamsarEvColumnInput {
  /** baris 1 — designation (teks). */
  designation: string;
  /** baris 2 — facility (teks). */
  facility: string;
  /** baris 8 — W (NM). */
  w: string;
  /** baris 9 — S (NM). */
  s: string;
  /** baris 11 — lingkaran I/P. */
  podMode: IamsarEgConditions;
}

export interface IamsarEvInput {
  columns: IamsarEvColumnInput[];
  /** baris 3 — peta probabilitas standar (teks). */
  mapId: string;
  cellW: string;
  cellH: string;
  scaleFrom: string;
  scaleTo: string;
  /** baris 6 — POCt-old (0..1). */
  pocOld: string;
  /** baris 14 — POCt-new (0..1, dari peta diperbarui). */
  pocNew: string;
  /** baris 16 — POSc sebelumnya. */
  previousPosc: string;
}

export interface IamsarEvColumnResult {
  coverage: number | null;
  pod: number | null;
  mpoc: number | null;
  valid: boolean;
  /** Baris 1 — designation efektif (manual ?? mirror Zta) — aturan B.10 tampilan = engine. */
  designation: string;
  /** Baris 2 — facility efektif (manual ?? mirror Zta). */
  facility: string;
  /** Baris 8 — W efektif (manual ?? mirror Zta, NM). */
  w: string;
  /** Baris 9 — S efektif (manual ?? mirror EA, NM). */
  s: string;
}

export interface IamsarEvResult {
  columns: IamsarEvColumnResult[];
  pocOld: number | null;
  pocNew: number | null;
  /** baris 15 — POS. */
  pos: number | null;
  /** baris 16 — POSc kumulatif. */
  posc: number | null;
}

const num01 = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) && v >= 0 ? v : null;
};

/** Engine L-28 — fungsi murni. */
export function computeIamsarEvaluation(input: IamsarEvInput): IamsarEvResult {
  const pocOld = num01(input.pocOld);
  const pocNew = num01(input.pocNew);
  const columns: IamsarEvColumnResult[] = input.columns.map((col) => {
    const w = num01(col.w);
    const s = num01(col.s);
    let coverage: number | null = null;
    let pod: number | null = null;
    let mpoc: number | null = null;
    if (w !== null && s !== null && s > 0) {
      coverage = computeCoverageFactorParallelSweep(w, s);
      // Baris 11 — kurva POD: lingkaran I (keputusan operator) → Figure N-10;
      // bila operator belum melingkari → default 'P' (Normal, 1 − e^(−C)),
      // pola sama dengan worksheet EA generalized (L-18). Ketikan/lingkaran
      // operator tetap menang (aturan b.2).
      pod = col.podMode === 'I' ? lookupPodIdeal(coverage) : computePodNormal(coverage);
      if (pod !== null) mpoc = 1 - pod;
    }
    return {
      coverage,
      pod,
      mpoc,
      valid: mpoc !== null,
      designation: col.designation,
      facility: col.facility,
      w: col.w,
      s: col.s,
    };
  });
  const pos =
    pocOld !== null && pocNew !== null && pocNew <= pocOld ? pocOld - pocNew : null;
  const prev = num01(input.previousPosc) ?? 0;
  const posc = pos !== null ? prev + pos : null;
  return { columns, pocOld, pocNew, pos, posc };
}
