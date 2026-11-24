/**
 * Verifikasi bug #4: hasil penghitungan tergambar di peta (overlay) —
 * simulasi kasus marine penuh (plan generator → store → engine → overlay).
 */
import { generateIamsarCase, buildIamsarApplyPlan } from '../SAR-Calculation/src/lib/sar/iamsarCaseGenerator';
import { buildIamsarMapOverlay } from '../SAR-Calculation/src/lib/sar/iamsarMapOverlay';
import { buildIamsarResults, formStoreFromValues } from '../SAR-Calculation/src/lib/sar/iamsarFormState';

const { case: c } = generateIamsarCase({ seed: '42', scenarioType: 'marine', difficulty: 'sedang' });
const plan = buildIamsarApplyPlan(c);
const values: Record<string, string> = {};
for (const entry of plan) Object.assign(values, entry.values);

// Keputusan rantai minimum agar engine jalan (seperti tombol apply plan).
values['adw.pass'] = 'p1';
values['lw.entry'] = 'n2-aviation-4-6-person-no-drogue';
values['wc.hemi'] = 'north';
values['twc.path'] = 'computed';
values['ea.datumKind'] = 'leeway';
values['ea.orientation'] = '090';
values['ea.areaShape'] = 'rectangle';
values['ea.areaShapeConfirmed'] = 'ya';

const store = formStoreFromValues(values);
import { buildDatumEngineInput } from '../SAR-Calculation/src/lib/sar/iamsarFormState';
import { IAMSAR_WS1_DEFAULTS, parseDegText } from '../SAR-Calculation/src/lib/sar/iamsarWs1State';
const results = buildIamsarResults(store);
console.log('--- plan keys ---');
console.log(Object.keys(values).sort().join(', '));
console.log('--- engine ---');
console.log('datum:', results.datum?.datumLeft, results.datum?.datumRight, 'DD:', results.datum?.ddNm?.toFixed(2), 'E:', results.datum?.e?.E?.toFixed(2));
console.log('ea:', results.ea?.lengthNm, results.ea?.widthNm, results.ea?.rNm);
console.log('datumInput:', results.datumInput ? 'ada' : 'TIDAK ADA');
console.log('asw:', results.asw?.aswSpeedKts, 'twc:', results.twc?.selected, 'lw:', results.lw?.left, results.lw?.right, 'wc:', results.wc);
const di = results.datumInput;
console.log('datumInput detail:', di ? JSON.stringify({pos: di.initial, twc: di.twc, lw: di.lw}) : 'null');

const overlay = buildIamsarMapOverlay(store, results);
console.log('--- overlay ---');
console.log('lkp:', overlay.lkp);
console.log('markers:', overlay.markers.map((m) => m.label));
console.log('lines:', overlay.lines.map((l) => l.label));
console.log('circles:', overlay.circles.map((circ) => circ.label));
console.log('polygons:', overlay.polygons.map((p) => p.label));
console.log('warnings:', overlay.warnings);
console.log('areaShape:', overlay.areaShape, 'searchArea:', overlay.searchArea !== null);
