/**
 * BUKTI MB BATCH 1 — render ManeuveringBoard (komponen asli, tanpa diubah)
 * ke HTML mandiri (SSR + template scan sebagai data-URI) untuk screenshot.
 * Vektor = keluaran buildIamsarAswVectors/buildIamsarDatumFVectors dari
 * store contoh yang sama dengan bukti ekspor PDF (MB = form = store).
 */
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import ManeuveringBoard from '../src/components/sar/ManeuveringBoard';
import { buildIamsarAswVectors, buildIamsarDatumFVectors } from '../src/lib/sar/iamsarMobo';
import { buildIamsarResults } from '../src/lib/sar/iamsarFormState';
import { readFileSync, writeFileSync } from 'fs';

// store contoh — persis scripts/batch1_evidence.ts (bagian ASW + datum legacy)
function sampleStore() {
  const store = { values: {} as Record<string, string>, overrides: [], snapshots: {} };
  const v = store.values;
  v.lat = '37-10'; v.lng = '065-45W'; v.intervalHours = '18.75';
  v.aswdVeKts = '0.3'; v.twcDir = '57'; v.twcSpeed = '1.86'; v.twcError = '0.42';
  v.lwLeftDir = '324'; v.lwLeftSpeed = '1.3'; v.lwRightDir = '64'; v.lwRightSpeed = '1.3';
  v.lwError = '0.3'; v.fixErrorNm = '2.0'; v.drRatePct = '15'; v.drDistanceNm = '184';
  v.facilityFixErrorNm = '0.1';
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
  v['wc.3'] = '0.9'; v['wc.4'] = '15'; v['wc.hemi'] = 'north'; v['wc.7'] = '0.3';
  v['twc.B.1b-dir'] = '120'; v['twc.B.1b-spd'] = '1.0'; v['twc.B.1c'] = '0.2';
  v['twc.B.2b-dir'] = '90'; v['twc.B.2b-spd'] = '0.8'; v['twc.B.2c'] = '0.1';
  v['twc.B.4b-dir'] = '45'; v['twc.B.4b-spd'] = '0.2'; v['twc.B.4c'] = '0.1';
  v['twc.path'] = 'computed';
  v['lw.entry'] = 'n2-aviation-4-6-person-no-drogue';
  return store;
}

const store = sampleStore();
const results = buildIamsarResults(store);

// ASW — kontribusi per baris (dari store + engine)
const aswRowsSrc = [1, 2].map((r) => ({
  dir: store.values[`asw.A.1-r${r}-dir`],
  spd: store.values[`asw.A.1-r${r}-spd`],
  contribNm: results.asw?.rows[r - 1]?.contribNm ?? null,
}));
const aswVectors = buildIamsarAswVectors(aswRowsSrc, results.asw ?? null);

// Datum F kiri — TWC ⊕ LW (input & drift engine)
const di = results.datumInput!;
const fLeft = buildIamsarDatumFVectors(
  {
    twc: { dirDegT: di.twc.dirDegT, speedKts: di.twc.speedKts },
    lwLeft: { dirDegT: di.lw.left.dirDegT, speedKts: di.lw.left.speedKts },
    lwRight: { dirDegT: di.lw.right.dirDegT, speedKts: di.lw.right.speedKts },
    drift: results.datum!.drift,
  },
  'left',
);

const template = readFileSync('public/templates/mobo5090_original_web.jpg');
const dataUri = `data:image/jpeg;base64,${template.toString('base64')}`;

function renderBoard(title: string, vectors: ReturnType<typeof buildIamsarAswVectors>, target: string, unit: string): string {
  let html = renderToStaticMarkup(
    React.createElement(ManeuveringBoard, { title, vectors, unitLabel: unit, printTargetId: target }),
  );
  html = html.replaceAll('/templates/mobo5090_original_web.jpg?v=2', dataUri)
    .replaceAll('/templates/mobo5090_original_web.jpg', dataUri)
    .replaceAll('mobo5090_original_web.jpg?v=2', dataUri);
  return html;
}

const page = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Bukti MB — Batch 1</title>
<style>body{background:#f4f6fa;font-family:system-ui;margin:0;padding:16px;display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,520px),1fr))}</style>
</head><body>
<div>${renderBoard('MB ASW (K-19) — kontribusi per interval & resultan E/F', aswVectors, 'mobo-iamsar-asw', 'NM')}</div>
<div>${renderBoard('MB Datum bagian F — TWC ⊕ LW (drift kiri)', fLeft, 'mobo-iamsar-datum-f-l', 'kts')}</div>
</body></html>`;

writeFileSync('/home/z/my-project/download/bukti-batch1/mb-batch1.html', page);
console.log('MB ASW vektor:', JSON.stringify(aswVectors.map((v) => ({ id: v.id, dir: v.dirDeg.toFixed(1), mag: v.mag.toFixed(2) }))));
console.log('MB Datum-F kiri vektor:', JSON.stringify(fLeft.map((v) => ({ id: v.id, dir: v.dirDeg.toFixed(1), mag: v.mag.toFixed(2) }))));
console.log('HTML -> download/bukti-batch1/mb-batch1.html');
