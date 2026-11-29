/**
 * E2E DEBUG — simulasi pipeline pasca-model di route.ts untuk soal kasus
 * PK-TAL Final Test XL 2026 dengan panggilan gabungan 283 kunci (bug user):
 * 1. extractCaseFacts + buildIamsarCasePlan (sintesis deterministik)
 * 2. splitIamsarFieldsCall atas panggilan gabungan model (283 kunci)
 * 3. Merge plan → functionCalls final
 * 4. Validasi parseIamsarFieldsArgs per panggilan final (persis validasi client)
 * 5. Cek nilai kunci krusial (Time of observation HHMM, koordinat, arus)
 * 6. Cetak jangkar baru (ASW/TWC/waktu kejadian)
 */
import { readFileSync } from 'node:fs';
import { extractCaseFacts, formatIamsarAswCaseDataAnchor, formatIamsarCurrentAnchor, formatIndoDateFull } from '../src/lib/ai/caseTextEnrich';
import { buildIamsarCasePlan, resolveIncidentDateTime } from '../src/lib/ai/iamsarCasePlan';
import { parseIamsarFieldsArgs, splitIamsarFieldsCall } from '../src/lib/ai/tools/iamsarFields';
import { IAMSAR_FORM_REGISTRY } from '../src/methods/iamsar/forms/registry';

const text = readFileSync('/tmp/soal_kasus.txt', 'utf8');
const facts = extractCaseFacts(text);
const plan = buildIamsarCasePlan(facts, text);

// ── 1. Panggilan gabungan model: SEMUA kunci registry + decision dalam SATU call
const mergedValues: Record<string, string> = {};
for (const entry of Object.values(IAMSAR_FORM_REGISTRY)) {
  for (const f of entry.def.fields as Array<{ kind?: string; storeKey?: string }>) {
    if (f.kind === 'input' && f.storeKey) mergedValues[f.storeKey] = '1';
  }
}
mergedValues['wc.hemi'] = 'south';
mergedValues['lw.entry'] = 'n2-aviation-4-6-person-no-drogue';
mergedValues['twc.path'] = 'computed';
mergedValues['adw.pass'] = 'p1';
console.log(`[sim] Model mengirim 1 panggilan set_iamsar_fields dengan ${Object.keys(mergedValues).length} storeKey`);

// Validasi LAMA (tanpa split) → pasti ditolak
const direct = parseIamsarFieldsArgs({ formId: 'iamsar-awa', values: mergedValues });
console.log(`[sim] Validasi langsung (perilaku lama): ok=${direct.ok}${!direct.ok && direct.errors[0] ? ` — ${direct.errors[0]}` : ''}`);

// ── 2. Split (logika route.ts)
const splitPerForm = new Map<string, Record<string, string>>();
const parts = splitIamsarFieldsCall({ formId: 'iamsar-awa', values: mergedValues });
for (const part of parts) {
  splitPerForm.set(part.formId, { ...(splitPerForm.get(part.formId) ?? {}), ...part.values });
}
console.log(`[sim] Split → ${splitPerForm.size} panggilan per form: ${[...splitPerForm.entries()].map(([id, v]) => `${id}:${Object.keys(v).length}`).join(', ')}`);

// ── 3. Sintesis deterministik merge (logika route.ts)
const functionCalls: Array<{ name: string; arguments: Record<string, unknown> }> = [
  ...[...splitPerForm.entries()].map(([formId, values]) => ({ name: 'set_iamsar_fields', arguments: { formId, values } })),
];
for (const entry of plan.entries) {
  const existing = functionCalls.find((fc) => fc.name === 'set_iamsar_fields' && (fc.arguments as { formId?: string }).formId === entry.formId);
  if (existing) {
    const v = (existing.arguments.values ?? {}) as Record<string, unknown>;
    existing.arguments.values = { ...v, ...entry.values };
  } else {
    functionCalls.push({ name: 'set_iamsar_fields', arguments: { formId: entry.formId, values: entry.values } });
  }
}
console.log(`[sim] Setelah sintesis deterministik: ${functionCalls.length} panggilan`);

// ── 4. Validasi final per panggilan (persis validasi client apply)
let allOk = true;
for (const fc of functionCalls) {
  const parsed = parseIamsarFieldsArgs(fc.arguments);
  const nKeys = Object.keys((fc.arguments as { values?: Record<string, unknown> }).values ?? {}).length;
  console.log(`[validasi] ${fc.arguments.formId} (${nKeys} kunci) → ok=${parsed.ok}${!parsed.ok ? ` — ${parsed.errors.slice(0, 2).join(' | ')}` : ''}`);
  if (!parsed.ok) allOk = false;
}
console.log(`[sim] SEMUA PANGGILAN VALID: ${allOk}`);

// ── 5. Nilai kunci krusial hasil akhir
const byForm = new Map(functionCalls.map((fc) => [fc.arguments.formId as string, (fc.arguments as { values: Record<string, string> }).values]));
const asw = byForm.get('iamsar-asw') ?? {};
const datum = byForm.get('iamsar-k13-datum') ?? {};
const adw = byForm.get('iamsar-adw') ?? {};
const twc = byForm.get('iamsar-twc') ?? {};
console.log('\n=== NILAI KRUSIAL FINAL ===');
console.log(`ASW r1 time (Time of observation): "${asw['asw.A.1-r1-time']}" — HARUS jam HHMM, bukan tanggal`);
console.log(`ASW r5 time (rollover 00.00): "${asw['asw.A.1-r5-time']}"`);
console.log(`ASW r6 time: "${asw['asw.A.1-r6-time']}"`);
console.log(`Datum lat/lng: ${datum.lat}, ${datum.lng}`);
console.log(`Datum intervalHours: ${datum.intervalHours}`);
console.log(`ADW A.1: ${adw['adw.A.1-date']} / ${adw['adw.A.1-time']} (UTC dari 18 Nov 2026 13.50 WIB)`);
console.log(`TWC B.2b: ${twc['twc.B.2b-dir']}° / ${twc['twc.B.2b-spd']} kts`);
console.log(`LW entry: ${(byForm.get('iamsar-lw') ?? {})['lw.entry']}`);
console.log(`Plan missing: ${plan.missing.length === 0 ? '(KOSONG — semua data ditemukan)' : plan.missing.join('; ')}`);

// ── 6. Jangkar baru
console.log('\n=== JANGKAR BARU (potongan) ===');
const aswAnchor = formatIamsarAswCaseDataAnchor(facts.surfaceWindSeries?.value ?? []);
console.log(aswAnchor?.split('\n').slice(0, 3).join('\n'));
console.log(formatIamsarCurrentAnchor(facts.current!.value!));
const incident = resolveIncidentDateTime(facts, text);
console.log(`Waktu kejadian (jangkar): ${formatIndoDateFull({ day: incident!.day, month: incident!.month, year: incident!.year })} pukul ${String(incident!.hour).padStart(2, '0')}.${String(incident!.minute).padStart(2, '0')} ${incident!.zone}`);
