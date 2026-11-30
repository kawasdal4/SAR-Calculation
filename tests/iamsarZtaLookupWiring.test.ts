/**
 * WIRING TABEL/KURVA APPENDIX N — worksheet L-1/L-7/L-28 (permintaan operator
 * "wiring untuk mengambil nilai pada table atau kurva"):
 *  1. classifyZtaLookupRequest — platform/objek dari teks worksheet + tipe
 *     alut Alokasi Aset; fail-closed tanpa visibilitas/objek yang jelas.
 *  2. buildIamsarResults — kolom Zta menjalankan lookup tabel (N-4/N-6/N-7/N-8)
 *     untuk baris 8/9/10 yang kosong; resolver L-1 menampilkan nilainya di
 *     kotak worksheet (manual tetap menang, aturan b.2).
 *  3. Normalisasi kunci keputusan: waktu keberangkatan "0100" → "01:00"
 *     (parser ETA), ea.datumKind "single" → "point", zta.visNm/zta.weather.
 *  4. Tanggal operasi format Indonesia → ISO (sunset).
 *  5. Kolom S worksheet EA = S rencana Alokasi Aset bila kolom kosong.
 *  6. L-28 mirror worksheet hulu: W kolom evaluasi = W kolom Zta, S = So EA.
 */
import { describe, expect, test } from 'bun:test';
import {
  classifyZtaLookupRequest,
  resolveZtaFactors,
} from '../src/methods/iamsar/ztaLookup';
import {
  buildIamsarResults,
  defaultIamsarFormStore,
  deriveZtaOpDate,
  type IamsarFormStore,
  type IamsarAssetAllocSnapshot,
} from '../src/lib/sar/iamsarFormState';
import { parseIamsarFieldsArgs } from '../src/lib/ai/tools/iamsarFields';
import { IAMSAR_FORM_REGISTRY } from '../src/methods/iamsar/forms/registry';
import { computeOverlayItems } from '../src/methods/iamsar/forms/overlay';
import { resolveL1FieldValue } from '../src/methods/iamsar/forms/lResolvers';
import {
  buildIamsarCasePlan,
  injectIamsarIdentityIntoCalls,
} from '../src/lib/ai/iamsarCasePlan';
import { extractCaseFacts } from '../src/lib/ai/caseTextEnrich';
import {
  sanitizeIamsarAdwDateTime,
  sanitizeIamsarCoordinates,
  autoEnrichIamsarAwaIntervals,
  sanitizeIamsarAswRows,
  remapIamsarAdwPassKeys,
  seedIamsarTpeDefaults,
} from '../src/lib/sar/iamsarAiBridge';

const ALLOC: IamsarAssetAllocSnapshot = {
  udara: {
    assets: [{
      id: 'sru-1', name: 'CN-235 MPA', type: 'fixed-wing-aircraft',
      homeBaseName: 'Halim', homeBasePos: { lat: -6.266, lng: 106.89 },
      transitSpeedKts: 220, searchSpeedKts: 150, enduranceHours: 6, sweepWidthNm: 10,
    }],
    csp: { lat: -6.5, lng: 105.2 },
    exitPoint: { lat: -6.5, lng: 105.2 },
    ao: 30,
  },
  laut: {
    assets: [{
      id: 'sru-2', name: 'KN SAR Timur', type: 'rescue-vessel',
      homeBaseName: 'Bakamla', homeBasePos: { lat: -5.9, lng: 106.0 },
      transitSpeedKts: 15, searchSpeedKts: 10, enduranceHours: 24, sweepWidthNm: 5,
    }],
    csp: { lat: -6.5, lng: 105.2 },
    exitPoint: { lat: -6.5, lng: 105.2 },
    ao: 30,
  },
};

/** Store kasus hulu lengkap dari rencana kasus deterministik (jalur AI nyata:
 *  plan → parse → bridge sanitasi/enrich → merge) + kolom L-1 + keputusan. */
