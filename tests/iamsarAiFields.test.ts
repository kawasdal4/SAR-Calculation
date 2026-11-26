/**
 * Test tool set_iamsar_fields (profil IAMSAR) — kemampuan ekstraksi yang sama
 * dengan AusSAR, target penerapan berbeda (form asli App. K/L/M).
 * Yang diuji:
 * - Kunci valid/invalid diambil LANGSUNG dari registry form asli (tanpa
 *   hardcode) sehingga registry dan validasi tidak bisa saling tertinggal.
 * - formId wajib salah satu form registry; values wajib objek tak kosong.
 * - Koersi nilai angka → string; nilai kosong ditolak.
 * - Deskripsi tool memuat SEMUA formId (model tidak bisa memilih form yang
 *   tidak didokumentasikan).
 */
import { describe, expect, it } from 'bun:test';
import {
  parseIamsarFieldsArgs,
  splitIamsarFieldsCall,
  iamsarStoreKeyOwner,
  setIamsarFieldsToolDescription,
  IAMSAR_FORM_IDS,
  IAMSAR_TOOL_NAMES,
} from '../src/lib/ai/tools/iamsarFields';
import { formatIamsarAwaCaseDataAnchor, formatIamsarAswCaseDataAnchor } from '../src/lib/ai/caseTextEnrich';
import { autoEnrichIamsarAwaIntervals } from '../src/lib/sar/iamsarAiBridge';
import { buildIamsarCasePlan } from '../src/lib/ai/iamsarCasePlan';
import { generateAswObservationTimes } from '../src/lib/sar/aswTime';
import {
  buildAswWorksheetRows,
  composeAswTimeText,
  detectAswWindowMode,
} from '../src/lib/sar/iamsarAswIntervals';
import { IAMSAR_FORM_REGISTRY } from '../src/methods/iamsar/forms/registry';
import { buildIamsarResults, type IamsarFormStore } from '../src/lib/sar/iamsarFormState';
import { resolveAwaFieldValue, IAMSAR_AWA_FORM } from '../src/methods/iamsar/forms/awa';

/** Ambil satu storeKey input nyata dari form registry (kunci legacy W1 di K-13). */
function firstInputKey(formId: string): string {
  const entry = IAMSAR_FORM_REGISTRY[formId];
  if (!entry) throw new Error(`form registry hilang: ${formId}`);
  const field = entry.def.fields.find((f) => f.kind === 'input' && f.storeKey);
  if (!field?.storeKey) throw new Error(`form ${formId} tidak punya field input`);
  return field.storeKey;
}

