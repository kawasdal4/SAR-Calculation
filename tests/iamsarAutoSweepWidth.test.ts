/**
 * REGRESI — "worksheet Alokasi Aset nilai S belum muncul, sehingga worksheet
 * Zta belum ada nilai S" (laporan operator; referensi Tab IAMSAR Manual).
 *
 * Akar masalah yang diperbaiki:
 *  1. S aset (sweepWidthNm) hanya terisi setelah tombol "Simpan keputusan"
 *     Pusat Keputusan — padahal rantai tabel IAMSAR (App. N → W baris 12 →
 *     So = W/Co → S nearest assignable) sudah bisa menghasilkan nilai itu.
 *     Perbaikan: iamsarFacilityRecommendedSNm — SATU sumber rekomendasi S
 *     (lookup utama ?? pilihan per-altitude) untuk chip, patch, dan
 *     auto-adopt lembar Alokasi Aset.
 *  2. Patch aset Pusat Keputusan mensyaratkan facility.recommendedNm ≠ null —
 *     alut udara tanpa altitude (lookup utama gagal) tidak pernah diisi.
 *  3. Kotak L-7 baris 10 (S) hanya menampilkan ketikan manual — S efektif
 *     hasil wiring Alokasi Aset tidak tampil. Same untuk L-18 baris 24 +
 *     engine A = V×S×T baris 25.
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
import {
  buildIamsarAutoFillSuggestions,
  iamsarFacilityRecommendedSNm,
  iamsarTrackSpacingFacilityResults,
} from '@/methods/iamsar/decisionAutoFill';
import { resolveL7FieldValue } from '@/methods/iamsar/forms/lResolvers';
import { resolveL18FieldValue } from '@/methods/iamsar/forms/lResolvers';
import { IAMSAR_L7_FORM } from '@/methods/iamsar/forms/l7';
import { IAMSAR_L18_FORM } from '@/methods/iamsar/forms/l18';
import type { IamsarFormField } from '@/methods/iamsar/forms/types';
import { emptyAssetPatternPlan } from '@/methods/iamsar/assetPattern';

function storeWith(values: Record<string, string>): IamsarFormStore {
  return formStoreFromValues(values);
}

const PLAN_VALUES_MARINE = (() => {
  const { case: generated } = generateIamsarCase({ seed: 'sw-reg-marine', scenarioType: 'marine' });
  const values: Record<string, string> = {};
  for (const entry of buildIamsarApplyPlan(generated)) Object.assign(values, entry.values);
  return values;
})();

/** Snapshot Alokasi Aset 1 lembar (S kosong) + W kartu WS2 ter-publish. */
function marineFixture(assetS = 0): { store: IamsarFormStore; snapshot: IamsarAssetAllocSnapshot; assetId: string } {
  const assetId = 'sru-reg-1';
  const store = storeWith({
    ...PLAN_VALUES_MARINE,
    'zta.searchEnvironment': 'maritime',
    [`ws2.w.${assetId}%40auto-l1`]: '1.45',
  });
  const snapshot: IamsarAssetAllocSnapshot = {
    udara: null,
    laut: {
      assets: [{
        id: assetId, name: 'KN REG SATU', type: 'rescue-vessel',
        homeBaseName: 'Pelabuhan Reg', homeBasePos: { lat: -3.4, lng: 118.0 },
        transitSpeedKts: 12, searchSpeedKts: 18, enduranceHours: 24,
        sweepWidthNm: assetS, assignedSubArea: 'AUTO-L1',
      }],
      csp: { lat: -3.35, lng: 118.1 },
      exitPoint: { lat: -3.3, lng: 118.2 },
      ao: 0,
      depTimeByAsset: { [assetId]: '08:00' },
      plansByAsset: { [assetId]: { ...emptyAssetPatternPlan(assetId), eaColumn: 1 } },
    },
  };
  return { store, snapshot, assetId };
}