function fullCaseStore(): IamsarFormStore {
  const text = [
    'Pada tanggal 18 November 2026 pukul 14.10 WIB MAYDAY PK-TAL FL200 ditching.',
    'perlengkapan 1 life raft kapasitas 6 orang POB 5 orang.',
    'Pencarian dimulai 19 November 2026 pukul 07.00 WIB (Datum Time).',
    'Koordinat Lost Contact : 06° 52′ 46″ S – 105° 15′ 41″ E',
    'Glide Speed 121 Knots. Glide Ratio 6:1.',
    'Arus laut di lokasi : 250⁰ / 0,3 knots',
    'Navigasi Equioment : GPS',
  ].join('\n');
  const plan = buildIamsarCasePlan(extractCaseFacts(text), text);
  const calls = plan.entries.map((e) => ({
    name: 'set_iamsar_fields',
    arguments: { formId: e.formId, values: e.values } as Record<string, unknown>,
  }));
  injectIamsarIdentityIntoCalls(calls as never, plan.identity);
  const store = defaultIamsarFormStore();
  for (const c of calls) {
    const args = c.arguments as { formId: string; values: Record<string, unknown> };
    const r = parseIamsarFieldsArgs(args);
    if (!r.ok) throw new Error(`panggilan ${args.formId} gagal: ${r.errors[0]}`);
    // JALUR BRIDGE NYATA (emitIamsarAiFieldUpdate): sanitasi + enrich + remap.
    let valuesToMerge = sanitizeIamsarAdwDateTime(r.applied.values, store.values);
    valuesToMerge = sanitizeIamsarCoordinates(valuesToMerge);
    const keys = Object.keys(r.applied.values);
    if (args.formId === 'iamsar-awa' || keys.some((k) => k.startsWith('awa.A.1-'))) {
      valuesToMerge = autoEnrichIamsarAwaIntervals(valuesToMerge, store.values);
    } else if (args.formId === 'iamsar-asw' || keys.some((k) => k.startsWith('asw.A.1-'))) {
      valuesToMerge = sanitizeIamsarAswRows(valuesToMerge, store.values, store.aiFilled ?? {});
    }
    if (args.formId === 'iamsar-adw' || keys.some((k) => k.startsWith('adw.pass.'))) {
      valuesToMerge = remapIamsarAdwPassKeys(valuesToMerge, store.values);
    }
    if (
      ['iamsar-k13-datum', 'iamsar-total-e', 'iamsar-twc', 'iamsar-lw', 'iamsar-wc'].includes(args.formId ?? '') ||
      keys.some((k) => /^(lat|lng|intervalHours|aswdVeKts|twc\.|lw\.|wc\.|fixErrorNm|drRatePct|drDistanceNm|facilityFixErrorNm)/.test(k))
    ) {
      valuesToMerge = seedIamsarTpeDefaults(valuesToMerge, store.values);
    }
    store.values = { ...store.values, ...valuesToMerge };
  }
  store.pristine = false;
  // Kolom L-1 + keputusan operasi (AI/operator): visibilitas + tanggal operasi
  // + koordinat area sunset (override) + kolom fasilitas + keputusan
  // datum/kurva fs + mode PoD evaluasi + E manual (teks pendek tanpa rantai
  // drift penuh — kotak ea.2a = jalur input operator yang sah).
  Object.assign(store.values, {
    'ea.datumKind': 'point', 'ea.fsMode': 'normal', 'ea.2a': '12.34',
    'zta.visNm': '5', 'zta.opDate': '19 November 2026', 'zta.tzOffset': '7',
    'zta.sunsetLat': '-6.5', 'zta.sunsetLng': '105.2',
    'zta.c1.sunsetRef': 'G1', 'zta.c2.sunsetRef': 'G1',
    'zta.c1.dep': '0100', 'zta.c1.r1': 'SRU-1', 'zta.c1.r2': 'CN-235 MPA',
    'zta.c1.r3': '150', 'zta.c1.r4': '5', 'zta.c1.r7': '1000',
    'zta.c2.r1': 'SRU-2', 'zta.c2.r2': 'KN SAR Timur',
    'zta.c2.r3': '10', 'zta.c2.r4': '20', 'zta.c2.dep': '0100',
    'ev.c1.mode': 'I',
  });
  return store;
}

