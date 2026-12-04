/**
 * Konfigurasi referensi profil AusSAR (TAHAP 3 — dipindah dari
 * AusSarManualDialog.tsx tanpa perubahan isi): dokumen PDF R2 + rujukan
 * tabel per worksheet. Pola ini menjadi template ProfileReferenceConfig
 * untuk tab Referensi IAMSAR Vol I/II/III.
 */

export const R2_BASE = 'https://pub-d8c83cfa4b484c65bc116392ce0fc1a0.r2.dev/SAR-Calc/AUS_SAR';

export interface ManualDoc {
  id: string;
  label: string;
  file: string;
  title: string;
  detail: string;
}

export const MANUAL_DOCS: ManualDoc[] = [
  {
    id: 'combined',
    label: 'Combined SAR Manual',
    file: 'Combined_SAR_Manual.pdf',
    title: 'National Search and Rescue Manual (AMSA — Australian National SAR Council)',
    detail: 'Manual lengkap (234 halaman): prosedur perencanaan pencarian, datum, search area, dsb.',
  },
  {
    id: 'appendix-i',
    label: 'Appendix I (AL1)',
    file: 'Appendix_I_al1.pdf',
    title: 'APPENDIX I — Tables and Graphs',
    detail: 'Table I-1/I-2 leeway · I-3/I-4 Wu kapal · I-5 Wu fixed wing · I-6 Wu helikopter · I-7 Fw cuaca · I-8 Fs kecepatan · I-9/I-10 darat · Figure I-1 wind current & I-12 POD.',
  },
  {
    id: 'appendix-j',
    label: 'Appendix J',
    file: 'Appendix_J.pdf',
    title: 'APPENDIX J — Probable Errors of Position',
    detail: 'Table J-1 fix error navigasi (GPS 0.1 NM) · J-2 fix error area praktis · J-3 dead reckoning (DR) — untuk x (distress craft) & y (search craft).',
  },
  {
    id: 'appendix-k',
    label: 'Appendix K (AL2)',
    file: 'Appendix_K_al2.pdf',
    title: 'APPENDIX K — Worksheets',
    detail: 'Lembar kerja perhitungan SAR (Worksheet 1: Coastal Search Planning, dst.) — contoh pengisian langkah demi langkah.',
  },
];

/** Rujukan tabel per worksheet — sesuai keterangan rujukan pada tiap worksheet aplikasi. */
export const WORKSHEET_REFS: { ws: string; refs: string; docIds: string[] }[] = [  {
    ws: 'WS 1 — Datum & Search Area (Ao)',
    refs: 'Table I-1/I-2 (leeway) · Figure I-1 (wind current) · Table J-1/J-2 (fix error x & y) · Figure I-12 (POD)',
    docIds: ['appendix-i', 'appendix-j'],
  },
  {
    ws: 'WS 2 — Maritime (pesawat udara)',
    refs: 'Table I-5 (1)/(2) (Wu fixed wing) · Table I-7 (Fw cuaca) · Table I-8 (Fs kecepatan) · Figure I-12 (POD)',
    docIds: ['appendix-i'],
  },
  {
    ws: 'WS 8 — Maritime (kapal)',
    refs: 'Table I-3/I-4 (Wu kapal & perahu) · Table I-7 (Fw cuaca) · Figure I-12 (POD)',
    docIds: ['appendix-i'],
  },
  {
    ws: 'WS 3 — Land (darat)',
    refs: 'Table I-9 (Wu visual darat) · Table I-10 (faktor vegetasi & terrain) · Figure I-12 (POD)',
    docIds: ['appendix-i'],
  },
  {
    ws: 'WS 4 — Radius kemungkinan per titik rute',
    refs: 'Table J-1/J-2/J-3 (fix error x₀ per posisi & y navigasi)',
    docIds: ['appendix-j'],
  },
  {
    ws: 'Datum Worksheet (marine K-13)',
    refs: 'Table I-1/I-2 (leeway) · Figure I-1 (wind current) · Table J-1 (fix error x & y)',
    docIds: ['appendix-i', 'appendix-j'],
  },
];

// ---------------------------------------------------------------------------
// BASE URL R2 template worksheet asli AusSAR (pola per-profil seperti
// NEXT_PUBLIC_R2_IAMSAR_BASE — keputusan tugas worksheet asli AusSAR):
// env `NEXT_PUBLIC_R2_AUSSAR_BASE`; kosong → null → panel form asli
// menampilkan "belum dikonfigurasi" (TANPA default senyap).
// ---------------------------------------------------------------------------

/** Kunci env baseUrl R2 template worksheet AusSAR. */
export const R2_AUSSAR_WS_BASE_ENV_KEY = 'NEXT_PUBLIC_R2_AUSSAR_BASE';

/**
 * Baca baseUrl R2 template worksheet AusSAR dari env. Trim + buang trailing
 * slash. Tanpa env / kosong → null (panel error, tanpa default senyap).
 */
export function aussarWorksheetBaseUrl(): string | null {
  // Akses LITERAL wajib: Next.js hanya menanamkan NEXT_PUBLIC_* ke bundle
  // client bila ditulis process.env.NEXT_PUBLIC_X (akses dinamis = undefined).
  const raw = process.env.NEXT_PUBLIC_R2_AUSSAR_BASE;
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  return raw.trim().replace(/\/+$/, '');
}

/**
 * Bangun URL file template di R2 — pola iamsarDocUrl(): nama file
 * di-encodeURIComponent per segmen (nama ber-spasi seperti "AWA Ws.pdf").
 */
export function aussarDocUrl(baseUrl: string, file: string): string {
  const base = baseUrl.replace(/\/+$/, '');
  return `${base}/${encodeURIComponent(file)}`;
}
