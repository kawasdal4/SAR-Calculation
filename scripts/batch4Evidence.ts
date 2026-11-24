/**
 * BUKTI BATCH 4 — evaluasi kumulatif multi-pencarian (POSc antar-hari,
 * L-28 berantai + pembaruan peta probabilitas per sub-area).
 *
 * Menjalankan engine AKTUAL (computeIamsarPoscChain) pada skenario demo
 * 3 hari pencarian dengan distribusi POC awal per sub-area, lalu menulis
 * hasil JSON ke download/bukti-batch4/demo-posc-chain.json.
 *
 * Jalankan: bun scripts/batch4Evidence.ts
 */
import { computeIamsarPoscChain } from '../src/methods/iamsar/engine/evPoscChain';
import { computePodNormal } from '../src/methods/iamsar/podEffort';
import { buildIamsarResults, formStoreFromValues } from '../src/lib/sar/iamsarFormState';
import { mkdirSync } from 'node:fs';

const OUT_DIR = '/home/z/my-project/download/bukti-batch4';
mkdirSync(OUT_DIR, { recursive: true });

// Skenario demo — nilai contoh instruktur (bukan kasus nyata):
// Hari 1: POCt-old 0.85 → 0.30; distribusi awal c1 60% / c2 40%;
//         POD L-28 golden (C = 0.972 & 0.7, kurva P).
// Hari 2: lanjutan chain (POCt-old = POCt-new hari 1); POD C = 0.5 & 0.9.
// Hari 3: hanya c1 dicari (C = 0.3) — c2..c5 POC tetap;
//         POCt-new hari 3 = Σ peta 0.15534107 (baris 14, dari peta diperbarui).
const pod1 = [computePodNormal(0.972), computePodNormal(0.7), null, null, null];
const pod2 = [computePodNormal(0.5), computePodNormal(0.9), null, null, null];
const pod3 = [computePodNormal(0.3), null, null, null, null];

const chain = computeIamsarPoscChain({
  searches: [
    { label: 'Hari 1 — 0800Z', pocOld: '0.85', pocNew: '0.30', podByColumn: pod1 },
    { label: 'Hari 2 — 0800Z', pocOld: '0.30', pocNew: '0.18567252', podByColumn: pod2 },
    { label: 'Hari 3 — 0800Z', pocOld: '0.18567252', pocNew: '0.15534107', podByColumn: pod3 },
  ],
  initialDistPercent: ['60', '40', '', '', ''],
});

// Demo feed L-28: pencarian aktif = n2, feed 'ya' → engine L-28 memakai chain.
const store = formStoreFromValues({
  'ev.chain.count': '2',
  'ev.chain.active': '2',
  'ev.chain.feed': 'ya',
  'ev.chain.n1.pocOld': '0.85',
  'ev.chain.n1.pocNew': '0.30',
  'ev.chain.n2.pocOld': '0.30',
  'ev.chain.n2.pocNew': '0.18567252',
  'ev.c1.w': '1.944',
  'ev.c1.s': '2',
  'ev.c1.mode': 'P',
  'ev.pocNew': '0.18567252',
});
const results = buildIamsarResults(store);

const evidence = {
  skenario:
    'Demo 3 hari pencarian — distribusi POC awal c1 60% / c2 40% dari POCt-old 0.85; POD kurva P (C hari 1: 0.972 & 0.7; hari 2: 0.5 & 0.9; hari 3: 0.3 hanya c1)',
  engine: 'computeIamsarPoscChain (src/methods/iamsar/engine/evPoscChain.ts)',
  rumus: {
    pos: 'POS = POCt-old − POCt-new (baris 15 L-28)',
    posc: 'POSc = POSc sebelumnya + POS (baris 16 L-28, kumulatif antar hari)',
    peta: 'POCbaru = (1 − POD) × POClama per sub-area (baris 13 L-28, §4.6.16)',
  },
  chain,
  feedL28: {
    keterangan: 'Keputusan operator: L-28 aktif = pencarian ke-2, feed ya → baris 6 & POSc sebelumnya dari chain',
    evPocOld: results.ev?.pocOld,
    evPos: results.ev?.pos,
    evPosc: results.ev?.posc,
  },
};

const path = `${OUT_DIR}/demo-posc-chain.json`;
await Bun.write(path, JSON.stringify(evidence, null, 2) + '\n');
console.log('OK →', path);
console.log(
  'POSc final:',
  chain.poscFinal,
  '| POC total akhir:',
  chain.pocTotalFinal,
  '| chainValid:',
  chain.chainValid,
);
console.log(
  'Feed L-28 (aktif n2): pocOld',
  results.ev?.pocOld,
  'POS',
  results.ev?.pos,
  'POSc',
  results.ev?.posc,
);