describe('classifyZtaLookupRequest — platform/objek dari data worksheet', () => {
  test('kapal + life raft 6 orang → merchant_vessel + liferaft-6 (N-4)', () => {
    const r = classifyZtaLookupRequest({
      facilityText: 'KN SAR Timur', designationText: 'SRU-2', assetType: 'rescue-vessel',
      objectText: 'life raft kapasitas 6 orang', visibilityNm: 5,
      altitudeFt: null, weatherBand: null, searchSpeedKts: 10,
    });
    expect(r?.platform).toBe('merchant_vessel');
    expect(r?.object).toBe('liferaft-6');
    expect(r?.objectClassN7).toBe('piw-raft-small-boat');
  });

  test('regresi "6-person liferaft" (angka sebelum kata raft) → liferaft-6 — bug search altitude tidak auto-select', () => {
    const r = classifyZtaLookupRequest({
      facilityText: 'HR-3604', designationText: '', assetType: 'helicopter',
      objectText: '6-person liferaft', visibilityNm: 5.4,
      altitudeFt: null, weatherBand: null, searchSpeedKts: 90,
    });
    expect(r?.platform).toBe('helicopter');
    expect(r?.object).toBe('liferaft-6');
    expect(r?.objectClassN8).toBe('raft-6-25');
  });

  test('pesawat + PIW → fixed_wing + piw + band N-8 snap 150 kts', () => {
    const r = classifyZtaLookupRequest({
      facilityText: 'CN-235 MPA', designationText: '', assetType: 'fixed-wing-aircraft',
      objectText: 'person in water 3 orang', visibilityNm: 5,
      altitudeFt: 1000, weatherBand: 'moderate', searchSpeedKts: 155,
    });
    expect(r?.platform).toBe('fixed_wing');
    expect(r?.object).toBe('piw');
    expect(r?.objectClassN8).toBe('piw');
    expect(r?.speedBandN8).toBe(150);
    expect(r?.weatherBand).toBe('moderate');
  });

  test('helikopter tanpa assetType → kata kunci fasilitas', () => {
    const r = classifyZtaLookupRequest({
      facilityText: 'Helikopter SAR H225', designationText: '', assetType: undefined,
      objectText: 'life raft 6', visibilityNm: 10,
      altitudeFt: 500, weatherBand: null, searchSpeedKts: 90,
    });
    expect(r?.platform).toBe('helicopter');
    expect(r?.object).toBe('liferaft-6');
    expect(r?.speedBandN8).toBe(90);
  });

  test('FAIL-CLOSED: tanpa visibilitas / objek tak jelas → null', () => {
    expect(classifyZtaLookupRequest({
      facilityText: 'KN SAR Timur', designationText: '', objectText: 'life raft kapasitas 6 orang',
      visibilityNm: null, altitudeFt: null, weatherBand: null, searchSpeedKts: null,
    })).toBeNull();
    expect(classifyZtaLookupRequest({
      facilityText: 'KM Sinar Jaya', designationText: '', objectText: 'kapal ikan',
      visibilityNm: 5, altitudeFt: null, weatherBand: null, searchSpeedKts: 8,
    })).toBeNull(); // kapal generik tanpa panjang → tidak ditebak
  });

  test('resolveZtaFactors dari request terklasifikasi → Wu/fw ber-sumber tabel', () => {
    const r = classifyZtaLookupRequest({
      facilityText: 'KN SAR Timur', designationText: '', assetType: 'rescue-vessel',
      objectText: 'life raft kapasitas 6 orang', visibilityNm: 5,
      altitudeFt: null, weatherBand: 'calm', searchSpeedKts: 10,
    });
    expect(r).not.toBeNull();
    const res = resolveZtaFactors(r!);
    expect(res.wuNm).toBeGreaterThan(0);
    expect(res.fwNm).toBeGreaterThan(0);
    expect(res.fvNm).toBe(1); // AT-18: kapal tidak memakai N-8
    expect(res.sources.join(' ')).toContain('Table N-4');
    expect(res.sources.join(' ')).toContain('Table N-7');
  });
});

