/**
 * MONTE CARLO — validasi F/V Sample (IAMSAR Vol II Appendix Q) + konvergensi N
 * (spesifikasi §6.1, §6.2). Hasil acak tidak harus identik dengan manual —
 * target rentang wajar; selisih dijelaskan (data lingkungan & definisi error
 * berbeda dari worksheet manual). Tidak ada penyetelan untuk "menyetir" angka.
 * Jalankan: bun test tests/montecarlo/mcValidation.test.ts
 */
import { describe, expect, test } from 'bun:test';

import { runMonteCarlo } from '../../src/montecarlo/engine';
import { leewaySpeedKts, windCurrent } from '../../src/montecarlo/leeway';
import type { McParams } from '../../src/montecarlo/types';

function fvSample(over: Partial<McParams> = {}): McParams {
  return {
    datumLat: -6.5,
    datumLon: 112.6,
    tDistress: { local: '2026-11-20T04:00', tz: 'WIB' },
    tDatum: { local: '2026-11-20T16:00', tz: 'WIB' },
    horizonsHours: [24],
    skenario: 'maritim',
    incidentAltitudeFt: 0,
    aircraft: 'sayap-tetap',
    objectCategoryId: 'n3-fv-debris',
    positionErrorNm: 5,
    timeErrorHours: 0.5,
    windForecastErrorKts: 8,
    currentErrorKts: 0.5,
    particles: 5000,
    dtMinutes: 30,
    seed: 700,
    confidencePct: 95,
    gridCellDeg: 0.1, // pembanding Appendix P: contoh manual memakai 0,1°
    sumber: 'manual',
    manual: { windSpeedKts: 30, windDirDeg: 90, currentSpeedKts: 1.0, currentDirDeg: 90 },
    addWindCurrent: true,
    errorConversion: 'iamsar_radial',
    ar1Enabled: false,
    ar1Phi: 0.7,
    ...over,
  };
}

const noopCb = { onProgress: () => undefined, shouldCancel: () => false };

describe('Sanitas fisika kasus F/V Sample (angin 30 kt)', () => {
  test('komponen leeway + wind current + arus dalam rentang fisik', () => {
    const lw = leewaySpeedKts('n3-fv-debris', 30);
    const wc = windCurrent(30, 90, -6.5).speedKts; // selatan 10°S → kiri
    const cur = 1.0;
    const total = lw.speedKts + wc + cur;
    expect(lw.speedKts).toBeGreaterThan(0.3); // garis N3-A: ~0.51 kt @30
    expect(lw.speedKts).toBeLessThan(0.8);
    expect(wc).toBeCloseTo(1.0728, 3);
    expect(total).toBeGreaterThan(1.5);
    expect(total).toBeLessThan(3.5);
  }, 300000);
  test('simulasi 12 jam + 24 jam horizon: area 95% dalam rentang wajar & pusat bergeser ke hilir', () => {
    const r = runMonteCarlo(fvSample(), null, noopCb);
    const h24 = r.horizons.find((h) => h.hours === 24)!;
    // manual memakai area total 7.343 NM² (semua sel probability) — MC 95%
    // dengan leeway+arus serupa diharapkan seketak itu; rentang longgar
    // (perbedaan data lingkungan & definisi error dijelaskan di laporan)
    expect(h24.snapshotAreaNm2).toBeGreaterThan(500);
    expect(h24.snapshotAreaNm2).toBeLessThan(30000);
    // angin & arus menuju barat → pusat sebaran bergeser ke barat (x < 0)
    const lastIdx = r.headers.length - 1;
    expect(r.headers[lastIdx].cx).toBeLessThan(0);
    // POC maksimum pada grid ≤ 1
    let maxPoc = 0;
    for (let i = 0; i < r.pocGrid.poc.length; i++) if (r.pocGrid.poc[i] > maxPoc) maxPoc = r.pocGrid.poc[i];
    expect(maxPoc).toBeLessThanOrEqual(1.0001);
    expect(maxPoc).toBeGreaterThan(0.001);
  }, 300000);
  test('rumus POD = 1 − e^(−C): C = 0,70 → 50,3% (manual: 50,2% — konsisten Figure N-10)', () => {
    const C = 0.7;
    const pod = 1 - Math.exp(-C);
    expect(pod).toBeCloseTo(0.5034, 4);
    // POS = POC × POD (contoh manual: 70,8% × → 35,6%)
    expect(0.708 * pod).toBeCloseTo(0.3564, 4);
  }, 300000);
});

describe('Uji konvergensi N = 1.000 / 5.000 / 20.000 (§6.2)', () => {
  test('area 95% stabil di antara ukuran partikel (±25% dari median)', () => {
    const areas: number[] = [];
    for (const n of [1000, 5000, 20000]) {
      const r = runMonteCarlo(fvSample({ particles: n, dtMinutes: 60 }), null, noopCb);
      areas.push(r.horizons[0].snapshotAreaNm2);
    }
    const sorted = [...areas].sort((a, b) => a - b);
    const median = sorted[1];
    for (const a of areas) {
      expect(Math.abs(a - median) / median).toBeLessThan(0.25);
    }
  }, 300000);
});
