/**
 * REGISTRY TEMPLATE FORM ASLI — Search action plan worksheet — Corner-point
 * method of pattern specification (App. L-23/L-24, hlm fisik 409/410,
 * Vol II 2022) — BATCH 2.
 *
 * KALIBRASI: 0 segmen garis isian pada kedua halaman (template pesan
 * tercetak penuh — terverifikasi ekstraktor) → TIDAK ADA field overlay;
 * nilai tidak pernah ditimpa ke halaman asli (tanpa koordinat ditebak).
 * Tab SAP menyusun PESAN + tabel AREA/CORNER POINTS dari worksheet hulu
 * (engine sapL23: geometri sudut WGS-84) dan mengekspor halaman asli apa
 * adanya sebagai lampiran format.
 */
import type { IamsarFormDef } from './types';

export const IAMSAR_L23_FORM = {
  id: 'iamsar-sap',
  title: 'Search action plan worksheet – Corner-point method of pattern specification',
  docId: 'iamsar-vol-ii',
  pages: [409, 410] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 409: 'L-23', 410: 'L-24' },
  fields: [],
} as const satisfies IamsarFormDef;

export type IamsarL23FieldId = never;
