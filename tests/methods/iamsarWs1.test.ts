/**
 * W1 — Uji logika murni panel Worksheet Datum marine IAMSAR (App. K-13).
 *
 * Golden = App. Q (sama dengan tests/methods/iamsarDatum.test.ts):
 * LKP 37-10N 065-45W, interval 18.75 jam → datum kiri 37-48.7N 065-26.3W,
 * DD ≈ 37.5 NM, SR ≈ 1.18.
 */
import { describe, expect, test } from 'bun:test';
import {
  buildMarineDatumInput,
  formatDm,
  IAMSAR_WS1_DEFAULTS,
  parseDegText,
  ws1Staleness,
  type IamsarWs1Inputs,
} from '../../src/lib/sar/iamsarWs1State';
import { computeMarineDatum } from '../../src/methods/iamsar/datum';

describe('parseDegText — desimal & derajat-menit + belahan', () => {
  test('desimal', () => {
    expect(parseDegText('37.1667')).toBeCloseTo(37.1667, 4);
    expect(parseDegText('-65.75')).toBe(-65.75);
  });

  test('derajat-menit dengan spasi/strip/derajat', () => {
    expect(parseDegText('37-10')).toBeCloseTo(37 + 10 / 60, 6);
    expect(parseDegText('37 10')).toBeCloseTo(37 + 10 / 60, 6);
    expect(parseDegText("37°10'")).toBeCloseTo(37 + 10 / 60, 6);
  });

  test('suffix W/S → negatif; N/E → positif', () => {
    expect(parseDegText('065-45W')).toBeCloseTo(-(65 + 45 / 60), 6);
    expect(parseDegText('37-10N')).toBeCloseTo(37 + 10 / 60, 6);
    expect(parseDegText('10.5S')).toBe(-10.5);
  });

  test('menit ≥ 60 / kosong / teks asing → null', () => {
    expect(parseDegText('37-75')).toBeNull();
    expect(parseDegText('')).toBeNull();
    expect(parseDegText('abc')).toBeNull();
  });
});

describe('buildMarineDatumInput + computeMarineDatum (golden App. Q via panel)', () => {
  const input = buildMarineDatumInput(IAMSAR_WS1_DEFAULTS);

  test('default panel valid & memetakan semua field', () => {
    expect(input).not.toBeNull();
    expect(input!.startPos.lat).toBeCloseTo(37 + 10 / 60, 6);
    expect(input!.startPos.lng).toBeCloseTo(-(65 + 45 / 60), 6);
    expect(input!.driftIntervalHours).toBe(18.75);
    expect(input!.initial.fixErrorNm).toBe(2.0);
    expect(input!.searchFacility.fixErrorNm).toBe(0.1);
  });

  test('hasil rantai penuh cocok golden: E, datum kiri, DD, SR', () => {
    const r = computeMarineDatum(input!);
    expect(r.e.E).toBeCloseTo(31.646, 2);
    expect(r.datumLeft.lat).toBeCloseTo(37 + 48.7 / 60, 2);
    expect(r.datumLeft.lng).toBeCloseTo(-(65 + 26.3 / 60), 2);
    expect(r.ddNm).toBeCloseTo(37.5, 0); // DD kertas dari plot (toleransi uji engine ±0.5)
    expect(r.sr).toBeCloseTo(1.18, 2);
  });

  test('ada field tak valid → null (panel menampilkan pesan perbaikan)', () => {
    const bad: IamsarWs1Inputs = { ...IAMSAR_WS1_DEFAULTS, intervalHours: 'x' };
    expect(buildMarineDatumInput(bad)).toBeNull();
    const badCoord: IamsarWs1Inputs = { ...IAMSAR_WS1_DEFAULTS, lng: 'tut' };
    expect(buildMarineDatumInput(badCoord)).toBeNull();
  });
});

describe('formatDm — tampilan derajat-menit bertanda belahan', () => {
  test('positif → N/E; negatif → S/W; pembulatan 0.1 menit', () => {
    expect(formatDm(37 + 48.7 / 60, 'lat')).toBe('37° 48.7′ N');
    expect(formatDm(-(65 + 26.3 / 60), 'lng')).toBe('65° 26.3′ W');
  });
});

describe('ws1Staleness — aturan hulu→hilir (snapshot tidak dimutasi)', () => {
  const snap = { inputsKey: 'K1', result: '{}', at: 1 };
  test('tanpa snapshot → fresh', () => {
    expect(ws1Staleness(null, 'K1')).toBe('fresh');
  });
  test('input sama → snapshot', () => {
    expect(ws1Staleness(snap, 'K1')).toBe('snapshot');
  });
  test('input berubah → stale (wajib hitung ulang)', () => {
    expect(ws1Staleness(snap, 'K2')).toBe('stale');
  });
});
