/**
 * W2 — uji logika murni WS2 saat ini (API `resolveWs2SweepWidth` + kelas
 * objek N-7). Golden dipertahankan dari test lama yang menargetkan API panel
 * lama (`computeWs2Results` — sudah dihapus dari state WS2): liferaft-6
 * @15 NM, moderate → Wu 6.2, fw 0.5, W 3.1 NM.
 *
 * Rantai usaha/alokasi App. L (Z, Zta, fZ/E², Fs optimal, Ro/Ao/Co/So,
 * golden F/V SAMPLE 5193.5) kini milik engine L-1/L-7 dan diuji golden App. Q
 * di tests/methods/iamsarBatch2.test.ts serta tests/methods/iamsarZta*.test.ts.
 */
import { describe, expect, test } from 'bun:test';
import {
  IAMSAR_WS2_DEFAULTS,
  objectClassN7,
  resolveWs2SweepWidth,
  type IamsarWs2Inputs,
  type Ws2SweepWidthResolution,
} from '../../src/lib/sar/iamsarWs2State';

/** Keputusan kartu marine sah (klasifikasi N-4 dikonfirmasi, fatigue dinilai). */
function marineInputs(overrides: Partial<IamsarWs2Inputs> = {}): IamsarWs2Inputs {
  return {
    ...IAMSAR_WS2_DEFAULTS,
    platform: 'marine',
    altitudeFt: '',
    surfaceN4ClassificationConfirmed: true,
    surfaceN4ClassificationRationale: 'fixture N-4',
    fatigueAssessment: 'not-significant',
    weatherPolicyBand: 'not-selected',
    weatherPolicyApprovedForSignature: '',
    weatherPolicyRationale: '',
    visibilityPolicy: 'not-selected',
    visibilityPolicyApprovedForNm: '',
    visibilityPolicyRationale: '',
    ...overrides,
  };
}

/** Panggil resolver dengan input kartu + data kasus (pola yang sama kartu WS2). */
function resolve(
  inputs: IamsarWs2Inputs,
  linked: { object?: string; visibilityNm?: string; weather?: string } = {},
): Ws2SweepWidthResolution {
  return resolveWs2SweepWidth({
    platform: inputs.platform,
    searchEnvironment: 'maritime',
    object: (linked.object ?? 'liferaft-6') as Ws2SweepWidthResolution extends never ? never : Parameters<typeof resolveWs2SweepWidth>[0]['object'],
    altitudeFt: '',
    visibilityNm: linked.visibilityNm ?? '15',
    weather: (linked.weather ?? 'moderate') as 'calm' | 'moderate' | 'severe' | '',
    speedKts: '',
    fatigueAssessment: inputs.fatigueAssessment,
    surfaceN4ClassificationConfirmed: inputs.surfaceN4ClassificationConfirmed,
    surfaceN4ClassificationRationale: inputs.surfaceN4ClassificationRationale,
    visibilityPolicy: inputs.visibilityPolicy,
    visibilityPolicyApprovedForNm: inputs.visibilityPolicyApprovedForNm,
    visibilityPolicyRationale: inputs.visibilityPolicyRationale,
  });
}

describe('W2 — kelas objek & fatigue (parity N-7/L-3)', () => {
  test('kelas objek N-7: piw/raft/perahu <10 m vs lainnya', () => {
    expect(objectClassN7('liferaft-6')).toBe('piw-raft-small-boat');
    expect(objectClassN7('piw')).toBe('piw-raft-small-boat');
    expect(objectClassN7('boat-12m')).toBe('other');
    expect(objectClassN7('boat-24m')).toBe('other');
  });

  test('ff kelelahan: 0.9 bila signifikan, else 1.0', () => {
    const significant = resolve(marineInputs({ fatigueAssessment: 'significant' }));
    expect(significant.status).toBe('ready');
    if (significant.status === 'ready') {
      expect(significant.output.fatigueFactor).toBe(0.9);
      expect(significant.output.correctedSweepWidthNm).toBeCloseTo(6.2 * 0.5 * 0.9, 6);
    }
    const notSignificant = resolve(marineInputs({ fatigueAssessment: 'not-significant' }));
    expect(notSignificant.status).toBe('ready');
    if (notSignificant.status === 'ready') {
      expect(notSignificant.output.fatigueFactor).toBe(1.0);
    }
  });
});

describe('W2 — sweep width (Tabel N-4 × N-7, golden liferaft-6 @15 moderate)', () => {
  test('default golden: liferaft-6 @15 NM, moderate → Wu 6.2, fw 0.5, W 3.1 NM', () => {
    const r = resolve(marineInputs());
    expect(r.status).toBe('ready');
    if (r.status === 'ready') {
      expect(r.output.table).toBe('N-4');
      expect(r.output.wuNm).toBe(6.2);
      expect(r.output.weatherFactor).toBe(0.5);
      expect(r.output.fatigueFactor).toBe(1.0);
      expect(r.output.correctedSweepWidthNm).toBeCloseTo(3.1, 6);
    }
  });

  test('visibilitas tak valid → visibility-required (tanpa nilai karangan)', () => {
    const r = resolve(marineInputs(), { visibilityNm: 'x' });
    expect(r.status).toBe('visibility-required');
  });

  test('fatigue belum dinilai → fatigue-required (fail-closed)', () => {
    const r = resolve(marineInputs({ fatigueAssessment: 'not-assessed' }));
    expect(r.status).toBe('fatigue-required');
  });

  test('klasifikasi N-4 belum dikonfirmasi → classification-required', () => {
    const r = resolve(marineInputs({
      surfaceN4ClassificationConfirmed: false,
      surfaceN4ClassificationRationale: '',
    }));
    expect(r.status).toBe('classification-required');
  });
});
