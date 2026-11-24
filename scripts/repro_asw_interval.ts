/**
 * REPRO — interval ASW IAMSAR masih obs-to-obs (bukan distress→datum).
 * Jalur: autoEnrichIamsarAswIntervals (sanitize hasil ekstraksi AI).
 * Kasus: distress 1118.1430 Z, datum 1119.0200 Z (span 11,5 jam), angin
 * obs 0000/0600/1200/1800.
 * Ekspektasi (permintaan operator): baris pertama MULAI 1430 (distress),
 * baris terakhir BERAKHIR 0200 (datum), Σ jam = 11,5.
 */
import {
  autoEnrichIamsarAswIntervals,
} from '../src/lib/sar/iamsarAiBridge';
import { generateAswObservationTimes } from '../src/lib/sar/aswTime';

const aiRows: Record<string, string> = {
  'asw.A.1-r1-time': '0000', 'asw.A.1-r1-dir': '090', 'asw.A.1-r1-spd': '10',
  'asw.A.1-r2-time': '0600', 'asw.A.1-r2-dir': '080', 'asw.A.1-r2-spd': '12',
  'asw.A.1-r3-time': '1200', 'asw.A.1-r3-dir': '070', 'asw.A.1-r3-spd': '14',
  'asw.A.1-r4-time': '1800', 'asw.A.1-r4-dir': '060', 'asw.A.1-r4-spd': '16',
  'asw.distressTime': '1118.1430 Z',
  'asw.datumTime': '1119.0200 Z',
};

console.log('== generateAswObservationTimes (distress→datum, seharusnya) ==');
for (const g of generateAswObservationTimes(aiRows['asw.distressTime'], aiRows['asw.datumTime'], '6h')) {
  console.log(g);
}

console.log('\n== autoEnrichIamsarAswIntervals (jalur AI bridge, setelah fix) ==');
const out = autoEnrichIamsarAswIntervals(aiRows, {});
let sumH = 0;
for (let r = 1; r <= 5; r += 1) {
  console.log(
    `r${r}: time=${out[`asw.A.1-r${r}-time`] || '—'} int=${out[`asw.A.1-r${r}-intFrom`] || '—'}–${out[`asw.A.1-r${r}-intTo`] || '—'} h=${out[`asw.A.1-r${r}-hours`] || '—'} dir=${out[`asw.A.1-r${r}-dir`] || '—'} spd=${out[`asw.A.1-r${r}-spd`] || '—'}`,
  );
  if (out[`asw.A.1-r${r}-hours`]) sumH += parseFloat(out[`asw.A.1-r${r}-hours`]);
}
console.log(`Σ jam = ${sumH} (harus 11.5 = durasi 1430→0200)`);
console.log(`mode = ${out['asw.obsIntervalMode']}`);

console.log('\n== Fallback tanpa distress/datum (harus tetap obs-to-obs) ==');
const fb = autoEnrichIamsarAswIntervals(
  {
    'asw.A.1-r1-time': '0000', 'asw.A.1-r1-dir': '090', 'asw.A.1-r1-spd': '10',
    'asw.A.1-r2-time': '0600', 'asw.A.1-r2-dir': '080', 'asw.A.1-r2-spd': '12',
  },
  {},
);
for (let r = 1; r <= 2; r += 1) {
  console.log(
    `r${r}: int=${fb[`asw.A.1-r${r}-intFrom`]}–${fb[`asw.A.1-r${r}-intTo`]}`,
  );
}
