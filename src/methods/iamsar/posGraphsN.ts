/**
 * GRAF CUMULATIVE POS IAMSAR — Figure N-11 & N-12 (App. N hal. N-18, PDF
 * p.460) — sub-tahap 6G.
 *
 * SUMBER RESMI (digitisasi 2026-11-21 dari PDF resmi milik pengguna,
 * upload/iamsar 2022 vol 2.pdf):
 *
 * VERIFIED (teks cetak):
 *  - Judul kedua graf: "Cumulative probability of success for optimal searches
 *    of point datums" (N-11) / "…along line datums" (N-12) — graf berlaku
 *    untuk PENCARIAN OPTIMAL (alokasi effort optimal, Bab 4), BUKAN POS
 *    pencarian tunggal arbitrer — catatan ini di-echo pada setiap hasil.
 *  - Sumbu: Cumulative POS 0-100% vs Cumulative relative effort (N-11: 0-100;
 *    N-12: 0-25); dua kurva berlabel "Ideal search conditions" (atas) dan
 *    "Normal search conditions" (bawah).
 *
 * APPROX (terbaca dari graf — analisis piksel 200 dpi,
 * scripts/measure_figN11N12.py + scripts/figN11N12_curves.json):
 *  - Kalibrasi sumbu dari label (residu ≤ ~2.9 px). Kurva dilacak per kolom
 *    dengan aturan: gridline 10% diganti bila run murni (w≤2), run lebar
 *    (kurva menyatu gridline) dipertahankan; monotonik ketat; panah/teks
 *    label ditolak. Anchor tiap 0.5 effort (provenance 0.25 di JSON).
 *  - SATURASI (konvensi aplikasi, dilabeli): pada effort melampaui jangkauan
 *    terukur, kurva dikembalikan pada anchor terakhir dengan flag
 *    `saturated: true` (kurva monotonik jenuh; graf menunjukkan penyatuannya
 *    dengan bingkai 100%). Di luar sumbu graf (N-11 > 100; N-12 > 25) → null.
 */

export type CumulativePosConditions = 'ideal' | 'normal';

export interface CumulativePosResult {
  figure: 'N-11' | 'N-12';
  conditions: CumulativePosConditions;
  /** Cumulative relative effort yang diminta. */
  relativeEffort: number;
  /** Cumulative POS persen (0-100) dari graf. */
  posPercent: number;
  /** POS dalam fraksi 0-1 (kebiasaan pakai Bab 4). */
  posFraction: number;
  /** true bila effort melampaui jangkauan terukur kurva (nilai jenuh). */
  saturated: boolean;
  /** Catatan wajib dari judul graf. */
  note: string;
}

