/**
 * REGISTRY TEMPLATE FORM ASLI — Wind current (WC) worksheet
 * (App. K-26, hlm fisik 368, Vol II 2022) — BATCH 1.
 *
 * Koordinat dari path vektor halaman asli (r2cal2, terevalidasi 165/165).
 * Baris form (persis tercetak):
 *  1. ASW dari Datum C.1 (readback hasil worksheet ASW — read-only).
 *  2. Downwind = ASW ± 180° (engine).
 *  3. Wind current drift (kts, figure N-1) — input.
 *  4. Divergence (±°, figure N-1) — input.
 *  5. WC set = downwind ± divergence (add utara, subtract selatan — tercetak;
 *     hemisfer = keputusan operator, kunci 'wc.hemi').
 *  6. WC set/drift (arah baris 5, laju baris 3) — engine → TWC B.3.
 *  7. WCe (kts) — input estimasi.
 *  8. Instruksi "Go to line B.3" — tanpa kotak (tidak ada di registry).
 */
import type { IamsarFormField, IamsarFormDef, IamsarResolveContext } from './types';
import { lookupComputed, lookupValue } from '@/lib/sar/iamsarFormState';

export const IAMSAR_WC_FORM = {
  id: 'iamsar-wc',
  title: 'Wind current (WC) worksheet',
  docId: 'iamsar-vol-ii',
  pages: [368] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 368: 'K-26' },
  fields: [
    { id: 'header-case-title', page: 368, kind: 'unbound', line: { x0: 114.80, x1: 322.87, y: 741.39 }, note: 'Header — Case title (identitas, menunggu store v2)' },
    { id: 'header-case-number', page: 368, kind: 'unbound', line: { x0: 387.87, x1: 466.87, y: 741.39 }, note: 'Header — Case number (identitas, menunggu store v2)' },
    { id: 'header-date', page: 368, kind: 'unbound', line: { x0: 493.76, x1: 552.76, y: 741.39 }, note: 'Header — Date (identitas, menunggu store v2)' },
    { id: 'header-planner', page: 368, kind: 'unbound', line: { x0: 141.24, x1: 322.87, y: 720.89 }, note: 'Header — Planner\'s name (identitas, menunggu store v2)' },
    { id: 'header-datum-number', page: 368, kind: 'unbound', line: { x0: 396.52, x1: 430.87, y: 720.89 }, note: 'Header — Datum number (identitas, menunggu store v2)' },
    { id: 'header-search-plan', page: 368, kind: 'unbound', line: { x0: 517.87, x1: 552.76, y: 720.89 }, note: 'Header — Search plan A/B/C (identitas, menunggu store v2)' },
    { id: '1-dir', page: 368, kind: 'computed', line: { x0: 340.87, x1: 410.87, y: 645.89 }, note: '1 — ASW arah (°T, readback Datum C.1 / worksheet ASW, read-only)' },
    { id: '1-spd', page: 368, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 645.89 }, note: '1 — ASW laju (kts, readback Datum C.1, read-only)' },
    { id: '2', page: 368, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 623.39 }, note: '2 — Downwind direction = ASW ± 180° (°T, engine)' },
    { id: '3', page: 368, kind: 'input', storeKey: 'wc.3', line: { x0: 450.87, x1: 520.87, y: 588.39 }, note: '3 — Wind current drift (kts, figure N-1, input)' },
    { id: '4', page: 368, kind: 'input', storeKey: 'wc.4', line: { x0: 449.50, x1: 520.87, y: 553.39 }, note: '4 — Divergence of wind current (±°, figure N-1, input)' },
    { id: '5', page: 368, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 493.39 }, note: '5 — Wind current set = downwind ± divergence (°T, engine; hemisfer keputusan operator)' },
    { id: '6-dir', page: 368, kind: 'computed', line: { x0: 340.87, x1: 410.87, y: 470.89 }, note: '6 — WC set arah (°T) = baris 5, engine → TWC B.3a' },
    { id: '6-spd', page: 368, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 470.89 }, note: '6 — WC drift laju (kts) = baris 3, engine → TWC B.3a' },
    { id: '7', page: 368, kind: 'input', storeKey: 'wc.7', line: { x0: 450.87, x1: 520.87, y: 448.39 }, note: '7 — Probable error of wind current WCe (kts, input) → TWC B.3b' },
  ],
  circles: [
    { id: 'header-plan-A', page: 368, option: 'A', source: { kind: 'identity', field: 'search-plan' }, box: { x0: 488.69, x1: 495.70, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan A (menunggu store v2)' },
    { id: 'header-plan-B', page: 368, option: 'B', source: { kind: 'identity', field: 'search-plan' }, box: { x0: 498.62, x1: 505.03, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan B (menunggu store v2)' },
    { id: 'header-plan-C', page: 368, option: 'C', source: { kind: 'identity', field: 'search-plan' }, box: { x0: 507.95, x1: 514.95, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan C (menunggu store v2)' },
  ],
} as const satisfies IamsarFormDef;

export type IamsarWcFieldId = (typeof IAMSAR_WC_FORM.fields)[number]['id'];

const fmt = (v: number | null | undefined, d = 1): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '' : v.toFixed(d);

/** Nilai overlay per field — MURNI; input: override > store; computed: override > engine. */
export function resolveWcFieldValue(field: IamsarFormField, ctx: IamsarResolveContext): string {
  const { store, results } = ctx;
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input') return field.storeKey ? lookupValue(store, field.storeKey) : '';
  const wc = results.wc;
  if (!wc) return '';
  switch (field.id) {
    case '1-dir':
      return lookupComputed(store, 'wc.1-dir', fmt(results.asw?.aswDirDegT ?? null));
    case '1-spd':
      return lookupComputed(store, 'wc.1-spd', fmt(results.asw?.aswSpeedKts ?? null, 2));
    case '2':
      return lookupComputed(store, 'wc.2', fmt(wc.downwindDegT));
    case '5':
      return lookupComputed(store, 'wc.5', fmt(wc.wcSetDegT));
    case '6-dir':
      return lookupComputed(store, 'wc.6-dir', fmt(wc.wcDirDegT));
    case '6-spd':
      return lookupComputed(store, 'wc.6-spd', fmt(wc.wcSpeedKts, 2));
    default:
      return '';
  }
}
