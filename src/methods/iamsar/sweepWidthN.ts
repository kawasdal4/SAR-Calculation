/**
 * TABEL N-4…N-9 — SWEEP WIDTH IAMSAR (sub-tahap 6D).
 *
 * SUMBER RESMI (digitisasi 2026-11-21 dari PDF resmi milik pengguna,
 * docs/iamsar/IAMSAR_2022_Vol_II.pdf — dibaca pdftotext, hal. N-5…N-8):
 *  - Table N-4 – Sweep widths for merchant vessels (5 kolom visibilitas).
 *  - Table N-5 – Sweep widths for helicopters (3 altitud × 6 visibilitas).
 *  - Table N-6 – Sweep widths for fixed-wing aircraft (3 altitud × 6 vis).
 *  - Table N-7 – Weather correction factors (semua jenis fasilitas).
 *  - Table N-8 – Speed correction factors (helicopter & fixed-wing).
 *  - Table N-9 – Sweep widths for visual land search (flat, open terrain).
 *
 * SATUAN: modul menyimpan nilai NM (satuan kerja aplikasi); nilai km ada di
 * manual. Seluruh 314 pasangan (km, NM) hasil transkripsi diverifikasi
 * silang km × 0.53996 ≈ NM (scripts/verify_sweepwidth_n.py) — satu-satunya
 * meleset adalah pembulatan milik manual sendiri (N-9 aircraft >5700 kg,
 * 2000 ft, vis 5 NM: manual mencetak 2.9 NM untuk 5.2 km) dan NILAI CETAKAN
 * MANUAL itulah yang dipakai.
 *
 * ATURAN PEMAKAIAN (manual §4.6.7 & §5.3.6–5.3.7):
 *  - W = Wu × (seluruh faktor koreksi) — contoh resmi §4.6.7: liferaft
 *    6-person, vis 15 NM → Wu 6.2 NM (N-4); fw 0.9 (N-7) → W = 5.6 NM.
 *  - lookup* di bawah butir KOLOM EKSPLISIT (band visibilitas/altitud/
 *    kecepatan) — tanpa interpolasi, nilai apa adanya dari tabel.
 *  - selectVisibilityBandNm() adalah KONVENSI APLIKASI (kolom nominal
 *    terbesar ≤ visibilitas aktual; kolom terakhir N-5/N-6 = ">20 NM") —
 *    bukan kutipan manual; contoh manual memakai kecocokan kolom persis.
 *  - Footnote N-5/N-6: sweep width PIW pada altitud 150 m (500 ft) boleh
 *    dikali 4 bila dipastikan memakai PFD — diimplementasi sebagai opsi
 *    piwPfdKnown.
 *
 * MATRIX ad-hoc AusSAR (computeSweepWidth) TIDAK disentuh — profil AusSAR
 * dibekukan tests/baseline.
 */

// ============================================================================
// Tipe kolom & band
// ============================================================================

/** Band visibilitas tabel laut (N-4/N-9): 6/9/19/28/37 km = 3/5/10/15/20 NM. */
export type MarineVisibilityBandNm = 3 | 5 | 10 | 15 | 20;
/** Band visibilitas tabel udara (N-5/N-6): 1.9/5.6/9.3/18.5/27.8/>37 km. */
export type AirVisibilityBandNm = 1 | 3 | 5 | 10 | 15 | 20; // 20 = ">20 NM"
/** Altitud tabel udara (N-5/N-6): 150/300/600 m. */
export type AirAltitudeFt = 500 | 1000 | 2000;
/** Altitud tabel darat (N-9): 150/300/450/600 m. */
export type LandAltitudeFt = 500 | 1000 | 1500 | 2000;

const MARINE_VIS_BANDS: MarineVisibilityBandNm[] = [3, 5, 10, 15, 20];
const AIR_VIS_BANDS: AirVisibilityBandNm[] = [1, 3, 5, 10, 15, 20];

/**
 * KONVENSI APLIKASI (bukan kutipan manual): pilih band visibilitas nominal
 * terbesar yang ≤ visibilitas aktual. Contoh manual (§4.6.7) memakai
 * kecocokan kolom persis (15 NM → kolom 15). Visibilitas di atas band
 * tertinggi → band tertinggi (N-5/N-6 kolom terakhir memang ">20 NM").
 */
