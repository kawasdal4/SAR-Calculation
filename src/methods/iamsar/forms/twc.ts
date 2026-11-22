/**
 * REGISTRY TEMPLATE FORM ASLI — Total water current (TWC) worksheet (App. K-22 (hlm fisik 364), Vol II 2022).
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

export const IAMSAR_TWC_FORM = {
  id: 'iamsar-twc',
  title: 'Total water current (TWC) worksheet',
  docId: 'iamsar-vol-ii',
  pages: [364] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 364: 'K-22' },
  fields: [
    { id: 'header-case-title', page: 364, kind: 'unbound', line: { x0: 118.87, x1: 322.87, y: 741.39 }, note: 'Header — Case title (identitas, menunggu store v2)' },
    { id: 'header-case-number', page: 364, kind: 'unbound', line: { x0: 390.79, x1: 466.87, y: 741.39 }, note: 'Header — Case number (identitas, menunggu store v2)' },
    { id: 'header-date', page: 364, kind: 'unbound', line: { x0: 493.76, x1: 552.76, y: 741.39 }, note: 'Header — Date (identitas, menunggu store v2)' },
    { id: 'header-planner', page: 364, kind: 'unbound', line: { x0: 141.24, x1: 322.87, y: 720.89 }, note: 'Header — Planner\'s name (identitas, menunggu store v2)' },
    { id: 'header-datum-number', page: 364, kind: 'unbound', line: { x0: 399.44, x1: 430.87, y: 720.89 }, note: 'Header — Datum number (identitas, menunggu store v2)' },
    { id: 'header-search-plan', page: 364, kind: 'unbound', line: { x0: 517.87, x1: 552.76, y: 720.89 }, note: 'Header — Search plan A/B/C (identitas, menunggu store v2)' },
    { id: 'A.1', page: 364, kind: 'unbound', line: { x0: 410.87, x1: 520.87, y: 661.39 }, note: 'A.1 — Source DMB/debris/oil (menunggu store v2)' },
    { id: 'A.2-dir', page: 364, kind: 'unbound', line: { x0: 340.87, x1: 410.87, y: 638.89 }, note: 'A.2 — Observed set/drift arah (°T, menunggu store v2)' },
    { id: 'A.2-spd', page: 364, kind: 'unbound', line: { x0: 450.87, x1: 520.87, y: 638.89 }, note: 'A.2 — Observed set/drift laju (kts, menunggu store v2)' },
    { id: 'A.3', page: 364, kind: 'unbound', line: { x0: 450.87, x1: 520.87, y: 616.39 }, note: 'A.3 — TWCo observasi (kts, menunggu store v2)' },
    { id: 'B.1a', page: 364, kind: 'unbound', line: { x0: 408.87, x1: 520.87, y: 523.89 }, note: 'B.1a — Source tidal current (menunggu store v2)' },
    { id: 'B.1b-dir', page: 364, kind: 'unbound', line: { x0: 343.79, x1: 410.87, y: 492.89 }, note: 'B.1b — TC set/drift arah (°T, menunggu store v2)' },
    { id: 'B.1b-spd', page: 364, kind: 'unbound', line: { x0: 450.87, x1: 521.79, y: 492.89 }, note: 'B.1b — TC set/drift laju (kts, menunggu store v2)' },
    { id: 'B.1c', page: 364, kind: 'unbound', line: { x0: 450.87, x1: 520.87, y: 474.39 }, note: 'B.1c — TCe (kts, menunggu store v2)' },
    { id: 'B.2a', page: 364, kind: 'unbound', line: { x0: 408.87, x1: 520.87, y: 433.39 }, note: 'B.2a — Source sea current (menunggu store v2)' },
    { id: 'B.2b-dir', page: 364, kind: 'unbound', line: { x0: 341.79, x1: 408.87, y: 414.89 }, note: 'B.2b — SC set/drift arah (°T, menunggu store v2)' },
    { id: 'B.2b-spd', page: 364, kind: 'unbound', line: { x0: 450.87, x1: 520.87, y: 414.89 }, note: 'B.2b — SC set/drift laju (kts, menunggu store v2)' },
    { id: 'B.2c', page: 364, kind: 'unbound', line: { x0: 450.87, x1: 520.87, y: 396.39 }, note: 'B.2c — SCe (kts, menunggu store v2)' },
    { id: 'B.3a-dir', page: 364, kind: 'unbound', line: { x0: 341.79, x1: 408.87, y: 342.89 }, note: 'B.3a — WC set/drift arah (°T, dari worksheet WC — menunggu store v2)' },
    { id: 'B.3a-spd', page: 364, kind: 'unbound', line: { x0: 450.87, x1: 520.87, y: 342.89 }, note: 'B.3a — WC set/drift laju (kts, menunggu store v2)' },
    { id: 'B.3b', page: 364, kind: 'unbound', line: { x0: 450.87, x1: 520.87, y: 324.39 }, note: 'B.3b — WCe (kts, menunggu store v2)' },
    { id: 'B.4a', page: 364, kind: 'unbound', line: { x0: 408.87, x1: 520.87, y: 285.39 }, note: 'B.4a — Source other water current (menunggu store v2)' },
    { id: 'B.4b-dir', page: 364, kind: 'unbound', line: { x0: 338.87, x1: 408.87, y: 266.89 }, note: 'B.4b — OWC set/drift arah (°T, menunggu store v2)' },
    { id: 'B.4b-spd', page: 364, kind: 'unbound', line: { x0: 450.87, x1: 520.87, y: 266.89 }, note: 'B.4b — OWC set/drift laju (kts, menunggu store v2)' },
    { id: 'B.4c', page: 364, kind: 'unbound', line: { x0: 450.87, x1: 520.87, y: 248.39 }, note: 'B.4c — OWCe (kts, menunggu store v2)' },
    { id: 'B.5-dir', page: 364, kind: 'input', storeKey: 'twcDir', line: { x0: 340.87, x1: 410.87, y: 225.89 }, note: 'B.5 — Computed TWC set/drift arah (°T) → D.1 Datum worksheet' },
    { id: 'B.5-spd', page: 364, kind: 'input', storeKey: 'twcSpeed', line: { x0: 450.87, x1: 520.87, y: 225.89 }, note: 'B.5 — Computed TWC set/drift laju (kts) → D.1 Datum worksheet' },
    { id: 'B.6', page: 364, kind: 'input', storeKey: 'twcError', line: { x0: 450.87, x1: 520.87, y: 188.89 }, note: 'B.6 — TWCo terkomputasi (kts) → D.2 Datum worksheet' }
  ],
} as const satisfies IamsarFormDef;

/**
 * Nilai overlay per field — fungsi MURNI, dipakai identik di layar & ekspor
 * (satu sumber kebenaran nilai, pola resolveK13FieldValue).
 */
export function resolveTwcFieldValue(
  field: IamsarFormField,
  inputs: IamsarWs1Inputs,
  result: MarineDatumResult | null,
): string {
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input' && field.storeKey) return inputs[field.storeKey];
  return '';
}
