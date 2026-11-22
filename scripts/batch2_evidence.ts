/**
 * BUKTI BATCH 2 — ekspor PDF per form Appendix L (halaman ASLI + overlay)
 * + paket perencanaan (7 halaman ber-item) + halaman SAP apa adanya.
 * Jalur ekspor UI yang sama: computeOverlayItems → overlayFormItems.
 */
import { PDFDocument } from 'pdf-lib';
import { IAMSAR_PLANNING_CHAIN, IAMSAR_FORM_REGISTRY } from '../src/methods/iamsar/forms/registry';
import { computeOverlayItems } from '../src/methods/iamsar/forms/overlay';
import { overlayFormItems } from '../src/methods/iamsar/forms/exportDatumWorksheet';
import { buildIamsarResults, type IamsarFormStore } from '../src/lib/sar/iamsarFormState';
import { writeFileSync, mkdirSync, existsSync } from 'fs';

const SRC = '/home/z/my-project/upload/iamsar 2022 vol 2.pdf';
const OUT = '/home/z/my-project/download/bukti-batch2';
if (!existsSync(SRC)) throw new Error('dokumen sumber tidak ditemukan');
mkdirSync(OUT, { recursive: true });

function sampleStore(): IamsarFormStore {
  const store = { values: {} as Record<string, string>, overrides: [], snapshots: {} };
  const v = store.values;
  // datum legacy (golden App. Q) → SR/DD/E readback
  v.lat = '37-10'; v.lng = '065-45W'; v.intervalHours = '18.75';
  v.aswdVeKts = '0.3'; v.twcDir = '57'; v.twcSpeed = '1.86'; v.twcError = '0.42';
  v.lwLeftDir = '324'; v.lwLeftSpeed = '1.3'; v.lwRightDir = '64'; v.lwRightSpeed = '1.3';
  v.lwError = '0.3'; v.fixErrorNm = '2.0'; v.drRatePct = '15'; v.drDistanceNm = '184';
  v.facilityFixErrorNm = '0.1';
  // Zta (L-1)
  const cols: Array<[string, string, string, string, string, string, string]> = [
    ['A-1', 'SAR-1', '90', '6', '8', '3', '0.8'],
    ['A-2', 'SAR-2', '12', '10', '5', '2', '0.7'],
  ];
  cols.forEach((c, i) => {
    v[`zta.c${i + 1}.r1`] = c[0];
    v[`zta.c${i + 1}.r2`] = c[1];
    v[`zta.c${i + 1}.r3`] = c[2];
    v[`zta.c${i + 1}.r4`] = c[3];
    v[`zta.c${i + 1}.r5`] = c[4];
    v[`zta.c${i + 1}.r8`] = c[5];
    v[`zta.c${i + 1}.r9`] = c[6];
  });
  v['zta.c1.r10'] = '0.9'; v['zta.c1.r11'] = '0.9';
  v['zta.unit'] = 'feet';
  v['zta.leftLat'] = '37-48.7'; v['zta.leftLng'] = '065-26.3';
  v['zta.rightLat'] = '37-39.6'; v['zta.rightLng'] = '064-40.5';
  v['zta.object'] = 'Liferaft 6 orang'; v['zta.dateTime'] = '260800Z';
  // WDD (L-4)
  v['wdd.path'] = 'a';
  v['wdd.5a'] = '600'; v['wdd.5b'] = '363.696';
  v['wdd.leftLat'] = '37-48.7'; v['wdd.leftLng'] = '065-26.3';
  v['wdd.rightLat'] = '37-39.6'; v['wdd.rightLng'] = '064-40.5';
  v['wdd.object'] = 'Liferaft 6 orang'; v['wdd.dateTime'] = '260800Z';
  // EA (L-7/L-8)
  v['ea.datumKind'] = 'leeway'; v['ea.fsMode'] = 'normal';
  v['ea.leftLat'] = '37-48.7'; v['ea.leftLng'] = '065-26.3';
  v['ea.rightLat'] = '37-39.6'; v['ea.rightLng'] = '064-40.5';
  v['ea.object'] = 'Liferaft 6 orang'; v['ea.dateTime'] = '260800Z';
  v['ea.lb'] = '50'; v['ea.c1.s'] = '2'; v['ea.c2.s'] = '2.5';
  // EA generalized (L-18/L-19)
  v['eg.t1.area'] = '1000'; v['eg.t1.poc'] = '0.8'; v['eg.t1.mode'] = 'P';
  v['eg.t2.area'] = '2000'; v['eg.t2.poc'] = '0.6'; v['eg.t2.mode'] = 'P';
  v['eg.t3.area'] = '1500'; v['eg.t3.poc'] = '0.5'; v['eg.t3.mode'] = 'P';
  v['eg.best'] = '1'; v['eg.w'] = '2'; v['eg.c1.s'] = '2';
  v['eg.lat'] = '37-44'; v['eg.lng'] = '065-04W'; v['eg.time'] = '260800Z';
  v['eg.e'] = '31.67'; v['eg.object'] = 'Liferaft 6 orang';
  // Evaluation (L-28)
  v['ev.c1.w'] = '1.944'; v['ev.c1.s'] = '2'; v['ev.c1.mode'] = 'P'; v['ev.c1.desig'] = 'A-1'; v['ev.c1.fac'] = 'SAR-1';
  v['ev.c2.w'] = '1.4'; v['ev.c2.s'] = '2'; v['ev.c2.mode'] = 'P'; v['ev.c2.desig'] = 'A-2'; v['ev.c2.fac'] = 'SAR-2';
  v['ev.mapId'] = 'B'; v['ev.cellW'] = '5'; v['ev.cellH'] = '5';
  v['ev.scaleFrom'] = '1'; v['ev.scaleTo'] = '5';
  v['ev.pocOld'] = '0.85'; v['ev.pocNew'] = '0.30';
  return store;
}

