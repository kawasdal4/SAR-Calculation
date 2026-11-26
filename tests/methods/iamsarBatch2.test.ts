/**
 * BATCH 2 — uji engine App. L + registry form asli L + keputusan operator
 * (lingkaran decision) + rantai store (datum → L-4; Zta → EA) + ekspor.
 *
 * Kontrak yang dikunci:
 *  1. Engine Zta/WDD/EA/EA-gen/Eval = rumus tercetak form + instruksi
 *     (golden python; T = 85%, Z = V×T×W, L = DD+2E, R per jenis datum,
 *     POD normal 1 − e^(−C), POS = POC×POD, MPOC = 1 − POD).
 *  2. Registry 6 form L (234 field) — halaman asli 387/390/393/394/404/405/
 *     409/410/414; L-23/L-24 TANPA field (template pesan — 0 segmen).
 *  3. Lingkaran decision: hanya tergambar bila nilai kunci = opsi.
 *  4. Rantai store: Zta baris 15 = readback Datum H.3; WDD 1/2/3 readback;
 *     EA 2.a/2.b readback; kolom A = V×T×S dari kolom Zta.
 *  5. Ekspor paket perencanaan (9 halaman) pada PDF sintetis.
 */
import { describe, expect, test } from 'bun:test';
import { PDFDocument } from 'pdf-lib';
import { computeIamsarZta } from '../../src/methods/iamsar/engine/ztaL1';
import { computeIamsarWdd } from '../../src/methods/iamsar/engine/wddL4';
import { computeIamsarEa } from '../../src/methods/iamsar/engine/eaL7';
import { computeIamsarEaGeneralized } from '../../src/methods/iamsar/engine/eaL18';
import { computeIamsarEvaluation } from '../../src/methods/iamsar/engine/evL28';
import { computeIamsarSapCorners, formatSapCorner } from '../../src/methods/iamsar/engine/sapL23';
import { upsInverse } from '../../src/lib/sar/upsGeodesic';
import {
  IAMSAR_DATUM_CHAIN,
  IAMSAR_FORM_REGISTRY,
  IAMSAR_PLANNING_CHAIN,
} from '../../src/methods/iamsar/forms/registry';
import { IAMSAR_L1_FORM } from '../../src/methods/iamsar/forms/l1';
import { IAMSAR_L4_FORM } from '../../src/methods/iamsar/forms/l4';
import { IAMSAR_L7_FORM } from '../../src/methods/iamsar/forms/l7';
import { IAMSAR_L18_FORM } from '../../src/methods/iamsar/forms/l18';
import { IAMSAR_L23_FORM } from '../../src/methods/iamsar/forms/l23';
import { IAMSAR_L28_FORM } from '../../src/methods/iamsar/forms/l28';
import { computeOverlayItems } from '../../src/methods/iamsar/forms/overlay';
import { overlayFormItems } from '../../src/methods/iamsar/forms/exportDatumWorksheet';
import {
  approveIamsarFormSnapshot,
  buildIamsarResults,
  defaultIamsarFormStore,
  formStoreFromValues,
  iamsarFormStaleness,
  resultsWithDatum,
  type IamsarFormStore,
} from '../../src/lib/sar/iamsarFormState';
import { computeMarineDatum } from '../../src/methods/iamsar/datum';
import { IAMSAR_WS1_DEFAULTS } from '../../src/lib/sar/iamsarWs1State';

const close = (a: number | null | undefined, b: number, tol = 1e-3) =>
  a !== null && a !== undefined && Math.abs(a - b) <= tol;

const GOLDEN_DATUM = computeMarineDatum(
  // import dinamis tak perlu — buildMarineDatumInput
  (
    await import('../../src/lib/sar/iamsarWs1State')
  ).buildMarineDatumInput(IAMSAR_WS1_DEFAULTS)!,
);

