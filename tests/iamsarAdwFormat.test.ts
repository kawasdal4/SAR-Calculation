/**
 * Test format worksheet IAMSAR (permintaan operator):
 *  1. Koordinat seragam DMS (derajat-menit-detik) — tanpa huruf belahan.
 *  2. A.1/C.2/C.11 ADW: jam HHMM murni (Z tercetak template — tidak double),
 *     tanggal format Basarnas "17 Nov 2026" tanpa jam + geser hari konversi.
 *  3. Sanitasi isian AI di bridge: "0656 Z"/"15.56 WIT" → HHMM; tanggal
 *     berisi jam → label Basarnas (tanpa jam).
 */
import { describe, expect, it } from 'bun:test';
import { formatDmsDisplay, formatDmsFull, formatDmsPair, formatCoordDisplay } from '../src/methods/iamsar/forms/overlay';
import {
  formatBasarnasDateLabel,
  formatBasarnasDateParts,
  shiftBasarnasDateLabel,
  toBasarnasTimeFormat,
} from '../src/methods/aussar/aswTime';
import { sanitizeIamsarAdwDateTime, sanitizeIamsarCoordinates } from '../src/lib/sar/iamsarAiBridge';

describe('formatDmsDisplay — DMS ber-simbol seragam worksheet IAMSAR', () => {
  it('contoh operator “06° 30’ 50” S”: lat pad 2 digit; lng pad 3 digit; detik bulat dinormalisasi', () => {
    // 6.513889 = 06° 30' 50" — persis contoh operator (S → lintang negatif)
    expect(formatDmsFull(6.513889, 'lat')).toBe("06° 30' 50\" N");
    expect(formatDmsFull(-6.513889, 'lat')).toBe("06° 30' 50\" S");
    expect(formatDmsFull(105.0625, 'lng')).toBe("105° 03' 45\" E");
    expect(formatDmsPair(-6.513889, 105.0625)).toBe("06° 30' 50\" S - 105° 03' 45\" E");
    expect(formatDmsDisplay(-6.8689, 'lat').text).toBe("06° 52' 08\"");
    expect(formatDmsDisplay(-6.8689, 'lat').hemi).toBe('S');
    expect(formatDmsDisplay(-133.89667, 'lng').text).toBe("133° 53' 48\"");
    expect(formatDmsDisplay(-133.89667, 'lng').hemi).toBe('W');
    // pembulatan 59.9″ → menit naik
    expect(formatDmsDisplay(37 + 10 / 60 + 59.9 / 3600, 'lat').text).toBe("37° 11' 00\"");
  });

  it('formatCoordDisplay: input desimal/DM/DMS → DMS ber-simbol tanpa huruf belahan', () => {
    expect(formatCoordDisplay('-6.8689S', 'lat')).toEqual({ text: "06° 52' 08\"", hemi: 'S' });
    expect(formatCoordDisplay('065-45', 'lng')).toEqual({ text: "065° 45' 00\"", hemi: 'E' });
    expect(formatCoordDisplay('065-45W', 'lng')).toEqual({ text: "065° 45' 00\"", hemi: 'W' });
    // Format penuh operator (simbol + spasi + belahan) juga di-parse.
    expect(formatCoordDisplay("06° 30' 50\" S", 'lat')).toEqual({ text: "06° 30' 50\"", hemi: 'S' });
  });
});

describe('formatBasarnasDateLabel — tanggal tanpa jam', () => {
  it('ISO & nama bulan → "17 Nov 2026"', () => {
    expect(formatBasarnasDateLabel('2026-11-17')).toBe('17 Nov 2026');
    expect(formatBasarnasDateLabel('17 November 2026')).toBe('17 Nov 2026');
    expect(formatBasarnasDateLabel('18 Nov 2026')).toBe('18 Nov 2026');
  });
  it('tanggal berisi jam → tetap tanggal saja (jam tidak ikut)', () => {
    expect(formatBasarnasDateLabel('17 November 2026 15.56 WIT')).toBeNull();
  });
  it('slash ambigu tidak ditebak', () => {
    expect(formatBasarnasDateLabel('03/12/2024')).toBeNull();
  });
  it('geser hari lintas bulan (UTC)', () => {
    expect(shiftBasarnasDateLabel('1 Januari 2027', -1)).toBe('31 Des 2026');
    expect(shiftBasarnasDateLabel('17 Nov 2026', 1)).toBe('18 Nov 2026');
    expect(shiftBasarnasDateLabel('17 Nov 2026', 0)).toBeNull();
  });
  it('formatBasarnasDateParts pad bulan pendek Indonesia', () => {
    expect(formatBasarnasDateParts(2026, 8, 9)).toBe('9 Agu 2026');
  });
});

