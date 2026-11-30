/**
 * MONTE CARLO — uji jendela waktu & cakupan (spesifikasi §6.4, §2.2).
 * Jalankan: bun test tests/montecarlo/mcTimeWindow.test.ts
 */
import { describe, expect, test } from 'bun:test';

import { computeCoverage, computeTimeWindow, fromUtcMs, toUtcMs } from '../../src/montecarlo/timewindow';
import type { McParams } from '../../src/montecarlo/types';

function baseParams(): McParams {
  return {
    datumLat: -6.0,
    datumLon: 112.0,
    tDistress: { local: '2026-11-20T06:00', tz: 'WIB' },
    tDatum: { local: '2026-11-20T18:00', tz: 'WIB' },
    horizonsHours: [24],
    skenario: 'maritim',
    incidentAltitudeFt: 0,
    aircraft: 'helikopter',
    objectCategoryId: 'n3-fv-debris',
    positionErrorNm: 2,
    timeErrorHours: 0.5,
    windForecastErrorKts: 8,
    currentErrorKts: 0.5,
    particles: 1000,
    dtMinutes: 15,
    seed: 42,
    confidencePct: 95,
    gridCellDeg: 0.05,
    sumber: 'manual',
    manual: { windSpeedKts: 20, windDirDeg: 90, currentSpeedKts: 1, currentDirDeg: 90 },
    addWindCurrent: true,
    errorConversion: 'iamsar_radial',
    ar1Enabled: false,
    ar1Phi: 0.7,
  };
}

describe('Konversi zona WIB/WITA/WIT/UTC → UTC', () => {
  test('WIB = UTC+7', () => {
    const t = toUtcMs({ local: '2026-11-20T06:00', tz: 'WIB' });
    expect(new Date(t).toISOString()).toBe('2026-11-19T23:00:00.000Z');
  });
  test('WITA = UTC+8', () => {
    const t = toUtcMs({ local: '2026-11-20T06:00', tz: 'WITA' });
    expect(new Date(t).toISOString()).toBe('2026-11-19T22:00:00.000Z');
  });
  test('WIT = UTC+9', () => {
    const t = toUtcMs({ local: '2026-11-20T06:00', tz: 'WIT' });
    expect(new Date(t).toISOString()).toBe('2026-11-19T21:00:00.000Z');
  });
  test('UTC identitas + roundtrip', () => {
    const t = toUtcMs({ local: '2026-11-20T06:00', tz: 'UTC' });
    expect(new Date(t).toISOString()).toBe('2026-11-20T06:00:00.000Z');
    expect(fromUtcMs(t, 'WIT')).toBe('2026-11-20T15:00');
  });
});

describe('Validasi jendela (§6.4)', () => {
  test('jendela normal: 12 jam distress→datum, T_end = datum+24 jam', () => {
    const w = computeTimeWindow(baseParams());
    expect(w.fatal).toBeNull();
    expect((w.tDatumMs - w.tDistressMs) / 3600_000).toBe(12);
    // jendela data total = 12 j + 72 j bila horizon 72
    const w72 = computeTimeWindow({ ...baseParams(), horizonsHours: [24, 48, 72] });
    expect((w72.tEndMs - w72.tDistressMs) / 3600_000).toBe(84);
  });
  test('T_distress > T_datum ditolak (fatal)', () => {
    const p = baseParams();
    p.tDatum = { local: '2026-11-20T03:00', tz: 'WIB' };
    const w = computeTimeWindow(p);
    expect(w.fatal).not.toBeNull();
    expect(w.fatal).toContain('≤');
  });
  test('selisih > 72 jam memunculkan peringatan (bukan fatal)', () => {
    const p = baseParams();
    p.tDistress = { local: '2026-11-10T06:00', tz: 'WIB' };
    const w = computeTimeWindow(p);
    expect(w.fatal).toBeNull();
    expect(w.warnings.length).toBeGreaterThan(0);
    expect(w.warnings[0]).toContain('72 jam');
  });
});

describe('Cakupan data (bilah hijau/merah)', () => {
  test('data mencakup seluruh jendela → tanpa gap', () => {
    const start = Date.UTC(2026, 10, 20, 0, 0);
    const end = start + 84 * 3600_000;
    const samples = [{ t: start }, { t: end }];
    const cov = computeCoverage(start, end, samples);
    expect(cov.hasGap).toBe(false);
    expect(cov.covered).not.toBeNull();
  });
  test('ujung prakiraan terlampaui → gap merah di akhir', () => {
    const start = Date.UTC(2026, 10, 20, 0, 0);
    const end = start + 84 * 3600_000;
    const availEnd = start + 60 * 3600_000;
    const samples = [{ t: start - 3600_000 }, { t: availEnd }];
    const cov = computeCoverage(start, end, samples);
    expect(cov.hasGap).toBe(true);
    expect(cov.gaps[0][0]).toBe(availEnd);
    expect(cov.gaps[0][1]).toBe(end);
  });
  test('distress lebih awal dari data tertua → gap merah di awal', () => {
    const start = Date.UTC(2026, 10, 20, 0, 0);
    const end = start + 12 * 3600_000;
    const availStart = start + 5 * 3600_000;
    const cov = computeCoverage(start, end, [{ t: availStart }, { t: end }]);
    expect(cov.hasGap).toBe(true);
    expect(cov.gaps[0]).toEqual([start, availStart]);
  });
  test('tanpa data sama sekali → seluruh jendela merah', () => {
    const cov = computeCoverage(0, 3600_000, []);
    expect(cov.hasGap).toBe(true);
    expect(cov.covered).toBeNull();
  });
});
