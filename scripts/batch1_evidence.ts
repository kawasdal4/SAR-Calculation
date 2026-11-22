/**
 * BUKTI BATCH 1 — ekspor PDF per form asli + paket rantai pada halaman
 * ASLI (sama seperti jalur ekspor UI: computeOverlayItems → overlayFormItems).
 * Dokumen sumber = file lokal upload/ (bukan repo/bundle); tanpa URL di kode.
 * Output: download/bukti-batch1/<form>.pdf + rantai-datum-11-hlm.pdf
 */
import { PDFDocument } from 'pdf-lib';
import { IAMSAR_DATUM_CHAIN, IAMSAR_FORM_REGISTRY } from '../src/methods/iamsar/forms/registry';
import { computeOverlayItems } from '../src/methods/iamsar/forms/overlay';
import { overlayFormItems } from '../src/methods/iamsar/forms/exportDatumWorksheet';
import { buildIamsarResults, type IamsarFormStore } from '../src/lib/sar/iamsarFormState';
import { adwActivePass } from '../src/methods/iamsar/forms/adw';
import { writeFileSync, mkdirSync, existsSync } from 'fs';

const SRC = '/home/z/my-project/upload/iamsar 2022 vol 2.pdf';
const OUT = '/home/z/my-project/download/bukti-batch1';
if (!existsSync(SRC)) throw new Error('dokumen sumber tidak ditemukan');
mkdirSync(OUT, { recursive: true });

// ---- kasus kerja contoh (marine, konsisten dengan uji golden) ----
function sampleStore(): IamsarFormStore {
  const store = { values: {} as Record<string, string>, overrides: [], snapshots: {} };
  const v = store.values;
  // Datum (legacy) — golden App. Q
  v.lat = '37-10'; v.lng = '065-45W'; v.intervalHours = '18.75';
  v.aswdVeKts = '0.3'; v.twcDir = '57'; v.twcSpeed = '1.86'; v.twcError = '0.42';
  v.lwLeftDir = '324'; v.lwLeftSpeed = '1.3'; v.lwRightDir = '64'; v.lwRightSpeed = '1.3';
  v.lwError = '0.3'; v.fixErrorNm = '2.0'; v.drRatePct = '15'; v.drDistanceNm = '184';
  v.facilityFixErrorNm = '0.1';
  // ASW
  const aswRows = [
    ['0600', '0600', '1200', '250', '15'],
    ['1200', '1200', '1800', '290', '10'],
  ];
  aswRows.forEach((r, i) => {
    v[`asw.A.1-r${i + 1}-time`] = r[0];
    v[`asw.A.1-r${i + 1}-intFrom`] = r[1];
    v[`asw.A.1-r${i + 1}-intTo`] = r[2];
    v[`asw.A.1-r${i + 1}-dir`] = r[3];
    v[`asw.A.1-r${i + 1}-spd`] = r[4];
  });
  v['asw.B.1'] = '5';
  v['asw.justify'] = '';
  // WC
  v['wc.3'] = '0.9'; v['wc.4'] = '15'; v['wc.hemi'] = 'north'; v['wc.7'] = '0.3';
  // TWC
  v['twc.A.1'] = 'DMB';
  v['twc.A.2-dir'] = '110'; v['twc.A.2-spd'] = '1.5'; v['twc.A.3'] = '0.4';
  v['twc.B.1a'] = 'Tabel pasang lokal';
  v['twc.B.1b-dir'] = '120'; v['twc.B.1b-spd'] = '1.0'; v['twc.B.1c'] = '0.2';
  v['twc.B.2a'] = 'Atlas pilot chart';
  v['twc.B.2b-dir'] = '90'; v['twc.B.2b-spd'] = '0.8'; v['twc.B.2c'] = '0.1';
  v['twc.B.4a'] = 'Pengetahuan lokal';
  v['twc.B.4b-dir'] = '45'; v['twc.B.4b-spd'] = '0.2'; v['twc.B.4c'] = '0.1';
  v['twc.path'] = 'computed';
  // LW
  v['lw.entry'] = 'n2-aviation-4-6-person-no-drogue'; v['lw.errSub'] = '';
  // AWA
  const awaRows = [
    ['FL350', '35000', '30000', '270', '50'],
    ['FL300', '30000', '20000', '180', '30'],
  ];
  awaRows.forEach((r, i) => {
    v[`awa.A.1-r${i + 1}-alt`] = r[0];
    v[`awa.A.1-r${i + 1}-intFrom`] = r[1];
    v[`awa.A.1-r${i + 1}-intTo`] = r[2];
    v[`awa.A.1-r${i + 1}-dir`] = r[3];
    v[`awa.A.1-r${i + 1}-spd`] = r[4];
  });
  // ADW
  v['adw.object'] = 'Liferaft 6 orang';
  v['adw.A.1-date'] = '25 SEP'; v['adw.A.1-time'] = '2145';
  v['adw.A.2-lat'] = '37-10'; v['adw.A.2-lng'] = '065-45W';
  v['adw.pass'] = 'p1';
  v['adw.p1.B.1'] = '30000'; v['adw.p1.B.2'] = '5000';
  v['adw.p1.B.4'] = '10'; v['adw.p1.B.5'] = '200'; v['adw.p1.B.9'] = '90';
  v['adw.C.2-date'] = '25 SEP'; v['adw.C.2-time'] = '2203';
  v['adw.C.3-lat'] = '37-38'; v['adw.C.3-lng'] = '065-32W';
  v['adw.C.4'] = '10000'; v['adw.C.5'] = '0';
  v['adw.C.8'] = '30'; v['adw.C.9'] = '12';
  v['adw.C.11-date'] = '25 SEP'; v['adw.C.11-time'] = '2216';
  // TPE
  v['te.C.2'] = '10'; v['te.C.3'] = '40';
  return store;
}