/** Figure N-11 (point datums) — [relative effort, cumulative POS %]. */
export const N11_POINT_CURVES: Record<CumulativePosConditions, Array<[number, number]>> = {
  ideal: [
    [0, 0.0],
    [1.25, 15.01],
    [1.5, 21.36],
    [1.75, 24.36],
    [2, 27.21],
    [2.5, 32.49],
    [3, 37.13],
    [3.5, 41.27],
    [4, 44.98],
    [4.5, 48.4],
    [5, 50.97],
    [5.5, 53.82],
    [6, 56.53],
    [6.5, 58.96],
    [7, 61.17],
    [7.5, 63.38],
    [8, 65.31],
    [8.5, 67.17],
    [9, 68.81],
    [9.5, 70.38],
    [10, 71.88],
    [10.5, 73.23],
    [11, 74.44],
    [11.5, 75.73],
    [12, 76.87],
    [12.5, 78.01],
    [13, 79.01],
    [13.5, 80.08],
    [14.5, 81.65],
    [14.75, 82.08],
    [15, 82.43],
    [15.5, 83.29],
    [16, 83.93],
    [16.5, 84.65],
    [17, 85.22],
    [17.5, 85.86],
    [18, 86.43],
    [18.5, 86.93],
    [19, 87.5],
    [19.5, 88.0],
    [22.25, 90.35],
    [24.25, 91.78],
    [24.5, 91.92],
    [24.75, 92.07],
    [25, 92.21],
    [25.25, 92.35],
    [25.5, 92.49],
    [25.75, 92.64],
    [26, 92.78],
    [26.25, 92.92],
    [26.5, 93.06],
    [26.75, 93.14],
    [27, 93.28],
    [27.25, 93.42],
    [27.5, 93.56],
    [27.75, 93.64],
    [28, 93.78],
    [28.5, 93.99],
    [29, 94.14],
    [29.5, 94.35],
    [30, 94.56],
    [30.5, 94.78],
    [31, 94.92],
    [31.5, 95.13],
    [32, 95.28],
    [32.5, 95.42],
    [33, 95.56],
    [33.5, 95.78],
    [34, 95.92],
    [34.5, 96.06],
    [35, 96.2],
    [35.5, 96.28],
    [36, 96.42],
    [36.5, 96.56],
    [37, 96.63],
    [37.5, 96.78],
    [38, 96.85],
    [38.5, 96.99],
    [39, 97.06],
    [39.5, 97.13],
    [40.25, 97.28],
    [40.5, 97.35],
    [41, 97.42],
    [41.5, 97.49],
    [42, 97.56],
    [42.5, 97.63],
    [43, 97.77],
    [43.5, 97.77],
    [44, 97.84],
    [44.5, 97.92],
    [45, 97.99],
    [45.5, 98.06],
    [46, 98.13],
    [46.5, 98.2],
    [47, 98.2],
    [47.5, 98.27],
    [48, 98.34],
    [48.5, 98.34],
    [49, 98.49],
    [49.5, 98.49],
    [50.25, 98.56],
    [50.5, 98.56],
    [51, 98.63],
    [51.5, 98.63],
    [52, 98.7],
    [52.5, 98.77],
    [53, 98.77],
    [53.5, 98.77],
    [54, 98.77],
    [54.5, 98.77],
    [55.25, 98.77],
  ],
  normal: [
    [0, 0.0],
    [1.25, 15.01],
    [1.5, 17.58],
    [1.75, 20.01],
    [2, 22.07],
    [2.5, 26.21],
    [3, 29.99],
    [3.5, 32.99],
    [4, 35.99],
    [4.5, 38.7],
    [5, 40.77],
    [5.5, 43.12],
    [6, 45.26],
    [6.5, 47.33],
    [7, 49.19],
    [7.5, 51.04],
    [8, 52.75],
    [8.5, 54.32],
    [9, 55.89],
    [9.5, 57.32],
    [10, 58.6],
    [10.5, 59.96],
    [11, 61.03],
    [11.5, 62.31],
    [12, 63.31],
    [12.5, 64.45],
    [13, 65.45],
    [13.5, 66.45],
    [14, 67.31],
    [14.5, 68.24],
    [15.5, 70.09],
    [16.5, 71.45],
    [16.75, 71.8],
    [17, 72.02],
    [17.25, 72.45],
    [17.5, 72.73],
    [18, 73.44],
    [18.5, 74.09],
    [19, 74.73],
    [19.5, 75.3],
    [20, 75.87],
    [20.5, 76.44],
    [21, 77.01],
    [21.5, 77.58],
    [22, 78.08],
    [22.5, 78.58],
    [23.25, 79.3],
    [23.75, 80.08],
    [24, 80.08],
    [24.5, 80.36],
    [25.75, 81.44],
    [26.25, 81.79],
    [26.5, 82.01],
    [26.75, 82.22],
    [27, 82.36],
    [27.5, 82.72],
    [28, 83.08],
    [28.5, 83.43],
    [29, 83.72],
    [29.5, 84.0],
    [30, 84.36],
    [30.5, 84.65],
    [31, 84.93],
    [31.5, 85.22],
    [32, 85.57],
    [32.5, 85.79],
    [33, 86.07],
    [33.5, 86.36],
    [34, 86.57],
    [34.5, 86.86],
    [35, 87.07],
    [35.5, 87.36],
    [36, 87.57],
    [36.5, 87.78],
    [37, 88.0],
    [37.5, 88.21],
    [42, 90.07],
    [43.25, 90.35],
    [47.75, 91.64],
    [48, 91.71],
    [48.25, 91.78],
    [48.5, 91.85],
    [48.75, 91.92],
    [49, 92.0],
    [49.25, 92.07],
    [49.5, 92.14],
    [49.75, 92.14],
    [50.25, 92.28],
    [50.5, 92.35],
    [50.75, 92.42],
    [51, 92.49],
    [51.25, 92.49],
    [51.5, 92.57],
    [51.75, 92.64],
    [52, 92.71],
    [52.25, 92.78],
    [52.5, 92.78],
    [52.75, 92.85],
    [53, 92.92],
    [53.25, 92.99],
    [53.5, 92.99],
    [53.75, 93.06],
    [54, 93.14],
    [54.25, 93.14],
    [54.5, 93.21],
    [54.75, 93.28],
    [55.25, 93.35],
    [55.5, 93.42],
    [55.75, 93.49],
    [56, 93.49],
    [56.25, 93.56],
    [56.5, 93.64],
    [56.75, 93.71],
    [57, 93.71],
    [57.25, 93.78],
    [57.5, 93.78],
    [58, 93.92],
    [58.5, 93.99],
    [59, 94.06],
    [59.5, 94.14],
    [60.25, 94.28],
    [60.5, 94.35],
    [61, 94.42],
    [61.5, 94.49],
    [62, 94.56],
    [62.5, 94.64],
    [63, 94.71],
    [63.5, 94.78],
    [64, 94.85],
    [64.5, 94.92],
    [65, 94.99],
    [65.5, 95.06],
    [66, 95.13],
    [66.5, 95.2],
    [67, 95.28],
    [67.5, 95.35],
    [68, 95.35],
    [68.5, 95.49],
    [69, 95.49],
    [69.5, 95.56],
    [70.25, 95.63],
    [70.5, 95.7],
    [71, 95.78],
    [71.5, 95.85],
    [72, 95.85],
    [72.5, 95.92],
    [73, 95.99],
    [73.5, 96.06],
    [74, 96.06],
    [74.5, 96.13],
    [75, 96.2],
    [75.5, 96.2],
    [76, 96.28],
    [76.5, 96.35],
    [77, 96.35],
    [77.5, 96.42],
    [78, 96.49],
    [78.5, 96.49],
    [79, 96.56],
    [79.5, 96.56],
    [80, 96.63],
    [80.5, 96.7],
    [81, 96.7],
    [81.5, 96.78],
    [82, 96.78],
    [82.5, 96.85],
    [83, 96.92],
    [83.5, 96.92],
    [84, 96.92],
    [84.5, 96.99],
    [85, 97.06],
    [85.5, 97.06],
    [86, 97.13],
    [86.5, 97.13],
    [87, 97.2],
    [87.5, 97.2],
    [88, 97.28],
    [88.5, 97.28],
    [89, 97.35],
    [89.5, 97.35],
    [90, 97.35],
    [90.5, 97.42],
    [91, 97.42],
    [91.5, 97.49],
    [92, 97.49],
    [92.5, 97.49],
    [93, 97.56],
    [93.5, 97.56],
    [94, 97.63],
    [94.5, 97.63],
    [95, 97.63],
    [95.5, 97.7],
    [96, 97.7],
    [96.5, 97.77],
    [97, 97.77],
    [97.5, 97.77],
    [98, 97.84],
    [98.5, 97.84],
    [99, 97.84],
    [99.5, 97.92],
    [99.75, 97.92],
  ],
};

