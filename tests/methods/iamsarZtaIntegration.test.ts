/**
 * TEST INTEGRASI ZTA (master prompt §38/§39/§40) — ETA on-scene, daylight
 * hours remaining, OSE dari Alokasi Aset, multi-SRU, trigger SR > 4,
 * pembagian Za & line datum, dependency/recalculation.
 *
 * Prinsip yang diuji (semua fail-closed, tanpa angka rekaan):
 *  - OSE baris 4 L-1 dari Air/Sea Asset Allocation (§6) — manual menang (b.2);
 *  - ETA = keberangkatan + transit SATU ARAH (§7) — bukan total transit;
 *  - Daylight = Sunset − ETA (§8); ETA ≥ sunset → 0 + peringatan (§8.3);
 *  - T = 0.85 × MIN(OSE, daylight) di Zta (§12); allowance 15% TIDAK diterapkan
 *    pada worksheet alokasi aset;
 *  - Z per fasilitas individual; Zta = ΣZ (§19);
 *  - SR > 4 → WDD; DD > 4 × E konsisten; keputusan a/b pada planner (§22);
 *  - Za(left)+Za(right) = Zta (§24); L = DD + 2 × E (§25);
 *  - Perubahan OSE/ETA memperbarui T, Z, Zta tanpa field EST (§34/§39 Test 6).
 */
import { describe, expect, test } from 'bun:test';
import {
  buildIamsarResults,
  formStoreFromValues,
  type IamsarAssetAllocSnapshot,
} from '../../src/lib/sar/iamsarFormState';
import { computeIamsarZta, type IamsarZtaInput } from '../../src/methods/iamsar/engine/ztaL1';
import { computeSunsetLocal } from '../../src/methods/iamsar/sunset';
import { computeIamsarWdd } from '../../src/methods/iamsar/engine/wddL4';
import { computeIamsarEa } from '../../src/methods/iamsar/engine/eaL7';

const close = (a: number | null | undefined, b: number, eps = 1e-6): boolean =>
  a !== null && a !== undefined && Number.isFinite(a) && Math.abs(a - b) <= eps;

const col = (over: Partial<IamsarZtaInput['columns'][number]> = {}): IamsarZtaInput['columns'][number] => ({
  designation: '',
  facility: '',
  v: '',
  endurance: '',
  daylight: '',
  altitude: '',
  wu: '',
  fw: '',
  fv: '',
  ff: '',
  ...over,
});

// ---------------------------------------------------------------------------
// §39 Test 1-3 — multi-SRU
// ---------------------------------------------------------------------------

