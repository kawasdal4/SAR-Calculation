/**
 * REGISTRY TEMPLATE FORM ASLI — Effort allocation worksheet for optimal
 * search of a generalized distribution (App. L-18/L-19, hlm fisik 404/405,
 * Vol II 2022) — BATCH 2 (satu form 2 hlm, tab TERPISAH dari L-7/L-8).
 *
 * Koordinat: path vektor halaman asli (r2cal2, terevalidasi 184/184).
 * Trial 1/2/3: area → C = Zta/A_t (≈1.0/0.5/1.5) → POD (kotak Ideal+Normal,
 * lingkaran I/P keputusan operator) → POC (input peta) → POS = POC×POD.
 * Baris 20 best trial = lingkaran 1/2/3 (engine + konfirmasi operator).
 * L-19: baris 24 (S) & 25 (A) lima kolom.
 *
 * IDENTITAS HEADER (permintaan operator — tidak lagi menunggu store v2):
 * halaman L-18 hanya memuat Case title/number dan Date (tanpa Planner/
 * Datum number/Search plan tercetak) — terikat kunci `id.*` YANG SAMA
 * dengan worksheet AWA/ADW/EA (input dua arah + derivasi bersama
 * ./identityHeader): case title = analisis AI asisten dari soal; Case
 * number default "01"; Date = TANGGAL SAAT INPUT (hari ini) MMDD Basarnas
 * (instruksi operator).
 *
 * BARIS DATUM (permintaan operator — worksheet terlampir): empat kotak
 * terikat kunci `eg.*` (input dua arah, editable) + DERIVASI OTOMATIS saat
 * kosong di resolveL18FieldValue (lResolvers):
 *  - Latitude/Longitude = koordinat titik G.1 worksheet Datum K-13
 *    (engine; halaman L-18 hanya memuat SATU pasang kotak Datum — dipakai
 *    titik G.1/datum kiri, pola kotak Datum left L-7);
 *  - Time = WAKTU SAJA DATUM format "HHMM Z" (permintaan operator — "Datum
 *    time: TW 1115 0700 Z" berarti kotak berisi "0700 Z") dari kunci bersama
 *    id.dateTime (kartu Datum time kolom chat) / Datum Time ASW
 *    (deriveIamsarDatumTimeDtg — tidak lagi DTG 6 digit "DDHHMM Z");
 *  - Total probable error of position E = H.2 worksheet Datum K-13 (NM).
 *  Ketikan operator/AI selalu menang (aturan b.2).
 */
import type { IamsarFormField, IamsarFormDef } from './types';

const B = 450.87;
const E = 520.87;

