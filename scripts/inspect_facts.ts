import { readFileSync } from 'node:fs';
import { extractCaseFacts } from '../SAR-Calculation/src/lib/ai/caseTextEnrich';
const text = readFileSync('/tmp/pk-tal.txt', 'utf8');
const facts = extractCaseFacts(text);
console.log(JSON.stringify(facts, null, 2));
