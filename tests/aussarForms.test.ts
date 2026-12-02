/**
 * UJI WORKSHEET ASLI AusSAR (K-2 pilot) — registry, overlay, ekspor.
 * Tanpa jaringan/R2: ekspor diuji dengan PDF sintetis berukuran halaman
 * sama (pola uji IAMSAR). Regresi angka penghitungan AusSAR tetap dijaga
 * tests/baseline (golden) — file ini hanya lapisan tampilan.
 */
import { describe, expect, test } from 'bun:test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { AUSSAR_FORM_REGISTRY, AUSSAR_TAB_FORM } from '../src/methods/aussar/forms/registry';
import { AUSSAR_WS1_FORM } from '../src/methods/aussar/forms/ws1';
import { buildWs1Snapshot, ws1FormActions, type Ws1FormInput } from '../src/methods/aussar/forms/ws1Source';
import { buildWs2Snapshot } from '../src/methods/aussar/forms/ws2Source';
import { buildWs8Snapshot } from '../src/methods/aussar/forms/ws8Source';
import { buildWs3Snapshot } from '../src/methods/aussar/forms/ws3Source';
import { buildAswSnapshot, aswFormActions } from '../src/methods/aussar/forms/aswSource';
import { AUSSAR_ASW_FORM } from '../src/methods/aussar/forms/asw';
import { AUSSAR_WS2_FORM } from '../src/methods/aussar/forms/ws2';
import { AUSSAR_WS3_FORM } from '../src/methods/aussar/forms/ws3';
import { AUSSAR_WS8_FORM } from '../src/methods/aussar/forms/ws8';
import { buildAdwSnapshot, adwFormActions } from '../src/methods/aussar/forms/adwSource';
import { AUSSAR_ADW_FORM } from '../src/methods/aussar/forms/adw';
import { computeOverlayItems } from '../src/methods/aussar/forms/overlay';
import { overlayAusSarWorksheet } from '../src/methods/aussar/forms/exportFilledWorksheet';
import { FILL_FONT_MIN } from '../src/methods/iamsar/forms/styleGuide';
import { computeDatumWs1 } from '../src/methods/aussar/datumWs1';
import { computeWs1SearchArea, TABLE_J_DEFAULT_GPS_ERROR_NM } from '../src/lib/sar/sarCalculations';
import type { Ws1Measured } from '../src/components/sar/worksheets/Worksheet1';

const LKP = { lat: -6.13, lng: 106.75 };

function sampleInput(overrides?: Partial<Ws1FormInput>): Ws1FormInput {
  return {
    lkp: LKP,
    datumData: {
      start: LKP,
      driftInterval: 6,
      seaCurrent: { dir: 90, mag: 0.5 },
      aswDirFrom: 70,
      aswSpeed: 12,
      aswdve: 0.96,
      twc: { dir: 250, mag: 0.43 },
      twcErr: 0,
      lwLeftDir: 250,
      lwRightDir: 250,
      lwSpeed: 0,
      lwErr: 0,
      useWindCurrent: true,
    },
    datumResults: null,
    aswDirFrom: 70,
    aswSpeed: 12,
    aswDistressTime: '0630.1230',
    aswTotalHours: 6,
    measured: null,
    fs: 1.1,
    ...overrides,
  };
}

