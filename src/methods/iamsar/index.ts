/**
 * PROFIL IAMSAR — pengisian bertahap TAHAP 6A-6J.
 *
 * Status pengisian (dasar: docs/IAMSAR_INVENTORY.md):
 *  - 6C ✅: engine Datum marine (App. K-13/K-31, WGS-84) + Tabel N-1/N-2/N-3
 *    (App. N hal. N-4) — uji golden Appendix Q (tests/methods/iamsarDatum.test.ts).
 *  - Sisa (6D-6J): sweep width N-4..N-8, POD/effort, pola & rute, form Vol III,
 *    ekspor berlabel edisi.
 *
 * Aturan yang terikat keputusan pengguna:
 *  - Satu implementasi bersama untuk bagian generik (src/lib/sar/, termasuk
 *    fisika AWA/ADW, computeE, dan Table N-13/N-14 yang sudah terdigitasi
 *    dari IAMSAR); yang spesifik IAMSAR ditulis di folder ini.
 *  - Geodesi WGS-84 (Vincenty, src/lib/sar/upsGeodesic.ts) untuk posisi datum
 *    & jarak panjang; jangan memakai geodesi bola profil AusSAR.
 *  - Perilaku profil AusSAR JANGAN disentuh: dibekukan tests/baseline.
 *  - Tabel/referensi tetap memakai penamaan IAMSAR asli (N-1, N-4, N-10, dsb.).
 *  - Nilai/provenance tiap tabel didokumentasikan di registry
 *    (pola referenceTables.ts) dan wajib berlabel edisi pada output/ekspor.
 */
import type { SarProfile } from '../profile';
import { iamsarReferenceBaseUrl } from './reference';
import {
  computeDVe,
  computeDe,
  computeDatumPositions,
  computeDivergenceDistanceNm,
  computeInitialPositionError,
  computeMarineDatum,
  computeSearchFacilityError,
  computeSurfaceDrift,
} from './datum';
import {
  lookupDrErrorRateN3,
  lookupFixErrorN1,
  lookupFixErrorN2,
} from './tablesN';

/**
 * Registry hitung profil IAMSAR — 6C (Datum marine + Tabel N-1/N-2/N-3).
 * worksheets tetap [] (UI wiring sub-tahap berikutnya); fungsi generik
 * (computeE, addVectors, upsGeodesic) tetap hidup di src/lib/sar/.
 */
const calculations = {
  // Tabel N-1/N-2/N-3 (App. N hal. N-4 — komponen X & Y worksheet E).
  lookupFixErrorN1,
  lookupFixErrorN2,
  lookupDrErrorRateN3,
  // Worksheet E (App. K-31): X, De, Y → E (via computeE generik).
  computeInitialPositionError,
  computeSearchFacilityError,
  computeDVe,
  computeDe,
  // Datum worksheet marine (App. K-13–K-15): drift TWC⊕LW, posisi datum
  // WGS-84, DD, dan worksheet E terlampir + SR (computeMarineDatum).
  computeSurfaceDrift,
  computeDatumPositions,
  computeDivergenceDistanceNm,
  computeMarineDatum,
} as const;

export const iamsarProfile: SarProfile = {
  id: 'iamsar',
  label: 'IAMSAR',
  edition: 'IAMSAR Manual Vol I-III (2022)',
  notPopulated: true,
  reference: {
    // TAHAP 5: baseUrl dari env NEXT_PUBLIC_R2_IAMSAR_BASE (null = belum
    // dikonfigurasi — kerangka; lihat iamsar/reference.ts & checklist unggah
    // di docs/IAMSAR_INVENTORY.md). DOCS aktif tetap [] sampai PDF Vol I-III
    // terunggah & terverifikasi; worksheetRefs diisi di Tahap 6.
    baseUrl: iamsarReferenceBaseUrl(),
    docs: [],
    worksheetRefs: [],
  },
  // 6C: engine datum marine + tabel N-1/N-2/N-3 (golden App. Q).
  // Sisa pengisian bertahap 6D-6J — lihat docs/IAMSAR_INVENTORY.md §9.
  calculations,
  worksheets: [],
};
