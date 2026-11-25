/**
 * IDENTITAS HEADER WORKSHEET ASLI IAMSAR (permintaan operator) —
 * worksheet ber-header: ADW K-6/K-7, AWA K-10 dan Effort Allocation L-7/L-8:
 *  1. Registry: 6 kotak header terikat kunci id.* (input dua arah, editable);
 *     lingkaran Search plan A/B/C = decision `id.searchPlan`. ADW memakai
 *     kunci yang SAMA dengan AWA → worksheet terlampir otomatis mengikuti
 *     setiap perubahan data editable worksheet AWA (mirror satu store).
 *  2. Default editable dari seed store: Case number/Datum number "01",
 *     Search plan "A" (teks tergambar + lingkaran A saja).
 *  3. Date: derivasi MMDD Basarnas dari tanggal ter-input worksheet hulu
 *     (Distress Time ASW → Datum Time ASW → kotak date Datum/ADW); id.date
 *     operator/AI menang.
 *  4. Planner's name: seedIamsarIdentityPlanner — isi kotak kosong, ikuti
 *     ganti akun selama nilai masih seed auto, hormati suntingan manual.
 *  5. (L-7) Datum left/right = koordinat G.1/G.2 hasil engine Datum (DMS)
 *     saat kotak kosong; ketikan operator/AI menang (aturan b.2).
 *  6. AI asisten: kunci id.* sah untuk iamsar-awa & iamsar-ea; id.date
 *     format apa pun dari ekstraksi AI dinormalkan bridge ke MMDD Basarnas.
 */
import { describe, expect, test } from 'bun:test';
import { IAMSAR_L7_FORM } from '../src/methods/iamsar/forms/l7';
import { IAMSAR_AWA_FORM, resolveAwaFieldValue } from '../src/methods/iamsar/forms/awa';
import { IAMSAR_ADW_FORM, resolveAdwFieldValue } from '../src/methods/iamsar/forms/adw';
import {
  deriveIamsarHeaderDateMmdd,
  resolveL7FieldValue,
} from '../src/methods/iamsar/forms/lResolvers';
import { deriveIamsarIdentityHeader } from '../src/methods/iamsar/forms/identityHeader';
import { computeOverlayItems } from '../src/methods/iamsar/forms/overlay';
import { formatDmsDisplay } from '../src/methods/iamsar/forms/overlay';
import { computeMarineDatum } from '../src/methods/iamsar/datum';
import { IAMSAR_WS1_DEFAULTS, buildMarineDatumInput } from '../src/lib/sar/iamsarWs1State';
import {
  defaultIamsarFormStore,
  formStoreFromValues,
  resultsWithDatum,
  seedIamsarIdentityPlanner,
  type IamsarFormStore,
} from '../src/lib/sar/iamsarFormState';
import {
  parseIamsarFieldsArgs,
  setIamsarFieldsToolDescription,
} from '../src/lib/ai/tools/iamsarFields';
import { sanitizeIamsarAdwDateTime } from '../src/lib/sar/iamsarAiBridge';

/** Datum golden App. Q (persis fixture Batch 2) untuk derivasi G.1/G.2. */
const GOLDEN_DATUM = computeMarineDatum(
  buildMarineDatumInput(IAMSAR_WS1_DEFAULTS)!,
);

function resolve(id: string, store: IamsarFormStore, results = resultsWithDatum(null)): string {
  const field = IAMSAR_L7_FORM.fields.find((f) => f.id === id)!;
  return resolveL7FieldValue(field, { store, results });
}

function resolveAwa(id: string, store: IamsarFormStore): string {
  const field = IAMSAR_AWA_FORM.fields.find((f) => f.id === id)!;
  return resolveAwaFieldValue(field, { store, results: resultsWithDatum(null) });
}

