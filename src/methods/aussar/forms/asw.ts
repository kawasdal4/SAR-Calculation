/**
 * REGISTRY TEMPLATE FORM ASLI AusSAR — Average surface wind (ASW) worksheet
 * (App. K-19, file ASW.pdf halaman fisik 1, 651.968×898.583 pt, rot 0).
 *
 * VERIFIKASI SILANG: file ASW.pdf terbukti identik dengan halaman K-19
 * Vol II 2022 (MediaBox sama; koordinat garis vektor hasil ekstraksi
 * scripts/aussar_extract.py COCOK 100% dengan kalibrasi registry IAMSAR
 * src/methods/iamsar/forms/asw.ts — baris A.1 y 603.99/585.30/… dan kolom
 * time/intFrom/intTo/hours/dir/spd/contrib identik) — kalibrasi diadopsi
 * dengan sumber nilai adapter AusSAR (bukan store IAMSAR).
 *
 * Header case number/date/planner/datum number/search plan tidak di-mirror
 * state halaman → 'unbound' (aturan §5.3); case title ter-mirror → input.
 */
import type { AusSarFormDef, AusSarFormField } from './types';

function aswRowFields(): AusSarFormField[] {
  const ys = [603.99, 585.3, 566.6, 547.9, 529.21, 510.51, 491.81, 473.12];
  const cols = {
    time: [99.21, 155.53],
    intFrom: [179.53, 204.44],
    intTo: [215.53, 235.84],
    hours: [259.84, 316.16],
    dir: [340.16, 383.52],
    spd: [420.47, 461.17],
    contrib: [500.79, 548.82],
  } as const;
  const fields: AusSarFormField[] = [];
  ys.forEach((y, i) => {
    const r = i + 1;
    fields.push(
      { id: `r${r}-time`, page: 1, kind: 'computed', storeKey: `r${r}-time`, line: { x0: cols.time[0], x1: cols.time[1], y }, noUnit: true, note: `A.1 baris ${r} — Time of observation (auto-generate)` },
      { id: `r${r}-intFrom`, page: 1, kind: 'computed', storeKey: `r${r}-intFrom`, line: { x0: cols.intFrom[0], x1: cols.intTo[0] - 20.09, y }, noUnit: true, note: `A.1 baris ${r} — interval awal (auto)` },
      { id: `r${r}-intTo`, page: 1, kind: 'computed', storeKey: `r${r}-intTo`, line: { x0: cols.intTo[0], x1: cols.intTo[1], y }, noUnit: true, note: `A.1 baris ${r} — interval akhir (auto)` },
      { id: `r${r}-hours`, page: 1, kind: 'computed', storeKey: `r${r}-hours`, line: { x0: cols.hours[0], x1: cols.hours[1], y }, noUnit: true, note: `A.1 baris ${r} — Number of hours (A, auto)` },
      { id: `r${r}-dir`, page: 1, kind: 'input', storeKey: `r${r}-dir`, line: { x0: cols.dir[0], x1: cols.dir[1], y }, note: `A.1 baris ${r} — Wind direction (B, °T, input)` },
      { id: `r${r}-spd`, page: 1, kind: 'input', storeKey: `r${r}-spd`, line: { x0: cols.spd[0], x1: cols.spd[1], y }, note: `A.1 baris ${r} — Wind speed (C, kts, input)` },
      { id: `r${r}-contrib`, page: 1, kind: 'computed', storeKey: `r${r}-contrib`, line: { x0: cols.contrib[0], x1: cols.contrib[1], y }, note: `A.1 baris ${r} — Wind contribution A×C (computeASW)` },
    );
  });
  return fields;
}

export const AUSSAR_ASW_FORM: AusSarFormDef = {
  id: 'aussar-asw-k19',
  title: 'Average surface wind (ASW) worksheet',
  docId: 'aussar-worksheet',
  file: 'ASW.pdf',
  pages: [1],
  pageSize: { w: 651.968, h: 898.583 },
  rotation: 0,
  printedPageLabels: { 1: 'K-19' },
  fields: [
    { id: 'header-case-title', page: 1, kind: 'input', storeKey: 'caseTitle', line: { x0: 147.21, x1: 351.21, y: 741.39 }, note: 'Header — Case title (mirror aswState.caseTitle)' },
    { id: 'header-case-number', page: 1, kind: 'unbound', line: { x0: 419.14, x1: 498.13, y: 741.39 }, note: 'Header — Case number (tidak di-mirror — aturan §5.3)' },
    { id: 'header-date', page: 1, kind: 'unbound', line: { x0: 525.03, x1: 581.1, y: 741.39 }, note: 'Header — Date (tidak di-mirror)' },
    { id: 'header-planner', page: 1, kind: 'unbound', line: { x0: 169.58, x1: 351.21, y: 720.89 }, note: "Header — Planner's name (tidak di-mirror)" },
    { id: 'header-datum-number', page: 1, kind: 'unbound', line: { x0: 427.79, x1: 459.21, y: 720.89 }, note: 'Header — Datum number (tidak di-mirror)' },
    { id: 'header-search-plan', page: 1, kind: 'unbound', line: { x0: 549.13, x1: 581.1, y: 720.89 }, note: 'Header — Search plan A/B/C (kotak isian, bukan opsi tercetak — sinkron tetap di tab AWA/ASW/ADW klasik)' },
    ...aswRowFields(),
    { id: 'A.1-D', page: 1, kind: 'computed', storeKey: 'A.1-D', line: { x0: 259.84, x1: 328.16, y: 429.42 }, note: 'A.1 (D) — Total hours = Σ jam (computeASW)' },
    { id: 'A.1-E', page: 1, kind: 'computed', storeKey: 'A.1-E', line: { x0: 420.47, x1: 479.55, y: 429.24 }, note: 'A.1 (E) — Vector sum, arah (°T)' },
    { id: 'A.1-F', page: 1, kind: 'computed', storeKey: 'A.1-F', line: { x0: 500.79, x1: 548.82, y: 429.42 }, note: 'A.1 (F) — Vector sum, magnitudo (NM)' },
    { id: 'A.2-dir', page: 1, kind: 'computed', storeKey: 'A.2-dir', line: { x0: 420.47, x1: 476.63, y: 389.87 }, note: 'A.2 — ASW arah (°T) = E → dipakai WS1/Datum' },
    { id: 'A.2-spd', page: 1, kind: 'computed', storeKey: 'A.2-spd', line: { x0: 500.79, x1: 553.49, y: 390.05 }, note: 'A.2 — ASW laju (kts) = F/D' },
    { id: 'B.1', page: 1, kind: 'input', storeKey: 'B.1', line: { x0: 500.79, x1: 553.49, y: 328.17 }, note: 'B.1 — ASWe (kts, input; mirror aswState.aswErr)' },
    { id: 'B.2', page: 1, kind: 'computed', storeKey: 'B.2', line: { x0: 500.79, x1: 553.49, y: 309.48 }, note: 'B.2 — ASWDVe = ASWe × 0.08 (kts)' },
  ],
};