describe('Registry AusSAR', () => {
  test('semua tab terdaftar punya entri registry', () => {
    for (const id of Object.values(AUSSAR_TAB_FORM)) {
      expect(AUSSAR_FORM_REGISTRY[id]).toBeDefined();
    }
  });

  test('geometri K-2 dalam batas halaman & garis valid (x0<x1, y>0)', () => {
    const { def } = AUSSAR_FORM_REGISTRY[AUSSAR_TAB_FORM.ws1];
    expect(def.pages).toEqual([1]);
    expect(def.pageSize).toEqual({ w: 595, h: 842 });
    for (const f of def.fields) {
      expect(f.page).toBe(1);
      expect(f.line.x0).toBeGreaterThan(0);
      expect(f.line.x1).toBeLessThanOrEqual(def.pageSize.w);
      expect(f.line.x0).toBeLessThan(f.line.x1);
      expect(f.line.y).toBeGreaterThan(0);
      expect(f.line.y).toBeLessThan(def.pageSize.h);
    }
    for (const c of def.circles ?? []) {
      expect(c.box.x0).toBeGreaterThan(0);
      expect(c.box.x1).toBeLessThanOrEqual(def.pageSize.w);
      expect(c.box.y0).toBeGreaterThan(0);
      expect(c.box.y1).toBeLessThan(def.pageSize.h);
    }
  });

  test('label halaman cetak = K-2 pada halaman fisik 1', () => {
    expect(AUSSAR_WS1_FORM.printedPageLabels[1]).toBe('K-2');
    expect(AUSSAR_WS1_FORM.title).toBe('Worksheet 1: Maritime Planning');
  });
});

describe('Adapter snapshot WS1 — format persis UI klasik', () => {
  test('INCIDENT & SEA CURRENT', () => {
    const s = buildWs1Snapshot(sampleInput());
    expect(s.searchTarget).toBe('-'); // tanpa datumResults → kategori leeway kosong
    expect(s.timeUtc).toBe('0630.1230 Z');
    expect(s.hoursA).toBe('6');
    expect(s.scDir).toBe('90');
    expect(s.scSpeed).toBe('0.5');
    expect(s.windDir).toBe('70');
    expect(s.windSpeed).toBe('12.0');
    expect(s.recipDir).toBe('250');
    expect(s.lwDirL).toBe('250');
    expect(s.lwDirR).toBe('250');
    expect(s.fs).toBe('1.1');
    // x/y read-only fallback Table J-1 GPS
    expect(s.xErr).toBe(TABLE_J_DEFAULT_GPS_ERROR_NM.toFixed(1));
    expect(s.yErr).toBe(TABLE_J_DEFAULT_GPS_ERROR_NM.toFixed(1));
  });

  test(' rantai drift error = hitungan langsung (bukan rumus baru)', () => {
    const measured: Ws1Measured = { left: '12.3', right: '', leftRight: '5', driftErrorPercent: 12.5 };
    const input = sampleInput({ measured });
    const s = buildWs1Snapshot(input);
    const ws1 = computeDatumWs1({
      lkp: LKP,
      hours: 6,
      seaCurrentDir: 90,
      seaCurrentSpeed: 0.5,
      windFrom: 70,
      windSpeed: 12,
      leewayRate: 0,
      leewayModifier: 0,
      leewayDivergenceDeg: 0,
      x: TABLE_J_DEFAULT_GPS_ERROR_NM,
      y: TABLE_J_DEFAULT_GPS_ERROR_NM,
      dePercent: 12.5,
      fs: 1.1,
      searchNumber: 1,
      useWindCurrent: true,
    });
    const distL = 12.3;
    const distLR = 5;
    const deL = distL * 12.5 / 100;
    const deR = ws1.dR * 12.5 / 100;
    const De = (deL + deR + distLR) / 2;
    expect(s.deL).toBe(deL.toFixed(4));
    expect(s.de).toBe(De.toFixed(4));
    const { E, R, Ao } = computeWs1SearchArea({ De, X: TABLE_J_DEFAULT_GPS_ERROR_NM, Y: TABLE_J_DEFAULT_GPS_ERROR_NM, fs: 1.1 });
    expect(s.eVal).toBe(E.toFixed(2));
    expect(s.rRound).toBe(String(R));
    expect(s.ao).toBe(Ao.toLocaleString('id-ID'));
    expect(s.rExact).toBe((E * 1.1).toFixed(2));
  });

  test('deterministik — dua pemanggilan menghasilkan snapshot identik', () => {
    expect(JSON.stringify(buildWs1Snapshot(sampleInput()))).toBe(
      JSON.stringify(buildWs1Snapshot(sampleInput())),
    );
  });
});

