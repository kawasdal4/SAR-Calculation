/**
 * TEST SEED TRANSIT ALOKASI ASET DARI TITIK DATUM (laporan operator:
 * "untuk worksheet alokasi aset Udara, nilai S go dan S back belum muncul").
 *
 * Yang diuji (seedIamsarAssetAllocTransitFromDatum — decisionAutoFill.ts):
 *  - CSP/Exit Point global (0,0) diisi titik datum engine (tengah G.1–G.2)
 *    → Transit Go/Back (S go/S back lembar EST) kini terhitung;
 *  - nilai CSP/Exit yang SUDAH diisi planner tidak ditimpa (manual menang);
 *  - waktu keberangkat lembar kosong diisi Datum Time kasus (id.dateTime);
 *  - idempotent: pemanggilan ulang tidak menulis apa pun (sudah terisi);
 *  - tanpa datum engine → tidak ada penulisan (fail-closed, tanpa rekaan).
 *
 * Jalankan: bun test tests/iamsarTransitSeed.test.ts
 */
import { afterAll, afterEach, describe, expect, test } from 'bun:test';
import type { IamsarEngineResults } from '../src/methods/iamsar/forms/types';
import { seedIamsarAssetAllocTransitFromDatum } from '../src/methods/iamsar/decisionAutoFill';
import {
  IAMSAR_ASSET_ALLOC_EMPTY_PERSIST,
  iamsarAssetAllocStorageKey,
  readIamsarAssetAllocPersist,
  writeIamsarAssetAllocPersist,
  type IamsarAssetAllocPersist,
} from '../src/lib/sar/iamsarAssetAllocStore';

/* ---------------- shim localStorage browser (jalur persist aktual) ---------------- */

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string): string | null { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}
const storage = new MemoryStorage();
const priorWindow = (globalThis as Record<string, unknown>).window;
const priorLocalStorage = (globalThis as Record<string, unknown>).localStorage;
(globalThis as Record<string, unknown>).window = {
  localStorage: storage,
  dispatchEvent: () => true,
};
(globalThis as Record<string, unknown>).localStorage = storage;
afterAll(() => {
  // Bersihkan shim — file lain (caseProfile dst.) menguji lingkungan TANPA
  // window; shim yang bocor mengubah hasil mereka (bun: satu proses).
  if (priorWindow === undefined) delete (globalThis as Record<string, unknown>).window;
  else (globalThis as Record<string, unknown>).window = priorWindow;
  if (priorLocalStorage === undefined) delete (globalThis as Record<string, unknown>).localStorage;
  else (globalThis as Record<string, unknown>).localStorage = priorLocalStorage;
});

const resetDomain = (domain: 'udara' | 'laut'): void => {
  window.localStorage.removeItem(iamsarAssetAllocStorageKey(domain));
};

const makeAssets = (): IamsarAssetAllocPersist['assets'] => ([
  {
    id: 'sru-hr3604', name: 'HR-3604', type: 'helicopter',
    homeBaseName: 'Lokasi aset HR-3604', homeBasePos: { lat: -6.8417, lng: 105.4917 },
    transitSpeedKts: 150, searchSpeedKts: 90, enduranceHours: 2.75, sweepWidthNm: 0,
    assignedSubArea: '-', tafCondition: 'inter', airEngineType: 'turbine',
  },
]);

const makeDatumResults = (left: { lat: number; lng: number }, right: { lat: number; lng: number }): IamsarEngineResults =>
  ({
    datum: { datumLeft: left, datumRight: right },
  }) as unknown as IamsarEngineResults;