describe('set_iamsar_fields (profil IAMSAR)', () => {
  it('menerima formId + storeKey valid dari registry dan mengkoersi angka ke string', () => {
    const formId = IAMSAR_FORM_IDS[0];
    const key = firstInputKey(formId);
    const parsed = parseIamsarFieldsArgs({ formId, values: { [key]: 250 } });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.applied.formId).toBe(formId);
      expect(parsed.applied.values[key]).toBe('250');
    }
  });

  it('menolak formId tidak dikenal dengan daftar form yang valid', () => {
    const parsed = parseIamsarFieldsArgs({ formId: 'aus-sar-worksheet-1', values: { lat: '0' } });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.errors[0]).toContain('tidak dikenal');
      for (const id of IAMSAR_FORM_IDS) expect(parsed.errors[0]).toContain(id);
    }
  });

  it('menolak storeKey yang tidak terdaftar (computed/unbound tidak bisa diisi)', () => {
    const formId = IAMSAR_FORM_IDS[0];
    const parsed = parseIamsarFieldsArgs({ formId, values: { 'k13.hasil.karangan.ai': '999' } });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors[0]).toContain('tidak terdaftar');
  });

  it('menolak values kosong / bukan objek dan nilai string kosong', () => {
    const formId = IAMSAR_FORM_IDS[0];
    const key = firstInputKey(formId);
    expect(parseIamsarFieldsArgs({ formId, values: {} }).ok).toBe(false);
    expect(parseIamsarFieldsArgs({ formId, values: [] }).ok).toBe(false);
    expect(parseIamsarFieldsArgs({ formId, values: { [key]: '   ' } }).ok).toBe(false);
    expect(parseIamsarFieldsArgs({ formId }).ok).toBe(false);
  });

  it('deskripsi tool memuat semua formId registry (dokumentasi tidak tertinggal)', () => {
    const desc = setIamsarFieldsToolDescription();
    for (const id of IAMSAR_FORM_IDS) expect(desc).toContain(id);
    expect(IAMSAR_FORM_IDS.length).toBe(Object.keys(IAMSAR_FORM_REGISTRY).length);
    // Verifikasi kompresi kunci baris: tunggal -r, bukan ganda -rr
    expect(desc).toContain('awa.A.1-r{1..8}-alt');
    expect(desc).not.toContain('awa.A.1-rr');
    expect(desc).toContain('asw.A.1-r{1..8}-dir');
    expect(desc).not.toContain('asw.A.1-rr');
  });

  it('normalisasi key dengan double-r (-rr1- -> -r1-) agar toleran terhadap variasi LLM', () => {
    const parsed = parseIamsarFieldsArgs({
      formId: 'iamsar-awa',
      values: {
        'awa.A.1-rr1-alt': 'Surface',
        'awa.A.1-rr1-dir': '280',
        'awa.A.1-rr1-spd': '10',
      },
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.applied.values['awa.A.1-r1-alt']).toBe('Surface');
      expect(parsed.applied.values['awa.A.1-r1-dir']).toBe('280');
      expect(parsed.applied.values['awa.A.1-r1-spd']).toBe('10');
    }
  });

  it('deklarasi tool profil IAMSAR = set_iamsar_fields + set_iamsar_asset_allocation_case + ask_for_case_data', () => {
    expect(IAMSAR_TOOL_NAMES).toContain('set_iamsar_fields');
    expect(IAMSAR_TOOL_NAMES).toContain('set_iamsar_asset_allocation_case');
    expect(IAMSAR_TOOL_NAMES).toContain('ask_for_case_data');
    expect(IAMSAR_TOOL_NAMES.length).toBe(3);
  });

  it('autoEnrichIamsarAwaIntervals mengisi interval midpoint dan kft otomatis dari baris altitude', () => {
    const rawAwaValues = {
      'awa.A.1-r1-alt': 'Surface',
      'awa.A.1-r1-dir': '280',
      'awa.A.1-r1-spd': '10',
      'awa.A.1-r2-alt': '3000',
      'awa.A.1-r2-dir': '270',
      'awa.A.1-r2-spd': '15',
      'awa.A.1-r3-alt': '6000',
      'awa.A.1-r3-dir': '260',
      'awa.A.1-r3-spd': '20',
      'awa.A.1-r4-alt': '9000',
      'awa.A.1-r4-dir': '250',
      'awa.A.1-r4-spd': '25',
    };
    const enriched = autoEnrichIamsarAwaIntervals(rawAwaValues);

    // Row 1: Surface (0) -> midpoint ke 3000 adalah 1500; interval 1500 - 0; kft 1.5
    expect(enriched['awa.A.1-r1-intFrom']).toBe('1500');
    expect(enriched['awa.A.1-r1-intTo']).toBe('0');
    expect(enriched['awa.A.1-r1-kft']).toBe('1.5');

    // Row 2: 3000 -> interval (0+3000)/2 = 1500 s.d. (3000+6000)/2 = 4500; kft 3
    expect(enriched['awa.A.1-r2-intFrom']).toBe('4500');
    expect(enriched['awa.A.1-r2-intTo']).toBe('1500');
    expect(enriched['awa.A.1-r2-kft']).toBe('3');

    // Row 3: 6000 -> interval 4500 s.d. 7500; kft 3
    expect(enriched['awa.A.1-r3-intFrom']).toBe('7500');
    expect(enriched['awa.A.1-r3-intTo']).toBe('4500');
    expect(enriched['awa.A.1-r3-kft']).toBe('3');

    // Row 4: 9000 -> interval 7500 s.d. 9000; kft 1.5
    expect(enriched['awa.A.1-r4-intFrom']).toBe('9000');
    expect(enriched['awa.A.1-r4-intTo']).toBe('7500');
    expect(enriched['awa.A.1-r4-kft']).toBe('1.5');
  });

  it('data AWA hasil ekstraksi menghitung total kft, arah resultan, dan laju AWA di form iamsar-awa', () => {
    const rawAwaValues = {
      'awa.A.1-r1-alt': 'Surface',
      'awa.A.1-r1-dir': '280',
      'awa.A.1-r1-spd': '10',
      'awa.A.1-r2-alt': '3000',
      'awa.A.1-r2-dir': '270',
      'awa.A.1-r2-spd': '15',
      'awa.A.1-r3-alt': '6000',
      'awa.A.1-r3-dir': '260',
      'awa.A.1-r3-spd': '20',
      'awa.A.1-r4-alt': '9000',
      'awa.A.1-r4-dir': '250',
      'awa.A.1-r4-spd': '25',
    };
    const enriched = autoEnrichIamsarAwaIntervals(rawAwaValues);
    const store: IamsarFormStore = {
      values: enriched,
      overrides: [],
      snapshots: {},
    };
    const results = buildIamsarResults(store);
    expect(results.awa).not.toBeNull();
    expect(results.awa?.totalKft).toBe(9.0);
    expect(results.awa?.awaDirDegT).toBeGreaterThan(250);
    expect(results.awa?.awaDirDegT).toBeLessThan(275);
    expect(results.awa?.awaSpeedKts).toBeGreaterThan(15);

    const ctx = { store, results };
    const fieldD = IAMSAR_AWA_FORM.fields.find((f) => f.id === 'A.1-D')!;
    const fieldDir = IAMSAR_AWA_FORM.fields.find((f) => f.id === 'A.2-dir')!;
    const fieldSpd = IAMSAR_AWA_FORM.fields.find((f) => f.id === 'A.2-spd')!;

    expect(resolveAwaFieldValue(fieldD, ctx)).toBe('9.0');
    expect(parseFloat(resolveAwaFieldValue(fieldDir, ctx))).toBeGreaterThan(250);
    expect(parseFloat(resolveAwaFieldValue(fieldSpd, ctx))).toBeGreaterThan(15);
  });

  it('formatIamsarAwaCaseDataAnchor menghasilkan jangkar set_iamsar_fields iamsar-awa siap pakai', () => {
    const rows = [
      { altitudeFt: 0, windDirFrom: 45, windSpeedKts: 5 },
      { altitudeFt: 3000, windDirFrom: 55, windSpeedKts: 10 },
      { altitudeFt: 6000, windDirFrom: 65, windSpeedKts: 15 },
    ];
    const anchor = formatIamsarAwaCaseDataAnchor(rows);
    expect(anchor).toContain('set_iamsar_fields FORM "iamsar-awa"');
    expect(anchor).toContain('"awa.A.1-r1-alt":"Surface"');
    expect(anchor).toContain('"awa.A.1-r1-dir":"45"');
    expect(anchor).toContain('"awa.A.1-r1-spd":"5"');
    expect(anchor).toContain('"awa.A.1-r2-alt":"3000"');
    expect(anchor).toContain('"awa.A.1-r3-alt":"6000"');
  });

  it('parseIamsarFieldsArgs toleran terhadap variasi windData array pada iamsar-awa', () => {
    // Variasi 1: windData di root args
    const parsed1 = parseIamsarFieldsArgs({
      formId: 'iamsar-awa',
      windData: [
        { altObs: '0', windDirFrom: 45, windSpeed: 5 },
        { altObs: '3000', windDirFrom: 55, windSpeed: 10 },
      ],
    });
    expect(parsed1.ok).toBe(true);
    if (parsed1.ok) {
      expect(parsed1.applied.values['awa.A.1-r1-alt']).toBe('Surface');
      expect(parsed1.applied.values['awa.A.1-r1-dir']).toBe('45');
      expect(parsed1.applied.values['awa.A.1-r1-spd']).toBe('5');
      expect(parsed1.applied.values['awa.A.1-r2-alt']).toBe('3000');
    }

    // Variasi 2: values berupa array
    const parsed2 = parseIamsarFieldsArgs({
      formId: 'iamsar-awa',
      values: [
        { altObs: 'Surface', windDirFrom: 45, windSpeed: 5 },
        { altObs: '3000', windDirFrom: 55, windSpeed: 10 },
      ],
    });
    expect(parsed2.ok).toBe(true);
    if (parsed2.ok) {
      expect(parsed2.applied.values['awa.A.1-r1-alt']).toBe('Surface');
      expect(parsed2.applied.values['awa.A.1-r2-alt']).toBe('3000');
    }

    // Variasi 3: windData di dalam values objek
    const parsed3 = parseIamsarFieldsArgs({
      formId: 'iamsar-awa',
      values: {
        windData: [
          { altObs: '0', windDirFrom: 45, windSpeed: 5 },
        ],
      },
    });
    expect(parsed3.ok).toBe(true);
    if (parsed3.ok) {
      expect(parsed3.applied.values['awa.A.1-r1-alt']).toBe('Surface');
    }
  });

  it('parseIamsarFieldsArgs toleran terhadap variasi windData array pada iamsar-asw', () => {
    const parsed = parseIamsarFieldsArgs({
      formId: 'iamsar-asw',
      windData: [
        { obsTime: '06.00', windDirFrom: 180, windSpeed: 12 },
        { obsTime: '12.00', windDirFrom: 200, windSpeed: 15 },
      ],
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.applied.values['asw.A.1-r1-time']).toBe('06.00');
      expect(parsed.applied.values['asw.A.1-r1-dir']).toBe('180');
      expect(parsed.applied.values['asw.A.1-r1-spd']).toBe('12');
      expect(parsed.applied.values['asw.A.1-r2-time']).toBe('12.00');
    }
  });
});

