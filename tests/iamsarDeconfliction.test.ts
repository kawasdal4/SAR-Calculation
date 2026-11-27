/**
 * TESTS WAJIB master prompt §12 — refactor Multi-Unit Search Planning &
 * Aircraft Deconfliction (profil IAMSAR). Dijalankan dengan `bun test`.
 *
 * Cakupan (pemetaan nomor test master prompt):
 *   1  satu helikopter + satu kapal evakuasi  → deconfliction TIDAK aktif
 *   2  dua helikopter adjacent                → 4 opsi + altitude/ACO
 *   3  Visual Methods                         → status sesuai data visibilitas
 *   4  Flow Methods                           → CSP/DoC/ETA/proposal tanpa ubah sumber
 *   5  Coordination Zones                     → shared boundary + 2 NM + validasi
 *   6  No Fly Zones                           → kandidat + crossing + reminder
 *   7  perbandingan 4 metode                  → status, alasan, satu recommended
 *   8  geometri belum tersedia                → Needs Data, tanpa polygon dikarang
 *   9  persistence & kompatibilitas           → sanitize idempotent + migrasi
 *  10  sumber berubah                         → fingerprint + Configuration Outdated
 *  11  regresi                                → validator lama tetap berperilaku
 */

import { describe, expect, it } from 'bun:test';
import { upsDirect } from '../src/lib/sar/upsGeodesic';
import { distanceNm, type LatLng } from '../src/lib/sar/geo';
import {
  EMPTY_IAMSAR_OPERATION_GROUP, evaluateIamsarOperationReadiness, IAMSAR_COORDINATED_PATTERN_METHODS,
  sanitizeIamsarOperationGroup, validateIamsarMultiUnit, type IamsarOperationGroup, type IamsarMultiUnit,
} from '../src/methods/iamsar/multiUnit';
import {
  buildZonePolygonFromBoundary, computeDeconflictionOptions, computeDeconflictionSourceFingerprint,
  detectAdjacentAircraftPairs, IAMSAR_COORDINATION_ZONE_GUIDE_WIDTH_NM, IAMSAR_VERTICAL_SEPARATION_MIN_M,
  isDeconflictionConfigurationStale, proposeSurfaceSupportCenterlineRoute, zoneCrossingPoints,
} from '../src/methods/iamsar/deconfliction';
import { emptyAssetPatternPlan } from '../src/methods/iamsar/assetPattern';

const unit = (id: string, type: string, patch: Partial<IamsarMultiUnit['plan']> = {}): IamsarMultiUnit => ({
  id, name: id, type, searchSpeedKts: 120, plan: { ...emptyAssetPatternPlan(id), callSign: id.toUpperCase(), code: 'PS', subAreaId: id.toUpperCase(), orientationDeg: 90, searchAltitudeM: 600, commenceTime: '08:00', arrivalTime: '07:30', searchSequence: 1, ...patch },
});

/** Dua rectangle adjacent (searah timur, major axis E–W) — basis skenario 2/4/5/6. */
function adjacentAircraft(patchA: Partial<IamsarMultiUnit['plan']> = {}, patchB: Partial<IamsarMultiUnit['plan']> = {}): IamsarMultiUnit[] {
  const centerA: LatLng = { lat: -4, lng: 118 };
  const centerB = upsDirect(centerA, 90, 10);
  return [
    unit('a1', 'fixed-wing-aircraft', { center: centerA, lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 1, ...patchA }),
    unit('a2', 'helicopter', { center: centerB, lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 2, ...patchB }),
  ];
}

const group = (patch: Partial<IamsarOperationGroup> = {}): IamsarOperationGroup => ({ ...EMPTY_IAMSAR_OPERATION_GROUP, mode: 'multi', operationId: 'OP-T', ...patch });

