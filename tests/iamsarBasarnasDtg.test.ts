/**
 * FORMAT TANGGAL-WAKTU BASARNAS di profil IAMSAR (permintaan operator):
 * "perbaiki worksheet ASW, tampilan Datum Time belum sesuai format tanggal
 * waktu Basarnas" + "buat semua yang memakai tanggal waktu di profil IAMSAR
 * memakai format tanggal waktu Basarnas, gunakan tab hitung dasar untuk
 * konversi tanggal waktu apabila diperlukan".
 *
 * Format Basarnas kanonik aplikasi = "MMDD.HHMM Z" (bulan-tanggal + jam UTC,
 * contoh 1118.1430 Z = 18 November 2026 pukul 14.30 Z) — bentuk yang sama
 * dengan banner worksheet ASW AusSAR dan kotak template K-13 (HHMM + tanggal
 * MMDD dengan huruf Z tercetak). Yang diuji:
 * - composeBasarnasDtgText: komponen tanggal-jam soal → "MMDD.HHMM Z".
 * - toBasarnasDtgZ: teks apa pun → "MMDD.HHMM Z" via parser TW/DTG tab
 *   Penghitungan Dasar (zona G/H/I, WIB/WITA/WIT, narasi UTC) — idempoten
 *   untuk nilai yang sudah Basarnas, null untuk teks tak terbaca.
 * - Generator jendela ASW menerima format Basarnas (hasil identik dengan
 *   input narasi lama — digit wall-clock sama).
 * - Rencana deterministik + anchor AI + batas tool set_iamsar_fields
 *   menulis nilai Basarnas ke store (satu format di seluruh profil).
 */
import { describe, expect, it } from 'bun:test';
import { generateAswObservationTimes, toBasarnasTimeFormat } from '../src/lib/sar/aswTime';
import {
  composeBasarnasDtgText,
  toBasarnasDtgZ,
} from '../src/lib/sar/iamsarAswIntervals';
import { parseIamsarFieldsArgs } from '../src/lib/ai/tools/iamsarFields';
import { formatIamsarAswCaseDataAnchor } from '../src/lib/ai/caseTextEnrich';

