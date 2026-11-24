/**
 * REGISTRY TEMPLATE FORM ASLI AusSAR — Worksheet No. 2 (Maritime)
 * (Appendix K-3, file WORKSHEET.pdf halaman fisik 2, A4 595×842, rot 0).
 *
 * Geometri dari path vektor halaman (scripts/aussar_rects.py): tabel
 * per-ketinggian (500/1000/1500/2000 ft) dengan sel putih; garis isian =
 * derivasi tepi-bawah sel (lineFromCellBottom). Kotak Wu diakhiri satuan
 * 'NM' tercetak (jarak ≥ 4 pt — aturan B.6).
 *
 * Header form (Incident Reference, Compiled By, Date, Search Platform,
 * TAS, Search Object, MET Visibility, Wind, Fatigue, Total Search Hours
 * Available, Search Height opsi A) digaris-dotted TEKS pada halaman asli —
 * BUKAN path vektor → dibiarkan 'unbound' tanpa overlay (aturan tugas §6.5;
 * daftar pertanyaan menyertakan koordinatnya bila pemilik menyetujui ikatan).
 */
import type { AusSarFormDef, AusSarFormField } from './types';
import { lineFromCellBottom } from './types';

// Kolom ketinggian (tepi dalam sel, pt) — dari border vektor.
const HEIGHT_COLS = [
  { height: 500, x0: 165.0, x1: 249.3, nmX0: 225.6 },
  { height: 1000, x0: 250.02, x1: 334.44, nmX0: 310.7 },
  { height: 1500, x0: 335.16, x1: 419.46, nmX0: 395.8 },
  { height: 2000, x0: 420.18, x1: 587.52, nmX0: 480.8 },
] as const;

// Baris tabel: id + tepi-bawah dalam sel (pt, y-naik). Baris Wu memakai
// slot yang berakhir sebelum 'NM' tercetak; baris lain sel penuh.
const ROW_BOTTOMS = {
  wu: 628.94,
  fw: 605.78,
  fs: 558.26,
  ff: 525.92,
  w: { col123: 499.64, col4: 500.36 },
  s: { col123: 473.42, col4: 474.14 },
  c: { col123: 447.14, col4: 447.86 },
  pod: { col123: 420.92, col4: 421.64 },
  a: { col123: 394.64, col4: 395.36 },
  t: { col123: 359.3, col4: 360.02 },
} as const;

function tableFields(): AusSarFormField[] {
  const out: AusSarFormField[] = [];
  for (const col of HEIGHT_COLS) {
    const inset = (x0: number, x1: number) => ({ x0, x1 });
    const cell = (bottom: number, unitX0?: number) =>
      lineFromCellBottom(
        unitX0 !== undefined
          ? { x0: col.x0 + 4, x1: unitX0 - 4, bottom }
          : { x0: col.x0 + 4, x1: col.x1 - 4, bottom },
      );
    const h = String(col.height);
    out.push(
      { id: `wu${h}`, page: 2, kind: 'computed', storeKey: `wu${h}`, line: cell(ROW_BOTTOMS.wu, col.nmX0), note: `Wu ${col.height} ft (Table I-5/I-6, NM)` },
      { id: `fw${h}`, page: 2, kind: 'computed', storeKey: `fw${h}`, line: cell(ROW_BOTTOMS.fw), note: `Fw ${col.height} ft (Table I-7)` },
      { id: `fs${h}`, page: 2, kind: 'computed', storeKey: `fs${h}`, line: cell(ROW_BOTTOMS.fs), note: `Fs ${col.height} ft (Table I-8)` },
      { id: `ff${h}`, page: 2, kind: 'computed', storeKey: `ff${h}`, line: cell(ROW_BOTTOMS.ff), note: `Ff ${col.height} ft (fatigue)` },
      { id: `w${h}`, page: 2, kind: 'computed', storeKey: `w${h}`, line: cell(col.height === 2000 ? ROW_BOTTOMS.w.col4 : ROW_BOTTOMS.w.col123), note: `W ${col.height} ft = Wu.Fw.Fs.Ff (NM)` },
      { id: `s${h}`, page: 2, kind: 'computed', storeKey: `s${h}`, line: cell(col.height === 2000 ? ROW_BOTTOMS.s.col4 : ROW_BOTTOMS.s.col123), note: `Practical Track Spacing S ${col.height} ft (NM)` },
      { id: `c${h}`, page: 2, kind: 'computed', storeKey: `c${h}`, line: cell(col.height === 2000 ? ROW_BOTTOMS.c.col4 : ROW_BOTTOMS.c.col123), note: `Coverage Factor C ${col.height} ft = W/S` },
      { id: `pod${h}`, page: 2, kind: 'computed', storeKey: `pod${h}`, line: cell(col.height === 2000 ? ROW_BOTTOMS.pod.col4 : ROW_BOTTOMS.pod.col123), note: `POD ${col.height} ft (Figure I-12, %)` },
      { id: `a${h}`, page: 2, kind: 'computed', storeKey: `a${h}`, line: cell(col.height === 2000 ? ROW_BOTTOMS.a.col4 : ROW_BOTTOMS.a.col123), note: `Search Area A ${col.height} ft (SQ NM) — dari WS1 (Ao)` },
      { id: `t${h}`, page: 2, kind: 'computed', storeKey: `t${h}`, line: cell(col.height === 2000 ? ROW_BOTTOMS.t.col4 : ROW_BOTTOMS.t.col123), note: `Search Hours T ${col.height} ft = A/VS (hrs)` },
    );
    void inset;
  }
  return out;
}

