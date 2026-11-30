/**
 * WORKSHEET TERLAMPIR L-18 — "Effort allocation worksheet for optimal
 * search of a generalized distribution" (hlm 404): baris Datum terisi
 * otomatis (permintaan operator):
 *  1. Latitude/Longitude = koordinat titik G.1 worksheet Datum K-13
 *     (halaman L-18 hanya memuat SATU pasang kotak Datum → titik G.1,
 *     pola kotak Datum left L-7);
 *  2. Time = waktu DATUM format DTG Basarnas "DDHHMM Z" (kotak sempit
 *     kalibrasi B5) — dari kunci bersama id.dateTime (kartu Datum time
 *     kolom chat) / Datum Time ASW hasil analisis AI asisten;
 *  3. Total probable error of position E = H.2 worksheet Datum K-13 (NM);
 *  4. Ketikan operator/AI selalu menang (aturan b.2); tanpa engine →
 *     kosong (tidak direkaan);
 *  5. Header Case number "01" / Date tanggal saat input tetap berlaku.
 */
import { describe, expect, test } from 'bun:test';
import { IAMSAR_L18_FORM } from '../src/methods/iamsar/forms/l18';
import { resolveL18FieldValue } from '../src/methods/iamsar/forms/lResolvers';
import { deriveIamsarDatumTimeDtg } from '../src/methods/iamsar/forms/identityHeader';
import { computeOverlayItems, formatDmsDisplay } from '../src/methods/iamsar/forms/overlay';
import { fitFillText, fillMaxWidth, FILL_FONT_MIN } from '../src/methods/iamsar/forms/styleGuide';
import { computeMarineDatum } from '../src/methods/iamsar/datum';
import { IAMSAR_WS1_DEFAULTS, buildMarineDatumInput } from '../src/lib/sar/iamsarWs1State';
import {
  defaultIamsarFormStore,
  formStoreFromValues,
  resultsWithDatum,
  type IamsarFormStore,
} from '../src/lib/sar/iamsarFormState';

/** Datum golden App. Q — sumber G.1 (datum kiri) & H.2 untuk derivasi. */
const GOLDEN_DATUM = computeMarineDatum(buildMarineDatumInput(IAMSAR_WS1_DEFAULTS)!);

function resolve(id: string, store: IamsarFormStore, results = resultsWithDatum(null)): string {
  const field = IAMSAR_L18_FORM.fields.find((f) => f.id === id)!;
  return resolveL18FieldValue(field, { store, results });
}

// ---------------------------------------------------------------------------
// Registry — kotak terikat kunci yang benar (input dua arah, editable)
// ---------------------------------------------------------------------------

describe('Registry L-18 (EA generalized, hlm 404) — baris Datum', () => {
  test('4 kotak Datum terikat kunci eg.* + header/Search object kunci id.*', () => {
    const expected: Array<[string, string]> = [
      ['header-case-title', 'id.caseTitle'],
      ['header-case-number', 'id.caseNumber'],
      ['header-date', 'id.date'],
      ['datum-lat', 'eg.lat'],
      ['datum-lng', 'eg.lng'],
      ['datum-time', 'eg.time'],
      ['datum-e', 'eg.e'],
      ['search-object', 'id.searchObject'],
    ];
    for (const [fieldId, storeKey] of expected) {
      const field = IAMSAR_L18_FORM.fields.find((f) => f.id === fieldId);
      expect(field, fieldId).toBeDefined();
      expect(field?.kind, fieldId).toBe('input');
      expect(field?.storeKey, fieldId).toBe(storeKey);
      expect(field?.page, fieldId).toBe(404);
    }
  });
});

// ---------------------------------------------------------------------------
// Derivasi baris Datum — sumber engine Datum K-13 (G.1 & H.2)
// ---------------------------------------------------------------------------

