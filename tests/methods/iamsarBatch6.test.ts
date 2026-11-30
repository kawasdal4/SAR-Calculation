/**
 * BATCH 6 — penyiapan peta awal Appendix M (Vol II 2022): worksheet M-1
 * (titik, hlm 419), M-4 (garis, hlm 422), M-7 (area uniform, hlm 425),
 * M-8 (area generalized, hlm 426, tanpa isian) + Grid finder Table M-1
 * (M-9, hlm 427) + cell widths Table M-2 (M-10, hlm 428) + probability
 * cross-sections Figure M-13 (M-21, hlm 439).
 *
 * Kontrak yang dikunci (golden python scripts/batch6_golden.py):
 *  1. Registry: 4 form M di IAMSAR_FORM_REGISTRY + urutan
 *     IAMSAR_MAP_PREP_CHAIN (419, 422, 425, 426); M-1/M-4 18 field
 *     (7 header unbound + 9 computed + 2 input check), M-7 2 field,
 *     M-8 0 field (kalibrasi batch6_calib.py: TIDAK ada garis isian).
 *  2. Table M-1 verbatim 23 baris; nearest lookup epsilon 1e-9 — fsa 0.55
 *     (persis di tengah 0.50/0.60) → baris 0.50 (J), bukan pemenang float
 *     tipis 0.60; default huruf pertama; pilihan operator divalidasi.
 *  3. Table M-2 verbatim 10 huruf (0.86/0.55/0.67 tercetak dipakai apa
 *     adanya); konsistensi |faktor − 6/size| ≤ 0.005 (pembulatan cetak).
 *  4. computeIamsarMapPrep: Ra = width/2, fsa = Ra/E, cell width = faktor
 *     tercetak × E, skala tetap "2 cm = E NM", cell length = length/
 *     divisions (integer ≥ 1); E/width invalid → defect + null (tanpa
 *     karangan); defek M-7 terpisah (tidak menurunkan valid M-1/M-4).
 *  5. Figure M-13 verbatim A–J (semua palindrome, Σ tercetak 99.9–100.1%
 *     TERCATAT tanpa penormalan); C = Figure M-1 persis; F[0] = 0.4%
 *     (verifikasi visual — nilai ini tidak ada di lapisan teks PDF).
 *  6. buildLineDatumMap: sel r×c baris-major, POC = strip/divisions
 *     presisi penuh; kompatibel IamsarProbMapGridLike → dijalankan engine
 *     peta Batch 5 (computeIamsarProbMapChain) tanpa penugasan → POC tetap.
 *  7. Resolver mpm: kunci computed dinamespaced per halaman form
 *     (mpm.point.* / mpm.line.* / mpm.areaU.*) — override satu form tidak
 *     bocor ke form lain; precedensi override tercatat > engine.
 *  8. Store: buildIamsarResults membaca mpm.line.divisions, mpm.letter,
 *     mpm.areaU.cells → results.mpm; staleness per form (mpm.letter
 *     membuat M-1 DAN M-4 stale; kunci check hanya form sendiri).
 */
import { describe, expect, test } from 'bun:test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import {
  IAMSAR_CELL_WIDTHS_M2,
  IAMSAR_GRID_FINDER_M1,
  computeIamsarMapPrep,
  iamsarCellWidthFactor,
  iamsarGridFinderNearest,
} from '../../src/methods/iamsar/engine/mapPrepM';
import {
  IAMSAR_CROSS_SECTIONS_M21,
  buildLineDatumMap,
  iamsarCrossSection,
} from '../../src/methods/iamsar/engine/crossSectionsM21';
import { computeIamsarProbMapChain } from '../../src/methods/iamsar/engine/probMapChain';
import {
  IAMSAR_MPM_AREA_GENERALIZED_FORM,
  IAMSAR_MPM_AREA_UNIFORM_FORM,
  IAMSAR_MPM_LINE_FORM,
  IAMSAR_MPM_POINT_FORM,
} from '../../src/methods/iamsar/forms/mpm';
import { resolveMpmFieldValue } from '../../src/methods/iamsar/forms/mpmResolvers';
import { IAMSAR_FORM_REGISTRY, IAMSAR_MAP_PREP_CHAIN } from '../../src/methods/iamsar/forms/registry';
import { computeOverlayItems } from '../../src/methods/iamsar/forms/overlay';
import { overlayFormItems } from '../../src/methods/iamsar/forms/exportDatumWorksheet';
import type { IamsarFormStore } from '../../src/lib/sar/iamsarFormState';
import {
  addOverride,
  approveIamsarFormSnapshot,
  buildIamsarResults,
  defaultIamsarFormStore,
  formStoreFromValues,
  iamsarFormStaleness,
  resultsWithDatum,
} from '../../src/lib/sar/iamsarFormState';