describe('SEED TRANSIT ALOKASI ASET — S go/S back muncul otomatis dari titik Datum', () => {
  afterEach(() => {
    resetDomain('udara');
    resetDomain('laut');
  });

  test('CSP/Exit global (0,0) diisi titik datum engine — S go/S back lembar EST kini terhitung', () => {
    writeIamsarAssetAllocPersist('udara', { ...IAMSAR_ASSET_ALLOC_EMPTY_PERSIST, assets: makeAssets() });
    const before = readIamsarAssetAllocPersist('udara');
    expect(before.csp).toEqual({ lat: 0, lng: 0 });

    const results = makeDatumResults(
      { lat: -6.7, lng: 105.2 },
      { lat: -6.9, lng: 105.4 },
    );
    const summary = seedIamsarAssetAllocTransitFromDatum(results, { 'id.dateTime': '1119.0700 Z' });

    const after = readIamsarAssetAllocPersist('udara');
    // CSP/Exit = tengah G.1–G.2 (toleransi float).
    expect(after.csp.lat).toBeCloseTo(-6.8, 9);
    expect(after.csp.lng).toBeCloseTo(105.3, 9);
    expect(after.exitPoint.lat).toBeCloseTo(-6.8, 9);
    expect(after.exitPoint.lng).toBeCloseTo(105.3, 9);
    // Waktu berangkat lembar = Datum Time kasus (07:00).
    expect(after.depTimeByAsset?.['sru-hr3604']).toBe('07:00');
    expect(summary.length).toBeGreaterThan(0);
  });

  test('CSP/Exit yang SUDAH diisi planner TIDAK ditimpa (manual menang)', () => {
    writeIamsarAssetAllocPersist('udara', {
      ...IAMSAR_ASSET_ALLOC_EMPTY_PERSIST,
      assets: makeAssets(),
      csp: { lat: -6.5, lng: 105.0 },
      exitPoint: { lat: -6.6, lng: 105.1 },
    });
    seedIamsarAssetAllocTransitFromDatum(
      makeDatumResults({ lat: -6.7, lng: 105.2 }, { lat: -6.9, lng: 105.4 }),
      { 'id.dateTime': '1119.0700 Z' },
    );
    const after = readIamsarAssetAllocPersist('udara');
    expect(after.csp).toEqual({ lat: -6.5, lng: 105.0 });
    expect(after.exitPoint).toEqual({ lat: -6.6, lng: 105.1 });
  });

  test('idempotent — pemanggilan ulang tidak menulis ulang apa pun', () => {
    writeIamsarAssetAllocPersist('udara', { ...IAMSAR_ASSET_ALLOC_EMPTY_PERSIST, assets: makeAssets() });
    const results = makeDatumResults({ lat: -6.7, lng: 105.2 }, { lat: -6.9, lng: 105.4 });
    const values = { 'id.dateTime': '1119.0700 Z' };
    seedIamsarAssetAllocTransitFromDatum(results, values);
    const first = JSON.stringify(readIamsarAssetAllocPersist('udara'));
    const secondSummary = seedIamsarAssetAllocTransitFromDatum(results, values);
    expect(JSON.stringify(readIamsarAssetAllocPersist('udara'))).toBe(first);
    expect(secondSummary).toEqual([]);
  });

  test('tanpa datum engine → tidak ada penulisan (fail-closed, tanpa rekaan)', () => {
    writeIamsarAssetAllocPersist('udara', { ...IAMSAR_ASSET_ALLOC_EMPTY_PERSIST, assets: makeAssets() });
    const summary = seedIamsarAssetAllocTransitFromDatum({ datum: null } as unknown as IamsarEngineResults, {});
    expect(summary).toEqual([]);
    const after = readIamsarAssetAllocPersist('udara');
    expect(after.csp).toEqual({ lat: 0, lng: 0 });
    expect(after.depTimeByAsset).toBeUndefined();
  });

  test('Datum Time turunan DTG worksheet ASW dipakai bila id.dateTime kosong', () => {
    writeIamsarAssetAllocPersist('udara', { ...IAMSAR_ASSET_ALLOC_EMPTY_PERSIST, assets: makeAssets() });
    const summary = seedIamsarAssetAllocTransitFromDatum(
      makeDatumResults({ lat: -6.7, lng: 105.2 }, { lat: -6.9, lng: 105.4 }),
      { 'asw.datumTime': '1119.0700 Z' },
    );
    const after = readIamsarAssetAllocPersist('udara');
    expect(after.depTimeByAsset?.['sru-hr3604']).toBe('07:00');
    expect(summary.length).toBeGreaterThan(0);
  });
});
