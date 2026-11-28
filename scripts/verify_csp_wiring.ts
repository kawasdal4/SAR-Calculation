/**
 * Verifikasi WIRING CSP/Exit Point otomatis dari Search Pattern tergambar
 * (laporan operator: "CSP & Exit Point harusnya otomatis saat pattern
 * tergambar; nilai S belum muncul").
 *
 * Alur yang direplikasi = persis flow IamsarAssetAllocationWorksheet:
 *   plan (code/center/dims/S) → resolveEffectiveTrackSpacing →
 *   computeAssetPatternGeometry → effectivePlanPoints → routePlans →
 *   calculateIamsarSruAsset(route) → notes/Transit/S go/S back/TSF/OSE.
 */
import {
  emptyAssetPatternPlan,
  computeAssetPatternGeometry,
  effectivePlanPoints,
  resolveEffectiveTrackSpacing,
} from '../src/methods/iamsar/assetPattern';
import { calculateIamsarSruAsset } from '../src/methods/iamsar/assetAllocation';

const baseAsset = {
  id: 't1', name: 'HR-3604', type: 'helicopter',
  homeBaseName: 'LATI', homeBasePos: { lat: -6.125, lng: 106.655 },
  transitSpeedKts: 150, searchSpeedKts: 90, enduranceHours: 2.75,
  sweepWidthNm: 10, assignedSubArea: '-',
  airEngineType: 'turbine', tafCondition: 'inter',
} as Parameters<typeof calculateIamsarSruAsset>[0];

function run(label: string, patch: Record<string, unknown>) {
  const plan = { ...emptyAssetPatternPlan('t1'), ...patch } as Parameters<typeof computeAssetPatternGeometry>[0];
  const eaS = plan.eaColumn >= 1 ? 1.5 : null; // simulasi ea.cN.s terisi 1.5 NM
  const effS = resolveEffectiveTrackSpacing(plan, eaS);
  const geometry = computeAssetPatternGeometry(plan, effS.sNm);
  const points = effectivePlanPoints(plan, geometry, effS.sNm);
  let blocked: boolean;
  let route: { csp: { lat: number; lng: number }; exitPoint: { lat: number; lng: number }; goFrom?: { lat: number; lng: number } } | undefined;
  if (!plan || plan.code === '') {
    blocked = false; route = undefined; // fallback global (0,0)
  } else if (!points.csp || !points.exit) {
    blocked = true; route = undefined;
  } else {
    blocked = false;
    route = { csp: points.csp, exitPoint: points.exit, goFrom: plan.departurePos ?? baseAsset.homeBasePos };
  }
  const result = calculateIamsarSruAsset(
    baseAsset,
    route ? route.csp : { lat: 0, lng: 0 },
    route ? route.exitPoint : { lat: 0, lng: 0 },
    200,
    blocked ? undefined : route,
    blocked ? new Set(['t1']) : undefined,
  );
  console.log(`\n=== ${label} ===`);
  console.log(`  effS: ${effS.sNm ?? 'null'} (${effS.source}) · geometry.error: ${geometry.error ?? '—'}`);
  console.log(`  points.csp: ${points.csp ? `${points.csp.lat.toFixed(4)},${points.csp.lng.toFixed(4)} (${points.cspSource})` : 'null'} · exit: ${points.exit ? `${points.exit.lat.toFixed(4)},${points.exit.lng.toFixed(4)} (${points.exitSource})` : 'null'}`);
  console.log(`  blocked: ${blocked}`);
  console.log(`  S go: ${result.transitGoDistanceNm.toFixed(2)} NM · S back: ${result.transitBackDistanceNm.toFixed(2)} NM · Tr Go: ${(result.transitGoHours * 60).toFixed(0)}'`);
  console.log(`  TSF: ${result.tsfMinutes?.toFixed(1) ?? 'null'} · OSE: ${result.oseMinutes?.toFixed(1) ?? 'null'} min · A: ${result.sweepAreaNm2.toFixed(2)} NM²`);
  console.log(`  NOTES[0]: ${result.notes[0]}`);
}

// Kasus 1 — PS lengkap dengan S preliminary (pattern tergambar penuh)
run('PS + center + dims + S preliminary 1.0', {
  code: 'PS', center: { lat: -6.3, lng: 106.9 }, lengthNm: 30, widthNm: 20,
  orientationDeg: 45, prelimSnm: 1.0, prelimSource: 'rencana operasi',
});

// Kasus 2 — PS TANPA S (belum diisi): harus fail-closed (blocked), BUKAN 0,0
run('PS + center + dims TANPA S', {
  code: 'PS', center: { lat: -6.3, lng: 106.9 }, lengthNm: 30, widthNm: 20, orientationDeg: 45,
});

// Kasus 3 — PS terhubung kolom EA (S final baris 10 = 1.5 NM via simulasi)
run('PS + EA kolom 1 (S final 1.5)', {
  code: 'PS', center: { lat: -6.3, lng: 106.9 }, lengthNm: 30, widthNm: 20,
  orientationDeg: 45, eaColumn: 1,
});

// Kasus 4 — SS hanya perlu datum (S untuk panjang kaki)
run('SS + datum + S preliminary 2.0', {
  code: 'SS', center: { lat: -6.3, lng: 106.9 }, prelimSnm: 2.0, orientationDeg: 90,
});

// Kasus 5 — tanpa pattern (code '') → fallback global 0,0 → notes "0,0 = kosong"
run('tanpa pattern (fallback global 0,0)', {});

// Kasus 6 — OS (contour) tanpa override → blocked fail-closed
run('OS tanpa Planner Override', { code: 'OS' });

// Kasus 7 — CSP/Exit override planner pada pattern PS
run('PS + Planner Override CSP/Exit', {
  code: 'PS', center: { lat: -6.3, lng: 106.9 }, lengthNm: 30, widthNm: 20, orientationDeg: 45, prelimSnm: 1.0,
  cspOverride: { pos: { lat: -6.29, lng: 106.88 }, reason: 'penyesuaian area', ackSnm: 1.0, setAt: '2026-01-01T00:00:00Z', by: 'planner' },
  exitOverride: { pos: { lat: -6.31, lng: 106.92 }, reason: 'penyesuaian area', ackSnm: 1.0, setAt: '2026-01-01T00:00:00Z', by: 'planner' },
});
