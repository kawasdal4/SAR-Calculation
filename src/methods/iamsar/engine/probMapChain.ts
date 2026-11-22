/**
 * ENGINE PETA PROBABILITAS STANDAR A–J PER SEL (Batch 5) — baris 13 L-28
 * dijalankan pada grid standar Appendix M (registry `forms/probMap.ts`,
 * Figure M-3..M-12, hlm 429–438).
 *
 * Aturan (VERIFIED instruksi):
 *  - baris 13 L-28 + L-30 line 13: POCnew per sel = MPOC × POCold, dengan
 *    MPOC = 1 − POD sub-area yang MENGANDUNG sel (penugasan sel → kolom
 *    c1..c5 = keputusan operator, tercatat);
 *  - sel/kolom tanpa POD hari itu (tidak dicari) → POC TETAP (dicakup
 *    `unchanged`, pola Batch 4);
 *  - catatan akhir instruksi L-30 (sel parsial): probabilitas diasumsikan
 *    merata dalam sel — fraksi f dari sel dicari → POCnew = POCold ×
 *    (1 − f × POD); f = keputusan operator (default 1 = sel utuh);
 *  - kronologi per sel: nilai hari k = masukan hari k+1 (carry absolut,
 *    tanpa redistribusi — lebih ketat dari chain sub-area Batch 4);
 *  - Σ POC sel per hari diperiksa silang dengan POCt-new (baris 14) →
 *    `mapMismatch` tercatat, TANPA penimpaan; toleransi 5e-3 mencakup
 *    pembulatan cetak grid (Σ init tercetak 99.80–100.08%) + pembulatan
 *    3 desimal form (nilai Σ init per grid TERCATAT di registry);
 *  - kolom dicari (POD aktif) tapi tidak ada sel ditugaskan → peringatan
 *    `columnsWithoutCells` (tidak memblokir; keputusan operator diperiksa).
 *
 * Fungsi murni — tanpa state global; nilai null = penolakan jujur.
 */

/** Bentuk grid minimal yang dibutuhkan engine (registry probMap memenuhinya). */
export interface IamsarProbMapGridLike {
  letter: string;
  size: number;
  figure: string;
  printedLabel: string;
  printedTotalPct: number;
  cells: ReadonlyArray<{ r: number; c: number; pct: number }>;
}

export interface IamsarProbMapChainInput {
  /** Grid standar terpilih (null → fitur peta tidak aktif). */
  grid: IamsarProbMapGridLike | null;
  /** POD per kolom c1..c5 per hari (index 0 = hari 1); null = tidak dicari. */
  podByDay: Array<Array<number | null>>;
  /** POCt-new (baris 14 L-28) per hari untuk pemeriksaan silang Σ. */
  pocNewByDay: Array<number | null>;
  /** Penugasan sel → sub-area 1..5 (null = tidak ditugaskan), urutan baris-major. */
  assigns: Array<number | null>;
  /** Fraksi cakupan per sel 0..1 (null = 1, sel utuh); catatan parsial L-30. */
  fracs: Array<number | null>;
}

export interface IamsarProbMapCellResult {
  r: number;
  c: number;
  /** POC awal tercetak (fraksi 0..1 = pct/100). */
  initial: number;
  /** Penugasan sub-area 1..5 (null = tidak ditugaskan). */
  sub: number | null;
  /** Fraksi cakupan efektif (0..1). */
  frac: number;
  /** POC absolut setelah tiap hari (null = tidak terhitung, defect). */
  values: Array<number | null>;
  /** Hari (1-based) saat POC sel tetap. */
  unchangedDays: number[];
  defects: string[];
}

export interface IamsarProbMapDayResult {
  /** Hari (1-based). */
  day: number;
  /** Σ POC sel hari itu (null bila ada sel tidak terhitung). */
  totalOut: number | null;
  /** Σ peta ≠ POCt-new (baris 14) → tercatat, tanpa penimpaan. */
  mapMismatch: boolean;
  updatedCells: number;
  unchangedCells: number;
  /** Kolom dicari hari itu tapi tidak ada sel ditugaskan. */
  columnsWithoutCells: number[];
}

export interface IamsarProbMapChainResult {
  grid: {
    letter: string;
    size: number;
    figure: string;
    printedLabel: string;
    printedTotalPct: number;
  } | null;
  cells: IamsarProbMapCellResult[];
  days: IamsarProbMapDayResult[];
  /** Σ POC awal peta (fraksi) = printedTotalPct / 100. */
  sumInitial: number | null;
  /** Semua sel terhitung tanpa defect. */
  valid: boolean;
  defects: string[];
  mapMismatch: boolean;
}

