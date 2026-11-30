/**
 * Test AKAR MASALAH "profil IAMSAR tidak mengisi semua worksheet + tidak
 * tergambar di UPS/peta" (kasus PK-TAL Final Test XL 2026):
 *
 * 1. Kunci keputusan rantai (lw.entry, wc.hemi, twc.path, adw.pass, ea.*)
 *    DULU ditolak parseIamsarFieldsArgs → LW/WC/TWC/EA tidak pernah bisa
 *    diisi AI. Sekarang diterima per form.
 * 2. Rencana kasus deterministik (buildIamsarCasePlan) menghasilkan isian
 *    SEMUA form App. K yang relevan dari teks soal (bukan hanya AWA).
 * 3. ADW: kunci registry 'adw.pass.B.x' dipetakan ke kunci engine
 *    'adw.p1/p2.B.x' (remapIamsarAdwPassKeys) — sebelumnya kunci mati.
 * 4. Interval ASW otomatis dari jam observasi (autoEnrichIamsarAswIntervals).
 * 5. Overlay peta/UPS (buildIamsarMapOverlay) menggambar LKP/datum/E/ADW
 *    dari store+engine yang sama dengan worksheet.
 */
import { describe, expect, it } from 'bun:test';
import { classifySarCaseKind, extractCaseFacts } from '../src/lib/ai/caseTextEnrich';
import {
  buildIamsarCasePlan,
  parseIndoDateTime,
  resolveIncidentDateTime,
  resolveDatumDateTime,
  driftIntervalHours,
  magneticToTrue,
  mapLeewayEntry,
  mapFixErrorNm,
} from '../src/lib/ai/iamsarCasePlan';
import { parseIamsarFieldsArgs, setIamsarFieldsToolDescription } from '../src/lib/ai/tools/iamsarFields';
import {
  autoEnrichIamsarAswIntervals,
  loadSanitizedIamsarFormStore,
  remapIamsarAdwPassKeys,
  sanitizeIamsarAswRows,
} from '../src/lib/sar/iamsarAiBridge';
import { buildAswIntervals, computeAswFromRows } from '../src/lib/sar/iamsarAswIntervals';
import { buildIamsarMapOverlay } from '../src/lib/sar/iamsarMapOverlay';
import {
  buildDatumEngineInput,
  buildIamsarResults,
  formStoreFromValues,
  saveIamsarFormStore,
  type IamsarFormStore,
} from '../src/lib/sar/iamsarFormState';
import { IAMSAR_ASW_FORM, resolveAswFieldValue } from '../src/methods/iamsar/forms/asw';
import { IAMSAR_K13_FORM, resolveK13FieldValue } from '../src/methods/iamsar/forms/k13';
import { formatDmsDisplay } from '../src/methods/iamsar/forms/overlay';
import {
  datumIntervalHoursFromAsw,
  parseBasarnasDistressText,
} from '../src/methods/iamsar/forms/datumAutoFill';
import { IAMSAR_WS1_DEFAULTS } from '../src/lib/sar/iamsarWs1State';

/** Teks inti soal PK-TAL (Final Test XL 2026) — verbatim dari PDF. */
const PK_TAL_TEXT = [
  'Pada tanggal 18 November 2026 pukul 14.10 WIB Kantor SAR Banten menerima',
  'informasi dari Jakarta Air Traffic Service (JATSC), bahwa pada pukul 13.50 WIB JATSC',
  'menerima panggilan “MAYDAY” dari pesawat dengan callsign PK-TAL setelah cek point',
  'ENSIB di ketinggian FL200 dengan heading 103⁰(M). Dilaporkan bahwa PK-TAL',
  'mengalami kerusakan mesin dan diindikasikan akan ditching. Berdasarkan data flight',
  'plan, perlengkapan keselamatan yang tersedia di PK-TAL adalah 1 buah life raft kapasitas',
  '6 orang dan POB PK-TAL sebanyak 5 orang. Pencarian selanjutnya akan dimulai pada',
  '19 November 2026 pukul 07.00 WIB (Datum Time).',
  '',
  '2. Data perhitungan Aeronautical Drift :',
  '• Koordinat Lost Contact : 06° 52′ 46″ S – 105° 15′ 41″ E',
  '• Glide Speed                : 121 Knots',
  '• Glide Ratio                : 6:1',
  '• Variation                  : 1⁰ E',
  '',
  'ALTITUDE         DIRECTION          VELOCITY',
  'Surface             45⁰               5',
  '3000 Feet            55⁰              10',
  '6000 Feet            65⁰              15',
  '9000 Feet            75⁰              20',
  '12000 Feet           85⁰              15',
  '18000 Feet           95⁰              10',
  '24000 Feet           105⁰             20',
  '',
  '3. Data arus, angin, dan asset SRU :',
  'Arus laut di lokasi : 250⁰ / 0,3 knots',
  'Data angin dari tanggal 18 November 2026:',
  '1) 00.00       50⁰ / 5 kts',
  '2) 06.00       69⁰ / 10 kts',
  '3) 12.00       80⁰ / 12 kts',
  '4) 18.00       96⁰ / 10 kts',
  '5) 00.00       102⁰ / 7 kts',
  '6) 06.00       90⁰ / 9 kts',
  '',
  'Navigasi Equioment     : GPS',
].join('\n');

describe('parse tanggal/waktu soal IAMSAR', () => {
  it('parseIndoDateTime membaca tanggal + jam + zona', () => {
    const d = parseIndoDateTime('19 November 2026 07.00 WIB');
    expect(d).not.toBeNull();
    expect(d!.day).toBe(19);
    expect(d!.month).toBe(11);
    expect(d!.hour).toBe(7);
    expect(d!.minute).toBe(0);
    expect(d!.zone).toBe('WIB');
  });

  it('waktu kejadian = MAYDAY (13.50), bukan waktu RCC menerima (14.10)', () => {
    const facts = extractCaseFacts(PK_TAL_TEXT);
    const incident = resolveIncidentDateTime(facts, PK_TAL_TEXT);
    expect(incident).not.toBeNull();
    expect(incident!.hour).toBe(13);
    expect(incident!.minute).toBe(50);
  });

  it('datum time = 19 Nov 07.00 WIB; interval drift = 17.17 jam', () => {
    const facts = extractCaseFacts(PK_TAL_TEXT);
    const datum = resolveDatumDateTime(facts, PK_TAL_TEXT);
    expect(datum).not.toBeNull();
    expect(datum!.day).toBe(19);
    expect(datum!.hour).toBe(7);
    const interval = driftIntervalHours(
      resolveIncidentDateTime(facts, PK_TAL_TEXT),
      datum,
    );
    expect(interval).not.toBeNull();
    expect(interval!).toBeCloseTo(17 + 10 / 60, 3);
  });

  it('magneticToTrue: 103°M + 1°E = 104°T', () => {
    expect(magneticToTrue(103, { deg: 1, dir: 'E' })).toBe(104);
    expect(magneticToTrue(5, { deg: 10, dir: 'W' })).toBe(355);
  });
});

