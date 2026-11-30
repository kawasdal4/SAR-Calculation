/**
 * UJI E2E BARIS DATUM WORKSHEET TERLAMPIR (keluhan operator "masih ada yang
 * kosong" — screenshot L-18 EA generalized: Latitude/Longitude/Time/Total
 * probable error (E) kosong).
 *
 * Peta instruksi operator (baris Datum worksheet terlampir):
 *  - Datum Latitude  = titik G.1 worksheet Datum K-13 (datum kiri, engine);
 *  - Datum Longitude = pasangan titik G.1 (L-18 satu titik datum; pasangan
 *    penuh G.1/G.2 tampil di header Datum left/right L-1/L-4/L-7);
 *  - Time            = waktu DATUM format Basarnas "DDHHMM Z" (L-18) dan
 *    "MMDD.HHMM Z" (kotak Date/time L-1/L-4/L-7);
 *  - Total probable error of position (E) = H.2 worksheet Datum K-13.
 *
 * Alur diuji PERSIS seperti aplikasi: buildIamsarCasePlan (sintesis
 * deterministik — jalur yang mengisi worksheet hulu saat operator upload
 * soal) → merge values ke store (bridge) → buildIamsarResults (engine) →
 * resolver tiap worksheet. Rantai butuh ASW + ADW + TWC K-22 + LW K-28 +
 * K-13 + Total E — melewatkan salah satu membuat baris Datum kosong (root
 * cause keluhan: instruksi model dulu tidak menyebut K-22/K-28).
 */
import { describe, expect, test } from 'bun:test';
import {
  buildIamsarCasePlan,
  injectIamsarIdentityIntoCalls,
} from '../src/lib/ai/iamsarCasePlan';
import { extractCaseFacts } from '../src/lib/ai/caseTextEnrich';
import {
  defaultIamsarFormStore,
  buildIamsarResults,
  type IamsarFormStore,
} from '../src/lib/sar/iamsarFormState';
import { IAMSAR_FORM_REGISTRY } from '../src/methods/iamsar/forms/registry';
import { resolveK13FieldValue } from '../src/methods/iamsar/forms/k13';
import { resolveL1FieldValue, resolveL7FieldValue, resolveL18FieldValue } from '../src/methods/iamsar/forms/lResolvers';
import { formatDmsDisplay } from '../src/methods/iamsar/forms/overlay';
import type { IamsarResolveContext } from '../src/methods/iamsar/forms/types';

/** Teks inti soal PK-TAL (Final Test XL 2026) — verbatim, satu fixture. */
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

/** Store hasil apply rencana (persis jalur bridge: merge values per form). */
function storeFromPlan(text: string): { store: IamsarFormStore; plan: ReturnType<typeof buildIamsarCasePlan> } {
  const facts = extractCaseFacts(text);
  const plan = buildIamsarCasePlan(facts, text);
  // Identitas diinjeksi ke panggilan (route) — client merge seluruh values.
  const calls = plan.entries.map((e) => ({
    name: 'set_iamsar_fields',
    arguments: { formId: e.formId, values: e.values },
  }));
  injectIamsarIdentityIntoCalls(calls, plan.identity);
  const store = defaultIamsarFormStore();
  for (const c of calls) {
    const args = c.arguments as { formId: string; values: Record<string, string> };
    store.values = { ...store.values, ...args.values };
  }
  return { store, plan };
}

function fieldOf(formId: string, fieldId: string) {
  const entry = IAMSAR_FORM_REGISTRY[formId];
  expect(entry).toBeDefined();
  const field = entry.def.fields.find((f) => f.id === fieldId);
  expect(field).toBeDefined();
  return field!;
}

