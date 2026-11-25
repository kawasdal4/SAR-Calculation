/**
 * REGISTRY TEMPLATE FORM ASLI — Average surface wind (ASW) worksheet
 * (App. K-19, hlm fisik 361, Vol II 2022) — BATCH 1 (ikatan penuh).
 *
 * Koordinat: path vektor halaman asli (r2cal2, terevalidasi 165/165 garis
 * registry). Rumus instruksi K-20: kontribusi = kecepatan × jam (jam =
 * akhir − awal interval, dihitung engine; isian manual dipakai bila
 * interval tidak terurai); (D)=Σ jam; (E)=arah jumlah vektor; (F)=
 * magnitudo; A.2 = E°T (F/D kts) → Datum C.1; B.1/B.2 = estimasi manual
 * (ASWe 5/8 kt, ASWDVe 0.3/0.5 kt — default instruksi, bukan hasil engine).
 * Peringatan D > 24 jam tanpa justifikasi (kunci 'asw.justify').
 *
 * IDENTITAS HEADER (permintaan operator — worksheet terlampir, tidak lagi
 * menunggu store v2): Case title/number, Date, Planner's name, Datum number
 * dan Search plan terikat kunci `id.*` (input dua arah + derivasi bersama
 * ./identityHeader) YANG SAMA dengan worksheet AWA/ADW/EA — satu store:
 *  - id.caseTitle — judul kasus ringkas hasil analisis AI asisten dari
 *    soal (mis. "PK-TAL Lost Contact"); isian operator/AI selalu menang;
 *  - id.caseNumber / id.datumNumber — default "01" (editable);
 *  - id.date — tanggal kasus format Basarnas MMDD; kosong = derivasi dari
 *    tanggal ter-input worksheet hulu, bila belum ada → TANGGAL SAAT INPUT
 *    (hari ini, MMDD Basarnas);
 *  - id.planner — nama perencana mengikuti akun login (seed chain tab);
 *  - id.searchPlan — huruf search plan (default "A"); lingkaran A/B/C
 *    tergambar mengikuti nilai (source decision, aturan C.2).
 */
import type { IamsarFormField, IamsarFormDef } from './types';
import { lookupComputed, lookupValue } from '@/lib/sar/iamsarFormState';
import { deriveIamsarIdentityHeader } from './identityHeader';
import type { IamsarResolveContext } from './types';