export const IAMSAR_L18_FORM = {
  id: 'iamsar-ea-gen',
  title: 'Effort allocation worksheet for optimal search of a generalized distribution',
  docId: 'iamsar-vol-ii',
  pages: [404, 405] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 404: 'L-18', 405: 'L-19' },
  fields: [
    // ---- halaman 404 (L-18) ----
    // Identitas header L-18 (3 kotak tercetak) — kunci id.* bersama.
    { id: 'header-case-title', page: 404, kind: 'input', storeKey: 'id.caseTitle', line: { x0: 114.80, x1: 322.87, y: 739.64 }, note: 'Header — Case title: judul kasus ringkas (analisis AI asisten dari soal, mis. "PK-TAL Lost Contact"; input operator/AI)' },
    { id: 'header-case-number', page: 404, kind: 'input', storeKey: 'id.caseNumber', line: { x0: 387.87, x1: 466.87, y: 739.64 }, note: 'Header — Case number (default "01", editable; input)' },
    { id: 'header-date', page: 404, kind: 'input', storeKey: 'id.date', line: { x0: 493.76, x1: 552.76, y: 739.64 }, note: 'Header — Date: tanggal SAAT INPUT (hari ini) format Basarnas MMDD (ketikan operator/AI menang; input)' },
    { id: 'datum-lat', page: 404, kind: 'input', storeKey: 'eg.lat', line: { x0: 110.87, x1: 198.87, y: 715.53 }, note: 'Datum — Latitude: koordinat titik G.1 worksheet Datum (kosong = otomatis hasil engine Datum, DMS tanpa huruf belahan; input)' },
    { id: 'datum-lng', page: 404, kind: 'input', storeKey: 'eg.lng', line: { x0: 213.87, x1: 301.87, y: 715.53 }, note: 'Datum — Longitude: koordinat titik G.1 worksheet Datum (kosong = otomatis hasil engine Datum; input)' },
    // Keputusan kalibrasi B5: time diperlebar +10,9 pt (347.12 → 358.00) ke
    // gap cetak kosong — terverifikasi hlm 404 tanpa kata/garis cetak pada
    // x 347.6..358 di baris datum (skrip batch5_calib.py); margin 4,1 pt ke
    // kotak E (362.12). DTG DDHHMM (6 digit) kini muat ≥ 8,5 pt floor.
    { id: 'datum-time', page: 404, kind: 'input', storeKey: 'eg.time', line: { x0: 316.87, x1: 358.00, y: 715.53 }, note: 'Datum — Time: WAKTU SAJA format "HHMM Z" (permintaan operator: "Datum time: TW 1115 0700 Z" → kotak berisi "0700 Z"; kosong = derivasi Datum time kartu chat/ASW; kotak diperlebar keputusan B5; input)', noUnit: true },
    { id: 'datum-e', page: 404, kind: 'input', storeKey: 'eg.e', line: { x0: 362.12, x1: 552.76, y: 715.53 }, note: 'Datum — Total probable error of position E = H.2 worksheet Datum (NM; kosong = otomatis hasil engine Datum; input)' },
    { id: 'search-object', page: 404, kind: 'input', storeKey: 'id.searchObject', line: { x0: 350.89, x1: 519.76, y: 661.29 }, note: 'Search object (analisis AI asisten; diterapkan setelah operator konfirmasi pilihan di kartu kolom chat; kunci bersama seluruh worksheet ber-header; input)' },
    { id: '1-zta', page: 404, kind: 'computed', line: { x0: 453.79, x1: E, y: 637.24 }, note: '1 — Total available search effort Zta (baca-balik L-1 baris 14, read-only)' },
    { id: '2-check', page: 404, kind: 'input', storeKey: 'eg.check2', line: { x0: 486.52, x1: E, y: 612.99 }, note: '2 — Prepare probability map (check ✓)' },
    { id: '3-cw', page: 404, kind: 'input', storeKey: 'eg.cellW', line: { x0: B, x1: 478.87, y: 588.75 }, note: '3 — Probability map cell size, lebar (input)', noUnit: true },
    { id: '3-ch', page: 404, kind: 'input', storeKey: 'eg.cellH', line: { x0: 495.41, x1: E, y: 588.75 }, note: '3 — Probability map cell size, tinggi (input)', noUnit: true },
    { id: '4-cell', page: 404, kind: 'computed', line: { x0: B, x1: E, y: 564.50 }, note: '4 — Area of one cell a = lebar × tinggi (NM², engine)' },
    { id: '5-a1', page: 404, kind: 'input', storeKey: 'eg.t1.area', line: { x0: B, x1: E, y: 540.26 }, note: '5 — First trial area A1-t ≈ Zt × jumlah sel (NM², input)' },
    { id: '6-c1', page: 404, kind: 'computed', line: { x0: B, x1: E, y: 516.01 }, note: '6 — First trial coverage C1-t = Zt/A1-t (engine; target ≈ 1.0)' },
    { id: '7-pod1-ideal', page: 404, noUnit: true, kind: 'computed', line: { x0: B, x1: 478.87, y: 491.76 }, note: '7 — First trial POD IDEAL (Figure N-10, APPROX, engine)' },
    { id: '7-pod1-normal', page: 404, noUnit: true, kind: 'computed', line: { x0: 495.41, x1: E, y: 491.76 }, note: '7 — First trial POD NORMAL (1 − e^(−C), engine)' },
    { id: '8-poc1', page: 404, kind: 'input', storeKey: 'eg.t1.poc', line: { x0: B, x1: E, y: 467.52 }, note: '8 — First trial POC (0..1, dari peta probabilitas, input)' },
    { id: '9-pos1', page: 404, kind: 'computed', line: { x0: B, x1: E, y: 443.27 }, note: '9 — First trial POS = POC × POD (engine)' },
    { id: '10-a2', page: 404, kind: 'input', storeKey: 'eg.t2.area', line: { x0: B, x1: E, y: 419.03 }, note: '10 — Second trial area A2-t ≈ 2 × Zt (NM², input)' },
    { id: '11-c2', page: 404, kind: 'computed', line: { x0: B, x1: E, y: 394.78 }, note: '11 — Second trial coverage C2-t (engine; target ≈ 0.5)' },
    { id: '12-pod2-ideal', page: 404, noUnit: true, kind: 'computed', line: { x0: B, x1: 478.87, y: 370.54 }, note: '12 — Second trial POD IDEAL (engine)' },
    { id: '12-pod2-normal', page: 404, noUnit: true, kind: 'computed', line: { x0: 495.41, x1: E, y: 370.54 }, note: '12 — Second trial POD NORMAL (engine)' },
    { id: '13-poc2', page: 404, kind: 'input', storeKey: 'eg.t2.poc', line: { x0: B, x1: E, y: 346.29 }, note: '13 — Second trial POC (input)' },
    { id: '14-pos2', page: 404, kind: 'computed', line: { x0: B, x1: E, y: 322.04 }, note: '14 — Second trial POS (engine)' },
    { id: '15-a3', page: 404, kind: 'input', storeKey: 'eg.t3.area', line: { x0: B, x1: E, y: 297.80 }, note: '15 — Third trial area A3-t ≈ 0.67 × Zt (NM², input)' },
    { id: '16-c3', page: 404, kind: 'computed', line: { x0: B, x1: E, y: 273.55 }, note: '16 — Third trial coverage C3-t (engine; target ≈ 1.5)' },
    { id: '17-pod3-ideal', page: 404, noUnit: true, kind: 'computed', line: { x0: B, x1: 478.87, y: 249.31 }, note: '17 — Third trial POD IDEAL (engine)' },
    { id: '17-pod3-normal', page: 404, noUnit: true, kind: 'computed', line: { x0: 495.41, x1: E, y: 249.31 }, note: '17 — Third trial POD NORMAL (engine)' },
    { id: '18-poc3', page: 404, kind: 'input', storeKey: 'eg.t3.poc', line: { x0: B, x1: E, y: 225.06 }, note: '18 — Third trial POC (input)' },
    { id: '19-pos3', page: 404, kind: 'computed', line: { x0: B, x1: E, y: 200.82 }, note: '19 — Third trial POS (engine)' },
    { id: '21-ao', page: 404, kind: 'computed', line: { x0: B, x1: E, y: 152.32 }, note: '21 — Optimal search area Ao = area trial terbaik (NM², engine)' },
    { id: '22-co', page: 404, kind: 'computed', line: { x0: B, x1: E, y: 128.08 }, note: '22 — Optimal coverage factor Co = Zta/Ao (engine)' },
    { id: '23-so', page: 404, kind: 'computed', line: { x0: B, x1: E, y: 103.83 }, note: '23 — Optimal track spacing So = W/Co (NM, engine; W baca-balik Zta 12)' },
    // ---- halaman 405 (L-19) ----
    ...l19ColumnFields(),
    { id: '26-check', page: 405, kind: 'input', storeKey: 'eg.check26', line: { x0: 479.21, x1: 549.21, y: 706.45 }, note: '26 — Divide into sub-areas (check ✓)' },
  ],
  circles: [
    { id: 'best-1', page: 404, option: '1', source: { kind: 'decision', storeKey: 'eg.best' }, box: { x0: 380.88, x1: 386.71, y0: 174.78, y1: 187.27 }, note: 'Baris 20 — Best trial 1 (keputusan operator; engine menandai POS tertinggi)' },
    { id: 'best-2', page: 404, option: '2', source: { kind: 'decision', storeKey: 'eg.best' }, box: { x0: 450.88, x1: 456.72, y0: 174.78, y1: 187.27 }, note: 'Baris 20 — Best trial 2 (keputusan operator)' },
    { id: 'best-3', page: 404, option: '3', source: { kind: 'decision', storeKey: 'eg.best' }, box: { x0: 520.88, x1: 526.72, y0: 174.78, y1: 187.27 }, note: 'Baris 20 — Best trial 3 (keputusan operator)' },
  ],
} as const satisfies IamsarFormDef;

/** L-19: baris 24 (S) & 25 (A) — lima kolom (x persis halaman). */
function l19ColumnFields(): IamsarFormField[] {
  const ys: Array<[string, number]> = [['24-s', 751.45], ['25-a', 728.95]];
  const cols: Array<[number, number]> = [
    [359.21, 389.21], [399.21, 429.21], [439.21, 469.21], [479.21, 509.21], [519.21, 549.21],
  ];
  const fields: IamsarFormField[] = [];
  ys.forEach(([row, y]) => {
    cols.forEach(([x0, x1], ci) => {
      fields.push({
        id: `${row}-c${ci + 1}`,
        page: 405,
        kind: row === '24-s' ? 'input' : 'computed',
        storeKey: row === '24-s' ? `eg.c${ci + 1}.s` : undefined,
        noUnit: true,
        line: { x0, x1, y },
        note: `Baris ${row.split('-')[0]} kolom ${ci + 1} — ${row === '24-s' ? 'Nearest assignable track spacing S (input)' : 'Adjusted search area A = V×S×T (engine)'}`,
      } as IamsarFormField);
    });
  });
  return fields;
}

export type IamsarL18FieldId = (typeof IAMSAR_L18_FORM.fields)[number]['id'];