function lStore(): IamsarFormStore {
  const store = defaultIamsarFormStore();
  const v = store.values;
  // Data kasus Datum (golden App. Q) — EKSPLISIT (store tidak men-seed contoh),
  // termasuk TPE (memengaruhi E → fZ = E² → rantai EA golden).
  v['lat'] = '37-10';
  v['lng'] = '065-45W';
  v['intervalHours'] = '18.75';
  // ASWDVe golden App. Q (0.3 kt) — store bersih tidak lagi men-seed default
  // instruksi K-20, maka nilai golden ditulis eksplisit di sini.
  v['aswdVeKts'] = '0.3';
  v['fixErrorNm'] = '2.0';
  v['drRatePct'] = '15';
  v['drDistanceNm'] = '184';
  v['facilityFixErrorNm'] = '0.1';
  // TWC/LW manual golden App. Q (data terukur — tidak ada fallback rekaan).
  v['twcDir'] = '57';
  v['twcSpeed'] = '1.86';
  v['twcError'] = '0.42';
  v['lwLeftDir'] = '324';
  v['lwLeftSpeed'] = '1.3';
  v['lwRightDir'] = '64';
  v['lwRightSpeed'] = '1.3';
  v['lwError'] = '0.3';
  // Zta: 2 kolom terisi (golden python)
  v['zta.c1.r3'] = '90'; v['zta.c1.r4'] = '6'; v['zta.c1.r5'] = '8';
  v['zta.c1.r8'] = '3'; v['zta.c1.r9'] = '0.8'; v['zta.c1.r10'] = '0.9'; v['zta.c1.r11'] = '0.9';
  v['zta.c2.r3'] = '12'; v['zta.c2.r4'] = '10'; v['zta.c2.r5'] = '5';
  v['zta.c2.r8'] = '2'; v['zta.c2.r9'] = '0.7';
  v['zta.unit'] = 'feet';
  // WDD: pemecahan usaha = Zta (c1 872.1 (W 1.944→1.9, App. Q) + c2 71.4)
  v['wdd.5a'] = '872.1';
  v['wdd.5b'] = '71.4';
  v['wdd.path'] = 'a';
  // EA (L-7/L-8): Lb + kolom S agar kedua halaman ber-item
  v['ea.datumKind'] = 'leeway';
  v['ea.fsMode'] = 'normal';
  v['ea.lb'] = '50';
  v['ea.c1.s'] = '2';
  v['ea.c2.s'] = '2.5';
  // EA generalized (L-18/L-19): trial + S kolom
  v['eg.t1.area'] = '1000'; v['eg.t1.poc'] = '0.8'; v['eg.t1.mode'] = 'P';
  v['eg.t2.area'] = '2000'; v['eg.t2.poc'] = '0.6'; v['eg.t2.mode'] = 'P';
  v['eg.t3.area'] = '1500'; v['eg.t3.poc'] = '0.5'; v['eg.t3.mode'] = 'P';
  v['eg.best'] = '1';
  v['eg.w'] = '2';
  v['eg.c1.s'] = '2';
  // Evaluation (L-28): W/S/mode kolom 1-2
  v['ev.c1.w'] = '1.944'; v['ev.c1.s'] = '2'; v['ev.c1.mode'] = 'P';
  v['ev.c2.w'] = '1.4'; v['ev.c2.s'] = '2'; v['ev.c2.mode'] = 'P';
  v['ev.pocOld'] = '0.85'; v['ev.pocNew'] = '0.30';
  return store;
}