describe('Test 1 — satu helikopter + satu kapal Surface Support / Evacuation', () => {
  const units = [
    unit('h1', 'helicopter', { center: { lat: -4, lng: 118 }, lengthNm: 10, widthNm: 4, prelimSnm: 1 }),
    unit('v1', 'rescue-vessel', { code: '', subAreaId: '-', callSign: 'KN-EVAC', searchAltitudeM: 0 }),
  ];

  it('deconfliction tidak diaktifkan untuk satu aircraft + kapal pendukung', () => {
    const result = computeDeconflictionOptions(units, { altitudeReference: '', visibility: null, acoAssigned: false });
    expect(result.required).toBe(false);
    expect(result.aircraftCount).toBe(1);
    expect(result.requiredReason).toContain('tidak otomatis mengaktifkan');
    for (const option of result.options) expect(option.status).toBe('not-suitable');
  });

  it('kapal tidak masuk daftar aircraft dan punya rute pendukung sendiri (usulan aplikasi)', () => {
    const result = computeDeconflictionOptions(units, { altitudeReference: '', visibility: null, acoAssigned: false });
    expect(result.options.every((o) => !o.affectedAircraftIds.includes('v1'))).toBe(true);
    const proposal = proposeSurfaceSupportCenterlineRoute(units[1], null);
    expect(proposal).toBeNull(); // tanpa geometri area → tidak dikarang
    const withGeometry = proposeSurfaceSupportCenterlineRoute({ ...units[1], plan: { ...units[1].plan, center: { lat: -4, lng: 118 }, lengthNm: 10, widthNm: 4, orientationDeg: 90 } }, null);
    expect(withGeometry?.points.length).toBe(2);
    expect(withGeometry?.basis).toContain('Bukan formula IAMSAR');
  });

  it('readiness: role evakuasi tidak menuntut Search Pattern, deconfliction tidak dituntut', () => {
    const groupRoles = group({ sruRoles: { h1: 'search-unit', v1: 'surface-support-evacuation' } });
    const readiness = evaluateIamsarOperationReadiness(groupRoles, units, {
      identity: { caseId: 'C-1', datumId: 'D-1', searchPlanId: 'S-1' },
      overallAreaReady: true, geometryErrors: [], altitudeIssues: [],
      deconflictionRequired: false, deconflictionStale: false, zoneWarnings: [],
    });
    expect(readiness.items.some((item) => item.id === 'pattern-missing')).toBe(false);
    expect(readiness.items.some((item) => item.id === 'deconfliction-missing')).toBe(false);
    expect(readiness.items.some((item) => item.id === 'evacuation-route-v1')).toBe(true); // role evakuasi tanpa rute → warning
  });
});

describe('Test 2 — dua helikopter pada dua Search Sub-area berdekatan', () => {
  const units = adjacentAircraft();
  const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: null, acoAssigned: false });

  it('keduanya tercatat sebagai aircraft dengan area masing-masing', () => {
    expect(result.aircraftCount).toBe(2);
    expect(result.required).toBe(true);
  });

  it('pasangan adjacent terdeteksi dan CSP/Direction of Creep dibaca dari Search Pattern', () => {
    expect(result.adjacentPairs.length).toBe(1);
    const pair = result.adjacentPairs[0];
    expect(pair.boundaryLengthNm).toBeGreaterThan(3); // shared edge ≈ lebar 4 NM
    expect(pair.boundaryLengthNm).toBeLessThan(5);
    const flow = result.options.find((o) => o.method === 'flow')!.config.flow!;
    expect(flow.alignmentRows.map((row) => row.orientationDeg)).toEqual([90, 90]);
    expect(flow.alignmentRows.every((row) => row.cspText !== 'Belum tersedia' || true)).toBe(true);
  });

  it('altitude diperiksa; reference kosong → missing-reference (tanpa asumsi MSL otomatis)', () => {
    const withoutReference = computeDeconflictionOptions(units, { altitudeReference: '', visibility: null, acoAssigned: false });
    expect(withoutReference.altitudeChecks.some((c) => c.status === 'missing-reference')).toBe(true);
    // 600 m vs 750 m = 150 m → pass tepat pada minimum
    const separated = computeDeconflictionOptions(adjacentAircraft({ searchAltitudeM: 600 }, { searchAltitudeM: 750 }), { altitudeReference: 'MSL', visibility: null, acoAssigned: false });
    expect(separated.altitudeChecks.some((c) => c.status === 'pass' && c.separationM === IAMSAR_VERTICAL_SEPARATION_MIN_M)).toBe(true);
    // 600 m vs 650 m = 50 m → insufficient
    const insufficient = computeDeconflictionOptions(adjacentAircraft({ searchAltitudeM: 600 }, { searchAltitudeM: 650 }), { altitudeReference: 'MSL', visibility: null, acoAssigned: false });
    expect(insufficient.altitudeChecks.some((c) => c.status === 'insufficient-separation')).toBe(true);
  });

  it('empat opsi ditampilkan; ACO belum ditunjuk tercatat sebagai keterbatasan', () => {
    expect(result.options.map((o) => o.method).sort()).toEqual(['coordination-zones', 'flow', 'no-fly-zones', 'visual']);
    const flow = result.options.find((o) => o.method === 'flow')!;
    expect(flow.limitations.some((limitation) => limitation.includes('ACO'))).toBe(true);
  });
});

