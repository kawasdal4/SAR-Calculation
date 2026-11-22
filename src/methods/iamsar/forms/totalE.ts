/**
 * REGISTRY TEMPLATE FORM ASLI — Total probable error of position (E) worksheet for land and marine environments (App. K-31/K-32 (hlm fisik 373–374), Vol II 2022).
 *
 * BATCH R2-1 (reform form asli): koordinat dari path vektor halaman asli —
 * diekstrak scripts/r2cal_extract.py (pipeline R1 digeneralisasi; alat
 * TEREVALIDASI: mereproduksi 27/27 garis registry K-13 teruji), dikaitkan
 * ke field oleh scripts/r2cal_gen.py. Sistem koordinat tunggal pt y-naik,
 * layar = ekspor (identik k13.ts).
 *
 * kind 'unbound' = kotak TERKALIBRASI tetapi belum ada kunci store v2 /
 * nilai engine — dirender kosong (tanpa input hantu) sampai dipetakan pada
 * batch berikutnya; geometri sudah final, ikatan tinggal ditambah.
 *
 * Label/judul/nomor baris TIDAK diketik ulang — semuanya dari halaman asli.
 */
import type { IamsarWs1Inputs } from '@/lib/sar/iamsarWs1State';
import type { MarineDatumResult } from '@/methods/iamsar/datum';
import type { IamsarFormField, IamsarFormDef } from './types';

export const IAMSAR_TOTAL_E_FORM = {
  id: 'iamsar-total-e',
  title: 'Total probable error of position (E) worksheet for land and marine environments',
  docId: 'iamsar-vol-ii',
  pages: [373, 374] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 373: 'K-31', 374: 'K-32' },
  fields: [
    { id: 'header-case-title', page: 373, kind: 'unbound', line: { x0: 143.15, x1: 351.21, y: 725.39 }, note: 'Header — Case title (identitas, menunggu store v2)' },
    { id: 'header-case-number', page: 373, kind: 'unbound', line: { x0: 416.22, x1: 495.21, y: 725.39 }, note: 'Header — Case number (identitas, menunggu store v2)' },
    { id: 'header-date', page: 373, kind: 'unbound', line: { x0: 522.11, x1: 581.10, y: 725.39 }, note: 'Header — Date (identitas, menunggu store v2)' },
    { id: 'header-planner', page: 373, kind: 'unbound', line: { x0: 169.58, x1: 351.21, y: 704.89 }, note: 'Header — Planner\'s name (identitas, menunggu store v2)' },
    { id: 'header-datum-number', page: 373, kind: 'unbound', line: { x0: 424.87, x1: 459.21, y: 704.89 }, note: 'Header — Datum number (identitas, menunggu store v2)' },
    { id: 'header-search-plan', page: 373, kind: 'unbound', line: { x0: 546.21, x1: 581.10, y: 704.89 }, note: 'Header — Search plan A/B/C (identitas, menunggu store v2)' },
    { id: 'A.1', page: 373, kind: 'input', storeKey: 'fixErrorNm', line: { x0: 479.21, x1: 549.05, y: 605.89 }, note: 'A.1 — Navigational fix error (NM, tabel N-1/N-2) → X' },
    { id: 'A.2', page: 373, kind: 'input', storeKey: 'drRatePct', line: { x0: 479.21, x1: 549.05, y: 570.89 }, note: 'A.2 — DR error rate (%, tabel N-3) → X' },
    { id: 'A.3', page: 373, kind: 'input', storeKey: 'drDistanceNm', line: { x0: 479.21, x1: 549.05, y: 548.39 }, note: 'A.3 — DR distance since last fix (NM) → X' },
    { id: 'A.4', page: 373, kind: 'unbound', line: { x0: 479.21, x1: 549.05, y: 513.39 }, note: 'A.4 — DR navigational error A.2×A.3 (NM, antara engine)' },
    { id: 'A.5', page: 373, kind: 'unbound', line: { x0: 479.21, x1: 549.05, y: 478.39 }, note: 'A.5 — Glide distance (NM, menunggu store v2)' },
    { id: 'A.6', page: 373, kind: 'computed', line: { x0: 479.21, x1: 549.05, y: 418.39 }, note: 'A.6 — Probable initial position error X (NM, engine)' },
    { id: 'B.1', page: 373, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 355.39 }, note: 'B.1 — Drift interval (hours, baca-balik B.2 Datum)' },
    { id: 'B.2', page: 373, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 320.39 }, note: 'B.2 — DVe (kts, dari F.4 Datum)' },
    { id: 'B.3', page: 373, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 285.39 }, note: 'B.3 — De = B.1×B.2 (NM, engine)' },
    { id: 'C.1', page: 373, kind: 'input', storeKey: 'facilityFixErrorNm', line: { x0: 479.21, x1: 549.21, y: 223.39 }, note: 'C.1 — Navigational fix error unit pencari (NM) → Y' },
    { id: 'C.2', page: 373, kind: 'unbound', line: { x0: 479.21, x1: 549.21, y: 188.39 }, note: 'C.2 — DR error rate unit pencari (%, menunggu store v2)' },
    { id: 'C.3', page: 373, kind: 'unbound', line: { x0: 479.21, x1: 549.21, y: 165.89 }, note: 'C.3 — DR distance unit pencari (NM, menunggu store v2)' },
    { id: 'C.4', page: 373, kind: 'unbound', line: { x0: 479.21, x1: 549.21, y: 130.89 }, note: 'C.4 — DR navigational error unit pencari (NM, antara engine)' },
    { id: 'C.5', page: 374, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 763.95 }, note: 'C.5 — Y = C.1+C.4 (NM, engine) — halaman 2' },
    { id: 'D.1', page: 374, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 698.95 }, note: 'D.1 — E² = X²+De²+Y² (NM², engine) — halaman 2' },
    { id: 'D.2', page: 374, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 662.95 }, note: 'D.2 — E = √(X²+De²+Y²) (NM, engine) — halaman 2' }
  ],
} as const satisfies IamsarFormDef;

/**
 * Nilai overlay per field — fungsi MURNI, dipakai identik di layar & ekspor
 * (satu sumber kebenaran nilai, pola resolveK13FieldValue).
 */
export function resolveTotalEFieldValue(
  field: IamsarFormField,
  inputs: IamsarWs1Inputs,
  result: MarineDatumResult | null,
): string {
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input') return field.storeKey ? inputs[field.storeKey] : '';
  if (!result) return '';
  switch (field.id) {
    case 'A.6':
      return result.xNm.toFixed(2);
    case 'B.1':
      return inputs.intervalHours;
    case 'B.2':
      return result.dveKts.toFixed(2);
    case 'B.3':
      return result.deNm.toFixed(2);
    case 'C.5':
      return result.yNm.toFixed(2);
    case 'D.1':
      return (result.e.E * result.e.E).toFixed(2);
    case 'D.2':
      return result.e.E.toFixed(2);
    default:
      return '';
  }
}
