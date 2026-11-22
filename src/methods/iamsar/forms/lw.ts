/**
 * REGISTRY TEMPLATE FORM ASLI — Leeway (LW) worksheet (App. K-28 (hlm fisik 370), Vol II 2022).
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

export const IAMSAR_LW_FORM = {
  id: 'iamsar-lw',
  title: 'Leeway (LW) worksheet',
  docId: 'iamsar-vol-ii',
  pages: [370] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 370: 'K-28' },
  fields: [
    { id: 'header-case-title', page: 370, kind: 'unbound', line: { x0: 114.80, x1: 322.87, y: 741.39 }, note: 'Header — Case title (identitas, menunggu store v2)' },
    { id: 'header-case-number', page: 370, kind: 'unbound', line: { x0: 390.79, x1: 466.87, y: 741.39 }, note: 'Header — Case number (identitas, menunggu store v2)' },
    { id: 'header-date', page: 370, kind: 'unbound', line: { x0: 493.76, x1: 552.76, y: 741.39 }, note: 'Header — Date (identitas, menunggu store v2)' },
    { id: 'header-planner', page: 370, kind: 'unbound', line: { x0: 141.24, x1: 325.78, y: 720.89 }, note: 'Header — Planner\'s name (identitas, menunggu store v2)' },
    { id: 'header-datum-number', page: 370, kind: 'unbound', line: { x0: 399.44, x1: 430.87, y: 720.89 }, note: 'Header — Datum number (identitas, menunggu store v2)' },
    { id: 'header-search-plan', page: 370, kind: 'unbound', line: { x0: 517.87, x1: 552.76, y: 720.89 }, note: 'Header — Search plan A/B/C (identitas, menunggu store v2)' },
    { id: 'header-search-object', page: 370, kind: 'unbound', line: { x0: 134.33, x1: 322.87, y: 697.89 }, note: 'Header — Search object (identitas, menunggu store v2)' },
    { id: '1-dir', page: 370, kind: 'unbound', line: { x0: 340.87, x1: 410.87, y: 652.89 }, note: '1 — ASW arah (°T, baca-balik dari C.1 Datum; menunggu store v2)' },
    { id: '1-spd', page: 370, kind: 'unbound', line: { x0: 450.87, x1: 520.87, y: 652.89 }, note: '1 — ASW laju (kts, baca-balik dari C.1 Datum; menunggu store v2)' },
    { id: '2', page: 370, kind: 'unbound', line: { x0: 450.87, x1: 520.87, y: 630.39 }, note: '2 — Downwind direction (°T, menunggu engine ASW)' },
    { id: '3', page: 370, kind: 'unbound', line: { x0: 450.87, x1: 520.87, y: 595.39 }, note: '3 — Leeway speed (kts, figure N-2/N-3; menunggu pengikatan engine leewayN)' },
    { id: '4', page: 370, kind: 'unbound', line: { x0: 462.50, x1: 520.87, y: 560.39 }, note: '4 — Leeway divergence angle (±°, menunggu pengikatan engine leewayN)' },
    { id: '5a', page: 370, kind: 'unbound', line: { x0: 450.87, x1: 520.87, y: 519.39 }, note: '5a — LW arah kiri (°T, menunggu engine)' },
    { id: '5b', page: 370, kind: 'unbound', line: { x0: 450.87, x1: 520.87, y: 500.89 }, note: '5b — LW arah kanan (°T, menunggu engine)' },
    { id: '6a-dir', page: 370, kind: 'input', storeKey: 'lwLeftDir', line: { x0: 338.87, x1: 408.87, y: 459.89 }, note: '6a — LW kiri arah (°T) → E.1 Datum worksheet' },
    { id: '6a-spd', page: 370, kind: 'input', storeKey: 'lwLeftSpeed', line: { x0: 450.87, x1: 520.87, y: 459.89 }, note: '6a — LW kiri laju (kts) → E.1 Datum worksheet' },
    { id: '6b-dir', page: 370, kind: 'input', storeKey: 'lwRightDir', line: { x0: 338.87, x1: 408.87, y: 441.39 }, note: '6b — LW kanan arah (°T) → E.2 Datum worksheet' },
    { id: '6b-spd', page: 370, kind: 'input', storeKey: 'lwRightSpeed', line: { x0: 453.79, x1: 520.87, y: 441.39 }, note: '6b — LW kanan laju (kts) → E.2 Datum worksheet' },
    { id: '7', page: 370, kind: 'input', storeKey: 'lwError', line: { x0: 450.87, x1: 520.87, y: 406.39 }, note: '7 — LWe (kts) → E.3 Datum worksheet' }
  ],
} as const satisfies IamsarFormDef;

/**
 * Nilai overlay per field — fungsi MURNI, dipakai identik di layar & ekspor
 * (satu sumber kebenaran nilai, pola resolveK13FieldValue).
 */
export function resolveLwFieldValue(
  field: IamsarFormField,
  inputs: IamsarWs1Inputs,
  result: MarineDatumResult | null,
): string {
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input' && field.storeKey) return inputs[field.storeKey];
  return '';
}
