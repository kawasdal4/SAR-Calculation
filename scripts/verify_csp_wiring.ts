/**
 * Verifikasi WIRING CSP/Exit Point otomatis dari Search Pattern tergambar
 * (laporan operator: "CSP & Exit Point harusnya otomatis saat pattern
 * tergambar; nilai S belum muncul").
 *
 * Tiga jalur yang direplikasi = persis flow IamsarAssetAllocationWorksheet:
 *   1. RENCANA PER LEMBAR: plan (code/center/dims/S) →
 *      resolveEffectiveTrackSpacing → computeAssetPatternGeometry →
 *      effectivePlanPoints → routesByAsset →
 *      calculateIamsarAssetAllocationSummary (blokir fail-closed §18.1 pakai
 *      calculateIamsarSruAssetBlocked — sama seperti summary asli).
 *   2. FALLBACK GLOBAL + AUTO-WIRING: pattern digambar di tab Pola & Plotting
 *      (computeIamsarPattern — engine sama) → computedIamsarPatternPoints →
 *      CSP/Exit global terisi → lembar TANPA rencana langsung punya
 *      S go/S back, Tr Go/Back, TSF, OSE.
 *   3. TANPA pattern & TANPA rencana → CSP/Exit global tetap (0,0) →
 *      fail-closed (TSF/OSE null) + NOTES "belum diisi" — bukan angka rekaan.
 */
import {
  emptyAssetPatternPlan,
  computeAssetPatternGeometry,
  effectivePlanPoints,
  resolveEffectiveTrackSpacing,
  type IamsarAssetPatternPlan,
} from '../src/methods/iamsar/assetPattern';
import {
  calculateIamsarSruAsset,
  calculateIamsarSruAssetBlocked,
  type IamsarAssetCalculation,
} from '../src/methods/iamsar/assetAllocation';
import { computeIamsarPattern, IAMSAR_PATTERN_CLEAN_INPUTS } from '../src/lib/sar/iamsarPatternState';

const baseAsset = {
  id: 't1', name: 'HR-3604', type: 'helicopter',
  homeBaseName: 'LATI', homeBasePos: { lat: -6.125, lng: 106.655 },
  transitSpeedKts: 150, searchSpeedKts: 90, enduranceHours: 2.75,
  sweepWidthNm: 10, assignedSubArea: '-',
  airEngineType: 'turbine', tafCondition: 'inter',
} as Parameters<typeof calculateIamsarSruAsset>[0];

let failures = 0;
const expect = (cond: boolean, label: string): void => {
  if (cond) {
    console.log(`  PASS — ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL — ${label}`);
  }
};

const report = (label: string, r: IamsarAssetCalculation): void => {
  console.log(`\n=== ${label} ===`);
  console.log(`  S go: ${r.transitGoDistanceNm.toFixed(2)} NM · S back: ${r.transitBackDistanceNm.toFixed(2)} NM · Tr Go: ${(r.transitGoHours * 60).toFixed(0)}' · Tr Back: ${(r.transitBackHours * 60).toFixed(0)}'`);
  console.log(`  TSF: ${r.tsfMinutes?.toFixed(1) ?? 'null'} · OSE: ${r.oseMinutes?.toFixed(1) ?? 'null'} min · A: ${r.sweepAreaNm2.toFixed(2)} NM²`);
  console.log(`  NOTES[0]: ${r.notes[0]}`);
};