/** Figure N-12 (line datums) — [relative effort, cumulative POS %]. */
export const N12_LINE_CURVES: Record<CumulativePosConditions, Array<[number, number]>> = {
  ideal: [
    [0, 0.0],
    [0.5, 21.31],
    [1.25, 44.47],
    [1.5, 50.41],
    [2.25, 64.45],
    [2.5, 68.18],
    [3.25, 77.45],
    [3.5, 79.66],
    [4.25, 85.33],
    [4.5, 86.92],
    [5.75, 92.31],
    [6.25, 93.76],
    [6.5, 94.45],
    [6.75, 95.01],
    [7.25, 95.98],
    [7.5, 96.32],
    [8.25, 97.36],
    [8.5, 97.57],
    [8.75, 97.84],
  ],
  normal: [
    [0, 0.0],
    [0.5, 18.06],
    [1.25, 35.9],
    [1.5, 40.53],
    [2.25, 51.59],
    [2.5, 54.7],
    [3.25, 62.65],
    [3.5, 64.73],
    [4.5, 72.19],
    [4.75, 73.71],
    [5.25, 76.34],
    [5.5, 77.66],
    [6.25, 79.66],
    [6.5, 81.8],
    [7.25, 84.36],
    [7.5, 85.12],
    [8.25, 87.13],
    [8.5, 87.68],
    [9.5, 90.03],
    [9.75, 90.24],
    [10.75, 91.76],
    [11.25, 92.45],
    [11.5, 92.8],
    [11.75, 93.07],
    [12.25, 93.69],
    [12.5, 93.9],
    [13.25, 94.59],
    [13.5, 94.87],
    [14.25, 95.42],
    [14.5, 95.56],
    [15.25, 96.05],
    [15.5, 96.25],
    [16.25, 96.6],
    [16.5, 96.81],
    [17.25, 97.15],
    [17.5, 97.22],
    [18.25, 97.5],
    [18.5, 97.57],
    [19.25, 97.84],
    [19.5, 97.84],
  ],
};

