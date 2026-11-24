/**
 * REGISTRY TEMPLATE FORM ASLI AusSAR — Worksheet No. 8 (kapal laut)
 * (Appendix K-9, file WORKSHEET.pdf halaman fisik 5, A4 595×842, rot 0).
 *
 * Geometri dari path vektor (scripts/aussar_rects.py): kolom mata 8 ft /
 * 14 ft / MERSHIP (kolom ke-4 kosong di halaman asli — tidak dipakai);
 * garis isian = derivasi tepi-bawah sel. Header ber-dotted → 'unbound'
 * (aturan §6.5; lihat daftar pertanyaan).
 */
import type { AusSarFormDef, AusSarFormField } from './types';
import { lineFromCellBottom } from './types';

const EYE_COLS = [
  { eye: '8', x0: 161.58, x1: 245.94, nmX0: 222.1 },
  { eye: '14', x0: 246.66, x1: 331.02, nmX0: 307.2 },
  { eye: 'MERSHIP', x0: 331.74, x1: 415.2, nmX0: 392.3 },
] as const;

const ROW_BOTTOMS = {
  wu: 623.54,
  fw: 600.38,
  ff: 568.04,
  w: 541.76,
  s: 515.54,
  c: 489.26,
  pod: 463.04,
  a: 436.76,
  t: 406.58,
} as const;

function tableFields(): AusSarFormField[] {
  const out: AusSarFormField[] = [];
  for (const col of EYE_COLS) {
    const cell = (bottom: number, unitX0?: number) =>
      lineFromCellBottom(
        unitX0 !== undefined
          ? { x0: col.x0 + 4, x1: unitX0 - 4, bottom }
          : { x0: col.x0 + 4, x1: col.x1 - 4, bottom },
      );
    const k = col.eye;
    out.push(
      { id: `wu${k}`, page: 5, kind: 'computed', storeKey: `wu${k}`, line: cell(ROW_BOTTOMS.wu, col.nmX0), note: `Wu mata ${k} ft (Table I-3/I-4, NM)` },
      { id: `fw${k}`, page: 5, kind: 'computed', storeKey: `fw${k}`, line: cell(ROW_BOTTOMS.fw), note: `Fw ${k} (Table I-7)` },
      { id: `ff${k}`, page: 5, kind: 'computed', storeKey: `ff${k}`, line: cell(ROW_BOTTOMS.ff), note: `Ff ${k} (fatigue)` },
      { id: `w${k}`, page: 5, kind: 'computed', storeKey: `w${k}`, line: cell(ROW_BOTTOMS.w), note: `W ${k} = Wu.Fw.Ff (NM)` },
      { id: `s${k}`, page: 5, kind: 'computed', storeKey: `s${k}`, line: cell(ROW_BOTTOMS.s), note: `Practical Track Spacing S ${k} (NM)` },
      { id: `c${k}`, page: 5, kind: 'computed', storeKey: `c${k}`, line: cell(ROW_BOTTOMS.c), note: `Coverage Factor C ${k} = W/S` },
      { id: `pod${k}`, page: 5, kind: 'computed', storeKey: `pod${k}`, line: cell(ROW_BOTTOMS.pod), note: `POD ${k} (Figure I-12, %)` },
      { id: `a${k}`, page: 5, kind: 'computed', storeKey: `a${k}`, line: cell(ROW_BOTTOMS.a), note: `Search Area A ${k} (SQ NM) — dari WS1 (Ao)` },
      { id: `t${k}`, page: 5, kind: 'computed', storeKey: `t${k}`, line: cell(ROW_BOTTOMS.t), note: `Search Hours T ${k} = A/VS (hrs)` },
    );
  }
  return out;
}

const OPT_SLOTS = {
  a: { x0: 44.9, x1: 76.6 },
  s: { x0: 146.5, x1: 199.4 },
  c: { x0: 264.2, x1: 361.9 },
  p: { x0: 375.3, x1: 429.5 },
} as const;

const OPT_ROWS = {
  A: 358.0,
  B: 326.8,
  C: 288.6,
  d1: 241.1,
  d2: 218.3,
  d3: 195.6,
  d4: 172.8,
} as const;

function optionFields(): AusSarFormField[] {
  const out: AusSarFormField[] = [];
  const rows: Array<[keyof typeof OPT_ROWS, string]> = [
    ['A', 'optA'], ['B', 'optB'], ['C', 'optC'],
    ['d1', 'optD1'], ['d2', 'optD2'], ['d3', 'optD3'], ['d4', 'optD4'],
  ];
  for (const [rowKey, prefix] of rows) {
    const y = OPT_ROWS[rowKey] - 2.5;
    for (const [cellKey, slot] of Object.entries(OPT_SLOTS) as Array<[keyof typeof OPT_SLOTS, typeof OPT_SLOTS[keyof typeof OPT_SLOTS]]>) {
      out.push({
        id: `${prefix}.${cellKey}`,
        page: 5,
        kind: 'computed',
        storeKey: `${prefix}.${cellKey}`,
        line: { x0: slot.x0, x1: slot.x1, y },
        note: `Opsi ${prefix} kolom ${cellKey.toUpperCase()}`,
      });
    }
  }
  return out;
}

function unboundHeaderFields(): AusSarFormField[] {
  return [
    { id: 'hdr.plannerName', page: 5, kind: 'unbound', line: { x0: 348.9, x1: 464.2, y: 768.4 }, note: 'Compiled By (dotted text — menunggu persetujuan ikatan)' },
    { id: 'hdr.searchDate', page: 5, kind: 'unbound', line: { x0: 313.6, x1: 388.4, y: 736.4 }, note: 'Date (dotted text)' },
    { id: 'hdr.searchPlatform', page: 5, kind: 'unbound', line: { x0: 82.3, x1: 151.6, y: 699.4 }, note: 'Search Platform (dotted)' },
    { id: 'hdr.searchObject', page: 5, kind: 'unbound', line: { x0: 294.4, x1: 368.6, y: 699.4 }, note: 'Search Object (dotted — select)' },
    { id: 'hdr.visibility', page: 5, kind: 'unbound', line: { x0: 72.6, x1: 106.6, y: 678.7 }, note: 'MET Visibility KM (dotted — select)' },
    { id: 'hdr.windSpeed', page: 5, kind: 'unbound', line: { x0: 213.5, x1: 232.0, y: 678.7 }, note: 'Wind laju Kts (dotted)' },
    { id: 'hdr.windDir', page: 5, kind: 'unbound', line: { x0: 237.5, x1: 259.0, y: 678.7 }, note: 'Wind arah (dotted)' },
    { id: 'hdr.hoursAvailable', page: 5, kind: 'unbound', line: { x0: 130.9, x1: 188.3, y: 384.9 }, note: 'Total Search Hours Available (dotted)' },
    { id: 'hdr.optAHeight', page: 5, kind: 'unbound', line: { x0: 209.8, x1: 244.0, y: 366.5 }, note: 'Search Height opsi A (dotted)' },
  ];
}

export const AUSSAR_WS8_FORM: AusSarFormDef = {
  id: 'aussar-ws8-vessel',
  title: 'Worksheet No. 8',
  docId: 'aussar-worksheet',
  file: 'WORKSHEET.pdf',
  pages: [5],
  pageSize: { w: 595, h: 842 },
  rotation: 0,
  printedPageLabels: { 5: 'K-9' },
  fields: [...tableFields(), ...optionFields(), ...unboundHeaderFields()],
};
