/**
 * TEST LEMBAR EST (EST AIR / EST MARITIME) — PROFIL IAMSAR.
 *
 * Template Excel ASLI Formula_IAMSAR.xlsx (public/templates/iamsar/) —
 * worksheet alokasi aset berhenti di OSE; hasil OSE → worksheet Zta.
 * Yang diuji (semua fail-closed, tanpa angka rekaan):
 *  - chartMinutesNm: skala 1 menit peta = 1 NM (metode menit peta);
 *  - engine OSE = engine profil AusSAR TANPA EST: TSF udara = total transit +
 *    variable (piston 15%/turbin-heli 10%) + reserve (45/30) + TAF (0/30/60);
 *    TSF laut = Tr Go + Tr Back; OSE = endurance − TSF; A = (OSE/60)×V×S;
 *  - contoh template 'OSE Formula _INA' (piston, E=240, TAS=180, Sgo=Sback=
 *    60 NM) direproduksi persis: TSF 91 menit, OSE 149 menit;
 *  - NOTES: mampu / tidak mampu (+alasan +selisih waktu) / belum lengkap;
 *  - patch file template ASLI: nilai masuk sel milik template, formula asli
 *    hidup, sheet klon terdaftar, calcChain dibuang, fullCalcOnLoad aktif.
 * Jalankan: bun test tests/methods/iamsarEstWorksheet.test.ts
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  chartMinutesNm,
  computeEstAirWorksheet,
  computeEstMaritimeWorksheet,
  buildEstAirSheetPatches,
  buildEstMarSheetPatches,
  EST_AIR_BASE_SHEET,
  EST_MAR_BASE_SHEET,
} from '../../src/methods/iamsar/estWorksheet';
import { patchSheetXml, buildEstWorkbookBytes } from '../../src/methods/iamsar/forms/exportEstWorksheet';
import { calculateIamsarSruAsset } from '../../src/methods/iamsar/assetAllocation';
import { type SruAssetInput } from '../../src/lib/sar/assetAllocation';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';

const close = (a: number | null | undefined, b: number, eps = 1e-6): boolean =>
  a !== null && a !== undefined && Number.isFinite(a) && Math.abs(a - b) <= eps;

const baseAsset = (over: Partial<SruAssetInput> = {}): SruAssetInput => ({
  id: 'sru-1',
  name: 'SRU Uji',
  type: 'fixed-wing-aircraft',
  homeBaseName: 'Bandara Uji',
  homeBasePos: { lat: 0, lng: 0 },
  transitSpeedKts: 180,
  searchSpeedKts: 120,
  enduranceHours: 4,
  sweepWidthNm: 1,
  ...over,
});

// ---------------------------------------------------------------------------
// chartMinutesNm — 1 menit peta = 1 NM
// ---------------------------------------------------------------------------

describe('chartMinutesNm (skala peta 1 menit = 1 NM)', () => {
  test('1° latitude = 60 NM tepat (komponen utara-selatan)', () => {
    expect(close(chartMinutesNm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }), 60, 1e-9)).toBe(true);
    expect(close(chartMinutesNm({ lat: -6.8, lng: 112.5 }, { lat: -5.8, lng: 112.5 }), 60, 1e-9)).toBe(true);
  });

  test('1° longitude di ekuator = 60 NM; di lat 60° menyusut jadi 30 NM', () => {
    expect(close(chartMinutesNm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }), 60, 1e-9)).toBe(true);
    expect(close(chartMinutesNm({ lat: 60, lng: 0 }, { lat: 60, lng: 1 }), 30, 1e-6)).toBe(true);
  });

  test('resultan menit peta (Pythagoras pada skala latitude)', () => {
    // 3 menit utara + 4 menit timur di ekuator = 5 NM.
    expect(close(chartMinutesNm({ lat: 0, lng: 0 }, { lat: 0.05, lng: 4 / 60 }), 5, 1e-4)).toBe(true);
    // Simetris terhadap arah.
    expect(chartMinutesNm({ lat: 0, lng: 0 }, { lat: 1, lng: 1 }))
      .toBe(chartMinutesNm({ lat: 1, lng: 1 }, { lat: 0, lng: 0 }));
  });
});

// ---------------------------------------------------------------------------
// Engine OSE udara — paritas contoh template 'OSE Formula _INA'
// ---------------------------------------------------------------------------

describe('fail-closed CSP/Exit kosong (0,0 = marker belum diisi)', () => {
  test('udara: CSP/Exit {0,0} → transit 0, TSF/OSE null (bukan transit ke Teluk Guinea)', () => {
    const input = baseAsset({
      airEngineType: 'turbine',
      tafCondition: 'inter',
      homeBasePos: { lat: 3.6167, lng: 125.4083 },
    });
    const r = computeEstAirWorksheet(input, { lat: 0, lng: 0 }, { lat: 0, lng: 0 });
    expect(r.transitGoDistanceNm).toBe(0);
    expect(r.transitBackDistanceNm).toBe(0);
    expect(r.transitGoHours).toBe(0);
    expect(r.transitBackHours).toBe(0);
    expect(r.tsfMinutes).toBeNull();
    expect(r.oseMinutes).toBeNull();
    expect(r.oseHours).toBeNull();
    expect(r.notes.some((n) => n.includes('CSP / Exit Point belum diisi'))).toBe(true);
  });
  test('laut: salah satu titik kosong → TSF/OSE null (fail-closed, kedua titik wajib)', () => {
    const input = baseAsset({
      type: 'rescue-vessel',
      homeBasePos: { lat: -6.1, lng: 106.9 },
    });
    const r = computeEstMaritimeWorksheet(input, { lat: 0, lng: 0 }, { lat: -6.2, lng: 107.0 });
    expect(r.transitGoDistanceNm).toBe(0);
    expect(r.transitBackDistanceNm).toBeGreaterThan(0); // leg exit tetap terukur
    expect(r.tsfMinutes).toBeNull(); // TSF butuh KEDUA titik — bukan Tr Back saja
    expect(r.oseMinutes).toBeNull();
    expect(r.notes.some((n) => n.includes('CSP / Exit Point belum diisi'))).toBe(true);
  });
  test('sah: CSP/Exit benar-benar terisi → perilaku penuh tak berubah', () => {
    const input = baseAsset({ airEngineType: 'turbine', tafCondition: 'cerah' });
    const r = computeEstAirWorksheet(input, { lat: 0, lng: 1 }, { lat: 0, lng: 1 });
    expect(r.tsfMinutes).not.toBeNull();
    expect(r.oseMinutes).not.toBeNull();
  });
});

describe('computeEstAirWorksheet (engine AusSAR tanpa EST)', () => {
  test('contoh template _INA: piston, E=240, TAS=180, Sgo=Sback=60 NM → TSF 91, OSE 149', () => {
    // S go 60 NM = 1° longitude di ekuator; S back 60 NM. TAF cerah = 0 menit
    // (baris TAF kosong pada contoh master berkontribusi 0).
    const input = baseAsset({
      airEngineType: 'piston',
      tafCondition: 'cerah',
      homeBasePos: { lat: 0, lng: 0 },
    });
    const r = computeEstAirWorksheet(input, { lat: 0, lng: 1 }, { lat: 0, lng: 1 });
    // Tr Go = 60/180 jam = 20 menit; Tr Back sama → Total Tr 40 menit.
    expect(close(r.transitGoHours * 60, 20, 1e-9)).toBe(true);
    expect(close(r.transitBackHours * 60, 20, 1e-9)).toBe(true);
    // Variable transit piston = 15% × 40 = 6 menit; reserve 45; TAF cerah 0.
    expect(close(r.variableTransitMinutes!, 6, 1e-9)).toBe(true);
    expect(r.reserveMinutes).toBe(45);
    expect(r.tafMinutes).toBe(0);
    expect(close(r.tsfMinutes!, 40 + 6 + 45, 1e-9)).toBe(true); // 91 — persis template
    expect(close(r.oseMinutes!, 149, 1e-9)).toBe(true);
    expect(close(r.oseHours!, 149 / 60, 1e-9)).toBe(true);
    // A = (OSE/60) × V cari × S — TANPA faktor 0.85.
    expect(close(r.sweepAreaNm2, (149 / 60) * 120 * 1, 1e-9)).toBe(true);
    expect(r.isValid).toBe(true);
  });

  test('turbin + TAF inter: variable 10%, reserve 30, TAF 30 (paritas master OSE Formula)', () => {
    const input = baseAsset({
      airEngineType: 'turbine',
      tafCondition: 'inter',
      transitSpeedKts: 280,
      searchSpeedKts: 210,
      enduranceHours: 200 / 60, // 200 menit
      homeBasePos: { lat: 0, lng: 0 },
    });
    // S go 38 NM (38 menit latitude), S back 48 NM.
    const csp = { lat: 38 / 60, lng: 0 };
    const exit = { lat: 48 / 60, lng: 0 };
    const r = computeEstAirWorksheet(input, csp, exit);
    expect(close(r.transitGoHours * 60, 38 / 280 * 60, 1e-9)).toBe(true);
    expect(close(r.transitBackHours * 60, 48 / 280 * 60, 1e-9)).toBe(true);
    const totalTr = (38 + 48) / 280 * 60;
    expect(close(r.variableTransitMinutes!, totalTr * 0.10, 1e-9)).toBe(true);
    expect(r.reserveMinutes).toBe(30);
    expect(r.tafMinutes).toBe(30);
    expect(close(r.tsfMinutes!, totalTr + totalTr * 0.10 + 30 + 30, 1e-9)).toBe(true);
  });

  test('helikopter: variable 10% + reserve 30 (paritas engine AusSAR)', () => {
    const input = baseAsset({ type: 'helicopter', tafCondition: 'cerah' });
    const r = computeEstAirWorksheet(input, { lat: 0, lng: 0.5 }, { lat: 0, lng: 0.5 });
    // Total Tr = 2 leg × (30 NM / 180 kt × 60) = 20 menit → variable = 2 menit.
    expect(close(r.variableTransitMinutes!, (30 / 180 * 60 * 2) * 0.10, 1e-9)).toBe(true);
    expect(r.reserveMinutes).toBe(30);
    expect(r.tafMinutes).toBe(0);
  });

  test('udara tanpa engine type/TAF → TSF null (fail-closed, tidak mengarang)', () => {
    const r = computeEstAirWorksheet(baseAsset({}), { lat: 0, lng: 0.5 }, { lat: 0, lng: 0.5 });
    expect(r.tsfMinutes).toBeNull();
    expect(r.oseMinutes).toBeNull();
    expect(r.isValid).toBe(false);
    expect(r.notes[0]).toContain('BELUM DAPAT DINILAI');
  });

  test('TSF ≥ endurance → OSE defisit; notes menyebut alasan & selisih waktu', () => {
    const input = baseAsset({
      enduranceHours: 1,
      airEngineType: 'piston',
      tafCondition: 'tempo',
    });
    const r = computeEstAirWorksheet(input, { lat: 0, lng: 1 }, { lat: 0, lng: 1 });
    expect(r.isEnduranceDeficit).toBe(true);
    expect(r.isValid).toBe(false);
    expect(r.notes[0]).toContain('TIDAK MAMPU');
    expect(r.notes.some((line) => line.includes('Selisih waktu'))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Engine OSE laut — TSF = Tr Go + Tr Back (paritas template EST Mar)
// ---------------------------------------------------------------------------

describe('computeEstMaritimeWorksheet', () => {
  test('TSF = total transit; OSE = endurance − TSF; A tanpa EST', () => {
    const input = baseAsset({
      type: 'rescue-vessel',
      transitSpeedKts: 15,
      searchSpeedKts: 10,
      enduranceHours: 24,
      sweepWidthNm: 2,
      homeBasePos: { lat: -6.9, lng: 112.2 },
    });
    const r = computeEstMaritimeWorksheet(input, { lat: -6.8, lng: 112.5 }, { lat: -6.8, lng: 112.5 });
    expect(r.variableTransitMinutes).toBeNull();
    expect(r.reserveMinutes).toBeNull();
    expect(r.tafMinutes).toBeNull();
    const goMin = r.transitGoHours * 60;
    expect(close(r.tsfMinutes!, goMin * 2, 1e-9)).toBe(true);
    expect(close(r.oseMinutes!, 1440 - goMin * 2, 1e-9)).toBe(true);
    expect(close(r.sweepAreaNm2, (r.oseMinutes! / 60) * 10 * 2, 1e-9)).toBe(true);
    expect(r.isValid).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// NOTES — mampu / tidak mampu menyapu search area (+ selisih waktu)
// ---------------------------------------------------------------------------

describe('NOTES lembar EST (mampu menyapu search area?)', () => {
  test('MAMPU: waktu sapu ≤ OSE', () => {
    // OSE = 240 − (20+20 + 15%×40 + 45) = 149 menit = 2.4833 jam; area 100 NM²,
    // V cari 120 × S 1 → butuh 100/120 = 0.8333 jam ≤ OSE → MAMPU.
    const input = baseAsset({ airEngineType: 'piston', tafCondition: 'cerah', assignedAreaNm2: 100 });
    const r = computeEstAirWorksheet(input, { lat: 0, lng: 1 }, { lat: 0, lng: 1 });
    expect(r.notes[0]).toContain('MAMPU');
    expect(r.notes[0]).toContain('100 NM²');
    expect(r.timeDeficitHours !== null && r.timeDeficitHours <= 0).toBe(true);
  });

  test('TIDAK MAMPU: alasan + selisih waktu defisit', () => {
    const input = baseAsset({ airEngineType: 'piston', tafCondition: 'cerah', assignedAreaNm2: 3000, assignedSubArea: 'Sub-Area B' });
    const r = computeEstAirWorksheet(input, { lat: 0, lng: 1 }, { lat: 0, lng: 1 });
    expect(r.notes[0]).toContain('TIDAK MAMPU');
    expect(r.notes[0]).toContain('Sub-Area B');
    expect(r.notes.some((line) => line.includes('melebihi OSE'))).toBe(true);
    expect(r.notes.some((line) => line.includes('Selisih waktu'))).toBe(true);
    // Butuh 3000/120 = 25 jam vs OSE 2.4833 jam → defisit 22.5167 jam.
    expect(close(r.sweepTimeNeededHours!, 25, 1e-9)).toBe(true);
    expect(close(r.timeDeficitHours!, 25 - 149 / 60, 1e-6)).toBe(true);
  });

  test('luas area belum diisi & ada sub-area → belum dapat dinilai (fail-closed)', () => {
    const input = baseAsset({ airEngineType: 'piston', tafCondition: 'cerah', assignedSubArea: 'Sub-Area A' });
    const r = computeEstAirWorksheet(input, { lat: 0, lng: 1 }, { lat: 0, lng: 1 });
    expect(r.notes.some((line) => line.includes('belum dapat ditentukan'))).toBe(true);
    expect(r.sweepTimeNeededHours).toBeNull();
  });

  test('tanpa sub-area → fallback luas Ao penuh', () => {
    const input = baseAsset({ airEngineType: 'piston', tafCondition: 'cerah', assignedSubArea: '-' });
    const r = computeEstAirWorksheet(input, { lat: 0, lng: 1 }, { lat: 0, lng: 1 }, 100);
    expect(r.assignedAreaNm2).toBe(100);
    // Kapasitas 298 NM² ≥ area 100 NM² → MAMPU.
    expect(r.notes[0]).toContain('MAMPU');
  });
});

// ---------------------------------------------------------------------------
// calculateIamsarSruAsset — delegasi engine EST per domain
// ---------------------------------------------------------------------------

describe('calculateIamsarSruAsset (delegasi lembar EST)', () => {
  test('alut udara → math EST Air; alut laut → math EST Mar', () => {
    const air = calculateIamsarSruAsset(
      baseAsset({ airEngineType: 'piston', tafCondition: 'cerah' }),
      { lat: 0, lng: 1 }, { lat: 0, lng: 1 },
    );
    expect(close(air.tsfMinutes!, 91, 1e-9)).toBe(true);
    expect(air.totalTransitHours).toBeGreaterThan(0);
    const mar = calculateIamsarSruAsset(
      baseAsset({ type: 'rescue-vessel', transitSpeedKts: 15, searchSpeedKts: 10, enduranceHours: 24, sweepWidthNm: 2, homeBasePos: { lat: -6.9, lng: 112.2 } }),
      { lat: -6.8, lng: 112.5 }, { lat: -6.8, lng: 112.5 },
    );
    expect(mar.variableTransitMinutes).toBeNull();
    expect(mar.isValid).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Patch sel & file template ASLI (Formula_IAMSAR.xlsx)
// ---------------------------------------------------------------------------

describe('patch file template ASLI (input nilai, bukan generate ulang)', () => {
  const repoRoot = join(import.meta.dir, '..', '..');
  const templatePath = join(repoRoot, 'public', 'templates', 'iamsar', 'Formula_IAMSAR.xlsx');

  test('patchSheetXml: sel ada diganti (gaya dipertahankan), sel absen disisipkan urut', () => {
    const xml = '<sheetData><row r="1"><c r="A1" s="5" t="s"><v>9</v></c><c r="C1" s="7"/></row><row r="3"><c r="A3" s="5"/></row></sheetData>';
    const out = patchSheetXml(xml, [
      { ref: 'A1', kind: 'text', value: 'SRU <Uji> & Co' },
      { ref: 'B1', kind: 'number', value: 42, styleFrom: 'A1' },
      { ref: 'B3', kind: 'formula', value: 'A1+1', styleFrom: 'A3' },
      { ref: 'C1', kind: 'blank' },
    ]);
    expect(out).toContain('t="inlineStr"');
    expect(out).toContain('SRU &lt;Uji&gt; &amp; Co');
    expect(out).toContain('<c r="B1" s="5"><v>42</v></c>');
    expect(out).toContain('<c r="B3" s="5"><f>A1+1</f></c>');
    expect(out).toContain('<c r="C1" s="7"/>');
    // Urutan kolom dalam row tetap A, B, C.
    expect(out.indexOf('r="A1"')).toBeLessThan(out.indexOf('r="B1"'));
    expect(out.indexOf('r="B1"')).toBeLessThan(out.indexOf('r="C1"'));
  });

  test('builder patch EST Air: wiring piston vs turbin + TAF + NOTES', () => {
    const piston = buildEstAirSheetPatches(baseAsset({ airEngineType: 'piston', tafCondition: 'inter' }), { lat: 0, lng: 1 }, { lat: 0, lng: 1 }, 0, 0);
    expect(piston.baseSheet).toBe(EST_AIR_BASE_SHEET);
    expect(piston.sheetName).toBe(EST_AIR_BASE_SHEET);
    const pistonRefs = piston.patches.map((p) => p.ref);
    expect(pistonRefs).toContain('D5');
    expect(pistonRefs).toContain('H11');
    expect(pistonRefs).not.toContain('J15'); // J15 bawaan template tetap =P13
    expect(pistonRefs).toContain('J16'); // blank
    expect(pistonRefs).toContain('N19'); // reserve 45
    expect(pistonRefs).toContain('N25'); // TAF inter 30

    const turbine = buildEstAirSheetPatches(baseAsset({ airEngineType: 'turbine', tafCondition: 'cerah' }), { lat: 0, lng: 1 }, { lat: 0, lng: 1 }, 0, 1);
    expect(turbine.sheetName).toBe(`${EST_AIR_BASE_SHEET} 2`);
    const kinds = new Map(turbine.patches.map((p) => [p.ref, p.kind]));
    expect(kinds.get('J15')).toBe('blank');
    expect(kinds.get('J16')).toBe('formula');
    expect(kinds.get('N20')).toBe('number');
    expect(kinds.get('N24')).toBe('number');
    expect(turbine.patches.some((p) => p.ref === 'C40' && p.kind === 'text')).toBe(true);
  });

  test('builder patch EST Mar: header lengkap + NOTES (1 alut = 1 lembar)', () => {
    const mar = buildEstMarSheetPatches(baseAsset({ type: 'rescue-vessel', pic: 'Nakhoda Uji' }), { lat: -6.9, lng: 112.2 }, { lat: -6.8, lng: 112.5 }, 800, 1);
    expect(mar.baseSheet).toBe(EST_MAR_BASE_SHEET);
    expect(mar.sheetName).toBe(`${EST_MAR_BASE_SHEET} 2`);
    const refs = mar.patches.map((p) => p.ref);
    for (const ref of ['D5', 'M5', 'D6', 'D7', 'D8', 'M8', 'H11', 'H12', 'C25']) {
      expect(refs).toContain(ref);
    }
  });

  test('patch workbook ASLI: nilai masuk, formula hidup, klon terdaftar, calcChain hilang', async () => {
    const source = new Uint8Array(readFileSync(templatePath));
    const airAsset = baseAsset({
      name: 'BAS 301', airEngineType: 'piston', tafCondition: 'inter',
      pic: 'PT. Uji', assignedAreaNm2: 100,
    });
    const marAsset = baseAsset({
      name: 'KN SAR 301', type: 'rescue-vessel',
      transitSpeedKts: 15, searchSpeedKts: 10, enduranceHours: 24, sweepWidthNm: 2,
      homeBasePos: { lat: -6.9, lng: 112.2 },
    });
    const bytes = await buildEstWorkbookBytes(source, {
      airAssets: [airAsset],
      marAssets: [marAsset],
      csp: { lat: 0, lng: 0.5 },
      exitPoint: { lat: 0, lng: 0.5 },
      aoNm2: 0,
    });
    expect(bytes.length).toBeGreaterThan(1000);

    // Baca kembali dengan SheetJS (pola baca fileExtractor) — workbook sah.
    const wb = XLSX.read(bytes, { type: 'buffer' });
    expect(wb.SheetNames).toContain('EST Air');
    expect(wb.SheetNames).toContain('EST Mar');
    const sheet = wb.Sheets['EST Air'];
    expect(sheet['D5']?.v).toBe('BAS 301');
    expect(sheet['M5']?.v).toBe('PT. Uji');
    expect(sheet['D6']?.v).toBe(240);
    expect(sheet['N25']?.v).toBe(30);
    // Formula asli template tetap hidup (tidak digenerate ulang).
    expect(sheet['N11']?.f).toBe('(H11/J11)*60');
    expect(sheet['P31']?.f).toBe('SUM(P13:P29)');
    expect(sheet['P35']?.f).toBe('H35-J35');
    const marSheet = wb.Sheets['EST Mar'];
    expect(marSheet['D5']?.v).toBe('KN SAR 301');
    expect(marSheet['P17']?.f).toBe('P13');
    expect(marSheet['P21']?.f).toBe('H21-J21');

    // Struktur OOXML: calcChain dibuang, fullCalcOnLoad aktif.
    const zip = await JSZip.loadAsync(bytes);
    expect(zip.file('xl/calcChain.xml')).toBeNull();
    const workbookXml = await zip.file('xl/workbook.xml')!.async('text');
    expect(workbookXml).toContain('fullCalcOnLoad="1"');
    const contentTypes = await zip.file('[Content_Types].xml')!.async('text');
    expect(contentTypes).not.toContain('/xl/calcChain.xml');
  });
});
