/**
 * Konfigurasi referensi profil IAMSAR (TAHAP 5 — kerangka, mengikuti pola
 * ProfileReferenceConfig / template aussar/reference.ts).
 *
 * KEPUTUSAN TAHAP 5 (docs/PROGRESS.md "Keputusan pengguna"):
 * - baseUrl memakai env `NEXT_PUBLIC_R2_IAMSAR_BASE` bila disetel; URL bucket
 *   yang sudah diverifikasi dan diberikan pengguna menjadi fallback sumber.
 *   Daftar referensi tetap tampil pada build tanpa env.
 * - Akses dokumen memakai mekanisme login portal yang sudah ada (tanpa
 *   sistem hak akses baru).
 * - UPDATE 2026-11-21 (langkah 1–4 checklist unggah, docs/IAMSAR_INVENTORY.md
 *   §8): PDF Vol I–III (edisi 2022) diterima, diverifikasi, dan TELAH
 *   DIUNGGAH pengguna ke R2 — nama file aktual `iamsar 2022 vol N.pdf`
 *   (ada spasi; URL wajib lewat iamsarDocUrl() yang meng-encodeURIComponent
 *   nama file). DOCS_TEMPLATE kini terverifikasi dan dipromosikan menjadi
 *   docs aktif via iamsarReferenceDocs(), termasuk bila env tidak terpasang.
 * - Pencarian di tab referensi cukup find bawaan viewer PDF (iframe);
 *   full-text search ditunda (keputusan TAHAP 5).
 * - worksheetRefs diisi di Tahap 6, mengikuti mapping di
 *   docs/IAMSAR_INVENTORY.md (inventaris form/tabel → worksheet app).
 */

import type { ProfileDoc } from '@/methods/profile';

/** Kunci env baseUrl R2 dokumen IAMSAR (per profil — keputusan TAHAP 5). */
export const R2_IAMSAR_BASE_ENV_KEY = 'NEXT_PUBLIC_R2_IAMSAR_BASE';
export const IAMSAR_REFERENCE_BASE_FALLBACK =
  'https://pub-d8c83cfa4b484c65bc116392ce0fc1a0.r2.dev/SAR-Calc';

/**
 * Baca baseUrl R2 dokumen IAMSAR dari env. Trim + buang trailing slash.
 * Tanpa env / kosong → bucket publik yang sudah diberikan dan diverifikasi.
 */
export function iamsarReferenceBaseUrl(): string {
  // Akses LITERAL wajib: Next.js hanya menanamkan NEXT_PUBLIC_* ke bundle
  // client bila ditulis process.env.NEXT_PUBLIC_X (akses dinamis = undefined).
  const raw = process.env.NEXT_PUBLIC_R2_IAMSAR_BASE;
  if (typeof raw !== 'string' || raw.trim() === '') return IAMSAR_REFERENCE_BASE_FALLBACK;
  return raw.trim().replace(/\/+$/, '');
}

/**
 * Metadata dokumen Vol I/II/III — TERVERIFIKASI terhadap PDF yang diterima
 * (VERIFIKASI_IAMSAR_2022.md §1/§4/§7) dan terunggah di R2 (cek URL 200 OK
 * 2026-11-21). `file` = nama file aktual di bucket (sesuai unggahan pengguna;
 * checklist §8 menyebut "boleh berbeda — sesuaikan template").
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
    file: 'iamsar 2022 vol 1.pdf',
    title: 'IAMSAR Manual Volume I — Organization and Management (IMO/ICAO, 2022)',
    detail:
      'Konsep sistem SAR global, pendirian & penyempurnaan layanan SAR nasional/regional, kerja sama antarnegara — audiens: pengelola layanan SAR nasional.',
  },
  {
    id: 'iamsar-vol-ii',
    label: 'IAMSAR Vol II',
    file: 'iamsar 2022 vol 2.pdf',
    title: 'IAMSAR Manual Volume II — Mission Coordination (IMO/ICAO, 2022)',
    detail:
      'Perencanaan & koordinasi misi SAR: bab 4 Search Planning and Evaluation Concepts, Lampiran N Tables and Graphs (tabel sweep width/POD N-4…N-13), Lampiran O Ship Reporting Systems — audiens: perencana/SMC.',
  },
  {
    id: 'iamsar-vol-iii',
    label: 'IAMSAR Vol III',
    file: 'iamsar 2022 vol 3.pdf',
    title: 'IAMSAR Manual Volume III — Mobile Facilities (IMO/ICAO, 2022)',
    detail:
      'Dibawa di atas unit SAR/pesawat/kapal: 23 seksi operasi dan Lampiran A–F (termasuk SITREP, briefing/debriefing, dan checklist multi-aircraft) — audiens: OSC/koordinator lapangan, pilot, dan nakhoda.',
  },
];

/**
 * Bangun URL dokumen di R2. Nama file mengandung spasi ("iamsar 2022 vol
 * 1.pdf") → di-encodeURIComponent per segmen; baseUrl sudah dibersihkan
 * oleh iamsarReferenceBaseUrl().
 */