describe('interval & vektor ASW (K-19)', () => {
  const rows = [
    { obsTime: '18 November 2026 00.00 WIB', windDirFrom: 50, windSpeedKts: 5 },
    { obsTime: '18 November 2026 06.00 WIB', windDirFrom: 69, windSpeedKts: 10 },
    { obsTime: '18 November 2026 12.00 WIB', windDirFrom: 80, windSpeedKts: 12 },
    { obsTime: '18 November 2026 18.00 WIB', windDirFrom: 96, windSpeedKts: 10 },
    { obsTime: '19 November 2026 00.00 WIB', windDirFrom: 102, windSpeedKts: 7 },
    { obsTime: '19 November 2026 06.00 WIB', windDirFrom: 90, windSpeedKts: 9 },
  ];

  it('buildAswIntervals: 6 jam per baris, rollover tengah malam dihitung', () => {
    const iv = buildAswIntervals(rows);
    expect(iv).toHaveLength(6);
    expect(iv[0]!.intFrom).toBe('0000');
    expect(iv[0]!.intTo).toBe('0600');
    expect(iv[3]!.intFrom).toBe('1800');
    expect(iv[3]!.intTo).toBe('0000'); // 18.00 → 00.00 (esok, +6 jam)
    expect(iv[5]!.hours).toBe(6);
  });

  it('computeAswFromRows: resultan PK-TAL ≈ 082.8° / 8.5 kt', () => {
    const asw = computeAswFromRows(rows);
    expect(asw).not.toBeNull();
    expect(asw!.totalHours).toBeCloseTo(36, 6);
    expect(asw!.dirDegT).toBeGreaterThan(80);
    expect(asw!.dirDegT).toBeLessThan(85);
    expect(asw!.speedKts).toBeGreaterThan(8.4);
    expect(asw!.speedKts).toBeLessThan(8.7);
  });

  it('autoEnrichIamsarAswIntervals mengisi intFrom/intTo bila model hanya kirim time/dir/spd', () => {
    const input = {
      'asw.A.1-r1-time': '00.00',
      'asw.A.1-r1-dir': '50',
      'asw.A.1-r1-spd': '5',
      'asw.A.1-r2-time': '06.00',
      'asw.A.1-r2-dir': '69',
      'asw.A.1-r2-spd': '10',
    };
    const enriched = autoEnrichIamsarAswIntervals(input);
    expect(enriched['asw.A.1-r1-intFrom']).toBe('0000');
    expect(enriched['asw.A.1-r1-intTo']).toBe('0600');
    expect(enriched['asw.A.1-r2-intFrom']).toBe('0600');
    expect(enriched['asw.A.1-r2-intTo']).toBe('1200');
  });
});

