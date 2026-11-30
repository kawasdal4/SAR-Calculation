/**
 * BATCH 5 — peta probabilitas standar A–J per sel (baris 13 L-28 pada grid
 * Appendix M; registry forms/probMap.ts, Figure M-3..M-12 hlm 429–438).
 *
 * Kontrak yang dikunci (golden python scripts/batch5_golden.py):
 *  1. Registry: 10 grid standar A–J (3×3..12×12), Σ cetak TERCATAT
 *     (99.80–100.08% — pembulatan cetak, tanpa penormalan), geometri sel
 *     seragam y-naik, lookup iamsarProbMapGrid + penolakan bukan A–J.
 *  2. Engine per sel: POCnew = POCold × (1 − f × POD) sub-area yang
 *     mengandung sel; sel tanpa POD hari itu → POC tetap (`unchangedDays`);
 *     carry absolut antar hari (hari k = masukan hari k+1, tanpa
 *     redistribusi); Σ per hari vs POCt-new (tol 5e-3) → mapMismatch
 *     tercatat tanpa penimpaan; POD/penugasan/fraksi invalid → defect +
 *     null (tanpa nilai karangan).
 *  3. Kolom dicari tapi tidak ada sel ditugaskan → columnsWithoutCells +
 *     defect tercatat (tidak memblokir POSc level chain).
 *  4. Store: `ev.chain.map.*` terbaca buildIamsarResults → evGrid; staleness
 *     'iamsar-eval' mencakup kunci peta standar.
 *  5. Keputusan kalibrasi B5 terkunci: AWA intTo 187.18..227.00 (diperlebar
 *     ke gap cetak kosong), Zta facility c2 450.10..483.10, L-18 time →
 *     358.00 — 5 digit / 6 digit kini muat ≥ 8,5 pt floor.
 */
import { describe, expect, test } from 'bun:test';
import {
  computeIamsarProbMapChain,
  IAMSAR_PROB_MAP_TOL,
  type IamsarProbMapChainInput,
} from '../../src/methods/iamsar/engine/probMapChain';
import { IAMSAR_PROB_MAP_GRIDS, iamsarProbMapGrid } from '../../src/methods/iamsar/forms/probMap';
import {
  approveIamsarFormSnapshot,
  buildIamsarResults,
  defaultIamsarFormStore,
  iamsarFormStaleness,
} from '../../src/lib/sar/iamsarFormState';
import { IAMSAR_AWA_FORM } from '../../src/methods/iamsar/forms/awa';
import { IAMSAR_L1_FORM } from '../../src/methods/iamsar/forms/l1';
import { IAMSAR_L18_FORM } from '../../src/methods/iamsar/forms/l18';
import { fillMaxWidth, fitFillText, FILL_FONT_MIN } from '../../src/methods/iamsar/forms/styleGuide';

const close = (a: number | null | undefined, b: number, tol = 1e-9) =>
  a !== null && a !== undefined && Math.abs(a - b) <= tol;

/** Σ cetak per grid — golden python (fakta registry). */
const PRINTED_TOTAL: Record<string, number> = {
  A: 99.91, B: 99.96, C: 99.97, D: 99.88, E: 99.91,
  F: 99.96, G: 100.08, H: 99.92, I: 99.94, J: 99.8,
};

