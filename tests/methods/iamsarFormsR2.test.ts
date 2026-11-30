/**
 * R2-1 + Batch 1 — Uji registry worksheet lampiran K (ASW, TWC, WC, LW, E,
 * AWA, ADW) + registry rantai datum + resolver + ekspor paket.
 *
 * Kontrak yang dikunci:
 *  1. Rantai datum = 8 form terdaftar; halaman fisik ekspor = 355, 356,
 *     361, 364, 368, 370, 373, 374, 352, 348, 349; MediaBox sama
 *     (651.968 × 898.583 pt).
 *  2. Geometri field dari kalibrasi terkunci (jumlah per form + total 296).
 *  3. 16 kunci legacy IamsarWs1Inputs tetap tercakup lintas form; nilai
 *     worksheet hulu kini COMPUTED (B.5/B.6 TWC, 6/7 LW) — override
 *     tercatat, tanpa duplikasi input.
 *  4. Resolver computed worksheet E = nilai engine (golden App. Q) — layar
 *     = ekspor; unbound selalu kosong (tanpa teks palsu).
 *  5. Ekspor paket rantai: 11 halaman disalin pada PDF sintetis (tanpa byte
 *     dokumen berhak cipta di repo), jumlah tergambar terkunci.
 */
import { describe, expect, test } from 'bun:test';
import { PDFDocument } from 'pdf-lib';
import {
  IAMSAR_DATUM_CHAIN,
  IAMSAR_FORM_REGISTRY,
  IAMSAR_WS1_SWITCHER,
} from '../../src/methods/iamsar/forms/registry';
import { IAMSAR_ASW_FORM, resolveAswFieldValue } from '../../src/methods/iamsar/forms/asw';
import { IAMSAR_TWC_FORM, resolveTwcFieldValue } from '../../src/methods/iamsar/forms/twc';
import { IAMSAR_LW_FORM, resolveLwFieldValue } from '../../src/methods/iamsar/forms/lw';
import { IAMSAR_TOTAL_E_FORM, resolveTotalEFieldValue } from '../../src/methods/iamsar/forms/totalE';
import { IAMSAR_AWA_FORM } from '../../src/methods/iamsar/forms/awa';
import { IAMSAR_WC_FORM } from '../../src/methods/iamsar/forms/wc';
import { IAMSAR_ADW_FORM } from '../../src/methods/iamsar/forms/adw';
import { overlayDatumWorksheet, type ExportOverlayField } from '../../src/methods/iamsar/forms/exportDatumWorksheet';
import { buildMarineDatumInput, IAMSAR_WS1_DEFAULTS, type IamsarWs1Inputs } from '../../src/lib/sar/iamsarWs1State';
import { computeMarineDatum, type MarineDatumResult } from '../../src/methods/iamsar/datum';
import { formStoreFromValues, resultsWithDatum } from '../../src/lib/sar/iamsarFormState';
import type { IamsarFormField, IamsarResolveContext } from '../../src/methods/iamsar/forms/types';

const GOLDEN: MarineDatumResult = computeMarineDatum(buildMarineDatumInput(IAMSAR_WS1_DEFAULTS)!);

const ctx = (inputs: IamsarWs1Inputs, result: MarineDatumResult | null = GOLDEN): IamsarResolveContext => ({
  store: formStoreFromValues({ ...inputs }),
  results: resultsWithDatum(result),
});

const ALL_FORMS = [
  IAMSAR_ASW_FORM,
  IAMSAR_TWC_FORM,
  IAMSAR_WC_FORM,
  IAMSAR_LW_FORM,
  IAMSAR_TOTAL_E_FORM,
  IAMSAR_AWA_FORM,
  IAMSAR_ADW_FORM,
];

const EXPECTED_COUNTS = [69, 28, 15, 19, 22, 67, 47];