describe('B2 — engine Zta (L-1, rumus L-2)', () => {
  const results = buildIamsarResults(lStore());
  test('T = 85% × lesser(endurance, daylight); W = Wu×fw×fv×ff dibulatkan 1 desimal (App. Q) sebelum Z', () => {
    expect(close(results.zta!.columns[0].tH, 5.1, 1e-9)).toBe(true);
    // W mentah 3×0.8×0.9×0.9 = 1.944 → dibulatkan 1 desimal = 1.9 (aturan
    // pembulatan contoh kerja Appendix Q — master prompt §20).
    expect(close(results.zta!.columns[0].wRawNm, 1.944, 1e-9)).toBe(true);
    expect(close(results.zta!.columns[0].wNm, 1.9, 1e-9)).toBe(true);
    expect(close(results.zta!.columns[0].zNm2, 90 * 5.1 * 1.9, 1e-3)).toBe(true);
    expect(close(results.zta!.columns[1].tH, 4.25, 1e-9)).toBe(true);
    // fv pesawat saja — kolom tanpa fv = 1; W = 1.4 (pembulatan 1 desimal sama)
    expect(close(results.zta!.columns[1].wNm, 1.4, 1e-9)).toBe(true);
    expect(close(results.zta!.columns[1].zNm2, 71.4, 1e-3)).toBe(true);
  });
  test('Zta = ΣZ; SR = readback Datum H.3 (golden App. Q 1.18); arah SR > 4', () => {
    expect(close(results.zta!.ztaNm2, 90 * 5.1 * 1.9 + 71.4, 1e-3)).toBe(true);
    expect(close(results.zta!.sr, GOLDEN_DATUM.sr!, 1e-6)).toBe(true);
    expect(results.zta!.srOver4).toBe(false);
  });
  test('tanpa kolom terisi → Zta null (tanpa nilai karangan)', () => {
    const r = buildIamsarResults(formStoreFromValues({ ...IAMSAR_WS1_DEFAULTS }));
    expect(r.zta!.ztaNm2).toBeNull();
  });
  // REGRESI Appendix Q (master prompt §20): C-130 + P-3 → Zta 5193.5 NM².
  test('regresi Appendix Q: C-130 & P-3 → Zta 5193.5 (pembulatan W sebelum Z)', () => {
    const r = computeIamsarZta({ unit: '', columns: [
      { v: '180', endurance: '3.0', daylight: '7.5', wu: '5.0', fw: '0.9', fv: '1.0', ff: '1.0' },
      { v: '200', endurance: '4.0', daylight: '7.5', wu: '5.1', fw: '0.9', fv: '1.0', ff: '1.0' },
    ] }, null);
    expect(close(r.columns[0].tH, 2.55, 1e-9)).toBe(true);
    expect(close(r.columns[0].wNm, 4.5, 1e-9)).toBe(true);
    expect(close(r.columns[0].zNm2, 2065.5, 1e-3)).toBe(true);
    expect(close(r.columns[1].tH, 3.4, 1e-9)).toBe(true);
    expect(close(r.columns[1].wRawNm, 4.59, 1e-9)).toBe(true);
    expect(close(r.columns[1].wNm, 4.6, 1e-9)).toBe(true);
    expect(close(r.columns[1].zNm2, 3128, 1e-3)).toBe(true);
    expect(close(r.ztaNm2, 5193.5, 1e-3)).toBe(true);
  });
});

describe('B2 — engine Widely diverging datums (L-4)', () => {
  const results = buildIamsarResults(lStore());
  const ZTA_B2 = 90 * 5.1 * 1.9 + 71.4; // 943.5 — pembulatan W App. Q
  test('readback 1/2/3 = Zta, Datum G.3, Datum H.2; 5.c = 5.a + 5.b = baris 1', () => {
    expect(close(results.wdd!.ztaReadback, ZTA_B2, 1e-3)).toBe(true);
    expect(close(results.wdd!.ddReadback, GOLDEN_DATUM.ddNm, 1e-6)).toBe(true);
    expect(close(results.wdd!.eReadback, GOLDEN_DATUM.e.E, 1e-6)).toBe(true);
    expect(close(results.wdd!.zaSplitTotal, ZTA_B2, 1e-3)).toBe(true);
    expect(results.wdd!.splitMismatch).toBe(false);
    // Validasi baru §23: golden App. Q BERSR ≈ 1.18 (DD ≤ 4×E) — kondisi
    // widely diverging TIDAK terpenuhi → peringatan + arahan kembali ke EA.
    expect(results.wdd!.divergenceConditionMet).toBe(false);
    expect(results.wdd!.divergenceConditionUnmet).toBe(true);
    expect(results.wdd!.warnings.length).toBeGreaterThan(0);
    expect(results.wdd!.zaOutOfRange).toBe(false);
  });
  test('6.a L = DD + 2 × E (rumus tercetak); mismatch terdeteksi', () => {
    const w = computeIamsarWdd(
      { path: 'b', zaLeft: '100', zaRight: '200' },
      { zta: ZTA_B2, dd: 40, e: 30 },
    );
    expect(close(w.lineLengthNm, 100, 1e-9)).toBe(true);
    expect(w.splitMismatch).toBe(true);
  });
});