describe('sanitasi bridge A.1 — anti double Z / tanggal tanpa jam', () => {
  it('jam "0656 Z" / "0656Z" / "06.56" → HHMM murni', () => {
    expect(sanitizeIamsarAdwDateTime({ 'adw.A.1-time': '0656 Z' })['adw.A.1-time']).toBe('0656');
    expect(sanitizeIamsarAdwDateTime({ 'adw.A.1-time': '06:56' })['adw.A.1-time']).toBe('0656');
    expect(sanitizeIamsarAdwDateTime({ 'adw.A.1-time': '0656' })['adw.A.1-time']).toBe('0656');
  });
  it('jam dengan zona non-UTC dikonversi (15.56 WIT → 0656 dengan tanggal fallback)', () => {
    const out = sanitizeIamsarAdwDateTime({
      'adw.A.1-time': '15.56 WIT',
      'adw.A.1-date': '17 Nov 2026',
    });
    expect(out['adw.A.1-time']).toBe('0656'); // 15.56 WIT = 06.56 UTC
  });
  it('tanggal ISO/panjang → format Basarnas MMDD numerik tanpa jam (27 Maret → "0327")', () => {
    expect(sanitizeIamsarAdwDateTime({ 'adw.A.1-date': '2026-11-17' })['adw.A.1-date']).toBe('1117');
    expect(sanitizeIamsarAdwDateTime({ 'adw.C.2-date': '18 November 2026' })['adw.C.2-date']).toBe('1118');
    // tanggal panjang apa pun → MMDD kanonik (format lama "17 Nov 2026" ikut dinormalkan)
    expect(sanitizeIamsarAdwDateTime({ 'adw.A.1-date': '17 Nov 2026' })['adw.A.1-date']).toBe('1117');
    expect(sanitizeIamsarAdwDateTime({ 'datum.A.2-date': '27 Maret 2026' })['datum.A.2-date']).toBe('0327');
  });
  it('nilai lain tidak tersentuh', () => {
    const out = sanitizeIamsarAdwDateTime({ 'adw.pass.B.1': '12000', 'adw.object': 'PK-TAL' });
    expect(out['adw.pass.B.1']).toBe('12000');
    expect(out['adw.object']).toBe('PK-TAL');
  });
  it('toBasarnasTimeFormat tetap MMDD.HHMM (sumber konversi Hitung Dasar)', () => {
    expect(toBasarnasTimeFormat('17 Nov 2026 15.56 WIT')).toBe('1117.0656');
  });
});

describe('sanitasi koordinat bridge — DMS kanonik worksheet IAMSAR', () => {
  it('desimal / DM / DMS ber-simbol → "06° 30\' 50\\" S" kanonik', () => {
    const out = sanitizeIamsarCoordinates({
      'adw.A.2-lat': '-6.513889',
      'adw.A.2-lng': '105.0625',
      lat: '-6.513889',
      lng: '105.0625E',
      'eg.lat': '06° 30\' 50" S',
      'ea.leftLat': '06-30-50S',
    });
    expect(out['adw.A.2-lat']).toBe("06° 30' 50\" S");
    expect(out['adw.A.2-lng']).toBe("105° 03' 45\" E");
    expect(out.lat).toBe("06° 30' 50\" S");
    expect(out.lng).toBe("105° 03' 45\" E");
    expect(out['eg.lat']).toBe("06° 30' 50\" S");
    expect(out['ea.leftLat']).toBe("06° 30' 50\" S");
  });
  it('kunci non-koordinat & teks tak valid tidak disentuh', () => {
    const out = sanitizeIamsarCoordinates({
      'adw.pass.B.1': '12000',
      'adw.A.2-lat': 'sedang mengetik',
    });
    expect(out['adw.pass.B.1']).toBe('12000');
    expect(out['adw.A.2-lat']).toBe('sedang mengetik');
  });
});
