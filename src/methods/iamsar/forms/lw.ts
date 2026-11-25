/**
 * REGISTRY TEMPLATE FORM ASLI — Leeway (LW) worksheet
 * (App. K-28, hlm fisik 370, Vol II 2022) — BATCH 1 (ikatan penuh).
 *
 * Koordinat: path vektor halaman asli (r2cal2, terevalidasi 165/165).
 * Baris 1/2/3/4/5a/5b = hasil engine (leewayN, Figure N-2/N-3 — APPROX baca
 * graf untuk laju; divergensi & LWe tercetak VERIFIED); baris 6a/6b/7 =
 * hasil engine yang menuang ke Datum E.1/E.2/E.3 dengan override tercatat
 * (kunci legacy 'lwLeftDir' dst. — dipakai bersama panel Datum).
 * Entri objek leeway = keputusan operator (kunci 'lw.entry'; entri ber-
 * legenda ganda wajib pilih sub-kasus 'lw.errSub').
 */
import type { IamsarFormField, IamsarFormDef, IamsarResolveContext } from './types';
import { lookupComputed, lookupValue } from '@/lib/sar/iamsarFormState';
import { deriveIamsarIdentityHeader } from './identityHeader';

export const IAMSAR_LW_FORM = {
  id: 'iamsar-lw',
  title: 'Leeway (LW) worksheet',
  docId: 'iamsar-vol-ii',
  pages: [370] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 370: 'K-28' },
  fields: [
    { id: 'header-case-title', page: 370, kind: 'input', storeKey: 'id.caseTitle', line: { x0: 114.80, x1: 322.87, y: 741.39 }, note: 'Header — Case title: judul kasus ringkas (analisis AI asisten dari soal, mis. "PK-TAL Lost Contact"; input operator/AI)' },
    { id: 'header-case-number', page: 370, kind: 'input', storeKey: 'id.caseNumber', line: { x0: 390.79, x1: 466.87, y: 741.39 }, note: 'Header — Case number (default "01", editable; input)' },
    { id: 'header-date', page: 370, kind: 'input', storeKey: 'id.date', line: { x0: 493.76, x1: 552.76, y: 741.39 }, note: 'Header — Date: tanggal kasus format Basarnas MMDD (kosong = tanggal ter-input worksheet hulu, bila belum ada → tanggal SAAT INPUT; input)' },
    { id: 'header-planner', page: 370, kind: 'input', storeKey: 'id.planner', line: { x0: 141.24, x1: 325.78, y: 720.89 }, note: 'Header — Planner\'s name (otomatis nama akun login sampai disunting manual; input)' },
    { id: 'header-datum-number', page: 370, kind: 'input', storeKey: 'id.datumNumber', line: { x0: 399.44, x1: 430.87, y: 720.89 }, note: 'Header — Datum number (default "01", editable; input)' },
    { id: 'header-search-plan', page: 370, kind: 'input', storeKey: 'id.searchPlan', line: { x0: 517.87, x1: 552.76, y: 720.89 }, note: 'Header — Search plan A/B/C (default "A" — dilingkari otomatis; input)' },
    { id: 'search-object', page: 370, kind: 'input', storeKey: 'id.searchObject', line: { x0: 134.33, x1: 322.87, y: 697.89 }, note: 'Header — Search object (analisis AI asisten; diterapkan setelah operator konfirmasi pilihan di kartu kolom chat; kunci bersama seluruh worksheet ber-header; input)' },
    { id: '1-dir', page: 370, kind: 'computed', line: { x0: 340.87, x1: 410.87, y: 652.89 }, note: '1 — ASW arah (°T, readback Datum C.1, read-only)' },
    { id: '1-spd', page: 370, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 652.89 }, note: '1 — ASW laju (kts, readback Datum C.1, read-only)' },
    { id: '2', page: 370, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 630.39 }, note: '2 — Downwind direction = ASW ± 180° (°T, engine)' },
    { id: '3', page: 370, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 595.39 }, note: '3 — Leeway speed (kts, figure N-2/N-3 via leewayN, APPROX baca graf)' },
    { id: '4', page: 370, kind: 'computed', line: { x0: 462.50, x1: 520.87, y: 560.39 }, note: '4 — Leeway divergence angle (±°, legenda entri tercetak — VERIFIED)' },
    { id: '5a', page: 370, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 519.39 }, note: '5a — LW arah kiri = downwind − divergence (°T, engine)' },
    { id: '5b', page: 370, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 500.89 }, note: '5b — LW arah kanan = downwind + divergence (°T, engine)' },
    { id: '6a-dir', page: 370, kind: 'computed', line: { x0: 338.87, x1: 408.87, y: 459.89 }, note: '6a — LW kiri arah (°T, engine) → E.1 Datum (override: kunci lwLeftDir)' },
    { id: '6a-spd', page: 370, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 459.89 }, note: '6a — LW kiri laju (kts, engine) → E.1 Datum (override: kunci lwLeftSpeed)' },
    { id: '6b-dir', page: 370, kind: 'computed', line: { x0: 338.87, x1: 408.87, y: 441.39 }, note: '6b — LW kanan arah (°T, engine) → E.2 Datum (override: kunci lwRightDir)' },
    { id: '6b-spd', page: 370, kind: 'computed', line: { x0: 453.79, x1: 520.87, y: 441.39 }, note: '6b — LW kanan laju (kts, engine) → E.2 Datum (override: kunci lwRightSpeed)' },
    { id: '7', page: 370, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 406.39 }, note: '7 — LWe (kts, legenda entri; sub-kasus wajib dipilih) → E.3 Datum (override: kunci lwError)' },
  ],
  circles: [
    // Lingkaran search plan mengikuti kunci id.searchPlan (default "A" —
    // seed store; aturan C.2 decision). Kotak huruf tercetak A/B/C hlm 370
    // diekstrak per karakter dari PDF asli (scripts/iamsar_search_plan_chars.py)
    // — terkalibrasi persis metode kotak TERVALIDASI hlm 348/352/393.
    { id: 'header-plan-A', page: 370, option: 'A', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 488.69, x1: 495.70, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan A (tergambar bila id.searchPlan = "A")' },
    { id: 'header-plan-B', page: 370, option: 'B', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 498.62, x1: 505.03, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan B (tergambar bila id.searchPlan = "B")' },
    { id: 'header-plan-C', page: 370, option: 'C', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 507.95, x1: 514.95, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan C (tergambar bila id.searchPlan = "C")' },
  ],
} as const satisfies IamsarFormDef;

export type IamsarLwFieldId = (typeof IAMSAR_LW_FORM.fields)[number]['id'];

const fmt = (v: number | null | undefined, d = 1): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '' : v.toFixed(d);

/** Nilai overlay per field — MURNI; input: override > store > derivasi header; computed: override > engine. */
export function resolveLwFieldValue(field: IamsarFormField, ctx: IamsarResolveContext): string {
  const { store, results } = ctx;
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input') {
    const manual = field.storeKey ? lookupValue(store, field.storeKey) : '';
    if (manual.trim() !== '') return manual;
    // DERIVASI OTOMATIS kotak header yang kosong (./identityHeader —
    // Case/Datum number "01", Date MMDD, Search plan "A").
    return deriveIamsarIdentityHeader(field.id, (k) => lookupValue(store, k));
  }
  const lw = results.lw;
  if (!lw) return '';
  switch (field.id) {
    case '1-dir':
      return lookupComputed(store, 'lw.1-dir', fmt(lw.aswReadback?.dirDegT ?? null));
    case '1-spd':
      return lookupComputed(store, 'lw.1-spd', fmt(lw.aswReadback?.speedKts ?? null, 2));
    case '2':
      return lookupComputed(store, 'lw.2', fmt(lw.downwindDegT));
    case '3':
      return lookupComputed(store, 'lw.3', fmt(lw.leewaySpeedKts, 2));
    case '4':
      return lookupComputed(store, 'lw.4', lw.divergenceDeg !== null ? `±${lw.divergenceDeg}` : '');
    case '5a':
      return lookupComputed(store, 'lw.5a', fmt(lw.leftDirDegT));
    case '5b':
      return lookupComputed(store, 'lw.5b', fmt(lw.rightDirDegT));
    case '6a-dir':
      return lookupComputed(store, 'lwLeftDir', fmt(lw.left?.dirDegT ?? null));
    case '6a-spd':
      return lookupComputed(store, 'lwLeftSpeed', fmt(lw.left?.speedKts ?? null, 2));
    case '6b-dir':
      return lookupComputed(store, 'lwRightDir', fmt(lw.right?.dirDegT ?? null));
    case '6b-spd':
      return lookupComputed(store, 'lwRightSpeed', fmt(lw.right?.speedKts ?? null, 2));
    case '7':
      return lookupComputed(store, 'lwError', fmt(lw.lwErrorKts, 2));
    default:
      return '';
  }
}
