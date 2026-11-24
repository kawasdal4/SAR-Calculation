/**
 * REGISTRY TEMPLATE FORM ASLI AusSAR — Average wind aloft (AWA) worksheet
 * (App. K-10, file "AWA Ws.pdf" halaman fisik 1, 653.622×900.236 pt, rot 0).
 *
 * Kalibrasi BARU dari file sendiri (scripts/aussar_extract.py) — MediaBox
 * berbeda dari Vol II (653.622×900.236 vs 651.968×898.583) sehingga koordinat
 * registry IAMSAR awa.ts TIDAK dipakai; kolom disemantikkan mengikuti
 * struktur K-10 yang sama (8 baris × altObs/interval/kft/dir/spd/contrib).
 * intTo diperlebar ke gap cetak kosong (pola keputusan B5 IAMSAR — kolom (A)
 * mulai 232.32, margin 4,5 pt).
 *
 * Header case number/date/planner/datum/search plan tidak di-mirror →
 * 'unbound' (aturan §5.3).
 */
import type { AusSarFormDef, AusSarFormField } from './types';

const AWA_ROWS = [632.82, 614.12, 595.43, 576.73, 558.03, 539.34, 520.64, 501.94];
const AWA_COLS = {
  altObs: [71.69, 128.01],
  interval: [152.01, 227.8],
  kft: [232.32, 288.64],
  dir: [312.64, 356.0],
  spd: [392.95, 433.65],
  contrib: [473.27, 525.97],
} as const;

function awaRowFields(): AusSarFormField[] {
  const fields: AusSarFormField[] = [];
  AWA_ROWS.forEach((y, i) => {
    const r = i + 1;
    fields.push(
      { id: `r${r}-altObs`, page: 1, kind: 'input', storeKey: `r${r}-altObs`, line: { x0: AWA_COLS.altObs[0], x1: AWA_COLS.altObs[1], y }, noUnit: true, note: `A.1 baris ${r} — Altitude of observation (input teks; "Surface" untuk 0)` },
      { id: `r${r}-interval`, page: 1, kind: 'computed', storeKey: `r${r}-interval`, line: { x0: AWA_COLS.interval[0], x1: AWA_COLS.interval[1], y }, noUnit: true, note: `A.1 baris ${r} — Altitude interval (midpoint, kft)` },
      { id: `r${r}-kft`, page: 1, kind: 'computed', storeKey: `r${r}-kft`, line: { x0: AWA_COLS.kft[0], x1: AWA_COLS.kft[1], y }, noUnit: true, note: `A.1 baris ${r} — Thousands of feet (A)` },
      { id: `r${r}-dir`, page: 1, kind: 'input', storeKey: `r${r}-dir`, line: { x0: AWA_COLS.dir[0], x1: AWA_COLS.dir[1], y }, note: `A.1 baris ${r} — Wind direction (B, °T, input)` },
      { id: `r${r}-spd`, page: 1, kind: 'input', storeKey: `r${r}-spd`, line: { x0: AWA_COLS.spd[0], x1: AWA_COLS.spd[1], y }, note: `A.1 baris ${r} — Wind speed (C, kts, input)` },
      { id: `r${r}-contrib`, page: 1, kind: 'computed', storeKey: `r${r}-contrib`, line: { x0: AWA_COLS.contrib[0], x1: AWA_COLS.contrib[1], y }, note: `A.1 baris ${r} — Wind contribution A×C (kts, computeAWA)` },
    );
  });
  return fields;
}

export const AUSSAR_AWA_FORM: AusSarFormDef = {
  id: 'aussar-awa-k10',
  title: 'Average wind aloft (AWA) worksheet',
  docId: 'aussar-worksheet',
  file: 'AWA Ws.pdf',
  pages: [1],
  pageSize: { w: 653.622, h: 900.236 },
  rotation: 0,
  printedPageLabels: { 1: 'K-10' },
  fields: [
    { id: 'header-case-title', page: 1, kind: 'unbound', line: { x0: 115.63, x1: 323.69, y: 754.21 }, note: 'Header — Case title (tidak di-mirror — aturan §5.3)' },
    { id: 'header-case-number', page: 1, kind: 'unbound', line: { x0: 391.62, x1: 431.69, y: 754.21 }, note: 'Header — Case number (tidak di-mirror)' },
    { id: 'header-date', page: 1, kind: 'unbound', line: { x0: 458.59, x1: 553.58, y: 754.21 }, note: 'Header — Date (tidak di-mirror)' },
    { id: 'header-planner', page: 1, kind: 'unbound', line: { x0: 142.06, x1: 323.69, y: 733.71 }, note: "Header — Planner's name (tidak di-mirror)" },
    { id: 'header-datum-number', page: 1, kind: 'unbound', line: { x0: 400.26, x1: 431.69, y: 733.71 }, note: 'Header — Datum number (tidak di-mirror)' },
    { id: 'header-search-plan', page: 1, kind: 'unbound', line: { x0: 518.69, x1: 553.58, y: 733.71 }, note: 'Header — Search plan A/B/C (kotak isian; sinkron tetap di tab klasik)' },
    ...awaRowFields(),
    { id: 'A.1-D', page: 1, kind: 'computed', storeKey: 'A.1-D', line: { x0: 232.32, x1: 300.64, y: 458.25 }, note: 'A.1 (D) — Total altitude loss (kft, computeAWA)' },
    { id: 'A.1-E', page: 1, kind: 'computed', storeKey: 'A.1-E', line: { x0: 392.95, x1: 452.03, y: 458.07 }, note: 'A.1 (E) — Vector sum, arah (°T)' },
    { id: 'A.1-F', page: 1, kind: 'computed', storeKey: 'A.1-F', line: { x0: 473.27, x1: 525.97, y: 458.25 }, note: 'A.1 (F) — Vector sum, magnitudo (kts)' },
    { id: 'A.2-dir', page: 1, kind: 'computed', storeKey: 'A.2-dir', line: { x0: 312.64, x1: 368.62, y: 418.69 }, note: 'A.2 — AWA arah (°T) → ADW B.10/C.7' },
    { id: 'A.2-spd', page: 1, kind: 'computed', storeKey: 'A.2-spd', line: { x0: 392.95, x1: 445.09, y: 418.87 }, note: 'A.2 — AWA laju (kts) = F/D' },
  ],
};
