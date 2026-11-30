/**
 * DATE/TIME + DATUM LEFT/RIGHT WORKSHEET TERLAMPIR IAMSAR (permintaan
 * operator — kelanjutan header identitas):
 *  1. Kotak "Date/time" (tanggal-jam DATUM) L-1 (387) / L-4 (390) / L-7 (393)
 *     terikat kunci BERSAMA `id.dateTime` — satu tulisan mengisi ketiganya;
 *     kosong = derivasi Datum Time ASW (asw.datumTime, format Basarnas
 *     "MMDD.HHMM Z"); ketikan operator/AI/kartu konfirmasi menang (b.2).
 *  2. Datum left/right L-1 & L-4 = koordinat G.1/G.2 worksheet Datum K-13
 *     (hasil engine, DMS tanpa huruf belahan) saat kotak kosong — pola
 *     identik L-7.
 *  3. Kartu pilihan Datum time kolom chat: usulan AI (asw.datumTime) dan
 *     kandidat distress + interval (addBasarnasDtgHours) — nilai terpilih
 *     ditulis eksplisit ke id.dateTime.
 *  4. AI: id.dateTime sah pada FORM MANA PUN (kunci bersama), dinormalkan
 *     ke Basarnas DTG; splitIamsarFieldsCall merutekannya ke form pemilik.
 */
import { describe, expect, test } from 'bun:test';
import { IAMSAR_FORM_REGISTRY } from '../src/methods/iamsar/forms/registry';
import { IAMSAR_L1_FORM } from '../src/methods/iamsar/forms/l1';
import { IAMSAR_L4_FORM } from '../src/methods/iamsar/forms/l4';
import { IAMSAR_L7_FORM } from '../src/methods/iamsar/forms/l7';
import { resolveL1FieldValue, resolveL4FieldValue, resolveL7FieldValue } from '../src/methods/iamsar/forms/lResolvers';
import {
  IAMSAR_DATUM_DATE_TIME_KEY,
  basarnasTodayMmdd,
  deriveIamsarDatumDateTime,
  deriveIamsarIdentityHeader,
} from '../src/methods/iamsar/forms/identityHeader';
import { computeOverlayItems, formatDmsDisplay } from '../src/methods/iamsar/forms/overlay';
import { computeMarineDatum } from '../src/methods/iamsar/datum';
import { IAMSAR_WS1_DEFAULTS, buildMarineDatumInput } from '../src/lib/sar/iamsarWs1State';
import {
  defaultIamsarFormStore,
  formStoreFromValues,
  resultsWithDatum,
  type IamsarFormStore,
} from '../src/lib/sar/iamsarFormState';
import {
  parseIamsarFieldsArgs,
  setIamsarFieldsToolDescription,
  splitIamsarFieldsCall,
  IAMSAR_FORCED_RETRY_INSTRUCTION,
} from '../src/lib/ai/tools/iamsarFields';
import { addBasarnasDtgHours } from '../src/lib/sar/iamsarAswIntervals';

/** Datum golden App. Q (persis fixture uji header identitas). */
const GOLDEN_DATUM = computeMarineDatum(buildMarineDatumInput(IAMSAR_WS1_DEFAULTS)!);

function resolveL1(id: string, store: IamsarFormStore, results = resultsWithDatum(null)): string {
  const field = IAMSAR_L1_FORM.fields.find((f) => f.id === id)!;
  return resolveL1FieldValue(field, { store, results });
}

function resolveL4(id: string, store: IamsarFormStore, results = resultsWithDatum(null)): string {
  const field = IAMSAR_L4_FORM.fields.find((f) => f.id === id)!;
  return resolveL4FieldValue(field, { store, results });
}

function resolveL7(id: string, store: IamsarFormStore, results = resultsWithDatum(null)): string {
  const field = IAMSAR_L7_FORM.fields.find((f) => f.id === id)!;
  return resolveL7FieldValue(field, { store, results });
}

