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
 *  4. PENJABARAN pembulatan B.7 tampil JUGA pada TEMPLATE WORKSHEET ASLI
 *     (overlay layar = ekspor — permintaan operator) PERSIS gaya worksheet
 *     ADW AusSAR: teks LURUS slate, hasil pembulatan TEBAL, panah →
 *     digambar VEKTOR (glyph U+2192 tidak ada di WinAnsi). Item 'note'
 *     berisi segmen {parts} gaya DOM AusSAR; dipancarkan
 *     computeOverlayItems hanya bila kotak B.7 bernilai (aturan B.8),
 *     dan overlayFormItems menggambarnya (Helvetica reguler/tebal + garis
 *     panah) di kanan satuan "min" tercetak hlm 348 (K-6).
 *  5. Kotak B.6 engine memakai formatNum4 yang sama dengan AusSAR —
 *     "1515" (bukan "1515.0") — konsisten dengan segmen catatan penjabaran.
 */
import { describe, expect, test } from 'bun:test';
import { PDFDocument } from 'pdf-lib';
import { IAMSAR_ADW_FORM, resolveAdwFieldValue } from '../src/methods/iamsar/forms/adw';
import {
  computeOverlayItems,
  type OverlayItem,
} from '../src/methods/iamsar/forms/overlay';
import { overlayFormItems } from '../src/methods/iamsar/forms/exportDatumWorksheet';
import {
  addMinutesToHhmm,
  computeIamsarAdwPass,
  type IamsarAdwPassResult,
} from '../src/methods/iamsar/engine/adwK6';
import { formStoreFromValues, resultsWithDatum } from '../src/lib/sar/iamsarFormState';
import { roundHalfUpToMinute } from '../src/methods/aussar/aswTime';
import { NOTE_ARROW_W, noteSegmentWidth } from '../src/methods/iamsar/forms/styleGuide';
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