describe('B5 — registry peta standar A–J (Figure M-3..M-12)', () => {
  test('10 grid, huruf berurutan A..J, ukuran 3×3..12×12, N² sel', () => {
    expect(IAMSAR_PROB_MAP_GRIDS.length).toBe(10);
    expect(IAMSAR_PROB_MAP_GRIDS.map((g) => g.letter)).toEqual([
      'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J',
    ]);
    IAMSAR_PROB_MAP_GRIDS.forEach((g, i) => {
      expect(g.size).toBe(i + 3);
      expect(g.cells.length).toBe(g.size * g.size);
      expect(g.figure).toBe(`M-${i + 3}`);
      expect(g.printedLabel).toBe(`M-${i + 11}`);
      expect(g.page).toBe(429 + i);
    });
  });

  test('Σ sel = printedTotalPct (TERCATAT, pembulatan cetak 99.80–100.08%)', () => {
    IAMSAR_PROB_MAP_GRIDS.forEach((g) => {
      const sum = g.cells.reduce((a, c) => a + c.pct, 0);
      expect(close(sum, g.printedTotalPct, 1e-9)).toBe(true);
      expect(g.printedTotalPct).toBe(PRINTED_TOTAL[g.letter]);
      expect(g.printedTotalPct).toBeGreaterThan(99.5);
      expect(g.printedTotalPct).toBeLessThan(100.5);
      g.cells.forEach((c) => {
        // 0.00% sah — nilai tercetak grid besar (mis. J sudut 0.00%).
        expect(c.pct).toBeGreaterThanOrEqual(0);
        expect(c.pct).toBeLessThanOrEqual(100);
      });
    });
  });

  test('geometri sel seragam, koordinat y-naik (atas = y besar), grid A terkunci', () => {
    const a = IAMSAR_PROB_MAP_GRIDS[0];
    expect(a.gridBox).toEqual({ x0: 178.12, y0: 424.33, y1: 748.33, x1: 502.18 });
    // y-naik: baris 0 (atas halaman) punya y LEBAR BESAR dari baris bawah.
    expect(a.cells[0].box.y1).toBeGreaterThan(a.cells[a.size * a.size - 1].box.y1);
    // sel berurutan berbagi tepi (langkah seragam) — grid A & J (terbesar).
    [IAMSAR_PROB_MAP_GRIDS[0], IAMSAR_PROB_MAP_GRIDS[9]].forEach((g) => {
      for (let r = 0; r < g.size; r++) {
        for (let c = 0; c < g.size; c++) {
          const cell = g.cells[r * g.size + c];
          expect(cell.r).toBe(r);
          expect(cell.c).toBe(c);
          if (c + 1 < g.size) {
            expect(cell.box.x1).toBe(g.cells[r * g.size + c + 1].box.x0);
          }
          if (r + 1 < g.size) {
            // y-naik: tepi BAWAH sel atas (y0) = tepi ATAS sel bawah (y1).
            expect(cell.box.y0).toBe(g.cells[(r + 1) * g.size + c].box.y1);
          }
        }
      }
    });
    // Distribusi cetak grid A: sudut 1.42, tepi 9.08, pusat 57.91 (golden).
    expect(a.cells[0].pct).toBe(1.42);
    expect(a.cells[1].pct).toBe(9.08);
    expect(a.cells[4].pct).toBe(57.91);
  });

  test('lookup iamsarProbMapGrid — penolakan jujur bukan A–J', () => {
    expect(iamsarProbMapGrid('C')?.size).toBe(5);
    expect(iamsarProbMapGrid('J')?.size).toBe(12);
    expect(iamsarProbMapGrid('K')).toBeNull();
    expect(iamsarProbMapGrid('')).toBeNull();
    expect(iamsarProbMapGrid('a')).toBeNull(); // huruf kecil tidak diterima registry (builder yang menormalkan)
  });
});

/** Skenario golden grid C — assign/fraksi/POD per hari (scripts/batch5_golden.py). */
function goldenInput(): IamsarProbMapChainInput {
  const grid = iamsarProbMapGrid('C')!;
  const assigns: Array<number | null> = Array(25).fill(null);
  [12, 7, 17].forEach((i) => (assigns[i] = 1)); // c1: pusat + atas/bawah tengah
  [11, 13].forEach((i) => (assigns[i] = 2)); // c2: kiri/kanan tengah
  [0, 4, 20, 24].forEach((i) => (assigns[i] = 3)); // c3: 4 sudut
  const fracs: Array<number | null> = Array(25).fill(null);
  [0, 4, 20, 24].forEach((i) => (fracs[i] = 0.5)); // sudut parsial (L-30)
  return {
    grid,
    podByDay: [
      [0.55, null, null, null, null],
      [0.73, 0.35, null, null, null],
      [null, null, 0.8, null, null],
    ],
    pocNewByDay: [0.723435, 0.47729945, 0.47681945],
    assigns,
    fracs,
  };
}