export function selectMarineVisibilityBandNm(visNm: number): MarineVisibilityBandNm {
  if (visNm < 0) throw new Error('Visibilitas tidak boleh negatif.');
  let band: MarineVisibilityBandNm = MARINE_VIS_BANDS[0];
  for (const b of MARINE_VIS_BANDS) if (visNm >= b) band = b;
  return band;
}

export function selectAirVisibilityBandNm(visNm: number): AirVisibilityBandNm {
  if (visNm < 0) throw new Error('Visibilitas tidak boleh negatif.');
  let band: AirVisibilityBandNm = AIR_VIS_BANDS[0];
  for (const b of AIR_VIS_BANDS) if (visNm >= b) band = b;
  return band;
}

// ============================================================================
// Table N-4 — merchant vessels (NM; altitud permukaan laut)
// ============================================================================

export type MarineObjectN4 =
  | 'piw'
  | 'liferaft-4'
  | 'liferaft-6'
  | 'liferaft-15'
  | 'liferaft-25'
  | 'boat-lt5m'
  | 'boat-7m'
  | 'boat-12m'
  | 'boat-24m';

/** Wu (NM) per kolom visibilitas [3, 5, 10, 15, 20] — Table N-4, hal. N-5. */
export const TABLE_N4_WU_NM: Record<MarineObjectN4, number[]> = {
  'piw': [0.4, 0.5, 0.6, 0.7, 0.7],
  'liferaft-4': [2.3, 3.2, 4.2, 4.9, 5.5],
  'liferaft-6': [2.5, 3.6, 5.0, 6.2, 6.9],
  'liferaft-15': [2.6, 4.0, 5.1, 6.4, 7.3],
  'liferaft-25': [2.7, 4.2, 5.2, 6.5, 7.5],
  'boat-lt5m': [1.1, 1.4, 1.9, 2.1, 2.3],
  'boat-7m': [2.0, 2.9, 4.3, 5.2, 5.8],
  'boat-12m': [2.8, 4.5, 7.6, 9.4, 11.6],
  'boat-24m': [3.2, 5.6, 10.7, 14.7, 18.1],
};

/** Wu Table N-4 (NM) untuk objek & band visibilitas eksplisit. */
export function lookupWuN4(object: MarineObjectN4, visBandNm: MarineVisibilityBandNm): number {
  return TABLE_N4_WU_NM[object][MARINE_VIS_BANDS.indexOf(visBandNm)];
}

// ============================================================================
// Table N-5 — helicopters (NM, 3 altitud × 6 visibilitas)
// ============================================================================

export type AirObjectN56 =
  | 'piw'
  | 'liferaft-1'
  | 'liferaft-4'
  | 'liferaft-6'
  | 'liferaft-8'
  | 'liferaft-10'
  | 'liferaft-15'
  | 'liferaft-20'
  | 'liferaft-25'
  | 'power-boat-lt5m'
  | 'power-boat-6m'
  | 'power-boat-10m'
  | 'power-boat-16m'
  | 'power-boat-24m'
  | 'sail-boat-5m'
  | 'sail-boat-8m'
  | 'sail-boat-12m'
  | 'sail-boat-15m'
  | 'sail-boat-21m'
  | 'sail-boat-25m'
  | 'ship-27-46m'
  | 'ship-46-91m'
  | 'ship-gt91m';

const AIR_VIS_INDEX = (band: AirVisibilityBandNm): number => AIR_VIS_BANDS.indexOf(band);

type AirTable = Record<AirObjectN56, Record<AirAltitudeFt, number[]>>;

