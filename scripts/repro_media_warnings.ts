/**
 * REPRO: warning "Data media belum lengkap" pada Media Plot worksheet —
 * kasus PK-TAL (Final Test XL 2026), 3 SRU (HB-30/04 heli, PK-ELS,
 * KN SAR Drupada), mode multi-unit.
 *
 * Jalur yang DISIMULASIKAN persis aplikasi:
 *  1. buildIamsarCasePlan dari teks soal → store form.
 *  2. Keputusan planner (ea.*) + pembagian sub-area sa.fac.*.
 *  3. Alokasi aset persist (localStorage) + plansByAsset dengan geometri
 *     strip hasil splitIamsarSubAreas (sama seperti patch decisionAutoFill).
 *  4. Operation group persist mode multi.
 *  5. buildIamsarMapOverlay → warnings (panel "Data media belum lengkap").
 */
process.env.DATABASE_URL ??= 'file:/tmp/sar-repro-media.db';
process.env.SAR_AUTH_SECRET ??= 'sar-repro-secret';
process.env.NODE_ENV ??= 'test';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string): string | null { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}
const storage = new MemoryStorage();
(globalThis as Record<string, unknown>).window = {
  localStorage: storage,
  dispatchEvent: () => true,
};
(globalThis as Record<string, unknown>).localStorage = storage;

import { extractCaseFacts, classifySarCaseKind } from '../src/lib/ai/caseTextEnrich';
import { buildIamsarCasePlan } from '../src/lib/ai/iamsarCasePlan';
import { remapIamsarAdwPassKeys } from '../src/lib/sar/iamsarAiBridge';
import { buildIamsarMapOverlay } from '../src/lib/sar/iamsarMapOverlay';
import { splitIamsarSubAreas } from '../src/lib/sar/iamsarSubAreas';
import {
  formStoreFromValues,
  buildIamsarResults,
} from '../src/lib/sar/iamsarFormState';
import {
  mergeIamsarAssetAllocCase,
  readIamsarAssetAllocPersist,
  writeIamsarAssetAllocPersist,
} from '../src/lib/sar/iamsarAssetAllocStore';
import { emptyAssetPatternPlan, type IamsarAssetPatternPlan } from '../src/methods/iamsar/assetPattern';
import {
  IAMSAR_OPERATION_GROUP_KEY,
  EMPTY_IAMSAR_OPERATION_GROUP,
  sanitizeIamsarOperationGroup,
  type IamsarOperationGroup,
} from '../src/methods/iamsar/multiUnit';
import type { LatLng } from '../src/lib/sar/geo';

const PK_TAL_TEXT = [
  'Pada tanggal 18 November 2026 pukul 14.10 WIB Kantor SAR Banten menerima',
  'informasi dari Jakarta Air Traffic Service (JATSC), bahwa pada pukul 13.50 WIB JATSC',
  'menerima panggilan “MAYDAY” dari pesawat dengan callsign PK-TAL setelah cek point',
  'ENSIB di ketinggian FL200 dengan heading 103⁰(M). Dilaporkan bahwa PK-TAL',
  'mengalami kerusakan mesin dan diindikasikan akan ditching. Berdasarkan data flight',
  'plan, perlengkapan keselamatan yang tersedia di PK-TAL adalah 1 buah life raft kapasitas',
  '6 orang dan POB PK-TAL sebanyak 5 orang. Pencarian selanjutnya akan dimulai pada',
  '19 November 2026 pukul 07.00 WIB (Datum Time).',
  '',
  '2. Data perhitungan Aeronautical Drift :',
  '• Koordinat Lost Contact : 06° 52′ 46″ S – 105° 15′ 41″ E',
  '• Glide Speed                : 121 Knots',
  '• Glide Ratio                : 6:1',
  '• Variation                  : 1⁰ E',
  '',
  'ALTITUDE         DIRECTION          VELOCITY',
  'Surface             45⁰               5',
  '3000 Feet            55⁰              10',
  '6000 Feet            65⁰              15',
  '9000 Feet            75⁰              20',
  '12000 Feet           85⁰              15',
  '18000 Feet           95⁰              10',
  '24000 Feet           105⁰             20',
  '',
  '3. Data arus, angin, dan asset SRU :',
  'Arus laut di lokasi : 250⁰ / 0,3 knots',
  'Data angin dari tanggal 18 November 2026:',
  '1) 00.00       50⁰ / 5 kts',
  '2) 06.00       69⁰ / 10 kts',
  '3) 12.00       80⁰ / 12 kts',
  '4) 18.00       96⁰ / 10 kts',
  '5) 00.00       102⁰ / 7 kts',
  '6) 06.00       90⁰ / 9 kts',
  '',
  'Navigasi Equioment     : GPS',
  '',
  'SRU               Helikopter           Helikopter           Rescue Boat',
  'Tipe                                     Kapal 40 m',
  'Call-Sign                  HR-3604              PK-ELS              KN SAR Drupada',
  'TAS / Speed di area      90 kts               90 kts               15 kts',
  'Visibility                10 km                10 km               20 km',
  'Wind                055⁰ / 20 kts         055⁰ / 20 kts        055⁰ / 20 kts',
  'Captain                   Joko                  Agus                Budi',
].join('\n');