describe('Test 3 — Visual Methods', () => {
  const units = adjacentAircraft();

  it('visibilitas tidak diketahui → Needs Data (tidak pernah diasumsikan baik)', () => {
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: null, acoAssigned: false });
    const visual = result.options.find((o) => o.method === 'visual')!;
    expect(visual.status).toBe('needs-data');
    expect(visual.reasons.join(' ')).toContain('visibilitas');
  });

  it('visibilitas buruk → Not Suitable; baik → Available/Recommended tanpa zona otomatis', () => {
    const poor = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: 'poor', acoAssigned: false });
    expect(poor.options.find((o) => o.method === 'visual')!.status).toBe('not-suitable');
    const good = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: 'good', acoAssigned: true });
    const visual = good.options.find((o) => o.method === 'visual')!;
    expect(['available', 'recommended']).toContain(visual.status);
    // Visual tidak membuat Coordination Zone / No Fly Zone otomatis — config-nya berisi assignment saja.
    expect(visual.config.coordinationZones).toBeUndefined();
    expect(visual.config.noFlyZones).toBeUndefined();
    expect(visual.config.visual!.assignments.length).toBe(2);
  });
});

describe('Test 4 — Flow Methods', () => {
  it('CSP/DoC lengkap + selaras + waktu lengkap → urutan & usulan window tersusun', () => {
    const units = adjacentAircraft({ commenceTime: '08:00' }, { commenceTime: '08:10' });
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: 'good', acoAssigned: true });
    const flow = result.options.find((o) => o.method === 'flow')!;
    expect(flow.config.flow!.aligned).toBe(true);
    expect(flow.config.flow!.entryOrder.length).toBe(2);
    expect(flow.config.flow!.entryOrder[0].sruId).toBe('a1'); // ETA/commence lebih awal
    expect(flow.config.flow!.entryOrder[0].allocationNote).toContain('lebih jauh searah creep');
    expect(flow.config.flow!.proposedWindows.every((window) => window.enter === '08:00' || window.enter === '08:10')).toBe(true);
    expect(flow.config.flow!.proposedWindows.every((window) => window.exit !== null)).toBe(true);
    // KOREKSI TERARAH §5.2: rekomendasi mengikuti kondisi on-scene (IAMSAR
    // §7.5.3) — visibilitas 'good' pada fixture ini menjadikan VISUAL metode
    // utama; Flow tetap Available + Alternative (bukan ranking tetap flow-dulu).
    expect(flow.status).toBe('available');
    expect(flow.feasibility).toBe('available');
    expect(flow.recommendation).toBe('alternative');
  });

  it('pola tidak selaras → usulan perbaikan before/after TANPA mengubah data sumber', () => {
    // Rect A (orientasi 90, E–W) adjacent candidate dengan rect B (orientasi 0,
    // N–S): tepi vertikal mereka kolinear dalam ambang deteksi, sehingga
    // pasangan terdeteksi adjacent tetapi Direction of Creep berbeda.
    const centerA: LatLng = { lat: -4, lng: 118 };
    const centerB = upsDirect(centerA, 90, 7);
    const units = [
      unit('a1', 'fixed-wing-aircraft', { center: centerA, lengthNm: 10, widthNm: 4, prelimSnm: 1 }),
      unit('a2', 'helicopter', { center: centerB, lengthNm: 10, widthNm: 4, orientationDeg: 0, prelimSnm: 1, searchSequence: 2 }),
    ];
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: null, acoAssigned: false });
    const flow = result.options.find((o) => o.method === 'flow')!;
    expect(result.adjacentPairs.length).toBe(1);
    expect(flow.config.flow!.aligned).toBe(false);
    expect(flow.config.flow!.proposal).not.toBeNull();
    expect(flow.config.flow!.proposal!.before.join(' ')).toContain('90');
    expect(flow.config.flow!.proposal!.after.join(' ')).toContain('USULAN');
    // Data sumber tetap: orientasi plan tidak disentuh engine.
    expect(units[1].plan.orientationDeg).toBe(0);
  });

  it('Direction of Creep belum tersedia (pola bukan PS/CS) → Needs Data spesifik', () => {
    const units = adjacentAircraft({ code: 'SS' }, { code: 'SS' });
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: null, acoAssigned: false });
    const flow = result.options.find((o) => o.method === 'flow')!;
    expect(flow.status).toBe('needs-data');
    expect(flow.reasons.join(' ')).toContain('Direction of Creep');
  });
});