// ============================================================================
// 1. Registry & kalibrasi
// ============================================================================

describe('B6 — registry form asli App. M', () => {
  test('4 form terdaftar + urutan chain 419/422/425/426', () => {
    for (const id of IAMSAR_MAP_PREP_CHAIN) {
      expect(IAMSAR_FORM_REGISTRY[id]).toBeDefined();
    }
    expect(IAMSAR_MAP_PREP_CHAIN).toEqual([
      'iamsar-mpm-point',
      'iamsar-mpm-line',
      'iamsar-mpm-area-uniform',
      'iamsar-mpm-area-generalized',
    ]);
    expect(IAMSAR_MPM_POINT_FORM.pages).toEqual([419]);
    expect(IAMSAR_MPM_LINE_FORM.pages).toEqual([422]);
    expect(IAMSAR_MPM_AREA_UNIFORM_FORM.pages).toEqual([425]);
    expect(IAMSAR_MPM_AREA_GENERALIZED_FORM.pages).toEqual([426]);
    expect(IAMSAR_MPM_POINT_FORM.printedPageLabels).toEqual({ 419: 'M-1' });
    expect(IAMSAR_MPM_LINE_FORM.printedPageLabels).toEqual({ 422: 'M-4' });
    // MediaBox sumber — satu dokumen dengan App. K/L (l28).
    expect(IAMSAR_MPM_POINT_FORM.pageSize).toEqual({ w: 651.968, h: 898.583 });
  });

  test('M-1: 18 field (header datum 3 computed readback A.3 + 9 computed + 6 input: 4 header id.* + 2 check)', () => {
    const kinds = { unbound: 0, computed: 0, input: 0 } as Record<string, number>;
    for (const f of IAMSAR_MPM_POINT_FORM.fields) kinds[f.kind] += 1;
    // Header datum h-lat/h-lng/h-time kini COMPUTED — readback titik datum
    // worksheet Datum A.3/G.1 (permintaan operator; sebelumnya unbound).
    expect(kinds).toEqual({ unbound: 0, computed: 12, input: 6 });
    expect(IAMSAR_MPM_POINT_FORM.fields.length).toBe(18);
    // Datum lat/lng/time header = computed readback Datum A.3.
    expect(IAMSAR_MPM_POINT_FORM.fields.filter((f) => f.id === 'h-lat' || f.id === 'h-lng' || f.id === 'h-time').map((f) => f.kind)).toEqual([
      'computed', 'computed', 'computed',
    ]);
    // Identitas kasus TERIKAT kunci id.* bersama (permintaan operator —
    // case title/planner/date/search object ikut worksheet ber-header lain).
    expect(IAMSAR_MPM_POINT_FORM.fields.filter((f) => f.id.startsWith('h-') && f.kind === 'input').map((f) => f.storeKey)).toEqual([
      'id.caseTitle', 'id.planner', 'id.date', 'id.searchObject',
    ]);
    // Baris 7 = dua kotak kiri/kanan "=" tercetak.
    const l7 = IAMSAR_MPM_POINT_FORM.fields.filter((f) => f.id.startsWith('7-scale'));
    expect(l7.length).toBe(2);
    expect(l7.map((f) => f.line.x0).sort((a, b) => a - b)).toEqual([374.21, 479.21]);
    // Kalibrasi garis isian (batch6_calib.py) — spot check.
    const e1 = IAMSAR_MPM_POINT_FORM.fields.find((f) => f.id === '1-e')!;
    expect(e1.line).toEqual({ x0: 479.21, x1: 549.21, y: 593.2 });
    const c9 = IAMSAR_MPM_POINT_FORM.fields.find((f) => f.id === '9-check')!;
    expect(c9.kind === 'input' && c9.storeKey).toBe('mpm.point.check9');
  });

  test('M-4: 18 field; baris 2 = Length+Width terpisah; divisions input', () => {
    expect(IAMSAR_MPM_LINE_FORM.fields.length).toBe(18);
    const len = IAMSAR_MPM_LINE_FORM.fields.find((f) => f.id === '2-length')!;
    expect(len.line).toEqual({ x0: 370.99, x1: 410.87, y: 606.72 });
    expect(len.noUnit).toBe(true);
    const div = IAMSAR_MPM_LINE_FORM.fields.find((f) => f.id === '7-div')!;
    expect(div.kind === 'input' && div.storeKey).toBe('mpm.line.divisions');
    expect(div.line).toEqual({ x0: 450.87, x1: 520.87, y: 469.22 });
    const cellL = IAMSAR_MPM_LINE_FORM.fields.find((f) => f.id === '8-cellL')!;
    expect(cellL.kind).toBe('computed');
  });

  test('M-7: 2 field (cells input + POC computed); M-8: 0 field', () => {
    expect(IAMSAR_MPM_AREA_UNIFORM_FORM.fields.length).toBe(2);
    const cells = IAMSAR_MPM_AREA_UNIFORM_FORM.fields.find((f) => f.id === '2-cells')!;
    expect(cells.kind === 'input' && cells.storeKey).toBe('mpm.areaU.cells');
    expect(cells.line).toEqual({ x0: 501.08, x1: 566.21, y: 553.39 });
    // M-8 = instruksi murni — TIDAK ada garis isian tercetak (terverifikasi
    // kalibrasi); form tetap terdaftar agar halaman asli bisa dilihat/ekspor.
    expect(IAMSAR_MPM_AREA_GENERALIZED_FORM.fields).toEqual([]);
    expect(resolveMpmFieldValue(
      { id: 'x', page: 426, kind: 'unbound', line: { x0: 0, x1: 0, y: 0 }, note: '' },
      { store: defaultIamsarFormStore(), results: resultsWithDatum(null) },
    )).toBe('');
  });
});

