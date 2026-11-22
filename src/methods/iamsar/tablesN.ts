/**
 * TABEL N-1, N-2, N-3 — IAMSAR Manual Vol II (2022), Appendix N, hal. N-4.
 * (Sub-tahap 6C — komponen X & Y pada worksheet Total probable error of
 * position (E), Appendix K hal. K-31.)
 *
 * SUMBER RESMI (digitisasi 2026-11-21 dari PDF resmi yang diunggah pengguna,
 * salinan lokal docs/iamsar/IAMSAR_2022_Vol_II.pdf — dibaca pdftotext):
 *  - Table N-1 – Navigational fix errors
 *  - Table N-2 – Fix errors by craft type (dipakai bila sarana navigasi
 *    tidak diketahui)
 *  - Table N-3 – Dead reckoning errors (persen dari jarak DR sejak fix
 *    terakhir)
 *
 * ATURAN (referenceTables.ts / aturan repo):
 *  - Nilai ini VERIFIED terhadap hal. N-4 dan BOLEH dipakai hasil final
 *    untuk komponen fix/DR error.
 *  - DILARANG menginterpolasi atau mengarang nilai di luar tabel.
 *  - Penamaan asli IAMSAR dipertahankan (Table N-1/N-2/N-3).
 */

/** Sarana navigasi pada Table N-1. */
export type FixMeansN1 =
  | 'gnss'
  | 'radar'
  | 'visual-3line'
  | 'celestial-3line'
  | 'marine-radio-beacon'
  | 'loran-c'
  | 'ins'
  | 'vor'
  | 'tacan';

/**
 * Table N-1 – Navigational fix errors (NM).
 * Catatan kondisional (tidak berupa angka tetap):
 *  - `ins`: "0.5 NM per flight hour without position update" → butuh jam
 *    terbang tanpa pembaruan posisi (lihat lookupFixErrorN1).
 *  - `vor` / `tacan`: "±3° arc and 3% of distance or 0.5 NM radius,
 *    whichever is greater" → butuh jarak; radius 0.5 NM adalah minimum
 *    (lihat lookupFixErrorN1).
 */
export const TABLE_N1_FIX_ERRORS: Record<FixMeansN1, number> = {
  gnss: 0.1,
  radar: 1,
  'visual-3line': 1,
  'celestial-3line': 2,
  'marine-radio-beacon': 4, // fix 3-beacon
  'loran-c': 1,
  ins: 0.5, // per flight hour tanpa update posisi
  vor: 0.5, // radius minimum; aturan lengkap di lookupFixErrorN1
  tacan: 0.5,
};

/** Opsi untuk butir Table N-1 yang kondisional. */
export interface FixErrorN1Options {
  /** INS: jam terbang tanpa pembaruan posisi (0.5 NM per jam). */
  insFlightHours?: number;
  /** VOR/TACAN: jarak dari fasilitas (NM) — untuk aturan 3% jarak. */
  vorTacanDistanceNm?: number;
}

/**
 * Nilai fix error Table N-1 (NM) untuk sarana bernilai tetap; butir
 * kondisional (ins/vor/tacan) WAJIB memakai lookupFixErrorN1.
 */
export function lookupFixErrorN1(
  means: FixMeansN1,
  opts: FixErrorN1Options = {},
): number {
  const base = TABLE_N1_FIX_ERRORS[means];
  if (means === 'ins') {
    const hours = opts.insFlightHours;
    if (hours === undefined || hours < 0) {
      throw new Error('Table N-1 (INS): butuh insFlightHours (jam tanpa update posisi).');
    }
    return 0.5 * hours;
  }
  if (means === 'vor' || means === 'tacan') {
    const dist = opts.vorTacanDistanceNm;
    if (dist === undefined || dist < 0) {
      throw new Error('Table N-1 (VOR/TACAN): butuh vorTacanDistanceNm (aturan 3% jarak).');
    }
    // "±3° arc and 3% of distance or 0.5 NM radius, whichever is greater"
    const arc = dist * 0.03;
    return Math.max(0.5, arc);
  }
  return base;
}

/** Tipe unit pada Table N-2 / Table N-3. */
export type CraftTypeN2N3 =
  | 'ship'
  | 'military-submarine'
  | 'aircraft-heavy' // lebih dari dua mesin
  | 'aircraft-twin'
  | 'aircraft-single'
  | 'submersible'
  | 'boat';

/**
 * Table N-2 – Fix errors by craft type (NM) — dipakai bila sarana navigasi
 * tidak diketahui.
 */
export const TABLE_N2_FIX_ERRORS_BY_CRAFT: Record<CraftTypeN2N3, number> = {
  ship: 5,
  'military-submarine': 5,
  'aircraft-heavy': 5,
  'aircraft-twin': 10,
  boat: 15,
  submersible: 15,
  'aircraft-single': 15,
};

/** Nilai fix error Table N-2 (NM) untuk tipe unit. */
export function lookupFixErrorN2(craft: CraftTypeN2N3): number {
  return TABLE_N2_FIX_ERRORS_BY_CRAFT[craft];
}

/**
 * Table N-3 – Dead reckoning errors — laju kesalahan DR dalam PERSEN dari
 * jarak DR sejak fix terakhir.
 */
export const TABLE_N3_DR_ERROR_RATES: Record<CraftTypeN2N3, number> = {
  ship: 5,
  'military-submarine': 5,
  'aircraft-heavy': 5,
  'aircraft-twin': 10,
  'aircraft-single': 15,
  submersible: 15,
  boat: 15,
};

/** Laju kesalahan DR Table N-3 (persen dari jarak DR) untuk tipe unit. */
export function lookupDrErrorRateN3(craft: CraftTypeN2N3): number {
  return TABLE_N3_DR_ERROR_RATES[craft];
}