const store = sampleStore();
const results = buildIamsarResults(store);
const source = await PDFDocument.load(await (await import('fs/promises')).readFile(SRC));

for (const id of IAMSAR_PLANNING_CHAIN) {
  const reg = IAMSAR_FORM_REGISTRY[id];
  const { items, warnings } = computeOverlayItems(reg.def, store, results, reg.resolve);
  if (reg.def.fields.length === 0) {
    // SAP: halaman asli apa adanya (template pesan — tanpa overlay nilai)
    const out = await PDFDocument.create();
    const copied = await out.copyPages(source, [408, 409]);
    for (const p of copied) out.addPage(p);
    const file = `${OUT}/${id}.pdf`;
    writeFileSync(file, await out.save());
    console.log(`${id}: halaman asli apa adanya (template pesan, 0 field) -> ${file}`);
    continue;
  }
  for (const w of warnings) console.log(`  [${id}] PERINGATAN ${w.fieldId}: ${w.message}`);
  const r = await overlayFormItems(new Uint8Array(await source.save()), items);
  const file = `${OUT}/${id}.pdf`;
  writeFileSync(file, r.bytes);
  console.log(`${id}: ${r.drawn} isian, ${r.circled} lingkaran, ${warnings.length} peringatan -> ${file}`);
}

// paket perencanaan (halaman ber-item)
const all = IAMSAR_PLANNING_CHAIN.flatMap((id) => {
  const reg = IAMSAR_FORM_REGISTRY[id];
  return computeOverlayItems(reg.def, store, results, reg.resolve).items;
});
const chain = await overlayFormItems(new Uint8Array(await source.save()), all);
const chainFile = `${OUT}/iamsar-perencanaan-terisi.pdf`;
writeFileSync(chainFile, chain.bytes);
console.log(`paket perencanaan: ${chain.drawn} isian, ${chain.circled} lingkaran -> ${chainFile}`);

console.log('\n== ringkasan hasil contoh ==');
console.log('Zta 14:', results.zta?.ztaNm2?.toFixed(3), 'NM²; SR 15:', results.zta?.sr?.toFixed(2), '(SR>4:', results.zta?.srOver4, ')');
console.log('WDD 5.c:', results.wdd?.zaSplitTotal?.toFixed(3), '; 6.a L:', results.wdd?.lineLengthNm?.toFixed(2));
console.log('EA: fZ', results.ea?.fZNm2?.toFixed(2), 'Zr', results.ea?.zr?.toFixed(3), 'fs', results.ea?.fsChosen?.toFixed(2), 'Ro', results.ea?.roNm?.toFixed(2), 'Ao', results.ea?.aoNm2?.toFixed(1), 'Co', results.ea?.co?.toFixed(3), 'At', results.ea?.atNm2?.toFixed(1), 'R', results.ea?.rNm?.toFixed(2), 'L×W', results.ea?.lengthNm?.toFixed(1), '×', results.ea?.widthNm?.toFixed(1));
console.log('EG best:', results.eg?.bestComputed, 'Ao', results.eg?.aoNm2, 'Co', results.eg?.co?.toFixed(3), 'So', results.eg?.soNm?.toFixed(2));
console.log('EV POS:', results.ev?.pos?.toFixed(3), 'POSc:', results.ev?.posc?.toFixed(3));
