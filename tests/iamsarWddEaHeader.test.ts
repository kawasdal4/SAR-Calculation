/**
 * DUA WORKSHEET TERLAMPIR (permintaan operator — Widely diverging datums L-4
 * hlm 390 & Optimum search effort allocation L-7 hlm 393) — semua kotak
 * header terisi otomatis, contoh persis tangkapan layar kasus life raft:
 *  1. Case title = analisis AI (id.caseTitle bersama; kosong tanpa rekaan);
 *  2. Case number/Datum number default "01" (editable);
 *  3. Date = TANGGAL SAAT INPUT MMDD Basarnas (instruksi operator — bukan
 *     tanggal kasus);
 *  4. Planner's name = nama akun login (seedIamsarIdentityPlanner);
 *  5. Search plan A dilingkari (decision id.searchPlan, seed "A");
 *  6. Datum left/right = koordinat G.1/G.2 worksheet Datum (engine; manual
 *     menang; teks kotak TANPA huruf belahan — belahan dilingkari);
 *  7. Search object = kunci bersama id.searchObject (kartu konfirmasi chat);
 *  8. Date/time = kunci BERSAMA id.dateTime — derivasi Datum Time ASW
 *     "1119.0700 Z" (19 November 2026 07.00 UTC), pilihan Datum time via
 *     kartu kolom chat;
 *  9. Heal: nilai versi lama ea/wdd/zta.dateTime (teks bebas) dimigrasi
 *     senyap ke id.dateTime format Basarnas.
 */
import { describe, expect, test } from 'bun:test';
import { IAMSAR_FORM_REGISTRY } from '../src/methods/iamsar/forms/registry';
import { IAMSAR_L4_FORM } from '../src/methods/iamsar/forms/l4';
import { IAMSAR_L7_FORM } from '../src/methods/iamsar/forms/l7';
import { resolveL1FieldValue, resolveL4FieldValue, resolveL7FieldValue } from '../src/methods/iamsar/forms/lResolvers';
import {
  IAMSAR_DATUM_DATE_TIME_KEY,
  basarnasTodayMmdd,
} from '../src/methods/iamsar/forms/identityHeader';
import { computeOverlayItems, formatDmsDisplay } from '../src/methods/iamsar/forms/overlay';
import { computeMarineDatum } from '../src/methods/iamsar/datum';
import { IAMSAR_WS1_DEFAULTS, buildMarineDatumInput } from '../src/lib/sar/iamsarWs1State';
import {
  defaultIamsarFormStore,
  formStoreFromValues,
  resultsWithDatum,
  seedIamsarIdentityPlanner,
  type IamsarFormStore,
} from '../src/lib/sar/iamsarFormState';
import { healIamsarLegacyDateTime } from '../src/lib/sar/iamsarAiBridge';

/** Datum golden App. Q — sumber G.1/G.2 untuk derivasi engine. */
const GOLDEN_DATUM = computeMarineDatum(buildMarineDatumInput(IAMSAR_WS1_DEFAULTS)!);

function resolve(formId: 'wdd' | 'ea', id: string, store: IamsarFormStore, results = resultsWithDatum(null)): string {
  const def = formId === 'wdd' ? IAMSAR_L4_FORM : IAMSAR_L7_FORM;
  const resolveFn = formId === 'wdd' ? resolveL4FieldValue : resolveL7FieldValue;
  const field = def.fields.find((f) => f.id === id)!;
  return resolveFn(field, { store, results });
}

// ---------------------------------------------------------------------------
// Registry — kedua worksheet punya seluruh kotak yang diminta operator
// ---------------------------------------------------------------------------

