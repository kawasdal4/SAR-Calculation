/**
 * REGISTRY TEMPLATE FORM ASLI — Effort allocation worksheet for optimal
 * search of single point, leeway divergence or line datums
 * (App. L-7/L-8, hlm fisik 393/394, Vol II 2022) — BATCH 2 (satu form 2 hlm).
 *
 * Koordinat: path vektor halaman asli (r2cal2, terevalidasi 184/184).
 * Baris 1-8 kotak tunggal; baris 5 = TIGA kotak (fs Ideal, fs Normal, fs
 * terpilih — label tercetak 'Ideal'/'Normal'/'(fs)'); baris 9-11 lima kolom;
 * baris 12-13 tunggal; L-8: dimensi panjang/Lb/lebar + 2 kotak check.
 * Jenis datum (point/leeway/line) & kondisi fs (ideal/normal) & ekstensi
 * garis = keputusan operator (kunci 'ea.datumKind', 'ea.fsMode', 'ea.ext').
 *
 * IDENTITAS HEADER (permintaan operator — tidak lagi menunggu store v2):
 * Case title/number, Date, Planner's name, Datum number dan Search plan
 * terikat kunci `id.*` (input dua arah + derivasi resolver):
 *  - id.caseTitle — judul kasus ringkas hasil analisis AI asisten dari soal
 *    (mis. "PK-TAL Lost Contact"); isian operator/AI selalu menang;
 *  - id.caseNumber / id.datumNumber — default "01" (editable);
 *  - id.date — tanggal kasus format Basarnas MMDD; kosong = derivasi dari
 *    tanggal yang sudah di-input (Distress Time worksheet ASW → kotak date
 *    Datum/ADW);
 *  - id.planner — nama perencana mengikuti akun login (seed chain tab);
 *  - id.searchPlan — huruf search plan (default "A"); lingkaran A/B/C
 *    tergambar mengikuti nilai (source decision, aturan C.2).
 * Datum (left)/(right) = koordinat Datum worksheet G.1/G.2 — kosong diisi
 * DERIVASI OTOMATIS hasil engine Datum (format DMS tanpa huruf belahan);
 * ketikan operator/AI menang (aturan b.2, pola yang sama dengan kotak A.3
 * K-13). Lingkaran hemisfer tidak ada pada halaman asli L-7.
 */
import type { IamsarFormField, IamsarFormDef } from './types';

const S = 479.21;
const E = 549.21;

