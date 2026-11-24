import { readFileSync } from 'node:fs';
import { extractCaseFacts } from '../SAR-Calculation/src/lib/ai/caseTextEnrich';
import { buildIamsarCasePlan } from '../SAR-Calculation/src/lib/ai/iamsarCasePlan';
import { parseIamsarFieldsArgs } from '../SAR-Calculation/src/lib/ai/tools/iamsarFields';
const text = readFileSync('/tmp/pk-tal.txt', 'utf8');
const facts = extractCaseFacts(text);
const plan = buildIamsarCasePlan(facts, text);
for (const entry of plan.entries) {
  const parsed = parseIamsarFieldsArgs({ formId: entry.formId, values: entry.values });
  console.log(entry.formId, parsed.ok ? 'OK' : 'FAIL', parsed.ok ? Object.keys(parsed.applied.values).length : parsed.errors);
}
