import { describe, expect, it } from 'bun:test';
import { emptyAssetPatternPlan } from '../src/methods/iamsar/assetPattern';
import { EMPTY_IAMSAR_OPERATION_GROUP, validateIamsarMultiUnit, type IamsarMultiUnit } from '../src/methods/iamsar/multiUnit';

const group = (method: 'flow' | 'independent-sector' | 'visual') => ({ ...EMPTY_IAMSAR_OPERATION_GROUP, mode: 'multi' as const, method, operationId: 'OP-1' });
const unit = (id: string, type: string, patch: Partial<IamsarMultiUnit['plan']> = {}): IamsarMultiUnit => ({
  id, name: id, type, plan: { ...emptyAssetPatternPlan(id), callSign: id, code: 'PS', subAreaId: id, orientationDeg: 45, searchAltitudeM: 600, commenceTime: '10:00', searchSequence: 1, ...patch },
});

describe('IAMSAR multi-unit coordination checks', () => {
  it('accepts coordinated adjacent PS assignments with 150 m altitude separation and ACO', () => {
    const units = [unit('a1', 'fixed-wing-aircraft'), unit('a2', 'helicopter', { searchAltitudeM: 750, commenceTime: '10:10' })];
    expect(validateIamsarMultiUnit({ ...group('flow'), aco: 'ACO-1' }, units)).toEqual([
      'Periksa pada peta bahwa sub-area benar-benar adjacent tanpa gap/overlap, CSP terpisah, arah creep sama, dan urutan aircraft pertama sesuai IAMSAR 7.5.5. Pemeriksaan otomatis belum menyertifikasi topologi area.',
    ]);
  });

  it('warns when Flow aircraft have uncoordinated bearings or insufficient vertical separation', () => {
    const units = [unit('a1', 'fixed-wing-aircraft'), unit('a2', 'fixed-wing-aircraft', { orientationDeg: 90, searchAltitudeM: 650 })];
    const warnings = validateIamsarMultiUnit(group('flow'), units);
    expect(warnings.some((item) => item.includes('alignment'))).toBe(true);
    expect(warnings.some((item) => item.includes('150 m'))).toBe(true);
    expect(warnings.some((item) => item.includes('ACO'))).toBe(true);
  });

  it('limits Independent Sector Search to one aircraft and one vessel', () => {
    const units = [unit('a1', 'fixed-wing-aircraft', { code: 'VS' }), unit('a2', 'helicopter', { code: 'VS' }), unit('v1', 'rescue-vessel', { code: 'VS' })];
    expect(validateIamsarMultiUnit(group('independent-sector'), units).some((item) => item.includes('satu aircraft dan satu vessel'))).toBe(true);
  });

  it('keeps OS fail-closed unless both planner overrides exist', () => {
    const warnings = validateIamsarMultiUnit(group('visual'), [unit('a1', 'fixed-wing-aircraft', { code: 'OS' }), unit('v1', 'rescue-vessel')]);
    expect(warnings.some((item) => item.includes('fail-closed'))).toBe(true);
  });
});