describe('Derivasi baris Datum L-18 — engine Datum K-13', () => {
  test('Latitude/Longitude = titik G.1 (datum kiri); E = H.2 (2 desimal)', () => {
    const store = defaultIamsarFormStore();
    const results = resultsWithDatum(GOLDEN_DATUM);
    expect(resolve('datum-lat', store, results)).toBe(
      formatDmsDisplay(GOLDEN_DATUM.datumLeft.lat, 'lat').text,
    );
    expect(resolve('datum-lng', store, results)).toBe(
      formatDmsDisplay(GOLDEN_DATUM.datumLeft.lng, 'lng').text,
    );
    expect(resolve('datum-e', store, results)).toBe(GOLDEN_DATUM.e.E.toFixed(2));
  });

  test('E identik dengan kotak H.2 worksheet Datum (satu sumber engine)', () => {
    // resolveK13FieldValue 'H.2' = result.e.E.toFixed(2) — L-18 memakai
    // hasil engine yang sama persis.
    const store = defaultIamsarFormStore();
    const results = resultsWithDatum(GOLDEN_DATUM);
    expect(resolve('datum-e', store, results)).toBe(GOLDEN_DATUM.e.E.toFixed(2));
  });

  test('ketikan operator/AI menang atas derivasi (aturan b.2)', () => {
    const results = resultsWithDatum(GOLDEN_DATUM);
    const manual = formStoreFromValues({
      'eg.lat': '06° 30\' 50"',
      'eg.lng': '107° 25\' 12"',
      'eg.time': '190700 Z',
      'eg.e': '12.34',
    });
    expect(resolve('datum-lat', manual, results)).toBe("06° 30' 50\"");
    expect(resolve('datum-lng', manual, results)).toBe("107° 25' 12\"");
    expect(resolve('datum-time', manual, results)).toBe('190700 Z');
    expect(resolve('datum-e', manual, results)).toBe('12.34');
  });

  test('tanpa engine Datum → kotak koordinat/E kosong (tidak direkaan)', () => {
    const store = defaultIamsarFormStore();
    expect(resolve('datum-lat', store)).toBe('');
    expect(resolve('datum-lng', store)).toBe('');
    expect(resolve('datum-e', store)).toBe('');
  });
});

// ---------------------------------------------------------------------------
// Time baris Datum — DTG Basarnas "DDHHMM Z"
// ---------------------------------------------------------------------------

describe('Time baris Datum L-18 — waktu saja "HHMM Z" (permintaan operator)', () => {
  test('kunci bersama id.dateTime (pilihan kartu Datum time chat) → waktu saja', () => {
    const store = formStoreFromValues({ 'id.dateTime': '1119.0700 Z' });
    expect(resolve('datum-time', store)).toBe('0700 Z');
    expect(deriveIamsarDatumTimeDtg((k) => store.values[k] ?? '')).toBe('0700 Z');
  });

  test('Datum Time ASW hasil analisis AI → waktu saja', () => {
    const store = formStoreFromValues({ 'asw.datumTime': '1119.0700 Z' });
    expect(resolve('datum-time', store)).toBe('0700 Z');
  });

  test('frasa DDG soal "TW 1115 0700 Z" → jam terakhir frasa ("0700 Z")', () => {
    // "TW 1115" adalah Time Word (jam acuan DDG), BUKAN tanggal — permintaan
    // operator: yang diisikan kotak Time hanya waktunya.
    const store = formStoreFromValues({ 'id.dateTime': 'Datum time: TW 1115 0700 Z' });
    expect(resolve('datum-time', store)).toBe('0700 Z');
  });

  test('jam saja → tetap "HHMM Z" (tanpa hari DTG 6 digit)', () => {
    const store = formStoreFromValues({
      'asw.datumTime': '0700',
      'asw.distressTime': '1118.0656 Z',
    });
    expect(resolve('datum-time', store)).toBe('0700 Z');
  });

  test('jam saja tanpa tanggal kasus → "HHMM Z" tanpa hari', () => {
    const store = formStoreFromValues({ 'asw.datumTime': '07:00' });
    expect(resolve('datum-time', store)).toBe('0700 Z');
  });

  test('belum ada Datum time → kosong (tidak direkaan)', () => {
    expect(resolve('datum-time', defaultIamsarFormStore())).toBe('');
  });

  test('DTG "DDHHMM Z" muat pada kotak Time L-18 (kalibrasi B5, noUnit)', () => {
    const field = IAMSAR_L18_FORM.fields.find((f) => f.id === 'datum-time')!;
    const boxW = field.line.x1 - field.line.x0;
    const fit = fitFillText('190700 Z', fillMaxWidth(boxW, field.noUnit === true));
    expect(fit.fits).toBe(true);
    // Format panjang "MMDD.HHMM Z" tidak muat pada floor normal 8,5 pt —
    // kalibrasi B5-rev: tetap digambar tanpa dipotong pada floor absolut
    // FILL_FONT_ABS_MIN (4,5 pt).
    const longFit = fitFillText('1119.0700 Z', fillMaxWidth(boxW, field.noUnit === true));
    expect(longFit.fits).toBe(true);
    expect(longFit.size).toBeLessThanOrEqual(FILL_FONT_MIN);
  });
});