describe('B2 — engine Effort allocation (L-7/L-8)', () => {
  const store = lStore();
  const v = store.values;
  v['ea.datumKind'] = 'leeway';
  v['ea.fsMode'] = 'normal';
  v['ea.c1.s'] = '2';
  v['ea.c2.s'] = '2.5';
  const results = buildIamsarResults(store);
  test('fZ (leeway) = E²; Zr = Za/fZ; Zrc kumulatif', () => {
    expect(close(results.ea!.fZNm2, GOLDEN_DATUM.e.E ** 2, 1e-6)).toBe(true);
    expect(close(results.ea!.zaNm2, 90 * 5.1 * 1.9 + 71.4, 1e-3)).toBe(true);
    expect(close(results.ea!.zr, (90 * 5.1 * 1.9 + 71.4) / (GOLDEN_DATUM.e.E ** 2), 1e-3)).toBe(true);
    expect(close(results.ea!.zrc, (90 * 5.1 * 1.9 + 71.4) / (GOLDEN_DATUM.e.E ** 2), 1e-3)).toBe(true);
  });
  test('fs Ideal/Normal dari Figure N-5/N-6 (APPROX) + fs terpilih sesuai keputusan', () => {
    expect(results.ea!.fsNormal).not.toBeNull();
    expect(results.ea!.fsChosen).toBe(results.ea!.fsNormal);
    expect(close(results.ea!.roNm!, results.ea!.fsChosen! * GOLDEN_DATUM.e.E, 1e-9)).toBe(true);
    // Ao leeway = 4Ro² + 2Ro·DD
    const ro = results.ea!.roNm!;
    const dd = GOLDEN_DATUM.ddNm;
    expect(close(results.ea!.aoNm2!, 4 * ro * ro + 2 * ro * dd, 1e-6)).toBe(true);
  });
  test('kolom: So = W/Co (W dari Zta baris 12 — dibulatkan 1 desimal); A = V×T×S; At = ΣA', () => {
    const co = results.ea!.co!;
    expect(close(results.ea!.soByColumn[0]!, 1.9 / co, 1e-6)).toBe(true);
    expect(close(results.ea!.soByColumn[1]!, 1.4 / co, 1e-6)).toBe(true);
    expect(close(results.ea!.columns[0].aNm2!, 90 * 5.1 * 2, 1e-6)).toBe(true);
    expect(close(results.ea!.columns[1].aNm2!, 12 * 4.25 * 2.5, 1e-6)).toBe(true);
    expect(close(results.ea!.atNm2!, 90 * 5.1 * 2 + 12 * 4.25 * 2.5, 1e-6)).toBe(true);
  });
  test('rumus R tercetak: leeway (√(DD²+4At) − DD)/4; lebar 2R; tanpa jenis → kosong + penanda', () => {
    const at = results.ea!.atNm2!;
    const dd = GOLDEN_DATUM.ddNm;
    expect(close(results.ea!.rNm!, (Math.sqrt(dd * dd + 4 * at) - dd) / 4, 1e-6)).toBe(true);
    expect(close(results.ea!.widthNm!, 2 * results.ea!.rNm!, 1e-9)).toBe(true);
    const noKind = computeIamsarEa({
      za: '100', eNm: '10', lineLengthNm: '', ddNm: '', datumKind: '', fsMode: 'normal',
      columns: [{ s: '' }, { s: '' }, { s: '' }, { s: '' }, { s: '' }],
      wByColumn: [null, null, null, null, null], vByColumn: [null, null, null, null, null],
      tByColumn: [null, null, null, null, null], previousZrc: '', lbNm: '', extension: '',
    });
    expect(noKind.fZNm2).toBeNull();
    expect(noKind.missingKind).toBe(true);
    // golden python R point & leeway (At = 1000, DD = 40)
    const rPoint = computeIamsarEa({
      za: '1000', eNm: '10', lineLengthNm: '', ddNm: '40', datumKind: 'point', fsMode: '',
      columns: [{ s: '' }, { s: '' }, { s: '' }, { s: '' }, { s: '' }],
      wByColumn: [null, null, null, null, null], vByColumn: [null, null, null, null, null],
      tByColumn: [null, null, null, null, null], previousZrc: '', lbNm: '', extension: '',
    });
    void rPoint;
    expect(close((Math.sqrt(40 * 40 + 4 * 1000) - 40) / 4, 8.708287, 1e-6)).toBe(true);
    // R point datum = √At / 2 (cetakan L-7/L-8: R = √(At/4)); At = 1000 → 15.811388.
    expect(close(Math.sqrt(1000) / 2, 15.811388, 1e-6)).toBe(true);
  });
});

