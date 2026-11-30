/**
 * REGISTRY TEMPLATE FORM ASLI — Average wind aloft (AWA) worksheet
 * (App. K-10, hlm fisik 352, Vol II 2022) — BATCH 1.
 *
 * Koordinat dari path vektor halaman asli (scripts/r2cal2_extract.py,
 * PyMuPDF; alat TEREVALIDASI: mereproduksi 165/165 garis registry 6 form
 * teruji). Sistem koordinat tunggal pt y-naik, layar = ekspor.
 *
 * Rumus instruksi K-11: A = thousands of feet interval (dihitung engine
 * dari Altitude interval; isian manual dipakai bila interval tidak
 * terurai); kontribusi = C × A; (D)=ΣA; (E)=arah jumlah vektor; (F)=
 * magnitudo; AWA = E°T (F/D kts). Hasil → ADW B.10/C.7.
 *
 * IDENTITAS HEADER (permintaan operator — tidak lagi menunggu store v2):
 * Case title/number, Date, Planner's name, Datum number dan Search plan
 * terikat kunci `id.*` (input dua arah + derivasi bersama
 * ./identityHeader):
 *  - id.caseTitle — judul kasus ringkas hasil analisis AI asisten dari
 *    soal (mis. "PK-TAL Lost Contact"); isian operator/AI selalu menang;
 *  - id.caseNumber / id.datumNumber — default "01" (editable);
 *  - id.date — TANGGAL SAAT INPUT (hari ini) format Basarnas MMDD
 *    (instruksi operator "tanggal di-input nilainya"); ketikan operator/AI
 *    menang (aturan b.2);
 *  - id.planner — nama perencana mengikuti akun login (seed chain tab);
 *  - id.searchPlan — huruf search plan (default "A"); lingkaran A/B/C
 *    tergambar mengikuti nilai (source decision, aturan C.2).
 */
import type { IamsarFormField, IamsarFormDef, IamsarResolveContext } from './types';
import { lookupComputed, lookupValue } from '@/lib/sar/iamsarFormState';
import { deriveIamsarIdentityHeader } from './identityHeader';

export const IAMSAR_AWA_FORM = {
  id: 'iamsar-awa',
  title: 'Average wind aloft (AWA) worksheet',
  docId: 'iamsar-vol-ii',
  pages: [352] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 352: 'K-10' },
  fields: [
    // Identitas header — input dua arah (kunci id.*) + derivasi bersama
    // (./identityHeader); lihat catatan header di atas.
    { id: 'header-case-title', page: 352, kind: 'input', storeKey: 'id.caseTitle', line: { x0: 114.80, x1: 322.87, y: 724.95 }, note: 'Header — Case title: judul kasus ringkas (analisis AI asisten dari soal, mis. "PK-TAL Lost Contact"; input operator/AI)' },
    { id: 'header-case-number', page: 352, kind: 'input', storeKey: 'id.caseNumber', line: { x0: 390.79, x1: 430.87, y: 724.95 }, note: 'Header — Case number (default "01", editable; input)' },
    { id: 'header-date', page: 352, kind: 'input', storeKey: 'id.date', line: { x0: 457.76, x1: 552.76, y: 724.95 }, note: 'Header — Date: tanggal SAAT INPUT (hari ini) format Basarnas MMDD (ketikan operator/AI menang; input)' },
    { id: 'header-planner', page: 352, kind: 'input', storeKey: 'id.planner', line: { x0: 141.24, x1: 322.87, y: 704.45 }, note: 'Header — Planner\'s name (otomatis nama akun login sampai disunting manual; input)' },
    { id: 'header-datum-number', page: 352, kind: 'input', storeKey: 'id.datumNumber', line: { x0: 399.44, x1: 430.87, y: 704.45 }, note: 'Header — Datum number (default "01", editable; input)' },
    { id: 'header-search-plan', page: 352, kind: 'input', storeKey: 'id.searchPlan', line: { x0: 517.87, x1: 552.76, y: 704.45 }, note: 'Header — Search plan A/B/C (default "A" — dilingkari otomatis; input)' },
    // ---- 8 baris A.1 (kolom persis halaman asli) ----
    ...awaRowFields(),
    // ---- total & hasil (hasil engine) ----
    { id: 'A.1-D', page: 352, kind: 'computed', line: { x0: 231.50, x1: 299.81, y: 428.99 }, note: 'A.1 (D) — Total altitude loss (thousands of feet) = ΣA, engine' },
    { id: 'A.1-E', page: 352, kind: 'computed', line: { x0: 392.13, x1: 451.20, y: 428.81 }, note: 'A.1 (E) — Vector sum of contributions, arah (°T), engine' },
    { id: 'A.1-F', page: 352, kind: 'computed', line: { x0: 472.44, x1: 525.14, y: 428.99 }, note: 'A.1 (F) — Vector sum of contributions, magnitudo, engine' },
    { id: 'A.2-dir', page: 352, kind: 'computed', line: { x0: 311.81, x1: 367.80, y: 389.43 }, note: 'A.2 — AWA arah (°T) = E, engine → ADW B.10/C.7' },
    { id: 'A.2-spd', page: 352, kind: 'computed', line: { x0: 392.13, x1: 444.27, y: 389.61 }, note: 'A.2 — AWA laju (kts) = F/D, engine → ADW B.10/C.7' },
  ],
  circles: [
    // Lingkaran search plan mengikuti kunci id.searchPlan (default "A" —
    // seed store; aturan C.2 decision: tergambar bila nilai kunci = opsi).
    { id: 'header-plan-A', page: 352, option: 'A', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 488.69, x1: 495.70, y0: 702.66, y1: 715.15 }, note: 'Header — Search plan A (tergambar bila id.searchPlan = "A")' },
    { id: 'header-plan-B', page: 352, option: 'B', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 498.62, x1: 505.03, y0: 702.66, y1: 715.15 }, note: 'Header — Search plan B (tergambar bila id.searchPlan = "B")' },
    { id: 'header-plan-C', page: 352, option: 'C', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 507.95, x1: 514.95, y0: 702.66, y1: 715.15 }, note: 'Header — Search plan C (tergambar bila id.searchPlan = "C")' },
  ],
} as const satisfies IamsarFormDef;

