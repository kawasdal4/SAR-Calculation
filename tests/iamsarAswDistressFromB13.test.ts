/**
 * Waktu distress worksheet ASW IAMSAR ← hasil worksheet ADW B.13.
 *
 * Permintaan operator: "pada profile IAMSAR worksheet ASW, tanggal waktu
 * distress time pada worksheet ASW diambil dari hasil worksheet ADW point
 * B.13".
 *
 * Kontrak yang dikunci (deriveAswDistressFromAdwB13 — modul murni):
 *  1. Distress ASW = B.13 pass AKTIF part B ('adw.pass') — sama dengan kotak
 *     B.13 yang tampil di K-6: A.1 + td dengan pembulatan SETENGAH-KE-ATAS
 *     identik addMinutesToHhmm (8.5 → 9; 8.499 → 8).
 *  2. Format keluaran Basarnas "MMDD.HHMM" yang langsung diparse generator
 *     jendela ASW (generateAswObservationTimes) — tanggal dari A.1-date
 *     (mentah "MMDD" maupun label "17 Nov 2026").
 *  3. Penggulungan tengah malam: B.13-time 2400+ → jam 00–23 + tanggal +1
 *     hari (gulung bulan pada batas akhir bulan).
 *  4. Tanpa tanggal A.1 terbaca → teks "HHMM" saja (tanpa anchor hari).
 *  5. null bila B.13 belum dapat dihitung (td kosong / A.1 jam kosong-salah)
 *     → panel jatuh ke isian manual 'asw.distressTime' (perilaku lama).
 *  6. Pass aktif p2 parasut: distress mengikuti B.13 pass 2.
 */
import { describe, expect, test } from 'bun:test';
import { deriveAswDistressFromAdwB13 } from '../src/methods/iamsar/forms/aswDistress';
import { computeIamsarAdwPass, type IamsarAdwPassResult } from '../src/methods/iamsar/engine/adwK6';
import { formStoreFromValues, resultsWithDatum } from '../src/lib/sar/iamsarFormState';
import { generateAswObservationTimes } from '../src/lib/sar/aswTime';
import type { IamsarEngineResults } from '../src/methods/iamsar/forms/types';

/** Pass contoh (kontrak iamsarAdwB7.test.ts): td 7.920792… min. */
const passAircraft: IamsarAdwPassResult = computeIamsarAdwPass({
  altMaxFt: '12000',
  altMinFt: '0',
  glideRatio: '10',
  tasKts: '150',
  ratedMode: 'computed',
  ratedManual: '',
  descentHeadingDegT: '045',
  awaDirDegT: 90,
  awaSpeedKts: 20,
  startPos: { lat: -6.513889, lng: 105.0625 },
  incidentDateTime: { date: '1117', time: '0650' },
});

/** Pass parasut (td = 10000/700 = 14.285714… min). */
const passChute: IamsarAdwPassResult = computeIamsarAdwPass({
  altMaxFt: '10000',
  altMinFt: '0',
  glideRatio: '',
  tasKts: '',
  ratedMode: 'table',
  ratedManual: '700',
  descentHeadingDegT: '',
  awaDirDegT: 90,
  awaSpeedKts: 20,
  startPos: { lat: -6.513889, lng: 105.0625 },
  incidentDateTime: { date: '1117', time: '0123' },
});

const derive = (
  values: Record<string, string>,
  p1: IamsarAdwPassResult | null = passAircraft,
  p2: IamsarAdwPassResult | null = null,
) => deriveAswDistressFromAdwB13(formStoreFromValues(values), {
  ...resultsWithDatum(null),
  adwPass1: p1,
  adwPass2: p2,
} as IamsarEngineResults);

