/**
 * SEED DATA UI — skenario Multi-Unit Planner untuk screenshot aktual (koreksi §7).
 * Skrip ini HANYA membangun payload localStorage yang identik dengan isian
 * planner (Asset Allocation 2 aircraft adjacent + 1 vessel evakuasi, Operation
 * Group dengan role/rute, identitas worksheet). Semua koordinat dihitung dengan
 * modul geodesik aplikasi (upsDirect) — tanpa koordinat rekaan liar.
 * Output: JSON yang diinjeksi ke localStorage browser via agent-browser eval.
 */
import { upsDirect } from '../src/lib/sar/upsGeodesic';
import { emptyAssetPatternPlan } from '../src/methods/iamsar/assetPattern';
import type { SruAssetInput } from '../src/lib/sar/assetAllocation';
import type { IamsarAssetAllocPersist } from '../src/lib/sar/iamsarAssetAllocStore';

const centerA = { lat: -4.0, lng: 118.0 };

function asset(patch: Partial<SruAssetInput> & { id: string; name: string }): SruAssetInput {
  return {
    type: 'fixed-wing-aircraft', homeBaseName: 'BASE', homeBasePos: centerA,
    transitSpeedKts: 140, searchSpeedKts: 120, enduranceHours: 4, sweepWidthNm: 4.5,
    ...patch,
  } as SruAssetInput;
}

function plan(assetId: string, subAreaId: string, center: { lat: number; lng: number }, patch: Record<string, unknown> = {}) {
  return {
    ...emptyAssetPatternPlan(assetId),
    code: 'PS', subAreaId, eaColumn: 0, prelimSnm: 2, prelimSource: 'planner',
    orientationDeg: 90, lengthNm: 10, widthNm: 4, center,
    turnDirection: 'R', searchAltitudeM: 600, commenceTime: '08:00', arrivalTime: '07:30',
    searchSequence: 1, searchRole: 'visual', callSign: '', confirmed: true,
    ...patch,
  };
}

const centerB = upsDirect(centerA, 90, 10);
const centerC = upsDirect(centerA, 90, 10.3);

const id1 = 'sru-aircraft-1';
const id2 = 'sru-aircraft-2';
const id3 = 'sru-vessel-1';

const plan1 = plan(id1, 'A-1', centerA, { callSign: 'NRC-251', searchAltitudeM: 600 });
const plan2 = plan(id2, 'A-2', centerB, { callSign: 'HEL-351', searchAltitudeM: 800, commenceTime: '08:10', searchSequence: 2 });
const plan3 = plan(id3, 'S-1', centerA, {
  callSign: 'KN EVAC-01', lengthNm: 20, widthNm: 10, searchAltitudeM: 0,
  code: 'PS', subAreaId: 'S-1', commenceTime: '08:00', searchSequence: 1,
});

const udara: IamsarAssetAllocPersist = {
  assets: [
    asset({ id: id1, name: 'CN-235 MPA', assignedSubArea: 'A-1', homeBaseName: 'BASE BALIKPAPAN' }),
    asset({ id: id2, name: 'Helicopters NAS-335', type: 'helicopter', assignedSubArea: 'A-2', homeBaseName: 'BASE BALIKPAPAN', searchSpeedKts: 130, sweepWidthNm: 4.6 }),
  ],
  csp: plan1.cspOverride?.pos ?? centerA,
  exitPoint: centerB,
  ao: 0,
  depTimeByAsset: { [id1]: '07:30', [id2]: '07:35' },
  plansByAsset: { [id1]: plan1, [id2]: plan2 },
};

const laut: IamsarAssetAllocPersist = {
  assets: [
    asset({ id: id3, name: 'KN EVAC-01', type: 'rescue-vessel', assignedSubArea: 'S-1', homeBaseName: 'PORT BALIKPAPAN', transitSpeedKts: 15, searchSpeedKts: 20, enduranceHours: 12, sweepWidthNm: 2 }),
  ],
  csp: centerA,
  exitPoint: centerB,
  ao: 0,
  plansByAsset: { [id3]: plan3 },
};

// Near Adjacent scenario (screenshot 8): gap 0,3 NM — bukan shared boundary.
const plan2Near = plan(id2, 'A-2', centerC, { callSign: 'HEL-351', searchAltitudeM: 800, commenceTime: '08:10', searchSequence: 2 });
const udaraNear: IamsarAssetAllocPersist = { ...udara, plansByAsset: { [id1]: plan1, [id2]: plan2Near } };

const operationGroup = {
  operationId: 'OP-CASE-2026-11-27-001',
  caseId: 'CASE-2026-11-27-001',
  datumId: 'DATUM-001',
  searchPlanId: 'SPLAN-001',
  mode: 'multi',
  method: 'visual',
  smc: 'SMC Andi Pratama',
  osc: 'OSC Budi Santoso',
  oscSruId: '',
  aco: '',
  acoDecision: null,
  acoAudit: [],
  coordinationFrequency: '',
  primaryChannel: 'CH 16',
  secondaryChannel: 'CH 12',
  sitrepSchedule: 'per 30 menit / saat event',
  altitudeReference: 'MSL',
  sruRoles: { [id3]: 'surface-support-evacuation', [id1]: 'search-unit', [id2]: 'search-unit' },
  evacuationRoutes: {
    // Rute dukungan on-scene: sebagian di dalam area operasi kapal, satu segmen
    // KELUAR (timur laut) lalu kembali — untuk screenshot validasi segmen.
    [id3]: {
      points: [
        upsDirect(centerA, 270, 3), upsDirect(centerA, 90, 6), upsDirect(upsDirect(centerA, 90, 14), 0, 3), upsDirect(centerA, 90, 4),
      ],
      basis: 'Suggested route planner (dukungan on-scene + pengambilan survivor) — perlu review segmen keluar area operasi.',
      confirmed: false, confirmedAt: '', confirmedBy: '',
      kind: 'on-scene-support',
    },
  },
  deconfliction: null,
  operationStatus: 'draft',
  cscPlannedVesselSpeedKts: 0, cscAircraftTasKts: 0, cscTurnTimeMinutes: 0,
  cscVesselTrackStart: null, cscVesselTrackEnd: null,
  zones: [],
  audit: [],
};

const formsStore = {
  values: {
    'id.caseNumber': 'CASE-2026-11-27-001',
    'id.datumNumber': 'DATUM-001',
    'id.searchPlan': 'SPLAN-001',
    'id.planner': 'Planner Uji Sistem',
    'id.searchObject': 'Person in water',
    'zta.searchEnvironment': 'maritime',
  },
  overrides: [],
  snapshots: {},
  aiFilled: {},
};

console.log(JSON.stringify({
  udara, laut, udaraNear, operationGroup, formsStore,
  keys: {
    udara: 'sar.iamsar.assetAlloc.udara', laut: 'sar.iamsar.assetAlloc.laut',
    group: 'sar.iamsar.operationGroup.v1', forms: 'sar.iamsar.forms.v2',
    openEvent: 'sar:iamsar-open-multi-unit-planner',
  },
}));