describe('worksheet ASW = contoh pengisian profil AusSAR (Time of observation = JAM, Number of hours terisi)', () => {
  it('sanitizeIamsarAswRows: obsTime lengkap dari soal → jam HHMM di Time of observation (BUKAN tanggal)', () => {
    const out = sanitizeIamsarAswRows({
      'asw.A.1-r1-time': '18 November 2026 00.00 WIB',
      'asw.A.1-r1-dir': '50',
      'asw.A.1-r1-spd': '5',
      'asw.A.1-r2-time': '18 November 2026 06.00 WIB',
      'asw.A.1-r2-dir': '69',
      'asw.A.1-r2-spd': '10',
    });
    expect(out['asw.A.1-r1-time']).toBe('0000');
    expect(out['asw.A.1-r2-time']).toBe('0600');
    // interval tetap dilengkapi otomatis dari urutan jam observasi
    expect(out['asw.A.1-r1-intFrom']).toBe('0000');
    expect(out['asw.A.1-r1-intTo']).toBe('0600');
  });

  it('sanitizeIamsarAswRows: heal store lama ber-label tanggal menjadi jam HHMM', () => {
    // Store versi lama: teks soal utuh di kunci time (tercatat aiFilled)
    const healed = sanitizeIamsarAswRows(
      {},
      { 'asw.A.1-r1-time': '18 November 2026 06.00 WIB' },
      { 'asw.A.1-r1-time': '18 November 2026 06.00 WIB' },
    );
    expect(healed['asw.A.1-r1-time']).toBe('0600');
    // Label tanggal tanpa jam ("18 November") → tidak ada jam yang bisa
    // diparse → kunci TIDAK ditulis (store tidak disentuh, aturan: jangan
    // mengarang) — bukan menghapus isian lama.
    const kept = sanitizeIamsarAswRows(
      {},
      { 'asw.A.1-r1-time': '18 November' },
      { 'asw.A.1-r1-time': '18 November' },
    );
    expect(kept['asw.A.1-r1-time']).toBeUndefined();
  });

  it('loadSanitizedIamsarFormStore: heal on load label tanggal ASW versi lama → jam HHMM (isian manual tidak disentuh)', () => {
    // bun test tanpa DOM — mock window.localStorage minimal (kontrak dipakai
    // loadIamsarFormStore/saveIamsarFormStore saat runtime browser).
    const mem = new Map<string, string>();
    const g = globalThis as unknown as {
      window?: unknown;
      CustomEvent?: unknown;
    };
    g.window = {
      localStorage: {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => void mem.set(k, v),
        removeItem: (k: string) => void mem.delete(k),
      },
      dispatchEvent: () => true,
    };
    g.CustomEvent = class { constructor(public type: string) {} };
    try {
      const legacy: IamsarFormStore = {
        values: {
          'asw.A.1-r1-time': '18 November 2026 00.00 WIB', // diisi AI (label tanggal versi lama)
          'asw.A.1-r2-time': '19 November',                // diisi operator (bukan aiFilled)
        },
        overrides: [],
        snapshots: {},
        aiFilled: { 'asw.A.1-r1-time': '18 November 2026 00.00 WIB' },
      };
      // Tulis store legacy → load (heal on load) → baca balik.
      saveIamsarFormStore(legacy);
      const loaded = loadSanitizedIamsarFormStore();
      expect(loaded.values['asw.A.1-r1-time']).toBe('0000'); // AI → jam HHMM
      expect(loaded.values['asw.A.1-r2-time']).toBe('19 November'); // manual → utuh terjaga
    } finally {
      delete g.window;
      delete g.CustomEvent;
    }
  });

  it('rencana PK-TAL: baris ASW = potongan jendela distress→datum gaya AusSAR (Σ jam = durasi persis)', () => {
    // Kontrak a6d7b09 (AusSAR Manual §4.7.59 — rata-rata per periode sinkoptik
    // "or part thereof"): jendela 6 jam MELIPUTI ±3 jam di sekitar jam observasi
    // (obs 12.00 → 09.00–15.00 dst.), baris pertama mulai tepat di jam distress
    // (13.50), baris terakhir berakhir tepat di jam datum (07.00), angin
    // dipasangkan per jam observasi jendela (entri sebelum distress dilewati).
    const facts = extractCaseFacts(PK_TAL_TEXT);
    const aswEntry = buildIamsarCasePlan(facts, PK_TAL_TEXT).entries.find((e) => e.formId === 'iamsar-asw')!;
    const v = aswEntry.values;
    // 4 jendela: 1350–1500 (obs 12) | 1500–2100 (obs 18) | 2100–0300 (obs 00) | 0300–0700 (obs 06)
    expect(v['asw.A.1-r1-time']).toBe('1200');
    expect(v['asw.A.1-r1-intFrom']).toBe('1350');
    expect(v['asw.A.1-r1-intTo']).toBe('1500');
    expect(v['asw.A.1-r1-dir']).toBe('80'); // angin 12.00 (80°/12) — bukan 00.00 (50°/5)
    expect(v['asw.A.1-r1-spd']).toBe('12');
    expect(v['asw.A.1-r2-time']).toBe('1800');
    expect(v['asw.A.1-r2-intFrom']).toBe('1500');
    expect(v['asw.A.1-r2-intTo']).toBe('2100');
    expect(v['asw.A.1-r2-dir']).toBe('96');
    expect(v['asw.A.1-r2-spd']).toBe('10');
    expect(v['asw.A.1-r3-time']).toBe('0000');
    expect(v['asw.A.1-r3-intFrom']).toBe('2100');
    expect(v['asw.A.1-r3-intTo']).toBe('0300');
    expect(v['asw.A.1-r3-dir']).toBe('102'); // 00.00 hari 19 (sesudah distress), bukan 50°/5 hari 18
    expect(v['asw.A.1-r3-spd']).toBe('7');
    expect(v['asw.A.1-r4-time']).toBe('0600');
    expect(v['asw.A.1-r4-intFrom']).toBe('0300');
    expect(v['asw.A.1-r4-intTo']).toBe('0700'); // ujung parsial tepat di jam datum
    expect(v['asw.A.1-r4-dir']).toBe('90');
    expect(v['asw.A.1-r4-spd']).toBe('9');
    // Rentang distress→datum hanya meliputi 4 jendela — baris 5+ tidak diisi.
    expect(v['asw.A.1-r5-time']).toBeUndefined();
    // Anchor jendela + mode tersimpan untuk panel ASW (Per 6 Jam / Per 3 Jam).
    // FORMAT TANGGAL-WAKTU BASARNAS "MMDD.HHMM Z" (permintaan operator).
    expect(v['asw.distressTime']).toBe('1118.1350 Z');
    expect(v['asw.datumTime']).toBe('1119.0700 Z');
    expect(v['asw.obsIntervalMode']).toBe('6h');
  });

  it('resolver form asli K-19: Number of hours (A) tampil dari engine bila store kosong; isian manual menang', () => {
    const hoursField = IAMSAR_ASW_FORM.fields.find((f) => f.id === 'A.1-r1-hours')!;
    const rowValues = {
      ...IAMSAR_WS1_DEFAULTS,
      'asw.A.1-r1-time': '0600',
      'asw.A.1-r1-intFrom': '0600',
      'asw.A.1-r1-intTo': '1200',
      'asw.A.1-r1-dir': '250',
      'asw.A.1-r1-spd': '15',
    } as unknown as Record<string, string>;
    // Kolom A kosong di store → resolver menampilkan jam dari engine (6.0),
    // contoh pengisian profil AusSAR (kolom A terisi, bukan kosong).
    const store = formStoreFromValues(rowValues);
    expect(resolveAswFieldValue(hoursField, { store, results: buildIamsarResults(store) })).toBe('6.0');
    // Isian manual tetap menang atas nilai engine.
    const storeManual = formStoreFromValues({ ...rowValues, 'asw.A.1-r1-hours': '5.5' });
    expect(resolveAswFieldValue(hoursField, { store: storeManual, results: buildIamsarResults(storeManual) })).toBe('5.5');
    // Tanpa interval & tanpa isian manual → kolom kosong (tidak mengarang).
    const storeEmpty = formStoreFromValues({ ...IAMSAR_WS1_DEFAULTS } as unknown as Record<string, string>);
    expect(resolveAswFieldValue(hoursField, { store: storeEmpty, results: buildIamsarResults(storeEmpty) })).toBe('');
  });
});

describe('kunci keputusan rantai diterima tool set_iamsar_fields', () => {
  it('lw.entry / wc.hemi / twc.path / adw.pass kini valid', () => {
    expect(parseIamsarFieldsArgs({ formId: 'iamsar-lw', values: { 'lw.entry': 'n2-aviation-4-6-person-no-drogue' } }).ok).toBe(true);
    expect(parseIamsarFieldsArgs({ formId: 'iamsar-wc', values: { 'wc.hemi': 'south' } }).ok).toBe(true);
    expect(parseIamsarFieldsArgs({ formId: 'iamsar-twc', values: { 'twc.path': 'computed' } }).ok).toBe(true);
    expect(parseIamsarFieldsArgs({ formId: 'iamsar-adw', values: { 'adw.pass': 'p1' } }).ok).toBe(true);
    expect(parseIamsarFieldsArgs({ formId: 'iamsar-ea', values: { 'ea.datumKind': 'point' } }).ok).toBe(true);
  });

  it('kunci keputusan tetap dibatasi per form (bukan lubang bebas)', () => {
    expect(parseIamsarFieldsArgs({ formId: 'iamsar-awa', values: { 'lw.entry': 'x' } }).ok).toBe(false);
    expect(parseIamsarFieldsArgs({ formId: 'iamsar-zta', values: { 'wc.hemi': 'south' } }).ok).toBe(false);
    // field input biasa tetap valid...
    expect(parseIamsarFieldsArgs({ formId: 'iamsar-awa', values: { 'awa.A.1-r1-dir': '45' } }).ok).toBe(true);
    // ...dan kunci mati tetap ditolak.
    expect(parseIamsarFieldsArgs({ formId: 'iamsar-adw', values: { 'adw.p1.B.1': '20000' } }).ok).toBe(false);
  });

  it('deskripsi tool memuat kunci keputusan agar model tahu', () => {
    const desc = setIamsarFieldsToolDescription();
    expect(desc).toContain('lw.entry');
    expect(desc).toContain('wc.hemi');
    expect(desc).toContain('twc.path');
    expect(desc).toContain('ea.orientation');
  });
});