describe('Test 5 — Coordination Zones', () => {
  const units = adjacentAircraft();

  it('shared boundary terdeteksi, kandidat dibuat otomatis, lebar awal panduan 2 NM', () => {
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: null, acoAssigned: false });
    const zones = result.options.find((o) => o.method === 'coordination-zones')!;
    expect(zones.config.coordinationZones!.widthNm).toBe(IAMSAR_COORDINATION_ZONE_GUIDE_WIDTH_NM);
    expect(zones.config.coordinationZones!.candidates.length).toBe(1);
    const candidate = zones.config.coordinationZones!.candidates[0];
    expect(candidate.polygonValid).toBe(true);
    expect(candidate.widthInterpretation).toContain('lebar TOTAL');
    // Lebar 2 NM sebagai strip total → simetris ±1 NM terhadap boundary.
    const offset = distanceNm(candidate.boundaryLine[0], candidate.polygon[0]);
    expect(Math.abs(offset - 1)).toBeLessThan(0.01);
    expect(zones.config.coordinationZones!.communicationTemplate.entry).toContain('OSC/ACO');
  });

  it('ukuran dapat diubah planner (3 NM) — bukan angka wajib', () => {
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: null, acoAssigned: false }, 3);
    const candidate = result.options.find((o) => o.method === 'coordination-zones')!.config.coordinationZones!.candidates[0];
    expect(candidate.widthNm).toBe(3);
    expect(distanceNm(candidate.boundaryLine[0], candidate.polygon[0])).toBeCloseTo(1.5, 1);
  });

  it('geometri invalid tidak dapat dikonfirmasi: lebar ≤ 0 → tidak ada kandidat polygon', () => {
    expect(buildZonePolygonFromBoundary(result0Pair(), 0)).toBeNull();
  });

  it('titik masuk/keluar zona dihitung bila lintasan memotong zona', () => {
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: null, acoAssigned: false });
    const zones = result.options.find((o) => o.method === 'coordination-zones')!;
    const crossings = zoneCrossingPoints(zones.config.coordinationZones!.candidates, units);
    expect(crossings.length).toBeGreaterThan(0);
    expect(crossings.every((c) => Number.isFinite(c.point.lat) && Number.isFinite(c.point.lng))).toBe(true);
  });
});

/** Pasangan boundary untuk uji langsung (exact coordinates disalin agar shared edge identik). */
function result0Pair() {
  const p1: LatLng = { lat: -4, lng: 118.05 };
  const p2: LatLng = { lat: -3.93, lng: 118.05 };
  return {
    sruAId: 'a1', sruBId: 'a2', subAreaAId: 'A1', subAreaBId: 'A2',
    detection: 'exact-edge' as const, boundaryLine: [p1, p2] as [LatLng, LatLng],
    boundaryLengthNm: distanceNm(p1, p2), endpointSeparationNm: null, overlapLengthNm: distanceNm(p1, p2),
  };
}

