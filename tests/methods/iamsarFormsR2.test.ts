/**
 * R2-1 — Uji registry 4 worksheet lampiran K baru (ASW, TWC, LW, E) +
 * registry rantai datum + resolver + ekspor paket.
 *
 * Kontrak yang dikunci:
 *  1. Rantai datum = 5 form terdaftar; halaman fisik = 355, 356, 361, 364,
 *     370, 373, 374; MediaBox sama dengan K-13 (651.968 × 898.583 pt).
 *  2. Geometri field dari kalibrasi terkunci (jumlah per form + total 138)
 *     — perubahan koordinat/ikatan harus lewat scripts/r2cal_gen.py.
 *  3. Ikatan mengalir ke kunci store yang dipakai engine datum (16 kunci
 *     IamsarWs1Inputs seluruhnya tercakup lintas form).
 *  4. Resolver computed worksheet E = nilai engine (golden App. Q) — layar
 *     = ekspor; unbound selalu kosong (tanpa teks palsu).
 *  5. Ekspor paket rantai: 7 halaman disalin pada PDF sintetis (tanpa byte
 *     dokumen berhak cipta di repo), 47 nilai tergambar pada default App. Q.
 */
import { describe, expect, test } from 'bun:test';
import { PDFDocument } from 'pdf-lib';
import {
  IAMSAR_DATUM_CHAIN,
  IAMSAR_FORM_REGISTRY,
} from '../../src/methods/iamsar/forms/registry';
import { IAMSAR_ASW_FORM, resolveAswFieldValue } from '../../src/methods/iamsar/forms/asw';
import { IAMSAR_TWC_FORM, resolveTwcFieldValue } from '../../src/methods/iamsar/forms/twc';
import { IAMSAR_LW_FORM, resolveLwFieldValue } from '../../src/methods/iamsar/forms/lw';
import { IAMSAR_TOTAL_E_FORM, resolveTotalEFieldValue } from '../../src/methods/iamsar/forms/totalE';
import { overlayDatumWorksheet, type ExportOverlayField } from '../../src/methods/iamsar/forms/exportDatumWorksheet';
import { buildMarineDatumInput, IAMSAR_WS1_DEFAULTS, type IamsarWs1Inputs } from '../../src/lib/sar/iamsarWs1State';
import { computeMarineDatum, type MarineDatumResult } from '../../src/methods/iamsar/datum';
import type { IamsarFormField } from '../../src/methods/iamsar/forms/types';

const GOLDEN: MarineDatumResult = computeMarineDatum(buildMarineDatumInput(IAMSAR_WS1_DEFAULTS)!);

const NEW_FORMS = [
  IAMSAR_ASW_FORM,
  IAMSAR_TWC_FORM,
  IAMSAR_LW_FORM,
  IAMSAR_TOTAL_E_FORM,
];