describe('Overlay K-2', () => {
  test('item teks untuk tiap nilai terisi + lingkaran fs tercetak', () => {
    const s = buildWs1Snapshot(sampleInput());
    const { items, warnings } = computeOverlayItems(AUSSAR_WS1_FORM, s, AUSSAR_FORM_REGISTRY[AUSSAR_TAB_FORM.ws1].resolve);
    const texts = items.filter((it) => it.kind === 'text');
    const circles = items.filter((it) => it.kind === 'circle');
    // fs 1.1 → lingkaran opsi '1.1' saja
    expect(circles.map((c) => c.fieldId)).toEqual(['fs-1.1']);
    // tiap computed tergambar pada field-nya
    const byField = new Map(texts.map((t) => [t.fieldId, t.text]));
    expect(byField.get('hoursA')).toBe('6');
    expect(byField.get('recipDir')).toBe('250');
    expect(byField.get('windSpeed')).toBe('12.0');
    expect(byField.get('eVal')).toBe(s.eVal);
    expect(warnings).toEqual([]);
    // input kosong → tidak menggambar (aturan B.8)
    expect(byField.has('distL')).toBe(false);
  });

  test('input pengguna tampil apa adanya; de mengikuti', () => {
    const measured: Ws1Measured = { left: '12.3', right: '', leftRight: '', driftErrorPercent: 20 };
    const s = buildWs1Snapshot(sampleInput({ measured }));
    const { items } = computeOverlayItems(AUSSAR_WS1_FORM, s, AUSSAR_FORM_REGISTRY[AUSSAR_TAB_FORM.ws1].resolve);
    const byField = new Map(items.filter((i) => i.kind === 'text').map((t) => [t.fieldId, (t as { text: string }).text]));
    expect(byField.get('distL')).toBe('12.3');
    expect(byField.get('deL')).toBe((12.3 * 20 / 100).toFixed(4));
  });

  test('fs di luar opsi tercetak tidak dilingkari (aturan C.2)', () => {
    // 1.8 tidak tercetak di K-2 (dan tidak ditawarkan UI WS1 — guard mesin)
    const s = buildWs1Snapshot(sampleInput({ fs: 1.8 }));
    const { items } = computeOverlayItems(AUSSAR_WS1_FORM, s, AUSSAR_FORM_REGISTRY[AUSSAR_TAB_FORM.ws1].resolve);
    expect(items.filter((it) => it.kind === 'circle')).toEqual([]);
  });

  test('teks yang tidak muat → warning perlu kalibrasi, tidak dipotong', () => {
    const s = buildWs1Snapshot(sampleInput());
    // Kalibrasi B5-rev: teks panjang dikecilkan sampai floor absolut
    // (FILL_FONT_ABS_MIN) sebelum dilaporkan — 400 karakter pasti melebihi
    // kotak pada floor absolut mana pun.
    s.lkp = 'S'.repeat(400);
    const { items, warnings } = computeOverlayItems(AUSSAR_WS1_FORM, s, AUSSAR_FORM_REGISTRY[AUSSAR_TAB_FORM.ws1].resolve);
    expect(items.some((it) => it.kind === 'text' && it.fieldId === 'lkp')).toBe(false);
    expect(warnings.length).toBe(1);
    expect(warnings[0].kind).toBe('overflow');
  });

  test('ukuran font tidak di bawah minimum style guide', () => {
    const s = buildWs1Snapshot(sampleInput());
    const { items } = computeOverlayItems(AUSSAR_WS1_FORM, s, AUSSAR_FORM_REGISTRY[AUSSAR_TAB_FORM.ws1].resolve);
    for (const it of items) {
      if (it.kind === 'text') expect(it.size).toBeGreaterThanOrEqual(FILL_FONT_MIN);
    }
  });
});