describe('Registry L-4 (Widely diverging datums, hlm 390)', () => {
  test('10 kotak terikat kunci bersama yang benar', () => {
    const expected: Array<[string, string, number]> = [
      ['header-case-title', 'id.caseTitle', 390],
      ['header-case-number', 'id.caseNumber', 390],
      ['header-date', 'id.date', 390],
      ['header-planner', 'id.planner', 390],
      ['header-datum-number', 'id.datumNumber', 390],
      ['header-search-plan', 'id.searchPlan', 390],
      ['datum-left-lat', 'wdd.leftLat', 390],
      ['datum-left-lng', 'wdd.leftLng', 390],
      ['datum-right-lat', 'wdd.rightLat', 390],
      ['datum-right-lng', 'wdd.rightLng', 390],
      ['search-object', 'id.searchObject', 390],
      ['date-time', 'id.dateTime', 390],
    ];
    for (const [fieldId, storeKey, page] of expected) {
      const field = IAMSAR_L4_FORM.fields.find((f) => f.id === fieldId);
      expect(field).toBeDefined();
      expect(field?.kind).toBe('input');
      expect(field?.storeKey).toBe(storeKey);
      expect(field?.page).toBe(page);
    }
  });

  test('lingkaran Search plan A/B/C = decision id.searchPlan', () => {
    const circles = (IAMSAR_L4_FORM.circles ?? []).filter((c) => c.id.startsWith('header-plan-'));
    expect(circles.map((c) => c.option)).toEqual(['A', 'B', 'C']);
    for (const c of circles) {
      expect(c.source.kind).toBe('decision');
      if (c.source.kind === 'decision') expect(c.source.storeKey).toBe('id.searchPlan');
    }
  });
});

describe('Registry L-7 (Effort allocation, hlm 393)', () => {
  test('header + Datum left/right + Search object + Date/time terikat benar', () => {
    const expected: Array<[string, string]> = [
      ['header-case-title', 'id.caseTitle'],
      ['header-case-number', 'id.caseNumber'],
      ['header-date', 'id.date'],
      ['header-planner', 'id.planner'],
      ['header-datum-number', 'id.datumNumber'],
      ['header-search-plan', 'id.searchPlan'],
      ['datum-left-lat', 'ea.leftLat'],
      ['datum-left-lng', 'ea.leftLng'],
      ['datum-right-lat', 'ea.rightLat'],
      ['datum-right-lng', 'ea.rightLng'],
      ['search-object', 'id.searchObject'],
      ['date-time', 'id.dateTime'],
    ];
    for (const [fieldId, storeKey] of expected) {
      const field = IAMSAR_L7_FORM.fields.find((f) => f.id === fieldId);
      expect(field).toBeDefined();
      expect(field?.kind).toBe('input');
      expect(field?.storeKey).toBe(storeKey);
    }
  });
});

// ---------------------------------------------------------------------------
// Default editable + planner akun — kedua worksheet serentak
// ---------------------------------------------------------------------------

describe('Default + seed akun — satu store dua worksheet', () => {
  test('default "01"/"01"/"A", Date tanggal saat input; sisanya jujur kosong', () => {
    const store = defaultIamsarFormStore();
    for (const formId of ['wdd', 'ea'] as const) {
      expect(resolve(formId, 'header-case-number', store)).toBe('01');
      expect(resolve(formId, 'header-datum-number', store)).toBe('01');
      expect(resolve(formId, 'header-search-plan', store)).toBe('A');
      expect(resolve(formId, 'header-date', store)).toBe(basarnasTodayMmdd());
      expect(resolve(formId, 'header-case-title', store)).toBe('');
      expect(resolve(formId, 'header-planner', store)).toBe('');
      expect(resolve(formId, 'search-object', store)).toBe('');
      expect(resolve(formId, 'date-time', store)).toBe('');
    }
  });

  test("Planner's name = nama akun login (seed) tampil di L-4 DAN L-7", () => {
    const seeded = seedIamsarIdentityPlanner(defaultIamsarFormStore(), 'developer');
    expect(seeded).not.toBeNull();
    for (const formId of ['wdd', 'ea'] as const) {
      expect(resolve(formId, 'header-planner', seeded!)).toBe('developer');
    }
  });
});

// ---------------------------------------------------------------------------
// Contoh persis tangkapan layar — kasus life raft 5 POB, datum 19 Nov 07.00
// ---------------------------------------------------------------------------

