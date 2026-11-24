/**
 * REGISTRY TEMPLATE FORM ASLI — Search evaluation worksheet for updating
 * probability maps and computing POS and POSc (App. L-28, hlm fisik 414,
 * Vol II 2022) — BATCH 2.
 *
 * Koordinat: path vektor halaman asli (r2cal2, terevalidasi 184/184).
 * Tidak ada header kasus pada form asli. Baris 1/2 & 8-12 lima kolom;
 * lingkaran I/P per kolom (baris 11) = keputusan operator; baris 14/15/16
 * tunggal. Rumus: C = W/S; POD (I = Figure N-10, P = 1 − e^(−C));
 * MPOC = 1 − POD; POS = POCt-old − POCt-new; POSc kumulatif.
 */
import type { IamsarFormField, IamsarFormDef } from './types';

const COLS: Array<[number, number]> = [
  [330.87, 360.87], [370.87, 400.87], [410.87, 440.87], [450.87, 480.87], [490.87, 520.87],
];

export const IAMSAR_L28_FORM = {
  id: 'iamsar-eval',
  title: 'Search evaluation worksheet for updating probability maps and computing POS and POSc',
  docId: 'iamsar-vol-ii',
  pages: [414] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 414: 'L-28' },
  fields: [
    ...evalColumnFields(),
    { id: '3-map', page: 414, kind: 'input', storeKey: 'ev.mapId', line: { x0: 450.87, x1: 520.87, y: 661.39 }, note: '3 — Standard probability map (A–J), jika dipakai (input)' },
    { id: '4-cw', page: 414, kind: 'input', storeKey: 'ev.cellW', line: { x0: 450.87, x1: 478.87, y: 638.89 }, note: '4 — Probability map cell size, lebar (input)', noUnit: true },
    { id: '4-ch', page: 414, kind: 'input', storeKey: 'ev.cellH', line: { x0: 495.41, x1: 520.87, y: 638.89 }, note: '4 — Probability map cell size, tinggi (input)', noUnit: true },
    { id: '5-from', page: 414, kind: 'input', storeKey: 'ev.scaleFrom', line: { x0: 450.87, x1: 478.87, y: 603.89 }, note: '5 — Skala peta: 1 (inci) = (input)', noUnit: true },
    { id: '5-to', page: 414, kind: 'input', storeKey: 'ev.scaleTo', line: { x0: 495.41, x1: 520.87, y: 603.89 }, note: '5 — Skala peta: = (NM, input)', noUnit: true },
    { id: '6-poc-old', page: 414, kind: 'input', storeKey: 'ev.pocOld', line: { x0: 450.87, x1: 520.87, y: 581.39 }, note: '6 — Total starting POC (POCt-old, 0..1, input)' },
    { id: '7-check', page: 414, kind: 'input', storeKey: 'ev.check7', line: { x0: 452.87, x1: 521.87, y: 558.89 }, note: '7 — Plot search sub-areas (check ✓)' },
    { id: '14-poc-new', page: 414, kind: 'input', storeKey: 'ev.pocNew', line: { x0: 451.87, x1: 520.87, y: 398.89 }, note: '14 — Total probability of containment after searching (POCt-new, input dari peta diperbarui)' },
    { id: '15-pos', page: 414, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 376.39 }, note: '15 — Probability of success POS = POCt-old − POCt-new (engine)' },
    { id: '16-posc', page: 414, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 331.39 }, note: '16 — Cumulative POS = POSc sebelumnya + POS (engine)' },
  ],
  circles: [
    { id: 'c1-I', page: 414, option: 'I', source: { kind: 'decision', storeKey: 'ev.c1.mode' }, box: { x0: 333.78, x1: 336.70, y0: 454.59, y1: 467.08 }, note: 'Baris 11 kolom 1 — kurva Ideal (keputusan operator)' },
    { id: 'c1-P', page: 414, option: 'P', source: { kind: 'decision', storeKey: 'ev.c1.mode' }, box: { x0: 351.30, x1: 357.14, y0: 454.59, y1: 467.08 }, note: 'Baris 11 kolom 1 — kurva Poor (keputusan operator)' },
    { id: 'c2-I', page: 414, option: 'I', source: { kind: 'decision', storeKey: 'ev.c2.mode' }, box: { x0: 373.79, x1: 376.71, y0: 454.59, y1: 467.08 }, note: 'Baris 11 kolom 2 — kurva Ideal (keputusan operator)' },
    { id: 'c2-P', page: 414, option: 'P', source: { kind: 'decision', storeKey: 'ev.c2.mode' }, box: { x0: 391.30, x1: 397.14, y0: 454.59, y1: 467.08 }, note: 'Baris 11 kolom 2 — kurva Poor (keputusan operator)' },
    { id: 'c3-I', page: 414, option: 'I', source: { kind: 'decision', storeKey: 'ev.c3.mode' }, box: { x0: 413.79, x1: 416.71, y0: 454.59, y1: 467.08 }, note: 'Baris 11 kolom 3 — kurva Ideal (keputusan operator)' },
    { id: 'c3-P', page: 414, option: 'P', source: { kind: 'decision', storeKey: 'ev.c3.mode' }, box: { x0: 431.31, x1: 437.15, y0: 454.59, y1: 467.08 }, note: 'Baris 11 kolom 3 — kurva Poor (keputusan operator)' },
    { id: 'c4-I', page: 414, option: 'I', source: { kind: 'decision', storeKey: 'ev.c4.mode' }, box: { x0: 453.80, x1: 456.72, y0: 454.59, y1: 467.08 }, note: 'Baris 11 kolom 4 — kurva Ideal (keputusan operator)' },
    { id: 'c4-P', page: 414, option: 'P', source: { kind: 'decision', storeKey: 'ev.c4.mode' }, box: { x0: 471.31, x1: 477.15, y0: 454.59, y1: 467.08 }, note: 'Baris 11 kolom 4 — kurva Poor (keputusan operator)' },
    { id: 'c5-I', page: 414, option: 'I', source: { kind: 'decision', storeKey: 'ev.c5.mode' }, box: { x0: 493.80, x1: 496.72, y0: 454.59, y1: 467.08 }, note: 'Baris 11 kolom 5 — kurva Ideal (keputusan operator)' },
    { id: 'c5-P', page: 414, option: 'P', source: { kind: 'decision', storeKey: 'ev.c5.mode' }, box: { x0: 511.32, x1: 517.16, y0: 454.59, y1: 467.08 }, note: 'Baris 11 kolom 5 — kurva Poor (keputusan operator)' },
  ],
} as const satisfies IamsarFormDef;