describe('Penjabaran pembulatan B.7 tampil di TEMPLATE WORKSHEET ASLI (overlay layar = ekspor)', () => {
  const resolver = (f: IamsarFormField, ctx: IamsarResolveContext): string =>
    resolveAdwFieldValue(f, ctx);

  const overlayOf = (
    values: Record<string, string>,
    pass: IamsarAdwPassResult | null,
    active: 'p1' | 'p2' = 'p1',
  ) =>
    computeOverlayItems(
      IAMSAR_ADW_FORM,
      formStoreFromValues({ 'adw.pass': active, ...values }),
      { ...resultsWithDatum(null), adwPass1: pass, adwPass2: pass },
      resolver,
    );

  const noteB7 = (items: readonly OverlayItem[]): Extract<OverlayItem, { kind: 'note' }> | null => {
    const hit = items.find((it) => it.kind === 'note' && it.fieldId === 'B.7');
    return hit && hit.kind === 'note' ? hit : null;
  };

  test('pass 1 pesawat — item note gaya AusSAR dipancarkan di kanan satuan "min" K-6', () => {
    const { items } = overlayOf({ 'adw.A.1-time': '0650' }, passAircraft);
    // Kotak B.7 harus sudah bernilai (formatNum4) — catatan hanya mengikuti.
    const b7 = items.find((it) => it.kind === 'text' && it.fieldId === 'B.7');
    expect(b7 && b7.kind === 'text' ? b7.text : null).toBe('7.9208');
    const note = noteB7(items);
    expect(note).not.toBeNull();
    // Teks PERSIS gaya worksheet ADW AusSAR; panah → disanitasi ekspor '->'.
    expect(note!.text).toBe('(12.000 ÷ 1515 -> 8 min)');
    expect(note!.page).toBe(348); // hlm K-6
    expect(note!.x).toBeCloseTo(545.87, 2); // kotak B.7 x1 520.87 + 25 pt
    expect(note!.baselineY).toBeCloseTo(372.49, 2); // garis 369.39 + 3.1 (baseline "min")
    expect(note!.size).toBeGreaterThan(0);
    expect(note!.size).toBeLessThanOrEqual(6.75); // NOTE_FONT_MAX — 9px AusSAR = 6.75 pt
    expect(note!.width).toBeGreaterThan(0);
  });

  test('segmen catatan PERSIS DOM AusSAR: reguler + panah vektor + hasil TEBAL', () => {
    const { items } = overlayOf({ 'adw.A.1-time': '0650' }, passAircraft);
    const note = noteB7(items);
    expect(note).not.toBeNull();
    const parts = note!.parts;
    // Struktur: "(12.000 ÷ 1515 " + [panah] + " " + "8 min"(bold) + ")".
    expect(parts).toHaveLength(5);
    expect(parts[0]).toEqual({ kind: 'text', text: '(12.000 ÷ 1515 ', bold: false });
    expect(parts[1]).toEqual({ kind: 'arrow' });
    expect(parts[2]).toEqual({ kind: 'text', text: ' ', bold: false });
    expect(parts[3]).toEqual({ kind: 'text', text: '8 min', bold: true });
    expect(parts[4]).toEqual({ kind: 'text', text: ')', bold: false });
    // Tidak ada segmen teks yang memuat '→' — panah digambar vektor, sehingga
    // sanitasi WinAnsi tidak pernah mendegradasi panah menjadi '->'.
    for (const p of parts) {
      if (p.kind === 'text') expect(p.text.includes('→')).toBe(false);
    }
    // Lebar item = jumlah lebar segmen (metrik AFM yang sama dengan ekspor).
    const total = parts.reduce(
      (acc, p) =>
        acc + (p.kind === 'arrow'
          ? NOTE_ARROW_W
          : noteSegmentWidth(p.text, p.bold, note!.size)),
      0,
    );
    expect(note!.width).toBeCloseTo(total, 4);
  });

  test('format B.6 engine SAMA dengan worksheet AusSAR (formatNum4 — "1515", bukan "1515.0")', () => {
    const ctx = ctxWithPass(passAircraft, { 'adw.A.1-time': '0650' });
    expect(resolveAdwFieldValue(field('B.6'), ctx)).toBe('1515');
    // pecahan pendek tampil apa adanya, nol akhir dipangkas.
    const ctxHalf = ctxWithPass({ ...passAircraft, ratedFtMin: 821.25 });
    expect(resolveAdwFieldValue(field('B.6'), ctxHalf)).toBe('821.25');
  });

  test('aturan B.8 — tanpa hasil engine pass aktif: B.7 kosong, TIDAK ada catatan', () => {
    const { items, warnings } = overlayOf({}, null);
    expect(items.some((it) => it.kind === 'text' && it.fieldId === 'B.7')).toBe(false);
    expect(noteB7(items)).toBeNull();
    // Tidak ada peringatan kalibrasi baru akibat catatan.
    expect(warnings.some((w) => w.fieldId === 'B.7')).toBe(false);
  });

  test('pass 2 parasut — catatan mengikuti pass AKTIF (Alt loss 10.000 ÷ 700 → 14 min)', () => {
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
    const { items } = overlayOf({ 'adw.A.1-time': '0123' }, passChute, 'p2');
    const note = noteB7(items);
    expect(note).not.toBeNull();
    expect(note!.text).toBe('(10.000 ÷ 700 -> 14 min)'); // roundHalfUp(14.2857…) = 14
  });

  test('ekspor overlayFormItems menggambar catatan pada PDF sintetis (notes = 1)', async () => {
    const src = await PDFDocument.create();
    src.addPage([651.968, 898.583]); // ukuran halaman ADW (registry pageSize)
    const { items } = overlayOf({ 'adw.A.1-time': '0650' }, passAircraft);
    const exp = await overlayFormItems(await src.save(), items, { 348: 0 });
    expect(exp.notes).toBe(1); // catatan penjabaran B.7 ikut tergambar
    expect(exp.drawn).toBeGreaterThanOrEqual(2); // B.7 (+ B.3/B.6/B.8 …) tergambar
  });
});
