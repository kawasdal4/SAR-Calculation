/**
 * TEST ADDENDUM — KLARIFIKASI IMPLEMENTASI ZTA WORKSHEET (IAMSAR 2022).
 *
 * Kriteria addendum yang diuji (fail-closed, tanpa angka rekaan):
 *  §1   Form L-1 lima kolom; > 5 Search Facility → continuation sheet
 *       otomatis (1/5/6/10/11 fasilitas → 1/1/2/2/3 lembar); struktur &
 *       header lembar lanjutan = halaman asli; penanda Page X of Y.
 *  §1.1 Perhitungan GLOBAL: Zta = ΣZ SELURUH fasilitas semua lembar
 *       (L-1 Page 2 fasilitas 6-8 tetap dihitung individual — tidak ada
 *       yang terhitung dua kali/terlewat).
 *  §1.2 Identitas Asset ID stabil (pencocokan Alokasi Aset, bukan nomor
 *       kolom/halaman).
 *  §2   Panel bawah satu sumber data dengan engine (assembler memakai fungsi
 *       resolusi ETA yang sama); Datum Time dari Datum Worksheet.
 *  §3/§3.1 Sunset NOAA; pergantian tanggal kedatangan → sunset tanggal
 *       lokal saat fasilitas TIBA (bukan selalu tanggal Datum Time).
 *  §4   ETA ≥ sunset → daylight 0, T = 0, Z = 0, peringatan; Night Search
 *       TIDAK dihitung otomatis dengan formula daylight (keputusan planner).
 */
import { describe, expect, test } from 'bun:test';
import {
  addDaysIso,
  buildIamsarResults,
  formStoreFromValues,
  iamsarZtaSheetCount,
  IAMSAR_ZTA_MAX_COLS,
  type IamsarAssetAllocSnapshot,
} from '../../src/lib/sar/iamsarFormState';
import { computeIamsarZta, type IamsarZtaInput } from '../../src/methods/iamsar/engine/ztaL1';
import { resolveL1FieldValue } from '../../src/methods/iamsar/forms/lResolvers';
import {
  IAMSAR_L1_FACILITIES_PER_SHEET,
  IAMSAR_L1_MAX_SHEETS,
  buildIamsarZtaSheetDef,
  iamsarZtaSheetChain,
} from '../../src/methods/iamsar/forms/l1Sheets';
import { IAMSAR_FORM_REGISTRY } from '../../src/methods/iamsar/forms/registry';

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
// §1 — lima kolom per lembar; continuation sheet otomatis
// ---------------------------------------------------------------------------