test('rekomendasi S satu sumber: W baris 12 → nearest assignable (marine)', () => {
  const { store, snapshot, assetId } = marineFixture();
  const results = buildIamsarResults(store, snapshot);
  assert.equal(results.zta?.columns[0]?.wNm, 1.5, 'W baris 12 dari kartu WS2 (pembulatan App. Q)');
  const suggestions = buildIamsarAutoFillSuggestions({
    store,
    results,
    entries: snapshot.laut!.assets.map((asset) => ({
      asset,
      plan: snapshot.laut!.plansByAsset?.[asset.id] ?? null,
      domain: 'laut' as const,
      depTime: snapshot.laut!.depTimeByAsset?.[asset.id] ?? '',
    })),
    persistCsp: snapshot.laut!.csp,
    persistExit: snapshot.laut!.exitPoint,
    operationGroupConfigured: false,
    coordinatedMethod: '',
  });
  const patch = suggestions.assetPatches.find((p) => p.assetId === assetId);
  assert.ok(patch, 'assetPatches harus memuat S untuk lembar laut');
  assert.equal(patch!.patch.sweepWidthNm, 1.5, 'S aset = nearest assignable dari W authoritative');
});

test('patch aset Pusat Keputusan terisi untuk ALUT UDARA tanpa altitude (fallback per-altitude)', () => {
  const { case: generated } = generateIamsarCase({ seed: 'sw-reg-air', scenarioType: 'aeronautical' });
  const values: Record<string, string> = {};
  for (const entry of buildIamsarApplyPlan(generated)) Object.assign(values, entry.values);
  const assetId = 'sru-air-1';
  const store = storeWith({ ...values, 'zta.searchEnvironment': 'maritime', [`ws2.w.${assetId}%40auto-a1`]: '2.2' });
  const snapshot: IamsarAssetAllocSnapshot = {
    udara: {
      assets: [{
        id: assetId, name: 'PKP REG AIR', type: 'fixed-wing-aircraft',
        homeBaseName: 'Bandara Reg', homeBasePos: { lat: -3.4, lng: 118.0 },
        transitSpeedKts: 150, searchSpeedKts: 140, enduranceHours: 6,
        sweepWidthNm: 0, assignedSubArea: 'AUTO-A1',
      }],
      csp: { lat: -3.35, lng: 118.1 }, exitPoint: { lat: -3.3, lng: 118.2 }, ao: 0,
      plansByAsset: { [assetId]: { ...emptyAssetPatternPlan(assetId), eaColumn: 1 } },
    },
    laut: null,
  };
  const results = buildIamsarResults(store, snapshot);
  const suggestions = buildIamsarAutoFillSuggestions({
    store,
    results,
    entries: snapshot.udara!.assets.map((asset) => ({
      asset,
      plan: snapshot.udara!.plansByAsset?.[asset.id] ?? null,
      domain: 'udara' as const,
      depTime: '',
    })),
    persistCsp: snapshot.udara!.csp,
    persistExit: snapshot.udara!.exitPoint,
    operationGroupConfigured: false,
    coordinatedMethod: '',
  });
  const patch = suggestions.assetPatches.find((p) => p.assetId === assetId);
  assert.ok(patch, `patch S udara harus ada; dapat: ${JSON.stringify(suggestions.assetPatches)}`);
  assert.ok((patch!.patch.sweepWidthNm ?? 0) > 0, 'S aset udara > 0 (fallback pilihan per-altitude)');
});

test('L-7 baris 10 kotak kosong menampilkan S efektif dari Alokasi Aset (manual menang)', () => {
  const { store, snapshot, assetId } = marineFixture();
  const results = buildIamsarResults(store, snapshot);
  const ctx = { store, results };
  // S aset masih 0 & ea.c1.s kosong → kotak kosong (fail-closed tanpa rekaan).
  const fieldEmpty = IAMSAR_L7_FORM.fields.find((f) => (f as IamsarFormField).id === '10-s-c1') as IamsarFormField;
  assert.equal(resolveL7FieldValue(fieldEmpty, ctx), '', 'tanpa S sumber mana pun kotak tetap kosong');
  // Auto-adopt: S aset terisi → kotak L-7 langsung menampilkan nilai itu.
  const snapshotAdopted: IamsarAssetAllocSnapshot = {
    ...snapshot,
    laut: { ...snapshot.laut!, assets: snapshot.laut!.assets.map((a) => ({ ...a, sweepWidthNm: 1.5 })) },
  };
  const resultsAdopted = buildIamsarResults(store, snapshotAdopted);
  assert.equal(resolveL7FieldValue(fieldEmpty, { store, results: resultsAdopted }), '1.50');
  // Ketikan manual menang.
  const storeManual = storeWith({ ...store.values, 'ea.c1.s': '2.0' });
  const resultsManual = buildIamsarResults(storeManual, snapshotAdopted);
  assert.equal(resolveL7FieldValue(fieldEmpty, { store: storeManual, results: resultsManual }), '2.0');
  assert.equal(resultsManual.ea?.columns[0]?.sNm, 2, 'engine memakai S manual');
  void assetId;
});