/** Jalur 1 — rencana Search Pattern per lembar (rute/override planner). */
function runPlan(label: string, patch: Record<string, unknown>): IamsarAssetCalculation {
  const plan = { ...emptyAssetPatternPlan('t1'), ...patch } as IamsarAssetPatternPlan;
  const eaS = plan.eaColumn >= 1 ? 1.5 : null; // simulasi ea.cN.s terisi 1.5 NM
  const effS = resolveEffectiveTrackSpacing(plan, eaS);
  const geometry = computeAssetPatternGeometry(plan, effS.sNm);
  const points = effectivePlanPoints(plan, geometry, effS.sNm);
  // Paritas calculateIamsarAssetAllocationSummary: tanpa rencana → fallback
  // global; rencana aktif titik belum lengkap → calculateIamsarSruAssetBlocked
  // (fail-closed §18.1 — BUKAN pemanggilan biasa dengan (0,0)).
  let result: IamsarAssetCalculation;
  if (plan.code === '') {
    result = calculateIamsarSruAsset(baseAsset, { lat: 0, lng: 0 }, { lat: 0, lng: 0 }, 200, undefined);
  } else if (!points.csp || !points.exit) {
    result = calculateIamsarSruAssetBlocked(
      baseAsset,
      'Fail-closed: CSP/Exit Point rencana Search Pattern belum lengkap (Contour Search OS wajib Planner Override) — Transit Go/Back tidak dihitung dan tidak memakai CSP/Exit global (§18.1).',
    );
  } else {
    result = calculateIamsarSruAsset(
      baseAsset, points.csp, points.exit, 200,
      { csp: points.csp, exitPoint: points.exit, goFrom: plan.departurePos ?? baseAsset.homeBasePos },
    );
  }
  console.log(`\n=== ${label} ===`);
  console.log(`  effS: ${effS.sNm ?? 'null'} (${effS.source}) · geometry.error: ${geometry.error ?? '—'}`);
  console.log(`  points.csp: ${points.csp ? `${points.csp.lat.toFixed(4)},${points.csp.lng.toFixed(4)} (${points.cspSource})` : 'null'} · exit: ${points.exit ? `${points.exit.lat.toFixed(4)},${points.exit.lng.toFixed(4)} (${points.exitSource})` : 'null'}`);
  report('hasil lembar', result);
  return result;
}

// Kasus 1 — PS lengkap dengan S preliminary (pattern tergambar penuh):
// CSP/Exit otomatis dari geometri → S go/S back & TSF/OSE muncul.
const r1 = runPlan('PS + center + dims + S preliminary 1.0', {
  code: 'PS', center: { lat: -6.3, lng: 106.9 }, lengthNm: 30, widthNm: 20,
  orientationDeg: 45, prelimSnm: 1.0, prelimSource: 'rencana operasi',
});
expect(r1.transitGoDistanceNm > 0 && r1.transitBackDistanceNm > 0, 'S go/S back > 0 dari geometri pattern');
expect(r1.tsfMinutes !== null && r1.oseMinutes !== null && r1.oseMinutes > 0, 'TSF & OSE terhitung');
expect(r1.notes[0].startsWith('MAMPU'), 'NOTES menilai mampu menyapu area');

// Kasus 2 — PS TANPA S: fail-closed §18.1 (blocked), BUKAN jatuh ke (0,0).
const r2 = runPlan('PS + center + dims TANPA S', {
  code: 'PS', center: { lat: -6.3, lng: 106.9 }, lengthNm: 30, widthNm: 20, orientationDeg: 45,
});
expect(r2.tsfMinutes === null && r2.oseMinutes === null, 'TSF/OSE null (fail-closed)');
expect(r2.notes[0].startsWith('Fail-closed'), 'NOTES menjelaskan blokir §18.1 (bukan "0,0 = kosong")');

// Kasus 3 — PS terhubung kolom EA (S final baris 10 = 1.5 NM).
const r3 = runPlan('PS + EA kolom 1 (S final 1.5)', {
  code: 'PS', center: { lat: -6.3, lng: 106.9 }, lengthNm: 30, widthNm: 20,
  orientationDeg: 45, eaColumn: 1,
});
expect(r3.transitGoDistanceNm > 0, 'S final EA menghasilkan transit > 0');

// Kasus 4 — SS hanya perlu datum (S untuk panjang kaki).
const r4 = runPlan('SS + datum + S preliminary 2.0', {
  code: 'SS', center: { lat: -6.3, lng: 106.9 }, prelimSnm: 2.0, orientationDeg: 90,
});
expect(r4.transitGoDistanceNm > 0 && r4.oseMinutes !== null, 'SS: CSP = datum, transit & OSE terhitung');

