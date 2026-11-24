/**
 * REGISTRY TEMPLATE FORM ASLI AusSAR — Worksheet 1: Maritime Planning
 * (Appendix K-2, file WORKSHEET.pdf halaman fisik 1, A4 595×842 pt, rot 0).
 *
 * Sumber koordinat: path vektor halaman PDF asli (diekstrak dari content
 * stream — scripts/aussar_rects.py). Form K-2 adalah TABEL BERKOTAK: garis
 * isian = derivasi tepi-bawah sel nilai (virtual underline 1 pt di atas
 * border dasar, gaya tulisan tangan di dalam kotak — lineFromCellBottom).
 * Kotak kecil (arah °(T), knots, dsb.) diukur dari posisi kata satuan
 * tercetak (scripts/aussar_extract.py) dengan jarak ≥ 4 pt (aturan B.6).
 *
 * ATURAN: label/judul/nomor baris dari halaman asli — registry hanya
 * memetakan NILAI ke kotaknya. Nilai diformat di adapter (ws1Source) PERSIS
 * seperti UI klasik (toFixed yang sama); resolver membaca snapshot.
 */
import type { AusSarFormDef, AusSarFormField, AusSarFormResolver } from './types';
import { lookupSnapshot } from './overlay';

// Kotak sel nilai lebar (x 224.76..575.64 pt dari border vektor).
const CELL_X0 = 228.8;
const CELL_X1 = 571.6;

