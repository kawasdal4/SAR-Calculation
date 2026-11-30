/**
 * MONTE CARLO — uji mesin simulasi (spesifikasi §3.1–§3.3, §6.2, §6.3, §6.5).
 * Jalankan: bun test tests/montecarlo/mcEngine.test.ts
 */
import { describe, expect, test } from 'bun:test';

import { runMonteCarlo } from '../../src/montecarlo/engine';
import { sigmaFromProbableError } from '../../src/montecarlo/prng';
import type { McParams } from '../../src/montecarlo/types';

function params(over: Partial<McParams> = {}): McParams {
  return {
    datumLat: -6.1,
    datumLon: 112.3,
    tDistress: { local: '2026-11-20T06:00', tz: 'WIB' },
    tDatum: { local: '2026-11-20T18:00', tz: 'WIB' },
    horizonsHours: [24, 48, 72],
    skenario: 'maritim',
    incidentAltitudeFt: 0,
    aircraft: 'helikopter',
    objectCategoryId: 'n3-fv-debris',
    positionErrorNm: 2,
    timeErrorHours: 0.5,
    windForecastErrorKts: 8,
    currentErrorKts: 0.5,
    particles: 1000,
    dtMinutes: 30,
    seed: 2026,
    confidencePct: 95,
    gridCellDeg: 0.05,
    sumber: 'manual',
    manual: { windSpeedKts: 20, windDirDeg: 90, currentSpeedKts: 1.0, currentDirDeg: 90 },
    addWindCurrent: true,
    errorConversion: 'iamsar_radial',
    ar1Enabled: false,
    ar1Phi: 0.7,
    ...over,
  };
}

const noopCb = { onProgress: () => undefined, shouldCancel: () => false };

describe('Konversi probable error (keputusan §8 no.3)', () => {
  test('sigma = X / 1.1774 pada mode iamsar_radial', () => {
    expect(sigmaFromProbableError(11.774, 'iamsar_radial')).toBeCloseTo(10, 4);
    expect(sigmaFromProbableError(1.1774, 'iamsar_radial')).toBeCloseTo(1, 6);
  }, 120000);
  test('mode 1d_median memakai pembagi 0.6745', () => {
    expect(sigmaFromProbableError(6.745, '1d_median')).toBeCloseTo(10, 4);
  }, 120000);
});

describe('Reproduksi seed (§6.3)', () => {
  test('seed sama → keluaran identik (bit-per-bit)', () => {
    const a = runMonteCarlo(params({ horizonsHours: [24] }), null, noopCb);
    const b = runMonteCarlo(params({ horizonsHours: [24] }), null, noopCb);
    expect(a.headers.length).toBe(b.headers.length);
    for (let s = 0; s < a.snapX.length; s++) {
      for (let i = 0; i < a.snapX[s].length; i++) {
        if (a.snapX[s][i] !== b.snapX[s][i] || a.snapY[s][i] !== b.snapY[s][i]) {
          throw new Error(`partikel ${i} snapshot ${s} berbeda`);
        }
      }
    }
    expect(a.horizons.map((h) => h.snapshotAreaNm2)).toEqual(b.horizons.map((h) => h.snapshotAreaNm2));
    expect(a.strandedTotal).toBe(b.strandedTotal);
  });
  test('seed beda → sebaran berbeda (bukan salinan konstanta)', () => {
    const a = runMonteCarlo(params({ seed: 1, horizonsHours: [24] }), null, noopCb);
    const b = runMonteCarlo(params({ seed: 2, horizonsHours: [24] }), null, noopCb);
    let diffs = 0;
    const last = a.snapX.length - 1;
    for (let i = 0; i < a.snapX[last].length; i++) {
      if (a.snapX[last][i] !== b.snapX[last][i]) diffs++;
    }
    expect(diffs).toBeGreaterThan(100);
  }, 120000);
});

