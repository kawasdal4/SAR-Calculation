/**
 * Rantai WS2 → Zta → EA otomatis (permintaan operator: "user tidak perlu
 * cari-cari nilai di table/kurva, semua harus berjalan otomatis").
 * 1. FALLBACK POSISI ztaColumnInputs: kolom tanpa identitas r1/r2 memakai aset
 *    Alokasi Aset terurut — allocation terderivasi tanpa ketikan operator.
 * 2. buildIamsarApplyPlan marine mengisi kunci wiring hilir: id.searchObject
 *    (katalog N-4), zta.visNm, zta.weather, lw.entry (kategori Figure N-2/N-3).
 */
import { test } from 'bun:test';
import assert from 'node:assert/strict';
import {
  buildIamsarResults,
  formStoreFromValues,
  type IamsarAssetAllocSnapshot,
  type IamsarFormStore,
} from '@/lib/sar/iamsarFormState';
import { buildIamsarApplyPlan, generateIamsarCase } from '@/lib/sar/iamsarCaseGenerator';
import { mapIamsarSearchObjectToWs2 } from '@/lib/sar/iamsarWs2State';

function storeWith(values: Record<string, string>): IamsarFormStore {
  return formStoreFromValues(values);
}

const allocSnapshot = (sruType: string): IamsarAssetAllocSnapshot => ({
  udara: null,
  laut: {
    assets: [
      {
        id: 'sru-test-1',
        name: 'KN TEST SATU',
        type: sruType,
        homeBaseName: 'Pelabuhan Test',
        homeBasePos: { lat: -3.4, lng: 118.0 },
        transitSpeedKts: 12,
        searchSpeedKts: 18,
        enduranceHours: 24,
        sweepWidthNm: 0,
        assignedSubArea: 'AUTO-L1',
      },
    ],
    csp: { lat: -3.4, lng: 118.0 },
    exitPoint: { lat: -3.4, lng: 118.0 },
    ao: 0,
  },
});

test('fallback posisi: kolom Zta tanpa r1/r2 tetap mendapat alokasi aset', () => {
  const store = storeWith({
    // Datum minimal — sumber Zta SR; TWC/LW/E default tidak wajib untuk
    // pemeriksaan alokasi kolom.
    lat: '3 23.7 S',
    lng: '118 4.5 E',
    intervalHours: '15',
    'zta.visNm': '10',
    'zta.weather': 'calm',
    'id.searchObject': '6-person liferaft',
    'zta.searchEnvironment': 'maritime',
  });
  const results = buildIamsarResults(store, allocSnapshot('rescue-vessel'));
  const col1 = results.zta?.columns[0];
  assert.ok(col1?.allocation, 'kolom 1 harus mendapat alokasi via fallback posisi (r1/r2 kosong)');
  assert.equal(col1.allocation.assetId, 'sru-test-1');
  assert.equal(col1.allocation.assignedSubArea, 'AUTO-L1');
  assert.equal(col1.allocation.vKts, 18);
});

test('fallback posisi tidak menimpa identitas r1/r2 yang diketik operator', () => {
  const store = storeWith({
    lat: '3 23.7 S',
    lng: '118 4.5 E',
    intervalHours: '15',
    'zta.visNm': '10',
    'zta.weather': 'calm',
    'id.searchObject': '6-person liferaft',
    'zta.searchEnvironment': 'maritime',
    'zta.c1.r2': 'KN TEST SATU',
  });
  const results = buildIamsarResults(store, allocSnapshot('rescue-vessel'));
  const col1 = results.zta?.columns[0];
  assert.ok(col1?.allocation, 'pencocokan identitas r2 tetap jalan');
  assert.equal(col1.allocation.assetId, 'sru-test-1');
});

test('buildIamsarApplyPlan marine mengisi kunci wiring hilir WS2/Zta/LW', () => {
  const { case: c } = generateIamsarCase({ seed: 'cascade-test', scenarioType: 'marine' });
  const plan = buildIamsarApplyPlan(c);
  const ztaEntry = plan.find((p) => p.formId === 'iamsar-zta');
  assert.ok(ztaEntry, 'plan harus memuat entry iamsar-zta');
  assert.equal(ztaEntry.values['zta.visNm'], String(c.visibilityNm));
  assert.ok(Number(ztaEntry.values['zta.visNm']) > 0, 'visibilitas marine harus > 0 NM');
  assert.ok(['calm', 'moderate', 'severe'].includes(ztaEntry.values['zta.weather'] ?? ''));
  assert.ok(
    ['6-person liferaft', 'Boat <5 m (17 ft)', 'Boat 7 m (23 ft)', 'Boat 12 m (40 ft)'].includes(ztaEntry.values['id.searchObject'] ?? ''),
    `id.searchObject harus label katalog N-4, dapat: ${ztaEntry.values['id.searchObject']}`,
  );
  const lwEntry = plan.find((p) => p.formId === 'iamsar-lw');
  assert.ok(lwEntry, 'plan marine harus memuat entry iamsar-lw');
  assert.match(lwEntry.values['lw.entry'] ?? '', /^n[23]-/, 'lw.entry = id kategori Figure N-2/N-3');
  // WAKTU DISTRESS/DATUM — kunci keputusan rantai hilir (Date/time header L-1
  // + seed waktu keberangkat Pusat Keputusan); format Basarnas "MMDD.HHMM".
  const aswEntry = plan.find((p) => p.formId === 'iamsar-asw');
  assert.ok(aswEntry, 'plan marine harus memuat entry iamsar-asw');
  assert.match(aswEntry.values['asw.distressTime'] ?? '', /^\d{4}\.\d{4}$/, 'asw.distressTime format MMDD.HHMM');
  assert.match(aswEntry.values['asw.datumTime'] ?? '', /^\d{4}\.\d{4}$/, 'asw.datumTime format MMDD.HHMM');
});