export const IAMSAR_ASW_FORM = {
  id: 'iamsar-asw',
  title: 'Average surface wind (ASW) worksheet',
  docId: 'iamsar-vol-ii',
  pages: [361] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 361: 'K-19' },
  fields: [
    // Identitas header — input dua arah (kunci id.*) + derivasi bersama
    // (./identityHeader); kotak persis halaman asli hlm 361.
    { id: 'header-case-title', page: 361, kind: 'input', storeKey: 'id.caseTitle', line: { x0: 147.21, x1: 351.21, y: 741.39 }, note: 'Header — Case title: judul kasus ringkas (analisis AI asisten dari soal, mis. "PK-TAL Lost Contact"; input operator/AI)' },
    { id: 'header-case-number', page: 361, kind: 'input', storeKey: 'id.caseNumber', line: { x0: 419.14, x1: 498.13, y: 741.39 }, note: 'Header — Case number (default "01", editable; input)' },
    { id: 'header-date', page: 361, kind: 'input', storeKey: 'id.date', line: { x0: 525.03, x1: 581.10, y: 741.39 }, note: 'Header — Date: tanggal kasus format Basarnas MMDD (kosong = tanggal ter-input worksheet hulu, bila belum ada → tanggal SAAT INPUT; input)' },
    { id: 'header-planner', page: 361, kind: 'input', storeKey: 'id.planner', line: { x0: 169.58, x1: 351.21, y: 720.89 }, note: 'Header — Planner\'s name (otomatis nama akun login sampai disunting manual; input)' },
    { id: 'header-datum-number', page: 361, kind: 'input', storeKey: 'id.datumNumber', line: { x0: 427.79, x1: 459.21, y: 720.89 }, note: 'Header — Datum number (default "01", editable; input)' },
    { id: 'header-search-plan', page: 361, kind: 'input', storeKey: 'id.searchPlan', line: { x0: 549.13, x1: 581.10, y: 720.89 }, note: 'Header — Search plan A/B/C (default "A" — dilingkari otomatis; input)' },
    ...aswRowFields(),
    { id: 'A.1-D', page: 361, kind: 'computed', line: { x0: 259.84, x1: 328.16, y: 429.42 }, note: 'A.1 (D) — Total hours = Σ jam (engine)' },
    { id: 'A.1-E', page: 361, kind: 'computed', line: { x0: 420.47, x1: 479.55, y: 429.24 }, note: 'A.1 (E) — Vector sum of contributions, arah (°T, engine)' },
    { id: 'A.1-F', page: 361, kind: 'computed', line: { x0: 500.79, x1: 548.82, y: 429.42 }, note: 'A.1 (F) — Vector sum of contributions, magnitudo (engine)' },
    { id: 'A.2-dir', page: 361, kind: 'computed', line: { x0: 420.47, x1: 476.63, y: 389.87 }, note: 'A.2 — ASW arah (°T) = E, engine → Datum C.1, WC 1, LW 1' },
    { id: 'A.2-spd', page: 361, kind: 'computed', line: { x0: 500.79, x1: 553.49, y: 390.05 }, note: 'A.2 — ASW laju (kts) = F/D, engine → Datum C.1, WC 1, LW 1' },
    { id: 'B.1', page: 361, kind: 'input', storeKey: 'asw.B.1', line: { x0: 500.79, x1: 553.49, y: 328.17 }, note: 'B.1 — ASWe (kts, input; default instruksi 5 kt observed / 8 kt forecast)' },
    { id: 'B.2', page: 361, kind: 'input', storeKey: 'aswdVeKts', line: { x0: 500.79, x1: 553.49, y: 309.48 }, note: 'B.2 — ASWDVe (kts, input; default instruksi 0.3/0.5 kt) → C.2 Datum worksheet' },
  ],
  circles: [
    // Lingkaran search plan mengikuti kunci id.searchPlan (default "A" —
    // seed store; aturan C.2 decision). Kotak huruf tercetak A/B/C hlm 361
    // diekstrak per karakter dari PDF asli (scripts/iamsar_search_plan_chars.py)
    // — terkalibrasi persis metode kotak TERVALIDASI hlm 348/352/393.
    { id: 'header-plan-A', page: 361, option: 'A', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 519.96, x1: 526.96, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan A (tergambar bila id.searchPlan = "A")' },
    { id: 'header-plan-B', page: 361, option: 'B', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 529.88, x1: 536.30, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan B (tergambar bila id.searchPlan = "B")' },
    { id: 'header-plan-C', page: 361, option: 'C', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 539.22, x1: 546.22, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan C (tergambar bila id.searchPlan = "C")' },
  ],
} as const satisfies IamsarFormDef;

/** Baris A.1 (8 baris × 7 kolom, koordinat persis halaman asli). */
function aswRowFields(): IamsarFormField[] {
  const ys = [603.99, 585.30, 566.60, 547.90, 529.21, 510.51, 491.81, 473.12];
  const cols = {
    // time x1 diperlebar 155.53 → 160.40 (masih jauh dari kolom interval
    // 179.53) — jam observasi HHMM "Time of observation" (contoh pengisian
    // profil AusSAR: "0000", "0600") muat tanpa overflow.
    time: [99.21, 160.4],
    intFrom: [179.53, 204.44],
    intTo: [215.53, 235.84],
    hours: [259.84, 316.16],
    dir: [340.16, 383.52],
    spd: [420.47, 461.17],
    contrib: [500.79, 548.82],
  } as const;
  const fields: IamsarFormField[] = [];
  ys.forEach((y, i) => {
    const r = i + 1;
    fields.push(
      { id: `A.1-r${r}-time`, page: 361, kind: 'input', storeKey: `asw.A.1-r${r}-time`, line: { x0: cols.time[0], x1: cols.time[1], y }, noUnit: true, note: `A.1 baris ${r} — Time of observation (input format apa pun; dinormalkan ke JAM observasi HHMM "0000" — contoh pengisian profil AusSAR, bukan tanggal)` },
      { id: `A.1-r${r}-intFrom`, page: 361, kind: 'input', storeKey: `asw.A.1-r${r}-intFrom`, line: { x0: cols.intFrom[0], x1: cols.intFrom[1], y }, noUnit: true, note: `A.1 baris ${r} — Time interval awal (HHMM/jam, input)` },
      { id: `A.1-r${r}-intTo`, page: 361, kind: 'input', storeKey: `asw.A.1-r${r}-intTo`, line: { x0: cols.intTo[0], x1: cols.intTo[1], y }, noUnit: true, note: `A.1 baris ${r} — Time interval akhir (HHMM/jam, input)` },
      { id: `A.1-r${r}-hours`, page: 361, kind: 'input', storeKey: `asw.A.1-r${r}-hours`, line: { x0: cols.hours[0], x1: cols.hours[1], y }, noUnit: true, note: `A.1 baris ${r} — Number of hours (A); dihitung engine dari interval dan TETAP DITAMPILKAN bila kolom kosong (contoh pengisian profil AusSAR), isian manual menang` },
      { id: `A.1-r${r}-dir`, page: 361, kind: 'input', storeKey: `asw.A.1-r${r}-dir`, line: { x0: cols.dir[0], x1: cols.dir[1], y }, note: `A.1 baris ${r} — Wind direction (B, °T, input)` },
      { id: `A.1-r${r}-spd`, page: 361, kind: 'input', storeKey: `asw.A.1-r${r}-spd`, line: { x0: cols.spd[0], x1: cols.spd[1], y }, note: `A.1 baris ${r} — Wind speed (C, kts, input)` },
      { id: `A.1-r${r}-contrib`, page: 361, kind: 'computed', line: { x0: cols.contrib[0], x1: cols.contrib[1], y }, note: `A.1 baris ${r} — Wind contribution A×C (engine)` },
    );
  });
  return fields;
}

export type IamsarAswFieldId = (typeof IAMSAR_ASW_FORM.fields)[number]['id'];

/**
 * Nilai overlay per field — fungsi MURNI, layar = ekspor. Input: override
 * tercatat > nilai mentah store; computed: override tercatat > engine.
 * Pengecualian "Number of hours" (A) baris ASW: bila store kosong, kolom
 * TETAP ditampilkan dari engine (jam interval) — contoh pengisian profil
 * AusSAR; isian manual tetap menang.
 */
export function resolveAswFieldValue(
  field: IamsarFormField,
  ctx: IamsarResolveContext,
): string {
  const { store, results } = ctx;
  if (field.kind === 'unbound') return '';
  const asw = results.asw;
  if (field.kind === 'input') {
    const manual = field.storeKey ? lookupValue(store, field.storeKey) : '';
    if (manual.trim() !== '') return manual;
    // DERIVASI OTOMATIS kotak header yang kosong (permintaan operator —
    // ./identityHeader: Case/Datum number "01", Date MMDD Basarnas —
    // tanggal kasus atau tanggal SAAT INPUT, Search plan "A"); baris A.1
    // tak punya derivasi → tetap kosong tanpa rekaan.
    const identity = deriveIamsarIdentityHeader(field.id, (k) => lookupValue(store, k));
    if (identity !== '') return identity;
    // Number of hours (A) baris ASW: bila tidak diisi manual, kolom TETAP
    // DITAMPILKAN dari engine (jam = akhir − awal interval) — contoh
    // pengisian profil AusSAR: kolom A terisi otomatis, bukan kosong.
    const m = field.id.match(/^A\.1-r(\d)-hours$/);
    if (m && asw) {
      const h = asw.rows[parseInt(m[1]!, 10) - 1]?.hours ?? null;
      if (h !== null) return fmt(h);
    }
    return manual;
  }
  if (!asw) return '';
  const idx = field.id.startsWith('A.1-r') ? parseInt(field.id.match(/r(\d)/)?.[1] ?? '0', 10) - 1 : -1;
  switch (field.id) {
    case 'A.1-D':
      return lookupComputed(store, field.id, asw.totalHours !== null ? fmt(asw.totalHours) : '');
    case 'A.1-E':
      return lookupComputed(store, field.id, asw.sumDirDegT !== null ? fmt(asw.sumDirDegT) : '');
    case 'A.1-F':
      return lookupComputed(store, field.id, asw.sumMagNm !== null ? fmt(asw.sumMagNm) : '');
    case 'A.2-dir':
      return lookupComputed(store, field.id, asw.aswDirDegT !== null ? fmt(asw.aswDirDegT) : '');
    case 'A.2-spd':
      return lookupComputed(store, field.id, asw.aswSpeedKts !== null ? fmt(asw.aswSpeedKts, 2) : '');
    default:
      if (idx >= 0 && field.id.endsWith('-contrib')) {
        const c = asw.rows[idx]?.contribNm ?? null;
        return lookupComputed(store, field.id, c !== null ? fmt(c) : '');
      }
      return '';
  }
}

const fmt = (v: number, d = 1): string => v.toFixed(d);