export const IAMSAR_L7_FORM = {
  id: 'iamsar-ea',
  title: 'Effort allocation worksheet for optimal search of single point, leeway divergence or line datums',
  docId: 'iamsar-vol-ii',
  pages: [393, 394] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 393: 'L-7', 394: 'L-8' },
  fields: [
    // ---- halaman 393 (L-7) ----
    // Identitas header — input dua arah (kunci id.*) + derivasi resolver
    // (lResolvers.resolveL7FieldValue); lihat catatan header di atas.
    { id: 'header-case-title', page: 393, kind: 'input', storeKey: 'id.caseTitle', line: { x0: 143.15, x1: 351.21, y: 735.39 }, note: 'Header — Case title: judul kasus ringkas (analisis AI asisten dari soal, mis. "PK-TAL Lost Contact"; input operator/AI)' },
    { id: 'header-case-number', page: 393, kind: 'input', storeKey: 'id.caseNumber', line: { x0: 416.22, x1: 495.21, y: 735.39 }, note: 'Header — Case number (default "01", editable; input)' },
    { id: 'header-date', page: 393, kind: 'input', storeKey: 'id.date', line: { x0: 522.11, x1: 581.10, y: 735.39 }, note: 'Header — Date: tanggal kasus format Basarnas MMDD (kosong = otomatis dari tanggal ter-input worksheet hulu; input)' },
    { id: 'header-planner', page: 393, kind: 'input', storeKey: 'id.planner', line: { x0: 169.58, x1: 351.21, y: 710.89 }, note: 'Header — Planner\'s name (otomatis nama akun login sampai disunting manual; input)' },
    { id: 'header-datum-number', page: 393, kind: 'input', storeKey: 'id.datumNumber', line: { x0: 424.87, x1: 459.21, y: 710.89 }, note: 'Header — Datum number (default "01", editable; input)' },
    { id: 'header-search-plan', page: 393, kind: 'input', storeKey: 'id.searchPlan', line: { x0: 546.21, x1: 581.10, y: 710.89 }, note: 'Header — Search plan A/B/C (default "A" — dilingkari otomatis; input)' },
    { id: 'datum-left-lat', page: 393, kind: 'input', storeKey: 'ea.leftLat', line: { x0: 139.21, x1: 227.21, y: 683.52 }, note: 'Datum (left) — Latitude G.1 worksheet Datum (kosong = otomatis hasil engine Datum; input)' },
    { id: 'datum-left-lng', page: 393, kind: 'input', storeKey: 'ea.leftLng', line: { x0: 242.21, x1: 330.21, y: 683.52 }, note: 'Datum (left) — Longitude G.1 worksheet Datum (kosong = otomatis hasil engine Datum; input)' },
    { id: 'datum-right-lat', page: 393, kind: 'input', storeKey: 'ea.rightLat', line: { x0: 385.21, x1: 472.21, y: 683.52 }, note: 'Datum (right) — Latitude G.2 worksheet Datum (kosong = otomatis hasil engine Datum; input)' },
    { id: 'datum-right-lng', page: 393, kind: 'input', storeKey: 'ea.rightLng', line: { x0: 487.21, x1: 581.10, y: 683.52 }, note: 'Datum (right) — Longitude G.2 worksheet Datum (kosong = otomatis hasil engine Datum; input)' },
    { id: 'search-object', page: 393, kind: 'input', storeKey: 'id.searchObject', line: { x0: 162.68, x1: 423.21, y: 639.72 }, note: 'Search object (analisis AI asisten; diterapkan setelah operator konfirmasi pilihan di kartu kolom chat; kunci bersama seluruh worksheet ber-header; input)' },
    { id: 'date-time', page: 393, kind: 'input', storeKey: 'id.dateTime', line: { x0: 472.75, x1: 581.10, y: 639.72 }, note: 'Date/time — tanggal-jam DATUM format Basarnas "MMDD.HHMM Z" (kunci bersama L-1/L-4/L-7; kosong = derivasi Datum Time ASW hasil analisis AI; pilihan operator via kartu Datum time kolom chat; input)' },
    { id: '1-za', page: 393, kind: 'computed', line: { x0: S, x1: E, y: 566.22 }, note: '1 — Available search effort Za (baca-balik Zta 14 / WDD 5.a / 5.b sesuai keputusan sumber, read-only)' },
    { id: '2a-e', page: 393, kind: 'computed', line: { x0: S, x1: E, y: 528.22 }, note: '2.a — E (baca-balik Datum H.2, read-only)' },
    { id: '2b-l', page: 393, kind: 'computed', line: { x0: S, x1: E, y: 510.72 }, note: '2.b — L (baca-balik L-4 baris 6.a untuk garis datum, read-only)' },
    { id: '2c-fz', page: 393, kind: 'computed', line: { x0: S, x1: E, y: 493.22 }, note: '2.c — Effort factor fZ = E² atau E×L (NM², engine)' },
    { id: '3-zr', page: 393, kind: 'computed', line: { x0: S, x1: E, y: 472.72 }, note: '3 — Relative effort Zr = Za/fZ (engine)' },
    { id: '4-zrc', page: 393, kind: 'computed', line: { x0: S, x1: E, y: 452.22 }, note: '4 — Cumulative relative effort Zrc (engine) → Figure N-5/N-6/N-7' },
    { id: '5-ideal', page: 393, kind: 'computed', line: { x0: 371.01, x1: 409.21, y: 431.72 }, note: '5 — Optimal search factor fs IDEAL (Figure N-5/N-6/N-7, APPROX, engine)' },
    { id: '5-normal', page: 393, kind: 'computed', line: { x0: 448.90, x1: 483.21, y: 431.72 }, note: '5 — Optimal search factor fs NORMAL (engine)' },
    { id: '5-fs', page: 393, kind: 'computed', line: { x0: 499.92, x1: 548.21, y: 431.72 }, note: '5 — fs terpilih (sesuai keputusan ideal/normal, engine) → Ro' },
    { id: '6-ro', page: 393, kind: 'computed', line: { x0: S, x1: E, y: 411.22 }, note: '6 — Optimal search radius Ro = fs × E (NM, engine)' },
    { id: '7-ao', page: 393, kind: 'computed', line: { x0: S, x1: E, y: 390.72 }, note: '7 — Optimal search area Ao (NM², engine per jenis datum)' },
    { id: '8-co', page: 393, kind: 'computed', line: { x0: S, x1: E, y: 315.72 }, note: '8 — Optimal coverage factor Co = Za/Ao (engine)' },
    ...eaColumnFields(),
    { id: '12-at', page: 393, kind: 'computed', line: { x0: S, x1: E, y: 203.58 }, note: '12 — Total adjusted search area At = ΣA (NM², engine)' },
    { id: '13-r', page: 393, kind: 'computed', line: { x0: S, x1: E, y: 181.08 }, note: '13 — Adjusted search radius R (NM, engine per jenis datum) → L-8' },
    // ---- halaman 394 (L-8) ----
    { id: '14-length', page: 394, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 757.95 }, note: '14.a — Length = 2×R | 2×R+DD | per ekstensi garis (NM, engine)' },
    { id: '14-lb', page: 394, kind: 'input', storeKey: 'ea.lb', line: { x0: 450.87, x1: 520.87, y: 711.45 }, note: '14.a.iii — Length of the Base Line Lb (NM, input, garis datum)' },
    { id: '14-width', page: 394, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 648.45 }, note: '14.b — Width = 2 × R (NM, engine)' },
    { id: '15-check', page: 394, kind: 'input', storeKey: 'ea.check15', line: { x0: 500.51, x1: 538.87, y: 625.95 }, note: '15 — Plot adjusted search area (check ✓ saat selesai)' },
    { id: '16-check', page: 394, kind: 'input', storeKey: 'ea.check16', line: { x0: 497.59, x1: 538.87, y: 590.95 }, note: '16 — Divide into sub-areas (check ✓ saat selesai)' },
  ],
  circles: [
    // Lingkaran search plan mengikuti kunci id.searchPlan (default "A" —
    // seed store; aturan C.2 decision: tergambar bila nilai kunci = opsi).
    { id: 'header-plan-A', page: 393, option: 'A', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 517.04, x1: 524.04, y0: 709.09, y1: 721.59 }, note: 'Header — Search plan A (tergambar bila id.searchPlan = "A")' },
    { id: 'header-plan-B', page: 393, option: 'B', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 526.96, x1: 533.38, y0: 709.09, y1: 721.59 }, note: 'Header — Search plan B (tergambar bila id.searchPlan = "B")' },
    { id: 'header-plan-C', page: 393, option: 'C', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 536.30, x1: 543.30, y0: 709.09, y1: 721.59 }, note: 'Header — Search plan C (tergambar bila id.searchPlan = "C")' },
  ],
} as const satisfies IamsarFormDef;