// ── 1) Rencana kasus → store ────────────────────────────────────────────
const facts = extractCaseFacts(PK_TAL_TEXT);
const casePlan = buildIamsarCasePlan(facts, PK_TAL_TEXT);
const values = Object.assign({}, ...casePlan.entries.map((e) => e.values));

// ── 2) Keputusan planner + sub-area fasilitas (state pasca rekomendasi) ─
const planningValues: Record<string, string> = {
  ...remapIamsarAdwPassKeys(values),
  'zta.c1.r3': '90',
  'zta.c1.r4': '2',
  'zta.c1.r5': '8',
  'zta.c1.r8': '6.2',
  'zta.c1.r9': '0.9',
  'ea.c1.s': '7',
  'ea.datumKind': 'leeway',
  'ea.fsMode': 'normal',
  'ea.orientation': '90',
  'ea.areaShape': 'rectangle',
  'ea.areaShapeConfirmed': 'ya',
  'sa.enabled': 'ya',
  'sa.fac.1.name': 'HR-3604',
  'sa.fac.1.v': '90',
  'sa.fac.1.t': '0.5',
  'sa.fac.1.s': '7',
  'sa.fac.2.name': 'PK-ELS',
  'sa.fac.2.v': '90',
  'sa.fac.2.t': '0.5',
  'sa.fac.2.s': '7',
  'sa.fac.3.name': 'KN SAR Drupada',
  'sa.fac.3.v': '15',
  'sa.fac.3.t': '12',
  'sa.fac.3.s': '6',
};
const store = formStoreFromValues(planningValues);
const results = buildIamsarResults(store);

console.log('=== ENGINE ===');
console.log('EA length/width:', results.ea?.lengthNm, '×', results.ea?.widthNm, 'R:', results.ea?.rNm);
console.log('Datum DD:', results.datum?.ddNm, 'E:', results.datum?.e?.E);

// ── 3) Alokasi aset persist + plansByAsset (strip split) ──────────────
const datumMid: LatLng = results.datum?.datumLeft && results.datum?.datumRight
  ? {
      lat: (results.datum.datumLeft.lat + results.datum.datumRight.lat) / 2,
      lng: (results.datum.datumLeft.lng + results.datum.datumRight.lng) / 2,
    }
  : results.datum?.datumLeft ?? results.datum?.datumRight!;
console.log('datumMid:', datumMid.lat.toFixed(5), datumMid.lng.toFixed(5));