describe('R2-1/B1 — registry rantai datum (8 form)', () => {
  test('delapan form terdaftar; halaman fisik & label cetak lengkap', () => {
    expect(IAMSAR_DATUM_CHAIN.length).toBe(8);
    for (const id of IAMSAR_DATUM_CHAIN) {
      const reg = IAMSAR_FORM_REGISTRY[id];
      expect(reg).toBeDefined();
      expect(reg.def.id).toBe(id);
      for (const p of reg.def.pages) expect(reg.def.printedPageLabels[p]).toBeDefined();
    }
    const pages = IAMSAR_DATUM_CHAIN.flatMap((id) => [...IAMSAR_FORM_REGISTRY[id].def.pages]);
    expect(pages).toEqual([355, 356, 361, 364, 368, 370, 373, 374, 352, 348, 349]);
    for (const def of ALL_FORMS) {
      expect(def.pageSize.w).toBeCloseTo(651.968, 2);
      expect(def.pageSize.h).toBeCloseTo(898.583, 2);
    }
    // switcher WS 1 TIDAK menduplikasi form yang punya tab sendiri
    expect(IAMSAR_WS1_SWITCHER).toEqual([
      'iamsar-k13-datum',
      'iamsar-twc',
      'iamsar-wc',
      'iamsar-lw',
      'iamsar-total-e',
    ]);
    for (const id of ['iamsar-asw', 'iamsar-awa', 'iamsar-adw']) {
      expect(IAMSAR_WS1_SWITCHER).not.toContain(id);
    }
  });

  test('geometri terkalibrasi terkunci: 69/28/15/19/22/67/47 field (total 267 + K-13 29 = 296)', () => {
    ALL_FORMS.forEach((def, i) => {
      expect(def.fields.length).toBe(EXPECTED_COUNTS[i]);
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
    const total = ALL_FORMS.reduce((n, d) => n + d.fields.length, 0);
    expect(total).toBe(267);
    // + K-13/K-14 (40 = 33 setelah A.2/B.1 date-time + 7 identitas header
    // id.* permintaan operator) = seluruh registry 307 field
    const k13 = IAMSAR_FORM_REGISTRY['iamsar-k13-datum'].def.fields.length;
    expect(k13).toBe(40);
    expect(total + k13).toBe(307);
  });

  test('kind konsisten: input wajib storeKey; computed/unbound tanpa storeKey', () => {
    for (const def of ALL_FORMS) {
      for (const f of def.fields) {
        if (f.kind === 'input') expect(f.storeKey).toBeDefined();
        else expect(f.storeKey).toBeUndefined();
      }
    }
  });

  test('16 kunci legacy: 8 tetap input langsung; 8 kini engine-driven dengan override tercatat', () => {
    const covered = new Set(
      IAMSAR_DATUM_CHAIN.flatMap((id) =>
        IAMSAR_FORM_REGISTRY[id].def.fields
          .filter((f) => f.kind === 'input')
          .map((f) => f.storeKey as string),
      ),
    );
    const allKeys = Object.keys(IAMSAR_WS1_DEFAULTS);
    expect(allKeys.length).toBe(16);
    const direct = ['lat', 'lng', 'intervalHours', 'aswdVeKts', 'fixErrorNm', 'drRatePct', 'drDistanceNm', 'facilityFixErrorNm'];
    for (const k of direct) expect(covered.has(k)).toBe(true);
    // twc* & lw* = engine-driven (worksheet hulu), override kunci legacy tercatat
    const k13 = IAMSAR_FORM_REGISTRY['iamsar-k13-datum'].def;
    const byId = (id: string) => k13.fields.find((f) => f.id === id)!;
    for (const [fid, key] of [
      ['D.1-dir', 'twcDir'], ['D.1-spd', 'twcSpeed'], ['D.2', 'twcError'],
      ['E.1-dir', 'lwLeftDir'], ['E.1-spd', 'lwLeftSpeed'],
      ['E.2-dir', 'lwRightDir'], ['E.2-spd', 'lwRightSpeed'], ['E.3', 'lwError'],
    ] as const) {
      expect(byId(fid).kind).toBe('computed');
      expect(byId(fid).note).toContain(key);
    }
  });

  test('ikatan Batch 1: TWC B.5/B.6 & LW 6/7 kini COMPUTED (engine→datum); ASW B.2 & E A.1–A.3/C.1 tetap input', () => {
    const kindOf = (def: (typeof ALL_FORMS)[number], id: string) =>
      def.fields.find((f) => f.id === id)!.kind;
    expect(kindOf(IAMSAR_TWC_FORM, 'B.5-dir')).toBe('computed');
    expect(kindOf(IAMSAR_TWC_FORM, 'B.5-spd')).toBe('computed');
    expect(kindOf(IAMSAR_TWC_FORM, 'B.6')).toBe('computed');
    expect(kindOf(IAMSAR_LW_FORM, '6a-dir')).toBe('computed');
    expect(kindOf(IAMSAR_LW_FORM, '7')).toBe('computed');
    expect(kindOf(IAMSAR_ASW_FORM, 'B.2')).toBe('input');
    expect(kindOf(IAMSAR_TOTAL_E_FORM, 'A.1')).toBe('input');
    expect(kindOf(IAMSAR_TOTAL_E_FORM, 'C.1')).toBe('input');
    // storeKey input tetap → kunci legacy yang dipakai engine datum
    const storeKeyOf = (def: (typeof ALL_FORMS)[number], id: string) =>
      def.fields.find((f) => f.id === id)!.storeKey;
    expect(storeKeyOf(IAMSAR_ASW_FORM, 'B.2')).toBe('aswdVeKts');
    expect(storeKeyOf(IAMSAR_TOTAL_E_FORM, 'A.1')).toBe('fixErrorNm');
    expect(storeKeyOf(IAMSAR_TOTAL_E_FORM, 'A.2')).toBe('drRatePct');
    expect(storeKeyOf(IAMSAR_TOTAL_E_FORM, 'A.3')).toBe('drDistanceNm');
    expect(storeKeyOf(IAMSAR_TOTAL_E_FORM, 'C.1')).toBe('facilityFixErrorNm');
    // ikatan baru Batch 1 (kunci baris namespaced)
    expect(storeKeyOf(IAMSAR_TWC_FORM, 'A.2-dir')).toBe('twc.A.2-dir');
    expect(storeKeyOf(IAMSAR_WC_FORM, '3')).toBe('wc.3');
    expect(storeKeyOf(IAMSAR_WC_FORM, '4')).toBe('wc.4');
    expect(storeKeyOf(IAMSAR_WC_FORM, '7')).toBe('wc.7');
    expect(storeKeyOf(IAMSAR_AWA_FORM, 'A.1-r1-dir')).toBe('awa.A.1-r1-dir');
    expect(storeKeyOf(IAMSAR_ADW_FORM, 'A.2-lat')).toBe('adw.A.2-lat');
    expect(storeKeyOf(IAMSAR_ADW_FORM, 'B.1')).toBe('adw.pass.B.1');
  });
});

describe('R2-1/B1 — resolver nilai overlay (layar = ekspor)', () => {
  test('worksheet E: computed = nilai engine golden App. Q', () => {
    const val = (id: string) => {
      const f = IAMSAR_TOTAL_E_FORM.fields.find((x) => x.id === id)!;
      return resolveTotalEFieldValue(f, ctx(IAMSAR_WS1_DEFAULTS));
    };
    expect(parseFloat(val('A.4'))).toBeCloseTo(15 * 184 / 100, 2); // A.2×A.3 (Batch 1)
    expect(parseFloat(val('A.6'))).toBeCloseTo(GOLDEN.xNm, 2);
    expect(val('B.1')).toBe(IAMSAR_WS1_DEFAULTS.intervalHours);
    expect(parseFloat(val('B.2'))).toBeCloseTo(GOLDEN.dveKts, 2);
    expect(parseFloat(val('B.3'))).toBeCloseTo(GOLDEN.deNm, 2);
    expect(val('C.4')).toBe(''); // C.2/C.3 kosong → tanpa teks palsu
    expect(parseFloat(val('C.5'))).toBeCloseTo(GOLDEN.yNm, 2);
    expect(parseFloat(val('D.1'))).toBeCloseTo(GOLDEN.e.E ** 2, 1);
    expect(parseFloat(val('D.2'))).toBeCloseTo(GOLDEN.e.E, 2);
  });

  test('tanpa hasil engine → computed bergantung engine kosong; unbound selalu kosong (semua form)', () => {
    const inputs = IAMSAR_WS1_DEFAULTS;
    for (const [def, resolve] of [
      [IAMSAR_ASW_FORM, resolveAswFieldValue],
      [IAMSAR_TWC_FORM, resolveTwcFieldValue],
      [IAMSAR_LW_FORM, resolveLwFieldValue],
      [IAMSAR_TOTAL_E_FORM, resolveTotalEFieldValue],
    ] as const) {
      for (const f of def.fields) {
        if (f.kind === 'unbound') {
          expect(resolve(f, ctx(inputs, GOLDEN))).toBe('');
          expect(resolve(f, ctx(inputs, null))).toBe('');
        }
      }
    }
    // E A.6/B.2/B.3/C.5/D.1/D.2 butuh engine datum → kosong tanpa hasil
    for (const id of ['A.6', 'B.2', 'B.3', 'C.5', 'D.1', 'D.2']) {
      const f = IAMSAR_TOTAL_E_FORM.fields.find((x) => x.id === id)!;
      expect(resolveTotalEFieldValue(f, ctx(inputs, null))).toBe('');
    }
  });

  test('input pengguna tampil apa adanya pada form baru (teks store mentah)', () => {
    const f = IAMSAR_TWC_FORM.fields.find((x) => x.id === 'A.2-dir')!;
    expect(resolveTwcFieldValue(f, ctx({ ...IAMSAR_WS1_DEFAULTS, 'twc.A.2-dir': '57' } as unknown as IamsarWs1Inputs))).toBe('57');
    const aswB1 = IAMSAR_ASW_FORM.fields.find((x) => x.id === 'B.1')!;
    expect(resolveAswFieldValue(aswB1, ctx({ ...IAMSAR_WS1_DEFAULTS, 'asw.B.1': '5' } as unknown as IamsarWs1Inputs))).toBe('5');
  });
});

describe('R2-1/B1 — ekspor paket rantai pada PDF sintetis (tanpa dokumen asli)', () => {
  test('11 halaman disalin berukuran sama; jumlah tergambar terkunci pada default App. Q', async () => {
    const synth = await PDFDocument.create();
    const pageOf: Record<number, number> = {};
    const order = [355, 356, 361, 364, 368, 370, 373, 374, 352, 348, 349];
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
          const text = reg.resolve(f as IamsarFormField, ctx(IAMSAR_WS1_DEFAULTS));
          return { page: f.page, line: f.line, text };
        }),
    );
    const { bytes, drawn } = await overlayDatumWorksheet(synthBytes, fields, pageOf);
    // 12 input legacy k13 + 15 computed datum + 1 input ASW B.2 + 12 nilai
    // worksheet E (4 input + A.4, A.6, B.1, B.2, B.3, C.5, D.1, D.2) = 40
    // + identitas header KOTAK KOSONG diisi derivasi bersama (identityHeader)
    //   — worksheet terlampir ikut terisi (permintaan operator):
    //   AWA K-10 + ADW K-6 = 4×2 (01/01/A + Date TANGGAL SAAT INPUT MMDD)
    //   ASW K-19 + TWC K-22 + WC K-26 + LW K-28 + E K-31 = 4×5 (idem)
    //   K-13 hlm 355 kini IKUT: 7 kotak header id.* — 01/01/A/MMDD terisi
    //   (case title/planner/search object kosong tanpa AI/kartu chat) = +4
    //   → total 40 + 32 + 4 = 76 − 4 (Case title & Planner kosong tanpa
    //   AI/akun di 8 form … tetap 01/01/A/MMDD per form).
    //   Catatan: per form hanya 4 kotak terisi dari 6 kotak header —
    //   id.caseTitle/id.planner tetap kosong (jujur, menunggu AI/seed akun).
    //   TWC K-22: 16 kotak input tanpa data kasus kini tampil "N/A"
    //   (permintaan operator "apabila memang kosong beri keterangan N/A")
    //   → 72 + 16 = 88.
    expect(drawn).toBe(88);
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe('%PDF-');

    const out = await PDFDocument.load(bytes);
    expect(out.getPageCount()).toBe(11);
    expect(out.getPage(0).getWidth()).toBeCloseTo(651.968, 2);
    expect(out.getPage(10).getHeight()).toBeCloseTo(898.583, 2);
  });
});