// ---------------------------------------------------------------------------
// Registry — kotak Date/time kunci bersama id.dateTime
// ---------------------------------------------------------------------------

describe('Registry — kotak Date/time kunci bersama id.dateTime', () => {
  test('L-1/L-4/L-7 terikat id.dateTime (input, halaman 387/390/393)', () => {
    const expected: Array<[string, string, number]> = [
      ['iamsar-zta', 'date-time', 387],
      ['iamsar-wdd', 'date-time', 390],
      ['iamsar-ea', 'date-time', 393],
    ];
    for (const [formId, fieldId, page] of expected) {
      const field = IAMSAR_FORM_REGISTRY[formId].def.fields.find((f) => f.id === fieldId);
      expect(field).toBeDefined();
      expect(field?.kind).toBe('input');
      expect(field?.storeKey).toBe(IAMSAR_DATUM_DATE_TIME_KEY);
      expect(field?.page).toBe(page);
    }
  });

  test('kunci lama per form (zta/wdd/ea.dateTime) tidak ada lagi (mirror satu store)', () => {
    for (const [, entry] of Object.entries(IAMSAR_FORM_REGISTRY)) {
      for (const legacy of ['zta.dateTime', 'wdd.dateTime', 'ea.dateTime']) {
        expect(entry.def.fields.find((f) => f.storeKey === legacy)).toBeUndefined();
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Derivasi Date/time dari Datum Time ASW
// ---------------------------------------------------------------------------

describe('deriveIamsarDatumDateTime — format Basarnas "MMDD.HHMM Z"', () => {
  test('DTG lengkap → apa adanya (idempoten)', () => {
    expect(deriveIamsarDatumDateTime(() => '1118.1400 Z')).toBe('1118.1400 Z');
    expect(deriveIamsarDatumDateTime(() => '1118 1400')).toBe('1118.1400 Z');
  });

  test('jam saja → tanggal dari tanggal kasus worksheet hulu', () => {
    const get = (key: string): string => (key === 'asw.datumTime' ? '1400' : key === 'asw.distressTime' ? '1118.0656 Z' : '');
    expect(deriveIamsarDatumDateTime(get)).toBe('1118.1400 Z');
  });

  test('jam saja tanpa tanggal hulu → tanggal saat input (Basarnas)', () => {
    expect(deriveIamsarDatumDateTime(() => '1400')).toBe(`${basarnasTodayMmdd()}.1400 Z`);
  });

  test('Datum Time belum ada → kosong tanpa rekaan', () => {
    expect(deriveIamsarDatumDateTime(() => '')).toBe('');
  });

  test('deriveIamsarIdentityHeader("date-time") memakai derivasi yang sama', () => {
    const get = (key: string): string => (key === 'asw.datumTime' ? '0307.0915 Z' : '');
    expect(deriveIamsarIdentityHeader('date-time', get)).toBe('0307.0915 Z');
  });
});

// ---------------------------------------------------------------------------
// Resolver L-1/L-4/L-7 — Date/time + Datum left/right G.1/G.2
// ---------------------------------------------------------------------------

describe('L-1 (Zta) — Date/time + Datum left/right', () => {
  test('Date/time kosong → derivasi Datum Time ASW (analisis AI)', () => {
    const store = formStoreFromValues({ 'asw.datumTime': '1118.1400 Z' });
    expect(resolveL1('date-time', store)).toBe('1118.1400 Z');
  });

  test('id.dateTime operator/kartu konfirmasi menang (aturan b.2)', () => {
    const store = formStoreFromValues({
      'asw.datumTime': '1118.1400 Z',
      [IAMSAR_DATUM_DATE_TIME_KEY]: '1118.1530 Z',
    });
    expect(resolveL1('date-time', store)).toBe('1118.1530 Z');
  });

  test('Datum left/right = G.1/G.2 worksheet Datum (DMS tanpa belahan)', () => {
    const store = defaultIamsarFormStore();
    const results = resultsWithDatum(GOLDEN_DATUM);
    expect(resolveL1('datum-left-lat', store, results)).toBe(formatDmsDisplay(GOLDEN_DATUM.datumLeft.lat, 'lat').text);
    expect(resolveL1('datum-left-lng', store, results)).toBe(formatDmsDisplay(GOLDEN_DATUM.datumLeft.lng, 'lng').text);
    expect(resolveL1('datum-right-lat', store, results)).toBe(formatDmsDisplay(GOLDEN_DATUM.datumRight.lat, 'lat').text);
    expect(resolveL1('datum-right-lng', store, results)).toBe(formatDmsDisplay(GOLDEN_DATUM.datumRight.lng, 'lng').text);
    // Tanpa hasil engine → kosong (tidak direkaan).
    expect(resolveL1('datum-left-lat', store, resultsWithDatum(null))).toBe('');
    // Huruf belahan TIDAK diketik di kotak (dilingkari template).
    expect(resolveL1('datum-left-lat', store, results)).not.toMatch(/[NSEW]$/);
  });

  test('ketikan operator pada koordinat menang atas engine (aturan b.2)', () => {
    const store = formStoreFromValues({ 'zta.leftLat': '06° 30\' 50"' });
    expect(resolveL1('datum-left-lat', store, resultsWithDatum(GOLDEN_DATUM))).toBe('06° 30\' 50"');
  });

  test('overlay: derivasi ikut tergambar di halaman 387 (layar = ekspor)', () => {
    const store = formStoreFromValues({
      'asw.datumTime': '1118.1400 Z',
      'id.searchObject': 'PK-TAL B737-500',
    });
    const { items } = computeOverlayItems(IAMSAR_L1_FORM, store, resultsWithDatum(GOLDEN_DATUM), resolveL1FieldValue);
    const byField = new Map(
      items.filter((it) => it.kind === 'text').map((it) => [(it as { fieldId: string }).fieldId, (it as { text: string }).text]),
    );
    expect(byField.get('date-time')).toBe('1118.1400 Z');
    expect(byField.get('search-object')).toBe('PK-TAL B737-500');
    expect(byField.get('datum-left-lat')).toBe(formatDmsDisplay(GOLDEN_DATUM.datumLeft.lat, 'lat').text);
  });
});

describe('L-4 (WDD) — Date/time + Datum left/right G.1/G.2', () => {
  test('Date/time derivasi + Datum left/right engine', () => {
    const store = formStoreFromValues({ 'asw.datumTime': '1118.1400 Z' });
    const results = resultsWithDatum(GOLDEN_DATUM);
    expect(resolveL4('date-time', store, results)).toBe('1118.1400 Z');
    expect(resolveL4('datum-left-lat', store, results)).toBe(formatDmsDisplay(GOLDEN_DATUM.datumLeft.lat, 'lat').text);
    expect(resolveL4('datum-right-lng', store, results)).toBe(formatDmsDisplay(GOLDEN_DATUM.datumRight.lng, 'lng').text);
    expect(resolveL4('datum-left-lat', store, resultsWithDatum(null))).toBe('');
  });

  test('id.dateTime manual menang', () => {
    const store = formStoreFromValues({ [IAMSAR_DATUM_DATE_TIME_KEY]: '1121.0600 Z' });
    expect(resolveL4('date-time', store)).toBe('1121.0600 Z');
  });
});

describe('L-7 (EA) — Date/time derivasi (regresi)', () => {
  test('Date/time kosong → derivasi Datum Time ASW; manual menang', () => {
    const store = formStoreFromValues({ 'asw.datumTime': '0307.0915 Z' });
    expect(resolveL7('date-time', store)).toBe('0307.0915 Z');
    const manual = formStoreFromValues({
      'asw.datumTime': '0307.0915 Z',
      [IAMSAR_DATUM_DATE_TIME_KEY]: '0307.1000 Z',
    });
    expect(resolveL7('date-time', manual)).toBe('0307.1000 Z');
  });
});

// ---------------------------------------------------------------------------
// AI — id.dateTime sah di form mana pun + normalisasi Basarnas + routing
// ---------------------------------------------------------------------------

describe('AI — kunci bersama id.dateTime via set_iamsar_fields', () => {
  test('sah pada form pemilik + dinormalkan ke Basarnas DTG', () => {
    const parsed = parseIamsarFieldsArgs({
      formId: 'iamsar-zta',
      values: { [IAMSAR_DATUM_DATE_TIME_KEY]: '18 November 2026 14.00 UTC' },
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.applied.values[IAMSAR_DATUM_DATE_TIME_KEY]).toBe('1118.1400 Z');
  });

  test('sah pada FORM MANA PUN (kunci bersama identitas header)', () => {
    const parsed = parseIamsarFieldsArgs({
      formId: 'iamsar-awa',
      values: { [IAMSAR_DATUM_DATE_TIME_KEY]: '1118.1400 Z' },
    });
    expect(parsed.ok).toBe(true);
  });

  test('splitIamsarFieldsCall merutekan id.dateTime ke form pemiliknya', () => {
    const parts = splitIamsarFieldsCall({
      formId: 'iamsar-awa',
      values: { [IAMSAR_DATUM_DATE_TIME_KEY]: '1118.1400 Z' },
    });
    const owners = parts.map((p) => p.formId).sort();
    // Continuation sheet L-1 (addendum §1 — halaman asli 387 lembar 2..6)
    // mewarisi kotak Date/time lembar pertama → ikut menerima kunci bersama.
    const continuation = owners.filter((id) => /^iamsar-zta-s\d+$/.test(id));
    expect(continuation).toEqual(['iamsar-zta-s2', 'iamsar-zta-s3', 'iamsar-zta-s4', 'iamsar-zta-s5', 'iamsar-zta-s6']);
    expect(owners.filter((id) => !/^iamsar-zta-s\d+$/.test(id))).toEqual([
      'iamsar-ea', 'iamsar-wdd', 'iamsar-zta',
    ]);
    for (const part of parts) {
      expect(part.values[IAMSAR_DATUM_DATE_TIME_KEY]).toBe('1118.1400 Z');
    }
  });

  test('deskripsi tool + instruksi paksa memuat panduan id.dateTime/kartu Datum time', () => {
    const description = setIamsarFieldsToolDescription();
    expect(description).toContain('id.dateTime');
    expect(description).toContain('DATUM TIME');
    expect(IAMSAR_FORCED_RETRY_INSTRUCTION).toContain('id.dateTime');
  });
});

// ---------------------------------------------------------------------------
// Kartu Datum time — kandidat distress + interval
// ---------------------------------------------------------------------------

describe('addBasarnasDtgHours — kandidat distress + interval drift', () => {
  test('penjumlahan sederhana dalam satu hari', () => {
    expect(addBasarnasDtgHours('1118.0656 Z', 3)).toBe('1118.0956 Z');
    expect(addBasarnasDtgHours('1118.0656 Z', 0.25)).toBe('1118.0711 Z');
  });

  test('rollover tengah malam → tanggal naik satu', () => {
    expect(addBasarnasDtgHours('1118.2300 Z', 2)).toBe('1119.0100 Z');
    expect(addBasarnasDtgHours('1118.0656 Z', 18.75)).toBe('1119.0141 Z');
  });

  test('rollover lintas bulan (30 Nov + 6 jam → 1 Des)', () => {
    expect(addBasarnasDtgHours('1130.2000 Z', 6)).toBe('1201.0200 Z');
  });

  test('input tidak valid → null', () => {
    expect(addBasarnasDtgHours('', 1)).toBeNull();
    expect(addBasarnasDtgHours('bukan tanggal', 1)).toBeNull();
    expect(addBasarnasDtgHours('1118.0656 Z', -1)).toBeNull();
    expect(addBasarnasDtgHours('1310.0000 Z', 1)).toBeNull(); // bulan 13
  });
});