describe('splitIamsarFieldsCall (pemecah panggilan gabungan — bug PK-TAL 283 kunci)', () => {
  /** Kumpulkan SEMUA storeKey input registry (mengsimulasi panggilan gabungan model). */
  function allInputKeysByForm(): Map<string, string[]> {
    const map = new Map<string, string[]>();
    for (const [formId, entry] of Object.entries(IAMSAR_FORM_REGISTRY)) {
      map.set(formId, (entry.def.fields as Array<{ kind?: string; storeKey?: string }>)
        .filter((f) => f.kind === 'input' && f.storeKey)
        .map((f) => f.storeKey as string));
    }
    return map;
  }

  it('memecah panggilan gabungan SEMUA form (283 kunci) menjadi panggilan per form, semua lolos parse', () => {
    const byForm = allInputKeysByForm();
    const merged: Record<string, string> = {};
    let totalKeys = 0;
    for (const [formId, keys] of byForm) {
      for (const key of keys) {
        merged[key] = '1';
        totalKeys += 1;
      }
    }
    // Kunci keputusan rantai ikut gabungan (model menyalin seluruh deskripsi tool)
    merged['wc.hemi'] = 'south';
    merged['lw.entry'] = 'n2-aviation-4-6-person-no-drogue';
    merged['twc.path'] = 'computed';
    totalKeys += 3;

    // Kasus nyata PK-TAL: 283 kunci dalam SATU panggilan → validasi 80 menolak semua.
    expect(totalKeys).toBeGreaterThanOrEqual(280);
    const rejected = parseIamsarFieldsArgs({ formId: 'iamsar-awa', values: merged });
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.errors[0]).toContain('maksimal 80');

    // Split: satu panggilan per form + semua hasil lolos validasi per form.
    const parts = splitIamsarFieldsCall({ formId: 'iamsar-awa', values: merged });
    expect(parts.length).toBeGreaterThan(5);
    for (const part of parts) {
      const reparsed = parseIamsarFieldsArgs({ formId: part.formId, values: part.values });
      expect(reparsed.ok).toBe(true);
    }
    const formsCovered = new Set(parts.map((p) => p.formId));
    for (const formId of byForm.keys()) {
      if (byForm.get(formId)!.length > 0) expect(formsCovered.has(formId)).toBe(true);
    }
    // Kunci keputusan rute ke form pemiliknya
    expect(parts.find((p) => p.formId === 'iamsar-wc')?.values['wc.hemi']).toBe('south');
    expect(parts.find((p) => p.formId === 'iamsar-lw')?.values['lw.entry']).toBe('n2-aviation-4-6-person-no-drogue');
    expect(parts.find((p) => p.formId === 'iamsar-twc')?.values['twc.path']).toBe('computed');
  });

  it('me-rute kunci form lain keluar dari panggilan form tertentu (formId tetap dihormati bila kuncinya cocok)', () => {
    const parts = splitIamsarFieldsCall({
      formId: 'iamsar-k13-datum',
      values: { lat: '-6.879444', lng: '105.261389', 'asw.A.1-r1-dir': '50', 'asw.A.1-r1-spd': '5' },
    });
    const datum = parts.find((p) => p.formId === 'iamsar-k13-datum');
    const asw = parts.find((p) => p.formId === 'iamsar-asw');
    expect(datum?.values.lat).toBe('-6.879444');
    expect(datum?.values.lng).toBe('105.261389');
    expect(asw?.values['asw.A.1-r1-dir']).toBe('50');
    expect(datum?.values['asw.A.1-r1-dir']).toBeUndefined();
  });

  it('formId tidak dikenal berisi kunci satu form tetap rute ke form pemiliknya', () => {
    const parts = splitIamsarFieldsCall({
      formId: 'iamsar-datum',
      values: { 'adw.A.2-lat': '-6.879444', 'adw.A.2-lng': '105.261389', 'adw.pass': 'p1' },
    });
    expect(parts.length).toBe(1);
    expect(parts[0]!.formId).toBe('iamsar-adw');
    expect(parts[0]!.values['adw.A.2-lat']).toBe('-6.879444');
    expect(parts[0]!.values['adw.pass']).toBe('p1');
  });

  it('panggilan per-form normal lolos tanpa perubahan bentuk (jalur cepat)', () => {
    const parts = splitIamsarFieldsCall({
      formId: 'iamsar-k13-datum',
      values: { lat: '-6.879444', lng: '105.261389', 'aswdVeKts': '0.3' },
    });
    expect(parts.length).toBe(1);
    expect(parts[0]!.formId).toBe('iamsar-k13-datum');
    expect(parts[0]!.values.aswdVeKts).toBe('0.3');
  });

  it('variasi array windData pada iamsar-asw dinormalisasi lalu rute ke iamsar-asw', () => {
    const parts = splitIamsarFieldsCall({
      formId: 'iamsar-asw',
      values: {
        windData: [{ obsTime: '06.00', windDirFrom: 69, windSpeed: 10 }],
      },
    });
    expect(parts.length).toBe(1);
    expect(parts[0]!.formId).toBe('iamsar-asw');
    expect(parts[0]!.values['asw.A.1-r1-time']).toBe('06.00');
    expect(parts[0]!.values['asw.A.1-r1-dir']).toBe('69');
    expect(parts[0]!.values['asw.A.1-r1-spd']).toBe('10');
  });

  it('kunci tak dikenal dibuang; kunci tak dikenal ALL → [] (original tetap ke validasi)', () => {
    const dropped = splitIamsarFieldsCall({
      formId: 'iamsar-k13-datum',
      values: { lat: '0', 'kunci.ngawur.ai': '999' },
    });
    expect(dropped.length).toBe(1);
    expect(Object.keys(dropped[0]!.values)).toEqual(['lat']);

    expect(splitIamsarFieldsCall({ formId: 'iamsar-k13-datum', values: { 'kunci.ngawur.ai': '999' } })).toEqual([]);
    // values array pada form non-AWA/ASW → tidak bisa dipecah → []
    expect(splitIamsarFieldsCall({ formId: 'iamsar-k13-datum', values: [{ lat: '0' }] })).toEqual([]);
  });

  it('iamsarStoreKeyOwner memetakan kunci input & keputusan, null untuk kunci asing', () => {
    expect(iamsarStoreKeyOwner('awa.A.1-r1-dir')).toBe('iamsar-awa');
    expect(iamsarStoreKeyOwner('wc.hemi')).toBe('iamsar-wc');
    expect(iamsarStoreKeyOwner('ea.source')).toBe('iamsar-ea');
    expect(iamsarStoreKeyOwner('  awa.A.1-rr1-dir  ')).toBe('iamsar-awa');
    expect(iamsarStoreKeyOwner('tidak.ada')).toBeNull();
  });
});

