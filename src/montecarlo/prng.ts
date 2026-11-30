/**
 * MONTE CARLO — PRNG deterministik (mulberry32) + sampel gaussian.
 *
 * Semua angka acak simulasi WAJIB lewat modul ini (bukan Math.random)
 * supaya seed sama → keluaran identik (uji reproduksi, spesifikasi §6.3).
 */

/** PRNG mulberry32 — mengembalikan fungsi penghasil uniform [0,1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Generator gaussian standar (Box-Muller, tanpa simpanan state silang). */
export function makeGaussian(uniform: () => number): () => number {
  let cached: number | null = null;
  return function gauss(): number {
    if (cached !== null) {
      const v = cached;
      cached = null;
      return v;
    }
    let u = 0;
    let v = 0;
    // hindari log(0): tarik ulang
    do {
      u = uniform();
    } while (u <= 1e-12);
    v = uniform();
    const r = Math.sqrt(-2.0 * Math.log(u));
    const theta = 2.0 * Math.PI * v;
    cached = r * Math.sin(theta);
    return r * Math.cos(theta);
  };
}

/**
 * Konversi probable error (radius lingkaran 50%) → sigma per sumbu.
 * Keputusan final §8 no.3: IAMSAR mendefinisikan X (E) sebagai radius yang
 * memuat posisi sebenarnya dengan peluang 50% pada distribusi normal
 * sirkular → sigma = X / 1.1774 (1.1774 = sqrt(2 ln 2)).
 * Mode alternatif '1d_median' memakai pembagi 0.6745 (median normal 1D)
 * untuk error skalar — disediakan sebagai uji sensitivitas.
 */
export function sigmaFromProbableError(pe: number, mode: 'iamsar_radial' | '1d_median'): number {
  if (!Number.isFinite(pe) || pe < 0) return 0;
  return mode === 'iamsar_radial' ? pe / 1.1774 : pe / 0.6745;
}

export const RADIAL_50_PCT = 1.1774; // sqrt(2 ln 2)
