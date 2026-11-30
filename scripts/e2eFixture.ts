/**
 * Fixture E2E browser — tulis dua file JSON:
 *  - /tmp/e2e-alloc.json : persist sar.iamsar.assetAlloc.laut (KN REG SATU, S=0)
 *  - /tmp/e2e-store.json : persist sar.iamsar.forms.v2 (plan generator + W kartu WS2)
 * Nilai identik dengan tests/iamsarAutoSweepWidth.test.ts (marine fixture).
 */
import { buildIamsarApplyPlan, generateIamsarCase } from '../src/lib/sar/iamsarCaseGenerator';
import { emptyAssetPatternPlan } from '../src/methods/iamsar/assetPattern';
import { writeFileSync } from 'node:fs';

const { case: generated } = generateIamsarCase({ seed: 'sw-reg-marine', scenarioType: 'marine' });
const values: Record<string, string> = {};
for (const entry of buildIamsarApplyPlan(generated)) Object.assign(values, entry.values);
values['zta.searchEnvironment'] = 'maritime';
values['ws2.w.sru-reg-1%40auto-l1'] = '1.45';

const alloc = {
  assets: [{
    id: 'sru-reg-1', name: 'KN REG SATU', type: 'rescue-vessel',
    homeBaseName: 'Pelabuhan Reg', homeBasePos: { lat: -3.4, lng: 118.0 },
    transitSpeedKts: 12, searchSpeedKts: 18, enduranceHours: 24,
    sweepWidthNm: 0, assignedSubArea: 'AUTO-L1',
  }],
  csp: { lat: -3.35, lng: 118.1 },
  exitPoint: { lat: -3.3, lng: 118.2 },
  ao: 0,
  depTimeByAsset: { 'sru-reg-1': '08:00' },
  plansByAsset: { 'sru-reg-1': emptyAssetPatternPlan('sru-reg-1') },
};
// Isi eaColumn rencana = 1 (kolom EA pertama — dipakai rantai geometri).
alloc.plansByAsset['sru-reg-1'].eaColumn = 1;

writeFileSync('/tmp/e2e-alloc.json', JSON.stringify(alloc));
writeFileSync('/tmp/e2e-store.json', JSON.stringify({ values }));
console.log('fixture written:', Object.keys(values).length, 'store keys');