describe('baris worksheet ASW gaya AusSAR (potongan jendela distress→datum)', () => {
  const series6h = [
    { obsTime: '18 November 2026 00.00 WIB', windDirFrom: 80, windSpeedKts: 10 },
    { obsTime: '18 November 2026 06.00 WIB', windDirFrom: 90, windSpeedKts: 12 },
    { obsTime: '18 November 2026 12.00 WIB', windDirFrom: 100, windSpeedKts: 14 },
  ];

  it('baris pertama mulai tepat di jam distress; terakhir berakhir tepat di jam datum; Σ jam = rentang', () => {
    const rows = buildAswWorksheetRows(series6h, '18 November 2026 14.30 WIB', '19 November 2026 02.00 WIB');
    expect(rows).not.toBeNull();
    expect(rows!.length).toBe(3);
    // Baris 1 — jendela 09–15 dipotong di distress 14.30 (jam obs jendela = 12.00);
    // angin dipasangkan per jam observasi jendela (12.00 → 100°/14 kts).
    expect(rows![0]!.timeObs).toBe('1200');
    expect(rows![0]!.intFrom).toBe('1430');
    expect(rows![0]!.intTo).toBe('1500');
    expect(rows![0]!.hours).toBeCloseTo(0.5, 5);
    expect(rows![0]!.windDirFrom).toBe(100);
    expect(rows![0]!.windSpeedKts).toBe(14);
    // Baris 2 — jendela 15–21 penuh (jam obs 18.00); angin 18.00 tidak ada di soal → tanpa dir/spd.
    expect(rows![1]!.timeObs).toBe('1800');
    expect(rows![1]!.intFrom).toBe('1500');
    expect(rows![1]!.intTo).toBe('2100');
    expect(rows![1]!.hours).toBeCloseTo(6, 5);
    expect(rows![1]!.windDirFrom).toBeNull();
    expect(rows![1]!.matched).toBe(false);
    // Baris 3 — jendela 21–03 dipotong di datum 02.00 (jam obs 00.00 19 Nov;
    // angin 00.00 18 Nov hari sebelumnya TIDAK menempel — pencocokan absolut).
    expect(rows![2]!.timeObs).toBe('0000');
    expect(rows![2]!.intFrom).toBe('2100');
    expect(rows![2]!.intTo).toBe('0200');
    expect(rows![2]!.hours).toBeCloseTo(5, 5);
    expect(rows![2]!.windDirFrom).toBeNull();
    // Σ jam (D) = durasi distress→datum persis (11,5 jam).
    expect(rows!.reduce((s, r) => s + r.hours, 0)).toBeCloseTo(11.5, 5);
  });

  it('mode jendela mengikuti kadenza deret angin (observasi 3 jam → jendela 3 jam)', () => {
    const series3h = [
      { obsTime: '18 November 2026 00.00 WIB', windDirFrom: 80, windSpeedKts: 10 },
      { obsTime: '18 November 2026 03.00 WIB', windDirFrom: 85, windSpeedKts: 11 },
      { obsTime: '18 November 2026 06.00 WIB', windDirFrom: 90, windSpeedKts: 12 },
    ];
    expect(detectAswWindowMode(series6h)).toBe('6h');
    expect(detectAswWindowMode(series3h)).toBe('3h');
    const rows = buildAswWorksheetRows(series3h, '18 November 2026 05.00 WIB', '18 November 2026 09.00 WIB');
    expect(rows).not.toBeNull();
    // Baris 1 — jendela 3 jam 04.30–07.30 dipotong di distress 05.00 (obs 06.00 cocok).
    expect(rows![0]!.timeObs).toBe('0600');
    expect(rows![0]!.intFrom).toBe('0500');
    expect(rows![0]!.intTo).toBe('0730');
    expect(rows![0]!.hours).toBeCloseTo(2.5, 5);
    expect(rows![0]!.windDirFrom).toBe(90);
    // Baris 2 — jendela 07.30–10.30 dipotong di datum 09.00 (obs 09.00 tak ada → tanpa dir/spd).
    expect(rows![1]!.timeObs).toBe('0900');
    expect(rows![1]!.intFrom).toBe('0730');
    expect(rows![1]!.intTo).toBe('0900');
    expect(rows![1]!.hours).toBeCloseTo(1.5, 5);
    expect(rows![1]!.windDirFrom).toBeNull();
    expect(rows!.reduce((s, r) => s + r.hours, 0)).toBeCloseTo(4, 5);
  });

  it('waktu distress/datum tidak bisa diparse → null (pemanggil memakai fallback)', () => {
    expect(buildAswWorksheetRows(series6h, null, '19 November 2026 02.00 WIB')).toBeNull();
    expect(buildAswWorksheetRows(series6h, 'waktu aneh', '19 November 2026 02.00 WIB')).toBeNull();
  });

  it('composeAswTimeText menghasilkan teks yang bisa diparse ulang generator jendela', () => {
    expect(composeAswTimeText({ day: 18, month: 11, year: 2026, hour: 14, minute: 30 })).toBe('18 November 2026 14.30');
  });

  it('anchor ASW memakai potongan jendela bila distress/datum tersedia', () => {
    const anchor = formatIamsarAswCaseDataAnchor(series6h, {
      distressText: '18 November 2026 14.30 WIB',
      datumText: '19 November 2026 02.00 WIB',
    });
    expect(anchor).toContain('"asw.A.1-r1-time":"1200"');
    expect(anchor).toContain('"asw.A.1-r1-intFrom":"1430"');
    expect(anchor).toContain('"asw.A.1-r1-intTo":"1500"');
    expect(anchor).toContain('"asw.A.1-r2-intTo":"2100"');
    expect(anchor).toContain('jendela observasi');
    // Anchor tanpa waktu tetap jalan (fallback interval antar observasi).
    const fallback = formatIamsarAswCaseDataAnchor(series6h);
    expect(fallback).toContain('"asw.A.1-r1-dir":"80"');
  });

  it('pilihan jendela Per 6 Jam / Per 3 Jam tersimpan (asw.obsIntervalMode) dan kuncinya sah untuk set_iamsar_fields', () => {
    // 1) Kunci pilihan jendela terdaftar sebagai kunci keputusan form iamsar-asw
    //    (panel ASW menampilkan dropdown "Interval BMKG" seperti profil AusSAR).
    for (const key of ['asw.distressTime', 'asw.datumTime', 'asw.obsIntervalMode']) {
      expect(iamsarStoreKeyOwner(key)).toBe('iamsar-asw');
    }
    const parsed = parseIamsarFieldsArgs({
      formId: 'iamsar-asw',
      values: {
        'asw.distressTime': '18 November 2026 14.30 WIB',
        'asw.datumTime': '19 November 2026 02.00 WIB',
        'asw.obsIntervalMode': '3h',
      },
    });
    expect(parsed.ok).toBe(true);
    // 2) Anchor menyertakan kunci pilihan jendela (banner panel terisi otomatis).
    //    Nilai anchor meneruskan teks pemanggil apa adanya; FORMAT BASARNAS
    //    "MMDD.HHMM Z" dijamin di batas penerapan parseIamsarFieldsArgs
    //    (lihat tests/iamsarBasarnasDtg.test.ts).
    const anchor = formatIamsarAswCaseDataAnchor(series6h, {
      distressText: '18 November 2026 14.30 WIB',
      datumText: '19 November 2026 02.00 WIB',
    });
    expect(anchor).toContain('"asw.distressTime":"18 November 2026 14.30 WIB"');
    expect(anchor).toContain('"asw.datumTime":"19 November 2026 02.00 WIB"');
    expect(anchor).toContain('"asw.obsIntervalMode":"6h"');
    // 3) Fallback tanpa waktu tidak mengarang kunci mode.
    const fallback = formatIamsarAswCaseDataAnchor(series6h);
    expect(fallback).not.toContain('asw.obsIntervalMode');
  });

  it('perhitungan BERBEDA antara Per 6 Jam dan Per 3 Jam; Σ jam tetap = durasi distress→datum', () => {
    const gen6 = generateAswObservationTimes('18 November 2026 14.30', '19 November 2026 02.00', '6h');
    const gen3 = generateAswObservationTimes('18 November 2026 14.30', '19 November 2026 02.00', '3h');
    // Generator mentah menulis "HH.MM" — panel/plan menormalkan ke HHMM rapat.
    // Per 6 Jam — 3 baris: ujung parsial 14.30–15.00, jendela 15.00–21.00,
    // jendela 21.00–02.00 (ujung parsial di datum).
    expect(gen6.map((g) => [g.timeObs, g.timeStart, g.timeEnd])).toEqual([
      ['12.00', '14.30', '15.00'],
      ['18.00', '15.00', '21.00'],
      ['00.00', '21.00', '02.00'],
    ]);
    // Per 3 Jam — batas setengah jam: …, 13.30–16.30 (obs 15), 16.30–19.30 (obs 18),
    // 19.30–22.30 (obs 21), 22.30–01.30 (obs 00), 01.30–02.00 parsial (obs 03).
    expect(gen3.length).toBe(5);
    expect(gen3.map((g) => [g.timeObs, g.timeStart, g.timeEnd])).toEqual([
      ['15.00', '14.30', '16.30'],
      ['18.00', '16.30', '19.30'],
      ['21.00', '19.30', '22.30'],
      ['00.00', '22.30', '01.30'],
      ['03.00', '01.30', '02.00'],
    ]);
    // Σ jam kedua mode = durasi distress→datum persis (11,5 jam).
    const sum = (gs: Array<{ hours: number }>) => gs.reduce((s, g) => s + g.hours, 0);
    expect(sum(gen6)).toBeCloseTo(11.5, 5);
    expect(sum(gen3)).toBeCloseTo(11.5, 5);
  });

  it('rencana deterministik mengunci waktu distress/datum + mode jendela untuk banner panel', () => {
    const facts = {
      surfaceWindSeries: {
        value: [
          { obsTime: '18 November 2026 00.00 WIB', windDirFrom: 80, windSpeedKts: 10 },
          { obsTime: '18 November 2026 06.00 WIB', windDirFrom: 90, windSpeedKts: 12 },
          { obsTime: '18 November 2026 12.00 WIB', windDirFrom: 100, windSpeedKts: 14 },
        ],
      },
      datumTime: { value: '19 November 2026 02.00 WIB' },
      datumTimeCandidates: {
        value: [{ label: 'waktu kejadian (MAYDAY)', value: '18 November 2026 14.30 WIB' }],
      },
    } as never;
    const plan = buildIamsarCasePlan(facts, '');
    const asw = plan.entries.find((e) => e.formId === 'iamsar-asw')?.values ?? {};
    expect(asw['asw.obsIntervalMode']).toBe('6h');
    // Format tanggal-waktu Basarnas "MMDD.HHMM Z" (zona soal WIB dibuang
    // composeAswTimeText → digit wall-clock dipertahankan, jendela tidak
    // berubah).
    expect(asw['asw.distressTime']).toBe('1118.1430 Z');
    expect(asw['asw.datumTime']).toBe('1119.0200 Z');
    // Baris worksheet tetap konsisten dengan jendela 6 jam yang terpilih.
    expect(asw['asw.A.1-r1-intFrom']).toBe('1430');
    expect(asw['asw.A.1-r1-intTo']).toBe('1500');
  });
});
