/**
 * SEARCH OBJECT HEADER WORKSHEET TERLAMPIR IAMSAR (permintaan operator) —
 * kotak "Search object" header diisi dari analisis AI asisten DENGAN
 * KONFIRMASI PILIHAN OBJEK di kolom chat (pola kartu profil AusSAR):
 *  1. Registry: kunci bersama `id.searchObject` (input dua arah, editable)
 *     dipakai SEMUA worksheet yang halaman aslinya punya garis "Search
 *     object": K-13 Datum (hlm 355), ADW K-6/K-7 (348), LW K-28 (370),
 *     L-1 (387), L-4 (390), L-7 (393), L-18 (404), M-1 (419), M-4 (422).
 *     Halaman tanpa garis Search object di template asli (AWA K-10, ASW
 *     K-19, TWC K-22, WC K-26, K-31, …) TIDAK diberi kotak hantu.
 *  2. Kunci identitas lama per form (adw.object/wdd.object/ea.object/
 *     zta.object/eg.object) DIHAPUS — satu store, worksheet terlampir
 *     otomatis mengikuti nilai yang dikonfirmasi operator.
 *  3. Tanpa derivasi rekaan: kotak kosong tetap kosong sampai operator
 *     mengonfirmasi pilihan (kartu chat) atau mengetik manual.
 *  4. K-13: 7 kotak header id.* + lingkaran Search plan A/B/C = decision
 *     id.searchPlan (default "A" — seed store) — tidak lagi "menunggu
 *     store v2"; resolver M-1/M-4 (h-date) ikut derivasi identityHeader.
 *  5. AI asisten: set_iamsar_fields menerima id.searchObject; nilai di-
 *     TAHAN sebagai usulan kartu konfirmasi (splitIamsarSearchObjectProposal)
 *     dan baru diterapkan setelah operator memilih.
 */
import { describe, expect, test } from 'bun:test';
import { IAMSAR_FORM_REGISTRY } from '../src/methods/iamsar/forms/registry';
import { IAMSAR_K13_FORM, resolveK13FieldValue } from '../src/methods/iamsar/forms/k13';
import {  resolveLwFieldValue } from '../src/methods/iamsar/forms/lw';
import {
  IAMSAR_MPM_LINE_FORM,
  IAMSAR_MPM_POINT_FORM,
} from '../src/methods/iamsar/forms/mpm';
import { resolveMpmFieldValue } from '../src/methods/iamsar/forms/mpmResolvers';
import {
  basarnasTodayMmdd,
  deriveIamsarIdentityHeader,
} from '../src/methods/iamsar/forms/identityHeader';
import { computeOverlayItems } from '../src/methods/iamsar/forms/overlay';
import {
  defaultIamsarFormStore,
  formStoreFromValues,
  resultsWithDatum,
  type IamsarFormStore,
} from '../src/lib/sar/iamsarFormState';
import {
  IAMSAR_SEARCH_OBJECT_KEY,
  parseIamsarFieldsArgs,
  setIamsarFieldsToolDescription,
  splitIamsarSearchObjectProposal,
  IAMSAR_FORCED_RETRY_INSTRUCTION,
} from '../src/lib/ai/tools/iamsarFields';

/** Form yang halaman aslinya PUNYA garis isian "Search object" (kalibrasi
 *  scripts/k13_header_calib.py — label "Search object" tercetak di hlm tsb). */
const FORMS_WITH_OBJECT_LINE = [
  'iamsar-k13-datum',
  'iamsar-adw',
  'iamsar-lw',
  'iamsar-zta',
  'iamsar-wdd',
  'iamsar-ea',
  'iamsar-ea-gen',
  'iamsar-mpm-point',
  'iamsar-mpm-line',
] as const;

const LEGACY_OBJECT_KEYS = [
  'adw.object',
  'wdd.object',
  'ea.object',
  'zta.object',
  'eg.object',
] as const;

function fieldOf(formId: string, fieldId: string) {
  const entry = IAMSAR_FORM_REGISTRY[formId];
  expect(entry).toBeDefined();
  return entry.def.fields.find((f) => f.id === fieldId);
}

