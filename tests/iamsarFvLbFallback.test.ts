/**
 * Regresi laporan operator (IAMSAR, kasus "PK-TAL Rusak Mesin"):
 *  1. Baris 10 worksheet Zta — Velocity correction factor (f_v, "aircraft
 *     only") KOSONG untuk kolom pesawat yang V-nya datang dari wiring
 *     Alokasi Aset (bukan ketikan manual baris 3). Perbaikan: request lookup
 *     memakai fallback `allocation.vKts` sehingga band kecepatan Tabel N-8
 *     terbentuk dan f_v terisi (IAMSAR Vol III App. N-8).
 *  2. Baris 14.a.iii worksheet EA — Length of the Base Line (L_b) tampil
 *     "N/A" untuk datum point / leeway divergence (IAMSAR Vol II App. L-7:
 *     L_b hanya berlaku untuk line datum), tanpa angka rekaan.
 */
import { describe, expect, test } from 'bun:test';

import { classifyZtaLookupRequest } from '../src/methods/iamsar/ztaLookup';
import { lookupFsN8 } from '../src/methods/iamsar/sweepWidthN';
import { resolveL7FieldValue } from '../src/methods/iamsar/forms/lResolvers';
import { IAMSAR_L7_FORM } from '../src/methods/iamsar/forms/l7';
import {
  defaultIamsarFormStore,
  formStoreFromValues,
  resultsWithDatum,
  type IamsarFormStore,
} from '../src/lib/sar/iamsarFormState';

describe('f_v pesawat — fallback kecepatan Alokasi Aset', () => {
  test('V dari alokasi (90 kt fixed-wing) menghasilkan band N-8 + f_v terisi', () => {
    // Pola request persis seperti iamsarFormState: manual vCol kosong →
    // fallback vKts alokasi.
    const req = classifyZtaLookupRequest({
      facilityText: 'HR-3604',
      designationText: 'Sub-Area A',
      assetType: 'fixed-wing-aircraft',
      objectText: 'Raft 6-person',
      // Visibilitas aktual terisi di worksheet (baris 9 Wu sudah terisi pada
      // kasus operator) — syarat lookup Wu/f_v.
      visibilityNm: 5,
      altitudeFt: 1000,
      weatherBand: null,
      // KUNCI PERBAIKAN: baris 3 (V) kosong → fallback kecepatan Alokasi Aset.
      searchSpeedKts: 90,
    });
    expect(req).not.toBeNull();
    expect(req!.speedBandN8).toBe(150); // nearest(90, [150,180,210]) — Tabel N-8
    expect(req!.objectClassN8).toBe('raft-6-25');
    // f_v dari Tabel N-8 terhitung untuk band itu (bukan null/kosong).
    const facility = req!.platform === 'helicopter' ? 'helicopter' : 'fixed-wing';
    const fv = lookupFsN8(facility, req!.objectClassN8!, req!.speedBandN8!);
    expect(Number.isFinite(fv)).toBe(true);
    expect(fv).toBeGreaterThan(0);
  });

  test('tanpa kecepatan sama sekali → tetap fail-closed (f_v kosong)', () => {
    const req = classifyZtaLookupRequest({
      facilityText: 'HR-3604',
      designationText: 'Sub-Area A',
      assetType: 'fixed-wing-aircraft',
      objectText: 'Raft 6-person',
      visibilityNm: null,
      altitudeFt: 1000,
      weatherBand: null,
      searchSpeedKts: null,
    });
    if (req) {
      expect(req.speedBandN8).toBeUndefined();
    }
  });
});

describe('L_b (14.a.iii) — N/A untuk datum bukan line', () => {
  function resolve14Lb(store: IamsarFormStore, ea: Record<string, unknown>): string {
    const field = IAMSAR_L7_FORM.fields.find((f) => f.id === '14-lb')!;
    return resolveL7FieldValue(field, {
      store,
      results: { ...resultsWithDatum(null), ea: ea as never },
    });
  }

  test('datum point + ea kosong → N/A (bukan kosong, bukan angka rekaan)', () => {
    const store = formStoreFromValues({ 'ea.datumKind': 'point' });
    expect(resolve14Lb(store, {})).toBe('N/A');
  });

  test('datum leeway divergence → N/A', () => {
    const store = formStoreFromValues({ 'ea.datumKind': 'leeway' });
    expect(resolve14Lb(store, {})).toBe('N/A');
  });

  test('datum line → tetap isian operator (kosong bila belum diketik)', () => {
    const store = formStoreFromValues({ 'ea.datumKind': 'line' });
    expect(resolve14Lb(store, {})).toBe('');
  });

  test('ketikan operator selalu menang (aturan b.2)', () => {
    const store = formStoreFromValues({ 'ea.datumKind': 'point', 'ea.lb': '12.5' });
    expect(resolve14Lb(store, {})).toBe('12.5');
  });

  test('store default (tanpa keputusan datum) → tidak mengarang nilai', () => {
    expect(resolve14Lb(defaultIamsarFormStore(), {})).toBe('');
  });
});
