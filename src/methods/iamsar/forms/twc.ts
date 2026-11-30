/**
 * REGISTRY TEMPLATE FORM ASLI — Total water current (TWC) worksheet
 * (App. K-22, hlm fisik 364, Vol II 2022) — BATCH 1 (ikatan penuh).
 *
 * Koordinat: path vektor halaman asli (r2cal2, terevalidasi 165/165).
 * Dua jalur yang TIDAK boleh dijumlahkan bersamaan (instruksi K-23..K-25):
 *  - Observed (A.2/A.3) → part D Datum; Computed (B.5/B.6) → part D Datum.
 *  - Pemilihan jalur = keputusan operator ('twc.path': ''|'observed'|'computed').
 *  - B.5 = jumlah vektor komponen TC/SC/WC/OWC (engine; MB di bawah form);
 *    B.6 = √(TCe²+SCe²+WCe²+OWCe²) (rumus tercetak pada form).
 *  - B.3a/B.3b = readback worksheet WC (read-only).
 *
 * IDENTITAS HEADER (permintaan operator — tidak lagi menunggu store v2):
 * Case title/number, Date, Planner's name, Datum number dan Search plan
 * terikat kunci `id.*` YANG SAMA dengan worksheet AWA/ADW/EA (input dua
 * arah + derivasi bersama ./identityHeader): case title = analisis AI
 * asisten dari soal (mis. "PK-TAL Lost Contact"); Case/Datum number
 * default "01" (editable); Date = TANGGAL SAAT INPUT (hari ini) MMDD
 * Basarnas (instruksi operator); Planner = nama akun login (seed
 * chain tab); Search plan default "A" — dilingkari otomatis.
 */
import type { IamsarFormField, IamsarFormDef, IamsarResolveContext } from './types';
import { lookupComputed, lookupValue } from '@/lib/sar/iamsarFormState';
import { deriveIamsarIdentityHeader } from './identityHeader';