// ---------------------------------------------------------------------------
// Overlay hlm 404 — baris Datum tergambar (layar = ekspor, aturan B.10)
// ---------------------------------------------------------------------------

describe('Overlay L-18 hlm 404 — baris Datum tergambar tanpa overflow', () => {
  test('kasus lengkap: header + 4 kotak Datum tampil; nol peringatan overflow', () => {
    const base = defaultIamsarFormStore();
    const store: IamsarFormStore = {
      ...base,
      pristine: false, // kasus berjalan — derivasi & hasil engine digambar
      values: {
        ...base.values,
        'asw.datumTime': '1119.0700 Z',
        'id.caseTitle': 'PK-TAL Lost Contact',
        'id.caseNumber': '01',
        'id.date': '1119',
        'id.searchObject': 'Life raft (6 person capacity)',
      },
    };
    const { items, warnings } = computeOverlayItems(
      IAMSAR_L18_FORM,
      store,
      resultsWithDatum(GOLDEN_DATUM),
      resolveL18FieldValue,
    );
    const byField = new Map(
      items
        .filter((it) => it.kind === 'text')
        .map((it) => [(it as { fieldId: string }).fieldId, (it as { text: string }).text]),
    );
    expect(byField.get('header-case-title')).toBe('PK-TAL Lost Contact');
    expect(byField.get('header-case-number')).toBe('01');
    expect(byField.get('header-date')).toBeTruthy();
    expect(byField.get('datum-lat')).toBe(
      formatDmsDisplay(GOLDEN_DATUM.datumLeft.lat, 'lat').text,
    );
    expect(byField.get('datum-lng')).toBe(
      formatDmsDisplay(GOLDEN_DATUM.datumLeft.lng, 'lng').text,
    );
    expect(byField.get('datum-time')).toBe('0700 Z');
    expect(byField.get('datum-e')).toBe(GOLDEN_DATUM.e.E.toFixed(2));
    expect(warnings.filter((w) => w.kind === 'overflow').map((w) => w.fieldId)).toEqual([]);
  });

  test('store bersih pristine tanpa engine: TIDAK ada yang tergambar (tanpa default "01"/Date)', () => {
    const { items } = computeOverlayItems(
      IAMSAR_L18_FORM,
      defaultIamsarFormStore(),
      resultsWithDatum(null),
      resolveL18FieldValue,
    );
    const byField = new Map(
      items
        .filter((it) => it.kind === 'text')
        .map((it) => [(it as { fieldId: string }).fieldId, (it as { text: string }).text]),
    );
    // Kondisi bersih (permintaan operator): store pristine → TIDAK ada yang
    // tergambar — tanpa default '01'/tanggal, tanpa seed statis, tanpa hasil
    // engine. Ketentuan derivasi kembali begitu kasus diekstraksi (pristine
    // false).
    expect(byField.get('header-case-number')).toBeUndefined();
    expect(byField.get('header-date')).toBeUndefined();
    expect(byField.get('datum-lat')).toBeUndefined();
    expect(byField.get('datum-lng')).toBeUndefined();
    expect(byField.get('datum-time')).toBeUndefined();
    expect(byField.get('datum-e')).toBeUndefined();
  });
});
