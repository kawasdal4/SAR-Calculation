/**
 * DEBUG: jalankan extractCaseFacts + buildIamsarCasePlan atas teks soal kasus
 * PK-TAL Final Test XL 2026 (pdftotext -layout) untuk melihat fakta apa yang
 * ditemukan / hilang, dan nilai plan per form.
 */
import { readFileSync } from 'node:fs';
import { extractCaseFacts } from '../src/lib/ai/caseTextEnrich';
import { buildIamsarCasePlan } from '../src/lib/ai/iamsarCasePlan';

const text = readFileSync('/tmp/soal_kasus.txt', 'utf8');

const facts = extractCaseFacts(text);
const plan = buildIamsarCasePlan(facts, text);

console.log('=== FACTS (meta/summary) ===');
for (const [key, fact] of Object.entries(facts as unknown as Record<string, { value?: unknown; meta?: unknown } | undefined>)) {
  if (!fact || fact.value === undefined || fact.value === null) continue;
  const v = JSON.stringify(fact.value);
  console.log(`${key}: ${v.length > 220 ? v.slice(0, 220) + '…' : v}`);
}

console.log('\n=== datumTimeCandidates ===');
for (const c of facts.datumTimeCandidates?.value ?? []) {
  console.log(`- [${c.label}] ${c.value}`);
}

console.log('\n=== PLAN entries ===');
for (const e of plan.entries) {
  console.log(`\n-- ${e.formId} (${Object.keys(e.values).length} keys) — ${e.note ?? ''}`);
  for (const [k, v] of Object.entries(e.values)) console.log(`   ${k} = ${v}`);
}

console.log('\n=== ASSUMPTIONS ===');
for (const a of plan.assumptions) console.log(`- ${a}`);
console.log('\n=== MISSING ===');
for (const m of plan.missing) console.log(`- ${m}`);