describe('L-7 header — registry & default editable', () => {
  test('6 kotak header terikat kunci id.* (input dua arah)', () => {
    const headers = IAMSAR_L7_FORM.fields.filter((f) => f.id.startsWith('header-'));
    expect(headers.map((f) => f.id)).toEqual([
      'header-case-title',
      'header-case-number',
      'header-date',
      'header-planner',
      'header-datum-number',
      'header-search-plan',
    ]);
    for (const f of headers) {
      expect(f.kind).toBe('input');
      expect(f.storeKey?.startsWith('id.')).toBe(true);
    }
    const keys = headers.map((f) => f.storeKey);
    expect(keys).toContain('id.caseTitle');
    expect(keys).toContain('id.date');
    expect(keys).toContain('id.planner');
  });

  test('lingkaran Search plan A/B/C = decision id.searchPlan', () => {
    const circles = IAMSAR_L7_FORM.circles ?? [];
    expect(circles.map((c) => c.option)).toEqual(['A', 'B', 'C']);
    for (const c of circles) {
      expect(c.source.kind).toBe('decision');
      if (c.source.kind === 'decision') expect(c.source.storeKey).toBe('id.searchPlan');
    }
  });

  test('seed store: Case number/Datum number "01", Search plan "A"', () => {
    const store = defaultIamsarFormStore();
    expect(store.values['id.caseNumber']).toBe('01');
    expect(store.values['id.datumNumber']).toBe('01');
    expect(store.values['id.searchPlan']).toBe('A');
    expect(resolve('header-case-number', store)).toBe('01');
    expect(resolve('header-datum-number', store)).toBe('01');
    expect(resolve('header-search-plan', store)).toBe('A');
    // tanpa AI/manual → case title & planner & date kosong (jujur)
    expect(resolve('header-case-title', store)).toBe('');
    expect(resolve('header-planner', store)).toBe('');
    expect(resolve('header-date', store)).toBe('');
  });

  test('overlay: default "01"/"01"/"A" tergambar + lingkaran A saja', () => {
    const store = defaultIamsarFormStore();
    const { items } = computeOverlayItems(IAMSAR_L7_FORM, store, resultsWithDatum(null), resolveL7FieldValue);
    const texts = items.filter((it) => it.kind === 'text');
    const byField = new Map(texts.map((it) => [(it as { fieldId: string }).fieldId, (it as { text: string }).text]));
    expect(byField.get('header-case-number')).toBe('01');
    expect(byField.get('header-datum-number')).toBe('01');
    expect(byField.get('header-search-plan')).toBe('A');
    const circles = items
      .filter((it) => it.kind === 'circle')
      .map((it) => (it as { fieldId: string }).fieldId);
    expect(circles).toEqual(['header-plan-A']);
  });

  test('operator mengubah Search plan "B" → lingkaran pindah ke B', () => {
    const store = defaultIamsarFormStore();
    store.values['id.searchPlan'] = 'B';
    const { items } = computeOverlayItems(IAMSAR_L7_FORM, store, resultsWithDatum(null), resolveL7FieldValue);
    const circles = items
      .filter((it) => it.kind === 'circle')
      .map((it) => (it as { fieldId: string }).fieldId);
    expect(circles).toEqual(['header-plan-B']);
  });
});

describe('L-7 header — isian operator/AI menang (aturan b.2)', () => {
  test('Case title dari AI ("PK-TAL Lost Contact") tampil apa adanya', () => {
    const store = defaultIamsarFormStore();
    store.values['id.caseTitle'] = 'PK-TAL Lost Contact';
    expect(resolve('header-case-title', store)).toBe('PK-TAL Lost Contact');
  });

  test('id.date manual menang atas derivasi worksheet hulu', () => {
    const store = defaultIamsarFormStore();
    store.values['asw.distressTime'] = '1118.0656 Z';
    store.values['id.date'] = '1225';
    expect(resolve('header-date', store)).toBe('1225');
  });
});