describe('remap ADW adw.pass.* → kunci engine per pass', () => {
  it('default menulis ke pass 1', () => {
    const out = remapIamsarAdwPassKeys({ 'adw.pass.B.1': '20000', 'adw.A.1-time': '0650' });
    expect(out['adw.p1.B.1']).toBe('20000');
    expect(out['adw.A.1-time']).toBe('0650');
    expect(out['adw.pass.B.1']).toBeUndefined();
  });

  it('adw.pass=p2 mengarahkan isian ke pass 2', () => {
    const out = remapIamsarAdwPassKeys({ 'adw.pass': 'p2', 'adw.pass.B.4': '2' }, {});
    expect(out['adw.pass']).toBe('p2');
    expect(out['adw.p2.B.4']).toBe('2');
  });

  it('tanpa kunci pass → tidak mengubah apa pun', () => {
    const out = remapIamsarAdwPassKeys({ lat: '37-10' });
    expect(out).toEqual({ lat: '37-10' });
  });
});

describe('rencana kasus deterministik PK-TAL (semua form, bukan hanya AWA)', () => {
  it('membatasi integral AWA sampai FL200 — baris di atas ketinggian distress DIKOSONGKAN (seleksi data AI)', () => {
    const facts = extractCaseFacts(PK_TAL_TEXT);
    const awa = buildIamsarCasePlan(facts, PK_TAL_TEXT).entries.find((e) => e.formId === 'iamsar-awa')!;
    const v = awa.values;
    expect(v['awa.A.1-r6-intFrom']).toBe('20000');
    expect(v['awa.A.1-r6-intTo']).toBe('15000');
    expect(v['awa.A.1-r6-kft']).toBe('5');
    // Baris 24000 ft (di atas FL200) tidak dipakai dan tidak dimasukkan
    // worksheet — kunci barisnya dikosongkan eksplisit (menimpa salinan
    // model saat panggilan digabung di chat route).
    expect(v['awa.A.1-r7-alt']).toBe('');
    expect(v['awa.A.1-r7-dir']).toBe('');
    expect(v['awa.A.1-r7-spd']).toBe('');
    expect(v['awa.A.1-r7-intFrom']).toBe('');
    expect(v['awa.A.1-r7-intTo']).toBe('');
    expect(v['awa.A.1-r7-kft']).toBe('');
  });

  it('mengalirkan soal PK-TAL ke engine dan overlay vektor tanpa langkah manual', () => {
    const facts = extractCaseFacts(PK_TAL_TEXT);
    const plan = buildIamsarCasePlan(facts, PK_TAL_TEXT);
    const values = Object.assign({}, ...plan.entries.map((entry) => entry.values));
    const store = formStoreFromValues(remapIamsarAdwPassKeys(values));
    const results = buildIamsarResults(store);
    const overlay = buildIamsarMapOverlay(store, results);

    expect(results.awa?.totalKft).toBe(20);
    expect(results.awa?.awaSpeedKts).not.toBeNull();
    expect(results.asw?.totalHours).toBeCloseTo(17.1667, 3);
    expect(results.adwPass1?.endPos).not.toBeNull();
    expect(results.wc?.wcSpeedKts).not.toBeNull();
    expect(results.twc?.resultant).not.toBeNull();
    expect(results.lw?.left).not.toBeNull();
    expect(results.datum?.datumLeft).not.toBeNull();
    expect(overlay.markers.some((marker) => marker.label === 'LKP')).toBe(true);
    expect(overlay.lines.some((line) => line.arrow && /TWC|LWR/.test(line.label ?? ''))).toBe(true);

    // Simulasi latihan: keputusan perencana untuk usaha, orientasi, dan
    // bentuk area sengaja eksplisit karena tidak disebutkan dalam soal.
    const planningStore = formStoreFromValues({
      ...store.values,
      'zta.c1.r3': '90',
      'zta.c1.r4': '2',
      'zta.c1.r5': '8',
      'zta.c1.r8': '6.2',
      'zta.c1.r9': '0.9',
      'ea.c1.s': '7',
      'ea.datumKind': 'leeway',
      'ea.fsMode': 'normal',
      'ea.orientation': '90',
      'ea.areaShape': 'rectangle',
      'ea.areaShapeConfirmed': 'ya',
    });
    const plannedOverlay = buildIamsarMapOverlay(planningStore, buildIamsarResults(planningStore));
    expect(plannedOverlay.searchArea?.corners).toHaveLength(4);
    expect(plannedOverlay.polygons.some((polygon) => !polygon.facility)).toBe(true);
  });

  const facts = extractCaseFacts(PK_TAL_TEXT);
  const plan = buildIamsarCasePlan(facts, PK_TAL_TEXT);

  it('menghasilkan 9 form App. K: AWA, ASW, ADW, Datum, WC, TWC, LW, E, Zta (kondisi pencarian)', () => {
    const ids = plan.entries.map((e) => e.formId);
    expect(ids).toContain('iamsar-awa');
    expect(ids).toContain('iamsar-asw');
    expect(ids).toContain('iamsar-adw');
    expect(ids).toContain('iamsar-k13-datum');
    expect(ids).toContain('iamsar-wc');
    expect(ids).toContain('iamsar-twc');
    expect(ids).toContain('iamsar-lw');
    expect(ids).toContain('iamsar-total-e');
    // Zta (L-1): kondisi pencarian lookup Appendix N dari tabel SRU soal
    // (visibilitas → NM, angin → band N-7) — kartu WS2 "Linked Search
    // Conditions" membaca kunci ini.
    expect(ids).toContain('iamsar-zta');
    expect(ids).toHaveLength(9);
  });

  it('Zta: visibilitas terkecil SRU 10 km → 5.4 NM; angin 20 kt → moderate (N-7)', () => {
    // Tabel SRU soal (bagian fixture utama tidak memuatnya — gunakan teks SRU
    // dari soal asli) — kondisi pencarian L-1 disintesis dari tabel ini.
    const textWithSru = [
      PK_TAL_TEXT,
      '',
      'SRU               Helikopter                    Helikopter              Rescue Boat',
      'Tipe                                          Kapal 40 m',
      'Call-Sign                   HR-3604                        PK-ELS              KN SAR Drupada',
      'TAS / Speed di area pencarian      90 kts                        90 kts                   15 kts',
      'Visibility                    10 km                         10 km                    20 km',
      'Wind                      055⁰ / 20 kts                  055⁰ / 20 kts            055⁰ / 20 kts',
      'Captain                        Joko                         Agus                      Budi',
    ].join('\n');
    const zta = buildIamsarCasePlan(extractCaseFacts(textWithSru), textWithSru).entries.find((e) => e.formId === 'iamsar-zta')!;
    expect(zta.values['zta.visNm']).toBe('5.4');
    expect(zta.values['zta.windSpeedKts']).toBe('20');
    expect(zta.values['zta.weather']).toBe('moderate');
    expect(zta.values['zta.weatherSourceTime']).toContain('1119');
    expect(zta.values['zta.weatherLocation']).toContain('LKP');
  });

  it('ADW: FL200→20000 ft, Altmin 0, gr 6, TASg 121, heading True 104, A.1 Z = 0650', () => {
    const adw = plan.entries.find((e) => e.formId === 'iamsar-adw')!;
    expect(adw.values['adw.pass.B.1']).toBe('20000');
    expect(adw.values['adw.pass.B.2']).toBe('0');
    expect(adw.values['adw.pass.B.4']).toBe('6');
    expect(adw.values['adw.pass.B.5']).toBe('121');
    expect(adw.values['adw.pass.B.9']).toBe('104');
    expect(adw.values['adw.A.1-time']).toBe('0650'); // 13.50 WIB − 7 jam
    expect(adw.values['adw.A.1-date']).toBe('1118'); // Basarnas MMDD (18 November)
    expect(adw.values['adw.A.2-lat']).toBe('-6.879444');
    expect(adw.values['adw.A.2-lng']).toBe('105.261389');
  });

  it('Datum (kasus pesawat): TANPA lat/lng/interval/A.2 mentah — LKP Datum = ADW B.14, A.2/B.1 = Distress ASW, B.2 = Total hours ASW (derivasi runtime)', () => {
    const k13 = plan.entries.find((e) => e.formId === 'iamsar-k13-datum')!;
    // Permintaan operator: nilai mentah soal TIDAK ditulis — derivasi runtime
    // (resolver K-13 + buildDatumEngineInput) yang mengisi dari worksheet hulu.
    expect(k13.values.lat).toBeUndefined();
    expect(k13.values.lng).toBeUndefined();
    expect(k13.values.intervalHours).toBeUndefined();
    expect(k13.values['datum.A.2-time']).toBeUndefined();
    expect(k13.values['datum.A.2-date']).toBeUndefined();
    expect(k13.values.aswdVeKts).toBe('0.3');
    expect((plan.assumptions.join(' '))).toContain('B.14');
  });

  it('WC: Figure N-1 dari ASW 8.5 kt (0.1 kt / ±45°) + hemisfer selatan', () => {
    const wc = plan.entries.find((e) => e.formId === 'iamsar-wc')!;
    expect(wc.values['wc.3']).toBe('0.1');
    expect(wc.values['wc.4']).toBe('45');
    expect(wc.values['wc.hemi']).toBe('south');
  });

  it('TWC: arus laut soal sebagai komponen sea current B.2', () => {
    const twc = plan.entries.find((e) => e.formId === 'iamsar-twc')!;
    expect(twc.values['twc.path']).toBe('computed');
    expect(twc.values['twc.B.2b-dir']).toBe('250');
    expect(twc.values['twc.B.2b-spd']).toBe('0.3');
  });

  it('LW: life raft 6 orang → entri aviation 4-6 person tanpa drogue', () => {
    const lw = plan.entries.find((e) => e.formId === 'iamsar-lw')!;
    expect(lw.values['lw.entry']).toBe('n2-aviation-4-6-person-no-drogue');
  });

  it('Total E: GPS → fix error 0.1 NM (Table N-1)', () => {
    const te = plan.entries.find((e) => e.formId === 'iamsar-total-e')!;
    expect(te.values.fixErrorNm).toBe('0.1');
    expect(te.values.facilityFixErrorNm).toBe('0.1');
  });

  it('setiap nilai rencana LOLOS validasi tool (siap diterapkan)', () => {
    for (const entry of plan.entries) {
      const parsed = parseIamsarFieldsArgs({ formId: entry.formId, values: entry.values });
      expect(parsed.ok).toBe(true);
    }
  });

  it('mapping objek leeway & fix error', () => {
    expect(mapLeewayEntry('1 buah life raft kapasitas 6 orang')!.entryId).toBe('n2-aviation-4-6-person-no-drogue');
    expect(mapLeewayEntry('Person in water')!.entryId).toBe('n2-piw-position-gear-unknown');
    expect(mapFixErrorNm('Navigasi Equioment : GPS')).toBe(0.1);
    expect(mapFixErrorNm('tanpa alat navigasi')).toBeNull();
  });

  it('asumsi tercatat transparan (default instruksi K-20 dll)', () => {
    expect(plan.assumptions.join(' ')).toContain('ASWe = 5 kt');
    expect(plan.assumptions.join(' ')).toContain('Altmin = 0 ft');
    expect(plan.missing).toHaveLength(0);
  });
});