describe('Search object — kunci bersama id.searchObject (registry)', () => {
  test('SEMUA worksheet ber-garis Search object terikat id.searchObject (input)', () => {
    for (const formId of FORMS_WITH_OBJECT_LINE) {
      const entry = IAMSAR_FORM_REGISTRY[formId];
      expect(entry).toBeDefined();
      const field = entry.def.fields.find((f) => f.storeKey === 'id.searchObject');
      expect(field).toBeDefined();
      expect(field?.kind).toBe('input');
    }
  });

  test('Halaman asli TANPA garis Search object tidak diberi kotak hantu', () => {
    // Continuation sheet L-1 (addendum §1 — 'iamsar-zta-s2'..'s6') = halaman
    // asli 387 yang SAMA dengan 'iamsar-zta' (PUNYA garis Search object) —
    // dikecualikan dari daftar "tanpa garis".
    const continuationSheets = Object.keys(IAMSAR_FORM_REGISTRY).filter((id) =>
      /^iamsar-zta-s\d+$/.test(id),
    );
    expect(continuationSheets.length).toBeGreaterThan(0);
    const withoutLine = Object.entries(IAMSAR_FORM_REGISTRY)
      .filter(
        ([formId]) =>
          !(FORMS_WITH_OBJECT_LINE as readonly string[]).includes(formId) &&
          !continuationSheets.includes(formId),
      )
      .map(([formId]) => formId);
    for (const formId of withoutLine) {
      const field = IAMSAR_FORM_REGISTRY[formId].def.fields.find(
        (f) => f.storeKey === 'id.searchObject',
      );
      expect(field).toBeUndefined();
    }
    // Continuation sheet memang mewarisi garis Search object halaman asli.
    for (const formId of continuationSheets) {
      expect(
        IAMSAR_FORM_REGISTRY[formId].def.fields.find((f) => f.storeKey === 'id.searchObject'),
      ).toBeDefined();
    }
    // Contoh konkret — K-10/K-19/K-22/K-26/K-31.
    for (const formId of ['iamsar-awa', 'iamsar-asw', 'iamsar-twc', 'iamsar-wc', 'iamsar-total-e']) {
      expect(
        IAMSAR_FORM_REGISTRY[formId].def.fields.find((f) => f.storeKey === 'id.searchObject'),
      ).toBeUndefined();
    }
  });

  test('Kunci identitas lama per form DIHAPUS (mirror satu store)', () => {
    for (const [, entry] of Object.entries(IAMSAR_FORM_REGISTRY)) {
      for (const legacy of LEGACY_OBJECT_KEYS) {
        expect(entry.def.fields.find((f) => f.storeKey === legacy)).toBeUndefined();
      }
    }
  });

  test('Tanpa derivasi rekaan — kotak kosong tetap kosong', () => {
    expect(deriveIamsarIdentityHeader('header-search-object', () => '')).toBe('');
    const store = defaultIamsarFormStore();
    const k13Field = fieldOf('iamsar-k13-datum', 'header-search-object')!;
    expect(resolveK13FieldValue(k13Field, { store, results: resultsWithDatum(null) })).toBe('');
    const adwField = fieldOf('iamsar-adw', 'search-object')!;
    expect(resolveAdw(adwField, store)).toBe('');
  });

  test('Isian operator/kartu konfirmasi tampil apa adanya (aturan b.2)', () => {
    const store = defaultIamsarFormStore();
    store.values['id.searchObject'] = 'PK-TAL B737-500';
    for (const formId of FORMS_WITH_OBJECT_LINE) {
      const field = IAMSAR_FORM_REGISTRY[formId].def.fields.find(
        (f) => f.storeKey === 'id.searchObject',
      )!;
      const resolved = resolveGeneric(formId, field, store);
      expect(resolved).toBe('PK-TAL B737-500');
    }
  });
});

// ---------------------------------------------------------------------------
// K-13 Datum — 7 kotak header + lingkaran Search plan
// ---------------------------------------------------------------------------