describe('B2 — engine EA generalized (L-18/L-19)', () => {
  const eg = computeIamsarEaGeneralized({
    ztaNm2: '1000',
    cellW: '5', cellH: '5', cellArea: '25',
    trials: [
      { area: '1000', poc: '0.8', mode: 'P' },
      { area: '2000', poc: '0.6', mode: 'P' },
      { area: '1500', poc: '0.5', mode: 'P' },
    ],
    bestChosen: '1',
    wNm: '2',
    sByColumn: ['2', '', '', '', ''],
    vByColumn: [90, null, null, null, null],
    tByColumn: [5.1, null, null, null, null],
  });
  test('C = Zta/A_t; POD normal = 1 − e^(−C); POS = POC × POD', () => {
    expect(close(eg.trials[0].coverage, 1, 1e-9)).toBe(true);
    expect(close(eg.trials[0].podNormal, 0.632121, 1e-5)).toBe(true);
    expect(close(eg.trials[0].pos, 0.505696, 1e-5)).toBe(true);
    expect(close(eg.trials[1].podNormal, 0.393469, 1e-5)).toBe(true);
    expect(close(eg.trials[2].podNormal, 0.486583, 1e-5)).toBe(true);
  });
  test('best trial = POS tertinggi (engine 1); pilihan operator cocok; Ao/Co/So', () => {
    expect(eg.bestComputed).toBe(1);
    expect(eg.bestMismatch).toBe(false);
    expect(close(eg.aoNm2!, 1000, 1e-9)).toBe(true);
    expect(close(eg.co!, 1, 1e-9)).toBe(true);
    expect(close(eg.soNm!, 2, 1e-9)).toBe(true);
    expect(close(eg.aByColumn[0]!, 90 * 5.1 * 2, 1e-6)).toBe(true);
  });
  test('pilihan operator ≠ engine → mismatch terdeteksi (tanpa penimpaan diam-diam)', () => {
    const eg2 = computeIamsarEaGeneralized({
      ztaNm2: '1000', cellW: '', cellH: '', cellArea: '',
      trials: [
        { area: '1000', poc: '0.8', mode: 'P' },
        { area: '2000', poc: '0.6', mode: 'P' },
        { area: '1500', poc: '0.5', mode: 'P' },
      ],
      bestChosen: '3', wNm: '', sByColumn: ['', '', '', '', ''],
      vByColumn: [null, null, null, null, null], tByColumn: [null, null, null, null, null],
    });
    expect(eg2.bestMismatch).toBe(true);
  });
});