describe('L-7 header — derivasi Date MMDD Basarnas', () => {
  test('Distress Time ASW "MMDD.HHMM Z" → bagian tanggal MMDD', () => {
    const get = (k: string) => (k === 'asw.distressTime' ? '1118.0656 Z' : '');
    expect(deriveIamsarHeaderDateMmdd(get)).toBe('1118');
  });

  test('urutan: distressTime > datumTime > kotak date Datum > ADW', () => {
    expect(deriveIamsarHeaderDateMmdd((k) => (k === 'asw.datumTime' ? '1210.1400' : ''))).toBe('1210');
    expect(deriveIamsarHeaderDateMmdd((k) => (k === 'datum.A.2-date' ? '0327' : ''))).toBe('0327');
    expect(deriveIamsarHeaderDateMmdd((k) => (k === 'datum.B.1-date' ? '0328' : ''))).toBe('0328');
    expect(deriveIamsarHeaderDateMmdd((k) => (k === 'adw.A.1-date' ? '0412' : ''))).toBe('0412');
    expect(deriveIamsarHeaderDateMmdd((k) => (k === 'adw.C.2-date' ? '0413' : ''))).toBe('0413');
  });

  test('MMDD tidak sah / tanpa sumber → null (tanpa nilai rekaan)', () => {
    expect(deriveIamsarHeaderDateMmdd(() => '9913')).toBeNull();
    expect(deriveIamsarHeaderDateMmdd(() => '')).toBeNull();
    expect(deriveIamsarHeaderDateMmdd((k) => (k === 'adw.A.1-date' ? '17 Nov 2026' : ''))).toBeNull();
  });

  test('resolver header-date memakai derivasi hanya bila id.date kosong', () => {
    const store = defaultIamsarFormStore();
    store.values['asw.distressTime'] = '1118.0656 Z';
    expect(resolve('header-date', store)).toBe('1118');
  });
});

describe('Planner name — seed nama akun login', () => {
  test('kotak kosong → isi nama akun + catat pelacak auto', () => {
    const store = defaultIamsarFormStore();
    const next = seedIamsarIdentityPlanner(store, 'Kapten PSW');
    expect(next).not.toBeNull();
    expect(next!.values['id.planner']).toBe('Kapten PSW');
    expect(next!.values['id.plannerAuto']).toBe('Kapten PSW');
    expect(resolve('header-planner', next!)).toBe('Kapten PSW');
  });

  test('nilai masih seed auto → ikuti ganti akun', () => {
    let store = defaultIamsarFormStore();
    store = seedIamsarIdentityPlanner(store, 'akun-lama')!;
    const next = seedIamsarIdentityPlanner(store, 'akun-baru');
    expect(next!.values['id.planner']).toBe('akun-baru');
  });

  test('suntingan manual operator dihormati (tidak ditimpa ganti akun)', () => {
    let store = defaultIamsarFormStore();
    store = seedIamsarIdentityPlanner(store, 'akun-lama')!;
    store.values['id.planner'] = 'Ketik Manual';
    expect(seedIamsarIdentityPlanner(store, 'akun-baru')).toBeNull();
    expect(store.values['id.planner']).toBe('Ketik Manual');
  });

  test('tanpa perubahan (planner sama / akun kosong) → null', () => {
    let store = defaultIamsarFormStore();
    store = seedIamsarIdentityPlanner(store, 'akun-a')!;
    expect(seedIamsarIdentityPlanner(store, 'akun-a')).toBeNull();
    expect(seedIamsarIdentityPlanner(store, '  ')).toBeNull();
  });
});