describe('R2-1 — registry rantai datum (5 form)', () => {
  test('lima form terdaftar; halaman fisik & label cetak lengkap', () => {
    expect(IAMSAR_DATUM_CHAIN.length).toBe(5);
    for (const id of IAMSAR_DATUM_CHAIN) {
      const reg = IAMSAR_FORM_REGISTRY[id];
      expect(reg).toBeDefined();
      expect(reg.def.id).toBe(id);
      for (const p of reg.def.pages) expect(reg.def.printedPageLabels[p]).toBeDefined();
    }
    const pages = IAMSAR_DATUM_CHAIN.flatMap((id) => [...IAMSAR_FORM_REGISTRY[id].def.pages]);
    expect(pages).toEqual([355, 356, 361, 364, 370, 373, 374]);
    for (const def of NEW_FORMS) {
      expect(def.pageSize.w).toBeCloseTo(651.968, 2);
      expect(def.pageSize.h).toBeCloseTo(898.583, 2);
    }
  });

  test('geometri terkalibrasi terkunci: 69/28/19/22 field (total 138), id unik, dalam MediaBox', () => {
    const expected = [69, 28, 19, 22];
    NEW_FORMS.forEach((def, i) => {
      expect(def.fields.length).toBe(expected[i]);
      const ids = def.fields.map((f) => f.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const f of def.fields) {
        expect(def.pages).toContain(f.page);
        expect(f.line.x0).toBeGreaterThan(0);
        expect(f.line.x1).toBeLessThanOrEqual(def.pageSize.w);
        expect(f.line.x0).toBeLessThan(f.line.x1);
        expect(f.line.y).toBeGreaterThan(0);
        expect(f.line.y).toBeLessThanOrEqual(def.pageSize.h);
      }
    });
    const total = NEW_FORMS.reduce((n, d) => n + d.fields.length, 0);
    expect(total).toBe(138);
  });

  test('kind konsisten: input wajib storeKey; computed/unbound tanpa storeKey', () => {
    for (const def of NEW_FORMS) {
      for (const f of def.fields) {
        if (f.kind === 'input') expect(f.storeKey).toBeDefined();
        else expect(f.storeKey).toBeUndefined();
      }
    }
  });

  test('16 kunci IamsarWs1Inputs seluruhnya tercakup lintas form (tanpa kunci yatim)', () => {
    const covered = new Set(
      IAMSAR_DATUM_CHAIN.flatMap((id) =>
        IAMSAR_FORM_REGISTRY[id].def.fields
          .filter((f) => f.kind === 'input')
          .map((f) => f.storeKey as string),
      ),
    );
    const allKeys = Object.keys(IAMSAR_WS1_DEFAULTS);
    expect(allKeys.length).toBe(16);
    for (const k of allKeys) expect(covered.has(k)).toBe(true);
  });

  test('ikatan mengalir ke rantai: ASW B.2→aswdVeKts, TWC B.5/B.6→twc*, LW 6/7→lw*, E A.1–A.3/C.1', () => {
    const storeKeyOf = (def: typeof IAMSAR_ASW_FORM, id: string) =>
      def.fields.find((f) => f.id === id)!.storeKey;
    expect(storeKeyOf(IAMSAR_ASW_FORM, 'B.2')).toBe('aswdVeKts');
    expect(storeKeyOf(IAMSAR_TWC_FORM, 'B.5-dir')).toBe('twcDir');
    expect(storeKeyOf(IAMSAR_TWC_FORM, 'B.5-spd')).toBe('twcSpeed');
    expect(storeKeyOf(IAMSAR_TWC_FORM, 'B.6')).toBe('twcError');
    expect(storeKeyOf(IAMSAR_LW_FORM, '6a-dir')).toBe('lwLeftDir');
    expect(storeKeyOf(IAMSAR_LW_FORM, '6a-spd')).toBe('lwLeftSpeed');
    expect(storeKeyOf(IAMSAR_LW_FORM, '6b-dir')).toBe('lwRightDir');
    expect(storeKeyOf(IAMSAR_LW_FORM, '6b-spd')).toBe('lwRightSpeed');
    expect(storeKeyOf(IAMSAR_LW_FORM, '7')).toBe('lwError');
    expect(storeKeyOf(IAMSAR_TOTAL_E_FORM, 'A.1')).toBe('fixErrorNm');
    expect(storeKeyOf(IAMSAR_TOTAL_E_FORM, 'A.2')).toBe('drRatePct');
    expect(storeKeyOf(IAMSAR_TOTAL_E_FORM, 'A.3')).toBe('drDistanceNm');
    expect(storeKeyOf(IAMSAR_TOTAL_E_FORM, 'C.1')).toBe('facilityFixErrorNm');
  });
});