describe('B5 — engine chain per sel (baris 13 L-28, golden python)', () => {
  const res = computeIamsarProbMapChain(goldenInput());

  test('Σ per hari golden; peta cocok dengan POCt-new (baris 14)', () => {
    expect(res.grid?.letter).toBe('C');
    expect(res.sumInitial).toBe(0.9997);
    expect(close(res.days[0].totalOut!, 0.723435)).toBe(true);
    expect(close(res.days[1].totalOut!, 0.47729945)).toBe(true);
    expect(close(res.days[2].totalOut!, 0.47681945)).toBe(true);
    expect(res.days.every((d) => !d.mapMismatch)).toBe(true);
    expect(res.mapMismatch).toBe(false);
    expect(res.valid).toBe(true);
    expect(res.defects).toEqual([]);
  });

  test('nilai sel golden: pusat c1, c2, sudut parsial f=0.5, sel tetap', () => {
    const idx = (r: number, c: number) => r * 5 + c;
    // Pusat (2,2): 27.05% → d1 ×0.45, d2 ×0.27, d3 tetap (c1 tidak dicari).
    const pusat = res.cells[idx(2, 2)];
    expect(pusat.initial).toBe(0.2705);
    expect(close(pusat.values[0]!, 0.121725)).toBe(true);
    expect(close(pusat.values[1]!, 0.03286575)).toBe(true);
    expect(close(pusat.values[2]!, 0.03286575)).toBe(true);
    expect(pusat.unchangedDays).toEqual([3]);
    // (1,2) c1: 11.59% → d1 0.052155, d2 0.01408185.
    const at = res.cells[idx(1, 2)];
    expect(close(at.values[0]!, 0.052155)).toBe(true);
    expect(close(at.values[1]!, 0.01408185)).toBe(true);
    // (2,1) c2: d1 tetap (c2 tidak dicari), d2 ×0.65 = 0.075335.
    const kiri = res.cells[idx(2, 1)];
    expect(close(kiri.values[0]!, 0.1159)).toBe(true);
    expect(close(kiri.values[1]!, 0.075335)).toBe(true);
    expect(kiri.unchangedDays).toEqual([1, 3]);
    // Sudut (0,0) c3 f=0.5: d3 ×(1 − 0.5×0.8) = ×0.6 → 0.00018 (catatan L-30).
    const sudut = res.cells[idx(0, 0)];
    expect(sudut.frac).toBe(0.5);
    expect(close(sudut.values[0]!, 0.0003)).toBe(true);
    expect(close(sudut.values[2]!, 0.00018)).toBe(true);
    // Sel tanpa penugasan: POC tetap sepanjang chain (tidak pernah dicari).
    const tetap = res.cells[idx(0, 1)];
    expect(tetap.sub).toBeNull();
    expect(tetap.unchangedDays).toEqual([1, 2, 3]);
    expect(close(tetap.values[2]!, 0.0038)).toBe(true);
  });

  test('hitungan sel per hari tercatat (updated/unchanged)', () => {
    expect(res.days[0].updatedCells).toBe(3);
    expect(res.days[0].unchangedCells).toBe(22);
    expect(res.days[1].updatedCells).toBe(5);
    expect(res.days[1].unchangedCells).toBe(20);
    expect(res.days[2].updatedCells).toBe(4);
    expect(res.days[2].unchangedCells).toBe(21);
  });

  test('Σ peta ≠ POCt-new → mapMismatch tercatat, tanpa penimpaan', () => {
    const bad = computeIamsarProbMapChain({
      ...goldenInput(),
      pocNewByDay: [0.7, 0.47729945, 0.47681945],
    });
    expect(bad.days[0].mapMismatch).toBe(true);
    expect(bad.mapMismatch).toBe(true);
    // Toleransi 5e-3 mencakup pembulatan cetak + 3 desimal form.
    const edge = computeIamsarProbMapChain({
      ...goldenInput(),
      pocNewByDay: [0.72, 0.47729945, 0.47681945], // |0.723435−0.72| = 0.003435 < 5e-3
    });
    expect(edge.days[0].mapMismatch).toBe(false);
    const over = computeIamsarProbMapChain({
      ...goldenInput(),
      pocNewByDay: [0.718, 0.47729945, 0.47681945], // 0.005435 > 5e-3
    });
    expect(over.days[0].mapMismatch).toBe(true);
    expect(IAMSAR_PROB_MAP_TOL).toBe(5e-3);
  });

  test('POD invalid → sel null + defect (tanpa nilai karangan)', () => {
    const bad = computeIamsarProbMapChain({
      ...goldenInput(),
      podByDay: [[1.5, null, null, null, null], [0.73, 0.35, null, null, null], [null, null, 0.8, null, null]],
    });
    expect(bad.valid).toBe(false);
    expect(bad.defects).toContain('POD c1 di luar 0..1 (hari 1)');
    const pusat = bad.cells[2 * 5 + 2];
    expect(pusat.values[0]).toBeNull();
    expect(bad.days[0].totalOut).toBeNull();
    // hari berikutnya: sel dengan riwayat null tetap null (tidak dikarang).
    expect(pusat.values[1]).toBeNull();
    expect(bad.days[1].totalOut).toBeNull();
  });

  test('penugasan/fraksi invalid → defect tercatat, sel diperlaku jujur', () => {
    const badAssign = computeIamsarProbMapChain({
      ...goldenInput(),
      assigns: goldenInput().assigns.map((v, i) => (i === 12 ? -1 : v)),
    });
    expect(badAssign.valid).toBe(false);
    expect(badAssign.defects).toContain('Penugasan sel r3c3 tidak valid (harus c1..c5)');
    expect(badAssign.cells[12].sub).toBeNull();
    const badFrac = computeIamsarProbMapChain({
      ...goldenInput(),
      fracs: goldenInput().fracs.map((v, i) => (i === 0 ? 1.2 : v)),
    });
    expect(badFrac.valid).toBe(false);
    expect(badFrac.defects).toContain('Fraksi sel r1c1 di luar 0..1');
  });

  test('kolom dicari tanpa sel ditugaskan → columnsWithoutCells tercatat', () => {
    const input = goldenInput();
    input.podByDay = [[0.55, null, null, 0.5, null], [null, null, null, null, null], [null, null, null, null, null]];
    const res2 = computeIamsarProbMapChain(input);
    expect(res2.days[0].columnsWithoutCells).toEqual([4]);
    expect(res2.defects).toContain('Kolom c4 dicari hari 1 tapi tidak ada sel ditugaskan');
    expect(res2.valid).toBe(false);
  });

  test('tanpa peta (grid null) → penolakan jujur tanpa nilai karangan', () => {
    const none = computeIamsarProbMapChain({
      grid: null,
      podByDay: [[0.5, null, null, null, null]],
      pocNewByDay: [0.5],
      assigns: [],
      fracs: [],
    });
    expect(none.grid).toBeNull();
    expect(none.cells).toEqual([]);
    expect(none.sumInitial).toBeNull();
    expect(none.valid).toBe(false);
    expect(none.mapMismatch).toBe(false);
  });
});

