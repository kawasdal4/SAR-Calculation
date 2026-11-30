/**
 * Seed kasus PK-TAL (upload "Pusat Final Test XL 2026") — replikasi JALUR
 * PRODUKSI AI Asisten → "Terapkan":
 *   1. route chat: extractCaseFacts → buildIamsarCasePlan → set_iamsar_fields
 *      per form (deterministik);
 *   2. client: emitIamsarAiFieldUpdate per formId (sanitizer + aiFilled);
 *   3. route: iamsarAssetAllocCallsFromFacts → set_iamsar_asset_allocation_case
 *      per SRU; client: mergeIamsarAssetAllocCase + writeIamsarAssetAllocPersist.
 * Urutan PENTING: fields dulu, baru assets — urutan pesan produksi yang memicu
 * laporan operator "S go/S back tidak muncul".
 * Output: JSON localStorage (sar.iamsar.forms.v2 + assetAlloc udara/laut) ke
 * /tmp/pktal_seed.json untuk injeksi browser E2E.
 */
/* eslint-disable no-console */
import { readFileSync, writeFileSync } from 'node:fs';

// ---- shim localStorage browser (jalur persist aktual) ----
const storage = new Map<string, string>();
const ls = {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => { storage.set(k, v); },
  removeItem: (k: string) => { storage.delete(k); },
  clear: () => storage.clear(),
};
(globalThis as unknown as Record<string, unknown>).window = {
  localStorage: ls,
  dispatchEvent: () => true,
  addEventListener: () => {},
  removeEventListener: () => {},
};
(globalThis as unknown as Record<string, unknown>).localStorage = ls;

const { extractCaseFacts } = await import('../src/lib/ai/caseTextEnrich');
const { buildIamsarCasePlan, iamsarAssetAllocCallsFromFacts } = await import('../src/lib/ai/iamsarCasePlan');
const { emitIamsarAiFieldUpdate } = await import('../src/lib/sar/iamsarAiBridge');
const {
  mergeIamsarAssetAllocCase,
  writeIamsarAssetAllocPersist,
  readIamsarAssetAllocPersist,
} = await import('../src/lib/sar/iamsarAssetAllocStore');

const text = readFileSync(process.argv[2] ?? '/tmp/case.txt', 'utf8');
const facts = extractCaseFacts(text);
const plan = buildIamsarCasePlan(facts, text);

console.log(`plan.entries=${plan.entries.length} missing=${plan.missing.length}`);
for (const entry of plan.entries) {
  console.log(`  [${entry.formId}] ${Object.keys(entry.values).length} isian`);
  emitIamsarAiFieldUpdate({ formId: entry.formId, values: entry.values });
}

// Kartu KONFIRMASI SEARCH OBJECT (produksi: operator memilih di kolom chat).
// Simulasi: tulis langsung id.searchObject / id.caseTitle dari usulan
// deterministik (sama seperti hasil konfirmasi operator).
if (plan.identity?.searchObject) {
  emitIamsarAiFieldUpdate({ formId: 'iamsar-id', values: {
    'id.searchObject': plan.identity.searchObject,
    ...(plan.identity.caseTitle ? { 'id.caseTitle': plan.identity.caseTitle } : {}),
  } });
  console.log(`identity: searchObject="${plan.identity.searchObject}" caseTitle="${plan.identity.caseTitle ?? ''}"`);
}

// Panggilan model "iamsar-zta" (lookup tabel Appendix N): visibilitas 10 km
// → 5.4 NM, weather band N-7 dari angin 20 kt → moderate, angin permukaan
// pencarian 20 kt (tabel SRU soal) — sesuai instruksi tool produksi.
emitIamsarAiFieldUpdate({ formId: 'iamsar-zta', values: {
  'zta.visNm': '5.4',
  'zta.weather': 'moderate',
  'zta.windSpeedKts': '20',
} });
console.log('zta: visNm=5.4 weather=moderate windSpeedKts=20');

// Lembar Alokasi Aset per SRU (urutan produksi: SETELAH fields).
const sruFacts = (facts as { sruCandidates?: { value?: Record<string, unknown>[] } }).sruCandidates?.value ?? [];
const assetCalls = iamsarAssetAllocCallsFromFacts(sruFacts, []);
for (const call of assetCalls) {
  const p = call.payload as {
    sruType: string; homeBaseLat?: number; homeBaseLng?: number;
  };
  const domain = /helicopter|fixed-wing/.test(p.sruType) ? 'udara' as const : 'laut' as const;
  const hasCoords = Number.isFinite(p.homeBaseLat) && Number.isFinite(p.homeBaseLng)
    && ((p.homeBaseLat ?? 0) !== 0 || (p.homeBaseLng ?? 0) !== 0);
  const basePos = hasCoords
    ? { lat: p.homeBaseLat as number, lng: p.homeBaseLng as number }
    : { lat: 0, lng: 0 };
  const { persist } = mergeIamsarAssetAllocCase(domain, call.payload as never, basePos);
  writeIamsarAssetAllocPersist(domain, persist);
  console.log(`asset[${domain}] ${call.sruName} (${call.payload.sruType}) base=${basePos.lat},${basePos.lng}`);
}

const out = {
  forms: storage.get('sar.iamsar.forms.v2') ?? null,
  udara: storage.get('sar.iamsar.assetAlloc.udara') ?? null,
  laut: storage.get('sar.iamsar.assetAlloc.laut') ?? null,
};
writeFileSync('/tmp/pktal_seed.json', JSON.stringify(out, null, 2));
console.log('\n== ringkas store ==');
const store = JSON.parse(out.forms ?? '{}') as { values: Record<string, string> };
for (const key of ['lat', 'lng', 'id.searchObject', 'id.caseTitle', 'zta.visNm', 'zta.weather',
  'lw.entry', 'twc.path', 'adw.pass', 'ea.datumKind', 'ea.fsMode', 'id.dateTime']) {
  console.log(`  ${key} = ${JSON.stringify(store.values[key])}`);
}
console.log(`udara assets=${JSON.parse(out.udara ?? '{}').assets?.length} laut assets=${JSON.parse(out.laut ?? '{}').assets?.length}`);
console.log('written /tmp/pktal_seed.json');