describe('Datum left/right — otomatis G.1/G.2 worksheet Datum', () => {
  test('kotak kosong → DMS G.1/G.2 hasil engine Datum', () => {
    const store = defaultIamsarFormStore();
    const results = resultsWithDatum(GOLDEN_DATUM);
    expect(resolve('datum-left-lat', store, results)).toBe(
      formatDmsDisplay(GOLDEN_DATUM.datumLeft.lat, 'lat').text,
    );
    expect(resolve('datum-left-lng', store, results)).toBe(
      formatDmsDisplay(GOLDEN_DATUM.datumLeft.lng, 'lng').text,
    );
    expect(resolve('datum-right-lat', store, results)).toBe(
      formatDmsDisplay(GOLDEN_DATUM.datumRight.lat, 'lat').text,
    );
    expect(resolve('datum-right-lng', store, results)).toBe(
      formatDmsDisplay(GOLDEN_DATUM.datumRight.lng, 'lng').text,
    );
  });

  test('tanpa hasil Datum → kotak tetap kosong (tanpa rekaan)', () => {
    const store = defaultIamsarFormStore();
    expect(resolve('datum-left-lat', store, resultsWithDatum(null))).toBe('');
    expect(resolve('datum-right-lng', store, resultsWithDatum(null))).toBe('');
  });

  test('ketikan operator/AI pada ea.leftLat menang atas G.1', () => {
    const store = formStoreFromValues({ 'ea.leftLat': "06° 30' 50\" S" });
    const results = resultsWithDatum(GOLDEN_DATUM);
    expect(resolve('datum-left-lat', store, results)).toBe("06° 30' 50\" S");
  });

  test('overlay: G.1/G.2 tergambar sebagai item derived (layar = ekspor)', () => {
    const store = defaultIamsarFormStore();
    const { items } = computeOverlayItems(
      IAMSAR_L7_FORM,
      store,
      resultsWithDatum(GOLDEN_DATUM),
      resolveL7FieldValue,
    );
    const texts = items.filter((it) => it.kind === 'text');
    const byField = new Map(texts.map((it) => [(it as { fieldId: string }).fieldId, it]));
    for (const id of ['datum-left-lat', 'datum-left-lng', 'datum-right-lat', 'datum-right-lng']) {
      const it = byField.get(id);
      expect(it).toBeDefined();
      expect((it as { role: string }).role).toBe('derived');
    }
  });
});