const split = splitIamsarSubAreas({
  center: datumMid,
  lengthNm: results.ea!.lengthNm!,
  widthNm: results.ea!.widthNm!,
  orientationDegT: 90,
  facilities: [
    { name: 'HR-3604', vKts: 90, tHours: 0.5, sNm: 7 },
    { name: 'PK-ELS', vKts: 90, tHours: 0.5, sNm: 7 },
    { name: 'KN SAR Drupada', vKts: 15, tHours: 12, sNm: 6 },
  ],
});
console.log('=== SPLIT ===');
split.subAreas.forEach((sa) => console.log(sa.designation, sa.facilityName, `${sa.lengthNm.toFixed(1)}×${sa.widthNm.toFixed(1)}`, 'center', sa.center.lat.toFixed(5), sa.center.lng.toFixed(5)));
console.log('split.warnings:', split.warnings);
console.log('complete:', split.complete);

const mkPlan = (assetId: string, sub: { designation: string; facilityName: string; center: LatLng; lengthNm: number; widthNm: number }, code: string, eaColumn: number, callSign: string, altitudeM: number): IamsarAssetPatternPlan => ({
  ...emptyAssetPatternPlan(assetId),
  code: code as IamsarAssetPatternPlan['code'],
  subAreaId: sub.designation,
  eaColumn,
  orientationDeg: 90,
  lengthNm: sub.lengthNm,
  widthNm: sub.widthNm,
  center: sub.center,
  callSign,
  searchAltitudeM: altitudeM,
  commenceTime: '07:00',
});

const m1 = mergeIamsarAssetAllocCase('udara', { sruName: 'HB-30/04', sruType: 'helicopter', homeBaseName: 'PANGKALAN-A', homeBasePos: { lat: -6.0, lng: 106.0 }, transitSpeedKts: 120, searchSpeedKts: 90, enduranceHours: 5, sweepWidthNm: 7 }, datumMid);
const m2 = mergeIamsarAssetAllocCase('laut', { sruName: 'PK-ELS', sruType: 'rescue-vessel', homeBaseName: 'PORT-B', homeBasePos: { lat: -5.9, lng: 106.2 }, transitSpeedKts: 12, searchSpeedKts: 90, enduranceHours: 5, sweepWidthNm: 7 }, datumMid);
writeIamsarAssetAllocPersist('laut', m2.persist); // tulis dulu agar merge berikutnya menumpuk
const m3 = mergeIamsarAssetAllocCase('laut', { sruName: 'KN SAR Drupada', sruType: 'rescue-vessel', homeBaseName: 'PORT-C', homeBasePos: { lat: -5.8, lng: 106.1 }, transitSpeedKts: 12, searchSpeedKts: 15, enduranceHours: 7, sweepWidthNm: 6 }, datumMid);
const id1 = m1.asset.id, id2 = m2.asset.id, id3 = m3.asset.id;

writeIamsarAssetAllocPersist('udara', {
  ...m1.persist,
  plansByAsset: { ...(m1.persist.plansByAsset ?? {}), ...(split.subAreas[0] ? { [id1]: mkPlan(id1, split.subAreas[0], 'PS', 1, 'HB-30/04', 300) } : {}) },
});
const lautPlans: Record<string, IamsarAssetPatternPlan> = { ...(m3.persist.plansByAsset ?? {}) };
if (split.subAreas[1]) lautPlans[id2] = mkPlan(id2, split.subAreas[1], 'PS', 2, 'PK-ELS', 0);
if (split.subAreas[2]) lautPlans[id3] = mkPlan(id3, split.subAreas[2], 'PS', 3, 'KN SAR Drupada', 0);
writeIamsarAssetAllocPersist('laut', {
  ...m3.persist,
  plansByAsset: lautPlans,
});

// ── 4) Operation group mode multi (metode: tanpa pola gabungan) ────────
const group: IamsarOperationGroup = {
  ...EMPTY_IAMSAR_OPERATION_GROUP,
  operationId: 'OPS-REPRO-001',
  datumId: 'DATUM-REPRO-001',
  searchPlanId: 'SPLAN-REPRO-001',
  mode: 'multi',
  method: '',
  smc: 'SMC Repro',
  osc: 'OSC Repro',
  audit: [],
} as IamsarOperationGroup;
storage.setItem(IAMSAR_OPERATION_GROUP_KEY, JSON.stringify(group));