/** Batas sumbu & jangkauan terukur per kurva (saturation metadata). */
export const CUMULATIVE_POS_LIMITS = {
  'N-11': {
    axisMaxEffort: 100,
    measuredMax: { ideal: 55.25, normal: 99.75 }, // menyatu dengan bingkai atas graf (POS >= ~98.8); habis bersama sumbu graf (effort 100)
  },
  'N-12': {
    axisMaxEffort: 25,
    measuredMax: { ideal: 8.75, normal: 19.5 }, // menyatu dengan bingkai atas graf (POS >= ~98.6); menyatu dengan bingkai atas graf (POS >= ~98)
  },
} as const;

const OPTIMAL_NOTE =
  'Figure N-11/N-12 berlaku untuk PENCARIAN OPTIMAL (alokasi effort optimal, Bab 4) - bukan POS pencarian tunggal arbitrer.';

function interp(table: Array<[number, number]>, x: number): number {
  for (let i = 1; i < table.length; i++) {
    const [x0, y0] = table[i - 1];
    const [x1, y1] = table[i];
    if (x <= x1) {
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return table[table.length - 1][1];
}

function lookupCurve(
  figure: 'N-11' | 'N-12',
  table: Array<[number, number]>,
  axisMaxEffort: number,
  measuredMax: number,
  relativeEffort: number,
  conditions: CumulativePosConditions,
): CumulativePosResult | null {
  if (!Number.isFinite(relativeEffort) || relativeEffort < 0) {
    throw new Error('Cumulative relative effort tidak valid (harus >= 0).');
  }
  if (relativeEffort > axisMaxEffort) return null;
  const saturated = relativeEffort > measuredMax;
  const posPercent = saturated
    ? table[table.length - 1][1]
    : interp(table, relativeEffort);
  return {
    figure,
    conditions,
    relativeEffort,
    posPercent,
    posFraction: posPercent / 100,
    saturated,
    note: saturated
      ? `${OPTIMAL_NOTE} Nilai jenuh: pada effort > ${measuredMax} kurva menyatu dengan bingkai 100% pada graf (POS >= nilai ini).`
      : OPTIMAL_NOTE,
  };
}

/** Figure N-11 — cumulative POS untuk pencarian optimal pada point datums. */
export function lookupCumulativePosPoint(
  relativeEffort: number,
  conditions: CumulativePosConditions = 'normal',
): CumulativePosResult | null {
  return lookupCurve('N-11', N11_POINT_CURVES[conditions], 100,
    CUMULATIVE_POS_LIMITS['N-11'].measuredMax[conditions], relativeEffort, conditions);
}

/** Figure N-12 — cumulative POS untuk pencarian optimal pada line datums. */
export function lookupCumulativePosLine(
  relativeEffort: number,
  conditions: CumulativePosConditions = 'normal',
): CumulativePosResult | null {
  return lookupCurve('N-12', N12_LINE_CURVES[conditions], 25,
    CUMULATIVE_POS_LIMITS['N-12'].measuredMax[conditions], relativeEffort, conditions);
}