describe('format tanggal-waktu Basarnas (MMDD.HHMM Z) — profil IAMSAR', () => {
  it('composeBasarnasDtgText menyusun MMDD.HHMM Z dengan nol pengampu', () => {
    expect(composeBasarnasDtgText({ day: 18, month: 11, hour: 14, minute: 30 })).toBe('1118.1430 Z');
    expect(composeBasarnasDtgText({ day: 3, month: 4, hour: 7, minute: 5 })).toBe('0403.0705 Z');
    expect(composeBasarnasDtgText({ day: 31, month: 12, hour: 23, minute: 59 })).toBe('1231.2359 Z');
  });

  it('toBasarnasDtgZ idempoten untuk nilai yang sudah format Basarnas', () => {
    expect(toBasarnasDtgZ('1117.0700 Z')).toBe('1117.0700 Z');
    expect(toBasarnasDtgZ('1118.1430 Z')).toBe('1118.1430 Z');
    expect(toBasarnasDtgZ('1117.0700')).toBe('1117.0700 Z'); // tanpa Z → +Z
  });

  it('toBasarnasDtgZ mengonversi ketikan apa pun via parser tab Hitung Dasar', () => {
    // Narasi tanpa zona → dianggap sudah UTC (digit tetap).
    expect(toBasarnasDtgZ('18 November 2026 07.20')).toBe('1118.0720 Z');
    expect(toBasarnasDtgZ('17 Nov 2026 07.00 UTC')).toBe('1117.0700 Z');
    // Zona lokal eksplisit → digeser ke UTC (aturan tab Hitung Dasar).
    expect(toBasarnasDtgZ('18 November 2026 14.30 WIB')).toBe('1118.0730 Z');
    expect(toBasarnasDtgZ('171847G NOV 2026')).toBe('1117.1147 Z'); // WIB → Z
    // Teks tak terbaca → null (pemanggil meneruskan teks asli).
    expect(toBasarnasDtgZ('waktu aneh')).toBeNull();
    expect(toBasarnasDtgZ('')).toBeNull();
    // Kompatibilitas: bentuk tanpa sufiks Z tetap tersedia untuk pemanggil lama.
    expect(toBasarnasTimeFormat('18 November 2026 07.20')).toBe('1118.0720');
  });

  it('generator jendela ASW menerima format Basarnas — hasil identik dengan narasi lama', () => {
    const genBasarnas = generateAswObservationTimes('1118.1430 Z', '1119.0200 Z', '6h');
    const genNarasi = generateAswObservationTimes('18 November 2026 14.30', '19 November 2026 02.00', '6h');
    expect(genBasarnas.map((g) => [g.timeObs, g.timeStart, g.timeEnd])).toEqual(
      genNarasi.map((g) => [g.timeObs, g.timeStart, g.timeEnd]),
    );
    const sum = (gs: Array<{ hours: number }>) => gs.reduce((s, g) => s + g.hours, 0);
    expect(sum(genBasarnas)).toBeCloseTo(11.5, 5);
  });

  it('batas tool set_iamsar_fields menormalkan distress/datum time ke Basarnas', () => {
    // Zona eksplisit digeser ke UTC: 14.30 WIB = 07.30 Z.
    const shifted = parseIamsarFieldsArgs({
      formId: 'iamsar-asw',
      values: { 'asw.datumTime': '18 November 2026 14.30 WIB' },
    });
    expect(shifted.ok).toBe(true);
    expect(shifted.ok && shifted.applied.values['asw.datumTime']).toBe('1118.0730 Z');
    // Sudah Basarnas → tidak berubah (idempoten).
    const stable = parseIamsarFieldsArgs({
      formId: 'iamsar-asw',
      values: { 'asw.datumTime': '1119.0200 Z', 'asw.distressTime': '1118.1430 Z' },
    });
    expect(stable.ok).toBe(true);
    expect(stable.ok && stable.applied.values['asw.datumTime']).toBe('1119.0200 Z');
    expect(stable.ok && stable.applied.values['asw.distressTime']).toBe('1118.1430 Z');
    // Kunci lain tidak tersentuh.
    const other = parseIamsarFieldsArgs({
      formId: 'iamsar-asw',
      values: { 'asw.obsIntervalMode': '3h' },
    });
    expect(other.ok).toBe(true);
    expect(other.ok && other.applied.values['asw.obsIntervalMode']).toBe('3h');
  });

  it('rantai anchor → batas tool: anchor meneruskan teks pemanggil, store menerima Basarnas', () => {
    // Anchor meneruskan teks pemanggil apa adanya (dokumentasi model)…
    const anchor = formatIamsarAswCaseDataAnchor(
      [
        { obsTime: '18 November 2026 12.00 WIB', windDirFrom: 80, windSpeedKts: 10 },
        { obsTime: '18 November 2026 18.00 WIB', windDirFrom: 90, windSpeedKts: 12 },
      ],
      { distressText: '18 November 2026 14.30 WIB', datumText: '19 November 2026 02.00 WIB' },
    );
    expect(anchor).toContain('"asw.distressTime":"18 November 2026 14.30 WIB"');
    // …tetapi apa pun yang disalin model dinormalkan ke Basarnas di batas
    // penerapan (zona eksplisit WIB digeser ke UTC oleh parser Hitung Dasar).
    const applied = parseIamsarFieldsArgs({
      formId: 'iamsar-asw',
      values: { 'asw.distressTime': '18 November 2026 14.30 WIB', 'asw.datumTime': '19 November 2026 02.00 WIB' },
    });
    expect(applied.ok).toBe(true);
    expect(applied.ok && applied.applied.values['asw.distressTime']).toBe('1118.0730 Z');
    expect(applied.ok && applied.applied.values['asw.datumTime']).toBe('1118.1900 Z');
  });
});
