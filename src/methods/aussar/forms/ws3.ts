/**
 * REGISTRY TEMPLATE FORM ASLI AusSAR — Worksheet No. 3 (Land)
 * (Appendix K-4, file WORKSHEET.pdf halaman fisik 3, A4 595×842, rot 0).
 *
 * Geometri dari path vektor (scripts/aussar_rects.py): tabel per ketinggian
 * (kolom 500/1000/1500/2000 ft), baris Wu/Fv/Ff/W/S/C/POD/A/T. Lingkaran
 * vegetasi pada opsi TERCETAK (15-60 / 60-85 / +85). Baris opsi A–D pada
 * halaman asli TIDAK dihitung UI klasik Worksheet3 → 'unbound' (ditanyakan).
 * Header ber-dotted → 'unbound' (aturan §6.5).
 */
import type { AusSarFormDef, AusSarFormField } from './types';
import { lineFromCellBottom } from './types';

const HEIGHT_COLS = [
  { height: 500, x0: 225.12, x1: 309.48, nmX0: 285.8 },
  { height: 1000, x0: 310.2, x1: 394.5, nmX0: 370.8 },
  { height: 1500, x0: 395.22, x1: 479.52, nmX0: 455.9 },
  { height: 2000, x0: 480.3, x1: 581.52, nmX0: 540.9 },
] as const;

const ROW_BOTTOMS = {
  wu: 631.22,
  fv: 600.5,
  ff: 565.16,
  w: 538.88,
  s: 512.66,
  c: 486.38,
  pod: 460.16,
  a: 433.88,
  t: 407.72,
} as const;

function tableFields(): AusSarFormField[] {
  const out: AusSarFormField[] = [];
  for (const col of HEIGHT_COLS) {
    const cell = (bottom: number, unitX0?: number) =>
      lineFromCellBottom(
        unitX0 !== undefined
          ? { x0: col.x0 + 4, x1: unitX0 - 4, bottom }
          : { x0: col.x0 + 4, x1: col.x1 - 4, bottom },
      );
    const h = String(col.height);
    out.push(
      { id: `wu${h}`, page: 3, kind: 'computed', storeKey: `wu${h}`, line: cell(ROW_BOTTOMS.wu, col.nmX0), note: `Wu ${col.height} ft (Table I-9, NM; N/A untuk person ≥1500)` },
      { id: `fv${h}`, page: 3, kind: 'computed', storeKey: `fv${h}`, line: cell(ROW_BOTTOMS.fv), note: `Fv ${col.height} ft (Table I-10 terrain/vegetasi)` },
      { id: `ff${h}`, page: 3, kind: 'computed', storeKey: `ff${h}`, line: cell(ROW_BOTTOMS.ff), note: `Ff ${col.height} ft (fatigue)` },
      { id: `w${h}`, page: 3, kind: 'computed', storeKey: `w${h}`, line: cell(ROW_BOTTOMS.w), note: `W ${col.height} ft = Wu.Fv.Ff (NM)` },
      { id: `s${h}`, page: 3, kind: 'computed', storeKey: `s${h}`, line: cell(ROW_BOTTOMS.s), note: `Practical Track Spacing S ${col.height} ft (NM, aturan WS3)` },
      { id: `c${h}`, page: 3, kind: 'computed', storeKey: `c${h}`, line: cell(ROW_BOTTOMS.c), note: `Coverage Factor C ${col.height} ft = W/S` },
      { id: `pod${h}`, page: 3, kind: 'computed', storeKey: `pod${h}`, line: cell(ROW_BOTTOMS.pod), note: `POD ${col.height} ft (Figure I-12, %)` },
      { id: `a${h}`, page: 3, kind: 'computed', storeKey: `a${h}`, line: cell(ROW_BOTTOMS.a), note: `Search Area A ${col.height} ft — dari WS4 (searchAreaNm2)` },
      { id: `t${h}`, page: 3, kind: 'computed', storeKey: `t${h}`, line: cell(ROW_BOTTOMS.t), note: `Search Hours T ${col.height} ft = A/(V×S) (hrs)` },
    );
  }
  return out;
}

