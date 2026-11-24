import { readFileSync } from 'node:fs';
import { extractCaseFacts } from '../SAR-Calculation/src/lib/ai/caseTextEnrich';
import { buildIamsarCasePlan } from '../SAR-Calculation/src/lib/ai/iamsarCasePlan';
const text = readFileSync('/tmp/pk-tal.txt', 'utf8');
const facts = extractCaseFacts(text);
const plan = buildIamsarCasePlan(facts, text);
console.log(JSON.stringify(plan, null, 2));