describe('K-13 Datum — header worksheet terlampir (hlm 355)', () => {
  test('7 kotak header terikat kunci id.* di halaman 355', () => {
    const expected: Array<[string, string, number]> = [
      ['header-case-title', 'id.caseTitle', 355],
      ['header-case-number', 'id.caseNumber', 355],
      ['header-date', 'id.date', 355],
      ['header-planner', 'id.planner', 355],
      ['header-datum-number', 'id.datumNumber', 355],
      ['header-search-plan', 'id.searchPlan', 355],
      ['header-search-object', 'id.searchObject', 355],
    ];
    for (const [fieldId, storeKey, page] of expected) {
      const field = IAMSAR_K13_FORM.fields.find((f) => f.id === fieldId);
      expect(field).toBeDefined();
      expect(field?.kind).toBe('input');
      expect(field?.storeKey).toBe(storeKey);
      expect(field?.page).toBe(page);
    }
  });

  test('Default editable: "01"/"01"/"A", Date = tanggal saat input; tanpa rekaan lain', () => {
    const store = defaultIamsarFormStore();
    const resolve = (id: string): string => {
      const field = IAMSAR_K13_FORM.fields.find((f) => f.id === id)!;
      return resolveK13FieldValue(field, { store, results: resultsWithDatum(null) });
    };
    expect(resolve('header-case-number')).toBe('01');
    expect(resolve('header-datum-number')).toBe('01');
    expect(resolve('header-search-plan')).toBe('A');
    expect(resolve('header-date')).toBe(basarnasTodayMmdd());
    expect(resolve('header-case-title')).toBe('');
    expect(resolve('header-planner')).toBe('');
    expect(resolve('header-search-object')).toBe('');
  });

  test('id.date operator/AI menang atas tanggal saat input (aturan b.2)', () => {
    const store = defaultIamsarFormStore();
    store.values['id.date'] = '1121';
    const field = IAMSAR_K13_FORM.fields.find((f) => f.id === 'header-date')!;
    expect(resolveK13FieldValue(field, { store, results: resultsWithDatum(null) })).toBe('1121');
  });

  test('Derivasi lama K-13 tetap: A.2/B.1 date dari Distress Time ASW', () => {
    const store = defaultIamsarFormStore();
    store.values['asw.distressTime'] = '1118.0656 Z';
    const field = IAMSAR_K13_FORM.fields.find((f) => f.id === 'A.2-date')!;
    expect(resolveK13FieldValue(field, { store, results: resultsWithDatum(null) })).toBe('1118');
  });

  test('Lingkaran Search plan A/B/C = decision id.searchPlan (default A tergambar)', () => {
    for (const c of IAMSAR_K13_FORM.circles.filter((c) => c.id.startsWith('header-plan-'))) {
      expect(c.source.kind).toBe('decision');
      if (c.source.kind === 'decision') expect(c.source.storeKey).toBe('id.searchPlan');
      expect(c.page).toBe(355);
    }
    // A.1 Type of position — decision dt.a1 dengan default "LKP" seed store
    // (permintaan operator: LKP terlingkar secara default, editable).
    for (const c of IAMSAR_K13_FORM.circles.filter((c) => c.id.startsWith('A.1-'))) {
      expect(c.source.kind).toBe('decision');
      if (c.source.kind === 'decision') expect(c.source.storeKey).toBe('dt.a1');
    }
    // Kasus diekstraksi (pristine false): lingkaran mengikuti DERIVASI "A"
    // walau store belum mengisi id.searchPlan (fallback lingkaran); A.1
    // default seed "LKP" ikut tergambar.
    const store = { ...defaultIamsarFormStore(), pristine: false };
    const { items } = computeOverlayItems(
      IAMSAR_K13_FORM,
      store,
      resultsWithDatum(null),
      resolveK13FieldValue,
    );
    const circles = items
      .filter((it) => it.kind === 'circle')
      .map((it) => (it as { fieldId: string }).fieldId);
    expect(circles).toEqual(['A.1-LKP', 'header-plan-A']);
  });

  test('Overlay: Search object dikonfirmasi → teks tergambar di hlm 355 (layar = ekspor)', () => {
    const store = defaultIamsarFormStore();
    store.values['id.searchObject'] = 'Person in water (PIW)';
    const { items } = computeOverlayItems(
      IAMSAR_K13_FORM,
      store,
      resultsWithDatum(null),
      resolveK13FieldValue,
    );
    const objText = items.find(
      (it) => it.kind === 'text' && (it as { fieldId: string }).fieldId === 'header-search-object',
    ) as { text: string } | undefined;
    expect(objText?.text).toBe('Person in water (PIW)');
  });
});

// ---------------------------------------------------------------------------
// M-1/M-4 — header identitas ikat kunci bersama + derivasi h-date
// ---------------------------------------------------------------------------

