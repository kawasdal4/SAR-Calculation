/**
 * REGISTRY TEMPLATE FORM ASLI — Total probable error of position (E)
 * worksheet for land and marine environments (App. K-31/K-32, hlm fisik
 * 373–374, Vol II 2022) — BATCH 1 (ikatan penuh).
 *
 * Koordinat: path vektor halaman asli (r2cal2, terevalidasi 165/165).
 * Ikatan Batch 1:
 *  - A.4 = A.2 × A.3 (DR rate% × DR distance — engine, komponen X).
 *  - A.5 = glide distance: jumlah jarak glide ADW bila descent heading
 *    tidak diketahui (MAP-04), else input manual 'te.A.5'.
 *  - C.2/C.3 = DR rate% & DR distance unit pencari (input) → C.4 engine.
 *  - C.4 = C.2 × C.3 (komponen Y — engine; sebelumnya kosong).
 *  - A.6/B.1/B.2/B.3/C.5/D.1/D.2 sudah engine (R2-1).
 */
import type { IamsarFormField, IamsarFormDef, IamsarResolveContext } from './types';
import { lookupComputed, lookupValue } from '@/lib/sar/iamsarFormState';
import { adwGlideUncertaintyNm } from '@/lib/sar/iamsarFormState';
import { deriveIamsarIdentityHeader } from './identityHeader';

export const IAMSAR_TOTAL_E_FORM = {
  id: 'iamsar-total-e',
  title: 'Total probable error of position (E) worksheet for land and marine environments',
  docId: 'iamsar-vol-ii',
  pages: [373, 374] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 373: 'K-31', 374: 'K-32' },
  fields: [
    { id: 'header-case-title', page: 373, kind: 'input', storeKey: 'id.caseTitle', line: { x0: 143.15, x1: 351.21, y: 725.39 }, note: 'Header — Case title: judul kasus ringkas (analisis AI asisten dari soal, mis. "PK-TAL Lost Contact"; input operator/AI)' },
    { id: 'header-case-number', page: 373, kind: 'input', storeKey: 'id.caseNumber', line: { x0: 416.22, x1: 495.21, y: 725.39 }, note: 'Header — Case number (default "01", editable; input)' },
    { id: 'header-date', page: 373, kind: 'input', storeKey: 'id.date', line: { x0: 522.11, x1: 581.10, y: 725.39 }, note: 'Header — Date: tanggal kasus format Basarnas MMDD (kosong = tanggal ter-input worksheet hulu, bila belum ada → tanggal SAAT INPUT; input)' },
    { id: 'header-planner', page: 373, kind: 'input', storeKey: 'id.planner', line: { x0: 169.58, x1: 351.21, y: 704.89 }, note: 'Header — Planner\'s name (otomatis nama akun login sampai disunting manual; input)' },
    { id: 'header-datum-number', page: 373, kind: 'input', storeKey: 'id.datumNumber', line: { x0: 424.87, x1: 459.21, y: 704.89 }, note: 'Header — Datum number (default "01", editable; input)' },
    { id: 'header-search-plan', page: 373, kind: 'input', storeKey: 'id.searchPlan', line: { x0: 546.21, x1: 581.10, y: 704.89 }, note: 'Header — Search plan A/B/C (default "A" — dilingkari otomatis; input)' },
    { id: 'A.1', page: 373, kind: 'input', storeKey: 'fixErrorNm', line: { x0: 479.21, x1: 549.05, y: 605.89 }, note: 'A.1 — Navigational fix error (NM, tabel N-1/N-2) → X' },
    { id: 'A.2', page: 373, kind: 'input', storeKey: 'drRatePct', line: { x0: 479.21, x1: 549.05, y: 570.89 }, note: 'A.2 — DR error rate (%, tabel N-3) → X' },
    { id: 'A.3', page: 373, kind: 'input', storeKey: 'drDistanceNm', line: { x0: 479.21, x1: 549.05, y: 548.39 }, note: 'A.3 — DR distance since last fix (NM) → X' },
    { id: 'A.4', page: 373, kind: 'computed', line: { x0: 479.21, x1: 549.05, y: 513.39 }, note: 'A.4 — DR navigational error = A.2 × A.3 (NM, engine)' },
    { id: 'A.5', page: 373, kind: 'computed', line: { x0: 479.21, x1: 549.05, y: 478.39 }, note: 'A.5 — Glide distance (NM): dari ADW bila heading tak diketahui (MAP-04), else input te.A.5' },
    { id: 'A.6', page: 373, kind: 'computed', line: { x0: 479.21, x1: 549.05, y: 418.39 }, note: 'A.6 — Probable initial position error X (NM, engine)' },
    { id: 'B.1', page: 373, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 355.39 }, note: 'B.1 — Drift interval (hours, baca-balik B.2 Datum)' },
    { id: 'B.2', page: 373, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 320.39 }, note: 'B.2 — DVe (kts, dari F.4 Datum)' },
    { id: 'B.3', page: 373, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 285.39 }, note: 'B.3 — De = B.1×B.2 (NM, engine)' },
    { id: 'C.1', page: 373, kind: 'input', storeKey: 'facilityFixErrorNm', line: { x0: 479.21, x1: 549.21, y: 223.39 }, note: 'C.1 — Navigational fix error unit pencari (NM) → Y' },
    { id: 'C.2', page: 373, kind: 'input', storeKey: 'te.C.2', line: { x0: 479.21, x1: 549.21, y: 188.39 }, note: 'C.2 — DR error rate unit pencari (%, tabel N-3, input) → Y' },
    { id: 'C.3', page: 373, kind: 'input', storeKey: 'te.C.3', line: { x0: 479.21, x1: 549.21, y: 165.89 }, note: 'C.3 — DR distance unit pencari (NM, input) → Y' },
    { id: 'C.4', page: 373, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 130.89 }, note: 'C.4 — DR navigational error unit pencari = C.2 × C.3 (NM, engine)' },
    { id: 'C.5', page: 374, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 763.95 }, note: 'C.5 — Y = C.1+C.4 (NM, engine) — halaman 2' },
    { id: 'D.1', page: 374, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 698.95 }, note: 'D.1 — E² = X²+De²+Y² (NM², engine) — halaman 2' },
    { id: 'D.2', page: 374, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 662.95 }, note: 'D.2 — E = √(X²+De²+Y²) (NM, engine) — halaman 2' }
  ],
  circles: [
    // Lingkaran search plan mengikuti kunci id.searchPlan (default "A" —
    // seed store; aturan C.2 decision). Kotak huruf tercetak A/B/C hlm 373
    // diekstrak per karakter dari PDF asli (scripts/iamsar_search_plan_chars.py)
    // — terkalibrasi persis metode kotak TERVALIDASI hlm 348/352/393.
    { id: 'header-plan-A', page: 373, option: 'A', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 517.04, x1: 524.04, y0: 703.09, y1: 715.59 }, note: 'Header — Search plan A (tergambar bila id.searchPlan = "A")' },
    { id: 'header-plan-B', page: 373, option: 'B', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 526.96, x1: 533.38, y0: 703.09, y1: 715.59 }, note: 'Header — Search plan B (tergambar bila id.searchPlan = "B")' },
    { id: 'header-plan-C', page: 373, option: 'C', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 536.30, x1: 543.30, y0: 703.09, y1: 715.59 }, note: 'Header — Search plan C (tergambar bila id.searchPlan = "C")' },
  ],
} as const satisfies IamsarFormDef;