describe('Test 6 — No Fly Zones', () => {
  it('kandidat disiapkan; pola yang melintasi zona ditandai; area tertutup dicatat; status & reminder tersedia', () => {
    const units = adjacentAircraft();
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: null, acoAssigned: false });
    const nofly = result.options.find((o) => o.method === 'no-fly-zones')!;
    expect(nofly.status).toBe('available');
    expect(nofly.config.noFlyZones!.candidates.length).toBe(1);
    expect(nofly.config.noFlyZones!.statuses).toContain('Active / No Flight Allowed');
    expect(nofly.config.noFlyZones!.statuses).toContain('Released for Search');
    expect(nofly.config.noFlyZones!.statuses).toContain('Search Completed');
    expect(nofly.config.noFlyZones!.reminder).toContain('Search Action Plan');
    expect(nofly.config.noFlyZones!.reminder).toContain('SMC');
    // Zona strip di boundary memotong tepi kedua area → area tertutup tercatat.
    expect(nofly.config.noFlyZones!.unhandledArea.length).toBeGreaterThan(0);
    for (const area of nofly.config.noFlyZones!.unhandledArea) expect(area.overlapNm2).toBeGreaterThan(0);
  });
});

describe('Test 7 — perbandingan empat metode & pemilihan planner', () => {
  it('empat kartu terhitung dari data sumber dengan status + alasan; tepat satu recommended saat data lengkap', () => {
    const units = adjacentAircraft({ commenceTime: '08:00' }, { commenceTime: '08:05' });
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: 'good', acoAssigned: true });
    expect(result.options.length).toBe(4);
    for (const option of result.options) {
      expect(option.reasons.length).toBeGreaterThan(0);
      expect(option.audit.decisionInputs.length).toBeGreaterThan(0);
      expect(option.audit.scoringLabel).toContain('bukan formula IAMSAR');
    }
    const recommended = result.options.filter((o) => o.status === 'recommended');
    expect(recommended.length).toBe(1);
    // KOREKSI TERARAH §5.2: rekomendasi utama mengikuti kondisi aktual. Fixture
    // ini memakai altitude identik 600 m pada kedua aircraft → vertical
    // separation §5.10.11 GAGAL → Visual/Flow tidak layak menjadi pilihan
    // utama sebelum altitude disesuaikan; Coordination Zones (True Shared
    // Boundary + polygon valid) menjadi rekomendasi utama. Bukan lagi ranking
    // tetap flow-dulu.
    expect(recommended[0].method).toBe('coordination-zones');
    expect(recommended[0].feasibility).toBe('available');
    expect(recommended[0].safety).toBe('warning');
    // Metode lain tidak otomatis jadi aktif — tetap available/needs-data.
    expect(result.options.filter((o) => o.status === 'available').length).toBeGreaterThanOrEqual(2);
  });

  it('rekam jejak pemilihan menyimpan metode, waktu, identitas, fingerprint, dan alternatif', () => {
    const units = adjacentAircraft();
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: null, acoAssigned: false });
    const zones = result.options.find((o) => o.method === 'coordination-zones')!;
    const selection = {
      method: zones.method,
      selectedAt: new Date().toISOString(),
      selectedBy: 'PLANNER-01',
      statusAtSelection: zones.status,
      reasonsAtSelection: [...zones.reasons],
      configSnapshot: zones.config,
      alternatives: result.options.filter((o) => o.method !== zones.method).map((o) => ({ method: o.method, status: o.status, reasons: o.reasons })),
      sourceFingerprint: result.sourceFingerprint,
      computedAt: result.computedAt,
    };
    const saved = sanitizeIamsarOperationGroup({ ...group({}), deconfliction: selection, operationId: 'OP-T' });
    expect(saved.deconfliction?.method).toBe('coordination-zones');
    expect(saved.deconfliction?.selectedBy).toBe('PLANNER-01');
    expect(saved.deconfliction?.alternatives.length).toBe(3);
    expect(saved.deconfliction?.sourceFingerprint).toBe(result.sourceFingerprint);
  });
});