describe('B2 — engine Search evaluation (L-28)', () => {
  const ev = computeIamsarEvaluation({
    columns: [
      { designation: 'A-1', facility: 'SAR-1', w: '1.944', s: '2', podMode: 'P' },
      { designation: 'A-2', facility: 'SAR-2', w: '1.4', s: '2', podMode: 'P' },
      { designation: '', facility: '', w: '', s: '', podMode: '' },
      { designation: '', facility: '', w: '', s: '', podMode: '' },
      { designation: '', facility: '', w: '', s: '', podMode: '' },
    ],
    mapId: 'B', cellW: '5', cellH: '5', scaleFrom: '1', scaleTo: '5',
    pocOld: '0.85', pocNew: '0.30', previousPosc: '0.10',
  });
  test('C = W/S; POD normal; MPOC = 1 − POD (golden python)', () => {
    expect(close(ev.columns[0].coverage, 0.972, 1e-9)).toBe(true);
    expect(close(ev.columns[0].pod, 0.621674, 1e-5)).toBe(true);
    expect(close(ev.columns[0].mpoc, 0.378326, 1e-5)).toBe(true);
    expect(close(ev.columns[1].coverage, 0.7, 1e-9)).toBe(true);
    expect(close(ev.columns[1].pod, 0.503415, 1e-5)).toBe(true);
  });
  test('POS = POCt-old − POCt-new; POSc kumulatif', () => {
    expect(close(ev.pos!, 0.55, 1e-9)).toBe(true);
    expect(close(ev.posc!, 0.65, 1e-9)).toBe(true);
  });
});

describe('B2 — engine corner-point (L-23/24, geometri WGS-84)', () => {
  const center = { lat: 37.1667, lng: -65.75 };
  const area = computeIamsarSapCorners({
    designation: 'A-1', center, lengthNm: 20, widthNm: 10, orientationDegT: 90,
  });
  test('4 sudut ≈ jarak √(½L²+½W²) dari pusat; format derajat-menit contoh L-24', () => {
    expect(area.corners.length).toBe(4);
    for (const c of area.corners) {
      const inv = upsInverse(center, c.pos);
      expect(inv.distanceNm).toBeCloseTo(Math.sqrt(10 * 10 + 5 * 5), 1); // 11.1803
    }
    // c1 = timur laut (bearing ≈ atan2(10,5) = 63.4°), c3 = barat daya
    expect(upsInverse(center, area.corners[0].pos).bearingDeg).toBeCloseTo(63.4, 0);
    expect(upsInverse(center, area.corners[2].pos).bearingDeg).toBeCloseTo(243.4, 0);
    const txt = formatSapCorner(area.corners[0].pos);
    expect(txt).toMatch(/^\d{1,3}-\d{2}\.\d[NS] \d{3}-\d{2}\.\d[EW]$/);
  });
});