export type IamsarTotalEFieldId = (typeof IAMSAR_TOTAL_E_FORM.fields)[number]['id'];

const fmt = (v: number | null | undefined, d = 2): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '' : v.toFixed(d);

/** Nilai overlay per field — MURNI; input: override > store; computed: override > engine. */
export function resolveTotalEFieldValue(field: IamsarFormField, ctx: IamsarResolveContext): string {
  const { store, results } = ctx;
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input') {
    const manual = field.storeKey ? lookupValue(store, field.storeKey) : '';
    if (manual.trim() !== '') return manual;
    // DERIVASI OTOMATIS kotak header yang kosong (./identityHeader —
    // Case/Datum number "01", Date MMDD, Search plan "A").
    return deriveIamsarIdentityHeader(field.id, (k) => lookupValue(store, k));
  }
  const datum = results.datum;
  const num = (raw: string): number | null => {
    const v = parseFloat(raw.trim());
    return Number.isFinite(v) ? v : null;
  };
  const drRate = num(lookupValue(store, 'drRatePct'));
  const drDist = num(lookupValue(store, 'drDistanceNm'));
  const a4 = drRate !== null && drDist !== null ? (drRate * drDist) / 100 : null;
  const c2 = num(lookupValue(store, 'te.C.2'));
  const c3 = num(lookupValue(store, 'te.C.3'));
  const c4 = c2 !== null && c3 !== null ? (c2 * c3) / 100 : null;
  const glideAdw = adwGlideUncertaintyNm(results);
  const glide = glideAdw !== null
    ? num(lookupComputed(store, 'te.A.5', String(glideAdw)))
    : num(lookupValue(store, 'te.A.5'));
  switch (field.id) {
    case 'A.4':
      return lookupComputed(store, 'te.A.4', fmt(a4));
    case 'A.5':
      return lookupComputed(store, 'te.A.5', glide !== null ? fmt(glide) : '');
    case 'A.6':
      return lookupComputed(store, 'te.A.6', datum ? fmt(datum.xNm) : '');
    case 'B.1':
      return lookupComputed(store, 'te.B.1', lookupValue(store, 'intervalHours'));
    case 'B.2':
      return lookupComputed(store, 'te.B.2', datum ? fmt(datum.dveKts) : '');
    case 'B.3':
      return lookupComputed(store, 'te.B.3', datum ? fmt(datum.deNm) : '');
    case 'C.4':
      return lookupComputed(store, 'te.C.4', fmt(c4));
    case 'C.5':
      return lookupComputed(store, 'te.C.5', datum ? fmt(datum.yNm) : '');
    case 'D.1':
      return lookupComputed(store, 'te.D.1', datum ? fmt(datum.e.E * datum.e.E) : '');
    case 'D.2':
      return lookupComputed(store, 'te.D.2', datum ? fmt(datum.e.E) : '');
    default:
      return '';
  }
}