describe('MPM M-1/M-4 — header identitas kunci id.*', () => {
  test('h-case/h-planner/h-date/h-so terikat id.* bersama (input)', () => {
    for (const form of [IAMSAR_MPM_POINT_FORM, IAMSAR_MPM_LINE_FORM]) {
      const byId = new Map(form.fields.map((f) => [f.id, f]));
      expect(byId.get('h-case')?.storeKey).toBe('id.caseTitle');
      expect(byId.get('h-planner')?.storeKey).toBe('id.planner');
      expect(byId.get('h-date')?.storeKey).toBe('id.date');
      expect(byId.get('h-so')?.storeKey).toBe('id.searchObject');
      for (const id of ['h-case', 'h-planner', 'h-date', 'h-so']) {
        expect(byId.get(id)?.kind).toBe('input');
      }
    }
  });

  test('h-date kosong → derivasi identityHeader (tanggal saat input / kasus)', () => {
    const empty = formStoreFromValues({});
    const field = IAMSAR_MPM_POINT_FORM.fields.find((f) => f.id === 'h-date')!;
    expect(resolveMpmFieldValue(field, { store: empty, results: resultsWithDatum(null) })).toBe(
      basarnasTodayMmdd(),
    );
    const filled = formStoreFromValues({ 'id.date': '0307' });
    expect(resolveMpmFieldValue(field, { store: filled, results: resultsWithDatum(null) })).toBe('0307');
  });

  test('h-so manual/kartu konfirmasi menang', () => {
    const store = formStoreFromValues({ 'id.searchObject': 'Life raft 25 orang' });
    const field = IAMSAR_MPM_LINE_FORM.fields.find((f) => f.id === 'h-so')!;
    expect(resolveMpmFieldValue(field, { store, results: resultsWithDatum(null) })).toBe(
      'Life raft 25 orang',
    );
  });
});

// ---------------------------------------------------------------------------
// AI asisten — id.searchObject sah & ditahan sebagai usulan kartu konfirmasi
// ---------------------------------------------------------------------------

