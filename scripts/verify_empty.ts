import { buildIamsarResults, formStoreFromValues } from '/home/z/my-project/SAR-Calculation/src/lib/sar/iamsarFormState';
import { buildIamsarMapOverlay } from '/home/z/my-project/SAR-Calculation/src/lib/sar/iamsarMapOverlay';

const store = formStoreFromValues({});
const results = buildIamsarResults(store);
console.log('datumInput:', results.datumInput === null ? 'null (benar — tanpa data soal)' : JSON.stringify(results.datumInput?.initial));
const overlay = buildIamsarMapOverlay(store, results);
console.log('markers:', overlay.markers.map((m) => m.label));
console.log('lines:', overlay.lines.length, 'circles:', overlay.circles.length);
console.log('warnings[0..2]:', overlay.warnings.slice(0, 3));