describe('Validasi & peringatan (§3.1)', () => {
  test('T_distress > T_datum ditolak', () => {
    expect(() =>
      runMonteCarlo(
        params({ tDatum: { local: '2026-11-20T03:00', tz: 'WIB' } }),
        null,
        noopCb,
      ),
    ).toThrow();
  });
  test('angin 0 kt → partikel tetap bergeser oleh arus + wind current 0', () => {
    const r = runMonteCarlo(params({ manual: { windSpeedKts: 0, windDirDeg: 0, currentSpeedKts: 1, currentDirDeg: 90 } }), null, noopCb);
    const last = r.snapX.length - 1;
    let moved = 0;
    for (let i = 0; i < r.snapX[last].length; i++) {
      if (Math.abs(r.snapX[last][i]) > 1) moved++;
    }
    expect(moved).toBeGreaterThan(900); // arus 1 kt × 30 jam ≈ 30 NM
  });
  test('angin 40 kt (>35) → peringatan clamp muncul, hasil tetap dihasilkan', () => {
    const r = runMonteCarlo(params({ manual: { windSpeedKts: 40, windDirDeg: 90, currentSpeedKts: 1, currentDirDeg: 90 } }), null, noopCb);
    expect(r.warnings.some((w) => w.includes('35 kt'))).toBe(true);
  });
  test('error waktu: partikel dilepas berbeda waktu (snapshot pertama ≠ identik penuh)', () => {
    const r = runMonteCarlo(params({ timeErrorHours: 1 }), null, noopCb);
    // dengan sebaran waktu, posisi awal snapshot pertama punya variansi ≥ σpos
    const first = 0;
    const xs = Array.from(r.snapX[first]);
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const varr = xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length;
    expect(Math.sqrt(varr)).toBeGreaterThan(0.1);
  }, 120000);
});

describe('Stranding (§3.3)', () => {
  test('partikel yang didorong ke darat berhenti & dihitung (dekat Kalimantan)', () => {
    // datum di Selat Makassar, arus/angin ke barat → ke arah Kalimantan
    const r = runMonteCarlo(
      params({
        datumLat: -3.5,
        datumLon: 114.4,
        manual: { windSpeedKts: 25, windDirDeg: 90, currentSpeedKts: 1.2, currentDirDeg: 90 },
        horizonsHours: [24],
      }),
      null,
      noopCb,
    );
    expect(r.strandedTotal).toBeGreaterThan(0);
    expect(r.strandedTotal).toBeLessThan(params().particles);
    // stranded ada di header snapshot
    const lastHeader = r.headers[r.headers.length - 1];
    expect(lastHeader.stranded).toBe(r.strandedTotal);
  });
});

describe('Horizon & jenis area (§3.6, §3.7, §6.5)', () => {
  test('menghitung horizon Hari 1/2/3 sekaligus; mengganti tampilan tidak mensimulasikan ulang (semua horizon ada pada satu result)', () => {
    const r = runMonteCarlo(params(), null, noopCb);
    expect(r.horizons.map((h) => h.hours)).toEqual([24, 48, 72]);
    expect(r.contourSnapshot.length).toBe(3);
    expect(r.contourEnvelope.length).toBe(3);
  }, 120000);
  test('area envelope ≥ area snapshot untuk horizon yang sama (semua horizon)', () => {
    const r = runMonteCarlo(params(), null, noopCb);
    for (const h of r.horizons) {
      expect(h.envelopeAreaNm2 + 1e-6).toBeGreaterThanOrEqual(h.snapshotAreaNm2);
    }
  }, 120000);
  test('snapshot Hari 3 ≥ snapshot Hari 1 (sebaran berkembang, toleransi kontur 5%)', () => {
    const r = runMonteCarlo(params(), null, noopCb);
    const a1 = r.horizons.find((h) => h.hours === 24)!.snapshotAreaNm2;
    const a3 = r.horizons.find((h) => h.hours === 72)!.snapshotAreaNm2;
    expect(a3).toBeGreaterThanOrEqual(a1 * 0.95);
  }, 120000);
  test('durasi simulasi otomatis: T_end = T_datum + horizon terbesar', () => {
    const r = runMonteCarlo(params({ horizonsHours: [24] }), null, noopCb);
    expect(r.tEndMs - r.tDatumMs).toBe(24 * 3600_000);
    // snapshot terakhir = T_end
    expect(r.headers[r.headers.length - 1].t).toBe(r.tEndMs);
  }, 120000);
});

describe('Fase udara (§3.5)', () => {
  test('skenario parasut: sebaran awal bergeser ke hilir angin lapisan atas', () => {
    const r = runMonteCarlo(
      params({
        skenario: 'parasut',
        incidentAltitudeFt: 10000,
        parachuteTypeId: 't10-army',
        aloftMean: { speedKts: 40, dirDeg: 90, source: 'open-meteo' },
        aerialErrorNm: 1,
      }),
      null,
      noopCb,
    );
    // angin dari timur (90°) → drift ke barat (x negatif)
    const firstXs = Array.from(r.snapX[0]);
    const meanX = firstXs.reduce((a, b) => a + b, 0) / firstXs.length;
    expect(meanX).toBeLessThan(-5); // ~40 kt × durasi turun T-10 dari 10.000 ft
    expect(r.assumptions.some((a) => a.includes('Table N-13'))).toBe(true);
  });
});