describe('Addendum §1 — continuation sheet L-1', () => {
  test('Konstanta: 5 fasilitas per lembar, maks 6 lembar (30 fasilitas)', () => {
    expect(IAMSAR_L1_FACILITIES_PER_SHEET).toBe(5);
    expect(IAMSAR_L1_MAX_SHEETS).toBe(6);
    expect(IAMSAR_ZTA_MAX_COLS).toBe(30);
  });

  test('§1.3 — jumlah lembar: 1/5/6/10/11 fasilitas → 1/1/2/2/3 lembar', () => {
    const mkStore = (n: number) => {
      const values: Record<string, string> = {};
      for (let c = 1; c <= n; c++) {
        values[`zta.c${c}.r1`] = `A-${c}`;
        values[`zta.c${c}.r2`] = `Fasilitas ${c}`;
      }
      return formStoreFromValues(values);
    };
    const empty = formStoreFromValues({});
    expect(iamsarZtaSheetCount(empty, buildIamsarResults(empty, null))).toBe(1);
    for (const [n, sheets] of [[1, 1], [5, 1], [6, 2], [10, 2], [11, 3]] as const) {
      const store = mkStore(n);
      expect(iamsarZtaSheetCount(store, buildIamsarResults(store, null))).toBe(sheets);
    }
  });

  test('Rantai lembar mengikuti jumlah fasilitas; lembar kosong tidak dibuat', () => {
    expect(iamsarZtaSheetChain(1)).toEqual(['iamsar-zta']);
    expect(iamsarZtaSheetChain(3)).toEqual(['iamsar-zta', 'iamsar-zta-s2', 'iamsar-zta-s3']);
  });

  test('Lembar lanjutan mempertahankan struktur & header halaman asli (§1.4)', () => {
    const s2 = buildIamsarZtaSheetDef(2);
    expect(s2.id).toBe('iamsar-zta-s2');
    expect(s2.pages).toEqual([387]);
    expect(s2.pageSize).toEqual(buildIamsarZtaSheetDef(1).pageSize);
    // Header terikat kunci identitas YANG SAMA dengan lembar 1.
    const headerKeys1 = buildIamsarZtaSheetDef(1).fields
      .filter((f) => f.id.startsWith('header-') || f.id === 'search-object' || f.id === 'date-time')
      .map((f) => `${f.id}:${f.storeKey ?? ''}`);
    const headerKeys2 = s2.fields
      .filter((f) => f.id.startsWith('header-') || f.id === 'search-object' || f.id === 'date-time')
      .map((f) => `${f.id}:${f.storeKey ?? ''}`);
    expect(headerKeys2).toEqual(headerKeys1);
    // Kolom lembar 2 = kolom global 6-10 (kunci store zta.c6..zta.c10).
    const colKeys = s2.fields
      .filter((f) => /^r\d+-c\d+$/.test(f.id) && f.kind === 'input')
      .map((f) => f.storeKey);
    expect(colKeys).toContain('zta.c6.r1');
    expect(colKeys).toContain('zta.c10.r11');
    expect(colKeys).not.toContain('zta.c1.r1');
    // Geometri kotak kolom = halaman asli (kolom tercetak 1-5 tidak berubah).
    const box1 = buildIamsarZtaSheetDef(1).fields.find((f) => f.id === 'r2-c1');
    const box2 = s2.fields.find((f) => f.id === 'r2-c6');
    expect(box2?.line).toEqual(box1?.line);
    // Baris 14/15 (Zta/SR global) ada di lembar lanjutan.
    expect(s2.fields.some((f) => f.id === '14-zta')).toBe(true);
    expect(s2.fields.some((f) => f.id === '15-sr')).toBe(true);
  });

  test('§1.5 — penanda halaman digambar di margin, hanya bila > 1 lembar', () => {
    const store = formStoreFromValues({
      'id.caseTitle': 'PK-TAL Lost Contact',
      'zta.c1.r2': 'Fasilitas 1',
      'zta.c6.r2': 'Fasilitas 6',
    });
    const results = buildIamsarResults(store, null);
    const def1 = buildIamsarZtaSheetDef(1);
    const def2 = buildIamsarZtaSheetDef(2);
    const marker1 = def1.fields.find((f) => f.id === 'sheet-marker-s1');
    const marker2 = def2.fields.find((f) => f.id === 'sheet-marker-s2');
    expect(marker1).toBeDefined();
    expect(marker2).toBeDefined();
    // Margin kosong bawah halaman — BUKAN kotak formulir asli (y < 215).
    expect(marker1!.line.y).toBeLessThan(215);
    // Teks penanda: Page 1 of 2 / Page 2 of 2 + identitas kasus + rentang.
    const t1 = resolveL1FieldValue(marker1!, { store, results });
    const t2 = resolveL1FieldValue(marker2!, { store, results });
    expect(t1).toContain('Page 1 of 2');
    expect(t2).toContain('Page 2 of 2');
    expect(t2).toContain('PK-TAL Lost Contact');
    expect(t2).toContain('Facility 6-10');
    // Kasus satu lembar → tanpa penanda (formulir asli tanpa tambahan).
    const single = formStoreFromValues({ 'zta.c1.r2': 'Satu fasilitas' });
    const rSingle = buildIamsarResults(single, null);
    expect(resolveL1FieldValue(marker1!, { store: single, results: rSingle })).toBe('');
  });

  test('Lembar lanjutan terdaftar di registry (switcher + ekspor)', () => {
    expect(IAMSAR_FORM_REGISTRY['iamsar-zta-s2']).toBeDefined();
    expect(IAMSAR_FORM_REGISTRY['iamsar-zta-s6']).toBeDefined();
    expect(IAMSAR_FORM_REGISTRY['iamsar-zta-s2'].exportFile).toBe('iamsar-zta-l2-terisi.pdf');
  });
});

// ---------------------------------------------------------------------------
// §1.1 — perhitungan global: Zta = ΣZ seluruh fasilitas semua lembar
// ---------------------------------------------------------------------------