/** Baris 9/10/11 — lima kolom (x persis halaman). */
function eaColumnFields(): IamsarFormField[] {
  const ys: Array<[string, number]> = [['9-so', 279.33], ['10-s', 247.96], ['11-a', 229.26]];
  const cols: Array<[number, number]> = [
    [421.10, 444.10], [454.10, 477.10], [487.10, 510.10], [520.10, 543.10], [553.10, 576.10],
  ];
  const labels: Record<string, string> = {
    '9-so': 'Optimal track spacing So = W/Co (engine, W dari Zta baris 12)',
    '10-s': 'Nearest assignable track spacing S (input)',
    '11-a': 'Adjusted search area A = V×T×S (engine)',
  };
  const fields: IamsarFormField[] = [];
  ys.forEach(([row, y]) => {
    const computed = row !== '10-s';
    cols.forEach(([x0, x1], ci) => {
      fields.push({
        id: `${row}-c${ci + 1}`,
        page: 393,
        kind: computed ? 'computed' : 'input',
        storeKey: computed ? undefined : `ea.c${ci + 1}.s`,
        noUnit: true,
        line: { x0, x1, y },
        note: `Baris ${row.split('-')[0]} kolom ${ci + 1} — ${labels[row]}`,
      } as IamsarFormField);
    });
  });
  return fields;
}

export type IamsarL7FieldId = (typeof IAMSAR_L7_FORM.fields)[number]['id'];
