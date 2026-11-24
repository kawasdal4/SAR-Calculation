/**
 * VERIFIKASI E2E — baris worksheet ASW IAMSAR gaya AusSAR (potongan jendela
 * distress→datum) pada alur lengkap: fakta soal → buildIamsarCasePlan → store
 * → engine aswK19 (D/E/F + A.2) dan anchor set_iamsar_fields.
 *
 * Kasus simulasi (pola soal nyata):
 *   distress 17 Nov 2026 14.35 WIB → datum 18 Nov 2026 07.20 WIB (16,75 jam)
 *   deret angin permukaan 6 jam: 17 Nov 00/06/12/18 + 18 Nov 00 (WIB)
 */
import { buildIamsarCasePlan } from '../src/lib/ai/iamsarCasePlan';
import { buildIamsarResults, type IamsarFormStore } from '../src/lib/sar/iamsarFormState';
import { formatIamsarAswCaseDataAnchor } from '../src/lib/ai/caseTextEnrich';
import { generateAswObservationTimes, generateAswObservationWindows } from '../src/lib/sar/aswTime';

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
    value: [
      { label: 'waktu kejadian (MAYDAY)', value: '17 November 2026 14.35 WIB' },
      { label: 'Kantor SAR menerima informasi', value: '17 November 2026 15.10 WIB' },
    ],
  },
} as never;

const plan = buildIamsarCasePlan(facts, '');
const aswEntry = plan.entries.find((e) => e.formId === 'iamsar-asw');
console.log('== RENCANA DETERMINISTIK (form iamsar-asw) ==');
console.log('note:', aswEntry?.note);
for (const [k, v] of Object.entries(aswEntry?.values ?? {})) console.log(`  ${k} = ${v}`);
console.log('asumsi:', plan.assumptions.filter((a) => a.includes('ASW')));

const store = { values: aswEntry?.values ?? {}, overrides: [], snapshots: {} } as IamsarFormStore;
const results = buildIamsarResults(store);
const asw = results.asw;
console.log('== ENGINE aswK19 (hasil worksheet) ==');
console.log('jam per baris (A):', asw?.rows.map((r) => r.hours));
console.log('kontribusi (A×C):', asw?.rows.map((r) => r.contribNm));
console.log('(D) total jam :', asw?.totalHours, ' — harapan 16.75 (distress→datum)');
console.log('(E) arah jumlah vektor:', asw?.sumDirDegT);
console.log('(F) magnitudo:', asw?.sumMagNm);
console.log('A.2 ASW:', asw?.aswDirDegT, '°T /', asw?.aswSpeedKts?.toFixed(3), 'kts');
console.log('peringatan >24 jam:', asw?.warningOver24h);

console.log('== ANCHOR set_iamsar_fields (dilihat model) ==');
const anchor = formatIamsarAswCaseDataAnchor(facts.surfaceWindSeries.value, {
  distressText: '17 November 2026 14.35 WIB',
  datumText: '18 November 2026 07.20 WIB',
});
console.log(anchor);

// Pilihan jendela 3 jam vs 6 jam (seperti profil AusSAR — perhitungannya
// berbeda): mode tersimpan di asw.obsIntervalMode + panel bisa memotong ulang.
console.log('== PILIHAN JENDELA 6 JAM vs 3 JAM (kunci panel) ==');
const planValues = aswEntry?.values ?? {};
if (planValues['asw.obsIntervalMode'] !== '6h') throw new Error('asw.obsIntervalMode ≠ 6h');
if (!planValues['asw.distressTime'] || !planValues['asw.datumTime'])
  throw new Error('asw.distressTime/asw.datumTime kosong');
console.log(
  'plan :',
  planValues['asw.distressTime'], '→', planValues['asw.datumTime'],
  '| mode =', planValues['asw.obsIntervalMode'],
);
console.log(
  'anchor mode:',
  anchor?.match(/"asw\.obsIntervalMode":"(\w+)"/)?.[1],
);
const gen6 = generateAswObservationTimes('17 November 2026 14.35', '18 November 2026 07.20', '6h');
const gen3 = generateAswObservationTimes('17 November 2026 14.35', '18 November 2026 07.20', '3h');
console.log('6 Jam:', gen6.map((g) => `${g.timeStart}–${g.timeEnd} (${g.hours}j, obs ${g.timeObs})`));
console.log('3 Jam:', gen3.map((g) => `${g.timeStart}–${g.timeEnd} (${g.hours}j, obs ${g.timeObs})`));
// Kolom "hours" lib = nilai TAMPILAN (dibulatkan 1 desimal, perilaku AusSAR);
// engine K-19 menghitung jam PERSIS dari interval HHMM (baris asw di atas
// sudah membuktikan Σ = 16.75). Asersi eksak memakai ujung absolut jendela.
const win6 = generateAswObservationWindows('17 November 2026 14.35', '18 November 2026 07.20', '6h');
const win3 = generateAswObservationWindows('17 November 2026 14.35', '18 November 2026 07.20', '3h');
const sumExact = (gs: Array<{ absStart: number; absEnd: number }>) =>
  gs.reduce((s, g) => s + (g.absEnd - g.absStart), 0);
if (Math.abs(sumExact(win6) - 16.75) > 1e-6) throw new Error('Σ jam 6h ≠ 16.75');
if (Math.abs(sumExact(win3) - 16.75) > 1e-6) throw new Error('Σ jam 3h ≠ 16.75');
if (gen3.length <= gen6.length) throw new Error('3h harus menghasilkan lebih banyak baris dari 6h');
// asersi kunci
const rows = asw?.rows ?? [];
const total = rows.reduce((s, r) => s + (r.hours ?? 0), 0);
if (Math.abs(total - 16.75) > 1e-6) throw new Error(`Σ jam ${total} ≠ 16.75`);
if (!asw?.aswSpeedKts || !Number.isFinite(asw.aswSpeedKts)) throw new Error('ASW speed tidak terhitung');
const r1 = asw.rows[0]!;
if (r1.hours === null || Math.abs(r1.hours - 25 / 60) > 1e-6) throw new Error(`baris 1 ${r1.hours} ≠ 25 menit`);
console.log('VERIFIKASI OK — Σ jam = distress→datum; baris ujung parsial; ASW terhitung; mode 6j/3j tersimpan & Σ jam sama di kedua mode.');
