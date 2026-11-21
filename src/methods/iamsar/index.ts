/**
 * PROFIL IAMSAR — BELUM DIISI (kerangka TAHAP 3).
 *
 * Isi diisi bertahap TAHAP 6A-6J (tanya per sub-tahap) berdasarkan inventaris
 * docs/IAMSAR_INVENTORY.md (Tahap 5). Aturan yang terikat keputusan pengguna:
 *  - Satu implementasi bersama untuk bagian generik (src/lib/sar/, termasuk
 *    fisika AWA/ADW dan Table N-13/N-14 yang sudah terdigitasi dari IAMSAR);
 *    yang spesifik IAMSAR ditulis di folder ini (tabel N-4..N-8, N-10, dll).
 *  - Geodesi WGS-84 (Vincenty, src/lib/sar/upsGeodesic.ts) untuk posisi datum
 *    & jarak panjang; jangan memakai geodesi bola profil AusSAR.
 *  - Perilaku profil AusSAR JANGAN disentuh: dibekukan tests/baseline.
 *  - Tabel/referensi tetap memakai penamaan IAMSAR asli (N-4, N-10, dsb.).
 *  - Nilai/provenance tiap tabel didokumentasikan di registry
 *    (pola referenceTables.ts) dan wajib berlabel edisi pada output/ekspor.
 */
import type { SarProfile } from '../profile';
import { iamsarReferenceBaseUrl } from './reference';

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
  // BELUM DIISI — diisi bertahap TAHAP 6A-6J (rumus, tabel, worksheet,
  // builder PlotScene/UPS, ekspor). Lihat catatan aturan di header file.
  calculations: {},
  worksheets: [],
};