export const IAMSAR_TWC_FORM = {
  id: 'iamsar-twc',
  title: 'Total water current (TWC) worksheet',
  docId: 'iamsar-vol-ii',
  pages: [364] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 364: 'K-22' },
  fields: [
    { id: 'header-case-title', page: 364, kind: 'input', storeKey: 'id.caseTitle', line: { x0: 118.87, x1: 322.87, y: 741.39 }, note: 'Header — Case title: judul kasus ringkas (analisis AI asisten dari soal, mis. "PK-TAL Lost Contact"; input operator/AI)' },
    { id: 'header-case-number', page: 364, kind: 'input', storeKey: 'id.caseNumber', line: { x0: 390.79, x1: 466.87, y: 741.39 }, note: 'Header — Case number (default "01", editable; input)' },
    { id: 'header-date', page: 364, kind: 'input', storeKey: 'id.date', line: { x0: 493.76, x1: 552.76, y: 741.39 }, note: 'Header — Date: tanggal SAAT INPUT (hari ini) format Basarnas MMDD (ketikan operator/AI menang; input)' },
    { id: 'header-planner', page: 364, kind: 'input', storeKey: 'id.planner', line: { x0: 141.24, x1: 322.87, y: 720.89 }, note: 'Header — Planner\'s name (otomatis nama akun login sampai disunting manual; input)' },
    { id: 'header-datum-number', page: 364, kind: 'input', storeKey: 'id.datumNumber', line: { x0: 399.44, x1: 430.87, y: 720.89 }, note: 'Header — Datum number (default "01", editable; input)' },
    { id: 'header-search-plan', page: 364, kind: 'input', storeKey: 'id.searchPlan', line: { x0: 517.87, x1: 552.76, y: 720.89 }, note: 'Header — Search plan A/B/C (default "A" — dilingkari otomatis; input)' },
    { id: 'A.1', page: 364, kind: 'input', storeKey: 'twc.A.1', line: { x0: 410.87, x1: 520.87, y: 661.39 }, note: 'A.1 — Source (DMB/debris/oil, input)' },
    { id: 'A.2-dir', page: 364, kind: 'input', storeKey: 'twc.A.2-dir', line: { x0: 340.87, x1: 410.87, y: 638.89 }, note: 'A.2 — Observed set/drift arah (°T, input)' },
    { id: 'A.2-spd', page: 364, kind: 'input', storeKey: 'twc.A.2-spd', line: { x0: 450.87, x1: 520.87, y: 638.89 }, note: 'A.2 — Observed set/drift laju (kts, input)' },
    { id: 'A.3', page: 364, kind: 'input', storeKey: 'twc.A.3', line: { x0: 450.87, x1: 520.87, y: 616.39 }, note: 'A.3 — TWCo observasi (kts, input)' },
    { id: 'B.1a', page: 364, kind: 'input', storeKey: 'twc.B.1a', line: { x0: 408.87, x1: 520.87, y: 523.89 }, note: 'B.1a — Source tidal current (input)' },
    { id: 'B.1b-dir', page: 364, kind: 'input', storeKey: 'twc.B.1b-dir', line: { x0: 343.79, x1: 410.87, y: 492.89 }, note: 'B.1b — TC set/drift arah (°T, input)' },
    { id: 'B.1b-spd', page: 364, kind: 'input', storeKey: 'twc.B.1b-spd', line: { x0: 450.87, x1: 521.79, y: 492.89 }, note: 'B.1b — TC set/drift laju (kts, input)' },
    { id: 'B.1c', page: 364, kind: 'input', storeKey: 'twc.B.1c', line: { x0: 450.87, x1: 520.87, y: 474.39 }, note: 'B.1c — TCe (kts, input)' },
    { id: 'B.2a', page: 364, kind: 'input', storeKey: 'twc.B.2a', line: { x0: 408.87, x1: 520.87, y: 433.39 }, note: 'B.2a — Source sea current (input)' },
    { id: 'B.2b-dir', page: 364, kind: 'input', storeKey: 'twc.B.2b-dir', line: { x0: 341.79, x1: 408.87, y: 414.89 }, note: 'B.2b — SC set/drift arah (°T, input)' },
    { id: 'B.2b-spd', page: 364, kind: 'input', storeKey: 'twc.B.2b-spd', line: { x0: 450.87, x1: 520.87, y: 414.89 }, note: 'B.2b — SC set/drift laju (kts, input)' },
    { id: 'B.2c', page: 364, kind: 'input', storeKey: 'twc.B.2c', line: { x0: 450.87, x1: 520.87, y: 396.39 }, note: 'B.2c — SCe (kts, input)' },
    { id: 'B.3a-dir', page: 364, kind: 'computed', line: { x0: 341.79, x1: 408.87, y: 342.89 }, note: 'B.3a — WC set/drift arah (°T, readback worksheet WC, read-only)' },
    { id: 'B.3a-spd', page: 364, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 342.89 }, note: 'B.3a — WC set/drift laju (kts, readback worksheet WC, read-only)' },
    { id: 'B.3b', page: 364, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 324.39 }, note: 'B.3b — WCe (kts, readback worksheet WC baris 7, read-only)' },
    { id: 'B.4a', page: 364, kind: 'input', storeKey: 'twc.B.4a', line: { x0: 408.87, x1: 520.87, y: 285.39 }, note: 'B.4a — Source other water current (input)' },
    { id: 'B.4b-dir', page: 364, kind: 'input', storeKey: 'twc.B.4b-dir', line: { x0: 338.87, x1: 408.87, y: 266.89 }, note: 'B.4b — OWC set/drift arah (°T, input)' },
    { id: 'B.4b-spd', page: 364, kind: 'input', storeKey: 'twc.B.4b-spd', line: { x0: 450.87, x1: 520.87, y: 266.89 }, note: 'B.4b — OWC set/drift laju (kts, input)' },
    { id: 'B.4c', page: 364, kind: 'input', storeKey: 'twc.B.4c', line: { x0: 450.87, x1: 520.87, y: 248.39 }, note: 'B.4c — OWCe (kts, input)' },
    { id: 'B.5-dir', page: 364, kind: 'computed', line: { x0: 340.87, x1: 410.87, y: 225.89 }, note: 'B.5 — Computed TWC set/drift arah (°T, engine jumlah vektor) → D.1 Datum' },
    { id: 'B.5-spd', page: 364, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 225.89 }, note: 'B.5 — Computed TWC set/drift laju (kts, engine) → D.1 Datum' },
    { id: 'B.6', page: 364, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 188.89 }, note: 'B.6 — Computed TWCe = √(TCe²+SCe²+WCe²+OWCe²) (kts, engine) → D.2 Datum' },
  ],
  circles: [
    // Lingkaran search plan mengikuti kunci id.searchPlan (default "A" —
    // seed store; aturan C.2 decision). Kotak huruf tercetak A/B/C hlm 364
    // diekstrak per karakter dari PDF asli (scripts/iamsar_search_plan_chars.py)
    // — terkalibrasi persis metode kotak TERVALIDASI hlm 348/352/393.
    { id: 'header-plan-A', page: 364, option: 'A', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 488.69, x1: 495.70, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan A (tergambar bila id.searchPlan = "A")' },
    { id: 'header-plan-B', page: 364, option: 'B', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 498.62, x1: 505.03, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan B (tergambar bila id.searchPlan = "B")' },
    { id: 'header-plan-C', page: 364, option: 'C', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 507.95, x1: 514.95, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan C (tergambar bila id.searchPlan = "C")' },
  ],
} as const satisfies IamsarFormDef;

export type IamsarTwcFieldId = (typeof IAMSAR_TWC_FORM.fields)[number]['id'];

const fmt = (v: number | null | undefined, d = 1): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '' : v.toFixed(d);

/** Kotak input TWC yang TIDAK ada derivasi antar-worksheet-nya — bila
 *  operator tidak mengisi (sumber tidak tersedia: tidak ada observasi DMB,
 *  tidal table, atau OWC di kasus), tampil "N/A" (permintaan operator
 *  "apabila memang kosong beri keterangan aja N/A"), bukan kosong.
 *  Header identitas (Case/Date/Planner/Datum number/Search plan) TIDAK
 *  termasuk — kotaknya tetap diisi derivasi header. */
const TWC_NA_KEYS: ReadonlySet<string> = new Set([
  'twc.A.1',
  'twc.A.2-dir',
  'twc.A.2-spd',
  'twc.A.3',
  'twc.B.1a',
  'twc.B.1b-dir',
  'twc.B.1b-spd',
  'twc.B.1c',
  'twc.B.2a',
  'twc.B.2b-dir',
  'twc.B.2b-spd',
  'twc.B.2c',
  'twc.B.4a',
  'twc.B.4b-dir',
  'twc.B.4b-spd',
  'twc.B.4c',
]);

/** Nilai overlay per field — MURNI; input: override > store > derivasi header; computed: override > engine. */
export function resolveTwcFieldValue(field: IamsarFormField, ctx: IamsarResolveContext): string {
  const { store, results } = ctx;
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input') {
    const manual = field.storeKey ? lookupValue(store, field.storeKey) : '';
    if (manual.trim() !== '') return manual;
    // Kotak tanpa data kasus → "N/A" (dicek SEBELUM derivasi header supaya
    // kotak data tidak ikut terisi derivasi Case/Date).
    if (field.storeKey && TWC_NA_KEYS.has(field.storeKey)) return 'N/A';
    // DERIVASI OTOMATIS kotak header yang kosong (./identityHeader —
    // Case/Datum number "01", Date MMDD, Search plan "A").
    return deriveIamsarIdentityHeader(field.id, (k) => lookupValue(store, k));
  }
  const twc = results.twc;
  if (!twc) return '';
  switch (field.id) {
    case 'B.3a-dir':
      return lookupComputed(store, 'twc.B.3a-dir', fmt(results.wc?.wcDirDegT ?? null));
    case 'B.3a-spd':
      return lookupComputed(store, 'twc.B.3a-spd', fmt(results.wc?.wcSpeedKts ?? null, 2));
    case 'B.3b': {
      const wce = results.wc && results.wc.wcSpeedKts !== null ? lookupValue(store, 'wc.7') : '';
      return lookupComputed(store, 'twc.B.3b', wce);
    }
    case 'B.5-dir':
      return lookupComputed(store, 'twc.B.5-dir', fmt(twc.computed?.dirDegT ?? null));
    case 'B.5-spd':
      return lookupComputed(store, 'twc.B.5-spd', fmt(twc.computed?.speedKts ?? null, 2));
    case 'B.6':
      return lookupComputed(store, 'twc.B.6', fmt(twc.computed?.errorKts ?? null, 2));
    default:
      return '';
  }
}
