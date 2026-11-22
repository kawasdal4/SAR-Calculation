/**
 * REGISTRY TEMPLATE FORM ASLI — Average surface wind (ASW) worksheet (App. K-19 (hlm fisik 361), Vol II 2022).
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

export const IAMSAR_ASW_FORM = {
  id: 'iamsar-asw',
  title: 'Average surface wind (ASW) worksheet',
  docId: 'iamsar-vol-ii',
  pages: [361] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 361: 'K-19' },
  fields: [
    { id: 'header-case-title', page: 361, kind: 'unbound', line: { x0: 147.21, x1: 351.21, y: 741.39 }, note: 'Header — Case title (identitas, menunggu store v2)' },
    { id: 'header-case-number', page: 361, kind: 'unbound', line: { x0: 419.14, x1: 498.13, y: 741.39 }, note: 'Header — Case number (identitas, menunggu store v2)' },
    { id: 'header-date', page: 361, kind: 'unbound', line: { x0: 525.03, x1: 581.10, y: 741.39 }, note: 'Header — Date (identitas, menunggu store v2)' },
    { id: 'header-planner', page: 361, kind: 'unbound', line: { x0: 169.58, x1: 351.21, y: 720.89 }, note: 'Header — Planner\'s name (identitas, menunggu store v2)' },
    { id: 'header-datum-number', page: 361, kind: 'unbound', line: { x0: 427.79, x1: 459.21, y: 720.89 }, note: 'Header — Datum number (identitas, menunggu store v2)' },
    { id: 'header-search-plan', page: 361, kind: 'unbound', line: { x0: 549.13, x1: 581.10, y: 720.89 }, note: 'Header — Search plan A/B/C (identitas, menunggu store v2)' },
    { id: 'A.1-r1-time', page: 361, kind: 'unbound', line: { x0: 99.21, x1: 155.53, y: 603.99 }, note: 'A.1 baris 1 — Time of observation (observasi, menunggu store v2)' },
    { id: 'A.1-r1-intFrom', page: 361, kind: 'unbound', line: { x0: 179.53, x1: 204.44, y: 603.99 }, note: 'A.1 baris 1 — Time interval (dari) (observasi, menunggu store v2)' },
    { id: 'A.1-r1-intTo', page: 361, kind: 'unbound', line: { x0: 215.53, x1: 235.84, y: 603.99 }, note: 'A.1 baris 1 — Time interval (ke) (observasi, menunggu store v2)' },
    { id: 'A.1-r1-hours', page: 361, kind: 'unbound', line: { x0: 259.84, x1: 316.16, y: 603.99 }, note: 'A.1 baris 1 — Number of hours (A) (observasi, menunggu store v2)' },
    { id: 'A.1-r1-dir', page: 361, kind: 'unbound', line: { x0: 340.16, x1: 383.52, y: 603.99 }, note: 'A.1 baris 1 — Wind direction (B) (observasi, menunggu store v2)' },
    { id: 'A.1-r1-spd', page: 361, kind: 'unbound', line: { x0: 420.47, x1: 461.17, y: 603.99 }, note: 'A.1 baris 1 — Wind speed (C) (observasi, menunggu store v2)' },
    { id: 'A.1-r1-contrib', page: 361, kind: 'unbound', line: { x0: 500.79, x1: 548.82, y: 603.99 }, note: 'A.1 baris 1 — Wind contribution A×C (observasi, menunggu store v2)' },
    { id: 'A.1-r2-time', page: 361, kind: 'unbound', line: { x0: 99.21, x1: 155.53, y: 585.30 }, note: 'A.1 baris 2 — Time of observation (observasi, menunggu store v2)' },
    { id: 'A.1-r2-intFrom', page: 361, kind: 'unbound', line: { x0: 179.53, x1: 204.44, y: 585.30 }, note: 'A.1 baris 2 — Time interval (dari) (observasi, menunggu store v2)' },
    { id: 'A.1-r2-intTo', page: 361, kind: 'unbound', line: { x0: 215.53, x1: 235.84, y: 585.30 }, note: 'A.1 baris 2 — Time interval (ke) (observasi, menunggu store v2)' },
    { id: 'A.1-r2-hours', page: 361, kind: 'unbound', line: { x0: 259.84, x1: 316.16, y: 585.30 }, note: 'A.1 baris 2 — Number of hours (A) (observasi, menunggu store v2)' },
    { id: 'A.1-r2-dir', page: 361, kind: 'unbound', line: { x0: 340.16, x1: 383.52, y: 585.30 }, note: 'A.1 baris 2 — Wind direction (B) (observasi, menunggu store v2)' },
    { id: 'A.1-r2-spd', page: 361, kind: 'unbound', line: { x0: 420.47, x1: 461.17, y: 585.30 }, note: 'A.1 baris 2 — Wind speed (C) (observasi, menunggu store v2)' },
    { id: 'A.1-r2-contrib', page: 361, kind: 'unbound', line: { x0: 500.79, x1: 548.82, y: 585.30 }, note: 'A.1 baris 2 — Wind contribution A×C (observasi, menunggu store v2)' },
    { id: 'A.1-r3-time', page: 361, kind: 'unbound', line: { x0: 99.21, x1: 155.53, y: 566.60 }, note: 'A.1 baris 3 — Time of observation (observasi, menunggu store v2)' },
    { id: 'A.1-r3-intFrom', page: 361, kind: 'unbound', line: { x0: 179.53, x1: 204.44, y: 566.60 }, note: 'A.1 baris 3 — Time interval (dari) (observasi, menunggu store v2)' },
    { id: 'A.1-r3-intTo', page: 361, kind: 'unbound', line: { x0: 215.53, x1: 235.84, y: 566.60 }, note: 'A.1 baris 3 — Time interval (ke) (observasi, menunggu store v2)' },
    { id: 'A.1-r3-hours', page: 361, kind: 'unbound', line: { x0: 259.84, x1: 316.16, y: 566.60 }, note: 'A.1 baris 3 — Number of hours (A) (observasi, menunggu store v2)' },
    { id: 'A.1-r3-dir', page: 361, kind: 'unbound', line: { x0: 340.16, x1: 383.52, y: 566.60 }, note: 'A.1 baris 3 — Wind direction (B) (observasi, menunggu store v2)' },
    { id: 'A.1-r3-spd', page: 361, kind: 'unbound', line: { x0: 420.47, x1: 461.17, y: 566.60 }, note: 'A.1 baris 3 — Wind speed (C) (observasi, menunggu store v2)' },
    { id: 'A.1-r3-contrib', page: 361, kind: 'unbound', line: { x0: 500.79, x1: 548.82, y: 566.60 }, note: 'A.1 baris 3 — Wind contribution A×C (observasi, menunggu store v2)' },
    { id: 'A.1-r4-time', page: 361, kind: 'unbound', line: { x0: 99.21, x1: 155.53, y: 547.90 }, note: 'A.1 baris 4 — Time of observation (observasi, menunggu store v2)' },
    { id: 'A.1-r4-intFrom', page: 361, kind: 'unbound', line: { x0: 179.53, x1: 204.44, y: 547.90 }, note: 'A.1 baris 4 — Time interval (dari) (observasi, menunggu store v2)' },
    { id: 'A.1-r4-intTo', page: 361, kind: 'unbound', line: { x0: 215.53, x1: 235.84, y: 547.90 }, note: 'A.1 baris 4 — Time interval (ke) (observasi, menunggu store v2)' },
    { id: 'A.1-r4-hours', page: 361, kind: 'unbound', line: { x0: 259.84, x1: 316.16, y: 547.90 }, note: 'A.1 baris 4 — Number of hours (A) (observasi, menunggu store v2)' },
    { id: 'A.1-r4-dir', page: 361, kind: 'unbound', line: { x0: 340.16, x1: 383.52, y: 547.90 }, note: 'A.1 baris 4 — Wind direction (B) (observasi, menunggu store v2)' },
    { id: 'A.1-r4-spd', page: 361, kind: 'unbound', line: { x0: 420.47, x1: 461.17, y: 547.90 }, note: 'A.1 baris 4 — Wind speed (C) (observasi, menunggu store v2)' },
    { id: 'A.1-r4-contrib', page: 361, kind: 'unbound', line: { x0: 500.79, x1: 548.82, y: 547.90 }, note: 'A.1 baris 4 — Wind contribution A×C (observasi, menunggu store v2)' },
    { id: 'A.1-r5-time', page: 361, kind: 'unbound', line: { x0: 99.21, x1: 155.53, y: 529.21 }, note: 'A.1 baris 5 — Time of observation (observasi, menunggu store v2)' },
    { id: 'A.1-r5-intFrom', page: 361, kind: 'unbound', line: { x0: 179.53, x1: 204.44, y: 529.21 }, note: 'A.1 baris 5 — Time interval (dari) (observasi, menunggu store v2)' },
    { id: 'A.1-r5-intTo', page: 361, kind: 'unbound', line: { x0: 215.53, x1: 235.84, y: 529.21 }, note: 'A.1 baris 5 — Time interval (ke) (observasi, menunggu store v2)' },
    { id: 'A.1-r5-hours', page: 361, kind: 'unbound', line: { x0: 259.84, x1: 316.16, y: 529.21 }, note: 'A.1 baris 5 — Number of hours (A) (observasi, menunggu store v2)' },
    { id: 'A.1-r5-dir', page: 361, kind: 'unbound', line: { x0: 340.16, x1: 383.52, y: 529.21 }, note: 'A.1 baris 5 — Wind direction (B) (observasi, menunggu store v2)' },
    { id: 'A.1-r5-spd', page: 361, kind: 'unbound', line: { x0: 420.47, x1: 461.17, y: 529.21 }, note: 'A.1 baris 5 — Wind speed (C) (observasi, menunggu store v2)' },
    { id: 'A.1-r5-contrib', page: 361, kind: 'unbound', line: { x0: 500.79, x1: 548.82, y: 529.21 }, note: 'A.1 baris 5 — Wind contribution A×C (observasi, menunggu store v2)' },
    { id: 'A.1-r6-time', page: 361, kind: 'unbound', line: { x0: 99.21, x1: 155.53, y: 510.51 }, note: 'A.1 baris 6 — Time of observation (observasi, menunggu store v2)' },
    { id: 'A.1-r6-intFrom', page: 361, kind: 'unbound', line: { x0: 179.53, x1: 204.44, y: 510.51 }, note: 'A.1 baris 6 — Time interval (dari) (observasi, menunggu store v2)' },
    { id: 'A.1-r6-intTo', page: 361, kind: 'unbound', line: { x0: 215.53, x1: 235.84, y: 510.51 }, note: 'A.1 baris 6 — Time interval (ke) (observasi, menunggu store v2)' },
    { id: 'A.1-r6-hours', page: 361, kind: 'unbound', line: { x0: 259.84, x1: 316.16, y: 510.51 }, note: 'A.1 baris 6 — Number of hours (A) (observasi, menunggu store v2)' },
    { id: 'A.1-r6-dir', page: 361, kind: 'unbound', line: { x0: 340.16, x1: 383.52, y: 510.51 }, note: 'A.1 baris 6 — Wind direction (B) (observasi, menunggu store v2)' },
    { id: 'A.1-r6-spd', page: 361, kind: 'unbound', line: { x0: 420.47, x1: 461.17, y: 510.51 }, note: 'A.1 baris 6 — Wind speed (C) (observasi, menunggu store v2)' },
    { id: 'A.1-r6-contrib', page: 361, kind: 'unbound', line: { x0: 500.79, x1: 548.82, y: 510.51 }, note: 'A.1 baris 6 — Wind contribution A×C (observasi, menunggu store v2)' },
    { id: 'A.1-r7-time', page: 361, kind: 'unbound', line: { x0: 99.21, x1: 155.53, y: 491.81 }, note: 'A.1 baris 7 — Time of observation (observasi, menunggu store v2)' },
    { id: 'A.1-r7-intFrom', page: 361, kind: 'unbound', line: { x0: 179.53, x1: 204.44, y: 491.81 }, note: 'A.1 baris 7 — Time interval (dari) (observasi, menunggu store v2)' },
    { id: 'A.1-r7-intTo', page: 361, kind: 'unbound', line: { x0: 215.53, x1: 235.84, y: 491.81 }, note: 'A.1 baris 7 — Time interval (ke) (observasi, menunggu store v2)' },
    { id: 'A.1-r7-hours', page: 361, kind: 'unbound', line: { x0: 259.84, x1: 316.16, y: 491.81 }, note: 'A.1 baris 7 — Number of hours (A) (observasi, menunggu store v2)' },
    { id: 'A.1-r7-dir', page: 361, kind: 'unbound', line: { x0: 340.16, x1: 383.52, y: 491.81 }, note: 'A.1 baris 7 — Wind direction (B) (observasi, menunggu store v2)' },
    { id: 'A.1-r7-spd', page: 361, kind: 'unbound', line: { x0: 420.47, x1: 461.17, y: 491.81 }, note: 'A.1 baris 7 — Wind speed (C) (observasi, menunggu store v2)' },
    { id: 'A.1-r7-contrib', page: 361, kind: 'unbound', line: { x0: 500.79, x1: 548.82, y: 491.81 }, note: 'A.1 baris 7 — Wind contribution A×C (observasi, menunggu store v2)' },
    { id: 'A.1-r8-time', page: 361, kind: 'unbound', line: { x0: 99.21, x1: 155.53, y: 473.12 }, note: 'A.1 baris 8 — Time of observation (observasi, menunggu store v2)' },
    { id: 'A.1-r8-intFrom', page: 361, kind: 'unbound', line: { x0: 179.53, x1: 204.44, y: 473.12 }, note: 'A.1 baris 8 — Time interval (dari) (observasi, menunggu store v2)' },
    { id: 'A.1-r8-intTo', page: 361, kind: 'unbound', line: { x0: 215.53, x1: 235.84, y: 473.12 }, note: 'A.1 baris 8 — Time interval (ke) (observasi, menunggu store v2)' },
    { id: 'A.1-r8-hours', page: 361, kind: 'unbound', line: { x0: 259.84, x1: 316.16, y: 473.12 }, note: 'A.1 baris 8 — Number of hours (A) (observasi, menunggu store v2)' },
    { id: 'A.1-r8-dir', page: 361, kind: 'unbound', line: { x0: 340.16, x1: 383.52, y: 473.12 }, note: 'A.1 baris 8 — Wind direction (B) (observasi, menunggu store v2)' },
    { id: 'A.1-r8-spd', page: 361, kind: 'unbound', line: { x0: 420.47, x1: 461.17, y: 473.12 }, note: 'A.1 baris 8 — Wind speed (C) (observasi, menunggu store v2)' },
    { id: 'A.1-r8-contrib', page: 361, kind: 'unbound', line: { x0: 500.79, x1: 548.82, y: 473.12 }, note: 'A.1 baris 8 — Wind contribution A×C (observasi, menunggu store v2)' },
    { id: 'A.1-D', page: 361, kind: 'unbound', line: { x0: 259.84, x1: 328.16, y: 429.42 }, note: 'A.1 (D) — Total hours (menunggu store v2)' },
    { id: 'A.1-E', page: 361, kind: 'unbound', line: { x0: 420.47, x1: 479.55, y: 429.24 }, note: 'A.1 (E) — Vector sum of contributions, arah (°T, menunggu store v2)' },
    { id: 'A.1-F', page: 361, kind: 'unbound', line: { x0: 500.79, x1: 548.82, y: 429.42 }, note: 'A.1 (F) — Vector sum of contributions (NM, menunggu store v2)' },
    { id: 'A.2-dir', page: 361, kind: 'unbound', line: { x0: 420.47, x1: 476.63, y: 389.87 }, note: 'A.2 — ASW arah (°T, hasil worksheet; kotak C.1 Datum menyusul)' },
    { id: 'A.2-spd', page: 361, kind: 'unbound', line: { x0: 500.79, x1: 553.49, y: 390.05 }, note: 'A.2 — ASW laju (kts, hasil worksheet; kotak C.1 Datum menyusul)' },
    { id: 'B.1', page: 361, kind: 'unbound', line: { x0: 500.79, x1: 553.49, y: 328.17 }, note: 'B.1 — ASWe (kts, menunggu store v2)' },
    { id: 'B.2', page: 361, kind: 'input', storeKey: 'aswdVeKts', line: { x0: 500.79, x1: 553.49, y: 309.48 }, note: 'B.2 — ASWDVe (kts) → C.2 Datum worksheet' }
  ],
} as const satisfies IamsarFormDef;

/**
 * Nilai overlay per field — fungsi MURNI, dipakai identik di layar & ekspor
 * (satu sumber kebenaran nilai, pola resolveK13FieldValue).
 */
export function resolveAswFieldValue(
  field: IamsarFormField,
  inputs: IamsarWs1Inputs,
  result: MarineDatumResult | null,
): string {
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input' && field.storeKey) return inputs[field.storeKey];
  return '';
}
