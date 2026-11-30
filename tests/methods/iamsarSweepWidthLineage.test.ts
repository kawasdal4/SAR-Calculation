import { describe, expect, test } from 'bun:test';
import { computeCorrectedSweepWidthNm } from '../../src/methods/iamsar/sweepWidthN';
import { lookupWuN9 } from '../../src/methods/iamsar/sweepWidthN';
import { lookupFtN10 } from '../../src/methods/iamsar/podEffort';
import { computeIamsarZta } from '../../src/methods/iamsar/engine/ztaL1';

describe('IAMSAR land sweep width to Zta calculation lineage', () => {
  test('N-9/N-10/fv/ff each have one owner; final W is consumed once by Zta', () => {
    const wu = lookupWuN9('person', 1000, 5);
    const ft = lookupFtN10('person', 'moderate');
    const fv = 1.0;
    const ff = 0.9;
    expect(wu).toBe(0.4);
    expect(ft).toBe(0.3);

    const finalW = computeCorrectedSweepWidthNm(wu!, ft, fv * ff);
    const calculationId = 'land:1:person:1000:5:moderate:0.9:0.108';
    expect(finalW).toBeCloseTo(0.108, 12); // Wu × ft × fv × ff, once each.

    const zta = computeIamsarZta({ unit: 'NM', columns: [{
      designation: 'SRU-L1', facility: 'Land team', v: '10', endurance: '4', daylight: '3', altitude: '1000',
      // Zta must ignore these legacy factor fields when the authoritative W is present.
      wu: String(wu), fw: String(ft), fv: '0.5', ff: '0.9',
      authoritativeSweepWidthNm: String(finalW), sweepWidthCalculationId: calculationId,
    }] }, null);

    expect(zta.columns[0].wRawNm).toBeCloseTo(finalW, 12); // transferred W unchanged before L-1 display rounding.
    expect(zta.columns[0].sweepWidthCalculationId).toBe(calculationId);
    expect(zta.columns[0].tH).toBeCloseTo(0.85 * 3, 12); // 85% allowance once.
    expect(zta.columns[0].wNm).toBe(0.1); // existing Appendix Q one-decimal bar-12 convention.
    expect(zta.columns[0].zNm2).toBeCloseTo(10 * (0.85 * 3) * 0.1, 12); // one Z for the assignment.
    expect(zta.ztaNm2).toBeCloseTo(zta.columns[0].zNm2!, 12); // assignment included once.
  });

  test('environment switch with missing Land W blocks stale maritime/legacy W', () => {
    const zta = computeIamsarZta({ unit: 'NM', columns: [{
      designation: 'SRU-L1', facility: 'Land team', v: '10', endurance: '4', daylight: '3', altitude: '1000',
      wu: '9', fw: '0.9', fv: '1', ff: '1', authoritativeSweepWidthNm: '',
    }] }, null);
    expect(zta.columns[0].wRawNm).toBeNull();
    expect(zta.columns[0].zNm2).toBeNull();
    expect(zta.ztaNm2).toBeNull();
  });
});
