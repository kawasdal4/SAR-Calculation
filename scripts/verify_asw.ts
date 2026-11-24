/**
 * Verifikasi cepat bug #2 (ASW IAMSAR): sanitasi baris AI + engine K-19.
 * Kasus = contoh profil AusSAR (18/19 November, 6 baris angin).
 */
import {
  sanitizeIamsarAswRows,
} from '../SAR-Calculation/src/lib/sar/iamsarAiBridge';
import { buildIamsarResults } from '../SAR-Calculation/src/lib/sar/iamsarFormState';

const aiValues: Record<string, string> = {
  'asw.A.1-r1-time': '18 November 2026 00.00 WIB',
  'asw.A.1-r1-dir': '50',
  'asw.A.1-r1-spd': '5',
  'asw.A.1-r2-time': '18 November 2026 06.00 WIB',
  'asw.A.1-r2-dir': '69',
  'asw.A.1-r2-spd': '10',
  'asw.A.1-r3-time': '18 November 2026 12.00 WIB',
  'asw.A.1-r3-dir': '80',
  'asw.A.1-r3-spd': '12',
  'asw.A.1-r4-time': '18 November 2026 18.00 WIB',
  'asw.A.1-r4-dir': '96',
  'asw.A.1-r4-spd': '10',
  'asw.A.1-r5-time': '19 November 2026 00.00 WIB',
  'asw.A.1-r5-dir': '102',
  'asw.A.1-r5-spd': '7',
  'asw.A.1-r6-time': '19 November 2026 06.00 WIB',
  'asw.A.1-r6-dir': '90',
  'asw.A.1-r6-spd': '9',
};

const out = sanitizeIamsarAswRows(aiValues, {}, {});
console.log('--- waktu & interval setelah sanitasi ---');
for (let r = 1; r <= 6; r++) {
  console.log(
    `r${r}: time=${out[`asw.A.1-r${r}-time`]} int=${out[`asw.A.1-r${r}-intFrom`]}-${out[`asw.A.1-r${r}-intTo`]}`,
  );
}

// Engine path — samakan dengan aswRowInputs(store) + computeIamsarAsw.
const store = { values: { ...out }, overrides: [], snapshots: {}, aiFilled: {} } as unknown as Parameters<typeof buildIamsarResults>[0];
const results = buildIamsarResults(store);
const asw = results.asw;
console.log('--- engine K-19 ---');
console.log('totalHours (D):', asw?.totalHours);
console.log('sumDir (E):', asw?.sumDirDegT?.toFixed(1));
console.log('sumMag (F):', asw?.sumMagNm?.toFixed(1));
console.log('ASW:', asw?.aswDirDegT?.toFixed(1), '°T', asw?.aswSpeedKts?.toFixed(2), 'kts');
console.log('contrib rows:', asw?.rows.map((row) => row.contribNm?.toFixed(1)).join(', '));

// Kasus interval format aneh dari model ("6", "06.00", "1800 Z").
const weird = sanitizeIamsarAswRows(
  {
    'asw.A.1-r1-time': '0700',
    'asw.A.1-r1-dir': '250',
    'asw.A.1-r1-spd': '8',
    'asw.A.1-r2-time': '18 Nov 2026 13.00 UTC',
    'asw.A.1-r2-dir': '260',
    'asw.A.1-r2-spd': '9',
    'asw.A.1-r2-intFrom': '6',
    'asw.A.1-r2-intTo': '24',
  },
  {},
  {},
);
console.log('--- format aneh ---');
console.log('r1 time:', weird['asw.A.1-r1-time'], 'int:', weird['asw.A.1-r1-intFrom'], '-', weird['asw.A.1-r1-intTo']);
console.log('r2 time:', weird['asw.A.1-r2-time'], 'int:', weird['asw.A.1-r2-intFrom'], '-', weird['asw.A.1-r2-intTo']);