describe('AI asisten — kunci identitas sah & normalisasi tanggal', () => {
  test('set_iamsar_fields menerima id.* untuk iamsar-ea', () => {
    const r = parseIamsarFieldsArgs({
      formId: 'iamsar-ea',
      values: {
        'id.caseTitle': 'PK-TAL Lost Contact',
        'id.date': '18 November 2026',
        'id.caseNumber': '01',
        'id.datumNumber': '02',
        'id.planner': 'Kapten PSW',
        'id.searchPlan': 'A',
      },
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.applied.values['id.caseTitle']).toBe('PK-TAL Lost Contact');
      expect(r.applied.values['id.searchPlan']).toBe('A');
    }
  });

  test('set_iamsar_fields menerima id.* untuk iamsar-awa (header K-10)', () => {
    const r = parseIamsarFieldsArgs({
      formId: 'iamsar-awa',
      values: { 'id.caseTitle': 'PK-TAL Lost Contact', 'id.searchPlan': 'A' },
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.applied.values['id.caseTitle']).toBe('PK-TAL Lost Contact');
  });

  test('kunci id.* tidak sah ditolak', () => {
    const r = parseIamsarFieldsArgs({ formId: 'iamsar-ea', values: { 'id.ngawur': 'x' } });
    expect(r.ok).toBe(false);
  });

  test('deskripsi tool memuat panduan identitas header (awa & ea)', () => {
    const desc = setIamsarFieldsToolDescription();
    expect(desc).toContain('id.caseTitle');
    expect(desc).toContain('PK-TAL Lost Contact');
    expect(desc).toContain('iamsar-ea: ');
    expect(desc).toContain('iamsar-awa & iamsar-ea');
    expect(desc).toContain('id.searchPlan');
  });

  test('bridge menormalkan id.date format apa pun → MMDD Basarnas', () => {
    expect(sanitizeIamsarAdwDateTime({ 'id.date': '18 November 2026' })['id.date']).toBe('1118');
    expect(sanitizeIamsarAdwDateTime({ 'id.date': '2026-11-18' })['id.date']).toBe('1118');
    // sudah MMDD → idempoten
    expect(sanitizeIamsarAdwDateTime({ 'id.date': '1118' })['id.date']).toBe('1118');
    // tanggal berslash ambigu tidak ditebak — diteruskan apa adanya
    expect(sanitizeIamsarAdwDateTime({ 'id.date': '05/06/2026' })['id.date']).toBe('05/06/2026');
  });
});

// ============================================================================
// AWA K-10 — header identitas (permintaan operator, pola sama dengan L-7)
// ============================================================================

describe('AWA K-10 header — registry & default editable', () => {
  test('6 kotak header terikat kunci id.* (input dua arah)', () => {
    const headers = IAMSAR_AWA_FORM.fields.filter((f) => f.id.startsWith('header-'));
    expect(headers.map((f) => f.id)).toEqual([
      'header-case-title',
      'header-case-number',
      'header-date',
      'header-planner',
      'header-datum-number',
      'header-search-plan',
    ]);
    for (const f of headers) {
      expect(f.kind).toBe('input');
      expect(f.storeKey?.startsWith('id.')).toBe(true);
    }
    expect(headers.map((f) => f.storeKey)).toEqual([
      'id.caseTitle',
      'id.caseNumber',
      'id.date',
      'id.planner',
      'id.datumNumber',
      'id.searchPlan',
    ]);
  });

  test('lingkaran Search plan A/B/C = decision id.searchPlan', () => {
    const circles = IAMSAR_AWA_FORM.circles ?? [];
    expect(circles.map((c) => c.option)).toEqual(['A', 'B', 'C']);
    for (const c of circles) {
      expect(c.source.kind).toBe('decision');
      if (c.source.kind === 'decision') expect(c.source.storeKey).toBe('id.searchPlan');
    }
  });

  test('default "01"/"01"/"A" tampil; baris A.1 tetap kosong tanpa rekaan', () => {
    const store = defaultIamsarFormStore();
    expect(resolveAwa('header-case-number', store)).toBe('01');
    expect(resolveAwa('header-datum-number', store)).toBe('01');
    expect(resolveAwa('header-search-plan', store)).toBe('A');
    expect(resolveAwa('header-case-title', store)).toBe('');
    expect(resolveAwa('header-planner', store)).toBe('');
    expect(resolveAwa('header-date', store)).toBe('');
    // baris observasi TIDAK terpengaruh derivasi header
    expect(resolveAwa('A.1-r1-dir', store)).toBe('');
    expect(resolveAwa('A.1-r2-spd', store)).toBe('');
  });

  test('overlay: teks default + lingkaran A saja (halaman K-10)', () => {
    const store = defaultIamsarFormStore();
    const { items } = computeOverlayItems(IAMSAR_AWA_FORM, store, resultsWithDatum(null), resolveAwaFieldValue);
    const byField = new Map(
      items.filter((it) => it.kind === 'text').map((it) => [(it as { fieldId: string }).fieldId, (it as { text: string }).text]),
    );
    expect(byField.get('header-case-number')).toBe('01');
    expect(byField.get('header-datum-number')).toBe('01');
    expect(byField.get('header-search-plan')).toBe('A');
    const circles = items
      .filter((it) => it.kind === 'circle')
      .map((it) => (it as { fieldId: string }).fieldId);
    expect(circles).toEqual(['header-plan-A']);
  });
});

describe('AWA K-10 header — isian operator/AI & derivasi Date', () => {
  test('Case title AI + manual wins di semua kotak header', () => {
    const store = defaultIamsarFormStore();
    store.values['id.caseTitle'] = 'PK-TAL Lost Contact';
    store.values['id.date'] = '1225';
    store.values['id.planner'] = 'Kapten PSW';
    expect(resolveAwa('header-case-title', store)).toBe('PK-TAL Lost Contact');
    expect(resolveAwa('header-date', store)).toBe('1225');
    expect(resolveAwa('header-planner', store)).toBe('Kapten PSW');
  });

  test('Date kosong → derivasi MMDD dari Distress Time ASW', () => {
    const store = defaultIamsarFormStore();
    store.values['asw.distressTime'] = '1118.0656 Z';
    expect(resolveAwa('header-date', store)).toBe('1118');
  });

  test('Search plan "B" → lingkaran pindah ke B (halaman K-10)', () => {
    const store = defaultIamsarFormStore();
    store.values['id.searchPlan'] = 'B';
    const { items } = computeOverlayItems(IAMSAR_AWA_FORM, store, resultsWithDatum(null), resolveAwaFieldValue);
    const circles = items
      .filter((it) => it.kind === 'circle')
      .map((it) => (it as { fieldId: string }).fieldId);
    expect(circles).toEqual(['header-plan-B']);
  });

  test('deriveIamsarIdentityHeader — sumber tunggal kedua form', () => {
    const get = (k: string) => (k === 'asw.datumTime' ? '1210.1400' : '');
    expect(deriveIamsarIdentityHeader('header-date', get)).toBe('1210');
    expect(deriveIamsarIdentityHeader('header-case-number', get)).toBe('01');
    expect(deriveIamsarIdentityHeader('header-datum-number', get)).toBe('01');
    expect(deriveIamsarIdentityHeader('header-search-plan', get)).toBe('A');
    expect(deriveIamsarIdentityHeader('A.1-r1-dir', get)).toBe('');
  });
});

// ============================================================================
// ADW K-6/K-7 — header identitas SAMAKAN worksheet AWA (permintaan operator):
// kunci store `id.*` yang sama dengan K-10, jadi setiap perubahan data
// editable di worksheet AWA otomatis mengikuti di worksheet terlampir ini.
// ============================================================================

function resolveAdw(id: string, store: IamsarFormStore): string {
  const field = IAMSAR_ADW_FORM.fields.find((f) => f.id === id)!;
  return resolveAdwFieldValue(field, { store, results: resultsWithDatum(null) });
}

describe('ADW K-6 header — registry terikat kunci yang SAMA dengan worksheet AWA', () => {
  test('6 kotak header = input dua arah dengan storeKey identik AWA K-10', () => {
    const headers = IAMSAR_ADW_FORM.fields.filter((f) => f.id.startsWith('header-'));
    expect(headers.map((f) => f.id)).toEqual([
      'header-case-title',
      'header-case-number',
      'header-date',
      'header-planner',
      'header-datum-number',
      'header-search-plan',
    ]);
    for (const f of headers) {
      expect(f.kind).toBe('input');
      expect(f.storeKey?.startsWith('id.')).toBe(true);
    }
    // KONTRAK "samakan worksheet AWA": pemetaan header → kunci store HARUS
    // identik dengan AWA K-10 (satu sumber kebenaran — suntingan AWA otomatis
    // tampil di ADW dan sebaliknya).
    const awaKeys = IAMSAR_AWA_FORM.fields
      .filter((f) => f.id.startsWith('header-'))
      .map((f) => f.storeKey);
    const adwKeys = headers.map((f) => f.storeKey);
    expect(adwKeys).toEqual(awaKeys);
    expect(adwKeys).toEqual([
      'id.caseTitle',
      'id.caseNumber',
      'id.date',
      'id.planner',
      'id.datumNumber',
      'id.searchPlan',
    ]);
  });

  test('lingkaran Search plan A/B/C = decision id.searchPlan (halaman K-6)', () => {
    const circles = (IAMSAR_ADW_FORM.circles ?? []).filter((c) => c.id.startsWith('header-plan-'));
    expect(circles.map((c) => c.option)).toEqual(['A', 'B', 'C']);
    for (const c of circles) {
      expect(c.source.kind).toBe('decision');
      if (c.source.kind === 'decision') expect(c.source.storeKey).toBe('id.searchPlan');
    }
  });

  test('default editable "01"/"01"/"A" tampil; part B/C tetap kosong tanpa rekaan', () => {
    const store = defaultIamsarFormStore();
    expect(resolveAdw('header-case-number', store)).toBe('01');
    expect(resolveAdw('header-datum-number', store)).toBe('01');
    expect(resolveAdw('header-search-plan', store)).toBe('A');
    expect(resolveAdw('header-case-title', store)).toBe('');
    expect(resolveAdw('header-planner', store)).toBe('');
    expect(resolveAdw('header-date', store)).toBe('');
    // baris hitungan part B/C TIDAK terpengaruh derivasi header
    expect(resolveAdw('A.1-time', store)).toBe('');
    expect(resolveAdw('A.2-lat', store)).toBe('');
    expect(resolveAdw('C.4', store)).toBe('');
  });

  test('overlay: default + lingkaran A tergambar di halaman K-6 (layar = ekspor)', () => {
    const store = defaultIamsarFormStore();
    const { items } = computeOverlayItems(IAMSAR_ADW_FORM, store, resultsWithDatum(null), resolveAdwFieldValue);
    const byField = new Map(
      items.filter((it) => it.kind === 'text').map((it) => [(it as { fieldId: string }).fieldId, (it as { text: string }).text]),
    );
    expect(byField.get('header-case-number')).toBe('01');
    expect(byField.get('header-datum-number')).toBe('01');
    expect(byField.get('header-search-plan')).toBe('A');
    const circles = items
      .filter((it) => it.kind === 'circle')
      .map((it) => (it as { fieldId: string }).fieldId);
    expect(circles).toEqual(['header-plan-A']);
  });
});

describe('ADW K-6 header — mirror otomatis dari worksheet AWA', () => {
  test('isian AWA (kunci id.*) tampil identik di ADW — satu store', () => {
    const store = defaultIamsarFormStore();
    store.values['id.caseTitle'] = 'PK-TAL Lost Contact';
    store.values['id.date'] = '1118';
    store.values['id.planner'] = 'Kapten PSW';
    store.values['id.caseNumber'] = '07';
    store.values['id.datumNumber'] = '03';
    store.values['id.searchPlan'] = 'B';
    for (const id of ['header-case-title', 'header-case-number', 'header-date', 'header-planner', 'header-datum-number', 'header-search-plan']) {
      expect(resolveAdw(id, store)).toBe(resolveAwa(id, store));
    }
    expect(resolveAdw('header-case-title', store)).toBe('PK-TAL Lost Contact');
    expect(resolveAdw('header-date', store)).toBe('1118');
    expect(resolveAdw('header-planner', store)).toBe('Kapten PSW');
    expect(resolveAdw('header-case-number', store)).toBe('07');
    expect(resolveAdw('header-datum-number', store)).toBe('03');
  });

  test('Search plan "B" di AWA → lingkaran pindah ke B di ADW (halaman K-6)', () => {
    const store = defaultIamsarFormStore();
    store.values['id.searchPlan'] = 'B';
    const { items } = computeOverlayItems(IAMSAR_ADW_FORM, store, resultsWithDatum(null), resolveAdwFieldValue);
    const circles = items
      .filter((it) => it.kind === 'circle')
      .map((it) => (it as { fieldId: string }).fieldId);
    expect(circles).toEqual(['header-plan-B']);
  });

  test('Date kosong → derivasi sumber yang sama dengan AWA (Distress Time ASW)', () => {
    const store = defaultIamsarFormStore();
    store.values['asw.distressTime'] = '1118.0656 Z';
    expect(resolveAdw('header-date', store)).toBe('1118');
    expect(resolveAdw('header-date', store)).toBe(resolveAwa('header-date', store));
  });

  test('planner seed nama akun login tampil di kedua worksheet', () => {
    let store = defaultIamsarFormStore();
    store = seedIamsarIdentityPlanner(store, 'Kapten PSW')!;
    expect(resolveAdw('header-planner', store)).toBe('Kapten PSW');
    expect(resolveAwa('header-planner', store)).toBe('Kapten PSW');
  });
});
