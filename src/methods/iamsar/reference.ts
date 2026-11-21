/**
 * Konfigurasi referensi profil IAMSAR (TAHAP 5 — kerangka, mengikuti pola
 * ProfileReferenceConfig / template aussar/reference.ts).
 *
 * KEPUTUSAN TAHAP 5 (docs/PROGRESS.md "Keputusan pengguna"):
 * - baseUrl dibaca dari env `NEXT_PUBLIC_R2_IAMSAR_BASE` (per profil, pola
 *   berbeda dari AusSAR yang memakai konstanta publik). Bila belum
 *   dikonfigurasi → null: tab referensi kerangka TIDAK aktif dan wajib
 *   berlabel "belum dikonfigurasi" — tidak ada silent default.
 * - Akses dokumen memakai mekanisme login portal yang sudah ada (tanpa
 *   sistem hak akses baru).
 * - File PDF Vol I/II/III BELUM tersedia di R2 (cek dokumen/IAMSAR_INVENTORY.md
 *   §checklist-upload). Nama file di daftar DOCS_TEMPLATE adalah RENCANA —
 *   tidak dipakai sampai file benar-benar terunggah dan terverifikasi; docs
 *   resmi tetap [] agar tidak ada rujukan ke file yang tidak ada.
 * - Pencarian di tab referensi cukup find bawaan viewer PDF (iframe);
 *   full-text search ditunda sampai Vol I–III terinspeksi.
 * - worksheetRefs diisi di Tahap 6, mengikuti mapping di
 *   docs/IAMSAR_INVENTORY.md (inventaris form/tabel → worksheet app).
 */

/** Kunci env baseUrl R2 dokumen IAMSAR (per profil — keputusan TAHAP 5). */
export const R2_IAMSAR_BASE_ENV_KEY = 'NEXT_PUBLIC_R2_IAMSAR_BASE';

/**
 * Baca baseUrl R2 dokumen IAMSAR dari env. Trim + buang trailing slash.
 * Tanpa env / kosong → null (kerangka: referensi belum dikonfigurasi).
 */
export function iamsarReferenceBaseUrl(): string | null {
  const raw = process.env[R2_IAMSAR_BASE_ENV_KEY];
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  return raw.trim().replace(/\/+$/, '');
}

/**
 * RENCANA dokumen Vol I/II/III (metadata untuk checklist unggah — LEBEL only,
 * bukan dokumen aktif). `file` adalah nama file rencana saat unggah; wajib
 * diverifikasi terhadap file nyata di R2 sebelum dipromosikan ke DOCS aktif.
 */
export const DOCS_TEMPLATE: Array<{
  id: string;
  label: string;
  file: string;
  title: string;
  detail: string;
}> = [
  {
    id: 'iamsar-vol-i',
    label: 'IAMSAR Vol I',
    file: 'IAMSAR_Vol_I_2022.pdf',
    title: 'IAMSAR Manual Volume I — Organization and Management (IMO/ICAO, 2022)',
    detail:
      'Konsep sistem SAR global, pendirian & penyempurnaan layanan SAR nasional/regional, kerja sama antarnegara — audiens: pengelola layanan SAR nasional.',
  },
  {
    id: 'iamsar-vol-ii',
    label: 'IAMSAR Vol II',
    file: 'IAMSAR_Vol_II_2022.pdf',
    title: 'IAMSAR Manual Volume II — Mission Coordination (IMO/ICAO, 2022)',
    detail:
      'Perencanaan & koordinasi misi SAR: bab 4 Search Planning and Evaluation Concepts, Lampiran N Tables and Graphs (tabel sweep width/POD N-4…N-13), Lampiran O Ship Reporting Systems — audiens: perencana/SMC.',
  },
  {
    id: 'iamsar-vol-iii',
    label: 'IAMSAR Vol III',
    file: 'IAMSAR_Vol_III_2022.pdf',
    title: 'IAMSAR Manual Volume III — Mobile Facilities (IMO/ICAO, 2022)',
    detail:
      'Dibawa di atas unit SAR/pesawat/kapal: 4 seksi (Overview, Rendering assistance, On-scene co-ordination, On-board procedures) + lampiran form/checklist — audiens: OSC/koordinator lapangan & nakhoda.',
  },
];