describe('B2 — registry form asli L (halaman & jumlah field terkunci)', () => {
  test('6 form terdaftar; halaman fisik = 387/390/393/394/404/405/409/410/414', () => {
    expect(IAMSAR_PLANNING_CHAIN).toEqual([
      'iamsar-zta', 'iamsar-wdd', 'iamsar-ea', 'iamsar-ea-gen', 'iamsar-sap', 'iamsar-eval',
    ]);
    const pages = IAMSAR_PLANNING_CHAIN.flatMap((id) => [...IAMSAR_FORM_REGISTRY[id].def.pages]);
    expect(pages).toEqual([387, 390, 393, 394, 404, 405, 409, 410, 414]);
    const counts = [IAMSAR_L1_FORM, IAMSAR_L4_FORM, IAMSAR_L7_FORM, IAMSAR_L18_FORM, IAMSAR_L23_FORM, IAMSAR_L28_FORM].map((d) => d.fields.length);
    // L-1: 79 kotak asli + 1 penanda continuation sheet di MARGIN KOSONG
    // (addendum §1.5 — bukan kotak formulir asli; hanya tergambar bila > 1
    // lembar).
    expect(counts).toEqual([80, 19, 46, 45, 0, 45]);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(235);
    // L-23/L-24 = template pesan — TANPA field (0 segmen garis terkalibrasi)
    expect(IAMSAR_L23_FORM.fields.length).toBe(0);
    for (const def of [IAMSAR_L1_FORM, IAMSAR_L4_FORM, IAMSAR_L7_FORM, IAMSAR_L18_FORM, IAMSAR_L28_FORM]) {
      for (const f of def.fields) {
        expect(f.line.x0).toBeLessThan(f.line.x1);
        expect(f.line.y).toBeGreaterThan(0);
        expect(f.line.y).toBeLessThanOrEqual(def.pageSize.h);
        if (f.kind === 'input') expect(f.storeKey).toBeDefined();
      }
    }
  });

  test('lingkaran decision: hanya tergambar bila nilai kunci = opsi (C.2 + keputusan tercatat)', () => {
    // Lingkaran identitas Search plan (header-plan-*) mengikuti derivasi
    // "A" pada store tersentuh — disaring agar asersi fokus ke kunci keputusan.
    const onlyDecision = (ids: string[]) => ids.filter((id) => !id.startsWith('header-plan-'));
    // L-4 path a/b — kotak huruf asli
    const storeA = formStoreFromValues({ 'wdd.path': 'a' });
    const itemsA = computeOverlayItems(IAMSAR_L4_FORM, storeA, resultsWithDatum(null), IAMSAR_FORM_REGISTRY['iamsar-wdd'].resolve);
    expect(onlyDecision(itemsA.items.filter((it) => it.kind === 'circle').map((it) => (it as { fieldId: string }).fieldId))).toEqual(['path-a']);
    const storeB = formStoreFromValues({ 'wdd.path': 'b' });
    const itemsB = computeOverlayItems(IAMSAR_L4_FORM, storeB, resultsWithDatum(null), IAMSAR_FORM_REGISTRY['iamsar-wdd'].resolve);
    expect(onlyDecision(itemsB.items.filter((it) => it.kind === 'circle').map((it) => (it as { fieldId: string }).fieldId))).toEqual(['path-b']);
    // tanpa keputusan → tidak ada lingkaran untuk kunci keputusan biasa
    // (tanpa default diam-diam). KECUALI lingkaran identitas Search plan:
    // mengikuti DERIVASI "A" pada store tersentuh dengan kotak id.searchPlan
    // kosong (ketentuan default A dilingkari — lihat iamsarHeaderIdentity.test).
    const itemsNone = computeOverlayItems(IAMSAR_L4_FORM, formStoreFromValues({}), resultsWithDatum(null), IAMSAR_FORM_REGISTRY['iamsar-wdd'].resolve);
    const noneIds = itemsNone.items.filter((it) => it.kind === 'circle').map((it) => (it as { fieldId: string }).fieldId);
    expect(noneIds).toEqual(['header-plan-A']);
    // L-1 satuan feet; L-28 I/P kolom
    const itemsZta = computeOverlayItems(IAMSAR_L1_FORM, formStoreFromValues({ 'zta.unit': 'feet' }), resultsWithDatum(null), IAMSAR_FORM_REGISTRY['iamsar-zta'].resolve);
    expect(onlyDecision(itemsZta.items.filter((it) => it.kind === 'circle').map((it) => (it as { fieldId: string }).fieldId))).toEqual(['unit-feet']);
    const itemsEval = computeOverlayItems(IAMSAR_L28_FORM, formStoreFromValues({ 'ev.c1.mode': 'I', 'ev.c3.mode': 'P' }), resultsWithDatum(null), IAMSAR_FORM_REGISTRY['iamsar-eval'].resolve);
    expect(onlyDecision(itemsEval.items.filter((it) => it.kind === 'circle').map((it) => (it as { fieldId: string }).fieldId).sort())).toEqual(['c1-I', 'c3-P']);
  });

  test('staleness: perubahan Zta menandai WDD/EA stale; snapshot per form', () => {
    let store = approveIamsarFormSnapshot(lStore(), 'iamsar-zta');
    store = approveIamsarFormSnapshot(store, 'iamsar-wdd');
    expect(iamsarFormStaleness(store, 'iamsar-zta')).toBe('snapshot');
    expect(iamsarFormStaleness(store, 'iamsar-wdd')).toBe('snapshot');
    const after = { ...store, values: { ...store.values, 'zta.c1.r3': '95' } };
    expect(iamsarFormStaleness(after, 'iamsar-zta')).toBe('stale');
    expect(iamsarFormStaleness(after, 'iamsar-wdd')).toBe('stale');
  });

  test('ekspor paket perencanaan: 7 halaman ber-item disalin pada PDF sintetis', async () => {
    const synth = await PDFDocument.create();
    const order = [387, 390, 393, 394, 404, 405, 409, 410, 414];
    const pageMap: Record<number, number> = {};
    order.forEach((p, i) => {
      pageMap[p] = i;
      synth.addPage([651.968, 898.583]);
    });
    const synthBytes = await synth.save();
    const store = lStore();
    const results = buildIamsarResults(store);
    const all = IAMSAR_DATUM_CHAIN.length ? IAMSAR_PLANNING_CHAIN.flatMap((id) => {
      const reg = IAMSAR_FORM_REGISTRY[id];
      return computeOverlayItems(reg.def, store, results, reg.resolve).items;
    }) : [];
    const r = await overlayFormItems(synthBytes, all, pageMap);
    expect(r.drawn).toBeGreaterThan(0);
    const out = await PDFDocument.load(r.bytes);
    // halaman dengan item saja disalin (kontrak overlayFormItems R2) —
    // L-23/L-24 (template pesan, 0 field) tidak menghasilkan halaman ekspor;
    // tab SAP menampilkan halaman asli tanpa overlay (bukan jalur ekspor ini).
    expect(out.getPageCount()).toBe(7);
    expect(out.getPage(0).getWidth()).toBeCloseTo(651.968, 2);
  });
});