describe('Aksi overlay WS1 — satu jalur setter klasik', () => {
  test('distL/distR/distLR → ws1Measured lewat onMeasuredChange', () => {
    let captured: Ws1Measured | null = null;
    const act = ws1FormActions({ measured: null, onMeasuredChange: (m) => { captured = m; } });
    act('distL', '9.5');
    expect(captured).toEqual({ left: '9.5', right: '', leftRight: '', driftErrorPercent: 12.5 });
    const act2 = ws1FormActions({ measured: { left: '9.5', right: '8', leftRight: '', driftErrorPercent: 15 }, onMeasuredChange: (m) => { captured = m; } });
    act2('distLR', '4.2');
    expect(captured).toEqual({ left: '9.5', right: '8', leftRight: '4.2', driftErrorPercent: 15 });
  });

  test('field lain diabaikan (x/y tidak ditulis — butuh DatumWorksheet terpasang)', () => {
    let called = 0;
    const act = ws1FormActions({ measured: null, onMeasuredChange: () => { called += 1; } });
    act('xErr', '0.3');
    act('searchTarget', 'x');
    expect(called).toBe(0);
  });
});

describe('Registry K-3 (WS2) & K-9 (WS8) + adapter', () => {
  test('geometri dalam batas halaman', () => {
    for (const def of [AUSSAR_WS2_FORM, AUSSAR_WS8_FORM]) {
      for (const f of def.fields) {
        expect(f.line.x0).toBeGreaterThan(0);
        expect(f.line.x1).toBeLessThanOrEqual(def.pageSize.w);
        expect(f.line.x0).toBeLessThan(f.line.x1);
        expect(f.line.y).toBeGreaterThan(0);
        expect(f.line.y).toBeLessThan(def.pageSize.h);
      }
    }
  });

  test('WS2: baris per ketinggian + opsi A–D terisi dari mirror lembar', () => {
    const s = buildWs2Snapshot({
      sheet: {
        caseTitle: 'Latihan', searchPlatform: 'fixed-wing', searchTas: 120,
        searchObject: 'raft4', visibilityIndex: 2, isFatigue: 'No',
        searchNumber: 1, selectedHeight: 1000, hoursAvailable: 5,
      } as Parameters<typeof buildWs2Snapshot>[0]['sheet'],
      ws1Ao: 6400,
      aswSpeedKts: 12,
      aswDirFrom: 70,
    });
    // 4 kolom ketinggian terisi
    for (const h of ['500', '1000', '1500', '2000']) {
      expect(s[`wu${h}`]).toMatch(/^\d+\.\d$/);
      expect(s[`fw${h}`]).toMatch(/^\d+\.\d{2}$/);
      expect(s[`w${h}`]).toMatch(/^\d+\.\d{2}$/);
      expect(s[`pod${h}`]).toMatch(/^\d+\.\d{2}$/);
      expect(s[`a${h}`]).toBe('6400');
      expect(s[`t${h}`]).toMatch(/^\d+\.\d$/);
    }
    // opsi A = luas penuh + S/C/P dari tinggi terpilih
    expect(s['optA.a']).toBe('6400');
    expect(s['optA.s']).toBe(s.s1000);
    expect(s['optB.a']).toBe(String(5 * 120 * Number(s.s1000)));
    // 7 baris opsi × 4 kolom
    for (const p of ['optA', 'optB', 'optC', 'optD1', 'optD2', 'optD3', 'optD4']) {
      for (const c of ['a', 's', 'c', 'p']) expect(s[`${p}.${c}`]).toBeDefined();
    }
    // overlay: hanya field computed yang menggambar (header unbound kosong;
    // nilai 0 pada kolom S terformat kosong — persis UI klasik — tak menggambar)
    const { items, warnings } = computeOverlayItems(AUSSAR_WS2_FORM, s, AUSSAR_FORM_REGISTRY[AUSSAR_TAB_FORM.ws2].resolve);
    const texts = items.filter((it) => it.kind === 'text');
    expect(texts.length).toBeGreaterThanOrEqual(55);
    expect(items.some((it) => it.fieldId === 'wu500')).toBe(true);
    expect(items.some((it) => it.fieldId === 'optD4.a')).toBe(true);
    // UI klasik menampilkan P opsi (A/B/C/D) sebagai float mentah readFigureI12
    // (mis. "56.148891326482506%") — overlay setia mencerminkan. Kalibrasi
    // B5-rev: string panjang itu dikecilkan sampai floor absolut dan TETAP
    // digambar tanpa dipotong (tidak lagi dilaporkan "perlu kalibrasi").
    expect(items.some((it) => it.fieldId === 'optD4.p')).toBe(true);
    expect(warnings.some((w) => w.fieldId === 'optD4.p')).toBe(false);
  });

  test('WS2: lembar kosong → snapshot terisi nol, tanpa crash', () => {
    const s = buildWs2Snapshot({ sheet: undefined, ws1Ao: 0, aswSpeedKts: 0, aswDirFrom: 0 });
    expect(s['wu500']).toBe('0.0');
    expect(s['optA.a']).toBe('0');
  });

  test('WS3: rantai land + lingkaran vegetasi/fatigue', () => {
    const s = buildWs3Snapshot({
      sheet: {
        caseTitle: 'Latihan Land 1', searchObject: 'aircraft-under-5700',
        visibilityKm: 10, vegetationType: '15-60', isFatigue: false,
        searchPlatform: 'fixed-wing', searchNumber: 1, searchSpeedKts: 90,
      } as Parameters<typeof buildWs3Snapshot>[0]['sheet'],
      ws4AreaNm2: 12.3,
    });
    for (const h of ['500', '1000', '1500', '2000']) {
      expect(s[`wu${h}`]).toMatch(/^(\d+\.\d|0|N\/A)$/);
      expect(s[`w${h}`]).toMatch(/^(\d+\.\d{2}|—|0)$/);
      expect(s[`a${h}`]).toBe('12.30');
    }
    expect(s.veg).toBe('15-60');
    expect(s.fatigue).toBe('No');
    const { items } = computeOverlayItems(AUSSAR_WS3_FORM, s, AUSSAR_FORM_REGISTRY[AUSSAR_TAB_FORM.ws3].resolve);
    // lingkaran vegetasi '15-60' + fatigue 'No' digambar; opsi lain tidak
    const circled = items.filter((it) => it.kind === 'circle').map((c) => c.fieldId).sort();
    expect(circled).toEqual(['fatigue-no', 'veg-15-60']);
  });

  test('WS3: vegetasi over-85 → lingkaran +85 tercetak (pemetaan app)', () => {
    const s = buildWs3Snapshot({
      sheet: { vegetationType: 'over-85' } as Parameters<typeof buildWs3Snapshot>[0]['sheet'],
      ws4AreaNm2: null,
    });
    const { items } = computeOverlayItems(AUSSAR_WS3_FORM, s, AUSSAR_FORM_REGISTRY[AUSSAR_TAB_FORM.ws3].resolve);
    // Fatigue default "No" ikut dilingkari (permintaan operator — sinkron Ff = 1.0).
    expect(items.filter((it) => it.kind === 'circle').map((c) => c.fieldId).sort()).toEqual(['fatigue-no', 'veg-85']);
  });

  test('WS8: kolom mata 8/14/MERSHIP + pembulatan opsi khusus', () => {
    const s = buildWs8Snapshot({
      sheet: {
        caseTitle: 'Latihan', eyeHeight: '14', searchObject: 'raft10',
        visibilityKm: '10', isFatigue: 'No', searchNumber: 2, vesselSpeedKts: 10,
        hoursAvailable: 4,
      } as Parameters<typeof buildWs8Snapshot>[0]['sheet'],
      ws1Ao: 500,
      aswSpeedKts: 12,
    });
    for (const k of ['8', '14', 'MERSHIP']) {
      expect(s[`wu${k}`]).toMatch(/^\d+\.\d$/);
      expect(s[`s${k}`]).toBeDefined();
      expect(s[`t${k}`]).toMatch(/^\d+\.\d$/);
    }
    expect(s['optA.a']).toBe('500');
    // optB dibulatkan Math.round (UI klasik WS8)
    const selS = Number(s.s14);
    expect(s['optB.a']).toBe(String(Math.round(4 * 10 * selS)));
    const { items } = computeOverlayItems(AUSSAR_WS8_FORM, s, AUSSAR_FORM_REGISTRY[AUSSAR_TAB_FORM.ws8].resolve);
    expect(items.filter((it) => it.kind === 'text').length).toBeGreaterThanOrEqual(40);
  });
  test('ASW (K-19): baris observasi + D/E/F/A.2 dari computeASW yang sama', () => {
    const obs = [
      { timeObs: '0700', timeStart: '0700', timeEnd: '1300', hours: 6, windDirFrom: 70, windSpeed: 12 },
    ];
    const s = buildAswSnapshot({
      state: { observations: obs, aswErr: 5, caseTitle: 'Latihan Selat Sunda' },
      asw: { aswDirFrom: 70, aswSpeed: 7.2, aswErr: 5, aswdve: 0.4, totalHours: 6 },
    });
    expect(s['r1-time']).toBe('0700');
    expect(s['r1-dir']).toBe('70');
    expect(s['r1-spd']).toBe('12');
    expect(s['r1-contrib']).toBe('72.0'); // 6 jam × 12 kt (computeASW)
    expect(s['A.1-D']).toBe('6.0');
    expect(s['A.2-dir']).toBe('70');
    expect(s['A.2-spd']).toBe('7.20');
    expect(s['B.1']).toBe('5');
    expect(s['B.2']).toBe('0.40');
    expect(s.caseTitle).toBe('Latihan Selat Sunda');
    const { items } = computeOverlayItems(AUSSAR_ASW_FORM, s, AUSSAR_FORM_REGISTRY[AUSSAR_TAB_FORM.asw].resolve);
    const texts = items.filter((it) => it.kind === 'text');
    expect(texts.length).toBeGreaterThanOrEqual(10);
    // input baris arah/laju + B.1 + case title dapat disunting lewat mirror
    let captured: { observations: Array<{ windDirFrom: number; windSpeed: number }>; aswErr: number; caseTitle?: string } | null = null;
    const act = aswFormActions({
      state: { observations: obs.slice(), aswErr: 5 },
      onStateChange: (n) => { captured = n; },
    });
    act('r1-spd', '15');
    expect(captured?.observations[0]?.windSpeed).toBe(15);
    act('B.1', '8');
    expect(captured?.aswErr).toBe(8);
    act('caseTitle', 'Uji');
    expect(captured?.caseTitle).toBe('Uji');
  });
  test('ADW (K-6 A/B): pass aktif + rantai results, B.13 unbound', () => {
    const draft = {
      caseTitle: 'Latihan ADW', caseNumber: 'SAR-01', date: '2026-11-22',
      plannerName: 'SMC', searchObject: 'PIW', incidentTime: '1118.0700 Z',
      incidentPos: { lat: -6.13, lng: 106.5417 },
      useAircraftGlide: true, aircraftAltMaxFt: 10000, aircraftAltMinFt: 0,
      aircraftGlideRatio: 4.4, aircraftTASgKts: 120, awaIsValid: true,
      awaGlideDirFrom: 40, awaGlideSpeedKts: 30,
    } as Parameters<typeof buildAdwSnapshot>[0]['draft'];
    const results = {
      positionValid: true,
      aircraftAltLossFt: 10000,
      aircraftRateOfDescentFtMin: 2754.5,
      aircraftTimeOfDescentMin: 3.6,
      aircraftGlideDistanceNm: 7.26,
      aircraftDescentHeadingTrueDeg: 90,
      aircraftGlideDisplacementVector: { dir: 88, mag: 7.26 },
      aircraftWindDisplacementNm: 1.8,
      aircraftWindDisplacementDir: 220,
      aircraftEndGlidePos: { lat: -6.152, lng: 106.5867 },
    } as unknown as Parameters<typeof buildAdwSnapshot>[0]['results'];
    const s = buildAdwSnapshot({ draft, results, searchPlan: 'A' });
    expect(s.pass).toBe('aircraft');
    expect(s['B.3']).toBe('10000.0');
    expect(s['B.7']).toBe('3.6');
    expect(s['B.10-dir']).toBe('040');
    expect(s['B.11-dir']).toBe('220'); // (40+180)%360
    expect(s['B.11-val']).toBe('1.80');
    expect(s['B.12-dir']).toBe('088.0');
    expect(s['B.12-val']).toBe('7.26');
    expect(s['B.13-dir']).toBeUndefined(); // unbound
    expect(s['B.14-dir']).toBe('6-09.1');
    const { items } = computeOverlayItems(AUSSAR_ADW_FORM, s, AUSSAR_FORM_REGISTRY[AUSSAR_TAB_FORM.aero].resolve);
    expect(items.some((it) => it.fieldId === 'B.12-val')).toBe(true);
    // input B.1/B.9 → setAeroDraft (pass aircraft)
    let captured: Record<string, unknown> | null = null;
    const act = adwFormActions({ draft, onStateChange: (n) => { captured = n as Record<string, unknown>; } });
    act('B.1', '12000');
    expect(captured?.aircraftAltMaxFt).toBe(12000);
    act('B.9', '75');
    expect(captured?.aircraftDescentHeadingDeg).toBe(75);
  });
});

