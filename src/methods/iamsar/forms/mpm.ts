/**
 * REGISTRY TEMPLATE FORM ASLI APP. M — Preparing initial probability maps
 * (Vol II 2022) — BATCH 6:
 *  - M-1 (hlm fisik 419) — single point datums (18 field);
 *  - M-4 (hlm 422) — line datums (18 field, baris 2 Length+Width);
 *  - M-7 (hlm 425) — area uniform (2 field: Number of cells, Cell POC);
 *  - M-8 (hlm 426) — area generalized (0 field — halaman instruksi murni,
 *    POC per sel = estimasi manual operator; TERCATAT di note).
 *
 * Koordinat: garis isian vektor halaman asli (scripts/batch6_calib.py,
 * PyMuPDF; sistem y-naik pt — layar = ekspor). Identitas kasus header
 * M-1/M-4 (Case title, Planner's name, Date, Search object) TERIKAT kunci
 * `id.*` bersama seluruh worksheet ber-header (permintaan operator —
 * ./identityHeader; derivasi Date via resolver h-date). Kotak Datum
 * Latitude/Longitude/Time header tetap UNBOUND (kebijakan store v2, R2).
 * E header = duplikat nilai baris 1 (computed sama). Baris 7 M-1: dua
 * kotak di kiri/kanan "=" tercetak.
 */
import type { IamsarFormField, IamsarFormDef } from './types';

const PAGE_SIZE = { w: 651.968, h: 898.583 } as const;

/** Field header identitas — kunci id.* bersama (permintaan operator);
 *  geometri final. Datum lat/lng/time header tetap unbound (kebijakan R2). */
const m1Header: IamsarFormField[] = [
  { id: 'h-case', page: 419, kind: 'input', storeKey: 'id.caseTitle', line: { x0: 143.15, x1: 351.21, y: 702.87 }, note: 'Header — Case title (kunci bersama id.caseTitle — analisis AI asisten; input)' },
  { id: 'h-planner', page: 419, kind: 'input', storeKey: 'id.planner', line: { x0: 424.5, x1: 531.21, y: 702.87 }, note: "Header — Planner's name (kunci bersama id.planner — otomatis nama akun login; input)" },
  { id: 'h-date', page: 419, kind: 'input', storeKey: 'id.date', line: { x0: 558.11, x1: 581.1, y: 702.87 }, noUnit: true, note: 'Header — Date (kunci bersama id.date — Basarnas MMDD; kosong = tanggal saat input; kotak sempit tanpa satuan tercetak → margin 1 pt aturan B.5; input)' },
  { id: 'h-lat', page: 419, kind: 'computed', line: { x0: 139.21, x1: 227.21, y: 680.5 }, note: 'Header — Datum Latitude (readback titik datum worksheet Datum A.3/G.1 — permintaan operator; computed)' },
  { id: 'h-lng', page: 419, kind: 'computed', line: { x0: 242.21, x1: 330.21, y: 680.5 }, note: 'Header — Datum Longitude (readback titik datum worksheet Datum A.3/G.1; computed)' },
  { id: 'h-time', page: 419, kind: 'computed', line: { x0: 345.21, x1: 375.47, y: 680.5 }, note: 'Header — Datum Time (readback Datum Time worksheet Datum; computed)' },
  { id: 'h-so', page: 419, kind: 'input', storeKey: 'id.searchObject', line: { x0: 451.23, x1: 548.1, y: 628.0 }, note: 'Header — Search object (kunci bersama id.searchObject — analisis AI asisten setelah konfirmasi kartu chat; input)' },
];

