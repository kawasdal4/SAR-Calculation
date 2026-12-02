/**
 * UJI HEADER LEMBAR ASLI WS 2/WS 8 (K-3/K-9) + catatan pembulatan B.7 ADW.
 *
 * Permintaan operator:
 *  - Header Search Platform = 'jenis SRU<spasi>Call Sign' (mis. Helikopter HR-3604).
 *  - Header Search Platform TAS dengan satuan ('90 knots').
 *  - Header Wind: blank ganda arah (3 digit) + laju. WS2 = angin SOAL KASUS
 *    (fallback ASW); WS8 = HASIL ASW (fallback angin kasus).
 *  - Header Search Object WS8 = label terbaca (mekanisme targetMeta WS2).
 */
import { describe, expect, test } from 'bun:test';
import { buildWs2Overlays, buildWs8Overlays, composeSruPlatformDisplay } from '../src/methods/aussar/originalWorksheets';

const displayOf = (values: ReturnType<typeof buildWs8Overlays>, box: string): string =>
  values.find((v) => v.box === box)?.display ?? '';

describe('Header Search Platform — jenis + call sign', () => {
  test('komposisi jenis SRU + call sign', () => {
    expect(composeSruPlatformDisplay('helicopter', 'HR-3604')).toBe('Helikopter HR-3604');
    expect(composeSruPlatformDisplay('rescue-vessel', 'KN SAR Drupada')).toBe('Kapal SAR KN SAR Drupada');
    expect(composeSruPlatformDisplay(undefined, 'PK-ELS', 'fixed-wing')).toBe('Pesawat fixed wing PK-ELS');
    expect(composeSruPlatformDisplay(undefined, undefined, 'helicopter')).toBe('Helikopter');
    expect(composeSruPlatformDisplay(undefined, '  ', '')).toBe('');
  });

  test('WS2: platform, TAS ber-satuan knots, object label', () => {
    const values = buildWs2Overlays({
      platform: 'helicopter', tasKts: 90, target: 'raft6', visibilityIndex: 2,
      sruName: 'HR-3604', assetType: 'helicopter',
    });
    expect(displayOf(values, 'hdr-platform')).toBe('Helikopter HR-3604');
    expect(displayOf(values, 'hdr-tas')).toBe('90 knots');
    expect(displayOf(values, 'hdr-object')).toBe('Raft 6 person');
  });

  test('WS8: platform kapal + object label (mekanisme targetMeta WS2)', () => {
    const values = buildWs8Overlays({
      target: 'raft6', eyeHeight: '14', visibilityKm: '10',
      sruName: 'KN SAR Drupada', assetType: 'rescue-vessel',
    });
    expect(displayOf(values, 'hdr-platform')).toBe('Kapal SAR KN SAR Drupada');
    expect(displayOf(values, 'hdr-object')).toBe('Raft 6 Person');
  });
});

describe('Header Wind blank ganda (arah/laju)', () => {
  test('WS2 memakai angin SOAL KASUS (fallback ASW bila kasus kosong)', () => {
    const kasus = buildWs2Overlays({
      platform: 'helicopter', tasKts: 90,
      windKts: 9.4, windDirFrom: 77,
      caseWindKts: 20, caseWindDirFrom: 55,
    });
    expect(displayOf(kasus, 'hdr-wind-dir')).toBe('055°');
    expect(displayOf(kasus, 'hdr-wind')).toBe('20');

    const fallback = buildWs2Overlays({ platform: 'helicopter', tasKts: 90, windKts: 9.4, windDirFrom: 77 });
    expect(displayOf(fallback, 'hdr-wind-dir')).toBe('077°');
    expect(displayOf(fallback, 'hdr-wind')).toBe('9');
  });

  test('WS8 memakai HASIL ASW (fallback angin kasus bila ASW kosong)', () => {
    const asw = buildWs8Overlays({
      target: 'raft6',
      windKts: 9.4, windDirFrom: 77, caseWindKts: 20, caseWindDirFrom: 55,
    });
    expect(displayOf(asw, 'hdr-wind-dir')).toBe('077°');
    expect(displayOf(asw, 'hdr-wind')).toBe('9');

    const fallback = buildWs8Overlays({ target: 'raft6', caseWindKts: 20, caseWindDirFrom: 55 });
    expect(displayOf(fallback, 'hdr-wind-dir')).toBe('055°');
    expect(displayOf(fallback, 'hdr-wind')).toBe('20');
  });
});