function unboundOptionFields(): AusSarFormField[] {
  // Baris opsi A–D K-4: halaman asli memilikinya tetapi UI klasik Worksheet3
  // TIDAK menghitungnya — tanpa sumber nilai → 'unbound' (tugas §6.7/§10).
  const slots = {
    a: { x0: 39.0, x1: 86.6 },
    s: { x0: 150.7, x1: 212.1 },
    c: { x0: 262.9, x1: 359.4 },
    p: { x0: 374.1, x1: 443.9 },
  } as const;
  const rows: Array<[string, number]> = [
    ['optA', 348.4], ['optB', 304.9], ['optC', 261.4],
    ['optD1', 208.7], ['optD2', 185.0], ['optD3', 161.2], ['optD4', 137.5],
  ];
  const out: AusSarFormField[] = [];
  for (const [prefix, baseline] of rows) {
    for (const [cellKey, slot] of Object.entries(slots) as Array<[keyof typeof slots, typeof slots[keyof typeof slots]]>) {
      out.push({
        id: `${prefix}.${cellKey}`,
        page: 3,
        kind: 'unbound',
        line: { x0: slot.x0, x1: slot.x1, y: baseline - 2.5 },
        note: `Opsi ${prefix} kolom ${cellKey.toUpperCase()} — UI klasik Worksheet3 tidak menghitung opsi A–D (menunggu keputusan)`,
      });
    }
  }
  return out;
}

function unboundHeaderFields(): AusSarFormField[] {
  return [
    { id: 'hdr.plannerName', page: 3, kind: 'unbound', line: { x0: 366.0, x1: 480.5, y: 778.6 }, note: 'Compiled By (dotted text — menunggu persetujuan ikatan)' },
    { id: 'hdr.searchDate', page: 3, kind: 'unbound', line: { x0: 330.0, x1: 410.0, y: 746.6 }, note: 'Date (dotted text)' },
    { id: 'hdr.searchObject', page: 3, kind: 'unbound', line: { x0: 87.5, x1: 171.3, y: 717.7 }, note: 'Search Object (dotted — select di UI klasik)' },
    { id: 'hdr.visibility', page: 3, kind: 'unbound', line: { x0: 76.0, x1: 110.0, y: 697.0 }, note: 'MET Visibility KM (dotted — select)' },
    { id: 'hdr.hoursAvailable', page: 3, kind: 'unbound', line: { x0: 200.0, x1: 268.0, y: 347.4 }, note: 'Total Search Hours Available (dotted — tidak dipakai hitungan WS3)' },
  ];
}

export const AUSSAR_WS3_FORM: AusSarFormDef = {
  id: 'aussar-ws3-land',
  title: 'Worksheet No. 3 (Land)',
  docId: 'aussar-worksheet',
  file: 'WORKSHEET.pdf',
  pages: [3],
  pageSize: { w: 595, h: 842 },
  rotation: 0,
  printedPageLabels: { 3: 'K-4' },
  fields: [...tableFields(), ...unboundOptionFields(), ...unboundHeaderFields()],
  circles: [
    { id: 'veg-15-60', page: 3, option: '15-60', source: { kind: 'decision', storeKey: 'veg' }, box: { x0: 412.2, x1: 440.2, y0: 699.5, y1: 712.2 }, note: 'Vegetasi tercetak 15-60' },
    { id: 'veg-60-85', page: 3, option: '60-85', source: { kind: 'decision', storeKey: 'veg' }, box: { x0: 448.2, x1: 476.2, y0: 699.5, y1: 712.2 }, note: 'Vegetasi tercetak 60-85' },
    { id: 'veg-85', page: 3, option: '+85', source: { kind: 'decision', storeKey: 'veg' }, box: { x0: 484.2, x1: 503.6, y0: 699.5, y1: 712.2 }, note: 'Vegetasi tercetak +85 (app menyimpan "over-85")' },
    { id: 'fatigue-yes', page: 3, option: 'Yes', source: { kind: 'decision', storeKey: 'fatigue' }, box: { x0: 412.3, x1: 432.0, y0: 717.0, y1: 729.7 }, note: 'Fatigue Yes' },
    { id: 'fatigue-no', page: 3, option: 'No', source: { kind: 'decision', storeKey: 'fatigue' }, box: { x0: 449.5, x1: 464.7, y0: 717.0, y1: 729.7 }, note: 'Fatigue No' },
  ],
};
