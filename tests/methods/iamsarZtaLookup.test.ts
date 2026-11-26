/**
 * Test wiring lookup Appendix N ke worksheet Zta (L-1 baris 8/9/10) —
 * spesifikasi panduan §5.2 + klasifikasi §9: tabel dipilih menurut platform
 * + lingkungan operasi fasilitas; nilai manual selalu menang; tanpa
 * interpolasi (band/altitude snapped; N-9 "—" → fail-closed).
 */
import { describe, expect, test } from 'bun:test';
import { computeIamsarZta, type IamsarZtaInput } from '../../src/methods/iamsar/engine/ztaL1';
import { resolveZtaFactors } from '../../src/methods/iamsar/ztaLookup';

const col = (wu = '', fw = '', fv = '') => ({
  designation: 'A-1', facility: 'FAC', v: '120', endurance: '5', daylight: '6',
  altitude: '', wu, fw, fv, ff: '',
});

describe('resolveZtaFactors (Appendix N → Zta baris 8/9/10)', () => {
  test('merchant vessel: Wu N-4 + fw N-7 + fv=1.0 (AT-18)', () => {
    const r = resolveZtaFactors({
      platform: 'merchant_vessel', object: 'piw', visibilityNm: 5,
      weatherBand: 'moderate', objectClassN7: 'piw-raft-small-boat',
    });
    expect(r.wuNm).toBe(0.5);
    expect(r.fwNm).toBe(0.5);
    expect(r.fvNm).toBe(1);
    expect(r.errors).toEqual([]);
    expect(r.sources.join()).toContain('N-4');
    expect(r.sources.join()).toContain('N-7');
    expect(r.sources.join()).toContain('fv = 1.0');
  });

  test('helicopter over water: Wu N-5 + fv N-8 band eksplisit', () => {
    const r = resolveZtaFactors({
      platform: 'helicopter', object: 'ship-gt91m', visibilityNm: 15, altitudeFt: 1000,
      weatherBand: 'calm', objectClassN7: 'other',
      objectClassN8: 'piw', speedBandN8: 90,
    });
    // Table N-5 'ship-gt91m' @1000 ft kolom vis 15 NM = 22.2 NM (tercetak).
    expect(r.wuNm).toBe(22.2);
    expect(r.fvNm).toBe(1.0);
    expect(r.errors).toEqual([]);
  });

  test('fixed-wing tanpa N-8 band → fv null fail-closed (tanpa tebak)', () => {
    const r = resolveZtaFactors({
      platform: 'fixed_wing', object: 'piw', visibilityNm: 5, altitudeFt: 500,
      weatherBand: 'calm', objectClassN7: 'other',
    });
    expect(r.wuNm).not.toBeNull();
    expect(r.fvNm).toBeNull();
    expect(r.errors.join()).toContain('N-8');
  });

  test('land visual: Wu N-9 + ft N-10 + fv=1.0; N-9 "—" → fail-closed', () => {
    const ok = resolveZtaFactors({
      platform: 'land_visual', object: 'person', visibilityNm: 10, altitudeFt: 1000,
      objectN10: 'person', terrainBandN10: 'moderate',
    });
    expect(ok.fwNm).toBe(0.3); // N-10 person moderate (tercetak)
    expect(ok.fvNm).toBe(1);
    expect(ok.wuNm).not.toBeNull();
    expect(ok.errors).toEqual([]);
    // person tanpa baris 1500/2000 ft di Table N-9 → null + alasan, bukan interpolasi.
    const bad = resolveZtaFactors({
      platform: 'land_visual', object: 'person', visibilityNm: 3, altitudeFt: 1600,
      objectN10: 'person', terrainBandN10: 'light',
    });
    expect(bad.errors.join()).toContain('N-9');
    expect(bad.wuNm).toBeNull();
  });

  test('objek tak dikenal → error fail-closed, tanpa nilai karangan', () => {
    const r = resolveZtaFactors({
      platform: 'merchant_vessel', object: 'drone-x', visibilityNm: 5,
      weatherBand: 'calm', objectClassN7: 'other',
    });
    expect(r.errors.length).toBeGreaterThan(0);
    expect(r.wuNm).toBeNull();
  });
});

describe('computeIamsarZta dengan lookup (manual menang)', () => {
  const mkInput = (wu: string, fw: string, fv: string, lookup?: IamsarZtaInput['columns'][number]['lookup']): IamsarZtaInput => ({
    columns: [{ ...col(wu, fw, fv), lookup }],
    unit: 'feet',
  });

  test('lookup mengisi kolom kosong → Z terhitung + sumber tercatat', () => {
    const r = computeIamsarZta(
      mkInput('', '', '', {
        platform: 'merchant_vessel', object: 'piw', visibilityNm: 5,
        weatherBand: 'moderate', objectClassN7: 'piw-raft-small-boat',
      }),
      null,
    );
    // W mentah = 0.5 × 0.5 × 1 × 1 = 0.25 NM → dibulatkan 1 desimal = 0.3
    // (aturan pembulatan App. Q sebelum Z); T = 0.85×5 = 4.25; Z = 120×4.25×0.3 = 153.0.
    expect(r.columns[0].wNm).toBeCloseTo(0.3, 10);
    expect(r.columns[0].zNm2).toBeCloseTo(153, 10);
    expect(r.columns[0].lookupSources.length).toBe(3);
    expect(r.ztaNm2).toBeCloseTo(153, 10);
  });

  test('nilai manual menang atas lookup (tidak ada overwrite diam-diam)', () => {
    const r = computeIamsarZta(
      mkInput('2.0', '1.0', '', {
        platform: 'merchant_vessel', object: 'piw', visibilityNm: 5,
        weatherBand: 'moderate', objectClassN7: 'piw-raft-small-boat',
      }),
      null,
    );
    expect(r.columns[0].wNm).toBeCloseTo(2.0, 10);
    expect(r.columns[0].lookupSources.length).toBe(3);
  });

  test('tanpa lookup → perilaku lama utuh (kompatibel)', () => {
    const r = computeIamsarZta(mkInput('1.0', '1.0', ''), null);
    expect(r.columns[0].lookupSources).toEqual([]);
    expect(r.columns[0].lookupErrors).toEqual([]);
    expect(r.columns[0].zNm2).toBeCloseTo(120 * 4.25 * 1.0, 10);
  });
});