/** Wu (NM) per altitud [500, 1000, 2000 ft] × vis [1, 3, 5, 10, 15, >20] — Table N-5, hal. N-5/N-6. */
export const TABLE_N5_WU_NM: AirTable = {
  'piw': { 500: [0.0, 0.1, 0.1, 0.1, 0.1, 0.1], 1000: [0.0, 0.1, 0.1, 0.1, 0.1, 0.1], 2000: [0.0, 0.0, 0.0, 0.0, 0.0, 0.1] },
  'liferaft-1': { 500: [0.4, 0.9, 1.2, 1.6, 1.8, 1.8], 1000: [0.4, 0.9, 1.2, 1.6, 1.8, 1.8], 2000: [0.2, 0.8, 1.2, 1.6, 1.8, 1.8] },
  'liferaft-4': { 500: [0.5, 1.2, 1.6, 2.2, 2.6, 2.8], 1000: [0.5, 1.2, 1.7, 2.3, 2.6, 2.9], 2000: [0.3, 1.2, 1.7, 2.3, 2.7, 3.0] },
  'liferaft-6': { 500: [0.5, 1.4, 1.9, 2.7, 3.2, 3.5], 1000: [0.5, 1.4, 2.0, 2.8, 3.2, 3.5], 2000: [0.3, 1.4, 2.0, 2.8, 3.3, 3.6] },
  'liferaft-8': { 500: [0.6, 1.5, 2.0, 2.8, 3.3, 3.7], 1000: [0.5, 1.5, 2.1, 2.9, 3.4, 3.8], 2000: [0.3, 1.5, 2.1, 3.0, 3.6, 3.9] },
  'liferaft-10': { 500: [0.6, 1.6, 2.2, 3.1, 3.6, 4.0], 1000: [0.5, 1.6, 2.2, 3.2, 3.7, 4.1], 2000: [0.3, 1.6, 2.3, 3.3, 3.9, 4.2] },
  'liferaft-15': { 500: [0.6, 1.7, 2.3, 3.3, 4.0, 4.4], 1000: [0.6, 1.7, 2.4, 3.5, 4.1, 4.5], 2000: [0.3, 1.7, 2.5, 3.6, 4.3, 4.7] },
  'liferaft-20': { 500: [0.6, 1.8, 2.6, 3.8, 4.6, 5.1], 1000: [0.6, 1.8, 2.7, 3.9, 4.7, 5.2], 2000: [0.4, 1.8, 2.7, 4.0, 4.9, 5.4] },
  'liferaft-25': { 500: [0.6, 1.9, 2.7, 4.1, 5.0, 5.6], 1000: [0.6, 1.9, 2.8, 4.2, 5.1, 5.7], 2000: [0.4, 1.9, 2.9, 4.3, 5.3, 5.9] },
  'power-boat-lt5m': { 500: [0.5, 1.2, 1.5, 1.9, 2.2, 2.3], 1000: [0.5, 1.2, 1.6, 2.1, 2.3, 2.5], 2000: [0.3, 1.3, 1.7, 2.3, 2.6, 2.7] },
  'power-boat-6m': { 500: [0.7, 2.0, 2.9, 4.3, 5.2, 5.8], 1000: [0.7, 2.1, 3.0, 4.4, 5.3, 5.9], 2000: [0.4, 2.1, 3.0, 4.5, 5.5, 6.1] },
  'power-boat-10m': { 500: [0.8, 2.5, 3.9, 6.2, 7.8, 9.0], 1000: [0.7, 2.6, 3.9, 6.3, 7.9, 9.1], 2000: [0.5, 2.6, 4.0, 6.4, 8.0, 9.3] },
  'power-boat-16m': { 500: [0.8, 3.1, 5.1, 9.2, 12.3, 14.7], 1000: [0.7, 3.1, 5.2, 9.2, 12.3, 14.8], 2000: [0.5, 3.0, 5.2, 9.3, 12.4, 14.9] },
  'power-boat-24m': { 500: [0.8, 3.3, 5.7, 10.8, 15.0, 18.4], 1000: [0.8, 3.3, 5.7, 10.9, 15.0, 18.5], 2000: [0.5, 3.2, 5.7, 10.9, 15.1, 18.5] },
  'sail-boat-5m': { 500: [0.7, 1.9, 2.7, 3.9, 4.7, 5.2], 1000: [0.6, 1.9, 2.8, 4.0, 4.8, 5.4], 2000: [0.4, 1.9, 2.8, 4.2, 5.0, 5.6] },
  'sail-boat-8m': { 500: [0.8, 2.4, 3.7, 5.7, 7.1, 8.2], 1000: [0.7, 2.5, 3.7, 5.8, 7.3, 8.3], 2000: [0.5, 2.5, 3.8, 6.0, 7.5, 8.6] },
  'sail-boat-12m': { 500: [0.8, 3.0, 4.9, 8.3, 11.3, 13.5], 1000: [0.7, 3.0, 4.9, 8.6, 11.4, 13.5], 2000: [0.5, 3.0, 4.9, 8.7, 11.4, 13.6] },
  'sail-boat-15m': { 500: [0.8, 3.1, 5.2, 9.5, 12.7, 15.3], 1000: [0.7, 3.1, 5.3, 9.5, 12.8, 15.4], 2000: [0.5, 3.1, 5.3, 9.6, 12.9, 15.5] },
  'sail-boat-21m': { 500: [0.8, 3.2, 5.5, 10.4, 14.1, 17.3], 1000: [0.8, 3.2, 5.6, 10.4, 14.2, 17.3], 2000: [0.5, 3.2, 5.6, 10.5, 14.3, 17.4] },
  'sail-boat-25m': { 500: [0.8, 3.3, 5.7, 11.0, 15.2, 18.7], 1000: [0.8, 3.3, 5.7, 11.0, 15.3, 18.8], 2000: [0.5, 3.2, 5.7, 11.1, 15.4, 18.9] },
  'ship-27-46m': { 500: [0.8, 3.4, 6.0, 12.2, 17.4, 21.9], 1000: [0.8, 3.4, 6.0, 12.2, 17.4, 21.9], 2000: [0.5, 3.3, 6.0, 12.2, 17.5, 22.0] },
  'ship-46-91m': { 500: [0.8, 3.4, 6.3, 13.6, 20.4, 26.6], 1000: [0.8, 3.4, 6.3, 13.6, 20.4, 26.6], 2000: [0.5, 3.4, 6.3, 13.6, 20.4, 26.6] },
  'ship-gt91m': { 500: [0.8, 3.5, 6.4, 14.3, 22.1, 29.8], 1000: [0.8, 3.5, 6.4, 14.3, 22.2, 29.8], 2000: [0.6, 3.4, 6.4, 14.3, 22.2, 29.8] },
};