const m4Header: IamsarFormField[] = [
  { id: 'h-case', page: 422, kind: 'input', storeKey: 'id.caseTitle', line: { x0: 114.8, x1: 322.87, y: 751.39 }, note: 'Header — Case title (kunci bersama id.caseTitle — analisis AI asisten; input)' },
  { id: 'h-planner', page: 422, kind: 'input', storeKey: 'id.planner', line: { x0: 396.16, x1: 502.87, y: 751.39 }, note: "Header — Planner's name (kunci bersama id.planner — otomatis nama akun login; input)" },
  { id: 'h-date', page: 422, kind: 'input', storeKey: 'id.date', line: { x0: 529.76, x1: 552.76, y: 751.39 }, noUnit: true, note: 'Header — Date (kunci bersama id.date — Basarnas MMDD; kosong = tanggal saat input; kotak sempit tanpa satuan tercetak → margin 1 pt aturan B.5; input)' },
  { id: 'h-lat', page: 422, kind: 'computed', line: { x0: 110.87, x1: 198.87, y: 729.02 }, note: 'Header — Datum Latitude (readback titik datum worksheet Datum A.3/G.1 — permintaan operator; computed)' },
  { id: 'h-lng', page: 422, kind: 'computed', line: { x0: 213.87, x1: 301.87, y: 729.02 }, note: 'Header — Datum Longitude (readback titik datum worksheet Datum A.3/G.1; computed)' },
  { id: 'h-time', page: 422, kind: 'computed', line: { x0: 316.87, x1: 347.12, y: 729.02 }, note: 'Header — Datum Time (readback Datum Time worksheet Datum; computed)' },
  { id: 'h-so', page: 422, kind: 'input', storeKey: 'id.searchObject', line: { x0: 422.89, x1: 519.76, y: 676.52 }, note: 'Header — Search object (kunci bersama id.searchObject — analisis AI asisten setelah konfirmasi kartu chat; input)' },
];

export const IAMSAR_MPM_POINT_FORM = {
  id: 'iamsar-mpm-point',
  title: 'Preparing initial probability maps for single point datums',
  docId: 'iamsar-vol-ii',
  pages: [419] as const,
  pageSize: { ...PAGE_SIZE },
  printedPageLabels: { 419: 'M-1' },
  fields: [
    ...m1Header,
    { id: 'h-e', page: 419, kind: 'computed', line: { x0: 390.47, x1: 581.1, y: 680.5 }, note: 'Header — Total probable error of position E (engine; sama dengan baris 1)' },
    { id: '1-e', page: 419, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 593.2 }, note: '1 — Total probable error of position E, dari H.2 Datum worksheet (engine)' },
    { id: '2-width', page: 419, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 558.2 }, note: '2 — Adjusted search area width, dari 14.b Effort allocation worksheet (engine)' },
    { id: '3-ra', page: 419, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 535.7 }, note: '3 — Adjusted search radius Ra = Width/2.0 (engine)' },
    { id: '4-fsa', page: 419, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 513.2 }, note: '4 — Adjusted search factor fsa = Ra/E (engine)' },
    { id: '5-map', page: 419, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 478.2 }, note: '5 — Standard probability map (A–J) dari Table M-1 nearest (engine; alternatif = keputusan operator, kunci mpm.letter)' },
    { id: '6-cw', page: 419, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 443.2 }, note: '6 — Cell width dari Table M-2 (faktor tercetak × E, engine)' },
    { id: '7-scale-left', page: 419, kind: 'computed', line: { x0: 374.21, x1: 444.21, y: 420.7 }, note: '7 — Probability map scale kiri "=" (skala peta standar tetap 2 cm; alternatif 1 in = 1.27×E NM, 1 cm = 0.926×E km — instruksi M-2)' },
    { id: '7-scale-right', page: 419, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 420.7 }, note: '7 — Probability map scale kanan "=" = E nautical miles (engine)' },
    { id: '8-check', page: 419, kind: 'input', storeKey: 'mpm.point.check8', line: { x0: 479.21, x1: 549.21, y: 373.2 }, note: '8 — Record E/scale/cell width pada salinan peta standar (check ✓, input)' },
    { id: '9-check', page: 419, kind: 'input', storeKey: 'mpm.point.check9', line: { x0: 479.21, x1: 549.21, y: 338.2 }, note: '9 — Plot probability map pada peta/chart berskala (check ✓, input)' },
  ],
} as const satisfies IamsarFormDef;

