/**
 * Test format worksheet IAMSAR (permintaan operator):
 *  1. Koordinat seragam DMS (derajat-menit-detik) — tanpa huruf belahan.
 *  2. A.1/C.2/C.11 ADW: jam HHMM murni (Z tercetak template — tidak double),
 *     tanggal format Basarnas "17 Nov 2026" tanpa jam + geser hari konversi.
 *  3. Sanitasi isian AI di bridge: "0656 Z"/"15.56 WIT" → HHMM; tanggal
 *     berisi jam → label Basarnas (tanpa jam).
 */
import { describe, expect, it } from 'bun:test';
import { formatDmsDisplay, formatCoordDisplay } from '../src/methods/iamsar/forms/overlay';
import {
  formatBasarnasDateLabel,
  formatBasarnasDateParts,
  shiftBasarnasDateLabel,
  toBasarnasTimeFormat,
} from '../src/methods/aussar/aswTime';
import { sanitizeIamsarAdwDateTime } from '../src/lib/sar/iamsarAiBridge';

describe('formatDmsDisplay — DMS seragam worksheet IAMSAR', () => {
  it('lat tanpa pad derajat; lng pad 3 digit; detik bulat dinormalisasi', () => {
    expect(formatDmsDisplay(6.8689, 'lat').text).toBe('6-52-08');
    expect(formatDmsDisplay(6.8689, 'lat').hemi).toBe('N'); // positif
    expect(formatDmsDisplay(-6.8689, 'lat').text).toBe('6-52-08');
    expect(formatDmsDisplay(-6.8689, 'lat').hemi).toBe('S');
    expect(formatDmsDisplay(-133.89667, 'lng').text).toBe('133-53-48');
    expect(formatDmsDisplay(-133.89667, 'lng').hemi).toBe('W');
    // pembulatan 59.9″ → menit naik
    expect(formatDmsDisplay(37 + 10 / 60 + 59.9 / 3600, 'lat').text).toBe('37-11-00');
  });

  it('formatCoordDisplay: input desimal/DM/DMS → DMS tanpa huruf belahan', () => {
    expect(formatCoordDisplay('-6.8689S', 'lat')).toEqual({ text: '6-52-08', hemi: 'S' });
    expect(formatCoordDisplay('065-45', 'lng')).toEqual({ text: '065-45-00', hemi: 'E' });
    expect(formatCoordDisplay('065-45W', 'lng')).toEqual({ text: '065-45-00', hemi: 'W' });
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
  it('tanggal ISO/panjang → label Basarnas tanpa jam', () => {
    expect(sanitizeIamsarAdwDateTime({ 'adw.A.1-date': '2026-11-17' })['adw.A.1-date']).toBe('17 Nov 2026');
    expect(sanitizeIamsarAdwDateTime({ 'adw.C.2-date': '18 November 2026' })['adw.C.2-date']).toBe('18 Nov 2026');
    // sudah Basarnas → tetap
    expect(sanitizeIamsarAdwDateTime({ 'adw.A.1-date': '17 Nov 2026' })['adw.A.1-date']).toBe('17 Nov 2026');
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
