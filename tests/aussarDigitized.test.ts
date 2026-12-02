/**
 * Test digitize AusSAR Manual (Combined_SAR_Manual.pdf):
 *  - Koreksi verifikasi vs PDF: Table I-3 (sail8) dan Table I-8 (kolom heli 140 kts).
 *  - Digitize baru: Table M-1, Appendix N (N-1, N-2), Appendix O, Figure I-1/I-12 lookup.
 * Nilai acuan dibaca langsung dari teks PDF (pdftotext, hal. I-11/I-16/M-1/N-1/O-1).
 */
import { describe, test, expect } from 'bun:test';
import {
  TABLE_I8_ROWS,
  HELICOPTER_TAS_COLUMNS,
  FIXED_WING_TAS_COLUMNS,
  lookupFs,
  W2_TARGET_OPTIONS,
} from '../src/methods/aussar/tables';
import {
  TABLE_M1_SRU_TIERS,
  TABLE_N1_RAAF_EQUIPMENT,
  TABLE_N2_DROP_CAPABILITIES,
  TABLE_O1_RAN_RESPONSE,
  lookupRanResponse,
  lookupSruTier,
  APPENDIX_MN_SOURCE,
} from '../src/methods/aussar/appendixMN';
import {
  FIGURE_I1_POINTS,
  FIGURE_I12_POD_TABLE,
  FIGURE_I12_COVERAGE_GRID,
  lookupFigureI12Pod,
} from '../src/methods/aussar/figureLookup';
import { readFigureI12 } from '../src/methods/aussar/tables';

describe('AusSAR — koreksi verifikasi PDF', () => {
  test('Table I-8: semua baris punya 4 kolom heli + 3 kolom fixed-wing sesuai PDF hal. I-16', () => {
    const heliPdf: Record<string, number[]> = {
      'Person in Water': [1.5, 1, 0.8, 0.7],
      'Raft - 1-4 Person': [1.3, 1, 0.9, 0.8],
      'Raft 6-25 Person': [1.2, 1, 0.9, 0.8],
      'Power Boat <8m (<25ft)': [1.2, 1, 0.9, 0.8],
      'Power Boat - 10m (33ft)': [1.1, 1, 0.9, 0.9],
      'Power Boat - 16m (53ft)': [1.1, 1, 0.9, 0.9],
      'Power Boat - 24m (78ft)': [1.1, 1, 1, 0.9],
      'Sail Boat - <8m (<25ft)': [1.2, 1, 0.9, 0.9],
      'Sail Boat - 12m (39ft)': [1.1, 1, 0.9, 0.9],
      'Sail Boat - 25m (83ft)': [1.1, 1, 1, 0.9],
      'Ship -> 27m (>90ft)': [1.1, 1, 1, 0.9],
    };
    for (const [row, expected] of Object.entries(heliPdf)) {
      expect(TABLE_I8_ROWS[row].helicopter).toEqual(expected);
      expect(TABLE_I8_ROWS[row]['fixed-wing'].length).toBe(3);
    }
  });

  test('lookupFs heli 140 kts kini mengembalikan nilai (bukan null)', () => {
    const piw = W2_TARGET_OPTIONS.find((x) => x.id === 'piw')!;
    expect(HELICOPTER_TAS_COLUMNS).toEqual([60, 90, 120, 140]);
    expect(FIXED_WING_TAS_COLUMNS).toEqual([150, 180, 210]);
    expect(lookupFs(piw.id, 'helicopter', 140)).toBe(0.7);
    expect(lookupFs(piw.id, 'helicopter', 60)).toBe(1.5);
    expect(lookupFs(piw.id, 'fixed-wing', 210)).toBe(0.9);
  });

  test('Table I-3 Sail Boat 8m eye-8ft 20 km = 4.6 NM (PDF hal. I-11)', () => {
    // W8_I3.sail8: [eye8ft 2,5,10,20,30,>25],[eye14ft ...]
    const { W8_I3 } = await import('../src/methods/aussar/tables');
    expect(W8_I3.sail8[0][4]).toBe(4.6);
    expect(W8_I3.sail8[0][3]).toBe(3.9);
  });
});

describe('AusSAR — digitize Appendix M (Table M-1)', () => {
  test('5 tier SRU sesuai PDF hal. M-1', () => {
    expect(TABLE_M1_SRU_TIERS.length).toBe(5);
    expect(TABLE_M1_SRU_TIERS[0].tier).toBe('1');
    expect(TABLE_M1_SRU_TIERS[0].capability).toContain('Dedicated aircraft');
    expect(TABLE_M1_SRU_TIERS[4].tier).toBe('Supplementary SRU');
    expect(lookupSruTier('3')?.capability).toContain('Light helicopter');
    expect(lookupSruTier('supplementary')).toBeDefined();
  });
});