// Kasus 5 — tanpa pattern & tanpa rencana, CSP/Exit global (0,0):
// transit TIDAK dihitung (fail-closed estCommon) + NOTES instruksi pengisian.
const r5 = runPlan('tanpa pattern (fallback global 0,0)', {});
expect(r5.tsfMinutes === null && r5.oseMinutes === null, 'tanpa titik: TSF/OSE null (tanpa angka rekaan)');
expect(r5.notes.some((line) => line.includes('CSP/Exit Point belum diisi')), 'NOTES instruksi CSP/Exit Point');

// Kasus 6 — OS (contour) tanpa override → blocked fail-closed §18.1.
const r6 = runPlan('OS tanpa Planner Override', { code: 'OS' });
expect(r6.notes[0].startsWith('Fail-closed'), 'OS: fail-closed wajib Planner Override');

// Kasus 7 — CSP/Exit override planner pada pattern PS.
const r7 = runPlan('PS + Planner Override CSP/Exit', {
  code: 'PS', center: { lat: -6.3, lng: 106.9 }, lengthNm: 30, widthNm: 20, orientationDeg: 45, prelimSnm: 1.0,
  cspOverride: { pos: { lat: -6.29, lng: 106.88 }, reason: 'penyesuaian area', ackSnm: 1.0, setAt: '2026-01-01T00:00:00Z', by: 'planner' },
  exitOverride: { pos: { lat: -6.31, lng: 106.92 }, reason: 'penyesuaian area', ackSnm: 1.0, setAt: '2026-01-01T00:00:00Z', by: 'planner' },
});
expect(r7.notes[0].startsWith('MAMPU'), 'override planner dipakai transit');

// ============================================================================
// Jalur 2 — AUTO-WIRING dari tab Pola & Plotting (pattern tergambar, lembar
// TANPA rencana per-SRU): computeIamsarPattern (engine sama dengan tab) →
// CSP/Exit global terisi otomatis → lembar langsung menghitung.
// ============================================================================
console.log('\n=== AUTO-WIRING: pattern tab Pola & Plotting → CSP/Exit global → lembar tanpa rencana ===');
const patternInputs = {
  ...IAMSAR_PATTERN_CLEAN_INPUTS,
  lat: '-6.30', lng: '106.90', mode: 'pattern' as const, code: 'PS' as const,
  trackSpacingNm: '1.0', speedKts: '90', orientationDeg: '45', lengthNm: '30', widthNm: '20',
};
const computed = computeIamsarPattern(patternInputs);
expect(computed.result !== null, 'pattern tergambar menghasilkan geometri (engine tab Pola & Plotting)');
if (computed.result) {
  console.log(`  CSP pattern: ${computed.result.csp.lat.toFixed(4)}, ${computed.result.csp.lng.toFixed(4)} · Exit: ${computed.result.exitPoint.lat.toFixed(4)}, ${computed.result.exitPoint.lng.toFixed(4)}`);
  // Ini yang dilakukan applyPatternAuto di worksheet: CSP/Exit global ← hasil
  // pattern; lembar tanpa rencana memakai pasangan global ini.
  const rAuto = calculateIamsarSruAsset(
    baseAsset, computed.result.csp, computed.result.exitPoint, 200, undefined,
  );
  report('lembar tanpa rencana SETELAH auto-wiring', rAuto);
  expect(rAuto.transitGoDistanceNm > 0 && rAuto.transitBackDistanceNm > 0, 'S go/S back OTOMATIS muncul dari pattern tergambar');
  expect(rAuto.tsfMinutes !== null && rAuto.oseMinutes !== null && rAuto.oseMinutes > 0, 'TSF & OSE otomatis terhitung');
  expect(rAuto.notes[0].startsWith('MAMPU'), 'NOTES otomatis menilai (tanpa edit manual)');
}

console.log(`\n${failures === 0 ? 'SEMUA KASUS PASS' : `${failures} KASUS FAIL`}`);
if (failures > 0) process.exit(1);