describe('distress ASW otomatis dari hasil ADW B.13', () => {
  test('kasus utama: A.1 0650 + td 7.9207… → "1117.0658" (Basarnas MMDD.HHMM)', () => {
    const out = derive({ 'adw.A.1-time': '0650', 'adw.A.1-date': '1117' });
    expect(out).not.toBeNull();
    expect(out!.text).toBe('1117.0658');
    expect(out!.timeHhmm).toBe('0658'); // 0650 + 8 menit (floor(7.9207+0.5))
    expect(out!.dateMmdd).toBe('1117');
    expect(out!.pass).toBe('p1');
    // Konsisten dengan kotak B.13 (addMinutesToHhmm) pada test iamsarAdwB7.
    expect(out!.timeHhmm).toBe('0658');
  });

  test('pembulatan setengah-ke-atas identik B.13: 8.5 → 9 menit; 8.499 → 8 menit', () => {
    const up = derive(
      { 'adw.A.1-time': '0123', 'adw.A.1-date': '1117' },
      { ...passAircraft, tdMin: 8.5 },
    );
    expect(up!.timeHhmm).toBe('0132'); // 0123 + 9 (8.5 → atas)
    const down = derive(
      { 'adw.A.1-time': '0123', 'adw.A.1-date': '1117' },
      { ...passAircraft, tdMin: 8.499 },
    );
    expect(down!.timeHhmm).toBe('0131'); // 0123 + 8 (8.499 → bawah)
  });

  test('gulung tengah malam: 2358 + 8 → jam 0006, tanggal 1117 → 1118', () => {
    const out = derive(
      { 'adw.A.1-time': '2358', 'adw.A.1-date': '1117' },
      { ...passAircraft, tdMin: 8.129 },
    );
    expect(out!.timeHhmm).toBe('0006');
    expect(out!.dateMmdd).toBe('1118');
    expect(out!.text).toBe('1118.0006');
  });

  test('gulung bulan: 30 Des + rollover → 0101 (batasan non-kabisat terdokumentasi)', () => {
    const out = derive(
      { 'adw.A.1-time': '2350', 'adw.A.1-date': '1230' },
      { ...passAircraft, tdMin: 20 },
    );
    expect(out!.timeHhmm).toBe('0010');
    expect(out!.dateMmdd).toBe('1231'); // 2350 + 20 = 0010 besoknya
    const across = derive(
      { 'adw.A.1-time': '2330', 'adw.A.1-date': '1231' },
      { ...passAircraft, tdMin: 40 },
    );
    expect(across!.dateMmdd).toBe('0101'); // 31 Des + 1 → 1 Jan
  });

  test('tanggal A.1 bentuk label "17 Nov 2026" tetap terbaca → 1117', () => {
    const out = derive({ 'adw.A.1-time': '0650', 'adw.A.1-date': '17 Nov 2026' });
    expect(out!.dateMmdd).toBe('1117');
    expect(out!.text).toBe('1117.0658');
  });

  test('tanpa tanggal A.1 → teks jam saja "0658" (tanpa anchor hari)', () => {
    const out = derive({ 'adw.A.1-time': '0650' });
    expect(out!.dateMmdd).toBeNull();
    expect(out!.text).toBe('0658');
  });

  test('pass aktif p2 parasut: distress mengikuti B.13 pass 2 (0123 + 14 → 0137)', () => {
    const out = derive(
      { 'adw.A.1-time': '0123', 'adw.A.1-date': '1117', 'adw.pass': 'p2' },
      passAircraft,
      passChute,
    );
    expect(out!.pass).toBe('p2');
    expect(out!.timeHhmm).toBe('0137');
    expect(out!.text).toBe('1117.0137');
  });

  test('null bila B.13 belum dapat dihitung (td kosong / A.1 kosong / salah format)', () => {
    expect(derive({ 'adw.A.1-time': '', 'adw.A.1-date': '1117' })).toBeNull();
    expect(derive({ 'adw.A.1-time': '6:50', 'adw.A.1-date': '1117' })).toBeNull();
    expect(derive({ 'adw.A.1-time': '0650' }, null)).toBeNull();
    expect(
      derive(
        { 'adw.A.1-time': '0650' },
        { ...passAircraft, tdMin: null },
      ),
    ).toBeNull();
  });

  test('teks hasil LANGSUNG dipakai generator jendela ASW (parseable MMDD.HHMM)', () => {
    const out = derive({ 'adw.A.1-time': '0650', 'adw.A.1-date': '1117' })!;
    // Jendela distress (B.13) → datum hari berikutnya 07.20, per 6 jam:
    // baris pertama mulai TEPAT di 0658 (parsial), Σ jam = durasi penuh.
    const rows = generateAswObservationTimes(out.text, '1118.0720', '6h');
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows[0]!.timeStart).toBe('06.58');
    expect(rows[rows.length - 1]!.timeEnd).toBe('07.20');
  });
});
