// Verifikasi manual: cetak label overlay dari store uji iamsarCasePlan.test.ts
import { IAMSAR_WS1_DEFAULTS } from '../SAR-Calculation/src/lib/sar/iamsarWs1State';
import { buildIamsarResults } from '../SAR-Calculation/src/lib/sar/iamsarFormState';
import { buildIamsarMapOverlay } from '../SAR-Calculation/src/lib/sar/iamsarMapOverlay';
import type { IamsarFormStore } from '../SAR-Calculation/src/lib/sar/iamsarFormState';

const store: IamsarFormStore = {
  values: { ...IAMSAR_WS1_DEFAULTS, 'lw.entry': 'n2-aviation-4-6-person-no-drogue' },
  overrides: [],
  snapshots: {},
};
const results = buildIamsarResults(store);
const overlay = buildIamsarMapOverlay(store, results);
console.log('datumInput?', results.datumInput ? 'ADA' : 'null');
console.log('datum?', results.datum ? 'ADA' : 'null');
console.log('lines:');
overlay.lines.forEach((l) => console.log(`  [${l.dashed ? 'dashed' : 'solid '}]${l.arrow ? '→' : ' '} ${l.color} "${l.label ?? '(tanpa label)'}"`));
console.log('circles:', overlay.circles.map((c) => c.label));
console.log('markers:', overlay.markers.map((m) => m.label));