export const IAMSAR_MPM_LINE_FORM = {
  id: 'iamsar-mpm-line',
  title: 'Preparing initial probability maps for line datums',
  docId: 'iamsar-vol-ii',
  pages: [422] as const,
  pageSize: { ...PAGE_SIZE },
  printedPageLabels: { 422: 'M-4' },
  fields: [
    ...m4Header,
    { id: 'h-e', page: 422, kind: 'computed', line: { x0: 362.12, x1: 552.76, y: 729.02 }, note: 'Header — Total probable error of position E (engine; sama dengan baris 1)' },
    { id: '1-e', page: 422, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 641.72 }, note: '1 — Total probable error of position E, dari H.2 Datum worksheet (engine)' },
    { id: '2-length', page: 422, kind: 'computed', line: { x0: 370.99, x1: 410.87, y: 606.72 }, note: '2 — Adjusted search area dimensions Length, dari 14.a Effort allocation (engine)', noUnit: true },
    { id: '2-width', page: 422, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 606.72 }, note: '2 — Adjusted search area dimensions Width, dari 14.b Effort allocation (engine)' },
    { id: '3-ra', page: 422, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 584.22 }, note: '3 — Adjusted search radius Ra = Width/2.0 (engine)' },
    { id: '4-fsa', page: 422, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 561.72 }, note: '4 — Adjusted search factor fsa = Ra/E (engine)' },
    { id: '5-map', page: 422, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 526.72 }, note: '5 — Standard probability map/cross-section (A–J) dari Table M-1 nearest (engine; alternatif = keputusan operator, kunci mpm.letter)' },
    { id: '6-cw', page: 422, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 491.72 }, note: '6 — Cell width dari Table M-2 (faktor tercetak × E, engine)' },
    { id: '7-div', page: 422, kind: 'input', storeKey: 'mpm.line.divisions', line: { x0: 450.87, x1: 520.87, y: 469.22 }, note: '7 — Number of divisions along the datum line (pilihan operator, input)' },
    { id: '8-cellL', page: 422, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 434.22 }, note: '8 — Cell length = Length / divisions (engine)' },
    { id: '9-check', page: 422, kind: 'input', storeKey: 'mpm.line.check9', line: { x0: 450.87, x1: 517.87, y: 399.22 }, note: '9 — Plot probability map pada peta/chart berskala (check ✓, input)' },
  ],
} as const satisfies IamsarFormDef;

export const IAMSAR_MPM_AREA_UNIFORM_FORM = {
  id: 'iamsar-mpm-area-uniform',
  title: 'Preparing initial probability maps for area datums with a uniform distribution of search object location probabilities instructions',
  docId: 'iamsar-vol-ii',
  pages: [425] as const,
  pageSize: { ...PAGE_SIZE },
  printedPageLabels: { 425: 'M-7' },
  fields: [
    { id: '2-cells', page: 425, kind: 'input', storeKey: 'mpm.areaU.cells', line: { x0: 501.08, x1: 566.21, y: 553.39 }, note: '2 — Number of cells (grid sel sama ukuran di atas area datum, input)' },
    { id: '3-poc', page: 425, kind: 'computed', line: { x0: 504.13, x1: 566.21, y: 499.89 }, note: '3 — Cell POC = 100% / number of cells (engine)' },
  ],
} as const satisfies IamsarFormDef;

export const IAMSAR_MPM_AREA_GENERALIZED_FORM = {
  id: 'iamsar-mpm-area-generalized',
  title: 'Preparing initial probability maps for area datums with a generalized distribution of search object location probabilities instructions',
  docId: 'iamsar-vol-ii',
  pages: [426] as const,
  pageSize: { ...PAGE_SIZE },
  printedPageLabels: { 426: 'M-8' },
  // Halaman instruksi murni — TIDAK ada garis isian tercetak (kalibrasi
  // batch6_calib.py). POC tiap sel = estimasi manual operator (langkah 3)
  // berdasarkan fakta/asumsi skenario; tanpa input hantu (kebijakan R2).
  fields: [],
} as const satisfies IamsarFormDef;

export type IamsarMpmPointFieldId = (typeof IAMSAR_MPM_POINT_FORM.fields)[number]['id'];
export type IamsarMpmLineFieldId = (typeof IAMSAR_MPM_LINE_FORM.fields)[number]['id'];
