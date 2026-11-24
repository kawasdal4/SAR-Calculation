/**
 * Verifikasi bug #1: lingkaran belahan B.14/C.12 pada worksheet ADW.
 * Store berisi A.2 (S/E) + pass 1 pesawat lengkap → computeOverlayItems
 * harus menghasilkan item 'circle' untuk B.14-lat-S dan B.14-lng-E.
 */
import { IAMSAR_ADW_FORM } from '../SAR-Calculation/src/methods/iamsar/forms/adw';
import { computeOverlayItems } from '../SAR-Calculation/src/methods/iamsar/forms/overlay';
import { resolveAdwFieldValue } from '../SAR-Calculation/src/methods/iamsar/forms/adw';
import { buildIamsarResults, formStoreFromValues } from '../SAR-Calculation/src/lib/sar/iamsarFormState';

const store = formStoreFromValues({
  'adw.A.2-lat': "-6° 12' 34\" S",
  'adw.A.2-lng': "105° 51' 22\" E",
  'adw.A.1-time': '0300',
  'adw.A.1-date': '1118',
  'adw.pass': 'p1',
  'adw.p1.B.1': '8000',
  'adw.p1.B.2': '0',
  'adw.p1.B.4': '12',
  'adw.p1.B.5': '120',
  'adw.p1.B.9': '090',
  'awa.A.1-r1-alt': '0',
  'awa.A.1-r1-intFrom': '4000',
  'awa.A.1-r1-intTo': '0',
  'awa.A.1-r1-kft': '4',
  'awa.A.1-r1-dir': '250',
  'awa.A.1-r1-spd': '15',
  'awa.A.1-r2-alt': '8000',
  'awa.A.1-r2-intFrom': '8000',
  'awa.A.1-r2-intTo': '4000',
  'awa.A.1-r2-kft': '4',
  'awa.A.1-r2-dir': '260',
  'awa.A.1-r2-spd': '20',
  'adw.C.3-lat': "-6° 12' 34\" S",
  'adw.C.3-lng': "105° 51' 22\" E",
  'adw.C.4': '8000',
  'adw.C.5': '0',
  'adw.C.8': '4.2',
  'adw.C.9': '0.3',
});

const results = buildIamsarResults(store);
console.log('B.14 posisi engine:', results.adwPass1?.endPos);
console.log('C.12 posisi engine:', results.adwC?.endPos);

const { items, warnings } = computeOverlayItems(
  IAMSAR_ADW_FORM,
  store,
  results,
  (field, ctx) => resolveAdwFieldValue(field, ctx),
);
const circles = items.filter((it) => it.kind === 'circle');
console.log('circle items:', circles.map((c) => (c as { fieldId: string }).fieldId));
const b14Texts = items.filter((it) => it.kind === 'text' && (it as { fieldId: string }).fieldId.startsWith('B.14'));
console.log('B.14 teks:', b14Texts.map((t) => `${(t as { fieldId: string }).fieldId}=${(t as { text: string }).text}`));
console.log('warnings:', warnings);