describe('baris Datum worksheet terlampir terisi utuh dari rencana kasus (E2E)', () => {
  const { store, plan } = storeFromPlan(PK_TAL_TEXT);
  const results = buildIamsarResults(store);
  const ctx: IamsarResolveContext = { store, results };

  test('rencana sintesis mencakup rantai Datum UTUH (termasuk TWC K-22 & LW K-28)', () => {
    const ids = plan.entries.map((e) => e.formId);
    for (const id of [
      'iamsar-asw',
      'iamsar-adw',
      'iamsar-twc',
      'iamsar-lw',
      'iamsar-k13-datum',
      'iamsar-total-e',
    ]) {
      expect(ids).toContain(id);
    }
    expect(plan.missing).toHaveLength(0);
  });

  test('engine Datum menghitung G.1/G.2/H.2 dari worksheet hulu', () => {
    expect(results.datum).not.toBeNull();
    expect(results.twc?.selected).not.toBeNull();
    expect(results.lw?.left).not.toBeNull();
  });

  test('K-13: kotak G.1/G.2 (DMS) dan H.2 (E) terisi hasil engine', () => {
    const datum = results.datum!;
    const resolve = (id: string) => resolveK13FieldValue(fieldOf('iamsar-k13-datum', id), ctx);
    expect(resolve('G.1-lat')).toBe(formatDmsDisplay(datum.datumLeft.lat, 'lat').text);
    expect(resolve('G.1-lng')).toBe(formatDmsDisplay(datum.datumLeft.lng, 'lng').text);
    expect(resolve('G.2-lat')).toBe(formatDmsDisplay(datum.datumRight.lat, 'lat').text);
    expect(resolve('G.2-lng')).toBe(formatDmsDisplay(datum.datumRight.lng, 'lng').text);
    expect(resolve('H.2')).toBe(datum.e.E.toFixed(2));
    for (const id of ['G.1-lat', 'G.1-lng', 'G.2-lat', 'G.2-lng', 'H.2']) {
      expect(resolve(id)).not.toBe('');
    }
  });

  test('L-18 (EA generalized): baris Datum Latitude/Longitude/Time/E terisi penuh', () => {
    const datum = results.datum!;
    const resolve = (id: string) => resolveL18FieldValue(fieldOf('iamsar-ea-gen', id), ctx);
    // Latitude/Longitude = titik G.1 worksheet Datum (DMS tanpa belahan —
    // belahan dilingkari template), persis kotak G.1 K-13.
    expect(resolve('datum-lat')).toBe(formatDmsDisplay(datum.datumLeft.lat, 'lat').text);
    expect(resolve('datum-lng')).toBe(formatDmsDisplay(datum.datumLeft.lng, 'lng').text);
    // Time = waktu SAJA format "HHMM Z" (permintaan operator — bukan DTG 6 digit).
    expect(resolve('datum-time')).toMatch(/^\d{4} Z$/);
    expect(resolve('datum-time')).toBe('0700 Z');
    // Total probable error of position (E) = H.2 worksheet Datum K-13.
    expect(resolve('datum-e')).toBe(datum.e.E.toFixed(2));
  });

  test('L-1/L-7: Datum left = G.1, Datum right = G.2, Date/time = Basarnas', () => {
    const datum = results.datum!;
    for (const [formId, resolve] of [
      ['iamsar-zta', resolveL1FieldValue],
      ['iamsar-ea', resolveL7FieldValue],
    ] as const) {
      const res = (id: string) => resolve(fieldOf(formId, id), ctx);
      expect(res('datum-left-lat')).toBe(formatDmsDisplay(datum.datumLeft.lat, 'lat').text);
      expect(res('datum-left-lng')).toBe(formatDmsDisplay(datum.datumLeft.lng, 'lng').text);
      expect(res('datum-right-lat')).toBe(formatDmsDisplay(datum.datumRight.lat, 'lat').text);
      expect(res('datum-right-lng')).toBe(formatDmsDisplay(datum.datumRight.lng, 'lng').text);
      // Kotak "Date/time" = tanggal-jam DATUM format Basarnas "MMDD.HHMM Z".
      expect(res('date-time')).toMatch(/^\d{4}\.\d{4} Z$/);
    }
  });

  test('ketikan operator/AI pada kotak Datum tetap menang (aturan b.2)', () => {
    const manual = defaultIamsarFormStore();
    manual.values = { ...store.values, 'eg.lat': "06° 30' 50\"", 'eg.e': '2.5' };
    const ctxManual: IamsarResolveContext = { store: manual, results };
    expect(resolveL18FieldValue(fieldOf('iamsar-ea-gen', 'datum-lat'), ctxManual)).toBe("06° 30' 50\"");
    expect(resolveL18FieldValue(fieldOf('iamsar-ea-gen', 'datum-e'), ctxManual)).toBe('2.5');
  });
});

describe('fakta arus variasi laju-dulu (penguat rantai TWC K-22)', () => {
  test('"Arus laut 0,8 knot ke arah 070°" terbaca → TWC masuk rencana', () => {
    const facts = extractCaseFacts('Arus laut 0,8 knot ke arah 070°. Angin 250°/12 kt.');
    expect(facts.current?.value).toEqual({ dirToDeg: 70, speedKts: 0.8 });
  });

  test('pola arah-dulu kanonik tetap terbaca', () => {
    const facts = extractCaseFacts('Arus laut di lokasi : 250⁰ / 0,3 knots');
    expect(facts.current?.value).toEqual({ dirToDeg: 250, speedKts: 0.3 });
  });

  test('tanpa kalimat arus → fakta arus tidak dikarang', () => {
    const facts = extractCaseFacts('Angin 250°/12 kt, visibilitas 5 km.');
    expect(facts.current).toBeUndefined();
  });
});