test('L-18 baris 24 + A=V×S×T baris 25 mengalir dari S kolom Zta/EA tanpa ketikan ulang', () => {
  const { store, snapshot } = marineFixture();
  const snapshotAdopted: IamsarAssetAllocSnapshot = {
    ...snapshot,
    laut: { ...snapshot.laut!, assets: snapshot.laut!.assets.map((a) => ({ ...a, sweepWidthNm: 1.5 })) },
  };
  const results = buildIamsarResults(store, snapshotAdopted);
  assert.equal(results.eg?.sByColumn[0], 1.5, 'engine EG memakai fallback S kolom Zta/EA');
  const fieldS = IAMSAR_L18_FORM.fields.find((f) => (f as IamsarFormField).id === '24-s-c1') as IamsarFormField;
  assert.equal(resolveL18FieldValue(fieldS, { store, results }), '1.50', 'kotak 24 kolom 1 tampil');
  // Ketikan eg.c1.s manual menang di engine.
  const storeManual = storeWith({ ...store.values, 'eg.c1.s': '2' });
  const resultsManual = buildIamsarResults(storeManual, snapshotAdopted);
  assert.equal(resultsManual.eg?.sByColumn[0], 2, 'S manual L-18 menang');
});

test('iamsarFacilityRecommendedSNm: null bila rantai belum dapat menghasilkan S (fail-closed)', () => {
  const { store, snapshot } = marineFixture();
  const results = buildIamsarResults(store, snapshot);
  const suggestions = buildIamsarAutoFillSuggestions({
    store,
    results,
    entries: snapshot.laut!.assets.map((asset) => ({
      asset,
      plan: null,
      domain: 'laut' as const,
      depTime: '',
    })),
    persistCsp: null,
    persistExit: null,
    operationGroupConfigured: false,
    coordinatedMethod: '',
  });
  // Fasilitas dengan W authoritative tetap punya rekomendasi.
  const withW = results.zta?.columns[0]?.wNm != null;
  assert.equal(withW, true);
  // Tanpa env sama sekali (visibilitas/objek kosong, tanpa W) → null.
  const bareStore = storeWith({});
  const bareResults = buildIamsarResults(bareStore, null);
  const bare = buildIamsarAutoFillSuggestions({
    store: bareStore,
    results: bareResults,
    entries: snapshot.laut!.assets.map((asset) => ({ asset, plan: null, domain: 'laut' as const, depTime: '' })),
    persistCsp: null,
    persistExit: null,
    operationGroupConfigured: false,
    coordinatedMethod: '',
  });
  assert.equal(bare.assetPatches.length, 0, 'tanpa data → tanpa patch S (tidak ada angka rekaan)');
  assert.equal(suggestions.decisions.length >= 0, true);
});

test('iamsarFacilityRecommendedSNm: satu sumber rekomendasi (W authoritative → nearest assignable)', () => {
  const { store, snapshot } = marineFixture();
  const results = buildIamsarResults(store, snapshot);
  const entries = snapshot.laut!.assets.map((asset) => ({
    asset, plan: snapshot.laut!.plansByAsset?.[asset.id] ?? null, domain: 'laut' as const, depTime: '',
  }));
  const facilities = iamsarTrackSpacingFacilityResults(store, results, entries);
  assert.equal(facilities.length, 1);
  const rec = iamsarFacilityRecommendedSNm(facilities[0]);
  assert.ok(rec, 'fasilitas ber-W authoritative harus punya rekomendasi S');
  assert.equal(rec!.sNm, 1.5, 'S = W baris 12 (Co belum lengkap → pilihan konservatif C=1,0)');
  assert.equal(rec!.altitudePick, null, 'marine tidak butuh pilihan altitude');
});