/** Baris A.1 (8 baris × 7 kolom, koordinat persis halaman asli). */
function awaRowFields(): IamsarFormField[] {
  const ys = [603.56, 584.86, 566.17, 547.47, 528.77, 510.08, 491.38, 472.68];
  const cols = {
    alt: [70.87, 127.18],
    intFrom: [151.18, 176.10],
    // Keputusan kalibrasi B5: intTo diperlebar +19,5 pt (207.50 → 227.00) ke gap
    // cetak kosong — terverifikasi hlm 352 tidak ada kata/garis cetak pada
    // x 207.5..227.0 di seluruh band 8 baris (skrip batch5_calib.py); margin
    // 4,5 pt ke kolom (A) kft (231.50). 5 digit kini muat ≥ 8,5 pt floor.
    intTo: [187.18, 227.00],
    kft: [231.50, 287.81],
    dir: [311.81, 355.17],
    spd: [392.13, 432.83],
    contrib: [472.44, 525.14],
  } as const;
  const fields: IamsarFormField[] = [];
  ys.forEach((y, i) => {
    const r = i + 1;
    fields.push(
      { id: `A.1-r${r}-alt`, page: 352, kind: 'input', storeKey: `awa.A.1-r${r}-alt`, line: { x0: cols.alt[0], x1: cols.alt[1], y }, noUnit: true, note: `A.1 baris ${r} — Altitude of observation (input)` },
      { id: `A.1-r${r}-intFrom`, page: 352, kind: 'input', storeKey: `awa.A.1-r${r}-intFrom`, line: { x0: cols.intFrom[0], x1: cols.intFrom[1], y }, noUnit: true, note: `A.1 baris ${r} — Altitude interval atas (ft, input)` },
      { id: `A.1-r${r}-intTo`, page: 352, kind: 'input', storeKey: `awa.A.1-r${r}-intTo`, line: { x0: cols.intTo[0], x1: cols.intTo[1], y }, noUnit: true, underlineExtend: true, note: `A.1 baris ${r} — Altitude interval bawah (ft, input)` },
      { id: `A.1-r${r}-kft`, page: 352, kind: 'input', storeKey: `awa.A.1-r${r}-kft`, line: { x0: cols.kft[0], x1: cols.kft[1], y }, noUnit: true, note: `A.1 baris ${r} — Thousands of feet (A); dihitung engine dari interval, isian manual dipakai bila interval kosong` },
      { id: `A.1-r${r}-dir`, page: 352, kind: 'input', storeKey: `awa.A.1-r${r}-dir`, line: { x0: cols.dir[0], x1: cols.dir[1], y }, note: `A.1 baris ${r} — Wind direction (B, °T, input)` },
      { id: `A.1-r${r}-spd`, page: 352, kind: 'input', storeKey: `awa.A.1-r${r}-spd`, line: { x0: cols.spd[0], x1: cols.spd[1], y }, note: `A.1 baris ${r} — Wind speed (C, kts, input)` },
      { id: `A.1-r${r}-contrib`, page: 352, kind: 'computed', line: { x0: cols.contrib[0], x1: cols.contrib[1], y }, note: `A.1 baris ${r} — Wind contribution (A×C), engine` },
    );
  });
  return fields;
}

export type IamsarAwaFieldId = (typeof IAMSAR_AWA_FORM.fields)[number]['id'];

const fmt = (v: number | null | undefined, d = 1): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '' : v.toFixed(d);

/** Nilai overlay per field — MURNI; input: override > store > derivasi header; computed: override > engine. */
export function resolveAwaFieldValue(field: IamsarFormField, ctx: IamsarResolveContext): string {
  const { store, results } = ctx;
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input') {
    const manual = field.storeKey ? lookupValue(store, field.storeKey) : '';
    if (manual.trim() !== '') return manual;
    // DERIVASI OTOMATIS kotak header yang kosong (permintaan operator —
    // ./identityHeader: Case/Datum number "01", Date MMDD, Search plan "A");
    // baris A.1 tak punya derivasi → tetap kosong tanpa rekaan.
    return deriveIamsarIdentityHeader(field.id, (k) => lookupValue(store, k));
  }
  const awa = results.awa;
  if (!awa) return '';
  const idx = field.id.startsWith('A.1-r') ? parseInt(field.id.match(/r(\d)/)?.[1] ?? '0', 10) - 1 : -1;
  switch (field.id) {
    case 'A.1-D':
      return lookupComputed(store, 'awa.A.1-D', fmt(awa.totalKft));
    case 'A.1-E':
      return lookupComputed(store, 'awa.A.1-E', fmt(awa.sumDirDegT));
    case 'A.1-F':
      return lookupComputed(store, 'awa.A.1-F', fmt(awa.sumMagKtFt));
    case 'A.2-dir':
      return lookupComputed(store, 'awa.A.2-dir', fmt(awa.awaDirDegT));
    case 'A.2-spd':
      return lookupComputed(store, 'awa.A.2-spd', fmt(awa.awaSpeedKts, 2));
    default:
      if (idx >= 0 && field.id.endsWith('-contrib')) {
        const c = awa.rows[idx]?.contribKtFt ?? null;
        return lookupComputed(store, `awa.${field.id}`, c !== null ? fmt(c) : '');
      }
      return '';
  }
}