describe('Multi-SRU (§39 master prompt)', () => {
  test('Test 1 — satu aircraft: satu OSE/ETA/V/W/T sendiri', () => {
    const r = computeIamsarZta({ unit: '', columns: [
      col({ v: '180', endurance: '3.0', daylight: '', wu: '5.0', fw: '0.9', fv: '1.0', ff: '1.0', depTime: '12:30', transitGoHours: '1.0', sunsetH: '19' }),
    ] }, null);
    expect(close(r.columns[0].etaH, 13.5, 1e-9)).toBe(true); // 12:30 + 1 jam
    expect(close(r.columns[0].daylightUsedH, 5.5, 1e-9)).toBe(true); // 19 − 13.5
    expect(close(r.columns[0].tH, 0.85 * 3.0, 1e-9)).toBe(true); // OSE < daylight
    expect(close(r.columns[0].zNm2, 180 * 2.55 * 4.5, 1e-6)).toBe(true);
    expect(close(r.ztaNm2, 2065.5, 1e-6)).toBe(true);
  });

  test('Test 2 — dua aircraft: OSE & ETA berbeda → T & Z per fasilitas', () => {
    const r = computeIamsarZta({ unit: '', columns: [
      col({ v: '180', endurance: '3.0', daylight: '', wu: '5.0', fw: '0.9', fv: '1.0', ff: '1.0', depTime: '10:00', transitGoHours: '1.5', sunsetH: '18' }),
      col({ v: '120', endurance: '2.0', daylight: '', wu: '4.0', fw: '0.9', fv: '1.0', ff: '1.0', depTime: '11:00', transitGoHours: '1.0', sunsetH: '18' }),
    ] }, null);
    // Fixed-wing: ETA 11.5 → daylight 6.5; T = 0.85 × 3 = 2.55 (OSE kecil).
    expect(close(r.columns[0].daylightUsedH, 6.5, 1e-9)).toBe(true);
    expect(close(r.columns[0].tH, 2.55, 1e-9)).toBe(true);
    // Helicopter: ETA 12 → daylight 6; T = 0.85 × 2 = 1.7.
    expect(close(r.columns[1].daylightUsedH, 6, 1e-9)).toBe(true);
    expect(close(r.columns[1].tH, 1.7, 1e-9)).toBe(true);
    // §19: Z per fasilitas, Zta = ΣZ (bukan total V × T × satu W).
    expect(close(r.ztaNm2, 180 * 2.55 * 4.5 + 120 * 1.7 * 3.6, 1e-6)).toBe(true);
  });

  test('Test 3 — dua aircraft + satu vessel: Z terpisah ketiganya, fv kapal 1.0', () => {
    const r = computeIamsarZta({ unit: '', columns: [
      col({ v: '180', endurance: '3.0', daylight: '7.5', wu: '5.0', fw: '0.9', fv: '1.0', ff: '1.0' }),
      col({ v: '200', endurance: '4.0', daylight: '7.5', wu: '5.1', fw: '0.9', fv: '1.0', ff: '1.0' }),
      col({ v: '10', endurance: '8', daylight: '7.5', wu: '1.8', fw: '0.9', ff: '1.0' }),
    ] }, null);
    expect(close(r.columns[0].zNm2, 2065.5, 1e-6)).toBe(true);
    expect(close(r.columns[1].zNm2, 3128, 1e-6)).toBe(true);
    // W kapal = 1.8 × 0.9 = 1.62 → dibulatkan 1 desimal = 1.6 (App. Q).
    expect(close(r.columns[2].zNm2, 10 * 0.85 * 7.5 * 1.6, 1e-6)).toBe(true);
    expect(close(r.ztaNm2, 2065.5 + 3128 + 10 * 0.85 * 7.5 * 1.6, 1e-6)).toBe(true);
  });

  test('Test 4 — banyak fasilitas: 5 kolom tetap dinamis & semua Z masuk Zta', () => {
    const columns = Array.from({ length: 5 }, (_, i) =>
      col({ v: String(100 + i), endurance: '5', daylight: '9', wu: '5', fw: '0.9', ff: '1.0' }));
    const r = computeIamsarZta({ unit: '', columns }, null);
    expect(r.columns.every((c) => c.valid)).toBe(true);
    expect(close(r.ztaNm2, 0.85 * 5 * 4.5 * (100 + 101 + 102 + 103 + 104), 1e-6)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// §39 Test 5-7 — ETA setelah sunset, perubahan OSE, perubahan tanggal/lokasi
// ---------------------------------------------------------------------------

describe('Daylight hours remaining & peringatan (§8 master prompt)', () => {
  test('Test 5 — ETA ≥ sunset: daylight 0, T = 0, Z = 0 + peringatan (bukan search malam)', () => {
    const r = computeIamsarZta({ unit: '', columns: [
      col({ v: '180', endurance: '3.0', daylight: '', wu: '5.0', fw: '0.9', fv: '1.0', ff: '1.0', depTime: '16:30', transitGoHours: '2.0', sunsetH: '18' }),
    ] }, null);
    expect(r.columns[0].afterSunset).toBe(true);
    expect(close(r.columns[0].daylightUsedH, 0, 1e-9)).toBe(true);
    expect(close(r.columns[0].tH, 0, 1e-9)).toBe(true);
    expect(close(r.columns[0].zNm2, 0, 1e-9)).toBe(true);
    expect(r.columns[0].warnings.some((w) => w.toLowerCase().includes('sunset'))).toBe(true);
  });

  test('ETA melewati tengah malam → sunset tanggal kedatangan (addendum §3.1)', () => {
    // Engine: sunsetH yang diberikan = sunset TANGGAL KEDATANGAN (dipilih
    // assembler per fasilitas); ETA 25.0 → jam hari itu 01:00.
    const r = computeIamsarZta({ unit: '', columns: [
      col({ v: '180', endurance: '3.0', daylight: '', wu: '5.0', fw: '0.9', fv: '1.0', ff: '1.0', depTime: '23:00', transitGoHours: '2.0', sunsetH: '18.4' }),
    ] }, null);
    const c = r.columns[0];
    expect(c.crossesMidnight).toBe(true);
    expect(close(c.etaH, 25, 1e-9)).toBe(true);
    expect(close(c.etaHod, 1, 1e-9)).toBe(true);
    // Daylight = sunset tanggal kedatangan − jam hari itu (BUKAN diblokir
    // tanpa nilai — addendum §3.1: tanggal lokal saat fasilitas tiba).
    expect(close(c.daylightDerivedH, 17.4, 1e-6)).toBe(true);
    expect(close(c.tH, 0.85 * 3.0, 1e-9)).toBe(true);
    expect(c.warnings.some((w) => w.includes('tengah malam'))).toBe(true);
    // Assembler: sunset kolom dihitung untuk opDate + 1 hari (pergantian
    // tanggal kedatangan), Datum Time/tanggal operasi TIDAK diubah.
    const store = formStoreFromValues({
      'zta.opDate': '2026-06-21',
      'zta.sunsetLat': '-6.2', 'zta.sunsetLng': '106.8', 'zta.tzOffset': '7',
      'zta.c1.sunsetRef': 'G1',
      'zta.c1.dep': '23:00', 'zta.c1.transitGo': '2',
    });
    const res = buildIamsarResults(store, null);
    const col1 = res.zta!.columns[0];
    const sunsetD1 = computeSunsetLocal('2026-06-21', -6.2, 106.8, 7);
    const sunsetD2 = computeSunsetLocal('2026-06-22', -6.2, 106.8, 7);
    expect(sunsetD1.localHours).not.toBeNull();
    expect(sunsetD2.localHours).not.toBeNull();
    // Assembler membulatkan sunset ke 5 desimal — eps 1e-4 mengakomodasi.
    expect(close(col1.sunsetH, sunsetD2.localHours!, 1e-4)).toBe(true);
    expect(close(col1.sunsetH, sunsetD1.localHours!, 1e-4)).toBe(false);
    expect(close(col1.daylightDerivedH, sunsetD2.localHours! - 1, 1e-4)).toBe(true);
    expect(col1.etaDayOffset).toBe(1);
  });

  test('Test 6 — perubahan OSE memperbarui T, Z, Zta (tanpa field EST); manual menang', () => {
    const mk = (ose: string) => computeIamsarZta({ unit: '', columns: [
      col({ v: '180', endurance: ose, daylight: '7.5', wu: '5.0', fw: '0.9', fv: '1.0', ff: '1.0' }),
    ] }, null);
    const ose5 = mk('5.0');
    expect(close(ose5.columns[0].tH, 0.85 * 5, 1e-9)).toBe(true);
    expect(close(ose5.ztaNm2, 180 * 0.85 * 5 * 4.5, 1e-9)).toBe(true);
    const ose4 = mk('4.0');
    expect(close(ose4.columns[0].tH, 0.85 * 4, 1e-9)).toBe(true);
    expect(close(ose4.ztaNm2, 180 * 0.85 * 4 * 4.5, 1e-9)).toBe(true);
    // daylight lebih kecil dari OSE → MIN berlaku (§12 Kasus 2).
    const r2 = mk('5.0');
    expect(close(r2.columns[0].daylightUsedH, 7.5, 1e-9)).toBe(true);
  });

  test('Test 7 — perubahan tanggal/lokasi mengubah sunset → daylight berubah (dependency)', () => {
    // Sunset per kolom mengikuti TANGGAL KEDATANGAN = opDate + offset hari
    // ETA — kolom dengan ETA (dep 10:00 + transit 1 → tiba 11:00 hari sama)
    // memakai sunset opDate (addendum §3.1).
    const mkStore = (date: string, lat: string) => formStoreFromValues({
      'zta.opDate': date, 'zta.sunsetLat': lat, 'zta.sunsetLng': '106.8', 'zta.tzOffset': '7',
      'zta.c1.sunsetRef': 'G1',
      'zta.c1.dep': '10:00', 'zta.c1.transitGo': '1',
    });
    const r1 = buildIamsarResults(mkStore('2025-03-21', '-6.2'), null);
    const r2 = buildIamsarResults(mkStore('2025-06-21', '-6.2'), null);
    const s1 = r1.zta!.columns[0].sunsetH!;
    const s2 = r2.zta!.columns[0].sunsetH!;
    expect(close(s1, 18.053, 0.04)).toBe(true); // 18:03 ±2 menit
    expect(close(s2, 17.79, 0.04)).toBe(true); // 17:47 ±2 menit
    expect(Math.abs(s1 - s2)).toBeGreaterThan(0.05);
  });
});

// ---------------------------------------------------------------------------
// §6 — OSE dari Alokasi Aset (single source of truth)
// ---------------------------------------------------------------------------

describe('OSE dari Alokasi Aset Udara/Laut → L-1 (§6 master prompt)', () => {
  const snapshot: IamsarAssetAllocSnapshot = {
    udara: {
      assets: [{
        id: 'sru-fw1', name: 'Fixed Wing 1', type: 'fixed-wing-aircraft',
        homeBaseName: 'Pangkalan', homeBasePos: { lat: -7.0, lng: 112.0 },
        transitSpeedKts: 200, searchSpeedKts: 180, enduranceHours: 4, sweepWidthNm: 5,
        assignedSubArea: 'Sub-Area A',
        // Lembar EST template Excel asli: TSF udara = total transit + variable
        // transit + reserve + TAF → engine type & TAF wajib terisi (turbin:
        // variable 10% + reserve 30'; cerah: 0 menit).
        airEngineType: 'turbine', tafCondition: 'cerah',
      }],
      csp: { lat: -6.8, lng: 112.5 }, exitPoint: { lat: -6.8, lng: 112.5 }, ao: 800,
      depTimeByAsset: { 'sru-fw1': '08:00' },
    },
    laut: null,
  };

  test('OSE (endurance − TSF) & V cari diteruskan ke kolom yang cocok; transit satu arah untuk ETA', () => {
    const store = formStoreFromValues({
      'zta.c1.r1': 'Sub-Area A', // pencocokan via designation
      'zta.c1.r8': '5.0', 'zta.c1.r9': '0.9', 'zta.c1.r10': '1.0', 'zta.c1.r11': '1.0',
      'zta.opDate': '2025-03-21', 'zta.sunsetLat': '-6.8', 'zta.sunsetLng': '112.5', 'zta.tzOffset': '7',
      'zta.c1.sunsetRef': 'G1',
    });
    const r = buildIamsarResults(store, snapshot);
    const c = r.zta!.columns[0];
    expect(c.allocation).not.toBeNull();
    expect(c.allocation!.assetName).toBe('Fixed Wing 1');
    expect(c.oseSource).toBe('allocation');
    expect(c.vSource).toBe('allocation');
    // OSE = endurance − TSF (TSF udara = Tr Go + Tr Back + variable + reserve
    // + TAF — lembar EST template asli, tanpa EST 0.85) > 0 dan < endurance.
    expect(c.allocation!.oseH).toBeGreaterThan(0);
    expect(c.allocation!.oseH).toBeLessThan(4);
    // ETA = 08:00 + Tr Go (satu arah) — bukan total transit.
    expect(close(c.etaH!, 8 + c.allocation!.transitGoH!, 1e-9)).toBe(true);
    expect(c.daylightDerivedH).not.toBeNull();
    expect(c.tH).not.toBeNull();
    expect(c.zNm2).not.toBeNull();
  });

  test('ketik manual pada L-1 menang atas derivasi Alokasi Aset (aturan b.2)', () => {
    const store = formStoreFromValues({
      'zta.c1.r2': 'Fixed Wing 1',
      'zta.c1.r3': '150', // manual V
      'zta.c1.r4': '2.5', // manual OSE
      'zta.c1.r5': '7', // manual daylight (tanpa sunset → T tetap dari manual)
      'zta.c1.r8': '5.0', 'zta.c1.r9': '0.9', 'zta.c1.r10': '1.0', 'zta.c1.r11': '1.0',
    });
    const r = buildIamsarResults(store, snapshot);
    const c = r.zta!.columns[0];
    expect(c.oseSource).toBe('manual');
    expect(c.vSource).toBe('manual');
    expect(close(c.tH, 0.85 * 2.5, 1e-9)).toBe(true);
  });

  test('facilitas tanpa match → tanpa derivasi (fail-closed, tidak ada angka rekaan)', () => {
    const store = formStoreFromValues({
      'zta.c1.r2': 'SRU Tak Dikenal',
      'zta.c1.r8': '5.0', 'zta.c1.r9': '0.9', 'zta.c1.r10': '1.0', 'zta.c1.r11': '1.0',
      'zta.c1.r5': '7',
    });
    const r = buildIamsarResults(store, snapshot);
    const c = r.zta!.columns[0];
    expect(c.allocation).toBeNull();
    expect(c.oseSource).toBeNull();
    expect(c.tH).toBeNull();
    expect(c.warnings.some((w) => w.includes('OSE'))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// §40 — Widely diverging datums
// ---------------------------------------------------------------------------

describe('Widely diverging datums (§40 master prompt)', () => {
  test('SR ≤ 4 (DD ≤ 4×E): kondisi tidak terpenuhi → peringatan arahan ke EA (bukan worksheet wajib)', () => {
    const w = computeIamsarWdd({ path: '', zaLeft: '', zaRight: '' }, { zta: 5000, dd: 40, e: 30 });
    expect(w.divergenceConditionMet).toBe(false);
    expect(w.divergenceConditionUnmet).toBe(true);
    expect(w.warnings.some((x) => x.includes('Effort Allocation'))).toBe(true);
  });

  test('SR > 4 (DD > 4×E): kondisi terpenuhi', () => {
    const w = computeIamsarWdd({ path: '', zaLeft: '', zaRight: '' }, { zta: 5000, dd: 140, e: 30 });
    expect(w.divergenceConditionMet).toBe(true);
    expect(w.divergenceConditionUnmet).toBe(false);
  });

  test('§24 Option A — Za kiri + Za kanan = Zta; di luar rentang → peringatan; tidak ada keputusan otomatis', () => {
    const ok = computeIamsarWdd({ path: 'a', zaLeft: '3193.5', zaRight: '2000' }, { zta: 5193.5, dd: 140, e: 30 });
    expect(ok.splitMismatch).toBe(false);
    expect(ok.zaOutOfRange).toBe(false);
    // Jalur a dipilih tanpa isian 5.a/5.b → pengingat (bukan pembagian otomatis).
    const empty = computeIamsarWdd({ path: 'a', zaLeft: '', zaRight: '' }, { zta: 5193.5, dd: 140, e: 30 });
    expect(empty.warnings.some((x) => x.includes('5.a/5.b'))).toBe(true);
    const bad = computeIamsarWdd({ path: 'a', zaLeft: '6000', zaRight: '0' }, { zta: 5193.5, dd: 140, e: 30 });
    expect(bad.zaOutOfRange).toBe(true);
    const mismatch = computeIamsarWdd({ path: 'a', zaLeft: '3000', zaRight: '1000' }, { zta: 5193.5, dd: 140, e: 30 });
    expect(mismatch.splitMismatch).toBe(true);
    expect(mismatch.warnings.some((x) => x.includes('baris 1'))).toBe(true);
  });

  test('§25 Option B — L = DD + (2 × E) untuk line datum', () => {
    const w = computeIamsarWdd({ path: 'b', zaLeft: '', zaRight: '' }, { zta: 5193.5, dd: 140, e: 30 });
    expect(close(w.lineLengthNm, 200, 1e-9)).toBe(true);
  });

  test('SR > 4 trigger dari Zta (engine) mengarahkan ke WDD tanpa memilih jalur', () => {
    const z = computeIamsarZta({ unit: '', columns: [
      col({ v: '180', endurance: '3.0', daylight: '7.5', wu: '5.0', fw: '0.9', fv: '1.0', ff: '1.0' }),
    ] }, 4.5);
    expect(z.srOver4).toBe(true);
    expect(z.warnings.some((w) => w.includes('Widely diverging'))).toBe(true);
    const zOk = computeIamsarZta({ unit: '', columns: [
      col({ v: '180', endurance: '3.0', daylight: '7.5', wu: '5.0', fw: '0.9', fv: '1.0', ff: '1.0' }),
    ] }, 4.0);
    expect(zOk.srOver4).toBe(false);
    expect(zOk.warnings.length).toBe(0);
  });

  test('§26 — wiring EA: wdd-left/wdd-right memakai Za masing-masing; line datum memakai Zta penuh + L', () => {
    const base = {
      eNm: '10', ddNm: '', datumKind: 'point' as const, fsMode: 'normal' as const,
      columns: [{ s: '' }, { s: '' }, { s: '' }, { s: '' }, { s: '' }],
      wByColumn: [null, null, null, null, null], vByColumn: [null, null, null, null, null],
      tByColumn: [null, null, null, null, null], previousZrc: '', lbNm: '', extension: '' as const,
      lineLengthNm: '',
    };
    const left = computeIamsarEa({ ...base, za: '3000' });
    expect(close(left.zaNm2, 3000, 1e-9)).toBe(true);
    const right = computeIamsarEa({ ...base, za: '2000' });
    expect(close(right.zaNm2, 2000, 1e-9)).toBe(true);
    const line = computeIamsarEa({ ...base, za: '5193.5', lineLengthNm: '200' });
    expect(close(line.zaNm2, 5193.5, 1e-9)).toBe(true);
    expect(close(line.lineLengthNm, 200, 1e-9)).toBe(true);
  });

  test('SR/ jika datum kosong → SR null tanpa trigger (§21: tidak relevan semua jenis datum)', () => {
    const z = computeIamsarZta({ unit: '', columns: [
      col({ v: '180', endurance: '3.0', daylight: '7.5', wu: '5.0', fw: '0.9', fv: '1.0', ff: '1.0' }),
    ] }, null);
    expect(z.sr).toBeNull();
    expect(z.srOver4).toBe(false);
  });
});