export function iamsarDocUrl(baseUrl: string, file: string): string {
  const base = baseUrl.replace(/\/+$/, '');
  return `${base}/${encodeURIComponent(file)}`;
}

/** Same-origin document URL for browser viewers; avoids direct R2 iframe failures. */
export function iamsarProxyDocUrl(file: string): string {
  return `/api/iamsar-doc?file=${encodeURIComponent(file)}`;
}

/**
 * Tiga dokumen terverifikasi selalu tersedia; env build-time hanya override
 * base URL.
 */
export function iamsarReferenceDocs(): ProfileDoc[] {
  return DOCS_TEMPLATE.map(({ id, label, file, title, detail }) => ({
    id,
    label,
    file,
    title,
    detail,
  }));
}

/**
 * REGISTRY WORKSHEET → FORM ASLI (percontohan W1/W2, 2026-11-22):
 * pemetaan tab worksheet profil IAMSAR ke halaman PDF ASLI di R2 —
 * komponen UI merender halaman itu langsung (iframe #page=), tanpa replika.
 *
 * Konvensi `refs`: teks rujukan terbaca manusia + penanda mesin
 * `(pdf:<dari>[-<sampai>])` = nomor halaman FISIK PDF Vol II 2022
 * (bukan halaman cetak) — diverifikasi dari PDF yang diunggah ke R2
 * (K-13 → PDF 355, K-14 → 356; tabel N-4…N-9 → PDF 447–451).
 * Halaman cetak K-x/N-x dicantumkan di teks agar cocok dengan manual.
 */
export const IAMSAR_WORKSHEET_REFS: Array<{
  ws: string;
  refs: string;
  docIds: string[];
}> = [
  {
    ws: 'ws1',
    refs: 'Lampiran K — Datum worksheet marine (App. K-13/K-14) (pdf:355-356)',
    docIds: ['iamsar-vol-ii'],
  },
  {
    ws: 'ws2',
    refs: 'Lampiran N — Tabel sweep width N-4…N-9 (hal. N-4…N-8) (pdf:447-451)',
    docIds: ['iamsar-vol-ii'],
  },
];

/**
 * Parse penanda mesin `(pdf:355-356)` → daftar halaman PDF fisik
 * (inklusif). Tanpa penanda → [] (tab tanpa halaman form asli).
 */
export function parseIamsarFormPages(refs: string): number[] {
  const m = refs.match(/\(pdf:(\d+)(?:-(\d+))?\)/);
  if (!m) return [];
  const from = Number(m[1]);
  const to = m[2] === undefined ? from : Number(m[2]);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return [];
  const pages: number[] = [];
  for (let p = from; p <= to; p += 1) pages.push(p);
  return pages;
}

/**
 * URL halaman asli untuk viewer PDF bawaan browser (iframe — TIDAK butuh
 * CORS, berbeda dari fetch bytes/pdf.js). Fragment `#page=N&view=FitH`
 * didukung Chrome/Edge/Firefox; Safari mengabaikannya (PDF tetap terbuka
 * dari awal — tombol "Tab baru" tetap tersedia di panel).
 */
export function iamsarFormPageUrl(baseUrl: string, file: string, page: number): string {
  return `${iamsarDocUrl(baseUrl, file)}#page=${page}&view=FitH`;
}

/**
 * URL DOKUMEN untuk pdf.js (worksheet asli + ekspor PDF terisi) — SELALU
 * lewat proxy same-origin /api/iamsar-doc.
 *
 * Alasan (perbaikan 2026-11-26): bucket r2.dev TIDAK mengirim header CORS
 * (Access-Control-Allow-Origin — hanya "Vary: Origin"), sehingga fetch bytes
 * langsung dari browser SELALU gagal "Failed to fetch" → panel "Form asli
 * gagal dimuat · Fase: network · Jaringan/CORS gagal" di SEMUA worksheet
 * asli. Lewat proxy same-origin, CORS tidak berlaku dan permintaan Range
 * pdf.js tetap dipasok (206 passthrough di route handler). URL tidak lagi
 * tergantung env NEXT_PUBLIC_R2_IAMSAR_BASE di sisi client — env dibaca
 * server-side oleh route (fallback bucket terverifikasi bila kosong).
 */
export function iamsarWorksheetDocUrl(file: string): string {
  return iamsarProxyDocUrl(file);
}

/** Berkas sumber worksheet asli profil IAMSAR — Vol II 2022 (form K-x). */
export const IAMSAR_WS_SOURCE_FILE =
  DOCS_TEMPLATE.find((d) => d.id === 'iamsar-vol-ii')?.file ?? 'iamsar 2022 vol 2.pdf';