describe('R2-1 — resolver nilai overlay (layar = ekspor)', () => {
  test('worksheet E: computed = nilai engine golden App. Q', () => {
    const val = (id: string) => {
      const f = IAMSAR_TOTAL_E_FORM.fields.find((x) => x.id === id)!;
      return resolveTotalEFieldValue(f, IAMSAR_WS1_DEFAULTS, GOLDEN);
    };
    expect(parseFloat(val('A.6'))).toBeCloseTo(GOLDEN.xNm, 2);
    expect(val('B.1')).toBe(IAMSAR_WS1_DEFAULTS.intervalHours);
    expect(parseFloat(val('B.2'))).toBeCloseTo(GOLDEN.dveKts, 2);
    expect(parseFloat(val('B.3'))).toBeCloseTo(GOLDEN.deNm, 2);
    expect(parseFloat(val('C.5'))).toBeCloseTo(GOLDEN.yNm, 2);
    expect(parseFloat(val('D.1'))).toBeCloseTo(GOLDEN.e.E ** 2, 1);
    expect(parseFloat(val('D.2'))).toBeCloseTo(GOLDEN.e.E, 2);
  });

  test('tanpa hasil engine → computed kosong; unbound selalu kosong (semua form)', () => {
    const inputs = IAMSAR_WS1_DEFAULTS;
    for (const [def, resolve] of [
      [IAMSAR_ASW_FORM, resolveAswFieldValue],
      [IAMSAR_TWC_FORM, resolveTwcFieldValue],
      [IAMSAR_LW_FORM, resolveLwFieldValue],
      [IAMSAR_TOTAL_E_FORM, resolveTotalEFieldValue],
    ] as const) {
      for (const f of def.fields) {
        if (f.kind === 'unbound') {
          expect(resolve(f, inputs, GOLDEN)).toBe('');
          expect(resolve(f, inputs, null)).toBe('');
        } else if (f.kind === 'computed') {
          expect(resolve(f, inputs, null)).toBe('');
        }
      }
    }
  });

  test('input pengguna tampil apa adanya pada form baru (teks store mentah)', () => {
    const f = IAMSAR_TWC_FORM.fields.find((x) => x.id === 'B.5-dir')!;
    expect(resolveTwcFieldValue(f, { ...IAMSAR_WS1_DEFAULTS, twcDir: '57' }, GOLDEN)).toBe('57');
    const lw7 = IAMSAR_LW_FORM.fields.find((x) => x.id === '7')!;
    expect(resolveLwFieldValue(lw7, IAMSAR_WS1_DEFAULTS, GOLDEN)).toBe(IAMSAR_WS1_DEFAULTS.lwError);
  });
});

describe('R2-1 — ekspor paket rantai pada PDF sintetis (tanpa dokumen asli)', () => {
  test('7 halaman disalin berukuran sama; 47 nilai tergambar pada default App. Q', async () => {
    const synth = await PDFDocument.create();
    const pageOf: Record<number, number> = {};
    const order = [355, 356, 361, 364, 370, 373, 374];
    order.forEach((p, i) => {
      pageOf[p] = i;
      synth.addPage([651.968, 898.583]);
    });
    const synthBytes = await synth.save();

    const fields: ExportOverlayField[] = IAMSAR_DATUM_CHAIN.flatMap((id) =>
      IAMSAR_FORM_REGISTRY[id].def.fields
        .filter((f) => f.kind !== 'unbound')
        .map((f) => {
          const reg = IAMSAR_FORM_REGISTRY[id];
          const text = reg.resolve(f as IamsarFormField, IAMSAR_WS1_DEFAULTS, GOLDEN);
          return { page: f.page, line: f.line, text };
        }),
    );
    const { bytes, drawn } = await overlayDatumWorksheet(synthBytes, fields, pageOf);
    // 25 input terisi default + 22 computed engine = 47
    expect(drawn).toBe(47);
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe('%PDF-');

    const out = await PDFDocument.load(bytes);
    expect(out.getPageCount()).toBe(7);
    expect(out.getPage(0).getWidth()).toBeCloseTo(651.968, 2);
    expect(out.getPage(6).getHeight()).toBeCloseTo(898.583, 2);
  });
});