describe('Kasus life raft (contoh operator) — L-4 & L-7 serentak', () => {
  /** Store contoh: distress 18 Nov 06.56 Z, datum 19 Nov 07.00 Z, objek dari
   *  kartu konfirmasi, G.1/G.2 manual di L-7 (ketikan operator). */
  function contohStore(): IamsarFormStore {
    const base = defaultIamsarFormStore();
    const store: IamsarFormStore = {
      ...base,
      // Kasus contoh operator = data nyata yang sudah diekstraksi/diisi →
      // kondisi bersih BERAKHIR (pristine false) — derivasi + lingkaran
      // digambar overlay (kondisi bersih menggambar tidak ada-nya).
      pristine: false,
      values: {
        ...base.values,
        'asw.distressTime': '1118.0656 Z',
        'asw.datumTime': '1119.0700 Z',
        'id.caseTitle': 'KM Sinar Jaya Life Raft',
        'id.searchObject': 'Life raft (6 person capacity, 5 POB)',
        // Ketikan operator L-7 — koordinat DMS ber-belahan (disimpan bridge):
        'ea.leftLat': '06° 58\' 43" N',
        'ea.leftLng': '105° 03\' 00" E',
        'ea.rightLat': '06° 52\' 37" S',
        'ea.rightLng': '105° 03\' 04" E',
      },
    };
    return seedIamsarIdentityPlanner(store, 'developer') ?? store;
  }

  test('header: title/nomor/tanggal/planner/search plan sesuai contoh', () => {
    const store = contohStore();
    for (const formId of ['wdd', 'ea'] as const) {
      expect(resolve(formId, 'header-case-title', store)).toBe('KM Sinar Jaya Life Raft');
      expect(resolve(formId, 'header-case-number', store)).toBe('01');
      // Date = TANGGAL SAAT INPUT (instruksi operator) — bukan tanggal
      // kasus (distress 1118) ataupun tanggal datum 1119.
      expect(resolve(formId, 'header-date', store)).toBe(basarnasTodayMmdd());
      expect(resolve(formId, 'header-planner', store)).toBe('developer');
      expect(resolve(formId, 'header-datum-number', store)).toBe('01');
      expect(resolve(formId, 'header-search-plan', store)).toBe('A');
    }
  });

  test('Search object kunci bersama — satu nilai di kedua worksheet', () => {
    const store = contohStore();
    expect(resolve('wdd', 'search-object', store)).toBe('Life raft (6 person capacity, 5 POB)');
    expect(resolve('ea', 'search-object', store)).toBe('Life raft (6 person capacity, 5 POB)');
  });

  test('Date/time kunci bersama = Datum Time Basarnas "1119.0700 Z"', () => {
    const store = contohStore();
    expect(resolve('wdd', 'date-time', store)).toBe('1119.0700 Z');
    expect(resolve('ea', 'date-time', store)).toBe('1119.0700 Z');
    // Derivasi juga bekerja tanpa isian eksplisit id.dateTime (dari Datum
    // Time ASW) — pola L-1 sama.
    const derived = formStoreFromValues({ 'asw.datumTime': '1119.0700 Z' });
    expect(resolve('ea', 'date-time', derived)).toBe('1119.0700 Z');
    expect(resolveL1FieldValue(
      IAMSAR_FORM_REGISTRY['iamsar-zta'].def.fields.find((f) => f.id === 'date-time')!,
      { store: derived, results: resultsWithDatum(null) },
    )).toBe('1119.0700 Z');
  });

  test('Datum left/right L-7: manual DMS ber-belahan → kotak TANPA huruf belahan', () => {
    const store = contohStore();
    const results = resultsWithDatum(GOLDEN_DATUM);
    // Overlay memakai formatCoordDisplay — huruf belahan dibuang (dilingkari).
    const { items } = computeOverlayItems(IAMSAR_L7_FORM, store, results, resolveL7FieldValue);
    const byField = new Map(
      items.filter((it) => it.kind === 'text').map((it) => [(it as { fieldId: string }).fieldId, (it as { text: string }).text]),
    );
    expect(byField.get('datum-left-lat')).toBe('06° 58\' 43"');
    expect(byField.get('datum-left-lng')).toBe('105° 03\' 00"');
    expect(byField.get('datum-right-lat')).toBe('06° 52\' 37"');
    expect(byField.get('datum-right-lng')).toBe('105° 03\' 04"');
    // Resolver tanpa isian operator → derivasi engine G.1/G.2.
    const empty = defaultIamsarFormStore();
    expect(resolve('ea', 'datum-left-lat', empty, results)).toBe(formatDmsDisplay(GOLDEN_DATUM.datumLeft.lat, 'lat').text);
    expect(resolve('ea', 'datum-right-lng', empty, results)).toBe(formatDmsDisplay(GOLDEN_DATUM.datumRight.lng, 'lng').text);
  });

  test('Datum left/right L-4: engine G.1/G.2 saat kosong; manual menang', () => {
    const store = contohStore();
    const results = resultsWithDatum(GOLDEN_DATUM);
    // L-4 contoh tidak diisi operator → derivasi engine (kotak tanpa belahan).
    expect(resolve('wdd', 'datum-left-lat', store, results)).toBe(formatDmsDisplay(GOLDEN_DATUM.datumLeft.lat, 'lat').text);
    expect(resolve('wdd', 'datum-right-lng', store, results)).toBe(formatDmsDisplay(GOLDEN_DATUM.datumRight.lng, 'lng').text);
    // Ketikan operator L-4 menang atas engine (aturan b.2).
    const manual = formStoreFromValues({ 'wdd.leftLat': '07° 00\' 00"' });
    expect(resolve('wdd', 'datum-left-lat', manual, results)).toBe('07° 00\' 00"');
    // Tanpa engine → kosong (tidak direkaan).
    expect(resolve('wdd', 'datum-left-lat', store, resultsWithDatum(null))).toBe('');
  });

  test('overlay kedua worksheet: lingkaran A saja + kotak terisi tergambar', () => {
    const store = contohStore();
    const results = resultsWithDatum(GOLDEN_DATUM);
    for (const [form, resolveFn] of [
      [IAMSAR_L4_FORM, resolveL4FieldValue],
      [IAMSAR_L7_FORM, resolveL7FieldValue],
    ] as const) {
      const { items } = computeOverlayItems(form, store, results, resolveFn);
      const circles = items
        .filter((it) => it.kind === 'circle')
        .map((it) => (it as { fieldId: string }).fieldId)
        .filter((id) => id.startsWith('header-plan-'));
      expect(circles).toEqual(['header-plan-A']);
      const texts = items.filter((it) => it.kind === 'text');
      const byField = new Map(texts.map((it) => [(it as { fieldId: string }).fieldId, (it as { text: string }).text]));
      expect(byField.get('header-planner')).toBe('developer');
      // Date = TANGGAL SAAT INPUT (instruksi operator) — bukan tanggal kasus.
      expect(byField.get('header-date')).toBe(basarnasTodayMmdd());
      expect(byField.get('search-object')).toBe('Life raft (6 person capacity, 5 POB)');
      expect(byField.get('date-time')).toBe('1119.0700 Z');
    }
  });
});