/** Store chain dasar + peta standar C (golden python). */
function gridStore(): ReturnType<typeof defaultIamsarFormStore> {
  const store = defaultIamsarFormStore();
  const v = store.values;
  v['ev.chain.count'] = '3';
  v['ev.chain.n1.label'] = 'Hari 1';
  v['ev.chain.n1.pocOld'] = '0.9997';
  v['ev.chain.n1.pocNew'] = '0.723435';
  v['ev.chain.n2.label'] = 'Hari 2';
  v['ev.chain.n2.pocOld'] = '0.723435';
  v['ev.chain.n2.pocNew'] = '0.47729945';
  v['ev.chain.n3.label'] = 'Hari 3';
  v['ev.chain.n3.pocOld'] = '0.47729945';
  v['ev.chain.n3.pocNew'] = '0.47681945';
  v['ev.chain.n1.pod.c1'] = '0.55';
  v['ev.chain.n2.pod.c1'] = '0.73';
  v['ev.chain.n2.pod.c2'] = '0.35';
  v['ev.chain.n3.pod.c3'] = '0.8';
  v['ev.chain.map.grid'] = 'C';
  [12, 7, 17].forEach((i) => (v[`ev.chain.map.assign.r${Math.floor(i / 5) + 1}c${(i % 5) + 1}`] = 'c1'));
  [11, 13].forEach((i) => (v[`ev.chain.map.assign.r${Math.floor(i / 5) + 1}c${(i % 5) + 1}`] = 'c2'));
  [0, 4, 20, 24].forEach((i) => (v[`ev.chain.map.assign.r${Math.floor(i / 5) + 1}c${(i % 5) + 1}`] = 'c3'));
  [0, 4, 20, 24].forEach((i) => (v[`ev.chain.map.frac.r${Math.floor(i / 5) + 1}c${(i % 5) + 1}`] = '0.5'));
  return store;
}

