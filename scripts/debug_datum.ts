/**
 * Debug datumInput null — periksa tiap field merged.
 */
import { generateIamsarCase, buildIamsarApplyPlan } from '../SAR-Calculation/src/lib/sar/iamsarCaseGenerator';
import { buildIamsarResults, formStoreFromValues } from '../SAR-Calculation/src/lib/sar/iamsarFormState';
import { buildMarineDatumInput, IAMSAR_WS1_DEFAULTS } from '../SAR-Calculation/src/lib/sar/iamsarWs1State';

const { case: c } = generateIamsarCase({ seed: '42', scenarioType: 'marine', difficulty: 'sedang' });
const plan = buildIamsarApplyPlan(c);
const values: Record<string, string> = {};
for (const entry of plan) Object.assign(values, entry.values);
values['adw.pass'] = 'p1';
values['lw.entry'] = 'n2-aviation-4-6-person-no-drogue';
values['wc.hemi'] = 'north';
values['twc.path'] = 'computed';

const store = formStoreFromValues(values);
const results = buildIamsarResults(store);

const twc = results.twc?.selected;
const lw = results.lw;
const legacy = { ...IAMSAR_WS1_DEFAULTS, ...store.values };
const merged = {
  ...legacy,
  twcDir: twc ? String(twc.dirDegT) : legacy.twcDir,
  twcSpeed: twc ? String(twc.speedKts) : legacy.twcSpeed,
  twcError: twc ? String(twc.errorKts) : legacy.twcError,
  lwLeftDir: lw?.left ? String(lw.left.dirDegT) : legacy.lwLeftDir,
  lwLeftSpeed: lw?.left ? String(lw.left.speedKts) : legacy.lwLeftSpeed,
  lwRightDir: lw?.right ? String(lw.right.dirDegT) : legacy.lwRightDir,
  lwRightSpeed: lw?.right ? String(lw.right.speedKts) : legacy.lwRightSpeed,
  lwError: lw?.lwErrorKts !== null && lw?.lwErrorKts !== undefined ? String(lw.lwErrorKts) : legacy.lwError,
};
console.log('merged:', JSON.stringify(merged, null, 1));
const built = buildMarineDatumInput(merged as never);
console.log('built langsung:', built !== null);
if (built === null) {
  for (const [k, v] of Object.entries(merged)) {
    const n = parseFloat(String(v).trim());
    if (!Number.isFinite(n)) console.log('TAK VALID:', k, '=', JSON.stringify(v));
  }
}
console.log('results.datumInput:', results.datumInput);
