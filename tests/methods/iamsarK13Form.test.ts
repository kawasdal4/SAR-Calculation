/**
 * R1 — Uji registry template form asli K-13/K-14 + resolver nilai + ekspor.
 *
 * Kontrak yang dikunci:
 *  1. Registry 27 field, id unik, halaman valid, koordinat dalam MediaBox,
 *     penomoran ASLI (dipetakan dari path vektor halaman — lihat bukti
 *     kalibrasi R1), input punya storeKey, computed tidak.
 *  2. Nilai overlay: input = teks mentah store; computed = hasil engine
 *     terformat — golden App. Q (datum kiri 37-48.7N 065-26.3W; tampilan tanpa huruf belahan sejak R2-2).
 *  3. Ekspor: pdf-lib pada PDF SINTETIS berukuran halaman sama (TANPA byte
 *     dokumen berhak cipta di repo) — jumlah tergambar + ukuran halaman.
 *  4. Transformasi layar pt→px konsisten (y-flip, tinggi kotak 14pt).
 */
import { describe, expect, test } from 'bun:test';
import { PDFDocument } from 'pdf-lib';
import {
  formLineToScreenBox,
  IAMSAR_K13_FORM,
  resolveK13FieldValue,
  type IamsarFormField,
} from '../../src/methods/iamsar/forms/k13';
import { overlayDatumWorksheet, type ExportOverlayField } from '../../src/methods/iamsar/forms/exportDatumWorksheet';
import { buildMarineDatumInput, IAMSAR_WS1_DEFAULTS, type IamsarWs1Inputs } from '../../src/lib/sar/iamsarWs1State';
import { computeMarineDatum, type MarineDatumResult } from '../../src/methods/iamsar/datum';
import { formStoreFromValues, resultsWithDatum } from '../../src/lib/sar/iamsarFormState';

const GOLDEN_RESULT: MarineDatumResult = computeMarineDatum(
  buildMarineDatumInput(IAMSAR_WS1_DEFAULTS)!,
);

const ctx = (inputs: IamsarWs1Inputs, result: MarineDatumResult | null = GOLDEN_RESULT) => ({
  store: formStoreFromValues({ ...inputs }),
  results: resultsWithDatum(result),
});

describe('R1 — registry form asli K-13/K-14', () => {
  test('40 field: id unik, halaman 355/356, koordinat dalam MediaBox', () => {
    const fields = IAMSAR_K13_FORM.fields;
    expect(fields.length).toBe(40); // 29 + A.2/B.1 date/time + 7 kotak header id.* (permintaan operator)
    const ids = fields.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of fields) {
      expect([355, 356]).toContain(f.page);
      expect(f.line.x0).toBeGreaterThan(0);
      expect(f.line.x1).toBeLessThanOrEqual(IAMSAR_K13_FORM.pageSize.w);
      expect(f.line.x0).toBeLessThan(f.line.x1);
      expect(f.line.y).toBeGreaterThan(0);
      expect(f.line.y).toBeLessThanOrEqual(IAMSAR_K13_FORM.pageSize.h);
    }
    // halaman asli 355 = input A–E (+ A.2/B.1 date-time) + readback C.1
    // + 7 identitas header id.*; 356 = hasil F–H
    expect(fields.filter((f) => f.page === 355).length).toBe(25);
    expect(fields.filter((f) => f.page === 356).length).toBe(15);
  });

  test('input → kunci store engine + kunci identitas header id.* bersama', () => {
    const inputKeys = new Set(
      IAMSAR_K13_FORM.fields.filter((f) => f.kind === 'input').map((f) => f.storeKey),
    );
    expect(inputKeys).toEqual(
      new Set([
        'lat', 'lng', 'intervalHours', 'aswdVeKts',
        'datum.A.2-time', 'datum.A.2-date', 'datum.B.1-time', 'datum.B.1-date',
        // Identitas header worksheet terlampir (kunci bersama seluruh form ber-header):
        'id.caseTitle', 'id.caseNumber', 'id.date', 'id.planner', 'id.datumNumber',
        'id.searchPlan', 'id.searchObject',
      ]),
    );
    for (const f of IAMSAR_K13_FORM.fields) {
      if (f.kind === 'input') expect(f.storeKey).toBeDefined();
      else expect(f.storeKey).toBeUndefined();
    }
    // D/E = efektif: worksheet hulu > manual (override kunci legacy tercatat)
    const computedIds = new Set(IAMSAR_K13_FORM.fields.filter((f) => f.kind === 'computed').map((f) => f.id));
    for (const id of ['C.1-dir', 'C.1-spd', 'D.1-dir', 'D.1-spd', 'D.2', 'E.1-dir', 'E.1-spd', 'E.2-dir', 'E.2-spd', 'E.3']) {
      expect(computedIds.has(id)).toBe(true);
    }
  });

  test('penomoran ASLI: id mengikuti cetakan K-13/K-14 (B.2 drift interval, D.2 TWCe, F.3 = F.2×B.2, H.3 SR)', () => {
    const byId = (id: string) =>
      IAMSAR_K13_FORM.fields.find((f) => f.id === id) as IamsarFormField;
    expect(byId('B.2').note).toContain('Drift interval');
    expect(byId('D.2').note).toContain('TWCe');
    expect(byId('F.3-kiri').note).toContain('F.2 × B.2');
    expect(byId('H.3').note).toContain('SR = DD/E');
  });
});