test('padanan konservatif N-4 → N-5/N-6 untuk SRU udara (objek kasus marine tanpa baris udara)', () => {
  // Objek N-4 (Boat 7 m / 12 m) tidak punya baris eksplisit di tabel udara;
  // SRU udara tidak boleh macet "category unavailable" — sistem memakai
  // kategori Power boat N-5/N-6 terdekat di sisi kecil (konservatif).
  assert.equal(mapIamsarSearchObjectToWs2('Boat 7 m (23 ft)', 'fixed-wing'), 'power-boat-6m');
  assert.equal(mapIamsarSearchObjectToWs2('Boat 7 m (23 ft)', 'helicopter'), 'power-boat-6m');
  assert.equal(mapIamsarSearchObjectToWs2('Boat 12 m (40 ft)', 'fixed-wing'), 'power-boat-10m');
  assert.equal(mapIamsarSearchObjectToWs2('Boat 24 m (79 ft)', 'fixed-wing'), 'power-boat-24m');
  assert.equal(mapIamsarSearchObjectToWs2('Boat <5 m (17 ft)', 'fixed-wing'), 'power-boat-lt5m');
  // Platform marine tetap memakai baris N-4 eksplisit.
  assert.equal(mapIamsarSearchObjectToWs2('Boat 7 m (23 ft)', 'marine'), 'boat-7m');
  assert.equal(mapIamsarSearchObjectToWs2('6-person liferaft', 'fixed-wing'), 'liferaft-6');
});

test('rantai penuh: W dari ws2.w + keputusan Pusat Keputusan → Zta T/Z/Za → EA So/S/area', () => {
  // Rantai persis alur nyata: generator soal (Terapkan) → plan penuh termasuk
  // TWC/LW/Zta conditions, lalu W kartu WS2 + keputusan Pusat Keputusan.
  const { case: generated } = generateIamsarCase({ seed: 'cascade-full', scenarioType: 'marine' });
  const planValues: Record<string, string> = {};
  for (const entry of buildIamsarApplyPlan(generated)) {
    Object.assign(planValues, entry.values);
  }
  const store = storeWith({
    ...planValues,
    'zta.searchEnvironment': 'maritime',
    // Kartu WS2 ter-publish (publish client → kunci bersama, terverifikasi di UI):
    'ws2.w.sru-test-1%40auto-l1': '1.45',
    // Keputusan Pusat Keputusan (auto-fill "Simpan"):
    'ea.datumKind': 'leeway',
    'ea.fsMode': 'ideal',
    'ea.c1.s': '1.45',
    'zta.c1.sunsetRef': 'BOTH',
    'zta.opDate': '2026-11-29',
  });
  const assetAlloc: IamsarAssetAllocSnapshot = {
    udara: null,
    laut: {
      assets: [
        {
          id: 'sru-test-1',
          name: 'KN TEST SATU',
          type: 'rescue-vessel',
          homeBaseName: 'Pelabuhan Test',
          homeBasePos: { lat: -3.4, lng: 118.0 },
          transitSpeedKts: 12,
          searchSpeedKts: 18,
          enduranceHours: 24,
          sweepWidthNm: 0,
          assignedSubArea: 'AUTO-L1',
        },
      ],
      csp: { lat: -3.35, lng: 118.1 },
      exitPoint: { lat: -3.3, lng: 118.2 },
      ao: 0,
      depTimeByAsset: { 'sru-test-1': '08:00' },
    },
  };
  const results = buildIamsarResults(store, assetAlloc);
  const col1 = results.zta?.columns[0];
  assert.ok(col1?.wNm, 'Zta baris 12 W harus dari ws2.w (1.5 setelah pembulatan App. Q)');
  assert.equal(col1.wNm, 1.5);
  assert.ok(col1.tH, 'Zta baris 6 T harus terisi (sunsetRef BOTH + ETA dari dep/alokasi)');
  assert.ok(col1.zNm2 && col1.zNm2 > 0, 'Zta baris 13 Z = V×T×W harus terisi');
  assert.ok(results.zta?.ztaNm2 && results.zta.ztaNm2 > 0, 'Zta baris 14 Za harus terisi');
  const ea = results.ea;
  assert.ok(ea?.fsChosen, 'EA fs terpilih dari keputusan ea.fsMode');
  assert.ok(ea?.soByColumn?.[0], 'EA baris 9 So = W/Co harus terisi');
  const sCol = ea?.columns?.[0];
  assert.ok(sCol && sCol.sNm && sCol.sNm > 0, 'EA baris 10 S kolom 1 harus terisi (auto-fill ea.c1.s)');
  assert.ok(ea?.aoNm2 && ea.aoNm2 > 0, 'EA baris 7 Ao harus terisi');
  assert.ok(ea?.lengthNm && ea.widthNm, 'EA baris 14.a/14.b harus terisi');
});
