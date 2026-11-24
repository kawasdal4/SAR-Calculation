/**
 * Test pembulatan & penjabaran B.7 worksheet ADW IAMSAR — permintaan
 * operator: SAMA dengan worksheet ADW AusSAR (AeronauticalDriftWorksheet).
 *
 * Kontrak yang dikunci:
 *  1. Kotak B.7 (overlay PDF K-6) tampil MAKSIMAL 4 DESIMAL dengan nol
 *     akhir dipangkas (formatNum4): 25.743333… → "25.7433"; 4797.5 →
 *     "4797.5"; 8.128999… → "8.129" — bukan lagi toFixed(1).
 *  2. B.13 = A.1 + pembulatan B.7 SETENGAH-KE-ATAS ke menit utuh
 *     (roundHalfUpToMinute — aturan AusSAR): 8.129 → 8; 8.5 → 9;
 *     8.499 → 8.
 *  3. Engine tetap presisi penuh — pembulatan hanya pada tampilan
 *     (resolver B.7 & B.13), rantai B.8/B.11/B.12 memakai td desimal.
 */
import { describe, expect, test } from 'bun:test';
import { IAMSAR_ADW_FORM, resolveAdwFieldValue } from '../src/methods/iamsar/forms/adw';
import {
  addMinutesToHhmm,
  computeIamsarAdwPass,
  type IamsarAdwPassResult,
} from '../src/methods/iamsar/engine/adwK6';
import { formStoreFromValues, resultsWithDatum } from '../src/lib/sar/iamsarFormState';
import { roundHalfUpToMinute } from '../src/methods/aussar/aswTime';
import type { IamsarFormField, IamsarResolveContext } from '../src/methods/iamsar/forms/types';

const field = (id: string): IamsarFormField => {
  const f = IAMSAR_ADW_FORM.fields.find((x) => x.id === id);
  if (!f) throw new Error(`field ${id} tidak ada di registry ADW`);
  return f;
};

const ctxWithPass = (
  pass: IamsarAdwPassResult,
  values: Record<string, string> = {},
  activePass: 'p1' | 'p2' = 'p1',
): IamsarResolveContext => ({
  store: formStoreFromValues({ 'adw.pass': activePass, ...values }),
  results: { ...resultsWithDatum(null), adwPass1: pass, adwPass2: pass },
});

/** Pass contoh: Altmax 12000, Altmin 0, gr 10, TASg 150 → rated 1515; td 7.920792… */
const passAircraft = computeIamsarAdwPass({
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

describe('B.7 ADW IAMSAR — pembulatan sama dengan worksheet AusSAR', () => {
  test('engine tetap presisi penuh (td desimal, tidak dibulatkan di engine)', () => {
    // rated = 150×101/10 = 1515 ft/min; td = 12000/1515 = 7.9207920792… min
    expect(passAircraft.ratedFtMin).toBeCloseTo(1515, 6);
    expect(passAircraft.tdMin).toBeCloseTo(7.9207920792, 6);
    // rantai memakai td desimal: dg = 150×td/60 = 19.80198… NM
    expect(passAircraft.dgNm).toBeCloseTo(19.801980198, 6);
  });

  test('kotak B.7 → maks 4 desimal, nol akhir dipangkas (formatNum4 AusSAR)', () => {
    const resolve = (td: number | null) =>
      resolveAdwFieldValue(field('B.7'), ctxWithPass({ ...passAircraft, tdMin: td }));
    expect(resolve(7.9207920792)).toBe('7.9208'); // koma panjang → 4 desimal
    expect(resolve(25.7433333)).toBe('25.7433'); // contoh AusSAR
    expect(resolve(4797.5)).toBe('4797.5'); // koma pendek tampil apa adanya
    expect(resolve(8.128999)).toBe('8.129'); // nol akhir dipangkas
    expect(resolve(8.5)).toBe('8.5');
    expect(resolve(null)).toBe('');
  });

  test('roundHalfUpToMinute — aturan setengah-ke-atas yang sama dengan AusSAR', () => {
    expect(roundHalfUpToMinute(8.129)).toBe(8);
    expect(roundHalfUpToMinute(8.5)).toBe(9);
    expect(roundHalfUpToMinute(8.499)).toBe(8);
    expect(roundHalfUpToMinute(passAircraft.tdMin!)).toBe(8); // 7.9207… → 8
  });

  test('B.13 memakai pembulatan B.7 setengah-ke-atas (addMinutesToHhmm)', () => {
    // 0650 + td 7.9207… (dibulatkan 8) → 0658
    expect(addMinutesToHhmm('0650', passAircraft.tdMin)).toBe('0658');
    // contoh panduan: 0123 + 8.129 → 0131 (dibulatkan 8)
    expect(addMinutesToHhmm('0123', 8.129)).toBe('0131');
    // 8.5 → 9 menit (setengah-ke-atas, BUKAN turun): 0123 → 0132
    expect(addMinutesToHhmm('0123', 8.5)).toBe('0132');
    // 8.499 → 8 menit: 0123 → 0131
    expect(addMinutesToHhmm('0123', 8.499)).toBe('0131');
    // melewati 2400: kotak B.13 gaya DTG lanjut 2400+ (perilaku engine — 2358 + 8 → 2406)
    expect(addMinutesToHhmm('2358', 8.129)).toBe('2406');
    expect(addMinutesToHhmm('0650', null)).toBeNull();
  });

  test('resolver B.13-time konsisten: A.1 + roundHalfUpToMinute(td)', () => {
    const out = resolveAdwFieldValue(
      field('B.13-time'),
      ctxWithPass(passAircraft, { 'adw.A.1-time': '0650' }),
    );
    expect(out).toBe('0658');
  });

  test('pass 2 parasut (mode tabel N-13) — B.7 & B.13 mengikuti aturan yang sama', () => {
    const passChute = computeIamsarAdwPass({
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
    expect(passChute.tdMin).toBeCloseTo(10000 / 700, 6); // 14.285714… desimal
    const ctx = ctxWithPass(passChute, { 'adw.A.1-time': '0123' }, 'p2');
    expect(resolveAdwFieldValue(field('B.7'), ctx)).toBe('14.2857');
    expect(resolveAdwFieldValue(field('B.13-time'), ctx)).toBe('0137'); // 0123 + 14 = 0137
  });
});