describe('wiring tabel di buildIamsarResults + resolver L-1 (layar = ekspor)', () => {
  const store = fullCaseStore();
  const results = buildIamsarResults(store, ALLOC);
  const c1 = results.zta?.columns[0];
  const c2 = results.zta?.columns[1];

  test('kolom 1 (pesawat, alt 1000 ft) — Wu dari Table N-6 + fv dari N-8', () => {
    expect(c1?.wuNm).toBeGreaterThan(0);
    expect(c1?.lookupSources.join(' ')).toContain('Table N-6');
    expect(c1?.lookupSources.join(' ')).toContain('Table N-8');
    expect(c1?.wNm).toBeGreaterThan(0);
    expect(results.zta?.ztaNm2).toBeGreaterThan(0); // Zta total menyala
  });

  test('kolom 2 (kapal) — Wu dari Table N-4, fv = 1.0 (L-3)', () => {
    expect(c2?.wuNm).toBeGreaterThan(0);
    expect(c2?.lookupSources.join(' ')).toContain('Table N-4');
    expect(c2?.fvNm).toBe(1);
    expect(c2?.tH).not.toBeNull(); // ETA + sunset + daylight + T menyala
  });

  test('kotak worksheet r8/r9/r10-c1 menampilkan nilai tabel (derived)', () => {
    const fieldOf = (id: string) => {
      const f = IAMSAR_FORM_REGISTRY['iamsar-zta'].def.fields.find((x) => x.id === id);
      expect(f, id).toBeDefined();
      return f!;
    };
    const r8 = resolveL1FieldValue(fieldOf('r8-c1'), { store, results });
    expect(r8).not.toBe('');
    expect(Number(r8)).toBeGreaterThan(0);
    expect(resolveL1FieldValue(fieldOf('r9-c1'), { store, results })).not.toBe('');
    // manual tetap menang (aturan b.2)
    const manual: IamsarFormStore = { ...store, values: { ...store.values, 'zta.c1.r8': '9.9' } };
    expect(resolveL1FieldValue(fieldOf('r8-c1'), { store: manual, results })).toBe('9.9');
  });

  test('kolom S worksheet EA = S rencana Alokasi Aset bila kolom kosong', () => {
    expect(results.ea?.columns[0]?.soNm).not.toBeNull(); // So = W/Co dari S alokasi
    expect(results.ea?.atNm2).not.toBeNull(); // At menyala
    expect(results.ea?.fsIdeal).not.toBeNull(); // kurva Figure N-5/N-6
    expect(results.ea?.fsNormal).not.toBeNull();
  });

  test('L-28 mirror: W kolom evaluasi = W kolom Zta → C terhitung', () => {
    const def = IAMSAR_FORM_REGISTRY['iamsar-eval'].def;
    const { items } = computeOverlayItems(def, store, results, IAMSAR_FORM_REGISTRY['iamsar-eval'].resolve);
    const drawn = items.filter((it) => it.kind === 'text').map((it) => (it as { fieldId: string }).fieldId);
    expect(drawn).toContain('10-c-c1');
    expect(results.ev?.columns[0]?.coverage).not.toBeNull();
  });

  test('overlay L-1: Zta total tergambar (kasus lengkap + lookup)', () => {
    const def = IAMSAR_FORM_REGISTRY['iamsar-zta'].def;
    const { items } = computeOverlayItems(def, store, results, IAMSAR_FORM_REGISTRY['iamsar-zta'].resolve);
    const byField = new Map(items.filter((it) => it.kind === 'text').map((it) => [(it as { fieldId: string }).fieldId, (it as { text: string }).text]));
    expect(byField.get('14-zta')).not.toBeUndefined();
    expect(byField.get('r12-c1')).not.toBeUndefined();
  });
});

describe('normalisasi kunci keputusan (toleransi format AI/operator)', () => {
  test('waktu keberangkatan "0100" → "01:00" (parser ETA)', () => {
    const r = parseIamsarFieldsArgs({ formId: 'iamsar-zta', values: { 'zta.c1.dep': '0100' } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.applied.values['zta.c1.dep']).toBe('01:00');
  });

  test('ea.datumKind "single" → "point"', () => {
    const r = parseIamsarFieldsArgs({ formId: 'iamsar-ea', values: { 'ea.datumKind': 'single' } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.applied.values['ea.datumKind']).toBe('point');
  });

  test('zta.visNm "5 NM" → "5"; zta.weather "SEDANG" → "moderate"', () => {
    const r = parseIamsarFieldsArgs({ formId: 'iamsar-zta', values: { 'zta.visNm': '5 NM', 'zta.weather': 'SEDANG' } });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.applied.values['zta.visNm']).toBe('5');
      expect(r.applied.values['zta.weather']).toBe('moderate');
    }
  });

  test('tanggal operasi "19 November 2026" → ISO (sunset menyala)', () => {
    const store = defaultIamsarFormStore();
    store.values['zta.opDate'] = '19 November 2026';
    const d = deriveZtaOpDate(store);
    expect(d.opDate).toBe('2026-11-19');
    expect(d.source).toBe('manual');
  });
});
