import { computeMarineDatum } from '/home/z/my-project/SAR-Calculation/src/methods/iamsar/datum.ts';
import { buildMarineDatumInput, IAMSAR_WS1_DEFAULTS } from '/home/z/my-project/SAR-Calculation/src/lib/sar/iamsarWs1State.ts';
import { formatDmsDisplay } from '/home/z/my-project/SAR-Calculation/src/methods/iamsar/forms/overlay.ts';

const GOLDEN = computeMarineDatum(buildMarineDatumInput(IAMSAR_WS1_DEFAULTS) ?? null);
console.log('G.1-lat DMS:', formatDmsDisplay(GOLDEN?.datumLeft.lat, 'lat'));
console.log('G.1-lng DMS:', formatDmsDisplay(GOLDEN?.datumLeft.lng, 'lng'));
console.log('G.2-lat DMS:', formatDmsDisplay(GOLDEN?.datumRight.lat, 'lat'));
console.log('G.2-lng DMS:', formatDmsDisplay(GOLDEN?.datumRight.lng, 'lng'));