export interface AirWuOptions {
  /** Footnote N-5/N-6: PIW @500 ft ×4 bila dipastikan memakai PFD. */
  piwPfdKnown?: boolean;
}

/** Wu Table N-5 (NM) — helicopter; kolom vis & altitud eksplisit. */
export function lookupWuN5(
  object: AirObjectN56,
  altitudeFt: AirAltitudeFt,
  visBandNm: AirVisibilityBandNm,
  opts: AirWuOptions = {},
): number {
  const wu = TABLE_N5_WU_NM[object][altitudeFt][AIR_VIS_INDEX(visBandNm)];
  // Footnote: hanya PIW pada 150 m (500 ft) yang boleh ×4 (PFD diketahui).
  if (object === 'piw' && opts.piwPfdKnown && altitudeFt === 500) return wu * 4;
  return wu;
}

// ============================================================================
// Table N-6 — fixed-wing aircraft (NM, 3 altitud × 6 visibilitas)
// ============================================================================

/** Wu (NM) per altitud × vis — Table N-6, hal. N-6/N-7. */
export const TABLE_N6_WU_NM: AirTable = {
  'piw': { 500: [0.0, 0.1, 0.1, 0.1, 0.1, 0.1], 1000: [0.0, 0.1, 0.1, 0.1, 0.1, 0.1], 2000: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0] },
  'liferaft-1': { 500: [0.3, 0.7, 0.9, 1.2, 1.4, 1.4], 1000: [0.3, 0.7, 0.9, 1.2, 1.4, 1.4], 2000: [0.1, 0.6, 0.9, 1.2, 1.4, 1.4] },
  'liferaft-4': { 500: [0.4, 1.0, 1.3, 1.8, 2.0, 2.2], 1000: [0.3, 1.0, 1.3, 1.8, 2.1, 2.3], 2000: [0.2, 0.9, 1.3, 1.9, 2.2, 2.3] },
  'liferaft-6': { 500: [0.4, 1.1, 1.5, 2.2, 2.5, 2.8], 1000: [0.4, 1.1, 1.6, 2.2, 2.6, 2.8], 2000: [0.2, 1.1, 1.6, 2.3, 2.7, 2.9] },
  'liferaft-8': { 500: [0.4, 1.2, 1.6, 2.3, 2.7, 2.9], 1000: [0.4, 1.2, 1.7, 2.4, 2.8, 3.0], 2000: [0.2, 1.2, 1.7, 2.5, 2.9, 3.2] },
  'liferaft-10': { 500: [0.4, 1.2, 1.7, 2.5, 2.9, 3.2], 1000: [0.4, 1.3, 1.8, 2.6, 3.0, 3.3], 2000: [0.2, 1.2, 1.8, 2.7, 3.1, 3.5] },
  'liferaft-15': { 500: [0.5, 1.3, 1.9, 2.7, 3.3, 3.6], 1000: [0.4, 1.4, 2.0, 2.8, 3.4, 3.7], 2000: [0.2, 1.4, 2.0, 3.0, 3.5, 3.9] },
  'liferaft-20': { 500: [0.5, 1.5, 2.1, 3.2, 3.8, 4.2], 1000: [0.4, 1.5, 2.2, 3.2, 3.9, 4.3], 2000: [0.4, 1.5, 2.2, 3.4, 4.0, 4.5] },
  'liferaft-25': { 500: [0.5, 1.6, 2.3, 3.4, 4.1, 4.6], 1000: [0.4, 1.6, 2.3, 3.5, 4.2, 4.7], 2000: [0.3, 1.6, 2.4, 3.6, 4.4, 4.9] },
  'power-boat-lt5m': { 500: [0.4, 0.9, 1.2, 1.5, 1.7, 1.8], 1000: [0.4, 1.0, 1.3, 1.7, 1.8, 2.0], 2000: [0.2, 1.0, 1.3, 1.8, 2.0, 2.2] },
  'power-boat-6m': { 500: [0.5, 1.7, 2.4, 3.6, 4.3, 4.8], 1000: [0.5, 1.7, 2.5, 3.7, 4.4, 5.0], 2000: [0.3, 1.7, 2.5, 3.8, 4.6, 5.1] },
  'power-boat-10m': { 500: [0.6, 2.1, 3.3, 5.3, 6.7, 7.7], 1000: [0.5, 2.2, 3.4, 5.4, 6.8, 7.8], 2000: [0.3, 2.2, 3.4, 5.5, 6.9, 8.0] },
  'power-boat-16m': { 500: [0.6, 2.7, 4.5, 8.1, 10.9, 13.1], 1000: [0.6, 2.7, 4.5, 8.2, 10.9, 13.1], 2000: [0.4, 2.6, 4.5, 8.3, 11.0, 13.3] },
  'power-boat-24m': { 500: [0.6, 2.8, 5.0, 9.8, 13.5, 16.7], 1000: [0.6, 2.8, 5.1, 9.8, 13.6, 16.7], 2000: [0.4, 2.8, 5.0, 9.8, 13.6, 16.8] },
  'sail-boat-5m': { 500: [0.5, 1.6, 2.2, 3.2, 3.9, 4.3], 1000: [0.5, 1.6, 2.3, 3.3, 4.0, 4.4], 2000: [0.3, 1.6, 2.3, 3.5, 4.1, 4.5] },
  'sail-boat-8m': { 500: [0.6, 2.0, 3.1, 4.9, 6.1, 7.0], 1000: [0.5, 2.1, 3.2, 5.0, 6.2, 7.1], 2000: [0.3, 2.1, 3.3, 5.2, 6.4, 7.3] },
  'sail-boat-12m': { 500: [0.6, 2.6, 4.3, 7.6, 10.0, 11.9], 1000: [0.6, 2.6, 4.3, 7.6, 10.9, 12.0], 2000: [0.4, 2.5, 4.3, 7.7, 10.1, 12.1] },
  'sail-boat-15m': { 500: [0.6, 2.7, 4.6, 8.4, 11.3, 13.7], 1000: [0.6, 2.7, 4.6, 8.5, 11.4, 13.7], 2000: [0.4, 2.7, 4.6, 8.6, 11.5, 13.9] },
  'sail-boat-21m': { 500: [0.6, 2.8, 4.9, 9.3, 12.7, 15.5], 1000: [0.6, 2.8, 4.9, 9.3, 12.8, 15.6], 2000: [0.4, 2.7, 4.9, 9.4, 12.9, 15.7] },
  'sail-boat-25m': { 500: [0.6, 2.8, 5.1, 9.9, 13.7, 17.0], 1000: [0.6, 2.8, 5.1, 9.9, 13.8, 17.0], 2000: [0.4, 2.8, 5.1, 10.0, 13.9, 17.1] },
  'ship-27-46m': { 500: [0.6, 2.9, 5.4, 11.1, 15.9, 20.1], 1000: [0.6, 2.9, 5.4, 11.1, 15.9, 20.1], 2000: [0.4, 2.9, 5.4, 11.1, 16.0, 20.1] },
  'ship-46-91m': { 500: [0.6, 3.0, 5.7, 12.5, 18.9, 24.7], 1000: [0.6, 3.0, 5.7, 12.5, 18.9, 24.7], 2000: [0.4, 3.0, 5.7, 12.5, 18.9, 24.7] },
  'ship-gt91m': { 500: [0.7, 3.0, 5.8, 13.2, 20.6, 27.9], 1000: [0.6, 3.0, 5.8, 13.2, 20.6, 27.9], 2000: [0.5, 3.0, 5.8, 13.2, 20.7, 27.9] },
};

