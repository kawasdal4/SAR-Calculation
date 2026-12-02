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
import { buildWs2Overlays, buildWs3Overlays, buildWs8Overlays, composeSruPlatformDisplay } from '../src/methods/aussar/originalWorksheets';
import { AUS_SAR_BOXES } from '../src/methods/aussar/ausSarBoxes';

const displayOf = (values: ReturnType<typeof buildWs8Overlays>, box: string): string =>
  values.find((v) => v.box === box)?.display ?? '';

const valueOf = (values: ReturnType<typeof buildWs8Overlays>, id: string) =>
  values.find((v) => v.id === id);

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

describe('Klik nilai overlay WS8 → panel verifikasi scroll + blink sel rujukan', () => {
  test('colKey Wu WS8 = kunci komposit kolom Table I-3/I-4 (eye:vis)', () => {
    const values = buildWs8Overlays({
      target: 'raft6', eyeHeight: '14', visibilityKm: '10',
      windKts: 10, fatigue: 'No', searchNumber: 1, vesselSpeedKts: 10, areaAoNm2: 50,
    });
    // Eye 8 ft → kolom '8:10' (Table I-3), eye 14 ft → '14:10', MERSHIP → vis
    // polos '10' (Table I-4). Tanpa ini sel blink tidak ketemu → panel tidak
    // scroll & tidak blink (keluhan operator).
    expect(valueOf(values, 'wu-8')?.request?.colKey).toBe('8:10');
    expect(valueOf(values, 'wu-14')?.request?.colKey).toBe('14:10');
    expect(valueOf(values, 'wu-MERSHIP')?.request?.colKey).toBe('10');
    // Row key tetap id target (baris Table I-3/I-4).
    expect(valueOf(values, 'wu-14')?.request?.rowKey).toBe('raft6');
  });
});

describe('Nilai POD ber-% dan Search Hours ber-jam (lembar asli WS 2/3/8)', () => {
  test('WS2 — POD "xx.xx%" + T "x.x jam" + Total Search Hours Available "x.x jam"', () => {
    const values = buildWs2Overlays({
      platform: 'helicopter', tasKts: 90, target: 'raft6', visibilityIndex: 2,
      windKts: 10, fatigue: 'No', searchNumber: 1, areaAoNm2: 120,
      hoursAvailable: 4.5,
    });
    const pod = valueOf(values, 'pod-1000')?.display ?? '';
    expect(pod).toMatch(/^\d+\.\d{2}%$/);
    const t = valueOf(values, 't-1000')?.display ?? '';
    expect(t).toMatch(/^\d+\.\d jam$/);
    expect(displayOf(values, 'hdr-hours')).toBe('4.5 jam');
  });

  test('WS3 — POD "xx.xx%" + T "x.x jam" + hdr-spd "x.x jam"', () => {
    const values = buildWs3Overlays({
      platform: 'fixed-wing', target: 'person', visibilityKm: 20,
      vegetation: '15-60', fatigue: 'No', searchNumber: 1,
      searchSpeedKts: 100, areaA: 50, hoursAvailable: 2.2,
    });
    const pod = valueOf(values, 'pod-500')?.display ?? '';
    expect(pod).toMatch(/^\d+\.\d{2}%$/);
    const t = valueOf(values, 't-500')?.display ?? '';
    expect(t).toMatch(/^\d+\.\d jam$/);
    expect(displayOf(values, 'hdr-spd')).toBe('2.2 jam');
  });

  test('WS8 — POD "xx.xx%" + T "x.x jam" + hdr-hours "x.x jam"', () => {
    const values = buildWs8Overlays({
      target: 'raft6', eyeHeight: '14', visibilityKm: '10',
      windKts: 10, fatigue: 'No', searchNumber: 1, vesselSpeedKts: 10,
      areaAoNm2: 50, hoursAvailable: 6,
    });
    const pod = valueOf(values, 'pod-14')?.display ?? '';
    expect(pod).toMatch(/^\d+\.\d{2}%$/);
    const t = valueOf(values, 't-14')?.display ?? '';
    expect(t).toMatch(/^\d+\.\d jam$/);
    expect(displayOf(values, 'hdr-hours')).toBe('6.0 jam');
  });
});

describe('Kotak header Search Object rata kiri (nilai dekat labelnya)', () => {
  test('ws2 & ws8 hdr-object membawa align start', () => {
    expect(AUS_SAR_BOXES.ws2['hdr-object']?.align).toBe('start');
    expect(AUS_SAR_BOXES.ws8['hdr-object']?.align).toBe('start');
  });
});