describe('B5 — store & staleness', () => {
  test('buildIamsarResults membaca ev.chain.map.* → evGrid golden', () => {
    const results = buildIamsarResults(gridStore());
    const g = results.evGrid;
    expect(g?.grid?.letter).toBe('C');
    expect(g?.grid?.printedTotalPct).toBe(99.97);
    expect(close(g?.sumInitial ?? null, 0.9997, 1e-9)).toBe(true);
    expect(close(g?.days[0].totalOut ?? null, 0.723435, 1e-9)).toBe(true);
    expect(close(g?.days[2].totalOut ?? null, 0.47681945, 1e-9)).toBe(true);
    expect(close(g?.cells[12].values[1] ?? null, 0.03286575, 1e-9)).toBe(true);
    expect(g?.cells[24].frac).toBe(0.5);
    // Chain sub-area B4 tetap hidup di hasil yang sama (dua lapis peta).
    expect(results.evChain?.searches.length).toBe(3);
  });

  test('peta standar tidak dipilih → evGrid.grid null (tanpa default diam-diam)', () => {
    const store = gridStore();
    delete (store.values as Record<string, string>)['ev.chain.map.grid'];
    const results = buildIamsarResults(store);
    expect(results.evGrid?.grid).toBeNull();
    expect(results.evGrid?.cells).toEqual([]);
  });

  test('snapshot iamsar-eval mencakup kunci peta standar; perubahan → STALE', () => {
    const store = approveIamsarFormSnapshot(gridStore(), 'iamsar-eval');
    expect(iamsarFormStaleness(store, 'iamsar-eval')).toBe('snapshot');
    // r2c2 tidak diset di gridStore (hanya sel c1/c2/c3 golden) — kunci baru → stale.
    const after = { ...store, values: { ...store.values, 'ev.chain.map.assign.r2c2': 'c1' } };
    expect(iamsarFormStaleness(after, 'iamsar-eval')).toBe('stale');
    const afterFrac = { ...store, values: { ...store.values, 'ev.chain.map.frac.r2c2': '0.5' } };
    expect(iamsarFormStaleness(afterFrac, 'iamsar-eval')).toBe('stale');
  });
});

describe('B5 — keputusan kalibrasi terkunci (gap cetak kosong terverifikasi)', () => {
  test('AWA intTo diperlebar 187.18..227.00 — 5 digit muat ≥ 8,5 pt', () => {
    const intTo = IAMSAR_AWA_FORM.fields.find((f) => f.id === 'A.1-r1-intTo')!;
    expect(intTo.line.x0).toBe(187.18);
    expect(intTo.line.x1).toBe(227.0);
    const fit = fitFillText('12345', fillMaxWidth(227.0 - 187.18, true));
    expect(fit.fits).toBe(true);
    expect(fit.size).toBeGreaterThanOrEqual(FILL_FONT_MIN);
    // Lebar lama 20,32 pt (B1) tidak muat pada floor normal 8,5 pt —
    // kalibrasi B5-rev: tetap digambar tanpa dipotong pada floor absolut.
    const oldFit = fitFillText('12345', fillMaxWidth(20.32, true));
    expect(oldFit.fits).toBe(true);
    expect(oldFit.size).toBeLessThanOrEqual(FILL_FONT_MIN);
  });

  test('Zta facility (r2-c2) diperlebar 450.10..483.10 — 6 karakter muat', () => {
    const fac = IAMSAR_L1_FORM.fields.find((f) => f.id === 'r2-c2')!;
    expect(fac.line.x0).toBe(450.1);
    expect(fac.line.x1).toBe(483.1);
    const fit = fitFillText('RDA-01', fillMaxWidth(483.1 - 450.1, true));
    expect(fit.fits).toBe(true);
    expect(fit.size).toBeGreaterThanOrEqual(FILL_FONT_MIN);
  });

  test('L-18 datum-time diperlebar → x1 358.00 — DTG DDHHMM muat', () => {
    const time = IAMSAR_L18_FORM.fields.find((f) => f.id === 'datum-time')!;
    expect(time.line.x0).toBe(316.87);
    expect(time.line.x1).toBe(358.0);
    const fit = fitFillText('221430', fillMaxWidth(358.0 - 316.87, true));
    expect(fit.fits).toBe(true);
    expect(fit.size).toBeGreaterThanOrEqual(FILL_FONT_MIN);
  });
});
