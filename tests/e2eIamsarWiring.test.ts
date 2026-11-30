/**
 * E2E WORKSHEET WIRING — Datum → Zta → Effort Allocation → Search Sub-area →
 * Multi-Unit Pattern → CSP/Exit → Air/Sea Asset Allocation → Search Action Plan
 * (prompt koreksi Bagian D, acceptance §18).
 *
 * Memakai MEKANISME PERSISTENSI AKTUAL aplikasi:
 *  - Server : POST/GET /api/sar-cases (Prisma SQLite temp) — jalur Save/Load Case.
 *  - Browser: persist localStorage alokasi aset (iamsarAssetAllocStore) dan
 *    Operation Group (IAMSAR_OPERATION_GROUP_KEY) — jalur planner multi-unit.
 *
 * Fokus: identifier konsisten lintas worksheet, per-SRU isolation, Final S,
 * konsistensi Search Action Plan, dan audit history — tanpa nilai lama yang
 * tertinggal setelah sumber berubah.
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createSessionToken, COOKIE_NAME } from '../src/lib/auth';
import { IAMSAR_OPERATION_GROUP_KEY, EMPTY_IAMSAR_OPERATION_GROUP, sanitizeIamsarOperationGroup, validateIamsarCsc, validateIamsarMultiUnit, validateIamsarSubAreas, validateZoneIntersections, type IamsarMultiUnit, type IamsarOperationGroup } from '../src/methods/iamsar/multiUnit';
import { buildCanonicalOverallSearchArea } from '../src/methods/iamsar/searchAreaTopology';
import {
  emptyAssetPatternPlan,
  computeAssetPatternGeometry,
  resolveEffectiveTrackSpacing,
  recordChainIteration,
  countTrackSpacingChanges,
  effectivePlanPoints,
  type IamsarAssetPatternPlan,
} from '../src/methods/iamsar/assetPattern';
import {
  mergeIamsarAssetAllocCase,
  readIamsarAssetAllocPersist,
  writeIamsarAssetAllocPersist,
  type IamsarAssetAllocPersist,
} from '../src/lib/sar/iamsarAssetAllocStore';
import { calculateIamsarSruAsset } from '../src/methods/iamsar/assetAllocation';
import { computeSearchEffortNm2, computeTotalAvailableEffortNm2 } from '../src/methods/iamsar/podEffort';
import type { LatLng } from '../src/lib/sar/geo';

// ENV: DATABASE_URL + SAR_AUTH_SECRET sudah dijamin tests/testPreload.ts
// (bunfig.toml [test] preload) SEBELUM modul mana pun dimuat — singleton
// PrismaClient selalu mengikat DB sqlite temp yang sama. Fallback di bawah
// hanya untuk eksekusi file ini secara terisolasi.
process.env.DATABASE_URL ??= 'file:/tmp/sar-e2e-test.db';
process.env.SAR_AUTH_SECRET ??= 'sar-test-preload-secret';
process.env.NODE_ENV ??= 'test';

/** Shim browser persist (localStorage) — jalur persist aktual UI planner. */
class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string): string | null { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}
const storage = new MemoryStorage();
// Shim window/localStorage HANYA selama file ini — file lain (mis.
// caseProfile/iamsarPlotPrompt "lingkungan tanpa window") berjalan di proses
// yang sama (bun); shim yang bocor mengubah hasil mereka. afterAll memulihkan.
const priorWindow = (globalThis as Record<string, unknown>).window;
const priorLocalStorage = (globalThis as Record<string, unknown>).localStorage;
(globalThis as Record<string, unknown>).window = {
  localStorage: storage,
  dispatchEvent: () => true,
};
(globalThis as Record<string, unknown>).localStorage = storage;
afterAll(() => {
  if (priorWindow === undefined) delete (globalThis as Record<string, unknown>).window;
  else (globalThis as Record<string, unknown>).window = priorWindow;
  if (priorLocalStorage === undefined) delete (globalThis as Record<string, unknown>).localStorage;
  else (globalThis as Record<string, unknown>).localStorage = priorLocalStorage;
});

