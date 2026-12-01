/**
 * DIGITIZE FIGURE I-1 & I-12 (Appendix I — National SAR Manual / AusSAR, AL1/04).
 *
 * Kedua figure di PDF adalah GRAFIK tanpa nilai tercetak. Representasi
 * digitize-nya:
 *
 *   - Figure I-1 Local Wind Current Graph: linear — wind current (kn) =
 *     0.036 × kecepatan angin (kn). Titik referensi kurva: 10 kn → 0.36 kn,
 *     20 kn → 0.72 kn, 30 kn → 1.08 kn. Divergence angle dari lingkaran
 *     Figure I-1: 0° untuk |lat| ≤ 10°, 30° untuk |lat| > 10° (dirotasi ke
 *     ekuator dari downwind; arah rotasi mengikuti hemisphere).
 *     Implementasi perhitungan: calculations.windCurrentDrift / windCurrentDivergence.
 *
 *   - Figure I-12 Probability of Detection: kurva POD vs Coverage factor (C)
 *     untuk Search 1-5. Tidak ada nilai tercetak di PDF; lookup di bawah
 *     di-sample dari kurva (fit polinomial Excel POD.xls pada
 *     tables.readFigureI12) pada grid C = 0.2 .. 2.0 langkah 0.2 — dasar
 *     lookup nilai POD untuk worksheet (WS 1/2/8/3, search plan).
 */

import { readFigureI12, type SearchNumber } from './tables';

export const FIGURE_I1_SOURCE =
  'National SAR Manual (AMSA), Appendix I, Figure I-1 — Local Wind Current Graph, hal. I-2';

export const FIGURE_I12_SOURCE =
  'National SAR Manual (AMSA), Appendix I, Figure I-12 — Probability of Detection, hal. I-11';

/** Titik sampel kurva Figure I-1 (angin kn → wind current kn). */
export const FIGURE_I1_POINTS: Array<{ windKn: number; currentKn: number }> = [
  { windKn: 0, currentKn: 0 },
  { windKn: 10, currentKn: 0.36 },
  { windKn: 20, currentKn: 0.72 },
  { windKn: 30, currentKn: 1.08 },
  { windKn: 40, currentKn: 1.44 },
  { windKn: 50, currentKn: 1.8 },
];

/** Divergence angle Figure I-1 per rentang lintang (absolut, derajat). */
export const FIGURE_I1_DIVERGENCE: Array<{ latMaxDeg: number; divergenceDeg: number }> = [
  { latMaxDeg: 10, divergenceDeg: 0 },
  { latMaxDeg: 90, divergenceDeg: 30 },
];

/** Grid coverage factor tabel sampel Figure I-12 (C = 0.2 s.d. 2.0). */
export const FIGURE_I12_COVERAGE_GRID = [0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6, 1.8, 2.0] as const;

export const SEARCH_NUMBERS: SearchNumber[] = [1, 2, 3, 4, 5];

/**
 * Tabel sampel digitize Figure I-12: POD (%) per nomor pencarian × coverage.
 * Baris = search number, kolom = coverage factor grid di atas.
 */
export const FIGURE_I12_POD_TABLE: Record<SearchNumber, number[]> = {
  1: FIGURE_I12_COVERAGE_GRID.map((c) => Math.round(readFigureI12(c, 1) * 10) / 10),
  2: FIGURE_I12_COVERAGE_GRID.map((c) => Math.round(readFigureI12(c, 2) * 10) / 10),
  3: FIGURE_I12_COVERAGE_GRID.map((c) => Math.round(readFigureI12(c, 3) * 10) / 10),
  4: FIGURE_I12_COVERAGE_GRID.map((c) => Math.round(readFigureI12(c, 4) * 10) / 10),
  5: FIGURE_I12_COVERAGE_GRID.map((c) => Math.round(readFigureI12(c, 5) * 10) / 10),
};

/**
 * Lookup POD (%) Figure I-12 dari tabel sampel — interpolasi linear antar
 * titik grid (nilai pada grid eksak sama dengan kurva). Untuk nilai worksheet
 * gunakan tables.readFigureI12 (kurva kontinu); fungsi ini untuk
 * verifikasi panel / AI lookup tool.
 */
export function lookupFigureI12Pod(coverage: number, search: SearchNumber): number {
  const grid = FIGURE_I12_COVERAGE_GRID as readonly number[];
  const row = FIGURE_I12_POD_TABLE[search];
  const c = Math.min(Math.max(coverage, 0), 2);
  if (c <= 0) return 0;
  for (let i = 0; i < grid.length - 1; i++) {
    const [lo, hi] = [grid[i], grid[i + 1]];
    if (c <= hi) {
      const t = (c - lo) / (hi - lo);
      return row[i] + t * (row[i + 1] - row[i]);
    }
  }
  return row[row.length - 1];
}