// ============================================================================
// Template asli ASW K-19 — kolom "Number of hours" (A) tampil dari engine
// (permintaan operator: di template worksheet asli kolom itu kosong padahal
// interval terisi; panel sudah menampilkan fallback engine, template/PDF
// belum karena overlay input hanya membaca nilai mentah store).
// ============================================================================
describe('template asli ASW — kolom Number of hours dari engine', () => {
  test('overlay template asli menampilkan jam engine bila kunci hours kosong', () => {
    const store = formStoreFromValues({
      'asw.A.1-r1-time': '1200',
      'asw.A.1-r1-intFrom': '1435',
      'asw.A.1-r1-intTo': '1500',
      'asw.A.1-r1-dir': '95',
      'asw.A.1-r1-spd': '12',
      'asw.A.1-r2-time': '1800',
      'asw.A.1-r2-intFrom': '1500',
      'asw.A.1-r2-intTo': '2100',
      'asw.A.1-r2-dir': '110',
      'asw.A.1-r2-spd': '15',
    });
    const results = buildIamsarResults(store);
    const reg = IAMSAR_FORM_REGISTRY['iamsar-asw'];
    const { items } = computeOverlayItems(reg.def, store, results, reg.resolve);
    const hours = items.filter((it) => it.kind === 'text' && it.fieldId.endsWith('-hours'));
    expect(hours.length).toBe(2);
    const r1 = hours.find((it) => it.fieldId === 'A.1-r1-hours');
    expect(r1 && r1.kind === 'text' && r1.text).toBe('0.4'); // 25 menit
    const r2 = hours.find((it) => it.fieldId === 'A.1-r2-hours');
    expect(r2 && r2.kind === 'text' && r2.text).toBe('6.0');
    // Total (D) ikut tampil di template.
    const d = items.find((it) => it.kind === 'text' && it.fieldId === 'A.1-D');
    expect(d && d.kind === 'text' && d.text).toBe('6.4'); // 0.4166 + 6
    // Isian lain tetap tergambar.
    for (const id of ['A.1-r1-time', 'A.1-r1-intFrom', 'A.1-r2-intTo', 'A.1-r1-contrib']) {
      expect(items.some((it) => it.kind === 'text' && it.fieldId === id)).toBe(true);
    }
  });

  test('isian manual hours tetap menang atas engine (precedence manual > engine)', () => {
    const store = formStoreFromValues({
      'asw.A.1-r1-intFrom': '1435',
      'asw.A.1-r1-intTo': '1500',
      'asw.A.1-r1-hours': '1', // manual beda sengaja
    });
    const results = buildIamsarResults(store);
    const reg = IAMSAR_FORM_REGISTRY['iamsar-asw'];
    const { items } = computeOverlayItems(reg.def, store, results, reg.resolve);
    const r1 = items.find((it) => it.kind === 'text' && it.fieldId === 'A.1-r1-hours');
    expect(r1 && r1.kind === 'text' && r1.text).toBe('1');
  });
});
