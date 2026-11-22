/**
 * BUKTI BATCH 6 — penyiapan peta awal App. M (M-1/M-4/M-7/M-8 + Table
 * M-1/M-2 + Figure M-13 M-21).
 *
 * Menjalankan engine AKTUAL (computeIamsarMapPrep, buildLineDatumMap,
 * resolver mpm, buildIamsarResults) pada skenario demo — nilai contoh
 * instruktur, bukan kasus nyata — lalu menulis hasil JSON ke
 * download/bukti-batch6/demo-mapprep.json.
 *
 * Jalankan: bun scripts/batch6Evidence.ts
 */
import { computeIamsarMapPrep } from '../src/methods/iamsar/engine/mapPrepM';
import { buildLineDatumMap } from '../src/methods/iamsar/engine/crossSectionsM21';
import { computeIamsarProbMapChain } from '../src/methods/iamsar/engine/probMapChain';
import { resolveMpmFieldValue } from '../src/methods/iamsar/forms/mpmResolvers';
import {
  IAMSAR_MPM_LINE_FORM,
  IAMSAR_MPM_POINT_FORM,
  IAMSAR_MPM_AREA_UNIFORM_FORM,
} from '../src/methods/iamsar/forms/mpm';
import { buildIamsarResults, formStoreFromValues } from '../src/lib/sar/iamsarFormState';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT_DIR = '/home/z/my-project/download/bukti-batch6';
mkdirSync(OUT_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Skenario demo: E = 2.5 NM (dari Datum H.2 pada kasus nyata), area
// disesuaikan dari EA 14.a/14.b — width 15 NM, length 30 NM.
// ---------------------------------------------------------------------------
const eNm = 2.5;
const widthNm = 15;
const lengthNm = 30;

const point = computeIamsarMapPrep({ eNm, widthNm });
const line = computeIamsarMapPrep({ eNm, widthNm, lengthNm, divisions: 8 });
const pointChoice = computeIamsarMapPrep({ eNm: 2.0, widthNm: 4, letterChoice: 'D' });
const areaU = computeIamsarMapPrep({ eNm, widthNm, areaCells: 8 });
const lineMap = buildLineDatumMap('C', 8)!;

// ---------------------------------------------------------------------------
// Resolver — nilai efektif per field (identik layar & ekspor) untuk M-1,
// M-4, M-7 pada store demo (pilihan huruf default; overrides kosong).
// ---------------------------------------------------------------------------
const store = formStoreFromValues({
  'mpm.point.check8': '✓',
  'mpm.point.check9': '✓',
  'mpm.line.divisions': '8',
  'mpm.areaU.cells': '8',
});
const results = { ...buildIamsarResults(store) };
(results as { mpm: typeof point }).mpm = point;
const resolveForm = (form: { fields: ReadonlyArray<{ id: string }> }, id: string) =>
  resolveMpmFieldValue(
    form.fields.find((f) => f.id === id) as Parameters<typeof resolveMpmFieldValue>[0],
    { store, results: results as Parameters<typeof resolveMpmFieldValue>[1]['results'] },
  );

const m1Readout: Record<string, string> = {};
for (const f of IAMSAR_MPM_POINT_FORM.fields) {
  if (f.kind !== 'unbound') m1Readout[f.id] = resolveForm(IAMSAR_MPM_POINT_FORM, f.id);
}
const m4Readout: Record<string, string> = {};
for (const f of IAMSAR_MPM_LINE_FORM.fields) {
  if (f.kind !== 'unbound') m4Readout[f.id] = resolveForm(IAMSAR_MPM_LINE_FORM, f.id);
}
const m7Readout: Record<string, string> = {};
for (const f of IAMSAR_MPM_AREA_UNIFORM_FORM.fields) {
  m7Readout[f.id] = resolveForm(IAMSAR_MPM_AREA_UNIFORM_FORM, f.id);
}

// ---------------------------------------------------------------------------
// Jembatan Batch 5: peta garis C ÷ 8 dijalankan pada engine peta standar.
// ---------------------------------------------------------------------------
const gridChain = computeIamsarProbMapChain({
  grid: {
    letter: lineMap.letter,
    size: lineMap.strips,
    figure: 'M-13',
    printedLabel: 'M-21',
    printedTotalPct: lineMap.printedTotalPct,
    cells: lineMap.cells.map((c) => ({ r: c.r, c: c.c, pct: c.pct })),
  },
  podByDay: [[null, null, null, null, null]],
  pocNewByDay: [null],
  assigns: lineMap.cells.map(() => null),
  fracs: lineMap.cells.map(() => null),
});

const evidence = {
  batch: 'R2-B6 — penyiapan peta awal App. M (Vol II 2022)',
  generatedAt: new Date().toISOString(),
  sumber: {
    worksheets: {
      'M-1': 'hlm fisik 419 — single point datums',
      'M-4': 'hlm 422 — line datums',
      'M-7': 'hlm 425 — area uniform instructions (2 isian)',
      'M-8': 'hlm 426 — area generalized instructions (0 isian — POC per sel manual)',
      'M-9': 'hlm 427 — Grid finder Table M-1 (23 baris verbatim)',
      'M-10': 'hlm 428 — Table M-2 cell widths (10 huruf verbatim)',
      'M-21': 'hlm 439 — Figure M-13 probability cross-sections (A–J verbatim)',
    },
    verifikasi: [
      'Garis isian diekstrak dari path vektor halaman asli (scripts/batch6_calib.py, PyMuPDF, y-naik pt).',
      'Table M-1/M-2 + Figure M-13 = word boxes tercetak (VERIFIED print).',
      'Cross-section C = [1.7, 22.3, 52.0, 22.3, 1.7] PERSIS Figure M-1 (hlm 424) — validasi silang.',
      'Nilai teratas F (0.4%) tidak ada di lapisan teks PDF — diverifikasi VISUAL dari render crop halaman asli.',
      'Semua section Figure M-13 simetris (palindrome); Σ tercetak 99.9–100.1% TERCATAT tanpa penormalan.',
    ],
  },
  demo: {
    catatan: 'Nilai contoh instruktur — E dari Datum H.2; width/length dari EA 14.a/14.b.',
    input: { eNm, widthNm, lengthNm, divisions: 8 },
    point: {
      raNm: point.raNm,
      fsa: point.fsa,
      nearestRow: point.nearest,
      letter: point.letter,
      letterAlternatives: point.letterAlternatives,
      cellWidthFactor: point.cellWidthFactor,
      cellWidthNm: point.cellWidthNm,
      mapSize: point.mapSize,
      scale: `${point.scaleLeft} = ${point.scaleRightNm} NM`,
    },
    pointChoiceD_fsa1: {
      input: { eNm: 2.0, widthNm: 4 },
      fsa: pointChoice.fsa,
      letter: pointChoice.letter,
      cellWidthNm: pointChoice.cellWidthNm,
      mapSize: pointChoice.mapSize,
    },
    line: {
      divisions: line.divisions,
      cellLengthNm: line.cellLengthNm,
      letter: line.letter,
      cellWidthNm: line.cellWidthNm,
    },
    areaUniform: {
      cells: areaU.areaCellCount,
      cellPocPct: areaU.areaCellPocPct,
    },
    resolverReadout: {
      'M-1 (hlm 419)': m1Readout,
      'M-4 (hlm 422)': m4Readout,
      'M-7 (hlm 425)': m7Readout,
    },
    lineDatumMap: {
      letter: lineMap.letter,
      strips: lineMap.strips,
      divisions: lineMap.divisions,
      stripPct: lineMap.stripPct,
      printedTotalPct: lineMap.printedTotalPct,
      cellCount: lineMap.cells.length,
      firstRowPct: lineMap.cells.slice(0, lineMap.strips).map((c) => c.pct),
      engineBatch5: {
        kompatibel: gridChain.valid,
        sumInitial: gridChain.sumInitial,
        unchangedCells: gridChain.days[0]?.unchangedCells,
        catatan: 'POC tetap tanpa penugasan sub-area — baris 13 L-28 siap dipakai bila sel ditugaskan.',
      },
    },
  },
  storeWiring: {
    catatan: 'buildIamsarResults membaca mpm.line.divisions / mpm.letter / mpm.areaU.cells → results.mpm.',
    check: (() => {
      const r = buildIamsarResults(
        formStoreFromValues({ 'mpm.line.divisions': '8', 'mpm.areaU.cells': '8', 'mpm.letter': 'D' }),
      );
      return {
        mpmNotNull: r.mpm !== null,
        divisions: r.mpm?.divisions ?? null,
        areaCellPocPct: r.mpm?.areaCellPocPct ?? null,
        eNmNullTanpaDatum: r.mpm?.eNm === null,
      };
    })(),
  },
};

writeFileSync(`${OUT_DIR}/demo-mapprep.json`, `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`OK → ${OUT_DIR}/demo-mapprep.json`);
console.log(JSON.stringify(evidence.demo.point, null, 2));
console.log(JSON.stringify(evidence.demo.resolverReadout, null, 2));
