/**
 * Render ekspor ADW saat ini (dengan catatan penjabaran B.7) dari kasus uji
 * iamsarAdwB7.test.ts — untuk melihat apa yang dilihat operator pada hlm 348.
 */
import { PDFDocument } from 'pdf-lib';
import { IAMSAR_ADW_FORM, resolveAdwFieldValue } from '../src/methods/iamsar/forms/adw';
import { computeOverlayItems } from '../src/methods/iamsar/forms/overlay';
import { overlayFormItems } from '../src/methods/iamsar/forms/exportDatumWorksheet';
import { computeIamsarAdwPass } from '../src/methods/iamsar/engine/adwK6';
import { formStoreFromValues, resultsWithDatum } from '../src/lib/sar/iamsarFormState';
import { writeFileSync, readFileSync } from 'node:fs';

const pass = computeIamsarAdwPass({
  altMaxFt: '12000',
  altMinFt: '0',
  glideRatio: '10',
  tasKts: '150',
  ratedMode: 'computed',
  ratedManual: '',
  descentHeadingDegT: '045',
  awaDirDegT: 90,
  awaSpeedKts: 20,
  startPos: { lat: -6.513889, lng: 105.0625 },
  incidentDateTime: { date: '1117', time: '0650' },
});

const store = formStoreFromValues({
  'adw.pass': 'p1',
  'adw.A.1-time': '0650',
  'adw.A.1-date': '1117',
});

const { items } = computeOverlayItems(
  IAMSAR_ADW_FORM,
  store,
  { ...resultsWithDatum(null), adwPass1: pass, adwPass2: pass },
  (f, ctx) => resolveAdwFieldValue(f, ctx),
);

console.log('--- overlay items (page 348) ---');
for (const it of items) {
  if (it.page !== 348) continue;
  if (it.kind === 'note') console.log(`NOTE  ${it.fieldId} x=${it.x.toFixed(2)} y=${it.baselineY.toFixed(2)} size=${it.size.toFixed(2)} text="${it.text}"`);
  else if (it.kind === 'text') console.log(`TEXT  ${it.fieldId} cx=${it.cx.toFixed(2)} y=${it.baselineY.toFixed(2)} text="${it.text}"`);
}

const srcBytes = new Uint8Array(
  readFileSync('/home/z/my-project/upload/iamsar 2022 vol 2.pdf'),
);

const out = await overlayFormItems(srcBytes, items, { 348: 347, 349: 348 });
writeFileSync('/tmp/adw_current.pdf', out.bytes);
console.log(`\ndrawn=${out.drawn} notes=${out.notes} → /tmp/adw_current.pdf`);