// ── 5) Overlay peta (Media Plot worksheet) ─────────────────────────────
const persistU = readIamsarAssetAllocPersist('udara');
const persistL = readIamsarAssetAllocPersist('laut');
console.log('persist udara assets:', persistU.assets.map((a) => `${a.name}[${a.id}]`).join(', '), '| plans:', Object.keys(persistU.plansByAsset ?? {}).length);
console.log('persist laut assets:', persistL.assets.map((a) => `${a.name}[${a.id}]`).join(', '), '| plans:', Object.keys(persistL.plansByAsset ?? {}).length);
const overlay = buildIamsarMapOverlay(store, results);
console.log('=== OVERLAY WARNINGS (Data media belum lengkap) ===');
overlay.warnings.forEach((w, i) => console.log(`[${i + 1}]`, w));
console.log('=== OVERLAY NOTES (informasi, bukan kekurangan) ===');
overlay.notes.forEach((w, i) => console.log(`[${i + 1}]`, w));
console.log('=== poligon:', overlay.polygons.length, 'markers:', overlay.markers.length, 'lines:', overlay.lines.length);

// ── 6) Instrumentasi: dari mana gap 393.87 berasal? ────────────────────
import { validateIamsarSubAreas, assetSearchAreaPolygon, validateIamsarPolygon, convexOverlapAreaNm2 } from '../src/methods/iamsar/multiUnit';
import { emptyAssetPatternPlan as eap } from '../src/methods/iamsar/assetPattern';
const unitsAll = [readIamsarAssetAllocPersist('udara'), readIamsarAssetAllocPersist('laut')].flatMap((saved) => saved.assets.map((asset) => ({ asset, plan: saved.plansByAsset?.[asset.id] })));
console.log('=== INSTRUMEN ===');
console.log('units:', unitsAll.map(({ asset, plan }) => `${asset.name} plan=${plan ? `${plan.code} ${plan.lengthNm}×${plan.widthNm} @${plan.orientationDeg}° center ${plan.center?.lat.toFixed(4)},${plan.center?.lng.toFixed(4)}` : 'NULL'}`).join(' ; '));
const multiUnits2 = unitsAll.map(({ asset, plan }) => ({ id: asset.id, name: asset.name, type: asset.type, searchSpeedKts: asset.searchSpeedKts, finalSnm: null, plan: plan ?? eap(asset.id) }));
const checks2 = validateIamsarSubAreas(multiUnits2, overlay.searchArea?.corners ?? undefined, []);
checks2.forEach((c) => console.log('check:', c.id, c.status, c.message));
console.log('overall areaNm2:', overlay.searchArea?.corners ? validateIamsarPolygon(overlay.searchArea.corners).areaNm2.toFixed(2) : 'n/a');
unitsAll.forEach(({ asset, plan }) => {
  if (!plan) return;
  const rect = assetSearchAreaPolygon(plan);
  if (!rect || !overlay.searchArea?.corners) return;
  const ov = convexOverlapAreaNm2(rect, overlay.searchArea.corners);
  console.log(`${asset.name}: rect area=${validateIamsarPolygon(rect).areaNm2.toFixed(2)} overlap=${ov.toFixed(2)}`);
});

// ── 7) Payload injeksi browser (E2E) ─────────────────────────────────────
import { writeFileSync } from 'fs';
const inject = {
  formStore: { values: planningValues },
  udara: JSON.parse(storage.getItem('sar.iamsar.assetAlloc.udara') ?? 'null'),
  laut: JSON.parse(storage.getItem('sar.iamsar.assetAlloc.laut') ?? 'null'),
  group: JSON.parse(storage.getItem(IAMSAR_OPERATION_GROUP_KEY) ?? 'null'),
};
writeFileSync('/tmp/pk_tal_inject.json', JSON.stringify(inject, null, 1));
console.log('payload ditulis: /tmp/pk_tal_inject.json');