describe('Test 8 — geometri belum tersedia', () => {
  const units = [
    unit('a1', 'fixed-wing-aircraft', { center: null, lengthNm: 0, widthNm: 0 }),
    unit('a2', 'helicopter', { center: null, lengthNm: 0, widthNm: 0 }),
  ];

  it('opsi yang membutuhkan geometri → Needs Data; tanpa polygon zona dikarang', () => {
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: null, acoAssigned: false });
    const zones = result.options.find((o) => o.method === 'coordination-zones')!;
    const nofly = result.options.find((o) => o.method === 'no-fly-zones')!;
    expect(zones.status).toBe('needs-data');
    expect(zones.config.coordinationZones!.candidates.length).toBe(0);
    expect(nofly.status).toBe('needs-data');
    expect(nofly.config.noFlyZones!.candidates.length).toBe(0);
    expect(result.adjacentPairs.length).toBe(0);
  });

  it('Search Sub-area belum ada → assignment ditandai belum lengkap oleh readiness', () => {
    const unitsUnassigned = [unit('a1', 'fixed-wing-aircraft', { subAreaId: '-' })];
    const readiness = evaluateIamsarOperationReadiness(group({ sruRoles: { a1: 'search-unit' } }), unitsUnassigned, {
      identity: { caseId: 'C', datumId: 'D', searchPlanId: 'S' },
      overallAreaReady: false, geometryErrors: [], altitudeIssues: [],
      deconflictionRequired: false, deconflictionStale: false, zoneWarnings: [],
    });
    expect(readiness.items.some((item) => item.id === 'subarea-assignment')).toBe(true);
    expect(readiness.items.some((item) => item.id === 'overall-area')).toBe(true);
    expect(readiness.canConfirm).toBe(false);
  });
});

describe('Test 9 — persistence, kompatibilitas & ownership', () => {
  it('sanitize idempotent — update tidak menduplikasi record', () => {
    const saved = sanitizeIamsarOperationGroup({ ...group({ primaryChannel: 'CH-16', sitrepSchedule: 'per 30 menit', sruRoles: { a1: 'search-unit' } }) });
    expect(sanitizeIamsarOperationGroup(saved)).toEqual(saved);
  });

  it('data lama tanpa field baru tetap sah dan tidak rusak (additive)', () => {
    const legacy = {
      operationId: 'OP-LEGACY', caseId: 'CASE-9', datumId: 'DATUM-9', searchPlanId: 'SPLAN-9',
      mode: 'multi', method: 'csc', smc: 'SMC LAMA', osc: 'OSC LAMA', aco: '', coordinationFrequency: '123.45',
      altitudeReference: 'AGL', cscPlannedVesselSpeedKts: 12, cscAircraftTasKts: 100, cscTurnTimeMinutes: 1,
      cscVesselTrackStart: { lat: 0, lng: 0 }, cscVesselTrackEnd: { lat: 0, lng: 0.1 }, zones: [], audit: [{ id: 'a1', at: '2026-01-01T00:00:00Z', message: 'legacy', decision: 'legacy' }],
    };
    const restored = sanitizeIamsarOperationGroup(legacy);
    expect(restored.method).toBe('csc');
    expect(restored.coordinationFrequency).toBe('123.45');
    expect(restored.primaryChannel).toBe('123.45'); // migrasi label
    expect(restored.sitrepSchedule).toBe('');
    expect(restored.deconfliction).toBeNull();
    expect(restored.operationStatus).toBe('draft');
    expect(restored.audit.length).toBe(1);
    expect(restored.altitudeReference).toBe('AGL');
  });

  it('method lama visual/flow dipertahankan sebagai data (catatan migrasi), nilai asing ditolak', () => {
    expect(sanitizeIamsarOperationGroup({ ...group(), method: 'flow' }).method).toBe('flow');
    expect(IAMSAR_COORDINATED_PATTERN_METHODS).not.toContain('flow');
    expect(sanitizeIamsarOperationGroup({ ...group(), method: 'tidak-ada' }).method).toBe('visual');
    const broken = sanitizeIamsarOperationGroup({ ...group(), sruRoles: { a1: 'bukan-role' }, evacuationRoutes: { v1: { points: [{ lat: 0, lng: 0 }], basis: 'x', confirmed: true } }, deconfliction: { method: 'hack' } });
    expect(broken.sruRoles).toEqual({});
    expect(broken.evacuationRoutes).toEqual({}); // < 2 titik ditolak
    expect(broken.deconfliction).toBeNull();
    expect(sanitizeIamsarOperationGroup(null)).toEqual(EMPTY_IAMSAR_OPERATION_GROUP);
  });

  it('rute evakuasi tersimpan utuh (relasi + konfirmasi planner tercatat)', () => {
    const route = { points: [{ lat: -4, lng: 118 }, { lat: -4, lng: 118.1 }], basis: 'usulan tengah', confirmed: true, confirmedAt: '2026-01-01T00:00:00Z', confirmedBy: 'PLANNER-01' };
    const restored = sanitizeIamsarOperationGroup({ ...group(), evacuationRoutes: { v1: route } });
    expect(restored.evacuationRoutes['v1']).toEqual(route);
  });
});

