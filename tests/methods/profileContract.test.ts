/**
 * TAHAP 3 — Uji kontrak dua profil.
 * 1. Profil aktif = aussar (sampai toggle TAHAP 4).
 * 2. Kontrak ausSarProfile: reference (4 dokumen R2 + 6 rujukan worksheet)
 *    dan registry calculations memakai FUNGSI YANG SAMA PERSIS dengan modul
 *    yang dipindah (identitas instance via shim jalur lama).
 * 3. Hasil hitung via profil = nilai golden baseline (drift.json).
 * 4. iamsarProfile = kerangka BELUM DIISI (notPopulated, registry kosong).
 */
import { describe, test, expect } from 'bun:test';
import { getActiveProfile } from '../../src/methods/activeProfile';
import { ausSarProfile } from '../../src/methods/aussar';
import { iamsarProfile } from '../../src/methods/iamsar';
import { canonical, loadGolden } from '../baseline/helpers';
import {
  computeW2Row as shimComputeW2Row,
} from '../../src/lib/sar/wscPodTables';
import { computeW2Row as movedComputeW2Row } from '../../src/methods/aussar/tables';
import {
  LEEWAY_OBJECT_TYPES as shimLeeway,
} from '../../src/lib/sar/sarCalculations';
import { LEEWAY_OBJECT_TYPES as movedLeeway } from '../../src/methods/aussar/calculations';

describe('Kontrak dua profil (TAHAP 3)', () => {
  test('Profil aktif = ausSarProfile (aussar) sampai toggle TAHAP 4', () => {
    const active = getActiveProfile();
    expect(active.id).toBe('aussar');
    expect(active).toBe(ausSarProfile);
    expect(active.notPopulated).toBe(false);
  });

  test('ausSarProfile.reference = konfigurasi dokumen R2 AusSAR (4 dokumen, 6 rujukan WS)', () => {
    expect(ausSarProfile.reference.baseUrl).toContain('r2.dev');
    expect(ausSarProfile.reference.docs).toHaveLength(4);
    expect(ausSarProfile.reference.docs.map((d) => d.id)).toEqual([
      'combined', 'appendix-i', 'appendix-j', 'appendix-k',
    ]);
    expect(ausSarProfile.reference.worksheetRefs).toHaveLength(6);
  });

  test('Registry calculations profil = instance modul pindahan (identitas via shim jalur lama)', () => {
    expect(shimComputeW2Row).toBe(movedComputeW2Row);
    expect(shimLeeway).toBe(movedLeeway);
    for (const fnName of [
      'computeWC', 'computeLW', 'computeSweepWidth', 'computeWs1SearchArea',
      'computeDatumWs1', 'computeW2Row', 'computeW8Row', 'computePOD',
      'calculateIntercept',
    ] as const) {
      expect(typeof ausSarProfile.calculations[fnName]).toBe('function');
    }
  });

  test('Hasil hitung via profil = golden baseline (leeway raft-46 & datum WS1)', () => {
    const goldenDrift = canonical(loadGolden('drift.json')) as Record<string, unknown>;
    const leewayGolden = (goldenDrift.leewayRaft as Record<string, unknown>).result;
    const obj = (ausSarProfile.calculations.getLeewayObjectById as (id: string) => unknown)('raft-46-person');
    const lw = canonical((ausSarProfile.calculations.computeLW as (a: number, b: number, o: unknown) => unknown)(75, 15, obj));
    expect(lw).toEqual(leewayGolden);
    const ws1 = canonical((ausSarProfile.calculations.computeDatumWs1 as (i: unknown) => unknown)({
      lkp: { lat: -5.0, lng: 110.5 }, hours: 6,
      seaCurrentDir: 30, seaCurrentSpeed: 0.8,
      windFrom: 60, windSpeed: 15,
      leewayRate: 0.035, leewayModifier: 0, leewayDivergenceDeg: 25,
      x: 0.1, y: 0.5, dePercent: 12.5, searchNumber: 1,
    }));
    expect(ws1).toEqual(goldenDrift.ws1);
  });

  test('iamsarProfile = kerangka BELUM DIISI (tidak boleh terisi di TAHAP 3)', () => {
    expect(iamsarProfile.id).toBe('iamsar');
    expect(iamsarProfile.notPopulated).toBe(true);
    expect(iamsarProfile.calculations).toEqual({});
    expect(iamsarProfile.worksheets).toEqual([]);
    expect(iamsarProfile.reference.docs).toEqual([]);
    expect(iamsarProfile.reference.baseUrl).toBeNull();
  });
});