/** Baris 1/2/8/9/10/11/12 — lima kolom (x persis halaman). */
function evalColumnFields(): IamsarFormField[] {
  const ys: Array<[string, number]> = [
    ['1-desig', 706.39], ['2-fac', 683.89], ['8-w', 536.39], ['9-s', 513.89],
    ['10-c', 491.39], ['11-pod', 468.89], ['12-mpoc', 433.89],
  ];
  const labels: Record<string, string> = {
    '1-desig': 'Search sub-area designation (teks)',
    '2-fac': 'Search facility assigned (teks)',
    '8-w': 'Actual sweep width W (NM, input)',
    '9-s': 'Actual track spacing S (NM, input)',
    '10-c': 'Coverage factor C = W/S (engine)',
    '11-pod': 'Probability of detection POD (engine; kurva I/P keputusan operator)',
    '12-mpoc': 'POC update multiplier MPOC = 1 − POD (engine)',
  };
  const computed = new Set(['10-c', '11-pod', '12-mpoc']);
  const fields: IamsarFormField[] = [];
  ys.forEach(([row, y]) => {
    COLS.forEach(([x0, x1], ci) => {
      fields.push({
        id: `${row}-c${ci + 1}`,
        page: 414,
        kind: computed.has(row) ? 'computed' : 'input',
        storeKey: computed.has(row) ? undefined : `ev.c${ci + 1}.${row.split('-')[1]}`,
        noUnit: true,
        line: { x0, x1, y },
        note: `Baris ${Number(row.split('-')[0])} kolom ${ci + 1} — ${labels[row]}`,
      } as IamsarFormField);
    });
  });
  return fields;
}

export type IamsarL28FieldId = (typeof IAMSAR_L28_FORM.fields)[number]['id'];