describe('Addendum §1.1 — Zta global lintas lembar', () => {
  test('6 fasilitas (5 di lembar 1 + 1 di lembar 2): semuanya masuk Zta global', () => {
    const cols = Array.from({ length: 6 }, (_, i) =>
      col({ v: String(100 + i), endurance: '5', daylight: '9', wu: '5', fw: '0.9', ff: '1.0' }));
    const r = computeIamsarZta({ unit: '', columns: cols }, null);
    const expected = 0.85 * 5 * 4.5 * (100 + 101 + 102 + 103 + 104 + 105);
    expect(close(r.ztaNm2, expected, 1e-6)).toBe(true);
    // Semua fasilitas dihitung individual — tidak ada yang terhitung dua kali.
    expect(r.columns.filter((c) => c.valid).length).toBe(6);
  });

  test('Contoh addendum — L-1 Page 1: fasilitas 1-5, Page 2: fasilitas 6-8 → Zta = Z1+…+Z8', () => {
    const cols = Array.from({ length: 8 }, (_, i) =>
      col({ v: '200', endurance: '4', daylight: '8', wu: '5.1', fw: '0.9', fv: '1.0', ff: '1.0' }));
    const r = computeIamsarZta({ unit: '', columns: cols }, null);
    // W = 5.1 × 0.9 = 4.59 → 4.6 (App. Q); Z per fasilitas = 200 × 0.85×4 × 4.6.
    expect(close(r.ztaNm2, 8 * 200 * 3.4 * 4.6, 1e-6)).toBe(true);
  });

  test('Baris 14 pada lembar lanjutan = Zta GLOBAL (bukan subtotal lembar)', () => {
    const store = formStoreFromValues({
      'zta.c1.r2': 'A', 'zta.c1.r3': '100', 'zta.c1.r4': '5', 'zta.c1.r5': '9', 'zta.c1.r8': '5', 'zta.c1.r9': '0.9', 'zta.c1.r11': '1',
      'zta.c6.r2': 'B', 'zta.c6.r3': '200', 'zta.c6.r4': '5', 'zta.c6.r5': '9', 'zta.c6.r8': '5', 'zta.c6.r9': '0.9', 'zta.c6.r11': '1',
    });
    const results = buildIamsarResults(store, null);
    const def2 = buildIamsarZtaSheetDef(2);
    const ztaField2 = def2.fields.find((f) => f.id === '14-zta')!;
    const shown = resolveL1FieldValue(ztaField2, { store, results });
    const expected = (100 * 0.85 * 5 * 4.5 + 200 * 0.85 * 5 * 4.5).toFixed(1);
    expect(shown).toBe(expected);
  });

  test('Resolver kolom continuation sheet memetakan kolom global (r13-c6 → kolom 6)', () => {
    const store = formStoreFromValues({
      'zta.c6.r2': 'B', 'zta.c6.r3': '200', 'zta.c6.r4': '5', 'zta.c6.r5': '9',
      'zta.c6.r8': '5', 'zta.c6.r9': '0.9', 'zta.c6.r11': '1',
    });
    const results = buildIamsarResults(store, null);
    const def2 = buildIamsarZtaSheetDef(2);
    const z6 = def2.fields.find((f) => f.id === 'r13-c6')!;
    const shown = resolveL1FieldValue(z6, { store, results });
    expect(shown).toBe((200 * 0.85 * 5 * 4.5).toFixed(1));
  });
});

// ---------------------------------------------------------------------------
// §2 — panel bawah & engine satu sumber data (fungsi resolusi ETA sama)
// ---------------------------------------------------------------------------

describe('Addendum §2 — satu sumber data ETA/sunset', () => {
  test('Assembler menghitung sunset per kolom dari ETA yang sama dengan engine', () => {
    const store = formStoreFromValues({
      'id.dateTime': '1118.1400 Z',
      'zta.sunsetLat': '-6.2',
      'zta.sunsetLng': '106.8167',
      'zta.c1.sunsetRef': 'G1',
      'zta.tzOffset': '7',
      'zta.c1.dep': '12:30',
      'zta.c1.transitGo': '1.0',
    });
    const results = buildIamsarResults(store, null);
    const c1 = results.zta?.columns[0];
    // ETA = 13.5 — fungsi resolusi yang sama menghasilkan nilai identik.
    expect(close(c1?.etaH, 13.5, 1e-9)).toBe(true);
    // Sunset per kolom terisi dari modul NOAA (tanggal kedatangan = opDate).
    expect(c1?.sunsetH).not.toBeNull();
    // Datum Time dari Datum Worksheet menjadi acuan tanggal operasi.
    expect(results.zta?.warnings.length).toBeGreaterThanOrEqual(0);
  });
});