/**
 * Toleransi peta standar — lebih longgar dari chain sub-area (1e-3) karena
 * nilai awal = TER CETAK dengan pembulatan (Σ init 99.80–100.08%) di sisi
 * pembulatan 3 desimal form.
 */
export const IAMSAR_PROB_MAP_TOL = 5e-3;

const num01 = (raw: number | null): number | null =>
  raw !== null && Number.isFinite(raw) && raw >= 0 && raw <= 1 ? raw : null;

/** Engine peta standar per sel — fungsi murni. */
export function computeIamsarProbMapChain(
  input: IamsarProbMapChainInput,
): IamsarProbMapChainResult {
  const grid = input.grid;
  if (!grid || grid.cells.length === 0) {
    return {
      grid: null,
      cells: [],
      days: [],
      sumInitial: null,
      valid: false,
      defects: [],
      mapMismatch: false,
    };
  }

  const defects: string[] = [];
  const dayCount = Math.max(input.podByDay.length, input.pocNewByDay.length);

  const cells: IamsarProbMapCellResult[] = grid.cells.map((cell, i) => {
    const assign = input.assigns[i] ?? null;
    let sub: number | null = null;
    if (assign !== null) {
      if (Number.isInteger(assign) && assign >= 1 && assign <= 5) sub = assign;
      else defects.push(`Penugasan sel r${cell.r + 1}c${cell.c + 1} tidak valid (harus c1..c5)`);
    }
    const rawFrac = input.fracs[i] ?? null;
    let frac = 1;
    if (rawFrac !== null) {
      const v = num01(rawFrac);
      if (v === null) defects.push(`Fraksi sel r${cell.r + 1}c${cell.c + 1} di luar 0..1`);
      else frac = v;
    }
    return {
      r: cell.r,
      c: cell.c,
      initial: cell.pct / 100,
      sub,
      frac,
      values: [] as Array<number | null>,
      unchangedDays: [] as number[],
      defects: [] as string[],
    };
  });

  const days: IamsarProbMapDayResult[] = [];
  for (let k = 1; k <= dayCount; k++) {
    const pods = input.podByDay[k - 1] ?? [];
    const pocNew = num01(input.pocNewByDay[k - 1] ?? null);
    const dayDefects = new Set<string>();
    let updatedCells = 0;
    let unchangedCells = 0;
    const columnsWithCells = new Set<number>();

    for (const cell of cells) {
      const prev = k === 1 ? cell.initial : cell.values[k - 2];
      const pod = cell.sub !== null ? pods[cell.sub - 1] ?? null : null;
      if (cell.sub !== null && pod !== null) columnsWithCells.add(cell.sub);
      if (pod === null) {
        // Sel tidak dicari hari itu (kolom kosong / tanpa penugasan) → POC tetap.
        cell.values.push(prev);
        cell.unchangedDays.push(k);
        unchangedCells++;
        continue;
      }
      const podV = num01(pod);
      if (podV === null) {
        cell.defects.push(`POD c${cell.sub} hari ${k} di luar 0..1`);
        dayDefects.add(`POD c${cell.sub} di luar 0..1 (hari ${k})`);
        cell.values.push(null);
        continue;
      }
      if (prev === null) {
        cell.values.push(null);
        continue;
      }
      cell.values.push(prev * (1 - cell.frac * podV));
      updatedCells++;
    }

    for (let j = 1; j <= 5; j++) {
      const pod = pods[j - 1] ?? null;
      if (pod !== null && !columnsWithCells.has(j)) {
        dayDefects.add(`Kolom c${j} dicari hari ${k} tapi tidak ada sel ditugaskan`);
      }
    }

    const computable = cells.every((cell) => cell.values[k - 1] !== null);
    const totalOut = computable
      ? cells.reduce((a, cell) => a + (cell.values[k - 1] as number), 0)
      : null;
    const mapMismatch =
      totalOut !== null && pocNew !== null && Math.abs(totalOut - pocNew) > IAMSAR_PROB_MAP_TOL;
    days.push({
      day: k,
      totalOut,
      mapMismatch,
      updatedCells,
      unchangedCells,
      columnsWithoutCells: Array.from({ length: 5 }, (_, j) => j + 1).filter((j) => {
        const pod = pods[j - 1] ?? null;
        return pod !== null && !columnsWithCells.has(j);
      }),
    });
    dayDefects.forEach((d) => defects.push(d));
  }

  return {
    grid: {
      letter: grid.letter,
      size: grid.size,
      figure: grid.figure,
      printedLabel: grid.printedLabel,
      printedTotalPct: grid.printedTotalPct,
    },
    cells,
    days,
    sumInitial: grid.printedTotalPct / 100,
    valid: defects.length === 0 && cells.every((cell) => cell.defects.length === 0),
    defects,
    mapMismatch: days.some((d) => d.mapMismatch),
  };
}