describe('AusSAR — digitize Appendix N', () => {
  test('Table N-1: 9 base, spot-check sesuai PDF hal. N-1', () => {
    expect(TABLE_N1_RAAF_EQUIPMENT.length).toBe(9);
    const amberley = TABLE_N1_RAAF_EQUIPMENT.find((r) => r.base === 'Amberley')!;
    expect([amberley.asrk, amberley.storpedo, amberley.rafts, amberley.sdbSets, amberley.heliBoxes, amberley.salcomRadios]).toEqual([4, 12, 0, 3, 6, 0]);
    const edinburgh = TABLE_N1_RAAF_EQUIPMENT.find((r) => r.base === 'Edinburgh')!;
    expect([edinburgh.asrk, edinburgh.salcomRadios]).toEqual([8, 16]);
    const richmond = TABLE_N1_RAAF_EQUIPMENT.find((r) => r.base === 'Richmond')!;
    expect(richmond.sdbSets).toBe(6);
  });

  test('Table N-2: drop capabilities 4 tipe pesawat sesuai PDF', () => {
    expect(TABLE_N2_DROP_CAPABILITIES.map((r) => r.acftType)).toEqual(['C130H', 'C130J', 'DHC4', 'P3C']);
    const dhc4 = TABLE_N2_DROP_CAPABILITIES.find((r) => r.acftType === 'DHC4')!;
    expect(dhc4.bases).toEqual(['Amberley', 'Townsville', 'Pearce']);
    const p3c = TABLE_N2_DROP_CAPABILITIES.find((r) => r.acftType === 'P3C')!;
    expect(p3c.asrk).toBe('YES(4)');
    expect(APPENDIX_MN_SOURCE).toMatch(/Appendix/);
  });
});

describe('AusSAR — digitize Appendix O (RAN response)', () => {
  test('4 aturan sesuai PDF hal. O-1 (6 jam alerting, 12 jam distress)', () => {
    expect(TABLE_O1_RAN_RESPONSE.length).toBe(4);
    const r6 = lookupRanResponse('ALERTING', 5);
    expect(r6.action).toContain('Prepare to proceed');
    const r6b = lookupRanResponse('ALERTING', 7);
    expect(r6b.action).toContain('Await further instructions');
    const d11 = lookupRanResponse('DISTRESS', 11);
    expect(d11.action).toContain('Proceed with dispatch');
    const d13 = lookupRanResponse('DISTRESS', 13);
    expect(d13.adviseTo).not.toContain('HQAC');
  });
});

describe('AusSAR — panel verifikasi MANUAL_TABLES (M/N/O)', () => {
  test('Registry manualTables memuat M-1/N-1/N-2/O-1 (docId combined, halaman PDF benar)', () => {
    const { MANUAL_TABLES, manualTableCell } = await import('../src/methods/aussar/manualTables');
    for (const [id, page, nRows] of [['M-1', 230, 5], ['N-1', 232, 9], ['N-2', 232, 4], ['O-1', 233, 4]] as const) {
      const def = MANUAL_TABLES[id];
      expect(def).toBeDefined();
      expect(def.docId).toBe('combined');
      expect(def.page).toBe(page);
      expect(def.rows.length).toBe(nRows);
    }
    // Lookup sel: Table N-1 Edinburgh → Salcom 16
    expect(manualTableCell(MANUAL_TABLES['N-1'], 'Edinburgh', 'salcom')).toBe('16');
    // Lookup sel: Table M-1 tier 1 → capability
    expect(manualTableCell(MANUAL_TABLES['M-1'], '1', 'capability')).toContain('Dedicated aircraft');
  });
});

describe('AusSAR — digitize Figure I-1 & I-12', () => {
  test('Figure I-1 linear 0.036 × wind', () => {
    for (const p of FIGURE_I1_POINTS) {
      expect(Math.abs(p.currentKn - p.windKn * 0.036)).toBeLessThan(1e-9);
    }
  });

  test('Figure I-12 tabel sampel konsisten dengan kurva kontinu', () => {
    const grid = FIGURE_I12_COVERAGE_GRID as readonly number[];
    for (const s of [1, 2, 3, 4, 5] as const) {
      grid.forEach((c, i) => {
        expect(Math.abs(FIGURE_I12_POD_TABLE[s][i] - readFigureI12(c, s))).toBeLessThan(0.06);
      });
    }
    // lookup interpolasi dekat kurva kontinu
    for (const c of [0.3, 0.75, 1.1, 1.9]) {
      for (const s of [1, 2, 3, 4, 5] as const) {
        expect(Math.abs(lookupFigureI12Pod(c, s) - readFigureI12(c, s))).toBeLessThan(6);
      }
    }
    expect(FIGURE_I12_POD_TABLE[1][grid.length - 1]).toBeGreaterThanOrEqual(98.9);
  });
});