// ---------------------------------------------------------------------------
// Heal — nilai versi lama (teks bebas) migrasi senyap ke id.dateTime
// ---------------------------------------------------------------------------

describe('healIamsarLegacyDateTime — migrasi kunci Date/time versi lama', () => {
  test('ea.dateTime teks bebas → id.dateTime format Basarnas', () => {
    const healed = healIamsarLegacyDateTime({ 'ea.dateTime': '19 November 2026 07.00' });
    expect(healed?.['id.dateTime']).toBe('1119.0700 Z');
    expect(healed?.['ea.dateTime']).toBe('19 November 2026 07.00'); // sumber dipertahankan
  });

  test('wdd/zta.dateTime juga dimigrasi; id.dateTime sudah terisi → null', () => {
    expect(healIamsarLegacyDateTime({ 'wdd.dateTime': '1119 0700' })?.['id.dateTime']).toBe('1119.0700 Z');
    expect(healIamsarLegacyDateTime({ 'zta.dateTime': '1119.0700 Z' })?.['id.dateTime']).toBe('1119.0700 Z');
    expect(healIamsarLegacyDateTime({ 'ea.dateTime': '19 November 2026 07.00', 'id.dateTime': '1119.0800 Z' })).toBeNull();
    expect(healIamsarLegacyDateTime({})).toBeNull();
    expect(healIamsarLegacyDateTime({ 'ea.dateTime': 'teks tidak sah' })).toBeNull();
  });
});