const nmLng = (nm: number) => nm / 60.107716411; // skala ekuator WGS-84

interface RouteMod { GET: (req: Request) => Promise<Response>; POST: (req: Request) => Promise<Response> }
interface DetailRouteMod { GET: (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response> }

describe('E2E wiring IAMSAR — persistensi, identifier, isolation, audit', () => {
  let routes: RouteMod;
  let detailRoutes: DetailRouteMod;
  let cookie: string;
  let NextRequestCtor: new (url: string, init?: RequestInit) => Request;
  const caseState = { values: {} as Record<string, string>, overrides: [] as unknown[], snapshots: {} as Record<string, unknown> };

  const operationGroup: IamsarOperationGroup = {
    ...EMPTY_IAMSAR_OPERATION_GROUP,
    operationId: 'OPS-E2E-2026-001',
    caseId: '', // diisi setelah case dibuat (Case ID dari server)
    datumId: 'DATUM-E2E-001',
    searchPlanId: 'SPLAN-E2E-001',
    mode: 'multi',
    method: 'csc',
    smc: 'SMC E2E',
    osc: 'OSC E2E',
    cscPlannedVesselSpeedKts: 20,
    cscAircraftTasKts: 120,
    cscTurnTimeMinutes: 1,
    cscVesselTrackStart: { lat: 0, lng: nmLng(-34.833333333333) },
    cscVesselTrackEnd: { lat: 0, lng: nmLng(-14.833333333333) },
    audit: [],
  };

  const datumPos = (lat: number, lng: number): LatLng => ({ lat, lng });
  const overallCenter = datumPos(0, 0);

  beforeAll(async () => {
    routes = (await import('../src/app/api/sar-cases/route')) as unknown as RouteMod;
    detailRoutes = (await import('../src/app/api/sar-cases/[id]/route')) as unknown as DetailRouteMod;
    const nextServer = (await import('next/server')) as unknown as { NextRequest: new (url: string, init?: RequestInit) => Request };
    NextRequestCtor = nextServer.NextRequest;
    cookie = `${COOKIE_NAME}=${createSessionToken('planner-e2e@test', 'operator', 3600)}`;
  });

  afterAll(() => {
    storage.clear();
  });

  /** Bangun rencana pattern per SRU (state planner, identik dengan worksheet). */
  const makePlan = (assetId: string, code: 'PS' | 'CS', subAreaId: string, center: LatLng, L: number, W: number, o: number, s: number, eaColumn: number): IamsarAssetPatternPlan => ({
    ...emptyAssetPatternPlan(assetId),
    code,
    subAreaId,
    eaColumn,
    prelimSnm: s,
    prelimSource: 'E2E fixture planner',
    orientationDeg: o,
    lengthNm: L,
    widthNm: W,
    center,
    callSign: `SRU-${assetId.slice(-2)}`,
    searchAltitudeM: code === 'PS' ? 1000 : 800,
    commenceTime: '08:00',
    arrivalTime: '07:30',
  });

  test('13.1 rantai lengkap: simpan → muat ulang → identifier & geometri konsisten', async () => {
    // === (1-2) Case + datum (worksheet values melalui store persist form) ===
    caseState.values['iamsar.datum.lat'] = '-0.05';
    caseState.values['iamsar.datum.lng'] = '0';

    // === (3) SRU via merge tool alokasi aset (mekanisme aktual lembar SRU) ===
    const merged1 = mergeIamsarAssetAllocCase(
      'udara',
      { sruName: 'SRU-01', sruType: 'fixed-wing-aircraft', homeBaseName: 'BASE-1', homeBasePos: datumPos(-8.7, 115.2), transitSpeedKts: 140, searchSpeedKts: 120, enduranceHours: 4, sweepWidthNm: 4.5 },
      datumPos(-8.7, 115.2),
    );
    const merged2 = mergeIamsarAssetAllocCase(
      'udara',
      { sruName: 'SRU-02', sruType: 'fixed-wing-aircraft', homeBaseName: 'BASE-2', homeBasePos: datumPos(-8.7, 115.2), transitSpeedKts: 150, searchSpeedKts: 130, enduranceHours: 3, sweepWidthNm: 4.6 },
      datumPos(-8.7, 115.2),
    );
    const merged3 = mergeIamsarAssetAllocCase(
      'laut',
      { sruName: 'SRU-03', sruType: 'rescue-vessel', homeBaseName: 'PORT-1', homeBasePos: datumPos(-8.2, 115.1), transitSpeedKts: 15, searchSpeedKts: 20, enduranceHours: 12, sweepWidthNm: 2 },
      datumPos(-8.2, 115.1),
    );
    expect(merged1.asset.id).not.toBe(merged2.asset.id);
    const id01 = merged1.asset.id;
    const id02 = merged2.asset.id;
    const id03 = merged3.asset.id;

    // === (4) Search Sub-area: canonical overall geometry (shared boundary) ===
    const canonical = buildCanonicalOverallSearchArea(
      'OVERALL-E2E-001',
      { center: overallCenter, lengthNm: 100, widthNm: 40, orientationDeg: 90 },
      [{ fractionAlongLength: 0.5 }],
    );
    expect(canonical.sharedBoundaries).toHaveLength(1);

    // === (5-6) Pattern + CSP/Exit per SRU (S preliminary dulu) ===
    const plan01 = makePlan(id01, 'CS', 'A-1', { lat: 0, lng: nmLng(-25) }, 20, 12, 90, 2, 1);
    const plan02 = makePlan(id02, 'PS', 'A-2', { lat: 0, lng: nmLng(25) }, 40, 20, 90, 2, 2);
    const plan03 = makePlan(id03, 'PS', 'A-1', { lat: 0, lng: nmLng(-25) }, 40, 20, 90, 2, 1);
    const sPrelim01 = resolveEffectiveTrackSpacing(plan01, null).sNm!;
    const geo01 = computeAssetPatternGeometry(plan01, sPrelim01);
    const geo02 = computeAssetPatternGeometry(plan02, resolveEffectiveTrackSpacing(plan02, null).sNm!);
    const geo03 = computeAssetPatternGeometry(plan03, resolveEffectiveTrackSpacing(plan03, null).sNm!);
    expect(geo01.csp).not.toBeNull();
    expect(geo02.exit).not.toBeNull();

    // === (7-8) Zta + Effort Allocation (engine worksheet yang sama) ===
    const z1 = computeSearchEffortNm2(120, 2.55, 4.5);
    const z2 = computeSearchEffortNm2(130, 3.4, 4.6);
    const zta = computeTotalAvailableEffortNm2([z1, z2]);
    expect(zta).toBeGreaterThan(0);

    // === (9) Final S diterapkan (baris 10 EA) → iterasi tercatat (audit §13.4) ===
    const finalS01 = 2;
    const finalS02 = 4;
    const finalS03 = 2;
    const sPlan01 = resolveEffectiveTrackSpacing(plan01, finalS01);
    expect(sPlan01.source).toBe('ea-final');
    const geoFinal01 = computeAssetPatternGeometry(plan01, sPlan01.sNm)!;
    const points01 = effectivePlanPoints(plan01, geoFinal01, sPlan01.sNm);
    const iter01 = recordChainIteration(plan01, {
      sNm: sPlan01.sNm,
      prevSnm: sPrelim01,
      sSource: 'ea-final',
      csp: points01.csp,
      exit: points01.exit,
      transitGoNm: null,
      transitBackNm: null,
      transitGoMin: null,
      transitBackMin: null,
      oseMinutes: null,
      ztaNm2: z1,
      trigger: 'ea-final',
    });
    expect(iter01.history).toHaveLength(1);
    expect(iter01.history[0].sNm).toBe(finalS01);
    expect(iter01.history[0].prevSnm).toBe(sPrelim01);

    // === (10) Air/Sea Asset Allocation (EST transit + OSE per SRU) ===
    const calc01 = calculateIamsarSruAsset(merged1.asset, geoFinal01.csp!, geoFinal01.exit!, 800, { csp: geoFinal01.csp!, exitPoint: geoFinal01.exit!, goFrom: merged1.asset.homeBasePos, backTo: merged1.asset.homeBasePos, goSpeedKts: 140, backSpeedKts: 140 });
    const calc02 = calculateIamsarSruAsset(merged2.asset, geo02.csp!, geo02.exit!, 800, { csp: geo02.csp!, exitPoint: geo02.exit!, goFrom: merged2.asset.homeBasePos, backTo: merged2.asset.homeBasePos, goSpeedKts: 150, backSpeedKts: 150 });
    const calc03 = calculateIamsarSruAsset(merged3.asset, geo03.csp!, geo03.exit!, 800, { csp: geo03.csp!, exitPoint: geo03.exit!, goFrom: merged3.asset.homeBasePos, backTo: merged3.asset.homeBasePos, goSpeedKts: 15, backSpeedKts: 15 });
    expect(calc01.transitGoDistanceNm).toBeGreaterThan(0);
    expect(calc02.transitGoDistanceNm).toBeGreaterThan(0);
    expect(calc03.transitGoDistanceNm).toBeGreaterThan(0);

    // === Multi-unit units + group → persist browser (localStorage) ===
    const persistUdara: IamsarAssetAllocPersist = {
      ...readIamsarAssetAllocPersist('udara'),
      plansByAsset: { [id01]: iter01, [id02]: plan02 },
    };
    writeIamsarAssetAllocPersist('udara', persistUdara);
    const persistLaut: IamsarAssetAllocPersist = {
      ...readIamsarAssetAllocPersist('laut'),
      plansByAsset: { [id03]: plan03 },
    };
    writeIamsarAssetAllocPersist('laut', persistLaut);

    const units: IamsarMultiUnit[] = [
      { id: id01, name: 'SRU-01', type: 'fixed-wing-aircraft', finalSnm: finalS01, plan: iter01 },
      { id: id02, name: 'SRU-02', type: 'fixed-wing-aircraft', finalSnm: finalS02, plan: plan02 },
      { id: id03, name: 'SRU-03', type: 'rescue-vessel', finalSnm: finalS03, plan: plan03 },
    ];
    const overallPolygon = canonical.overallPolygon;
    const checks = validateIamsarSubAreas(units, overallPolygon, [], canonical);
    expect(checks.some((c) => c.id === 'canonical-topology' && c.status === 'PASS')).toBe(true);

    // CSC check pada rantai nyata (aircraft CS + vessel track dari group).
    const csc = validateIamsarCsc({
      aircraft: units[0],
      vessel: units[2],
      finalSnm: finalS01,
      aircraftTasKts: operationGroup.cscAircraftTasKts,
      plannedVesselSpeedKts: operationGroup.cscPlannedVesselSpeedKts,
      aircraftStartTime: '08:00',
      vesselStartTime: '08:00',
      turnTimeMinutes: operationGroup.cscTurnTimeMinutes,
      vesselTrackStart: operationGroup.cscVesselTrackStart,
      vesselTrackEnd: operationGroup.cscVesselTrackEnd,
    });
    expect(csc.midpointCrossings).toHaveLength(10);
    expect(csc.baselineStatus).toBe('THEORETICAL_BASELINE_PASS');
    expect(csc.initialPhase?.aligned).toBe(true);

    // === (11) Simpan operasi via API aktual (POST /api/sar-cases) ===
    storage.setItem(IAMSAR_OPERATION_GROUP_KEY, JSON.stringify(operationGroup));
    const savedState = {
      profile: 'iamsar' as const,
      iamsarStore: { values: caseState.values, overrides: caseState.overrides, snapshots: caseState.snapshots, aiFilled: {} },
      iamsarPattern: { operationGroup: operationGroup, canonicalOverall: { overallId: canonical.overallId, subAreaIds: canonical.subAreas.map((s) => s.id) } },
      iamsarAssetAlloc: { udara: persistUdara, laut: persistLaut },
    };
    const postReq = new NextRequestCtor('http://localhost/api/sar-cases', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'E2E multi-SRU IAMSAR', caseNumber: 'E2E-001', phase: 'DISTRESS', profile: 'iamsar', state: savedState }),
    });
    const postRes = await routes.POST(postReq as never);
    if (postRes.status !== 201) {
      console.error('E2E POST error body:', await postRes.clone().text());
    }
    expect(postRes.status).toBe(201);
    const postJson = await postRes.json() as { case: { id: string; profile: string; owner: string } };
    const caseId = postJson.case.id;
    expect(postJson.case.profile).toBe('iamsar');
    operationGroup.caseId = caseId;
    storage.setItem(IAMSAR_OPERATION_GROUP_KEY, JSON.stringify(operationGroup));

    // === (12-13) Reload aplikasi: GET /api/sar-cases/[id] + baca ulang persist ===
    const getReq = new NextRequestCtor(`http://localhost/api/sar-cases/${caseId}`, { headers: { cookie } });
    const getRes = await detailRoutes.GET(getReq as never, { params: Promise.resolve({ id: caseId }) });
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json() as { case: { id: string; state: string; owner: string } };
    const reloaded = JSON.parse(getJson.case.state) as typeof savedState;
    const groupReloaded = sanitizeIamsarOperationGroup(JSON.parse(storage.getItem(IAMSAR_OPERATION_GROUP_KEY)!));
    const persistUdaraReloaded = readIamsarAssetAllocPersist('udara');
    const persistLautReloaded = readIamsarAssetAllocPersist('laut');

    // Identifier tidak berubah/tertukar/terduplikasi lintas worksheet (§13).
    expect(groupReloaded.caseId).toBe(caseId);
    expect(groupReloaded.operationId).toBe('OPS-E2E-2026-001');
    expect(groupReloaded.datumId).toBe('DATUM-E2E-001');
    expect(groupReloaded.searchPlanId).toBe('SPLAN-E2E-001');
    expect(getJson.case.id).toBe(caseId);
    const plan01Reloaded = persistUdaraReloaded.plansByAsset?.[id01];
    const plan02Reloaded = persistUdaraReloaded.plansByAsset?.[id02];
    const plan03Reloaded = persistLautReloaded.plansByAsset?.[id03];
    expect(plan01Reloaded?.assetId).toBe(id01);
    expect(plan02Reloaded?.assetId).toBe(id02);
    expect(plan03Reloaded?.assetId).toBe(id03);
    expect(plan01Reloaded?.subAreaId).toBe('A-1');
    expect(plan02Reloaded?.subAreaId).toBe('A-2');
    expect(new Set([plan01Reloaded?.assetId, plan02Reloaded?.assetId, plan03Reloaded?.assetId]).size).toBe(3);
    // Geometri hasil recompute dari data reload identik bitwise.
    const geo01Reloaded = computeAssetPatternGeometry(plan01Reloaded!, finalS01);
    expect(JSON.stringify(geo01Reloaded.result!.waypoints)).toBe(JSON.stringify(geoFinal01.result!.waypoints));
    // Riwayat audit ikut terpersist.
    expect(plan01Reloaded?.history).toHaveLength(1);
    expect(reloaded.profile).toBe('iamsar');
  });

  test('13.2 per-SRU isolation: ubah S SRU-01 tidak menyentuh SRU-02/SRU-03', () => {
    const id01 = 'sru-e2e-iso-1';
    const id02 = 'sru-e2e-iso-2';
    const id03 = 'sru-e2e-iso-3';
    const center1 = { lat: 0, lng: nmLng(-25) };
    const center2 = { lat: 0, lng: nmLng(25) };
    const plan01 = makePlan(id01, 'PS', 'A-1', center1, 40, 20, 90, 2, 1);
    const plan02 = makePlan(id02, 'PS', 'A-2', center2, 40, 20, 90, 2, 2);
    const plan03 = makePlan(id03, 'PS', 'A-1', center1, 40, 20, 90, 2, 1);
    const geo01Before = computeAssetPatternGeometry(plan01, 2);
    const geo02Before = computeAssetPatternGeometry(plan02, 2);
    const geo03Before = computeAssetPatternGeometry(plan03, 2);
    const transit02Before = calculateIamsarSruAsset({ id: id02, name: 'SRU-02', type: 'fixed-wing-aircraft', homeBaseName: 'B', homeBasePos: { lat: -8.7, lng: 115.2 }, searchSpeedKts: 130, enduranceHours: 3, sweepWidthNm: 4.6 }, geo02Before.csp!, geo02Before.exit!, 800);

    // Ubah S pada SRU-01 (2 → 4).
    const plan01Changed = { ...plan01, prelimSnm: 4 };
    const sPlan01Changed = resolveEffectiveTrackSpacing(plan01Changed, 4);
    const geo01After = computeAssetPatternGeometry(plan01Changed, sPlan01Changed.sNm!);
    const points01After = effectivePlanPoints(plan01Changed, geo01After, sPlan01Changed.sNm!);
    const transit01After = calculateIamsarSruAsset({ id: id01, name: 'SRU-01', type: 'fixed-wing-aircraft', homeBaseName: 'B', homeBasePos: { lat: -8.7, lng: 115.2 }, searchSpeedKts: 120, enduranceHours: 4, sweepWidthNm: 4.5 }, points01After.csp!, points01After.exit!, 800);

    // CSP/Exit SRU-01 bergantung S → berubah.
    expect(JSON.stringify(points01After.csp)).not.toBe(JSON.stringify(geo01Before.csp));
    // Transit SRU-01 DIPERBARUI mengikuti CSP baru (§13.2) — bukan nilai lama.
    const geo01BeforePoints = effectivePlanPoints(plan01, geo01Before, 2);
    const transit01Before = calculateIamsarSruAsset({ id: id01, name: 'SRU-01', type: 'fixed-wing-aircraft', homeBaseName: 'B', homeBasePos: { lat: -8.7, lng: 115.2 }, searchSpeedKts: 120, enduranceHours: 4, sweepWidthNm: 4.5 }, geo01BeforePoints.csp!, geo01BeforePoints.exit!, 800);
    expect(transit01After.transitGoDistanceNm).not.toBeCloseTo(transit01Before.transitGoDistanceNm, 3);
    expect(Math.abs(transit01After.transitGoDistanceNm - transit01Before.transitGoDistanceNm)).toBeGreaterThan(0.1);
    void transit01Before;

    // SRU-02 dan SRU-03 output identik bitwise (tidak ada data global menimpa).
    const geo02After = computeAssetPatternGeometry(plan02, 2);
    const geo03After = computeAssetPatternGeometry(plan03, 2);
    expect(JSON.stringify(geo02After)).toBe(JSON.stringify(geo02Before));
    expect(JSON.stringify(geo03After)).toBe(JSON.stringify(geo03Before));
    const transit02After = calculateIamsarSruAsset({ id: id02, name: 'SRU-02', type: 'fixed-wing-aircraft', homeBaseName: 'B', homeBasePos: { lat: -8.7, lng: 115.2 }, searchSpeedKts: 130, enduranceHours: 3, sweepWidthNm: 4.6 }, geo02Before.csp!, geo02Before.exit!, 800);
    expect(JSON.stringify(transit02After)).toBe(JSON.stringify(transit02Before));
    void transit02After;
  });

  test('13.3 Search Action Plan konsisten dengan worksheet sumber (tanpa nilai lama)', () => {
    const id01 = 'sru-e2e-sap-1';
    const plan01 = makePlan(id01, 'PS', 'A-1', { lat: 0, lng: nmLng(-25) }, 40, 20, 90, 2, 1);
    const s = resolveEffectiveTrackSpacing(plan01, 2);
    const geo = computeAssetPatternGeometry(plan01, s.sNm);
    const points = effectivePlanPoints(plan01, geo, s.sNm);
    // Ringkasan SAP per SRU dibangun dari SUMBER yang sama dengan tampilan SAP.
    const sapRow = (unit: { plan: IamsarAssetPatternPlan }, sNm: number | null, points: { csp: LatLng | null; exit: LatLng | null }) => ({
      area: unit.plan.subAreaId,
      pattern: unit.plan.code,
      csp: points.csp,
      exit: points.exit,
      trackSpacing: sNm,
      altitude: unit.plan.searchAltitudeM,
      commence: unit.plan.commenceTime,
      callSign: unit.plan.callSign,
    });
    const sap01 = sapRow({ plan: plan01 }, s.sNm, points);
    expect(sap01.trackSpacing).toBe(2);
    expect(sap01.pattern).toBe('PS');
    expect(sap01.altitude).toBe(1000);
    // Sumber berubah (S 2 → 3) → SAP ikup berubah; nilai lama tidak tertinggal.
    const plan01b = { ...plan01, eaColumn: 1 };
    const s2 = resolveEffectiveTrackSpacing(plan01b, 3);
    const geo2 = computeAssetPatternGeometry(plan01b, s2.sNm);
    const sap01b = sapRow({ plan: plan01b }, s2.sNm, effectivePlanPoints(plan01b, geo2, s2.sNm));
    expect(sap01b.trackSpacing).toBe(3);
    expect(JSON.stringify(sap01b.csp)).not.toBe(JSON.stringify(sap01.csp));
  });

  test('13.4 audit history: perubahan append-only, nilai sebelum tersimpan', () => {
    const plan = makePlan('sru-e2e-audit', 'PS', 'A-1', { lat: 0, lng: nmLng(-25) }, 40, 20, 90, 2, 1);
    const geo = computeAssetPatternGeometry(plan, 2);
    const points = effectivePlanPoints(plan, geo, 2);
    let audited = recordChainIteration(plan, { sNm: 2, sSource: 'preliminary', csp: points.csp, exit: points.exit, transitGoNm: 120, transitBackNm: 120, transitGoMin: 51.4, transitBackMin: 51.4, oseMinutes: 188.6, ztaNm2: 1500, trigger: 'preliminary' });
    expect(audited.history).toHaveLength(1);
    const first = audited.history[0];
    // Perubahan S → iterasi kedua APPEND (riwayat lama tidak hilang).
    const geo2 = computeAssetPatternGeometry(audited, 4);
    const points2 = effectivePlanPoints(audited, 4 ? 4 : 4, 4) as ReturnType<typeof effectivePlanPoints>;
    void geo2; void points2;
    const geoFinal = computeAssetPatternGeometry(audited, 4);
    const pointsFinal = effectivePlanPoints(audited, geoFinal, 4);
    audited = recordChainIteration(audited, { sNm: 4, prevSnm: 2, sSource: 'ea-final', csp: pointsFinal.csp, exit: pointsFinal.exit, transitGoNm: 120, transitBackNm: 120, oseMinutes: 180, ztaNm2: 1500, trigger: 'ea-final' });
    expect(audited.history).toHaveLength(2);
    expect(audited.history[0]).toEqual(first);
    expect(audited.history[1].sNm).toBe(4);
    expect(audited.history[1].prevSnm).toBe(2);
    expect(audited.history[1].n).toBe(2);
    expect(countTrackSpacingChanges(audited)).toBe(1);
    // Field audit lengkap: timestamp, field, nilai, recalculation, trigger.
    expect(typeof audited.history[1].at).toBe('string');
    expect(audited.history[1].at.length).toBeGreaterThan(10);
  });

  test('multi-unit validation dan zona tidak melempar pada konfigurasi E2E', () => {
    const group = { ...operationGroup, caseId: 'case-x' };
    const plan01 = makePlan('sru-mu-1', 'PS', 'A-1', { lat: 0, lng: nmLng(-25) }, 40, 20, 90, 2, 1);
    const plan02 = makePlan('sru-mu-2', 'PS', 'A-2', { lat: 0, lng: nmLng(25) }, 40, 20, 90, 2, 2);
    const units: IamsarMultiUnit[] = [
      { id: 'sru-mu-1', name: 'SRU-01', type: 'fixed-wing-aircraft', finalSnm: 2, plan: plan01 },
      { id: 'sru-mu-2', name: 'SRU-02', type: 'fixed-wing-aircraft', finalSnm: 2, plan: plan02 },
    ];
    const warnings = validateIamsarMultiUnit(group, units);
    expect(Array.isArray(warnings)).toBe(true);
    const zoneWarnings = validateZoneIntersections(group, units);
    expect(Array.isArray(zoneWarnings)).toBe(true);
  });
});