describe('R1 — resolver nilai overlay (layar = ekspor)', () => {
  test('input pengguna tampil apa adanya (teks store mentah)', () => {
    const f = IAMSAR_K13_FORM.fields.find((x) => x.id === 'A.3-lat')!;
    expect(
      resolveK13FieldValue(f, ctx({ ...IAMSAR_WS1_DEFAULTS, lat: '37-10' })),
    ).toBe('37-10');
  });

  test('golden App. Q: datum kiri 37-48.7N 065-26.3W jatuh di G.1; H.1 = E²; SR ada', () => {
    const val = (id: string) => {
      const f = IAMSAR_K13_FORM.fields.find((x) => x.id === id)!;
      return resolveK13FieldValue(f, ctx(IAMSAR_WS1_DEFAULTS));
    };
    expect(val('G.1-lat')).toBe('37° 48\' 44"'); // R2-2 + DMS: tanpa huruf belahan — lingkaran pada N tercetak (C.1)
    // Engine presisi penuh (tanpa pembulatan antar-langkah): menit lng 26.17′
    // → '065° 26\' 10"'. Cetak manual App. Q memakai pembulatan kertas (26.3W) —
    // beda kecil ini perilaku yang disengaja (dokumen §F panel lama).
    expect(val('G.1-lng')).toBe('065° 26\' 10"'); // R2-2 + DMS: tanpa huruf W — lingkaran yang menandai
    expect(parseFloat(val('G.3'))).toBeCloseTo(GOLDEN_RESULT.ddNm, 2);
    expect(parseFloat(val('H.1'))).toBeCloseTo(GOLDEN_RESULT.e.E ** 2, 1);
    expect(parseFloat(val('H.2'))).toBeCloseTo(GOLDEN_RESULT.e.E, 2);
    expect(parseFloat(val('H.3'))).toBeCloseTo(GOLDEN_RESULT.sr!, 2);
    // Batch 1: C.1 = readback ASW (belum ada worksheet ASW → kosong)
    expect(val('C.1-dir')).toBe('');
    expect(val('C.1-spd')).toBe('');
    // tanpa hasil (input invalid) → kotak F–H kosong, bukan teks palsu
    const f4 = IAMSAR_K13_FORM.fields.find((x) => x.id === 'F.4')!;
    expect(resolveK13FieldValue(f4, ctx(IAMSAR_WS1_DEFAULTS, null))).toBe('');
  });
});

describe('R1 — ekspor pdf-lib pada PDF sintetis (tanpa dokumen asli di repo)', () => {
  test('halaman disalin berukuran sama, nilai digambar pada field terisi', async () => {
    const synth = await PDFDocument.create();
    const W = IAMSAR_K13_FORM.pageSize.w;
    const H = IAMSAR_K13_FORM.pageSize.h;
    synth.addPage([W, H]);
    synth.addPage([W, H]);
    const synthBytes = await synth.save();

    const fields: ExportOverlayField[] = [
      { page: 355, line: { x0: 369.21, x1: 439.21, y: 565.89 }, text: '37-10' },
      { page: 355, line: { x0: 479.21, x1: 549.21, y: 486.89 }, text: '18.75' },
      { page: 356, line: { x0: 340.87, x1: 410.87, y: 694.98 }, text: '' }, // kosong → tak digambar
      { page: 356, line: { x0: 450.87, x1: 520.87, y: 533.48 }, text: '37-48.7N' },
    ];
    const { bytes, drawn } = await overlayDatumWorksheet(synthBytes, fields, { 355: 0, 356: 1 });
    expect(drawn).toBe(3);
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe('%PDF-');

    const out = await PDFDocument.load(bytes);
    expect(out.getPageCount()).toBe(2);
    expect(out.getPage(0).getWidth()).toBeCloseTo(W, 2);
    expect(out.getPage(0).getHeight()).toBeCloseTo(H, 2);
  });
});

describe('R1 — transformasi layar (pt → px, y-flip tunggal)', () => {
  test('kotak di atas garis; y lebih besar → top lebih kecil; tinggi 14×scale', () => {
    const H = IAMSAR_K13_FORM.pageSize.h;
    const scale = 1.2;
    const upper = formLineToScreenBox({ x0: 100, x1: 200, y: 694.98 }, H, scale);
    const lower = formLineToScreenBox({ x0: 100, x1: 200, y: 199.89 }, H, scale);
    expect(upper.top).toBeLessThan(lower.top);
    expect(upper.height).toBeCloseTo(14 * scale, 5);
    expect(upper.width).toBeCloseTo(100 * scale, 5);
    // bagian bawah kotak = garis isian (baseline tulisan duduk di garis)
    expect(upper.top + upper.height).toBeCloseTo((H - 694.98 + 2) * scale, 5);
  });
});