export const AUSSAR_WS1_FORM: AusSarFormDef = {
  id: 'aussar-ws1-maritime-planning',
  title: 'Worksheet 1: Maritime Planning',
  docId: 'aussar-worksheet',
  file: 'WORKSHEET.pdf',
  pages: [1],
  pageSize: { w: 595, h: 842 },
  rotation: 0,
  printedPageLabels: { 1: 'K-2' },
  fields: [
    // ---- INCIDENT ----
    { id: 'searchTarget', page: 1, kind: 'computed', storeKey: 'searchTarget', line: { x0: CELL_X0, x1: CELL_X1, y: 725.74 }, note: 'Search target (description) — label kategori leeway dari hasil Datum' },
    { id: 'lkp', page: 1, kind: 'computed', storeKey: 'lkp', line: { x0: CELL_X0, x1: CELL_X1, y: 699.76 }, note: 'LKP (lat/long) — titik A (format DMS UI klasik; penyuntingan tetap di Worksheet Datum/peta)' },
    { id: 'timeUtc', page: 1, kind: 'computed', storeKey: 'timeUtc', line: { x0: CELL_X0, x1: CELL_X1, y: 673.78 }, note: '@ Time (UTC) — waktu distress Basarnas zona UTC dari worksheet ASW' },
    { id: 'hoursA', page: 1, kind: 'computed', storeKey: 'hoursA', line: { x0: CELL_X0, x1: CELL_X1, y: 647.74 }, note: 'Hours of drift (a) = Total Hours (D) ASW, fallback drift interval Datum' },
    // ---- SEA CURRENT ----
    { id: 'scDir', page: 1, kind: 'computed', storeKey: 'scDir', line: { x0: 228.8, x1: 323.8, y: 608.08 }, note: 'Sea/tidal current arah (°T) — konvensi SET, dari Datum seaCurrent.dir' },
    { id: 'scSpeed', page: 1, kind: 'computed', storeKey: 'scSpeed', line: { x0: 348.1, x1: 446.9, y: 608.08 }, note: 'Sea/tidal current laju (knots) — Datum seaCurrent.mag' },
    { id: 'scvDir', page: 1, kind: 'computed', storeKey: 'scvDir', line: { x0: 228.8, x1: 268.2, y: 582.04 }, note: 'Sea Current vector arah (°T) — ws1.seaVector.dir' },
    { id: 'scvSpeed', page: 1, kind: 'computed', storeKey: 'scvSpeed', line: { x0: 292.5, x1: 333.5, y: 582.04 }, note: 'Sea Current vector laju (knots) — scSpeed (UI klasik menampilkan scSpeed)' },
    { id: 'scvHours', page: 1, kind: 'computed', storeKey: 'scvHours', line: { x0: 373.5, x1: 438.9, y: 582.04 }, note: '(a) hrs — hours' },
    { id: 'scvDist', page: 1, kind: 'computed', storeKey: 'scvDist', line: { x0: 474.7, x1: 553.4, y: 582.04 }, note: 'Sea Current vector jarak (nm) = ws1.seaVector.dist' },
    // ---- SURFACE WIND and CALCULATION OF WIND CURRENT ----
    { id: 'windDir', page: 1, kind: 'computed', storeKey: 'windDir', line: { x0: 228.8, x1: 264.1, y: 538.42 }, note: 'Surface winds arah (°T) — dari ASW (0 bila angin 0)' },
    { id: 'windSpeed', page: 1, kind: 'computed', storeKey: 'windSpeed', line: { x0: 288.5, x1: 320.6, y: 538.42 }, note: 'Surface winds laju (knots) — dari ASW' },
    { id: 'recipDir', page: 1, kind: 'computed', storeKey: 'recipDir', line: { x0: 228.8, x1: 264.9, y: 512.38 }, note: 'Reciprocal of Surface Winds (b) arah (°T)' },
    { id: 'recipSpeed', page: 1, kind: 'computed', storeKey: 'recipSpeed', line: { x0: 289.2, x1: 321.3, y: 512.38 }, note: 'Reciprocal laju (knots) = windSpeed' },
    { id: 'recip30Dir', page: 1, kind: 'computed', storeKey: 'recip30Dir', line: { x0: 392.3, x1: 446.6, y: 512.38 }, note: 'Reciprocal −30°T arah (°T) — wcDir efektif (UI klasik)' },
    { id: 'recip30Speed', page: 1, kind: 'computed', storeKey: 'recip30Speed', line: { x0: 470.9, x1: 534.1, y: 512.38 }, note: 'Laju setelah −30°T (knots) — wcSpeed efektif' },
    { id: 'wcHours', page: 1, kind: 'computed', storeKey: 'wcHours', line: { x0: 228.8, x1: 270.5, y: 486.4 }, note: 'Wind current vector (a) hours — hours' },
    { id: 'wcSpeed', page: 1, kind: 'computed', storeKey: 'wcSpeed', line: { x0: 319, x1: 357.8, y: 486.4 }, note: 'Wind current laju (knots, Figure I-1) — wcSpeed efektif' },
    { id: 'wcDir', page: 1, kind: 'computed', storeKey: 'wcDir', line: { x0: 433.5, x1: 472.1, y: 486.4 }, note: 'Wind current arah hasil (°T) — wcDir efektif' },
    { id: 'wcDist', page: 1, kind: 'computed', storeKey: 'wcDist', line: { x0: 496.4, x1: 555.2, y: 486.4 }, note: 'Wind current jarak (nm) = wcSpeed × hours' },
    // ---- TARGET LEEWAY ----
    { id: 'lwRecipDir', page: 1, kind: 'computed', storeKey: 'lwRecipDir', line: { x0: 346.4, x1: 380.5, y: 444.88 }, note: 'Leeway Angles — Reciprocal Surface Wind (b) arah (°T)' },
    { id: 'lwDiv', page: 1, kind: 'computed', storeKey: 'lwDiv', line: { x0: 420.8, x1: 528.1, y: 444.88 }, note: 'Leeway angles divergence ± (°) — Table I-1/I-2 via Datum' },
    { id: 'lwDirL', page: 1, kind: 'computed', storeKey: 'lwDirL', line: { x0: 267.4, x1: 372.7, y: 420.4 }, note: 'Leeway vector LW (L) − arah (°T)' },
    { id: 'lwDirR', page: 1, kind: 'computed', storeKey: 'lwDirR', line: { x0: 448.7, x1: 527.4, y: 420.4 }, note: 'Leeway vector LW (R) + arah (°T)' },
    { id: 'lwMult', page: 1, kind: 'computed', storeKey: 'lwMult', line: { x0: 239, x1: 266.6, y: 387.76 }, noUnit: true, note: 'Leeway speed — Multiplier (Table I-1/I-2)' },
    { id: 'lwWindSpd', page: 1, kind: 'computed', storeKey: 'lwWindSpd', line: { x0: 312.8, x1: 338.2, y: 387.76 }, noUnit: true, note: 'Leeway speed — Wind Speed (knots)' },
    { id: 'lwProduct', page: 1, kind: 'computed', storeKey: 'lwProduct', line: { x0: 396.6, x1: 428.6, y: 387.76 }, noUnit: true, note: 'Leeway speed — Multiplier × Wind Speed' },
    { id: 'lwMod', page: 1, kind: 'computed', storeKey: 'lwMod', line: { x0: 457.5, x1: 483.3, y: 387.76 }, noUnit: true, note: 'Leeway speed — Modifier' },
    { id: 'lwDist', page: 1, kind: 'computed', storeKey: 'lwDist', line: { x0: 440.2, x1: 503.3, y: 363.28 }, note: 'Leeway distance (nm) = lwSpeed × hours' },
    // ---- DRIFT ERROR ----
    { id: 'distL', page: 1, kind: 'input', storeKey: 'distL', line: { x0: 219.3, x1: 285.1, y: 321.34 }, note: 'Distance (L) — ukuran peta (input; kosong = estimasi analitik ws1.dL)' },
    { id: 'distR', page: 1, kind: 'input', storeKey: 'distR', line: { x0: 480.5, x1: 555.4, y: 321.34 }, note: 'Distance (R) — ukuran peta (input; kosong = estimasi analitik ws1.dR)' },
    { id: 'deL', page: 1, kind: 'computed', storeKey: 'deL', line: { x0: 219.3, x1: 285.1, y: 296.8 }, note: 'de (L) = distL × de% (nm)' },
    { id: 'deR', page: 1, kind: 'computed', storeKey: 'deR', line: { x0: 480.5, x1: 555.4, y: 296.8 }, note: 'de (R) = distR × de% (nm)' },
    { id: 'distLR', page: 1, kind: 'input', storeKey: 'distLR', line: { x0: 147.5, x1: 195.1, y: 270.82 }, noUnit: true, note: 'Distance Left/Right — jarak L–R (input; kosong = estimasi ws1.LR)' },
    { id: 'de', page: 1, kind: 'computed', storeKey: 'de', line: { x0: 422.5, x1: 571.6, y: 270.82 }, note: 'De = [de(L)+de(R)+Distance L/R]/2 (nm)' },
    // ---- FIX ERRORS ----
    { id: 'xErr', page: 1, kind: 'input', storeKey: 'xErr', line: { x0: 309.3, x1: 409.6, y: 227.2 }, note: 'Distress craft error x (nm, Table J-1/J-2) — onXChange (klik rujukan di UI klasik)' },
    { id: 'yErr', page: 1, kind: 'input', storeKey: 'yErr', line: { x0: 309.3, x1: 409.6, y: 203.74 }, note: 'Search craft error y (nm, Table J-1/J-2) — onYChange' },
    // ---- TOTAL ERROR (E) ----
    { id: 'eVal', page: 1, kind: 'computed', storeKey: 'eVal', line: { x0: 300.3, x1: 571.6, y: 162.46 }, note: 'Total probable error E = √(De²+x²+y²) (nm)' },
    // ---- SEARCH AREA ----
    { id: 'rExact', page: 1, kind: 'computed', storeKey: 'rExact', line: { x0: 246.3, x1: 343.6, y: 101.74 }, note: 'Search radius (E × fs) (nm)' },
    { id: 'rRound', page: 1, kind: 'computed', storeKey: 'rRound', line: { x0: 246.3, x1: 343.6, y: 78.22 }, note: 'Search radius rounded up to whole figure (nm)' },
    { id: 'ao', page: 1, kind: 'computed', storeKey: 'ao', line: { x0: 246.3, x1: 343.6, y: 54.7 }, note: 'Search area Ao = (2R)² (nm²) — diteruskan ke WS2/WS8/Alokasi' },
  ],
  /**
   * Circle "Safety factor (circle) (fs)" — opsi TERCETAK K-2:
   * 1.1 / 1.6 / 2.0 / 2.3 / 2.5. Mesin hitung WS1 app (WS1_FS_OPTIONS,
   * src/methods/aussar/calculations.ts:738) = [1.1, 1.6, 2.0, 2.3, 2.5] —
   * COCOK dengan tercetak, jadi lingkaran digambar untuk fs terpilih apa adanya.
   * (Ketidakcocokan 1.8/2.6 yang disebut tugas §6.6 ternyata milik WS4/K-5 —
   * dilaporkan pada kalibrasi WS4.)
   */
  circles: [
    { id: 'fs-1.1', page: 1, option: '1.1', source: { kind: 'decision', storeKey: 'fs' }, box: { x0: 256.4, x1: 269.9, y0: 132.5, y1: 145 }, note: 'fs tercetak 1.1' },
    { id: 'fs-1.6', page: 1, option: '1.6', source: { kind: 'decision', storeKey: 'fs' }, box: { x0: 293.5, x1: 307.0, y0: 132.5, y1: 145 }, note: 'fs tercetak 1.6' },
    { id: 'fs-2.0', page: 1, option: '2.0', source: { kind: 'decision', storeKey: 'fs' }, box: { x0: 330.6, x1: 344.1, y0: 132.5, y1: 145 }, note: 'fs tercetak 2.0' },
    { id: 'fs-2.3', page: 1, option: '2.3', source: { kind: 'decision', storeKey: 'fs' }, box: { x0: 367.7, x1: 381.2, y0: 132.5, y1: 145 }, note: 'fs tercetak 2.3' },
    { id: 'fs-2.5', page: 1, option: '2.5', source: { kind: 'decision', storeKey: 'fs' }, box: { x0: 405.4, x1: 418.9, y0: 132.5, y1: 145 }, note: 'fs tercetak 2.5' },
  ],
} as const satisfies AusSarFormDef;

/**
 * Resolver universal AusSAR — nilai sudah diformat adapter (toFixed PERSIS
 * UI klasik); resolver hanya membaca snapshot. Dipakai bersama semua form
 * AusSAR (satu kontrak, sumber kebenaran = builder adapter per worksheet).
 */
export const resolveAusSarFieldValue: AusSarFormResolver = (field: AusSarFormField, ctx) =>
  lookupSnapshot(ctx.store, field.storeKey ?? field.id);