describe('overlay peta/UPS dari store+engine (akar masalah peta tidak tergambar)', () => {
  const store: IamsarFormStore = {
    values: {
      ...IAMSAR_WS1_DEFAULTS,
      'lw.entry': 'n2-aviation-4-6-person-no-drogue',
    },
    overrides: [],
    snapshots: {},
  };
  const results = buildIamsarResults(store);
  const overlay = buildIamsarMapOverlay(store, results);

  it('datum kiri/kanan terhitung → marker Datum L/R + LKP tampil', () => {
    expect(overlay.datumLeft).not.toBeNull();
    expect(overlay.datumRight).not.toBeNull();
    const labels = overlay.markers.map((m) => m.label);
    expect(labels).toContain('LKP');
    expect(labels).toContain('Datum L');
    expect(labels).toContain('Datum R');
  });

  it('garis drift LKP→datum dan DD antar datum digambar', () => {
    expect(overlay.lines.length).toBeGreaterThanOrEqual(3);
  });

  it('rantai drift gaya AusSAR: LKP → P1 (TWC) → datum L/R (LW) berpanah + label "NAMA - ddd°/d.d nm"', () => {
    // Rantai lengkap hanya bila datumInput tersedia (engine marine datum).
    const di = results.datumInput;
    if (di && results.datum) {
      // TWC dari origin ke P1, LWL/LWR dari P1 ke datum, DD antar datum.
      const labels = overlay.lines.map((l) => l.label ?? '');
      expect(labels.some((t) => /^TWC - \d+°\/[\d.]+ nm$/.test(t))).toBe(true);
      expect(labels.some((t) => /^LWL - \d+°\/[\d.]+ nm$/.test(t))).toBe(true);
      expect(labels.some((t) => /^LWR - \d+°\/[\d.]+ nm$/.test(t))).toBe(true);
      expect(labels.some((t) => /^DD - [\d.]+ nm$/.test(t))).toBe(true);
      // Vektor rantai berpanah (pola SeaMap AusSAR); garis bantu d(L)/d(R) putus-putus.
      const twcLine = overlay.lines.find((l) => l.label?.startsWith('TWC'))!;
      expect(twcLine.arrow).toBe(true);
      const dlLine = overlay.lines.find((l) => l.label?.startsWith('d(L)'));
      expect(dlLine?.dashed).toBe(true);
    } else {
      // Fallback tanpa datumInput: minimal garis drift polos LKP → datum.
      expect(overlay.lines.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('lingkaran probable error E digambar bila belum ada search area', () => {
    expect(overlay.circles).toHaveLength(1);
    expect(overlay.circles[0]!.radiusNm).toBeGreaterThan(0);
    expect(overlay.searchArea).toBeNull();
  });

  it('search area digambar bila EA lengkap + orientasi operator terisi', () => {
    const store2: IamsarFormStore = {
      values: {
        ...store.values,
        // Zta kolom 1: V=150 kt, on-scene 6 j, daylight 8 j, Wu 6.2, fw 0.9
        // → T = 0.85×6 = 5.1 j; W = 5.58 NM; Z = 150×5.1×5.58 ≈ 4268.7 NM².
        'zta.c1.r3': '150',
        'zta.c1.r4': '6',
        'zta.c1.r5': '8',
        'zta.c1.r8': '6.2',
        'zta.c1.r9': '0.9',
        // EA: Za dari Zta, datum leeway divergence, fs normal, S kolom 7 NM,
        // orientasi 90°T → R baris 13 → dimensi baris 14 terhitung.
        'ea.c1.s': '7',
        'ea.datumKind': 'leeway',
        'ea.fsMode': 'normal',
        'ea.orientation': '90',
        // Prompt §5.3: bentuk leeway TIDAK pernah di-generate diam-diam —
        // pilihan + konfirmasi perencana/SMC wajib sebelum area final digambar.
        'ea.areaShape': 'rectangle',
        'ea.areaShapeConfirmed': 'ya',
      },
      overrides: [],
      snapshots: {},
    };
    const results2 = buildIamsarResults(store2);
    const overlay2 = buildIamsarMapOverlay(store2, results2);
    expect(overlay2.searchArea).not.toBeNull();
    expect(overlay2.searchArea!.corners).toHaveLength(4);
    expect(overlay2.polygons).toHaveLength(1);
    expect(overlay2.areaShape).toBe('rectangle');
    expect(overlay2.searchArea!.lengthNm).toBeGreaterThan(0);
    expect(overlay2.searchArea!.widthNm).toBeGreaterThan(0);
    // Lingkaran E tidak lagi digambar (area final sudah ada); lingkaran
    // konstruksi R pada tiap datum tetap tampak (instruksi L-12).
    expect(overlay2.circles.length).toBeGreaterThanOrEqual(1);
    expect(overlay2.circles.every((c) => c.source!.includes('baris 13'))).toBe(true);
    // Tanpa pilihan/konfirmasi → area final DITAHAN (fail-closed, T04).
    const store2b: IamsarFormStore = {
      values: { ...store2.values, 'ea.areaShape': '', 'ea.areaShapeConfirmed': '' },
      overrides: [],
      snapshots: {},
    };
    const overlay2b = buildIamsarMapOverlay(store2b, buildIamsarResults(store2b));
    expect(overlay2b.areaShape).toBeNull();
    expect(overlay2b.polygons.some((p) => !p.facility)).toBe(false);
    expect(overlay2b.warnings.join(' ')).toContain('Pilih bentuk');
  });

  it('LKP dari ADW terbaca sebagai fallback bila Datum A.3 kosong', () => {
    const store3: IamsarFormStore = {
      values: { ...store.values, lat: '', lng: '', 'adw.A.2-lat': '-6.88', 'adw.A.2-lng': '105.26' },
      overrides: [],
      snapshots: {},
    };
    const overlay3 = buildIamsarMapOverlay(store3, buildIamsarResults(store3));
    expect(overlay3.lkp).not.toBeNull();
    expect(overlay3.lkp!.lat).toBeCloseTo(-6.88, 6);
  });
});

// ============================================================================
// ROUTING JENIS KASUS (permintaan operator) — Pesawat vs Kapal
// ============================================================================

describe('classifySarCaseKind — pesawat vs kapal', () => {
  it('data glide/FL eksplisit → aircraft (data tidak bohong)', () => {
    const facts = extractCaseFacts('Glide ratio 6:1, TAS 121 knots pada FL200.');
    expect(classifySarCaseKind(facts, 'Glide ratio 6:1, TAS 121 knots pada FL200.')).toBe('aircraft');
  });

  it('frasa distress pesawat (lost contact / MAYDAY) → aircraft', () => {
    const facts = extractCaseFacts(
      'Pesawat dengan callsign PK-XYZ lost contact dengan ATC. Crew 4 orang.',
    );
    expect(classifySarCaseKind(facts, 'Pesawat dengan callsign PK-XYZ lost contact dengan ATC. Crew 4 orang.')).toBe('aircraft');
    const heli = 'Helikopter H-2251 mengirim MAYDAY kepada ATC sebelum hilang kontak.';
    expect(classifySarCaseKind(extractCaseFacts(heli), heli)).toBe('aircraft');
  });

  it('kapal tenggelam/mati mesin (meski menyebut pesawat sebagai SRU) → vessel', () => {
    const vesselText = [
      'Kapal Tug Boat Bahari Jaya mengalami mats (mesin mati) dan menghanyut.',
      'SRU pesawat CN-235 dilepas untuk mencari. POB 8 orang.',
    ].join(' ');
    expect(classifySarCaseKind(extractCaseFacts(vesselText), vesselText)).toBe('vessel');
    const sinking = 'Kapal feri Sinar Bontang tenggelam di perairan Batam, 10 penumpang mengungsi.';
    expect(classifySarCaseKind(extractCaseFacts(sinking), sinking)).toBe('vessel');
  });

  it('teks tanpa petunjuk → default vessel (aman: LKP langsung ke Datum)', () => {
    expect(classifySarCaseKind(extractCaseFacts('Crew 5 orang membutuhkan pertolongan.'), 'Crew 5 orang membutuhkan pertolongan.')).toBe('vessel');
  });
});

// ============================================================================
// RENCANA KASUS KAPAL — LKP langsung ke Datum TANPA AWA/ADW
// ============================================================================

const VESSEL_TEXT = [
  'Kapal Tug Boat Bahari Jaya mengalami mats (mesin mati) dan menghanyut di perairan Selat Sunda.',
  'Koordinat LKP: 05° 30′ 00″ S – 106° 20′ 00″ E',
  'Waktu kejadian: 18 November 2026 pukul 08.00 WIB. Pencarian dimulai pada 18 November 2026',
  'pukul 14.00 WIB (Datum Time).',
  'Arus laut di lokasi : 250° / 0.5 knots',
  'Data angin dari tanggal 18 November 2026:',
  '1) 06.00       50⁰ / 5 kts',
  '2) 12.00       60⁰ / 8 kts',
  '3) 18.00       70⁰ / 6 kts',
].join('\n');

describe('rencana kasus KAPAL — LKP langsung ke Datum (tanpa AWA/ADW)', () => {
  const facts = extractCaseFacts(VESSEL_TEXT);
  const plan = buildIamsarCasePlan(facts, VESSEL_TEXT);

  it('TIDAK menghasilkan form AWA dan ADW', () => {
    const ids = plan.entries.map((e) => e.formId);
    expect(ids).not.toContain('iamsar-awa');
    expect(ids).not.toContain('iamsar-adw');
    expect(ids).toContain('iamsar-asw');
    expect(ids).toContain('iamsar-k13-datum');
  });

  it('Datum: LKP soal LANGSUNG ke lat/lng + interval drift + A.2 = waktu kejadian', () => {
    const k13 = plan.entries.find((e) => e.formId === 'iamsar-k13-datum')!;
    // 05° 30′ S = -5.5; 106° 20′ E = 106.333333…
    expect(k13.values.lat).toBe('-5.5');
    expect(k13.values.lng).toBe('106.333333');
    // 08.00 → 14.00 WIB = 6 jam
    expect(k13.values.intervalHours).toBe('6.00');
    // 08.00 WIB − 7 jam = 0100 Z, tanggal 1118 (Basarnas MMDD)
    expect(k13.values['datum.A.2-time']).toBe('0100');
    expect(k13.values['datum.A.2-date']).toBe('1118');
  });

  it('assumptions menjelaskan bahwa AWA/ADW sengaja dilewati', () => {
    const joined = plan.assumptions.join(' ');
    expect(joined).toContain('AWA/ADW dilewati');
    expect(plan.missing.join(' ')).not.toContain('ADW K-6/K-7');
  });
});

// ============================================================================
// DERIVASI OTOMATIS DATUM K-13 (datumAutoFill) — A.2/B.1 = Distress ASW,
// A.3 = ADW B.14, B.2 = Total hours ASW; engine = resolver = worksheet.
// ============================================================================

/** Store mini rantai AWA → ADW (pass 1) + ASW: hasil B.13/B.14 & Σ jam terhitung. */
function storeDenganAdwDanAsw(extra: Record<string, string> = {}): IamsarFormStore {
  return formStoreFromValues({
    // ASW: satu jendela 6 jam → Total hours (D) = 6
    'asw.A.1-r1-time': '0000',
    'asw.A.1-r1-intFrom': '0000',
    'asw.A.1-r1-intTo': '0600',
    'asw.A.1-r1-dir': '50',
    'asw.A.1-r1-spd': '5',
    // AWA: dua lapisan angin atas
    'awa.A.1-r1-alt': '0',
    'awa.A.1-r1-intFrom': '0000',
    'awa.A.1-r1-intTo': '0600',
    'awa.A.1-r1-kft': '3',
    'awa.A.1-r1-dir': '45',
    'awa.A.1-r1-spd': '10',
    'awa.A.1-r2-alt': '3000',
    'awa.A.1-r2-intFrom': '0600',
    'awa.A.1-r2-intTo': '1200',
    'awa.A.1-r2-kft': '3',
    'awa.A.1-r2-dir': '55',
    'awa.A.1-r2-spd': '20',
    // ADW pass 1: A.1 = 0650 Z 1118; A.2 = posisi insiden; B.9 = heading diketahui
    'adw.pass': 'p1',
    'adw.A.1-time': '0650',
    'adw.A.1-date': '1118',
    'adw.A.2-lat': '-6.879444',
    'adw.A.2-lng': '105.261389',
    'adw.p1.B.1': '20000',
    'adw.p1.B.2': '0',
    'adw.p1.B.4': '6',
    'adw.p1.B.5': '121',
    'adw.p1.B.9': '104',
    // TWC/LW manual (engine Datum menuntut rantai D/E lengkap — tanpa rekaan
    // default di engine, data terukur wajib dari worksheet/operator).
    twcDir: '90',
    twcSpeed: '0.5',
    twcError: '0.3',
    lwLeftDir: '40',
    lwLeftSpeed: '0.2',
    lwRightDir: '60',
    lwRightSpeed: '0.3',
    lwError: '0.1',
    aswdVeKts: '0.3',
    ...extra,
  });
}

describe('derivasi otomatis Datum K-13 dari worksheet hulu', () => {
  it('parseBasarnasDistressText: MMDD.HHMM Z / MMDD HHMM / HHMM', () => {
    expect(parseBasarnasDistressText('1118.0656 Z')).toEqual({ timeHhmm: '0656', dateMmdd: '1118' });
    expect(parseBasarnasDistressText('1118 0656')).toEqual({ timeHhmm: '0656', dateMmdd: '1118' });
    expect(parseBasarnasDistressText('0656')).toEqual({ timeHhmm: '0656', dateMmdd: null });
    expect(parseBasarnasDistressText('')).toBeNull();
    expect(parseBasarnasDistressText('2500.9999')).toBeNull();
  });

  it('datumIntervalHoursFromAsw: Σ jam ASW → B.2; 0/null → null', () => {
    const results = buildIamsarResults(storeDenganAdwDanAsw());
    expect(results.asw?.totalHours).toBe(6);
    expect(datumIntervalHoursFromAsw(results.asw)).toBe(6);
    expect(datumIntervalHoursFromAsw(null)).toBeNull();
  });

  it('engine Datum: lat/lng kosong → posisi awal = hasil ADW B.14 (bukan LKP mentah); B.2 kosong → Total hours ASW', () => {
    const store = storeDenganAdwDanAsw();
    const results = buildIamsarResults(store);
    const pass1 = results.adwPass1;
    expect(pass1?.endPos).not.toBeNull();
    // Posisi insiden (A.2) ≠ B.14 (glide + downwind displacement menggesernya).
    const input = buildDatumEngineInput(store, results);
    expect(input).not.toBeNull();
    expect(input!.startPos.lat).toBeCloseTo(pass1!.endPos!.lat, 6);
    expect(input!.startPos.lng).toBeCloseTo(pass1!.endPos!.lng, 6);
    expect(input!.driftIntervalHours).toBeCloseTo(6, 6);
  });

  it('engine Datum: isian operator MENANG atas derivasi (precedensi b.2)', () => {
    const store = storeDenganAdwDanAsw({ lat: '-6.5', lng: '105.9', intervalHours: '8.5' });
    const results = buildIamsarResults(store);
    const input = buildDatumEngineInput(store, results);
    expect(input).not.toBeNull();
    expect(input!.startPos.lat).toBeCloseTo(-6.5, 6);
    expect(input!.startPos.lng).toBeCloseTo(105.9, 6);
    expect(input!.driftIntervalHours).toBeCloseTo(8.5, 6);
  });

  it('engine Datum: heading tidak diketahui (B.14 kosong) → fallback posisi insiden A.2 ADW', () => {
    const store = storeDenganAdwDanAsw({ 'adw.p1.B.9': '' });
    const results = buildIamsarResults(store);
    expect(results.adwPass1?.endPos).toBeNull();
    const input = buildDatumEngineInput(store, results);
    expect(input).not.toBeNull();
    expect(input!.startPos.lat).toBeCloseTo(-6.879444, 6);
    expect(input!.startPos.lng).toBeCloseTo(105.261389, 6);
  });

  it('engine Datum: tanpa ADW & tanpa isian (kasus kapal belum diisi) → null (anti-rekaan)', () => {
    const store = formStoreFromValues({});
    const results = buildIamsarResults(store);
    expect(buildDatumEngineInput(store, results)).toBeNull();
  });

  it('resolver K-13: A.2/B.1 kosong = Distress Time (ADW B.13 = A.1 + B.7); A.3 = B.14 DMS; B.2 = Total hours ASW', () => {
    const store = storeDenganAdwDanAsw();
    const results = buildIamsarResults(store);
    const ctx = { store, results };
    const field = (id: string) => IAMSAR_K13_FORM.fields.find((f) => f.id === id)!;
    // B.13 pass aktif = 0650 + round(td) — samakan dengan kotak B.13 K-6.
    const td = results.adwPass1!.tdMin!;
    const totalMin = 6 * 60 + 50 + Math.floor(td + 0.5);
    const hh = String(Math.floor((totalMin % 1440) / 60)).padStart(2, '0');
    const mm = String(totalMin % 60).padStart(2, '0');
    expect(resolveK13FieldValue(field('A.2-time'), ctx)).toBe(`${hh}${mm}`);
    expect(resolveK13FieldValue(field('B.1-time'), ctx)).toBe(`${hh}${mm}`);
    expect(resolveK13FieldValue(field('A.2-date'), ctx)).toBe('1118');
    expect(resolveK13FieldValue(field('B.1-date'), ctx)).toBe('1118');
    // A.3 = hasil B.14 dalam DMS WGS-84 (format kotak tanpa huruf belahan
    // — belahan ditandai lingkaran, R2-2).
    const endPos = results.adwPass1!.endPos!;
    expect(resolveK13FieldValue(field('A.3-lat'), ctx)).toBe(formatDmsDisplay(endPos.lat, 'lat').text);
    expect(resolveK13FieldValue(field('A.3-lng'), ctx)).toBe(formatDmsDisplay(endPos.lng, 'lng').text);
    // B.2 = Total hours (D) ASW.
    expect(resolveK13FieldValue(field('B.2'), ctx)).toBe('6.00');
  });

  it('resolver K-13: isian manual datum.A.2-*/datum.B.1-*/lat/lng/intervalHours menang atas derivasi', () => {
    const store = storeDenganAdwDanAsw({
      'datum.A.2-time': '0700',
      'datum.B.1-time': '0900',
      lat: '-6.5',
      lng: '105.9',
      intervalHours: '9',
    });
    const results = buildIamsarResults(store);
    const ctx = { store, results };
    const field = (id: string) => IAMSAR_K13_FORM.fields.find((f) => f.id === id)!;
    expect(resolveK13FieldValue(field('A.2-time'), ctx)).toBe('0700');
    expect(resolveK13FieldValue(field('B.1-time'), ctx)).toBe('0900');
    expect(resolveK13FieldValue(field('A.3-lat'), ctx)).toBe('-6.5');
    expect(resolveK13FieldValue(field('B.2'), ctx)).toBe('9');
  });

  it('resolver K-13: A.2/B.1 fallback kotak Distress Time ASW bila ADW belum menghitung B.13', () => {
    const store = formStoreFromValues({
      'asw.distressTime': '1118.0656 Z',
      'asw.A.1-r1-time': '0000',
      'asw.A.1-r1-intFrom': '0000',
      'asw.A.1-r1-intTo': '0600',
      'asw.A.1-r1-dir': '50',
      'asw.A.1-r1-spd': '5',
    });
    const results = buildIamsarResults(store);
    const ctx = { store, results };
    const field = (id: string) => IAMSAR_K13_FORM.fields.find((f) => f.id === id)!;
    expect(resolveK13FieldValue(field('A.2-time'), ctx)).toBe('0656');
    expect(resolveK13FieldValue(field('A.2-date'), ctx)).toBe('1118');
    expect(resolveK13FieldValue(field('B.1-time'), ctx)).toBe('0656');
    expect(resolveK13FieldValue(field('B.1-date'), ctx)).toBe('1118');
    expect(resolveK13FieldValue(field('B.2'), ctx)).toBe('6.00');
  });
});