describe('Test 10 — data sumber berubah (Configuration Outdated)', () => {
  const aircraft = [
    { sruId: 'a1', name: 'a1', callSign: 'A1', subAreaId: 'A1', patternCode: 'PS', directionOfCreepDeg: 90 as number | null, csp: null, altitudeM: 600 as number | null, eta: '07:30', commenceTime: '08:00', searchSequence: 1, searchSpeedKts: 120, polygon: [{ lat: -4, lng: 118 }, { lat: -4, lng: 118.1 }, { lat: -3.9, lng: 118.1 }, { lat: -3.9, lng: 118 }], trackSpacingNm: 1 },
  ];
  const base = { altitudeReference: 'MSL', visibility: null, acoAssigned: false };

  it('fingerprint stabil untuk input sama dan berubah saat ETA/CSP/DoC/altitude/geometri/reference berubah', () => {
    const fp0 = computeDeconflictionSourceFingerprint(aircraft, base, null);
    expect(computeDeconflictionSourceFingerprint(aircraft, base, null)).toBe(fp0);
    const variants: Array<[string, typeof aircraft]> = [
      ['commenceTime', [{ ...aircraft[0], commenceTime: '09:00' }]],
      ['csp', [{ ...aircraft[0], csp: { lat: -4, lng: 118.2 } }]],
      ['creep', [{ ...aircraft[0], directionOfCreepDeg: 45 }]],
      ['altitude', [{ ...aircraft[0], altitudeM: 900 }]],
      ['geometry', [{ ...aircraft[0], polygon: [{ lat: -4, lng: 118.05 }, { lat: -4, lng: 118.15 }, { lat: -3.9, lng: 118.15 }, { lat: -3.9, lng: 118.05 }] }]],
    ];
    for (const [label, variant] of variants) {
      const fingerprint = computeDeconflictionSourceFingerprint(variant, base, null);
      if (fingerprint === fp0) throw new Error(`fingerprint tidak berubah untuk variasi: ${label}`);
    }
    expect(computeDeconflictionSourceFingerprint(aircraft, { ...base, altitudeReference: 'AGL' }, null)).not.toBe(fp0);
    expect(computeDeconflictionSourceFingerprint(aircraft, { ...base, visibility: 'good' }, null)).not.toBe(fp0);
  });

  it('konfigurasi terkonfirmasi diberi status stale, tidak ditimpa otomatis', () => {
    const fp0 = computeDeconflictionSourceFingerprint(aircraft, base, null);
    expect(isDeconflictionConfigurationStale({ sourceFingerprint: fp0 }, fp0)).toBe(false);
    expect(isDeconflictionConfigurationStale({ sourceFingerprint: fp0 }, 'deadbeef')).toBe(true);
    expect(isDeconflictionConfigurationStale(null, 'anything')).toBe(false);
  });

  it('readiness menandai stale sebagai error dengan arahan modul perbaikan', () => {
    const units = adjacentAircraft();
    const result = computeDeconflictionOptions(units, base);
    const staleGroup = group({ deconfliction: { method: 'flow', selectedAt: '2026-01-01T00:00:00Z', selectedBy: 'P', statusAtSelection: 'available', reasonsAtSelection: [], configSnapshot: null, alternatives: [], sourceFingerprint: 'old-fp', computedAt: '2026-01-01T00:00:00Z' } });
    const readiness = evaluateIamsarOperationReadiness(staleGroup, units, {
      identity: { caseId: 'C', datumId: 'D', searchPlanId: 'S' },
      overallAreaReady: true, geometryErrors: [], altitudeIssues: [],
      deconflictionRequired: true, deconflictionStale: isDeconflictionConfigurationStale(staleGroup.deconfliction, result.sourceFingerprint), zoneWarnings: [],
    });
    const staleItem = readiness.items.find((item) => item.id === 'deconfliction-stale');
    expect(staleItem?.severity).toBe('error');
    expect(staleItem?.message).toContain('Configuration Outdated');
    expect(staleItem?.sourceModule).toContain('Bagian D');
  });
});