// Baris opsi A–D — tak ber-border; baseline diambil dari kata label cetak
// ('A/SQ.NM/S/NM/C/P/%'), slot = antara label tercetak (jarak ≥ 4 pt).
const OPT_SLOTS = {
  a: { x0: 44.9, x1: 92.5 },
  s: { x0: 156.5, x1: 218.0 },
  c: { x0: 268.8, x1: 365.3 },
  p: { x0: 380.0, x1: 449.8 },
} as const;

const OPT_ROWS = {
  A: 303.4,
  B: 272.2,
  C: 234.0,
  d1: 186.5,
  d2: 162.7,
  d3: 139.0,
  d4: 115.3,
} as const;

function optionFields(): AusSarFormField[] {
  const out: AusSarFormField[] = [];
  const rows: Array<[keyof typeof OPT_ROWS, string]> = [
    ['A', 'optA'], ['B', 'optB'], ['C', 'optC'],
    ['d1', 'optD1'], ['d2', 'optD2'], ['d3', 'optD3'], ['d4', 'optD4'],
  ];
  for (const [rowKey, prefix] of rows) {
    // Overlay baseline = baseline kata label cetak − 2.5 (konvensi garis).
    const y = OPT_ROWS[rowKey] - 2.5;
    for (const [cellKey, slot] of Object.entries(OPT_SLOTS) as Array<[keyof typeof OPT_SLOTS, typeof OPT_SLOTS[keyof typeof OPT_SLOTS]]>) {
      out.push({
        id: `${prefix}.${cellKey}`,
        page: 2,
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
  // Kotak isian header berupa TEKS TITIK-TITIK (bukan path vektor) —
  // 'unbound' menunggu keputusan pemilik (aturan tugas §6.5/§10).
  return [
    { id: 'hdr.plannerName', page: 2, kind: 'unbound', line: { x0: 371.9, x1: 486.4, y: 778.6 }, note: 'Compiled By (dotted text — menunggu persetujuan ikatan)' },
    { id: 'hdr.searchDate', page: 2, kind: 'unbound', line: { x0: 336.4, x1: 411.8, y: 746.6 }, note: 'Date ....../....../...... (dotted text — menunggu persetujuan)' },
    { id: 'hdr.searchPlatform', page: 2, kind: 'unbound', line: { x0: 88.6, x1: 157.6, y: 709.4 }, note: 'Search Platform (dotted — select di UI klasik)' },
    { id: 'hdr.searchTas', page: 2, kind: 'unbound', line: { x0: 272.6, x1: 294.1, y: 709.4 }, note: 'Search Platform TAS (dotted)' },
    { id: 'hdr.searchObject', page: 2, kind: 'unbound', line: { x0: 421.9, x1: 496.1, y: 709.4 }, note: 'Search Object (dotted — select di UI klasik)' },
    { id: 'hdr.visibility', page: 2, kind: 'unbound', line: { x0: 78.0, x1: 112.5, y: 688.7 }, note: 'MET Visibility KM (dotted — select)' },
    { id: 'hdr.windDir', page: 2, kind: 'unbound', line: { x0: 209.4, x1: 229.0, y: 688.7 }, note: 'Wind arah (dotted)' },
    { id: 'hdr.windSpeed', page: 2, kind: 'unbound', line: { x0: 239.6, x1: 261.0, y: 688.7 }, note: 'Wind laju Kts (dotted)' },
    { id: 'hdr.hoursAvailable', page: 2, kind: 'unbound', line: { x0: 195.7, x1: 261.1, y: 337.1 }, note: 'Total Search Hours Available (dotted — sinkron alokasi aset)' },
    { id: 'hdr.optAHeight', page: 2, kind: 'unbound', line: { x0: 260.7, x1: 305.6, y: 314.2 }, note: 'Search Height opsi A (dotted — UI klasik menampilkan 1000 hardcoded)' },
  ];
}

/** Lingkaran fatigue — opsi TERCETAK "Yes or No" (kata tercetak, bukan dotted). */
export const AUSSAR_WS2_CIRCLES = [
  { id: 'fatigue-yes', page: 2, option: 'Yes', source: { kind: 'decision' as const, storeKey: 'fatigue' }, box: { x0: 425.4, x1: 443.3, y0: 688.0, y1: 700.7 }, note: 'Fatigue Factor Yes (K-3)' },
  { id: 'fatigue-no', page: 2, option: 'No', source: { kind: 'decision' as const, storeKey: 'fatigue' }, box: { x0: 459.0, x1: 472.9, y0: 688.0, y1: 700.7 }, note: 'Fatigue Factor No (K-3)' },
];

export const AUSSAR_WS2_FORM: AusSarFormDef = {
  id: 'aussar-ws2-maritime',
  title: 'Worksheet No. 2 (Maritime)',
  docId: 'aussar-worksheet',
  file: 'WORKSHEET.pdf',
  pages: [2],
  pageSize: { w: 595, h: 842 },
  rotation: 0,
  printedPageLabels: { 2: 'K-3' },
  fields: [...tableFields(), ...optionFields(), ...unboundHeaderFields()],
  circles: AUSSAR_WS2_CIRCLES,
};