describe('AI asisten — Search object via kartu konfirmasi kolom chat', () => {
  test('set_iamsar_fields menerima id.searchObject pada form ber-header', () => {
    const parsed = parseIamsarFieldsArgs({
      formId: 'iamsar-adw',
      values: { 'id.searchObject': 'PK-TAL B737-500 + 3 PIW' },
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.applied.values['id.searchObject']).toBe('PK-TAL B737-500 + 3 PIW');
    // Kunci bersama sah untuk FORM MANA PUN — instruksi AI "cukup sekali pada
    // salah satu panggilan" tidak boleh menolak seluruh panggilan form yang
    // halaman aslinya tanpa garis Search object (nilai ditahan client sebagai
    // usulan kartu konfirmasi — splitIamsarSearchObjectProposal).
    const shared = parseIamsarFieldsArgs({
      formId: 'iamsar-total-e',
      values: { 'id.searchObject': 'Aircraft wreck' },
    });
    expect(shared.ok).toBe(true);
    // Kunci lain yang benar-benar tidak terdaftar tetap ditolak.
    const rejected = parseIamsarFieldsArgs({
      formId: 'iamsar-total-e',
      values: { 'totalE.object': 'x' },
    });
    expect(rejected.ok).toBe(false);
  });

  test('splitIamsarSearchObjectProposal — nilai ditahan, sisa siap apply', () => {
    const { values, proposal } = splitIamsarSearchObjectProposal({
      'id.caseTitle': 'PK-TAL Lost Contact',
      [IAMSAR_SEARCH_OBJECT_KEY]: 'Aircraft wreck / debris',
      'adw.A.1-date': '1121',
    });
    expect(proposal).toBe('Aircraft wreck / debris');
    expect(values['id.searchObject']).toBeUndefined();
    expect(values['id.caseTitle']).toBe('PK-TAL Lost Contact');
    expect(values['adw.A.1-date']).toBe('1121');
    const none = splitIamsarSearchObjectProposal({ 'asw.distressTime': '1118.0656 Z' });
    expect(none.proposal).toBeNull();
    expect(none.values['asw.distressTime']).toBe('1118.0656 Z');
  });

  test('Deskripsi tool + instruksi paksa memuat panduan id.searchObject', () => {
    const description = setIamsarFieldsToolDescription();
    expect(description).toContain('id.searchObject');
    expect(description).toContain('KONFIRMASI');
    expect(IAMSAR_FORCED_RETRY_INSTRUCTION).toContain('id.searchObject');
  });
});

// ---------------------------------------------------------------------------
// Helper resolver generik lintas form
// ---------------------------------------------------------------------------

function resolveGeneric(formId: string, field: { id: string; kind: string; storeKey?: string }, store: IamsarFormStore): string {
  const entry = IAMSAR_FORM_REGISTRY[formId];
  const typed = field as { id: string };
  const def = entry.def.fields.find((f) => f.id === typed.id)!;
  const ctx = { store, results: resultsWithDatum(null) };
  switch (formId) {
    case 'iamsar-k13-datum':
      return resolveK13FieldValue(def, ctx);
    case 'iamsar-lw':
      return resolveLwFieldValue(def, ctx);
    case 'iamsar-mpm-point':
    case 'iamsar-mpm-line':
      return resolveMpmFieldValue(def, ctx);
    default: {
      // Form K/L lain (adw/zta/wdd/ea/eg) — resolver registry.
      const resolve = (entry as { resolve: (f: unknown, ctx: unknown) => string }).resolve;
      return resolve(def, ctx);
    }
  }
}

function resolveAdw(field: { id: string }, store: IamsarFormStore): string {
  const entry = IAMSAR_FORM_REGISTRY['iamsar-adw'];
  const def = entry.def.fields.find((f) => f.id === field.id)!;
  return (entry as { resolve: (f: unknown, ctx: unknown) => string }).resolve(def, {
    store,
    results: resultsWithDatum(null),
  });
}

// ---------------------------------------------------------------------------
// JARING PENYELAMAT KARTU SEARCH OBJECT (bug "kartu tidak muncul"):
// sintesis deterministik (buildIamsarCasePlan) kini mengusulkan identitas
// header — id.searchObject/id.caseTitle — dari teks soal, diinjeksikan ke
// panggilan set_iamsar_fields oleh route (injectIamsarIdentityIntoCalls) bila
// model tidak mengirimnya; client menahan id.searchObject sebagai kartu
// konfirmasi (splitIamsarSearchObjectProposal). Model SELALU menang bila
// mengirim kuncinya sendiri.
// ---------------------------------------------------------------------------
import { describe as describeIdentity, expect as expectIdentity, test as testIdentity } from 'bun:test';
import {
  buildIamsarCasePlan,
  deriveIamsarCaseTitle,
  deriveIamsarSearchObject,
  injectIamsarIdentityIntoCalls,
} from '../src/lib/ai/iamsarCasePlan';
import { extractCaseFacts } from '../src/lib/ai/caseTextEnrich';

describeIdentity('usulan identitas header dari sintesis deterministik', () => {
  const PK_TAL_SOAL = [
    'Pada tanggal 18 November 2026 pukul 13.50 WIB, JATSC menerima panggilan MAYDAY',
    'dari pesawat PK-TAL (B737-500) pada ketinggian FL200. Pesawat diindikasikan',
    'ditching di perairan Banten. Perlengkapan: 1 life raft kapasitas 6 orang.',
    'Tiga orang penumpang jatuh ke air.',
  ].join(' ');

  testIdentity('deriveIamsarSearchObject — life raft + kapasitas + carrier pesawat', () => {
    const label = deriveIamsarSearchObject(PK_TAL_SOAL, 'aircraft');
    expectIdentity(label).toContain('Life raft');
    expectIdentity(label).toContain('6 orang');
    expectIdentity(label).toContain('PK-TAL');
  });

  testIdentity('deriveIamsarSearchObject — pesawat tanpa life raft: registrasi + tipe', () => {
    const label = deriveIamsarSearchObject(
      'Pesawat PK-TAL B737-500 lost contact di wilayah SR Banten.',
      'aircraft',
    );
    expectIdentity(label).toBe('PK-TAL B737-500');
    // Registrasi ditulis rapat ("PKTAL") dinormalkan ke "PK-TAL".
    const tight = deriveIamsarSearchObject('pesawat PKTAL B737 hilang kontak', 'aircraft');
    expectIdentity(tight).toContain('PK-TAL');
  });

  testIdentity('deriveIamsarSearchObject — kapal: nama berhenti di kata kecil', () => {
    const label = deriveIamsarSearchObject(
      'KM Sinar Jaya mengalami mati mesin dan hanyut di Selat Badung.',
      'vessel',
    );
    expectIdentity(label).toBe('KM Sinar Jaya');
  });

  testIdentity('deriveIamsarSearchObject — PIW dan puing', () => {
    expectIdentity(deriveIamsarSearchObject('dua orang jatuh ke air dari perahu', 'vessel')).toBe('Person in water (PIW)');
    expectIdentity(deriveIamsarSearchObject('ditemukan puing dan olio di lokasi indikasi', 'unknown')).toBe('Aircraft wreck / debris');
  });

  testIdentity('deriveIamsarSearchObject — tanpa objek tertulis: null (tanpa rekaan)', () => {
    expectIdentity(deriveIamsarSearchObject('Angin 250 derajat 12 knot, arus 0.8 knot, visibilitas 5 km.', 'vessel')).toBeNull();
  });

  testIdentity('deriveIamsarCaseTitle — gaya "PK-TAL Lost Contact"', () => {
    expectIdentity(deriveIamsarCaseTitle('Pesawat PK-TAL B737-500 lost contact dengan ATC.')).toBe('PK-TAL B737-500 Lost Contact');
    expectIdentity(deriveIamsarCaseTitle('KM Sinar Jaya tenggelam di perairan Muna.')).toBe('KM Sinar Jaya Tenggelam');
    expectIdentity(deriveIamsarCaseTitle('Angin 270/12, arus 0.5 kt.')).toBeNull();
  });

  testIdentity('buildIamsarCasePlan — plan.identity berisi usulan dari teks soal', () => {
    const facts = extractCaseFacts(PK_TAL_SOAL);
    const plan = buildIamsarCasePlan(facts, PK_TAL_SOAL);
    expectIdentity(plan.identity.searchObject).toBeTruthy();
    expectIdentity(plan.identity.searchObject).toContain('Life raft');
    expectIdentity(plan.identity.caseTitle).toBeTruthy();
    // Transparan: usulan tercatat sebagai asumsi, dan TIDAK masuk values form.
    expectIdentity(plan.assumptions.some((a) => a.includes('Usulan Search object'))).toBe(true);
    for (const entry of plan.entries) {
      expectIdentity(entry.values['id.searchObject']).toBeUndefined();
    }
  });

  testIdentity('injectIamsarIdentityIntoCalls — tanpa panggilan: buat carrier K-13', () => {
    const calls: { name: string; arguments?: unknown }[] = [];
    const res = injectIamsarIdentityIntoCalls(calls, {
      searchObject: 'PK-TAL B737-500',
      caseTitle: 'PK-TAL Lost Contact',
    });
    expectIdentity(calls.length).toBe(1);
    expectIdentity(calls[0]!.name).toBe('set_iamsar_fields');
    const args = calls[0]!.arguments as { formId: string; values: Record<string, string> };
    expectIdentity(args.formId).toBe('iamsar-k13-datum');
    expectIdentity(args.values['id.searchObject']).toBe('PK-TAL B737-500');
    expectIdentity(args.values['id.caseTitle']).toBe('PK-TAL Lost Contact');
    expectIdentity(res.carrierFormId).toBe('iamsar-k13-datum');
    expectIdentity(res.injectedSearchObject).toBe(true);
  });

  testIdentity('injectIamsarIdentityIntoCalls — ikut panggilan set_iamsar_fields pertama', () => {
    const calls: { name: string; arguments?: unknown }[] = [
      { name: 'ask_for_case_data', arguments: { question: 'x' } },
      { name: 'set_iamsar_fields', arguments: { formId: 'iamsar-awa', values: { 'awa.A.1-r1-dir': '270' } } },
      { name: 'set_iamsar_fields', arguments: { formId: 'iamsar-asw', values: { 'asw.A.1-r1-dir': '260' } } },
    ];
    const res = injectIamsarIdentityIntoCalls(calls, { searchObject: 'Life raft 6 orang' });
    expectIdentity(calls.length).toBe(3);
    const awa = calls[1]!.arguments as { formId: string; values: Record<string, string> };
    expectIdentity(awa.values['id.searchObject']).toBe('Life raft 6 orang');
    expectIdentity(awa.values['awa.A.1-r1-dir']).toBe('270');
    const asw = calls[2]!.arguments as { formId: string; values: Record<string, string> };
    expectIdentity(asw.values['id.searchObject']).toBeUndefined();
    expectIdentity(res.carrierFormId).toBe('iamsar-awa');
  });

  testIdentity('injectIamsarIdentityIntoCalls — MODEL MENANG: kunci model tidak ditimpa', () => {
    const calls: { name: string; arguments?: unknown }[] = [
      { name: 'set_iamsar_fields', arguments: { formId: 'iamsar-adw', values: { 'id.searchObject': 'Usulan model AI' } } },
    ];
    const res = injectIamsarIdentityIntoCalls(calls, {
      searchObject: 'Usulan sintesis',
      caseTitle: 'Judul sintesis',
    });
    const adw = calls[0]!.arguments as { formId: string; values: Record<string, string> };
    expectIdentity(adw.values['id.searchObject']).toBe('Usulan model AI');
    expectIdentity(adw.values['id.caseTitle']).toBe('Judul sintesis');
    expectIdentity(res.injectedSearchObject).toBe(false);
    expectIdentity(res.injectedCaseTitle).toBe(true);
    // Dua-duanya sudah dari model → sintesis diam total.
    const res2 = injectIamsarIdentityIntoCalls(calls, { searchObject: 'x', caseTitle: 'y' });
    expectIdentity(res2.injectedSearchObject).toBe(false);
    expectIdentity(res2.injectedCaseTitle).toBe(false);
  });

  testIdentity('usulan sintesis sah untuk registry — parseIamsarFieldsArgs menerima carrier', () => {
    const parsed = parseIamsarFieldsArgs({
      formId: 'iamsar-k13-datum',
      values: { 'id.searchObject': 'PK-TAL B737-500', 'id.caseTitle': 'PK-TAL Lost Contact' },
    });
    expectIdentity(parsed.ok).toBe(true);
    if (parsed.ok) {
      const { values, proposal } = splitIamsarSearchObjectProposal(parsed.applied.values);
      // id.searchObject DITAHAN sebagai kartu; id.caseTitle lolos apply.
      expectIdentity(proposal).toBe('PK-TAL B737-500');
      expectIdentity(values['id.searchObject']).toBeUndefined();
      expectIdentity(values['id.caseTitle']).toBe('PK-TAL Lost Contact');
    }
  });
});

// ---------------------------------------------------------------------------
// KARTU MUNCUL SEKETIKA ANALISA SELESAI (permintaan operator — tanpa klik
// "Konfirmasi & Terapkan"): extractIamsarProposalsFromCalls membaca args
// tool-call murni (TANPA menerapkan apa pun) begitu respons analisis tiba,
// sehingga AIChatPanel bisa menempelkan kartu konfirmasi Search object dan
// Datum time langsung di pesan hasil analisis.
// ---------------------------------------------------------------------------
import { addBasarnasDtgHours } from '../src/lib/sar/iamsarAswIntervals';
import {
  extractIamsarProposalsFromCalls,
  IAMSAR_SET_FIELDS_TOOL_NAME,
} from '../src/lib/ai/tools/iamsarFields';

describeIdentity('extractIamsarProposalsFromCalls — kartu tampil seketika tanpa Terapkan', () => {
  testIdentity('usulan dari panggilan sah diekstrak — TANPA menerapkan (fungsi murni baca args)', () => {
    const res = extractIamsarProposalsFromCalls([
      {
        name: IAMSAR_SET_FIELDS_TOOL_NAME,
        args: {
          formId: 'iamsar-adw',
          values: { 'id.searchObject': 'PK-TAL B737-500 + 3 PIW', 'id.caseTitle': 'PK-TAL Lost Contact' },
        },
      },
    ]);
    expectIdentity(res.hasIamsarCalls).toBe(true);
    expectIdentity(res.firstFormId).toBe('iamsar-adw');
    expectIdentity(res.objectProposal?.proposed).toBe('PK-TAL B737-500 + 3 PIW');
    expectIdentity(res.objectProposal?.formId).toBe('iamsar-adw');
  });

  testIdentity('usulan selamat dari panggilan gagal validasi (satu kunci asing tidak membuang kartu)', () => {
    const res = extractIamsarProposalsFromCalls([
      {
        name: IAMSAR_SET_FIELDS_TOOL_NAME,
        args: {
          formId: 'iamsar-awa',
          values: { 'id.searchObject': 'Life raft 6 orang', 'kunciTidakTerdaftar': 'x' },
        },
      },
    ]);
    expectIdentity(res.hasIamsarCalls).toBe(true);
    expectIdentity(res.objectProposal?.proposed).toBe('Life raft 6 orang');
    expectIdentity(res.objectProposal?.formId).toBe('iamsar-awa');
  });

  testIdentity('tanpa panggilan set_iamsar_fields: tidak ada usulan & tanpa kartu', () => {
    const res = extractIamsarProposalsFromCalls([
      { name: 'ask_for_case_data', args: { question: 'x' } },
    ]);
    expectIdentity(res.hasIamsarCalls).toBe(false);
    expectIdentity(res.objectProposal).toBeNull();
    expectIdentity(res.datumTimeProposal).toBeNull();
    expectIdentity(res.firstFormId).toBe('iamsar-k13-datum');
  });

  testIdentity('panggilan IAMSAR tanpa usulan objek: hasIamsarCalls true, proposal null (fallback kartu manual di panel)', () => {
    const res = extractIamsarProposalsFromCalls([
      { name: IAMSAR_SET_FIELDS_TOOL_NAME, args: { formId: 'iamsar-zta', values: { 'zta.A.1-lat': '06° 18\' S' } } },
    ]);
    expectIdentity(res.hasIamsarCalls).toBe(true);
    expectIdentity(res.objectProposal).toBeNull();
  });

  testIdentity('kartu Datum time: usulan asw.datumTime + kandidat distress+interval (format Basarnas)', () => {
    const res = extractIamsarProposalsFromCalls(
      [
        {
          name: IAMSAR_SET_FIELDS_TOOL_NAME,
          args: {
            formId: 'iamsar-asw',
            values: {
              'asw.datumTime': '1118.1300 Z',
              'asw.distressTime': '1118.0656 Z',
              'intervalHours': '6.25',
            },
          },
        },
      ],
      { sharedDateTime: '' },
    );
    expectIdentity(res.datumTimeProposal?.proposed).toBe('1118.1300 Z');
    expectIdentity(res.datumTimeProposal?.distressPlus).toBe(addBasarnasDtgHours('1118.0656 Z', 6.25));
    expectIdentity(res.datumTimeProposal?.formId).toBe('iamsar-asw');
  });

  testIdentity('format tanggal apa pun dari model dinormalkan ke Basarnas "MMDD.HHMM Z"', () => {
    const res = extractIamsarProposalsFromCalls(
      [
        {
          name: IAMSAR_SET_FIELDS_TOOL_NAME,
          args: { formId: 'iamsar-asw', values: { 'asw.datumTime': '18 November 2026 13.00' } },
        },
      ],
      { sharedDateTime: '' },
    );
    expectIdentity(res.datumTimeProposal?.proposed).toBe('1118.1300 Z');
  });

  testIdentity('intervalHours fallback dari store (context) bila args tidak mengirim', () => {
    const res = extractIamsarProposalsFromCalls(
      [
        {
          name: IAMSAR_SET_FIELDS_TOOL_NAME,
          args: { formId: 'iamsar-asw', values: { 'asw.datumTime': '1118.1300 Z', 'asw.distressTime': '1118.0656 Z' } },
        },
      ],
      { sharedDateTime: '', intervalHours: '6.25' },
    );
    expectIdentity(res.datumTimeProposal?.distressPlus).toBe(addBasarnasDtgHours('1118.0656 Z', 6.25));
  });

  testIdentity('id.dateTime ikut dikirim model → tanpa kartu Datum time (nilai sudah lewat apply)', () => {
    const res = extractIamsarProposalsFromCalls(
      [
        {
          name: IAMSAR_SET_FIELDS_TOOL_NAME,
          args: {
            formId: 'iamsar-zta',
            values: { 'asw.datumTime': '1118.1300 Z', 'id.dateTime': '1118.1300 Z' },
          },
        },
      ],
      { sharedDateTime: '' },
    );
    expectIdentity(res.datumTimeProposal).toBeNull();
  });

  testIdentity('kunci bersama id.dateTime sudah terisi store → tanpa kartu Datum time', () => {
    const res = extractIamsarProposalsFromCalls(
      [
        {
          name: IAMSAR_SET_FIELDS_TOOL_NAME,
          args: { formId: 'iamsar-asw', values: { 'asw.datumTime': '1118.1300 Z' } },
        },
      ],
      { sharedDateTime: '1118.1300 Z' },
    );
    expectIdentity(res.datumTimeProposal).toBeNull();
  });

  testIdentity('tanpa asw.datumTime di panggilan → tanpa kartu Datum time', () => {
    const res = extractIamsarProposalsFromCalls(
      [
        {
          name: IAMSAR_SET_FIELDS_TOOL_NAME,
          args: { formId: 'iamsar-adw', values: { 'id.searchObject': 'KM Sinar Jaya' } },
        },
      ],
      { sharedDateTime: '' },
    );
    expectIdentity(res.objectProposal?.proposed).toBe('KM Sinar Jaya');
    expectIdentity(res.datumTimeProposal).toBeNull();
  });
});