/** Wu Table N-6 (NM) — fixed-wing; kolom vis & altitud eksplisit. */
export function lookupWuN6(
  object: AirObjectN56,
  altitudeFt: AirAltitudeFt,
  visBandNm: AirVisibilityBandNm,
  opts: AirWuOptions = {},
): number {
  const wu = TABLE_N6_WU_NM[object][altitudeFt][AIR_VIS_INDEX(visBandNm)];
  if (object === 'piw' && opts.piwPfdKnown && altitudeFt === 500) return wu * 4;
  return wu;
}

// ============================================================================
// Table N-7 — weather correction factors (semua jenis fasilitas)
// ============================================================================

/** Band cuaca N-7 (angin ATAU laut — pakai kondisi lebih buruk, manual). */
export type WeatherBandN7 = 'calm' | 'moderate' | 'severe';
/** Kelompok objek kolom N-7. */
export type ObjectClassN7 = 'piw-raft-small-boat' | 'other';

/** fw per band cuaca — Table N-7, hal. N-7. */
const TABLE_N7_FW: Record<WeatherBandN7, Record<ObjectClassN7, number>> = {
  calm: { 'piw-raft-small-boat': 1.0, other: 1.0 },
  moderate: { 'piw-raft-small-boat': 0.5, other: 0.9 },
  severe: { 'piw-raft-small-boat': 0.25, other: 0.9 },
};

