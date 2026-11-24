/**
 * Test GUARD COASTAL TWC (instruksi K-23/K-24; spesifikasi klasifikasi §4.1):
 * di perairan pesisir (daratan < 25 NM dan kedalaman < 300 ft), sea current
 * dari atlas/seasonal tidak otomatis layak — wajib data lokal tervalidasi;
 * bila tidak ada, kosongkan SC dan gunakan TC + WC.
 */
import { describe, expect, test } from 'bun:test';
import { computeIamsarTwc, type IamsarTwcInput } from '../../src/methods/iamsar/engine/twcK22';

const emptyVec = { dir: '', spd: '', err: '' };

const baseInput: IamsarTwcInput = {
  path: 'computed',
  observed: emptyVec,
  components: [
    { dir: '90', spd: '0.5', err: '0.3' }, // TC
    { dir: '45', spd: '0.8', err: '0.3' }, // SC
    { dir: '120', spd: '0.4', err: '0.3' }, // WC
    emptyVec, // OWC
  ],
};

describe('TWC coastal guard (K-23/K-24)', () => {
  test('pesisir <25 NM & <300 ft + atlas/seasonal → peringatan + advisory exclude SC', () => {
    const r = computeIamsarTwc({
      ...baseInput,
      coastal: { distanceFromLandNm: 10, depthFt: 150, seaCurrentSource: 'model_atlas_seasonal' },
    });
    expect(r.computed).not.toBeNull();
    expect(r.seaCurrentAdvisory).toBe('exclude-sc-or-use-local-validated');
    expect(r.warnings[0]).toContain('GUARD COASTAL');
    expect(r.warnings[0]).toContain('TC + WC');
  });

  test('sumber lokal tervalidasi → peringatan lembut, tanpa advisory exclude', () => {
    const r = computeIamsarTwc({
      ...baseInput,
      coastal: { distanceFromLandNm: 10, depthFt: 150, seaCurrentSource: 'local_validated' },
    });
    expect(r.seaCurrentAdvisory).toBeNull();
    expect(r.warnings[0]).toContain('lokal tervalidasi');
  });

  test('di luar threshold (≥25 NM atau ≥300 ft) → tanpa guard', () => {
    const r1 = computeIamsarTwc({
      ...baseInput,
      coastal: { distanceFromLandNm: 40, depthFt: 150, seaCurrentSource: 'model_atlas_seasonal' },
    });
    const r2 = computeIamsarTwc({
      ...baseInput,
      coastal: { distanceFromLandNm: 10, depthFt: 600, seaCurrentSource: 'model_atlas_seasonal' },
    });
    expect(r1.warnings).toEqual([]);
    expect(r2.warnings).toEqual([]);
    expect(r1.seaCurrentAdvisory).toBeNull();
  });

  test('tanpa konteks coastal → perilaku lama tidak berubah (kompatibel)', () => {
    const r = computeIamsarTwc(baseInput);
    expect(r.warnings).toEqual([]);
    expect(r.computed).not.toBeNull();
  });
});
