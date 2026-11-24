/**
 * Probe buildIamsarMapOverlay dengan store seed yang sama seperti browser
 * (data TEST-ONLY) — cek koordinat LKP/datum/area dan label polygon.
 */
import { buildIamsarMapOverlay } from '../SAR-Calculation/src/lib/sar/iamsarMapOverlay';
import { buildIamsarResults } from '../SAR-Calculation/src/lib/sar/iamsarFormState';

const vals: Record<string, string> = {
  'awa.A.1-r1-alt': '30000', 'awa.A.1-r1-intFrom': '0', 'awa.A.1-r1-intTo': '3', 'awa.A.1-r1-kft': '30', 'awa.A.1-r1-dir': '200', 'awa.A.1-r1-spd': '35',
  'awa.A.1-r2-alt': '8000', 'awa.A.1-r2-intFrom': '3', 'awa.A.1-r2-intTo': '4', 'awa.A.1-r2-kft': '8', 'awa.A.1-r2-dir': '280', 'awa.A.1-r2-spd': '25',
  'awa.C.1': '30000', 'awa.C.2': '1',
  'asw.A.1-r1-time': '0600', 'asw.A.1-r1-dir': '210', 'asw.A.1-r1-spd': '15', 'asw.A.1-r1-intFrom': '0600', 'asw.A.1-r1-intTo': '1200',
  'asw.A.1-r2-time': '1200', 'asw.A.1-r2-dir': '250', 'asw.A.1-r2-spd': '12', 'asw.A.1-r2-intFrom': '1200', 'asw.A.1-r2-intTo': '1800',
  'asw.B.1': '17 Nov 2026', 'asw.B.2': '1800',
  'twc.B.1b-dir': '250', 'twc.B.1b-spd': '0.6',
  'twc.B.2b-dir': '240', 'twc.B.2b-spd': '0.3',
  'datum.A.3-lat': '-6.88', 'datum.A.3-lng': '105.26',
  'datum.B.1': '17 Nov 2026', 'datum.B.2': '06:56', 'datum.B.3': '10:56',
  'lw.entry': 'FIG 3-5', 'lw.errSub': '5',
  'ea.datumKind': 'leeway', 'ea.orientation': '90', 'ea.areaShape': 'rectangle', 'ea.areaShapeConfirmed': 'ya',
  'zta.c1.r3': '150', 'zta.c1.r4': '6', 'zta.c1.r5': '8', 'zta.c1.r8': '6.2', 'zta.c1.r9': '0.9',
  'ea.c1.s': '7',
};

const store = { values: vals, overrides: [], snapshots: {}, aiFilled: {} } as Parameters<typeof buildIamsarResults>[0];
const results = buildIamsarResults(store);
const ov = buildIamsarMapOverlay(store as never, results);

console.log('center:', ov.center);
console.log('lkp:', ov.lkp, 'datumL:', ov.datumLeft, 'datumR:', ov.datumRight);
console.log('searchArea:', ov.searchArea && {
  center: ov.searchArea.center,
  L: ov.searchArea.lengthNm.toFixed(1),
  W: ov.searchArea.widthNm.toFixed(1),
});
console.log('polygons:', ov.polygons.map((p) => `${p.label} @ [${p.points[0].lat.toFixed(2)},${p.points[0].lng.toFixed(2)}]`));
console.log('markers:', ov.markers.slice(0, 10).map((m) => `${m.label} @ [${m.position.lat.toFixed(2)},${m.position.lng.toFixed(2)}]`));
console.log('datum.e.E:', results.datum?.e.E?.toFixed(2), 'dd:', results.datum?.ddNm?.toFixed(2));