/**
 * fw Table N-7 (angin 0–15/15–25/>25 kts atau laut 0–3/3–5/>5 ft; kolom kiri
 * = person in water, raft, atau boat <10 m (33 ft)).
 */
export function lookupFwN7(weather: WeatherBandN7, objectClass: ObjectClassN7): number {
  return TABLE_N7_FW[weather][objectClass];
}

// ============================================================================
// Table N-8 — speed correction factors (helicopter & fixed-wing)
// ============================================================================

export type FacilityN8 = 'fixed-wing' | 'helicopter';
/** Band kecepatan pencarian: fixed-wing ≤150/180/210 kts; heli ≤60/90/120/140 kts. */
export type SpeedBandN8Fw = 150 | 180 | 210;
export type SpeedBandN8Heli = 60 | 90 | 120 | 140;

export type ObjectClassN8 =
  | 'piw'
  | 'raft-1-4'
  | 'raft-6-25'
  | 'power-boat-lt8m'
  | 'power-boat-10m'
  | 'power-boat-16m'
  | 'power-boat-24m'
  | 'sail-boat-lt8m'
  | 'sail-boat-12m'
  | 'sail-boat-25m'
  | 'ship-gt27m';

// Kolom: fw [≤150, 180, 210], heli [≤60, 90, 120, 140] — Table N-8, hal. N-8.
const TABLE_N8_FW: Record<ObjectClassN8, [number, number, number]> = {
  'piw': [1.2, 1.0, 0.9],
  'raft-1-4': [1.1, 1.0, 0.9],
  'raft-6-25': [1.1, 1.0, 0.9],
  'power-boat-lt8m': [1.1, 1.0, 0.9],
  'power-boat-10m': [1.1, 1.0, 0.9],
  'power-boat-16m': [1.1, 1.0, 1.0],
  'power-boat-24m': [1.1, 1.0, 1.0],
  'sail-boat-lt8m': [1.1, 1.0, 0.9],
  'sail-boat-12m': [1.1, 1.0, 1.0],
  'sail-boat-25m': [1.1, 1.0, 1.0],
  'ship-gt27m': [1.0, 1.0, 1.0],
};
const TABLE_N8_HELI: Record<ObjectClassN8, [number, number, number, number]> = {
  'piw': [1.5, 1.0, 0.8, 0.7],
  'raft-1-4': [1.3, 1.0, 0.9, 0.8],
  'raft-6-25': [1.2, 1.0, 0.9, 0.8],
  'power-boat-lt8m': [1.2, 1.0, 0.9, 0.8],
  'power-boat-10m': [1.1, 1.0, 0.9, 0.9],
  'power-boat-16m': [1.1, 1.0, 0.9, 0.9],
  'power-boat-24m': [1.1, 1.0, 1.0, 0.9],
  'sail-boat-lt8m': [1.2, 1.0, 0.9, 0.9],
  'sail-boat-12m': [1.1, 1.0, 0.9, 0.9],
  'sail-boat-25m': [1.1, 1.0, 1.0, 0.9],
  'ship-gt27m': [1.1, 1.0, 1.0, 0.9],
};

