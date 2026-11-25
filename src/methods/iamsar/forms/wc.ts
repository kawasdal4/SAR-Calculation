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
import { deriveIamsarIdentityHeader } from './identityHeader';

export const IAMSAR_WC_FORM = {
  id: 'iamsar-wc',
  title: 'Wind current (WC) worksheet',
  docId: 'iamsar-vol-ii',
  pages: [368] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 368: 'K-26' },
  fields: [
    { id: 'header-case-title', page: 368, kind: 'input', storeKey: 'id.caseTitle', line: { x0: 114.80, x1: 322.87, y: 741.39 }, note: 'Header — Case title: judul kasus ringkas (analisis AI asisten dari soal, mis. "PK-TAL Lost Contact"; input operator/AI)' },
    { id: 'header-case-number', page: 368, kind: 'input', storeKey: 'id.caseNumber', line: { x0: 387.87, x1: 466.87, y: 741.39 }, note: 'Header — Case number (default "01", editable; input)' },
    { id: 'header-date', page: 368, kind: 'input', storeKey: 'id.date', line: { x0: 493.76, x1: 552.76, y: 741.39 }, note: 'Header — Date: tanggal kasus format Basarnas MMDD (kosong = tanggal ter-input worksheet hulu, bila belum ada → tanggal SAAT INPUT; input)' },
    { id: 'header-planner', page: 368, kind: 'input', storeKey: 'id.planner', line: { x0: 141.24, x1: 322.87, y: 720.89 }, note: 'Header — Planner\'s name (otomatis nama akun login sampai disunting manual; input)' },
    { id: 'header-datum-number', page: 368, kind: 'input', storeKey: 'id.datumNumber', line: { x0: 396.52, x1: 430.87, y: 720.89 }, note: 'Header — Datum number (default "01", editable; input)' },
    { id: 'header-search-plan', page: 368, kind: 'input', storeKey: 'id.searchPlan', line: { x0: 517.87, x1: 552.76, y: 720.89 }, note: 'Header — Search plan A/B/C (default "A" — dilingkari otomatis; input)' },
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
    // Lingkaran search plan mengikuti kunci id.searchPlan (default "A" —
    // seed store; aturan C.2 decision; kotak huruf tercetak hlm 368).
    { id: 'header-plan-A', page: 368, option: 'A', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 488.69, x1: 495.70, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan A (tergambar bila id.searchPlan = "A")' },
    { id: 'header-plan-B', page: 368, option: 'B', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 498.62, x1: 505.03, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan B (tergambar bila id.searchPlan = "B")' },
    { id: 'header-plan-C', page: 368, option: 'C', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 507.95, x1: 514.95, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan C (tergambar bila id.searchPlan = "C")' },
  ],
} as const satisfies IamsarFormDef;

export type IamsarWcFieldId = (typeof IAMSAR_WC_FORM.fields)[number]['id'];

const fmt = (v: number | null | undefined, d = 1): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '' : v.toFixed(d);

/** Nilai overlay per field — MURNI; input: override > store > derivasi header; computed: override > engine. */
export function resolveWcFieldValue(field: IamsarFormField, ctx: IamsarResolveContext): string {
  const { store, results } = ctx;
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input') {
    const manual = field.storeKey ? lookupValue(store, field.storeKey) : '';
    if (manual.trim() !== '') return manual;
    // DERIVASI OTOMATIS kotak header yang kosong (./identityHeader —
    // Case/Datum number "01", Date MMDD, Search plan "A").
    return deriveIamsarIdentityHeader(field.id, (k) => lookupValue(store, k));
  }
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