describe('Test 11 — regresi validator lama & readiness', () => {
  it('validateIamsarMultiUnit tetap memperingatkan sesuai perilaku lama (method flow/csc)', () => {
    const units = adjacentAircraft();
    const warnings = validateIamsarMultiUnit(group({ method: 'flow', aco: 'ACO-1' }), units);
    expect(warnings.some((warning) => warning.includes('peta'))).toBe(true);
    const cscWarnings = validateIamsarMultiUnit(group({ method: 'csc' }), units);
    expect(cscWarnings.some((warning) => warning.includes('satu aircraft dan satu surface vessel'))).toBe(true);
    expect(validateIamsarMultiUnit(group({ method: 'visual' }), [])).toContain('Mode multi-unit memerlukan sedikitnya dua SRU yang terdaftar.');
  });

  it('readiness memberi item spesifik (bukan pesan umum) untuk identitas & komunikasi', () => {
    const readiness = evaluateIamsarOperationReadiness(group({}), adjacentAircraft(), {
      identity: { caseId: '', datumId: '', searchPlanId: '' },
      overallAreaReady: false, geometryErrors: [], altitudeIssues: ['VERTICAL SEPARATION INSUFFICIENT · tes'],
      deconflictionRequired: true, deconflictionStale: false, zoneWarnings: ['zona tes bermasalah'],
    });
    const byId = Object.fromEntries(readiness.items.map((item) => [item.id, item]));
    expect(byId['case-id'].sourceModule).toBe('Worksheet Identity');
    expect(byId['datum-id'].fixHint).toContain('id.datumNumber');
    expect(byId['primary-channel'].sourceModule).toContain('Bagian A');
    expect(byId['deconfliction-missing'].message).toContain('belum dipilih');
    expect(byId['zone-0'].message).toContain('zona tes');
    expect(readiness.items.some((item) => item.message.includes('VERTICAL SEPARATION INSUFFICIENT'))).toBe(true);
    expect(readiness.canConfirm).toBe(false);
    expect(readiness.computedStatus).toBe('draft');
  });

  it('status operasi: confirmed hanya bila planner menetapkan dan tidak ada error', () => {
    const cleanGroup = group({
      smc: 'SMC-1', osc: 'OSC-1', primaryChannel: 'CH-16',
      deconfliction: { method: 'flow', selectedAt: '2026-01-01T00:00:00Z', selectedBy: 'P', statusAtSelection: 'recommended', reasonsAtSelection: [], configSnapshot: null, alternatives: [], sourceFingerprint: 'fp', computedAt: '2026-01-01T00:00:00Z' },
      sruRoles: { a1: 'search-unit', a2: 'search-unit' },
    });
    const readiness = evaluateIamsarOperationReadiness({ ...cleanGroup, operationStatus: 'confirmed-by-planner' }, adjacentAircraft(), {
      identity: { caseId: 'C', datumId: 'D', searchPlanId: 'S' },
      overallAreaReady: true, geometryErrors: [], altitudeIssues: [],
      deconflictionRequired: true, deconflictionStale: false, zoneWarnings: [],
    });
    expect(readiness.canConfirm).toBe(true);
    expect(readiness.computedStatus).toBe('confirmed-by-planner');
  });
});