/** fs Table N-8 (NM per band kecepatan eksplisit) untuk pesawat. */
export function lookupFsN8(
  facility: FacilityN8,
  objectClass: ObjectClassN8,
  speedBand: SpeedBandN8Fw | SpeedBandN8Heli,
): number {
  if (facility === 'fixed-wing') {
    const row = TABLE_N8_FW[objectClass];
    const i = ([150, 180, 210] as number[]).indexOf(speedBand);
    if (i < 0) throw new Error('Table N-8 fixed-wing: band kecepatan 150/180/210 kts.');
    return row[i];
  }
  const row = TABLE_N8_HELI[objectClass];
  const i = ([60, 90, 120, 140] as number[]).indexOf(speedBand);
  if (i < 0) throw new Error('Table N-8 helicopter: band kecepatan 60/90/120/140 kts.');
  return row[i];
}

// ============================================================================
// Table N-9 — visual land search (flat, open terrain; NM)
// ============================================================================

export type LandObjectN9 = 'person' | 'vehicle' | 'aircraft-lt5700kg' | 'aircraft-gt5700kg';

/** Wu (NM) per altitud [500, 1000, 1500, 2000 ft] × vis [3, 5, 10, 15, 20]; null = "—" (manual tidak memberi nilai). Table N-9, hal. N-8. */
export const TABLE_N9_WU_NM: Record<LandObjectN9, Partial<Record<LandAltitudeFt, (number | null)[]>>> = {
  'person': { 500: [0.4, 0.4, 0.5, 0.5, 0.5], 1000: [0.4, 0.4, 0.5, 0.5, 0.5] },
  'vehicle': {
    500: [0.9, 1.3, 1.3, 1.3, 1.3],
    1000: [1.0, 1.4, 1.4, 1.5, 1.5],
    1500: [1.0, 1.4, 1.7, 1.7, 1.7],
    2000: [1.0, 1.5, 2.0, 2.0, 2.0],
  },
  'aircraft-lt5700kg': {
    500: [1.0, 1.4, 1.4, 1.4, 1.4],
    1000: [1.0, 1.5, 1.5, 1.6, 1.6],
    1500: [1.0, 1.5, 1.8, 1.8, 1.8],
    2000: [1.0, 1.6, 2.0, 2.0, 2.0],
  },
  'aircraft-gt5700kg': {
    500: [1.2, 2.0, 2.2, 2.2, 2.2],
    1000: [1.8, 2.7, 3.0, 3.0, 3.0],
    1500: [2.0, 2.8, 3.2, 3.2, 3.2],
    2000: [2.2, 2.9, 3.5, 3.5, 3.5],
  },
};

/**
 * Wu Table N-9 (NM); mengembalikan null bila manual memberi "—" (person pada
 * 450/600 m / 1500/2000 ft) — JANGAN mengarang nilai.
 */
export function lookupWuN9(
  object: LandObjectN9,
  altitudeFt: LandAltitudeFt,
  visBandNm: MarineVisibilityBandNm,
): number | null {
  const row = TABLE_N9_WU_NM[object][altitudeFt];
  if (!row) return null;
  const v = row[MARINE_VIS_BANDS.indexOf(visBandNm)];
  return v === undefined ? null : v;
}

// ============================================================================
// Rantai koreksi — §4.6.7: W = Wu × (seluruh faktor koreksi)
// ============================================================================

/**
 * Corrected sweep width W = Wu × fw × fs (fs opsional — hanya fasilitas
 * udara, Table N-8). Contoh resmi §4.6.7: 6.2 × 0.9 = 5.58 → 5.6 NM.
 */
export function computeCorrectedSweepWidthNm(wuNm: number, fw: number, fs?: number): number {
  if (wuNm < 0 || fw <= 0 || (fs !== undefined && fs <= 0)) {
    throw new Error('Wu/fw/fs tidak valid (harus ≥ 0; faktor > 0).');
  }
  return wuNm * fw * (fs ?? 1);
}
