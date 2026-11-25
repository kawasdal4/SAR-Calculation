/**
 * Test pemisahan profil Save/Load Case (AusSAR vs IAMSAR).
 * Yang diuji:
 * - normalizeCaseProfile: nilai valid/invalid/null; default POST API.
 * - isIamsarCaseState: marker payload IAMSAR; kasus lama tanpa marker
 *   (AusSAR) dan nilai null dianggap BUKAN IAMSAR.
 * - parseIamsarStorePayload: struktur valid dinormalisasi (values di-copy,
 *   snapshot salinan); struktur rusak → null (values bukan objek, array,
 *   tanpa iamsarStore, profile salah).
 */
import { describe, expect, it } from 'bun:test';
import {
  normalizeCaseProfile,
  isIamsarCaseState,
  parseIamsarStorePayload,
  CASE_PROFILE_IDS,
} from '../src/lib/sar/caseProfile';

describe('caseProfile (Save/Load Case per profil)', () => {
  it('normalizeCaseProfile menerima hanya aussar|iamsar|montecarlo', () => {
    expect(normalizeCaseProfile('aussar')).toBe('aussar');
    expect(normalizeCaseProfile('iamsar')).toBe('iamsar');
    // Profil Monte Carlo (jalur Save/Open Case layar MC — setiap akun punya
    // jalur sendiri, permintaan operator).
    expect(normalizeCaseProfile('montecarlo')).toBe('montecarlo');
    expect(normalizeCaseProfile('AusSAR')).toBeNull();
    expect(normalizeCaseProfile('worksheet')).toBeNull();
    expect(normalizeCaseProfile(undefined)).toBeNull();
    expect(normalizeCaseProfile(null)).toBeNull();
    expect(CASE_PROFILE_IDS).toEqual(['aussar', 'iamsar', 'montecarlo']);
  });

  it('isIamsarCaseState: marker profile=iamsar; kasus lama tanpa marker = AusSAR', () => {
    expect(isIamsarCaseState({ profile: 'iamsar', iamsarStore: {} })).toBe(true);
    // Kasus lama: blob worksheet AusSAR tanpa marker.
    expect(isIamsarCaseState({ awa: {}, asw: {}, datum: {} })).toBe(false);
    expect(isIamsarCaseState(null)).toBe(false);
    expect(isIamsarCaseState('string')).toBe(false);
    expect(isIamsarCaseState({ profile: 'aussar' })).toBe(false);
  });

  it('parseIamsarStorePayload valid → IamsarFormStore utuh (values/overrides/snapshots)', () => {
    const store = parseIamsarStorePayload({
      profile: 'iamsar',
      iamsarStore: {
        values: { 'k13.lat': '-6.25', 'awa.A.1-r1-dir': '250' },
        overrides: [{ key: 'k13.lat', value: '-6.3', reason: 'operator', at: 1 }],
        snapshots: { 'iamsar-k13-datum': 'x' },
      },
    });
    expect(store).not.toBeNull();
    expect(store?.values['k13.lat']).toBe('-6.25');
    expect(store?.overrides.length).toBe(1);
    expect(store?.snapshots['iamsar-k13-datum']).toBe('x');
  });

  it('parseIamsarStorePayload menolak struktur rusak / marker salah', () => {
    expect(parseIamsarStorePayload({ profile: 'iamsar' })).toBeNull();
    expect(parseIamsarStorePayload({ profile: 'iamsar', iamsarStore: 'string' })).toBeNull();
    expect(parseIamsarStorePayload({ profile: 'iamsar', iamsarStore: { values: [] } })).not.toBeNull();
    expect(parseIamsarStorePayload({ profile: 'iamsar', iamsarStore: { values: 'x' } }).values).toEqual({});
    expect(parseIamsarStorePayload({ profile: 'aussar', iamsarStore: {} })).toBeNull();
    expect(parseIamsarStorePayload(null)).toBeNull();
  });
});