const store = sampleStore();
const results = buildIamsarResults(store);
const pass = adwActivePass(store);
const values = { ...store.values };
for (const id of ['B.1', 'B.2', 'B.4', 'B.5', 'B.6', 'B.9']) {
  values[`adw.pass.${id}`] = store.values[`adw.${pass}.${id}`] ?? '';
}
const effStore = { ...store, values };

const source = await PDFDocument.load(await (await import('fs/promises')).readFile(SRC));

async function exportForm(id: string): Promise<void> {
  const reg = IAMSAR_FORM_REGISTRY[id];
  const { items, warnings } = computeOverlayItems(reg.def, effStore, results, reg.resolve);
  for (const w of warnings) console.log(`  [${id}] PERINGATAN ${w.fieldId}: ${w.message}`);
  const r = await overlayFormItems(new Uint8Array(await source.save()), items);
  const file = `${OUT}/${id}.pdf`;
  writeFileSync(file, r.bytes);
  console.log(`${id}: ${r.drawn} isian, ${r.circled} lingkaran, ${warnings.length} peringatan -> ${file}`);
}

for (const id of IAMSAR_DATUM_CHAIN) await exportForm(id);

// paket rantai penuh (11 halaman asli)
const all = IAMSAR_DATUM_CHAIN.flatMap((id) => {
  const reg = IAMSAR_FORM_REGISTRY[id];
  return computeOverlayItems(reg.def, effStore, results, reg.resolve).items;
});
const chain = await overlayFormItems(new Uint8Array(await source.save()), all);
const chainFile = `${OUT}/iamsar-rantai-datum-11-hlm.pdf`;
writeFileSync(chainFile, chain.bytes);
console.log(`rantai: ${chain.drawn} isian, ${chain.circled} lingkaran, 11 halaman -> ${chainFile}`);

// ringkasan hasil untuk laporan
console.log('\n== ringkasan hasil contoh ==');
console.log('ASW A.2:', results.asw?.aswDirDegT?.toFixed(1), '°T /', results.asw?.aswSpeedKts?.toFixed(2), 'kts');
console.log('AWA A.2:', results.awa?.awaDirDegT?.toFixed(1), '°T /', results.awa?.awaSpeedKts?.toFixed(2), 'kts');
console.log('WC 6:', results.wc?.wcDirDegT?.toFixed(1), '°T /', results.wc?.wcSpeedKts?.toFixed(2), 'kts');
console.log('TWC B.5:', results.twc?.computed?.dirDegT?.toFixed(1), '°T /', results.twc?.computed?.speedKts?.toFixed(2), 'kts, TWCe', results.twc?.computed?.errorKts?.toFixed(2));
console.log('ADW p1 da:', results.adwPass1?.daDirDegT?.toFixed(1), '°T /', results.adwPass1?.daNm?.toFixed(2), 'NM; B.14:', JSON.stringify(results.adwPass1?.endPos));
console.log('ADW C.12:', JSON.stringify(results.adwC?.endPos));
console.log('Datum F kiri:', results.datum?.drift.left.dirDegT.toFixed(1), '°T /', results.datum?.drift.left.speedKts.toFixed(3), 'kts');
console.log('Datum G.1:', JSON.stringify(results.datum?.datumLeft), 'DD:', results.datum?.ddNm.toFixed(2), 'E:', results.datum?.e.E.toFixed(2), 'SR:', results.datum?.sr?.toFixed(2));