describe('Ekspor K-2 (sintetis, tanpa R2)', () => {
  async function syntheticSource(w: number, h: number): Promise<Uint8Array> {
    const doc = await PDFDocument.create();
    const page = doc.addPage([w, h]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('template', { x: 40, y: h - 40, size: 10, font });
    return doc.save();
  }

  test('rot 0 — tiap item digambar, halaman asli tersalin', async () => {
    const s = buildWs1Snapshot(sampleInput());
    const { items } = computeOverlayItems(AUSSAR_WS1_FORM, s, AUSSAR_FORM_REGISTRY[AUSSAR_TAB_FORM.ws1].resolve);
    const out = await overlayAusSarWorksheet(await syntheticSource(595, 842), AUSSAR_WS1_FORM, items);
    const doc = await PDFDocument.load(out.bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(out.drawn).toBe(items.filter((it) => it.kind === 'text').length);
    expect(out.circled).toBe(1);
    expect(out.bytes.length).toBeGreaterThan(500);
  });

  test('rot 90 (K-5) — transformasi visual→PDF tanpa kehilangan item', async () => {
    const form = { ...AUSSAR_WS1_FORM, rotation: 90 as const, pageSize: { w: 842, h: 595 } };
    const items = [
      { kind: 'text' as const, role: 'derived' as const, fieldId: 't', page: 1, cx: 400, baselineY: 100, text: '12.30', size: 11.5, width: 30, color: 'derived' as const },
      { kind: 'circle' as const, fieldId: 'c', page: 1, cx: 300, cy: 200, rx: 6, ry: 6, color: 'fill' as const },
    ];
    const out = await overlayAusSarWorksheet(await syntheticSource(595, 842), form, items);
    expect(out.drawn).toBe(1);
    expect(out.circled).toBe(1);
  });

  test('pageMap eksplisit — halaman sumber ≠ indeks', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    doc.addPage([595, 842]);
    const items = [
      { kind: 'text' as const, role: 'derived' as const, fieldId: 't', page: 2, cx: 100, baselineY: 100, text: 'A', size: 11.5, width: 8, color: 'derived' as const },
    ];
    const out = await overlayAusSarWorksheet(await doc.save(), AUSSAR_WS1_FORM, items, { 2: 1 });
    expect(out.drawn).toBe(1);
    const res = await PDFDocument.load(out.bytes);
    expect(res.getPageCount()).toBe(1);
  });
});