// ============================================================================
// 2. Table M-1 (M-9) — grid finder
// ============================================================================

describe('B6 — Table M-1 (M-9) grid finder', () => {
  test('23 baris verbatim (termasuk 3.00 "All")', () => {
    expect(IAMSAR_GRID_FINDER_M1.length).toBe(23);
    expect(IAMSAR_GRID_FINDER_M1[0]).toEqual({ fsa: 0.27, letters: ['I'], widths: [11] });
    expect(IAMSAR_GRID_FINDER_M1[4]).toEqual({ fsa: 0.6, letters: ['H', 'C'], widths: [10, 5] });
    expect(IAMSAR_GRID_FINDER_M1[7]).toEqual({ fsa: 1.0, letters: ['J', 'G', 'D', 'A'], widths: [12, 9, 6, 3] });
    expect(IAMSAR_GRID_FINDER_M1[11]).toEqual({ fsa: 1.5, letters: ['J', 'F', 'B'], widths: [12, 8, 4] });
    const all = IAMSAR_GRID_FINDER_M1[22];
    expect(all.fsa).toBe(3.0);
    expect(all.letters).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']);
    expect(all.widths).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  test('nearest lookup — golden + epsilon seri desimal (fsa 0.55 → 0.50)', () => {
    expect(iamsarGridFinderNearest(0.56)?.row.fsa).toBe(0.6);
    expect(iamsarGridFinderNearest(0.56)?.row.letters).toEqual(['H', 'C']);
    // Seri desimal — float murni memilih 0.60 tipis; epsilon menjaga 0.50.
    const tie = iamsarGridFinderNearest(0.55)!;
    expect(tie.row.fsa).toBe(0.5);
    expect(tie.index).toBe(3);
    expect(tie.row.letters).toEqual(['J']);
    expect(iamsarGridFinderNearest(1.0)?.index).toBe(7);
    expect(iamsarGridFinderNearest(3.5)?.row.fsa).toBe(3.0);
    expect(iamsarGridFinderNearest(0.1)?.row.fsa).toBe(0.27);
    expect(iamsarGridFinderNearest(Number.NaN)).toBeNull();
    expect(iamsarGridFinderNearest(-1)).toBeNull();
  });
});

// ============================================================================
// 3. Table M-2 (M-10) — cell widths
// ============================================================================

describe('B6 — Table M-2 (M-10) cell widths', () => {
  test('10 huruf verbatim; faktor tercetak dipakai apa adanya', () => {
    expect(IAMSAR_CELL_WIDTHS_M2.map((r) => r.letter)).toEqual([... 'ABCDEFGHIJ']);
    expect(IAMSAR_CELL_WIDTHS_M2.map((r) => r.factor)).toEqual([
      2.0, 1.5, 1.2, 1.0, 0.86, 0.75, 0.67, 0.6, 0.55, 0.5,
    ]);
    expect(iamsarCellWidthFactor('E')).toBe(0.86);
    expect(iamsarCellWidthFactor('I')).toBe(0.55);
    expect(iamsarCellWidthFactor('Z')).toBeNull();
  });

  test('konsistensi |faktor tercetak − 6/size| ≤ 0.005 (pembulatan cetak)', () => {
    for (const row of IAMSAR_CELL_WIDTHS_M2) {
      const size = iamsarCrossSection(row.letter)!.size;
      expect(Math.abs(row.factor - 6 / size)).toBeLessThanOrEqual(0.005);
    }
  });
});

// ============================================================================
// 4. computeIamsarMapPrep — M-1/M-4
// ============================================================================

describe('B6 — engine penyiapan peta (M-1/M-4) golden', () => {
  test('titik: E=2.5 W=15 → fsa 3.0 → baris 3.00 → A, cell width 5.0 NM', () => {
    const r = computeIamsarMapPrep({ eNm: 2.5, widthNm: 15 });
    expect(r.valid).toBe(true);
    expect(r.defects).toEqual([]);
    expect(r.raNm).toBe(7.5);
    expect(r.fsa).toBe(3.0);
    expect(r.nearest?.fsa).toBe(3.0);
    expect(r.letter).toBe('A');
    expect(r.letterAlternatives).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']);
    expect(r.cellWidthFactor).toBe(2.0);
    expect(r.cellWidthNm).toBe(5.0);
    expect(r.mapSize).toBe(3);
    expect(r.scaleLeft).toBe('2 cm');
    expect(r.scaleRightNm).toBe(2.5);
  });

  test('pilihan operator D pada baris 1.00 → cell width 2.0 NM, size 6', () => {
    const r = computeIamsarMapPrep({ eNm: 2.0, widthNm: 4, letterChoice: 'D' });
    expect(r.fsa).toBe(1.0);
    expect(r.letter).toBe('D');
    expect(r.cellWidthNm).toBe(2.0);
    expect(r.mapSize).toBe(6);
  });

  test('fsa 1.2 → H; cell width 0.6×E; alternatif tunggal', () => {
    const r = computeIamsarMapPrep({ eNm: 1.0, widthNm: 2.4 });
    expect(r.fsa).toBe(1.2);
    expect(r.letter).toBe('H');
    expect(r.cellWidthNm).toBe(0.6);
    expect(r.mapSize).toBe(10);
  });

  test('garis: length 30 / divisions 8 → cell length 3.75 NM', () => {
    const r = computeIamsarMapPrep({ eNm: 2.5, widthNm: 15, lengthNm: 30, divisions: 8 });
    expect(r.divisions).toBe(8);
    expect(r.cellLengthNm).toBe(3.75);
    const bad = computeIamsarMapPrep({ eNm: 2.5, widthNm: 15, lengthNm: 30, divisions: 2.5 });
    expect(bad.divisions).toBeNull();
    expect(bad.cellLengthNm).toBeNull();
    expect(bad.defects.some((d) => d.includes('integer ≥ 1'))).toBe(true);
    const zero = computeIamsarMapPrep({ eNm: 2.5, widthNm: 15, lengthNm: 30, divisions: 0 });
    expect(zero.defects.some((d) => d.includes('integer ≥ 1'))).toBe(true);
  });

  test('penolakan jujur: E/width invalid → defect + valid false (tanpa karangan)', () => {
    const eZero = computeIamsarMapPrep({ eNm: 0, widthNm: 15 });
    expect(eZero.valid).toBe(false);
    expect(eZero.eNm).toBeNull();
    expect(eZero.defects.some((d) => d.includes('E (baris 1)'))).toBe(true);
    const wNeg = computeIamsarMapPrep({ eNm: 2.5, widthNm: -3 });
    expect(wNeg.valid).toBe(false);
    expect(wNeg.defects.some((d) => d.includes('baris 2'))).toBe(true);
    const empty = computeIamsarMapPrep({ eNm: null, widthNm: null });
    expect(empty.valid).toBe(false);
    expect(empty.raNm).toBeNull();
    expect(empty.fsa).toBeNull();
    expect(empty.nearest).toBeNull();
    expect(empty.letter).toBeNull();
    expect(empty.defects).toEqual([]);
    // Pilihan huruf di luar alternatif baris → defect + fallback huruf pertama.
    const badChoice = computeIamsarMapPrep({ eNm: 2.0, widthNm: 4, letterChoice: 'Z' });
    expect(badChoice.letter).toBe('J');
    expect(badChoice.defects.some((d) => d.includes('Z'))).toBe(true);
    // Defek M-7 TIDAK menurunkan valid M-1/M-4 (terpisah).
    const areaBad = computeIamsarMapPrep({ eNm: 2.5, widthNm: 15, areaCells: 0 });
    expect(areaBad.valid).toBe(true);
    expect(areaBad.areaCellDefect).toContain('integer ≥ 1');
    expect(areaBad.areaCellPocPct).toBeNull();
  });
});

// ============================================================================
// 5. Figure M-13 (M-21) — cross-sections
// ============================================================================

describe('B6 — Figure M-13 (M-21) cross-sections line datum', () => {
  test('10 section A–J verbatim; ukuran 3..12; Σ tercetak TERCATAT', () => {
    expect(IAMSAR_CROSS_SECTIONS_M21.length).toBe(10);
    expect(IAMSAR_CROSS_SECTIONS_M21.map((s) => s.size)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(IAMSAR_CROSS_SECTIONS_M21.map((s) => s.printedTotalPct)).toEqual([
      99.9, 100.0, 100.0, 100.0, 100.0, 100.0, 100.1, 99.9, 100.0, 99.9,
    ]);
    for (const s of IAMSAR_CROSS_SECTIONS_M21) {
      expect(s.pct.length).toBe(s.size);
      // Semua section simetris (palindrome) — verbatim cetakan.
      expect(s.pct).toEqual([...s.pct].reverse());
    }
    expect(iamsarCrossSection('C')!.page).toBe(439);
    expect(iamsarCrossSection('Z')).toBeNull();
  });

  test('validasi silang: C = Figure M-1 (hlm 424) persis; F[0] = 0.4% (visual)', () => {
    expect(iamsarCrossSection('C')!.pct).toEqual([1.7, 22.3, 52.0, 22.3, 1.7]);
    // Nilai teratas F tidak ada di lapisan teks PDF — diverifikasi visual
    // (render crop kotak sel; lihat header file).
    expect(iamsarCrossSection('F')!.pct[0]).toBe(0.4);
    expect(iamsarCrossSection('F')!.printedTotalPct).toBe(100.0);
  });
});

// ============================================================================
// 6. buildLineDatumMap — sel r×c kompatibel engine peta Batch 5
// ============================================================================

describe('B6 — peta garis (strip ÷ divisions) + kompatibilitas B5', () => {
  test('C ÷ 8: 40 sel baris-major; baris 1 golden; Σ sel = Σ strip', () => {
    const map = buildLineDatumMap('C', 8)!;
    expect(map.strips).toBe(5);
    expect(map.divisions).toBe(8);
    expect(map.cells.length).toBe(40);
    // POC per sel = strip/divisions presisi penuh (tanpa pembulatan).
    expect(map.cells.slice(0, 5).map((c) => c.pct)).toEqual([0.2125, 2.7875, 6.5, 2.7875, 0.2125]);
    expect(map.cells[0]).toEqual({ r: 0, c: 0, pct: 0.2125 });
    expect(map.cells[5]).toEqual({ r: 1, c: 0, pct: 0.2125 });
    const total = map.cells.reduce((a, c) => a + c.pct, 0);
    expect(Math.abs(total - map.printedTotalPct)).toBeLessThanOrEqual(1e-9);
    // Tampilan 2 desimal (golden python).
    expect(map.cells.slice(0, 5).map((c) => c.pct.toFixed(2))).toEqual(['0.21', '2.79', '6.50', '2.79', '0.21']);
    expect(buildLineDatumMap('C', 0)).toBeNull();
    expect(buildLineDatumMap('C', 2.5)).toBeNull();
    expect(buildLineDatumMap('Z', 8)).toBeNull();
  });

  test('dipakai engine peta Batch 5 (IamsarProbMapGridLike) — POC tetap tanpa penugasan', () => {
    const map = buildLineDatumMap('C', 8)!;
    const lineGrid = {
      letter: map.letter,
      size: map.strips,
      figure: 'M-13',
      printedLabel: 'M-21',
      printedTotalPct: map.printedTotalPct,
      cells: map.cells.map((c) => ({ r: c.r, c: c.c, pct: c.pct })),
    };
    // Tanpa POD → semua sel unchanged, valid.
    const result = computeIamsarProbMapChain({
      grid: lineGrid,
      podByDay: [[null, null, null, null, null]],
      pocNewByDay: [null],
      assigns: map.cells.map(() => null),
      fracs: map.cells.map(() => null),
    });
    expect(result.valid).toBe(true);
    expect(result.sumInitial).toBe(1.0);
    // Tidak ada sel ditugaskan → POC tetap (unchanged) — pola Batch 5.
    expect(result.days[0].unchangedCells).toBe(40);
    expect(result.days[0].updatedCells).toBe(0);
    expect(result.cells.every((c) => c.values[0] === c.initial)).toBe(true);
    // POD aktif tanpa penugasan sel → defect tercatat (kejujuran Batch 5).
    const searched = computeIamsarProbMapChain({
      grid: lineGrid,
      podByDay: [[0.5, 0.4, null, null, null]],
      pocNewByDay: [null],
      assigns: map.cells.map(() => null),
      fracs: map.cells.map(() => null),
    });
    expect(searched.valid).toBe(false);
    expect(searched.defects.some((d) => d.includes('tidak ada sel ditugaskan'))).toBe(true);
    expect(searched.days[0].columnsWithoutCells).toEqual([1, 2]);
  });
});

// ============================================================================
// 7. M-7 area uniform + resolver + overlay/ekspor
// ============================================================================

const mpmResults = (
  input: Parameters<typeof computeIamsarMapPrep>[0],
): ReturnType<typeof resultsWithDatum> => ({
  ...resultsWithDatum(null),
  mpm: computeIamsarMapPrep(input),
});

describe('B6 — M-7 area uniform + resolver overlay', () => {
  test('cells 8 → Cell POC 12.50%; 3 → 33.33%; defect terpisah', () => {
    expect(computeIamsarMapPrep({ eNm: null, widthNm: null, areaCells: 8 }).areaCellPocPct).toBe(12.5);
    const r3 = computeIamsarMapPrep({ eNm: null, widthNm: null, areaCells: 3 });
    expect(r3.areaCellPocPct).toBe(100 / 3);
    expect(r3.areaCellPocPct!.toFixed(2)).toBe('33.33');
    expect(r3.valid).toBe(false); // E/width memang kosong — bukan karena M-7.
    expect(r3.areaCellDefect).toBeNull();
    const r0 = computeIamsarMapPrep({ eNm: null, widthNm: null, areaCells: 0 });
    expect(r0.areaCellDefect).toContain('integer ≥ 1');
    expect(r0.areaCellPocPct).toBeNull();
    expect(computeIamsarMapPrep({ eNm: null, widthNm: null }).areaCellDefect).toBeNull();
  });

  test('resolver: kunci per form (point/line/areaU) + input mentah', () => {
    const store = formStoreFromValues({
      'mpm.point.check8': '✓',
      'mpm.line.divisions': '8',
    });
    const results = mpmResults({ eNm: 2.0, widthNm: 4, lengthNm: 30, divisions: 8, letterChoice: 'D' });
    const f = (form: { fields: ReadonlyArray<{ id: string }> }, id: string) =>
      form.fields.find((x) => x.id === id)!;
    expect(resolveMpmFieldValue(f(IAMSAR_MPM_POINT_FORM, '8-check'), { store, results })).toBe('✓');
    expect(resolveMpmFieldValue(f(IAMSAR_MPM_POINT_FORM, '1-e'), { store, results })).toBe('2.00');
    expect(resolveMpmFieldValue(f(IAMSAR_MPM_POINT_FORM, '5-map'), { store, results })).toBe('D');
    expect(resolveMpmFieldValue(f(IAMSAR_MPM_POINT_FORM, '6-cw'), { store, results })).toBe('2.00');
    expect(resolveMpmFieldValue(f(IAMSAR_MPM_POINT_FORM, '4-fsa'), { store, results })).toBe('1.00');
    expect(resolveMpmFieldValue(f(IAMSAR_MPM_POINT_FORM, '7-scale-left'), { store, results })).toBe('2 cm');
    expect(resolveMpmFieldValue(f(IAMSAR_MPM_POINT_FORM, '7-scale-right'), { store, results })).toBe('2.00 NM');
    expect(resolveMpmFieldValue(f(IAMSAR_MPM_LINE_FORM, '2-length'), { store, results })).toBe('30.00');
    expect(resolveMpmFieldValue(f(IAMSAR_MPM_LINE_FORM, '8-cellL'), { store, results })).toBe('3.75');
    expect(resolveMpmFieldValue(f(IAMSAR_MPM_LINE_FORM, '7-div'), { store, results })).toBe('8');
    // E null → computed kosong (bukan nol karangan).
    const empty = mpmResults({ eNm: null, widthNm: null });
    expect(resolveMpmFieldValue(f(IAMSAR_MPM_POINT_FORM, '1-e'), { store, results: empty })).toBe('');
    expect(resolveMpmFieldValue(f(IAMSAR_MPM_POINT_FORM, '5-map'), { store, results: empty })).toBe('');
  });

  test('override tercatat > engine; tidak bocor antar form (namespaced halaman)', () => {
    let store: IamsarFormStore = formStoreFromValues({});
    const results = mpmResults({ eNm: 2.0, widthNm: 4, letterChoice: 'D' });
    const f5 = IAMSAR_MPM_POINT_FORM.fields.find((x) => x.id === '5-map')!;
    const f5line = IAMSAR_MPM_LINE_FORM.fields.find((x) => x.id === '5-map')!;
    // Override hanya di M-1 (mpm.point.5-map) — M-4 tetap engine.
    store = addOverride(store, { key: 'mpm.point.5-map', value: 'G', reason: 'tes B6' });
    expect(resolveMpmFieldValue(f5, { store, results })).toBe('G');
    expect(resolveMpmFieldValue(f5line, { store, results })).toBe('D');
    // M-7 POC override.
    const f3 = IAMSAR_MPM_AREA_UNIFORM_FORM.fields.find((x) => x.id === '3-poc')!;
    const resA = mpmResults({ eNm: null, widthNm: null, areaCells: 8 });
    expect(resolveMpmFieldValue(f3, { store, results: resA })).toBe('12.50%');
    store = addOverride(store, { key: 'mpm.areaU.3-poc', value: '12.00%', reason: 'tes B6' });
    expect(resolveMpmFieldValue(f3, { store, results: resA })).toBe('12.00%');
  });

  test('overlay M-1: 9 computed → item teks; tanpa peringatan kalibrasi', () => {
    const results = mpmResults({ eNm: 2.5, widthNm: 15 });
    const store = formStoreFromValues({ 'mpm.point.check8': '✓' });
    const out = computeOverlayItems(
      IAMSAR_MPM_POINT_FORM,
      store,
      results as never,
      IAMSAR_FORM_REGISTRY['iamsar-mpm-point'].resolve,
    );
    const texts = out.items.filter((it) => it.kind === 'text');
    // 9 computed + 1 input check8 terisi + h-date (derivasi identityHeader —
    // tanggal saat input MMDD) = 11 teks; unbound & id.* kosong tidak dirender.
    expect(texts.length).toBe(11);
    expect(texts.map((it) => (it.kind === 'text' ? it.text : '')).filter((t) => t === 'A').length).toBe(1);
    expect(out.items.every((it) => it.page === 419)).toBe(true);
    expect(out.warnings).toEqual([]);
  });

  test('ekspor overlayFormItems pada PDF sintetis — 11 teks tergambar', async () => {
    const src = await PDFDocument.create();
    src.addPage([651.968, 898.583]);
    await src.embedFont(StandardFonts.Helvetica);
    const results = mpmResults({ eNm: 2.5, widthNm: 15 });
    const store = formStoreFromValues({ 'mpm.point.check8': '✓' });
    const out = computeOverlayItems(
      IAMSAR_MPM_POINT_FORM,
      store,
      results as never,
      IAMSAR_FORM_REGISTRY['iamsar-mpm-point'].resolve,
    );
    const exp = await overlayFormItems(await src.save(), out.items, { 419: 0 });
    expect(exp.drawn).toBe(11);
    expect(exp.bytes.length).toBeGreaterThan(500);
    // M-8 tanpa field → 0 item, ekspor tetap sukses (halaman asli disalin).
    const outM8 = computeOverlayItems(
      IAMSAR_MPM_AREA_GENERALIZED_FORM,
      store,
      results as never,
      IAMSAR_FORM_REGISTRY['iamsar-mpm-area-generalized'].resolve,
    );
    expect(outM8.items).toEqual([]);
    const expM8 = await overlayFormItems(await src.save(), outM8.items, { 426: 0 });
    expect(expM8.drawn).toBe(0);
    expect(expM8.bytes.length).toBeGreaterThan(500);
  });
});

// ============================================================================
// 8. Store wiring & staleness
// ============================================================================

describe('B6 — store wiring & staleness', () => {
  test('buildIamsarResults membaca kunci mpm.* → results.mpm', () => {
    const results = buildIamsarResults(
      formStoreFromValues({
        'mpm.line.divisions': '8',
        'mpm.areaU.cells': '8',
        'mpm.letter': 'D',
      }),
    );
    expect(results.mpm).not.toBeNull();
    expect(results.mpm?.eNm).toBeNull(); // E hanya dari Datum H.2 — tanpa datum → null.
    expect(results.mpm?.valid).toBe(false);
    expect(results.mpm?.divisions).toBe(8);
    expect(results.mpm?.areaCellPocPct).toBe(12.5);
    expect(results.mpm?.letter).toBeNull(); // fsa null → huruf tidak dipilih.
    // Store kosong → mpm tetap objek dengan null (tanpa defect karangan).
    const empty = buildIamsarResults(defaultIamsarFormStore());
    expect(empty.mpm?.defects).toEqual([]);
    expect(empty.mpm?.areaCellDefect).toBeNull();
  });

  test('staleness: mpm.letter → M-1 DAN M-4 stale; check8 hanya M-1', () => {
    const base = defaultIamsarFormStore();
    let store = approveIamsarFormSnapshot(base, 'iamsar-mpm-point');
    store = approveIamsarFormSnapshot(store, 'iamsar-mpm-line');
    store = approveIamsarFormSnapshot(store, 'iamsar-mpm-area-uniform');
    expect(iamsarFormStaleness(store, 'iamsar-mpm-point')).toBe('snapshot');
    // Check8 — hanya proyeksi M-1.
    const afterCheck = { ...store, values: { ...store.values, 'mpm.point.check8': '✓' } };
    expect(iamsarFormStaleness(afterCheck, 'iamsar-mpm-point')).toBe('stale');
    expect(iamsarFormStaleness(afterCheck, 'iamsar-mpm-line')).toBe('snapshot');
    // Huruf alternatif — proyeksi bersama M-1/M-4.
    const afterLetter = { ...store, values: { ...store.values, 'mpm.letter': 'D' } };
    expect(iamsarFormStaleness(afterLetter, 'iamsar-mpm-point')).toBe('stale');
    expect(iamsarFormStaleness(afterLetter, 'iamsar-mpm-line')).toBe('stale');
    expect(iamsarFormStaleness(afterLetter, 'iamsar-mpm-area-uniform')).toBe('snapshot');
    // Cells M-7.
    const afterCells = { ...store, values: { ...store.values, 'mpm.areaU.cells': '8' } };
    expect(iamsarFormStaleness(afterCells, 'iamsar-mpm-area-uniform')).toBe('stale');
  });
});