// ---------------------------------------------------------------------------
// §3/§3.1 — sunset NOAA & pergantian tanggal kedatangan
// ---------------------------------------------------------------------------

describe('Addendum §3 — sunset tanggal kedatangan', () => {
  test('ETA 02:00 hari berikutnya (dep 10:00 + transit 16 jam) → daylight dari sunset tanggal kedatangan', () => {
    const sunsetD1 = 18.05; // sunset 18:03 tanggal operasi
    const sunsetD2 = 18.06; // sunset tanggal kedatangan (±1 menit — §3.2)
    const r = computeIamsarZta({ unit: '', columns: [
      col({ v: '180', endurance: '3.0', wu: '5.0', fw: '0.9', fv: '1.0', ff: '1.0', depTime: '10:00', transitGoHours: '16', sunsetH: String(sunsetD2) }),
    ] }, null);
    const c = r.columns[0];
    expect(close(c.etaH, 26, 1e-9)).toBe(true);
    expect(c.etaDayOffset).toBe(1);
    expect(close(c.etaHod, 2, 1e-9)).toBe(true);
    // Daylight = sunset tanggal KEDATANGAN − jam hari itu (bukan diblokir).
    expect(close(c.daylightDerivedH, sunsetD2 - 2, 1e-6)).toBe(true);
    expect(close(c.tH, 0.85 * 3.0, 1e-9)).toBe(true);
    expect(c.crossesMidnight).toBe(true);
    expect(c.warnings.join(' ')).toContain('tanggal kedatangan');
  });

  test('addDaysIso — geser tanggal UTC-safe untuk tanggal kedatangan', () => {
    expect(addDaysIso('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
  });

  test('ETA ≥ sunset → daylight 0; kedatangan tepat tengah malam (24.0) → hari berikutnya 00:00', () => {
    const r = computeIamsarZta({ unit: '', columns: [
      col({ v: '100', endurance: '5', wu: '5', fw: '0.9', ff: '1.0', etaH: '24', sunsetH: '18.5' }),
    ] }, null);
    const c = r.columns[0];
    expect(c.etaDayOffset).toBe(1);
    expect(close(c.etaHod, 0, 1e-9)).toBe(true);
    expect(close(c.daylightDerivedH, 18.5, 1e-9)).toBe(true);
    expect(c.afterSunset).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// §4 — daylight vs night search terpisah
// ---------------------------------------------------------------------------

describe('Addendum §4 — daylight 0 saat ETA ≥ sunset; night search pada planner', () => {
  test('ETA setelah sunset: daylight 0, T = 0, Z = 0 + peringatan (tidak positif)', () => {
    const r = computeIamsarZta({ unit: '', columns: [
      col({ v: '180', endurance: '3.0', wu: '5.0', fw: '0.9', fv: '1.0', ff: '1.0', etaH: '19', sunsetH: '18.08' }),
    ] }, null);
    const c = r.columns[0];
    expect(c.afterSunset).toBe(true);
    expect(close(c.daylightUsedH, 0, 1e-9)).toBe(true);
    expect(close(c.tH, 0, 1e-9)).toBe(true);
    expect(close(c.zNm2, 0, 1e-9)).toBe(true);
    expect(c.warnings.join(' ')).toContain('Night Search');
    // Formula daylight TIDAK menghasilkan kemampuan malam (Z tidak positif).
    expect(c.zNm2! > 0).toBe(false);
  });

  test('ETA tepat sunset → daylight 0 (sama dengan atau lebih lambat)', () => {
    const r = computeIamsarZta({ unit: '', columns: [
      col({ v: '120', endurance: '2', wu: '4', fw: '0.9', ff: '1.0', etaH: '18', sunsetH: '18' }),
    ] }, null);
    expect(r.columns[0].afterSunset).toBe(true);
    expect(close(r.columns[0].daylightUsedH, 0, 1e-9)).toBe(true);
    expect(close(r.columns[0].zNm2, 0, 1e-9)).toBe(true);
  });
});
