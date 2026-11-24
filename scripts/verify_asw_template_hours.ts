/**
 * VERIFIKASI — kolom "Number of hours" (A) worksheet ASW K-19 MUNCUL pada
 * template worksheet asli (overlay PDF/layar): store berisi interval tanpa
 * kunci hours → engine menghitung jam → computeOverlayItems menampilkannya.
 */
import { computeOverlayItems } from '../src/methods/iamsar/forms/overlay';
import { IAMSAR_FORM_REGISTRY } from '../src/methods/iamsar/forms/registry';
import { buildIamsarResults, type IamsarFormStore } from '../src/lib/sar/iamsarFormState';
import { buildIamsarCasePlan } from '../src/lib/ai/iamsarCasePlan';

const facts = {
  surfaceWindSeries: {
    value: [
      { obsTime: '17 November 2026 00.00 WIB', windDirFrom: 70, windSpeedKts: 8 },
      { obsTime: '17 November 2026 06.00 WIB', windDirFrom: 80, windSpeedKts: 10 },
      { obsTime: '17 November 2026 12.00 WIB', windDirFrom: 95, windSpeedKts: 12 },
      { obsTime: '17 November 2026 18.00 WIB', windDirFrom: 110, windSpeedKts: 15 },
      { obsTime: '18 November 2026 00.00 WIB', windDirFrom: 120, windSpeedKts: 13 },
    ],
  },
  datumTime: { value: '18 November 2026 07.20 WIB' },
  datumTimeCandidates: {
    value: [{ label: 'waktu kejadian (MAYDAY)', value: '17 November 2026 14.35 WIB' }],
  },
} as never;

const plan = buildIamsarCasePlan(facts, '');
const aswValues = plan.entries.find((e) => e.formId === 'iamsar-asw')?.values ?? {};
console.log('kunci hours di rencana AI (harus TIDAK ADA — engine yang menghitung):');
console.log(' ', Object.keys(aswValues).filter((k) => k.endsWith('-hours')));

const store = { values: aswValues, overrides: [], snapshots: {} } as IamsarFormStore;
const results = buildIamsarResults(store);
const reg = IAMSAR_FORM_REGISTRY['iamsar-asw'];
const { items } = computeOverlayItems(reg.def, store, results, reg.resolve);

const hoursItems = items.filter((it) => it.kind === 'text' && it.fieldId.endsWith('-hours'));
console.log('item overlay kolom Number of hours (template asli):');
for (const it of hoursItems) {
  if (it.kind === 'text') console.log(`  ${it.fieldId} = "${it.text}" (x=${it.cx.toFixed(1)}, y=${it.baselineY.toFixed(1)})`);
}

if (hoursItems.length === 0) throw new Error('kolom Number of hours TIDAK muncul di template asli');
const r1 = hoursItems.find((it) => it.kind === 'text' && it.fieldId === 'A.1-r1-hours');
if (!r1 || r1.kind !== 'text' || r1.text !== '0.4') throw new Error(`A.1-r1-hours = ${(r1 as { text?: string }).text} ≠ "0.4"`);
const totalItem = items.find((it) => it.kind === 'text' && it.fieldId === 'A.1-D');
if (!totalItem || totalItem.kind !== 'text' || totalItem.text !== '16.8') {
  throw new Error(`A.1-D = ${(totalItem as { text?: string })?.text} ≠ "16.8" (16.75 dibulatkan tampilan)`);
}
// isian lain tetap tergambar
for (const id of ['A.1-r1-time', 'A.1-r1-intFrom', 'A.1-r1-intTo', 'A.1-r1-dir', 'A.1-r1-spd', 'A.1-r1-contrib']) {
  const found = items.some((it) => it.kind === 'text' && it.fieldId === id);
  if (!found) throw new Error(`item ${id} hilang dari overlay`);
}
console.log('VERIFIKASI OK — kolom Number of hours tampil di template asli (engine), isian lain utuh.');
