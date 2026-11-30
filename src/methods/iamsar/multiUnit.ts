/** Coordination checks for the IAMSAR multi-unit planning layer.
 * Planner choices are recorded as inputs; checks warn and never auto-assign.
 */
import type { IamsarAssetPatternPlan } from './assetPattern';
import type { IamsarDeconflictionMethod, IamsarDeconflictionStatus } from './deconfliction';
import { bearingDeg, distanceNm, type LatLng } from '@/lib/sar/geo';
import { upsDirect } from '@/lib/sar/upsGeodesic';
import { cscSurfaceSpeedKts, computeAssetPatternGeometry, effectivePlanPoints, resolveEffectiveTrackSpacing } from './assetPattern';
import {
  CSC_COMPARISON_GATE_NM,
  simulateIamsarCscMidpoints,
  type CscInitialPhaseAudit,
  type CscSimulationResult,
} from './cscSimulation';
import type { CanonicalSearchAreaGeometry } from './searchAreaTopology';
import { IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM, measureSubAreaTopology } from './searchAreaTopology';
import type { IamsarAcoAuditEntry, IamsarAcoDecision } from './acoDecision';
import { evaluateAcoDecisionCompleteness, sanitizeAcoAudit, sanitizeAcoDecision } from './acoDecision';
import { IAMSAR_ROUTE_KIND_LABELS, validateIamsarRoute, type IamsarRouteKind } from './routeValidation';

export type IamsarOperationMode = 'single' | 'multi';
export type IamsarCoordinationMethod = 'visual' | 'flow' | 'csc' | 'independent-sector' | 'surface-parallel' | 'electronic-visual';
/**
 * Pemisahan fungsi (master prompt §2): nilai 'visual'/'flow' pada method lama
 * adalah metode AIRCRAFT DECONFLICTION (IAMSAR §7.5.4–7.5.5), bukan pola
 * pencarian gabungan. Field `method` kini hanya boleh diisi pola Coordinated
 * Search Pattern ('csc' | 'independent-sector' | 'surface-parallel' |
 * 'electronic-visual'); 'visual'/'flow' tetap sah pada DATA LAMA (tidak
 * dihapus) dan UI menampilkannya sebagai catatan migrasi ke modul
 * Deconfliction — bukan pilihan aktif.
 */
export const IAMSAR_COORDINATED_PATTERN_METHODS = ['csc', 'independent-sector', 'surface-parallel', 'electronic-visual'] as const;
export type IamsarCoordinatedPatternMethod = (typeof IAMSAR_COORDINATED_PATTERN_METHODS)[number];
/** Status operasi (master prompt §10) — bukan izin/clearance penerbangan. */
export type IamsarOperationStatus = 'draft' | 'needs-planner-review' | 'confirmed-by-planner';
export const IAMSAR_OPERATION_STATUS_LABELS: Record<IamsarOperationStatus, string> = {
  draft: 'Draft',
  'needs-planner-review': 'Needs Planner Review',
  'confirmed-by-planner': 'Confirmed by Planner',
};
/** Peran SRU (master prompt §4.2) — menentukan fungsi SRU dalam rencana. */
export type IamsarSruRole = 'search-unit' | 'surface-support-evacuation' | 'rescue-recovery-support';
export const IAMSAR_SRU_ROLE_LABELS: Record<IamsarSruRole, string> = {
  'search-unit': 'Search Unit',
  'surface-support-evacuation': 'Surface Support / Evacuation Unit',
  'rescue-recovery-support': 'Rescue / Recovery Support Unit',
};
/** Rute pendukung kapal evakuasi — desain workflow aplikasi, bukan formula IAMSAR. */
export interface IamsarEvacuationRoute {
  points: LatLng[];
  basis: string;
  confirmed: boolean;
  confirmedAt: string;
  confirmedBy: string;
  /**
   * KOREKSI TERARAH §4.3 (aditif, backward-compatible; data lama = 'evacuation'):
   * transit — pangkalan ⇄ lokasi operasi (tidak wajib di dalam Search Area);
   * on-scene-support — dukungan di lokasi pencarian (wajib di area/corridor);
   * evacuation — menuju/dari titik pickup (endpoint di luar area dinyatakan
   * eksplisit sebagai endpoint-exception).
   */
  kind?: IamsarRouteKind;
}
/** Rekam jejak pemilihan metode deconfliction (master prompt §7.4). */
export interface IamsarDeconflictionSelection {
  method: IamsarDeconflictionMethod;
  selectedAt: string;
  selectedBy: string;
  statusAtSelection: IamsarDeconflictionStatus;
  reasonsAtSelection: string[];
  /** Snapshot konfigurasi terhitung saat pemilihan (hasil kalkulasi). */
  configSnapshot: unknown;
  /** Alternatif yang tidak dipilih — tetap tersimpan sebagai hasil perbandingan. */
  alternatives: Array<{ method: IamsarDeconflictionMethod; status: IamsarDeconflictionStatus; reasons: string[] }>;
  /** Versi data sumber saat perhitungan — dasar deteksi Configuration Outdated. */
  sourceFingerprint: string;
  computedAt: string;
}
/** 6-decimal WGS84 entry/display rounding (~0.00006 NM latitude); numeric QA only, never an operational safety buffer.
 * Definisi kanonik kini di searchAreaTopology (modul leaf) agar modul turunan
 * (sharedBoundary/acoDecision) tidak menimbulkan import melingkar; re-export
 * mempertahankan jalur impor lama. */
export { IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM } from './searchAreaTopology';
import { IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM } from './searchAreaTopology';
const AREA_NUMERIC_EPSILON_NM2 = 1e-8;
/** Toleransi sliver konstruksi geodesi (NM²) — overlap/gap di bawah nilai ini
 *  adalah artefak re-derivasi koordinat (bukan overlap perencanaan nyata). */
const AREA_SLIVER_TOLERANCE_NM2 = 0.05;
/** Toleransi relatif artefak proyeksi planar clip luas (0.2% luas poligon):
 *  poligon "lurus" di frame planar memotong geodesik lengkung — selisih luas
 *  sekecil ini BUKAN pelanggaran kontainment nyata. */
const containmentSliverToleranceNm2 = (areaNm2: number): number => Math.max(0.25, areaNm2 * 0.002);

export interface IamsarOperationGroup {
  operationId: string;
  caseId: string;
  datumId: string;
  searchPlanId: string;
  mode: IamsarOperationMode;
  method: IamsarCoordinationMethod;
  smc: string;
  osc: string;
  /** Link OSC ke SRU asal bila OSC adalah pimpinan salah satu SRU (§3.2). */
  oscSruId: string;
  aco: string;
  /**
   * KOREKSI TERARAH §6 (aditif): keputusan eksplisit ACO — status operasional,
   * bukan sekadar kelalaian input. null = data lama sebelum field ini ada;
   * readiness menilai sebagai Pending Assessment (field kosong TIDAK berarti
   * ACO tidak diperlukan).
   */
  acoDecision: IamsarAcoDecision | null;
  /** Audit trail keputusan ACO — append-only, riwayat tidak pernah dihapus. */
  acoAudit: IamsarAcoAuditEntry[];
  /** Legacy field (label lama "Frekuensi koordinasi") — tetap tersimpan. */
  coordinationFrequency: string;
  /** Primary Communication Channel (pengganti label frekuensi, §3.2). */
  primaryChannel: string;
  /** Secondary Communication Channel (opsional). */
  secondaryChannel: string;
  /** Jadwal pelaporan SITREP — field terpisah (§3.2). */
  sitrepSchedule: string;
  altitudeReference: string;
  /** Peran tiap SRU (assetId → role; kosong = belum ditentukan planner). */
  sruRoles: Record<string, IamsarSruRole>;
  /** Rute Surface Support / Evacuation per SRU kapal (assetId → rute). */
  evacuationRoutes: Record<string, IamsarEvacuationRoute>;
  /** Pemilihan metode Aircraft Deconfliction (null = belum dipilih). */
  deconfliction: IamsarDeconflictionSelection | null;
  /** Status operasi: Draft / Needs Planner Review / Confirmed by Planner. */
  operationStatus: IamsarOperationStatus;
  cscPlannedVesselSpeedKts: number;
  cscAircraftTasKts: number;
  cscTurnTimeMinutes: number;
  cscVesselTrackStart: LatLng | null;
  cscVesselTrackEnd: LatLng | null;
  zones: IamsarOperationalZone[];
  audit: Array<{ id: string; at: string; message: string; decision: string }>;
}

export interface IamsarOperationalZone {
  id: string;
  type: 'coordination' | 'no-fly';
  polygon: LatLng[];
  widthNm: number | null;
  adjacentSubAreas: string[];
  participatingSruIds: string[];
  activeFrom: string;
  activeUntil: string;
  reason: string;
  entryConditions: string;
  communicationProcedure: string;
  exitReporting: string;
  disposition: 'deferred' | 'alternate' | 'authorized-window' | 'reassessment' | 'resolved' | '';
  confirmed: boolean;
}

export const IAMSAR_OPERATION_GROUP_KEY = 'sar.iamsar.operationGroup.v1';
export const IAMSAR_OPERATION_GROUP_CHANGED_EVENT = 'sar:iamsar-operation-group-changed';

export const EMPTY_IAMSAR_OPERATION_GROUP: IamsarOperationGroup = {
  operationId: '', caseId: '', datumId: '', searchPlanId: '', mode: 'single',
  method: 'visual', smc: '', osc: '', oscSruId: '', aco: '', acoDecision: null, acoAudit: [], coordinationFrequency: '',
  primaryChannel: '', secondaryChannel: '', sitrepSchedule: '', altitudeReference: 'MSL',
  sruRoles: {}, evacuationRoutes: {}, deconfliction: null, operationStatus: 'draft',
  cscPlannedVesselSpeedKts: 0, cscAircraftTasKts: 0, cscTurnTimeMinutes: 0, cscVesselTrackStart: null, cscVesselTrackEnd: null, zones: [], audit: [],
};

export function sanitizeIamsarOperationGroup(value: unknown): IamsarOperationGroup {
  if (!value || typeof value !== 'object') return EMPTY_IAMSAR_OPERATION_GROUP;
  const v = value as Partial<IamsarOperationGroup>;
  const method: IamsarCoordinationMethod = ['visual','flow','csc','independent-sector','surface-parallel','electronic-visual'].includes(v.method ?? '')
    ? v.method as IamsarCoordinationMethod : 'visual';
  // Migrasi label (master prompt §3.2): frekuensi koordinasi lama menjadi
  // Primary Communication Channel bila field baru masih kosong — data lama
  // tidak hilang, field legacy tetap dipertahankan.
  const coordinationFrequency = v.coordinationFrequency ?? '';
  const roles: Record<string, IamsarSruRole> = {};
  if (v.sruRoles && typeof v.sruRoles === 'object') {
    for (const [key, role] of Object.entries(v.sruRoles)) {
      if (typeof key === 'string' && key && ['search-unit','surface-support-evacuation','rescue-recovery-support'].includes(role as string)) {
        roles[key] = role as IamsarSruRole;
      }
    }
  }
  const routes: Record<string, IamsarEvacuationRoute> = {};
  if (v.evacuationRoutes && typeof v.evacuationRoutes === 'object') {
    for (const [key, route] of Object.entries(v.evacuationRoutes)) {
      const r = route as Partial<IamsarEvacuationRoute> | undefined;
      if (!key || !r || !Array.isArray(r.points)) continue;
      const points = r.points.filter((p): p is LatLng => Boolean(p && Number.isFinite(p.lat) && Number.isFinite(p.lng))).map((p) => ({ lat: p.lat, lng: p.lng }));
      if (points.length < 2) continue;
      // kind aditif (koreksi §4.3): data lama tanpa kind TIDAK dikarang —
      // biarkan undefined (validasi & UI memperlakukan undefined = evacuation).
      routes[key] = { points, basis: r.basis ?? '', confirmed: r.confirmed === true, confirmedAt: r.confirmedAt ?? '', confirmedBy: r.confirmedBy ?? '',
        kind: ['transit', 'on-scene-support', 'evacuation'].includes(r.kind ?? '') ? r.kind as IamsarRouteKind : undefined };
    }
  }
  const deconfliction: IamsarDeconflictionSelection | null = (() => {
    const d = v.deconfliction as Partial<IamsarDeconflictionSelection> | null | undefined;
    if (!d || typeof d !== 'object') return null;
    const validMethods: IamsarDeconflictionMethod[] = ['visual', 'flow', 'coordination-zones', 'no-fly-zones'];
    if (!validMethods.includes(d.method as IamsarDeconflictionMethod)) return null;
    return {
      method: d.method as IamsarDeconflictionMethod,
      selectedAt: typeof d.selectedAt === 'string' ? d.selectedAt : '',
      selectedBy: typeof d.selectedBy === 'string' ? d.selectedBy : '',
      statusAtSelection: (['recommended','available','needs-data','not-suitable'].includes(d.statusAtSelection as string) ? d.statusAtSelection : 'available') as IamsarDeconflictionStatus,
      reasonsAtSelection: Array.isArray(d.reasonsAtSelection) ? d.reasonsAtSelection.filter((r): r is string => typeof r === 'string') : [],
      configSnapshot: d.configSnapshot ?? null,
      alternatives: Array.isArray(d.alternatives) ? d.alternatives.filter((a): a is IamsarDeconflictionSelection['alternatives'][number] => Boolean(a && validMethods.includes(a.method))) : [],
      sourceFingerprint: typeof d.sourceFingerprint === 'string' ? d.sourceFingerprint : '',
      computedAt: typeof d.computedAt === 'string' ? d.computedAt : '',
    };
  })();
  const operationStatus: IamsarOperationStatus = ['draft','needs-planner-review','confirmed-by-planner'].includes(v.operationStatus as string)
    ? v.operationStatus as IamsarOperationStatus : 'draft';
  return {
    operationId: v.operationId ?? '', caseId: v.caseId ?? '', datumId: v.datumId ?? '', searchPlanId: v.searchPlanId ?? '',
    mode: v.mode === 'multi' ? 'multi' : 'single', method,
    smc: v.smc ?? '', osc: v.osc ?? '', oscSruId: v.oscSruId ?? '', aco: v.aco ?? '',
    // KOREKSI TERARAH §6: keputusan ACO aditif; data lama tanpa field → null
    // (readiness menilai Pending Assessment). Audit append-only — tidak dipotong.
    acoDecision: sanitizeAcoDecision(v.acoDecision), acoAudit: sanitizeAcoAudit(v.acoAudit),
    coordinationFrequency,
    primaryChannel: v.primaryChannel ?? (coordinationFrequency || ''), secondaryChannel: v.secondaryChannel ?? '',
    sitrepSchedule: v.sitrepSchedule ?? '', altitudeReference: v.altitudeReference ?? 'MSL',
    sruRoles: roles, evacuationRoutes: routes, deconfliction, operationStatus,
    cscPlannedVesselSpeedKts: Number.isFinite(v.cscPlannedVesselSpeedKts) ? v.cscPlannedVesselSpeedKts! : 0,
    cscAircraftTasKts: Number.isFinite(v.cscAircraftTasKts) ? v.cscAircraftTasKts! : 0,
    cscTurnTimeMinutes: Number.isFinite(v.cscTurnTimeMinutes) ? v.cscTurnTimeMinutes! : 0,
    cscVesselTrackStart: v.cscVesselTrackStart && Number.isFinite(v.cscVesselTrackStart.lat) && Number.isFinite(v.cscVesselTrackStart.lng) ? v.cscVesselTrackStart : null,
    cscVesselTrackEnd: v.cscVesselTrackEnd && Number.isFinite(v.cscVesselTrackEnd.lat) && Number.isFinite(v.cscVesselTrackEnd.lng) ? v.cscVesselTrackEnd : null,
    zones: Array.isArray(v.zones) ? v.zones.filter((z): z is IamsarOperationalZone => Boolean(z && typeof z.id === 'string' && (z.type === 'coordination' || z.type === 'no-fly') && Array.isArray(z.polygon))).map((z) => ({
      id: z.id, type: z.type, polygon: z.polygon.filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng)).map((p) => ({ lat: p.lat, lng: p.lng })),
      widthNm: Number.isFinite(z.widthNm) ? z.widthNm : null, adjacentSubAreas: Array.isArray(z.adjacentSubAreas) ? z.adjacentSubAreas : [],
      participatingSruIds: Array.isArray(z.participatingSruIds) ? z.participatingSruIds : [], activeFrom: z.activeFrom ?? '', activeUntil: z.activeUntil ?? '',
      reason: z.reason ?? '', entryConditions: z.entryConditions ?? '', communicationProcedure: z.communicationProcedure ?? '', exitReporting: z.exitReporting ?? '',
      disposition: z.disposition ?? '', confirmed: z.confirmed === true,
    })) : [],
    audit: Array.isArray(v.audit) ? v.audit.filter((a) => a && typeof a.id === 'string').slice(-100) : [],
  };
}

export interface PolygonCheck { valid: boolean; areaNm2: number; errors: string[]; }

/** Local equirectangular plane centered on the operation polygon; NM units. */
function projectLocal(point: LatLng, origin: LatLng): [number, number] {
  const cos = Math.cos(origin.lat * Math.PI / 180);
  return [(point.lng - origin.lng) * 60 * cos, (point.lat - origin.lat) * 60];
}

function cross(a: [number,number], b: [number,number], c: [number,number]): number {
  return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
}

function segmentsIntersect(a: [number,number], b: [number,number], c: [number,number], d: [number,number], eps = 1e-8): boolean {
  const ab1 = cross(a,b,c); const ab2 = cross(a,b,d); const cd1 = cross(c,d,a); const cd2 = cross(c,d,b);
  return ab1 * ab2 < -eps && cd1 * cd2 < -eps;
}

function planarPolygon(polygon: ReadonlyArray<LatLng>): Array<[number,number]> {
  const origin = { lat: polygon.reduce((sum,p) => sum+p.lat,0)/polygon.length, lng: polygon.reduce((sum,p) => sum+p.lng,0)/polygon.length };
  return polygon.map((p) => projectLocal(p, origin));
}

export function validateIamsarPolygon(polygon: ReadonlyArray<LatLng>): PolygonCheck {
  const errors: string[] = [];
  const points = [...polygon];
  if (points.length > 1 && points[0].lat === points[points.length-1].lat && points[0].lng === points[points.length-1].lng) points.pop();
  if (points.length < 3) return { valid: false, areaNm2: 0, errors: ['Polygon memerlukan sedikitnya tiga titik berbeda.'] };
  if (points.some((p) => !Number.isFinite(p.lat) || !Number.isFinite(p.lng) || Math.abs(p.lat)>90 || Math.abs(p.lng)>180)) errors.push('Koordinat di luar rentang latitude/longitude.');
  const seen = new Set<string>();
  points.forEach((p) => { const key = `${p.lat.toFixed(8)},${p.lng.toFixed(8)}`; if (seen.has(key)) errors.push('Ada titik polygon duplikat.'); seen.add(key); });
  const planar = planarPolygon(points);
  let twiceArea = 0;
  for (let i=0;i<planar.length;i++) { const a=planar[i], b=planar[(i+1)%planar.length]; twiceArea += a[0]*b[1]-b[0]*a[1]; }
  const areaNm2 = Math.abs(twiceArea)/2;
  if (areaNm2 <= 1e-8) errors.push('Polygon memiliki luas nol.');
  for (let i=0;i<planar.length;i++) for(let j=i+1;j<planar.length;j++) {
    if (j===i || j===(i+1)%planar.length || i===(j+1)%planar.length) continue;
    if (segmentsIntersect(planar[i],planar[(i+1)%planar.length],planar[j],planar[(j+1)%planar.length])) errors.push('Polygon berpotongan dengan dirinya sendiri.');
  }
  return { valid: errors.length===0, areaNm2, errors: [...new Set(errors)] };
}

export function assetSearchAreaPolygon(plan: IamsarAssetPatternPlan): LatLng[] | null {
  if (!plan.center || !['PS','CS','CSC'].includes(plan.code) || plan.lengthNm<=0 || plan.widthNm<=0) return null;
  const b=plan.orientationDeg, l=plan.lengthNm/2, w=plan.widthNm/2;
  return [
    upsDirect(upsDirect(plan.center,b,l),b+90,w), upsDirect(upsDirect(plan.center,b+90,w),b+180,l),
    upsDirect(upsDirect(plan.center,b+180,l),b+270,w), upsDirect(upsDirect(plan.center,b+270,w),b,l),
  ];
}

/**
 * SELARASKAN rectangle pola dengan sub-area kanonik (bug laporan operator
 * "leg/titik tengah keluar dari rectangle assigned area"): geometri pola
 * digenerate dari rectangle planner (center/L/W/orientasi ketikan), tetapi
 * validasi pattern-fit membandingkannya dengan polygon kanonik hasil pembagian
 * sub-area worksheet — dua sumber yang bisa berbeda tipis (pusat, dimensi,
 * orientasi) sehingga ujung/tengah leg jatuh di luar polygon assigned.
 * Derivasi rectangle dari polygon kanonik (centroid + sisi terpanjang) membuat
 * pola yang digambar, dihitung, dan divalidasi memakai rectangle yang SAMA —
 * by construction seluruh leg berada di dalam assigned area.
 */
export function alignPlanToSubAreaPolygon(plan: IamsarAssetPatternPlan, polygon: ReadonlyArray<LatLng> | null): IamsarAssetPatternPlan {
  if (!polygon || polygon.length < 4 || !['PS', 'CS', 'CSC'].includes(plan.code)) return plan;
  const corners = [...polygon];
  const center = {
    lat: corners.reduce((s, p) => s + p.lat, 0) / corners.length,
    lng: corners.reduce((s, p) => s + p.lng, 0) / corners.length,
  };
  // Sisi polygon (edge berurutan) → panjang & orientasi rectangle.
  // PANJANG = sisi terpanjang; LEBAR = sisi TERPENDEK (bukan "terpanjang
  // kedua" — pada rectangle kedua sisi terpanjang JUGA sisi panjang, sehingga
  // lebar yang salah menghasilkan rectangle ~persegi dan seluruh leg pola
  // keluar assigned area — bug laporan operator pattern-fit).
  const edges = corners.map((p, i) => {
    const q = corners[(i + 1) % corners.length];
    return { lengthNm: distanceNm(p, q), bearing: bearingDeg(p, q) };
  });
  const longest = edges.reduce((a, b) => (b.lengthNm > a.lengthNm ? b : a));
  const shortest = edges.reduce((a, b) => (b.lengthNm < a.lengthNm ? b : a));
  if (!(longest.lengthNm > 0) || !(shortest.lengthNm > 0)) return plan;
  return { ...plan, center, lengthNm: longest.lengthNm, widthNm: shortest.lengthNm, orientationDeg: longest.bearing };
}

export function sharedBoundaryLengthNm(a: ReadonlyArray<LatLng>, b: ReadonlyArray<LatLng>): number {
  if(a.length<3||b.length<3)return 0;let length=0;
  for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++){
    const a1=a[i],a2=a[(i+1)%a.length],b1=b[j],b2=b[(j+1)%b.length];
    const same=distanceNm(a1,b2)<=IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM&&distanceNm(a2,b1)<=IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM;const direct=distanceNm(a1,b1)<=IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM&&distanceNm(a2,b2)<=IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM;
    if(same||direct)length=Math.max(length,distanceNm(a1,a2));
  }return length;
}

/** Propose a CZ polygon only when two planner-entered rectangles share an edge. */
export function proposeCoordinationZone(a: IamsarAssetPatternPlan, b: IamsarAssetPatternPlan, widthNm: number): LatLng[] | null {
  if (!(widthNm > 0)) return null;
  const pa=assetSearchAreaPolygon(a),pb=assetSearchAreaPolygon(b);if(!pa||!pb)return null;
  for(let i=0;i<pa.length;i++)for(let j=0;j<pb.length;j++){
    const a1=pa[i],a2=pa[(i+1)%pa.length],b1=pb[j],b2=pb[(j+1)%pb.length];
    const same=distanceNm(a1,b2)<=IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM&&distanceNm(a2,b1)<=IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM;
    const direct=distanceNm(a1,b1)<=IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM&&distanceNm(a2,b2)<=IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM;
    if(!same&&!direct)continue;
    const start={lat:(a1.lat+(direct?b1.lat:b2.lat))/2,lng:(a1.lng+(direct?b1.lng:b2.lng))/2};
    const end={lat:(a2.lat+(direct?b2.lat:b1.lat))/2,lng:(a2.lng+(direct?b2.lng:b1.lng))/2};
    const brg=bearingDeg(start,end);const half=widthNm/2;
    return [upsDirect(start,brg+90,half),upsDirect(end,brg+90,half),upsDirect(end,brg-90,half),upsDirect(start,brg-90,half)];
  }
  return null;
}

/** Containment dengan toleransi batas (IAMSAR Vol III App. — leg terluar pola
 *  PS/S terletak TEPAT di tepi rectangle assigned area, jadi titik pada batas
 *  adalah cakupan sah, bukan pelanggaran). Titik dihitung di dalam bila
 *  pointInIamsarPolygon true ATAU jaraknya ke sisi polygon mana pun <=
 *  toleransi pembulatan koordinat (0.0002 NM ≈ 0.4 m). */
export function pointInOrOnIamsarPolygon(point:LatLng, polygon:ReadonlyArray<LatLng>, toleranceNm:number = IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM):boolean{
  if(pointInIamsarPolygon(point,polygon))return true;
  const origin={lat:polygon.reduce((s,p)=>s+p.lat,0)/polygon.length,lng:polygon.reduce((s,p)=>s+p.lng,0)/polygon.length};const p=projectLocal(point,origin);
  for(let i=0;i<polygon.length;i++){const a=projectLocal(polygon[i],origin),b=projectLocal(polygon[(i+1)%polygon.length],origin);
    const abx=b[0]-a[0],aby=b[1]-a[1];const len2=abx*abx+aby*aby;if(len2<=1e-12)continue;
    let t=((p[0]-a[0])*abx+(p[1]-a[1])*aby)/len2;t=Math.max(0,Math.min(1,t));
    const dx=p[0]-(a[0]+t*abx),dy=p[1]-(a[1]+t*aby);
    if(Math.sqrt(dx*dx+dy*dy)<=toleranceNm)return true;
  }
  return false;
}

export function pointInIamsarPolygon(point:LatLng, polygon:ReadonlyArray<LatLng>):boolean{
  if(polygon.length<3)return false;const pts=planarPolygon(polygon);const origin={lat:polygon.reduce((s,p)=>s+p.lat,0)/polygon.length,lng:polygon.reduce((s,p)=>s+p.lng,0)/polygon.length};const p=projectLocal(point,origin);let inside=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){const a=pts[i],b=pts[j];if(((a[1]>p[1])!==(b[1]>p[1]))&&(p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]))inside=!inside;}return inside;
}

function lineIntersectsIamsarPolygon(from:LatLng,to:LatLng,polygon:ReadonlyArray<LatLng>):boolean{
  if(pointInIamsarPolygon(from,polygon)||pointInIamsarPolygon(to,polygon))return true;
  const origin={lat:polygon.reduce((s,p)=>s+p.lat,0)/polygon.length,lng:polygon.reduce((s,p)=>s+p.lng,0)/polygon.length};const a=projectLocal(from,origin),b=projectLocal(to,origin);
  return polygon.some((point,index)=>segmentsIntersect(a,b,projectLocal(point,origin),projectLocal(polygon[(index+1)%polygon.length],origin)));
}

export function validateZoneIntersections(group:IamsarOperationGroup,units:ReadonlyArray<IamsarMultiUnit>):string[]{
  const warnings:string[]=[];
  for(const zone of group.zones){const check=validateIamsarPolygon(zone.polygon);if(!check.valid){warnings.push(`${zone.id}: geometri zona tidak valid (${check.errors.join('; ')}).`);continue;}
    if(!zone.confirmed)warnings.push(`${zone.id}: geometri menunggu konfirmasi planner.`);
    if(zone.type==='coordination'&&(!zone.entryConditions||!zone.communicationProcedure||!zone.exitReporting))warnings.push(`${zone.id}: lengkapi syarat masuk, prosedur komunikasi, dan laporan keluar sebelum SRU memakai Coordination Zone.`);
    if(zone.type==='no-fly'&&(!zone.reason||!zone.disposition||!zone.activeFrom||!zone.activeUntil))warnings.push(`${zone.id}: lengkapi alasan, jendela aktif, dan Search Disposition; area ini tetap restricted/unsearched.`);
    for(const unit of units){if(zone.participatingSruIds.length&&!zone.participatingSruIds.includes(unit.id))continue;const spacing=resolveEffectiveTrackSpacing(unit.plan,unit.finalSnm??null);const geometry=computeAssetPatternGeometry(unit.plan,spacing.sNm);const segments:Array<{from:LatLng;to:LatLng;kind:string}>=(geometry.result?.segments??[]).map((s)=>({from:s.from,to:s.to,kind:`search leg ${s.legIndex}`}));const points=effectivePlanPoints(unit.plan,geometry,spacing.sNm);if(points.csp)segments.push({from:unit.plan.departurePos??unit.plan.center??points.csp,to:points.csp,kind:'Transit Go'});if(points.exit)segments.push({from:points.exit,to:unit.plan.returnPos??unit.plan.center??points.exit,kind:'Transit Back'});
      const crossed=segments.filter((s)=>lineIntersectsIamsarPolygon(s.from,s.to,zone.polygon));
      if(crossed.length){const timing=unit.plan.commenceTime;const active=(!zone.activeFrom||!zone.activeUntil||!timing)||(zone.activeFrom<=zone.activeUntil?timing>=zone.activeFrom&&timing<=zone.activeUntil:timing>=zone.activeFrom||timing<=zone.activeUntil);
        if(active&&zone.type==='no-fly')warnings.push(`NO FLY ZONE CONFLICT · ${zone.id} · SRU ${unit.id} · ${crossed.map((s)=>s.kind).join(', ')} berpotongan; waktu lintasan lengkap perlu diverifikasi.`);
        if(active&&zone.type==='coordination'){
          const authorized=zone.participatingSruIds.includes(unit.id)&&Boolean(zone.entryConditions&&zone.communicationProcedure&&zone.exitReporting);
          warnings.push(`Coordination Zone ${zone.id} · SRU ${unit.id} · ${crossed.map((s)=>s.kind).join(', ')} memotong zona. ${authorized?'Periksa syarat masuk, active window, dan laporan keluar; ini bukan clearance otomatis.':'SRU belum tercatat berwenang atau prosedur entry/exit belum lengkap.'}`);
        }
      }
    }
  }return warnings;
}

function planarArea(poly: Array<[number,number]>): number {
  let a=0; for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length];a+=p[0]*q[1]-q[0]*p[1];} return Math.abs(a)/2;
}

/** Convex polygon intersection area; intended for planner's rectangular sub-areas. */
export function convexOverlapAreaNm2(a: ReadonlyArray<LatLng>, b: ReadonlyArray<LatLng>): number {
  if(a.length<3||b.length<3) return 0;
  const origin={lat:[...a,...b].reduce((s,p)=>s+p.lat,0)/(a.length+b.length),lng:[...a,...b].reduce((s,p)=>s+p.lng,0)/(a.length+b.length)};
  let output=a.map((p)=>projectLocal(p,origin)); const clip=b.map((p)=>projectLocal(p,origin));
  const orientation=Math.sign(clip.reduce((sum,p,i)=>sum+p[0]*clip[(i+1)%clip.length][1]-clip[(i+1)%clip.length][0]*p[1],0))||1;
  for(let i=0;i<clip.length;i++){
    const c=clip[i],d=clip[(i+1)%clip.length]; const input=output; output=[]; if(!input.length) break;
    const inside=(p:[number,number])=>orientation*cross(c,d,p)>=-1e-8;
    const intersection=(p:[number,number],q:[number,number]):[number,number]=>{const r:[number,number]=[q[0]-p[0],q[1]-p[1]],s:[number,number]=[d[0]-c[0],d[1]-c[1]],den=r[0]*s[1]-r[1]*s[0];if(Math.abs(den)<1e-12)return q;const t=((c[0]-p[0])*s[1]-(c[1]-p[1])*s[0])/den;return[p[0]+t*r[0],p[1]+t*r[1]];};
    let prev=input[input.length-1]; for(const curr of input){const ci=inside(curr),pi=inside(prev);if(ci){if(!pi)output.push(intersection(prev,curr));output.push(curr);}else if(pi)output.push(intersection(prev,curr));prev=curr;}
  }
  return output.length>=3?planarArea(output):0;
}

export interface IamsarGeometryCheck { id: string; status: 'PASS'|'WARNING'|'MISSING'; message: string; areaNm2?: number; units?: string[]; }
/**
 * Validasi sub-area. `canonical` (opsional) = geometry Overall Search Area
 * hasil subdivisi canonical (searchAreaTopology.buildCanonicalOverallSearchArea)
 * — bila disediakan, gap/overlap/outside diukur pada frame canonical (shared
 * edge koordinat identik), memberi hasil tanpa sliver konstruksi independen.
 */
/** Polygon sub-area untuk validasi: override kanonik bila ada (pembagian
 *  sub-area worksheet), jika tidak re-derivasi center/dimensi planner. */
export function unitSubAreaPolygon(unit: IamsarMultiUnit): LatLng[] | null {
  if (unit.subAreaPolygon && unit.subAreaPolygon.length >= 3) return [...unit.subAreaPolygon];
  return assetSearchAreaPolygon(unit.plan);
}

export function validateIamsarSubAreas(units: ReadonlyArray<IamsarMultiUnit>, overallPolygon?: ReadonlyArray<LatLng>, zones: ReadonlyArray<IamsarOperationalZone> = [], canonical?: CanonicalSearchAreaGeometry): IamsarGeometryCheck[] {
  const checks: IamsarGeometryCheck[]=[];
  const polygons=units.map((u)=>({unit:u,polygon:unitSubAreaPolygon(u)})).filter((v):v is {unit:IamsarMultiUnit;polygon:LatLng[]}=>Boolean(v.polygon));
  for(const {unit,polygon} of polygons){const check=validateIamsarPolygon(polygon);if(!check.valid)checks.push({id:`invalid-${unit.id}`,status:'WARNING',message:`Polygon ${unit.plan.subAreaId} (${unit.name}) tidak valid: ${check.errors.join('; ')}`,units:[unit.id]});}
  if(polygons.length!==units.filter((u)=>['PS','CS','CSC'].includes(u.plan.code)).length) checks.push({id:'area-input',status:'MISSING',message:'Sebagian sub-area rectangle belum memiliki pusat dan dimensi; geometri tersebut belum dapat dibandingkan.'});
  let assignedWithinOverall=0;
  if(overallPolygon){const overallArea=validateIamsarPolygon(overallPolygon).areaNm2;for(const {unit,polygon} of polygons){const contained=polygon.every((point)=>pointInIamsarPolygon(point,overallPolygon));const areaWithin=convexOverlapAreaNm2(polygon,overallPolygon);assignedWithinOverall+=areaWithin;const ownArea=validateIamsarPolygon(polygon).areaNm2;
    // Luas di luar overall di bawah toleransi sliver = artefak batas geodesi
    // (pojok tepat pada sisi) — BUKAN pelanggaran kontainment nyata.
    if(!contained&&ownArea-areaWithin>containmentSliverToleranceNm2(ownArea))checks.push({id:`containment-${unit.id}`,status:'WARNING',message:`Sub-area ${unit.plan.subAreaId} (${unit.name}) sebagian berada di luar Overall Search Area (${(ownArea-areaWithin).toFixed(2)} NM²); planner review diperlukan.`,areaNm2:Math.max(0,ownArea-areaWithin),units:[unit.id]});}
    if(polygons.length){const pairOverlap=polygons.reduce((sum,a,i)=>sum+polygons.slice(i+1).reduce((s,b)=>s+convexOverlapAreaNm2(a.polygon,b.polygon),0),0);const gapEstimate=Math.max(0,overallArea-assignedWithinOverall+pairOverlap);if(gapEstimate>Math.max(AREA_NUMERIC_EPSILON_NM2,Math.max(AREA_SLIVER_TOLERANCE_NM2,overallArea*0.001)))checks.push({id:'unassigned-area',status:'WARNING',message:`Perkiraan area Overall Search Area yang belum dialokasikan: ${gapEstimate.toFixed(2)} NM². Tidak ada polygon yang dipindah otomatis.`,areaNm2:gapEstimate});}
  }else checks.push({id:'overall-area',status:'MISSING',message:'Overall Search Area polygon belum tersedia; containment dan luas unassigned belum dapat dihitung.'});
  if(canonical&&overallPolygon){
    const measurement=measureSubAreaTopology(
      overallPolygon.reduce((s,p)=>({lat:s.lat+p.lat/overallPolygon.length,lng:s.lng+p.lng/overallPolygon.length}),{lat:0,lng:0}),
      canonical.overallPolygon,
      canonical.subAreas.map((s)=>s.polygon),
    );
    const classificationText=measurement.classification==='EXACT_ADJACENCY'
      ? 'Exact adjacency (shared boundary canonical teridentifikasi)'
      : measurement.classification==='UNASSIGNED_SEARCH_AREA_DETECTED'
        ? 'UNASSIGNED SEARCH AREA DETECTED'
        : measurement.classification==='OVERLAP_DETECTED'
          ? 'Overlap terdeteksi — status INTENTIONAL OVERLAP hanya bila disetujui planner'
          : 'Geometri tidak valid — planner review';
    checks.push({
      id:'canonical-topology',
      status:measurement.classification==='INVALID_GEOMETRY'?'WARNING':(measurement.gapNm2>0||measurement.outsideNm2>0)&&measurement.classification!=='UNASSIGNED_SEARCH_AREA_DETECTED'?'WARNING':'PASS',
      message:`Topologi canonical: gap ${measurement.gapNm2.toFixed(6)} NM², overlap ${measurement.overlapNm2.toFixed(6)} NM², di luar overall ${measurement.outsideNm2.toFixed(6)} NM², union ${measurement.unionNm2.toFixed(6)} NM² dari overall ${measurement.overallAreaNm2.toFixed(6)} NM². ${classificationText}. Shared boundary tercatat: ${canonical.sharedBoundaries.map((sb)=>`${sb.id} (${sb.boundaryLengthNm.toFixed(3)} NM)`).join(', ')||'—'}.`,
      areaNm2:measurement.gapNm2,
    });
  }
  for(let i=0;i<polygons.length;i++)for(let j=i+1;j<polygons.length;j++){
    const a=polygons[i],b=polygons[j]; const overlap=convexOverlapAreaNm2(a.polygon,b.polygon);
    if(overlap>AREA_SLIVER_TOLERANCE_NM2) checks.push({id:`overlap-${a.unit.id}-${b.unit.id}`,status:'WARNING',message:`Overlap terdeteksi antara ${a.unit.plan.subAreaId} (${a.unit.name}) dan ${b.unit.plan.subAreaId} (${b.unit.name}); tentukan apakah direncanakan dan apakah waktunya bersamaan.`,areaNm2:overlap,units:[a.unit.id,b.unit.id]});
  }
  for(const unit of units){const polygon=unitSubAreaPolygon(unit);if(!polygon||!['PS','CS','CSC'].includes(unit.plan.code))continue;const s=unit.finalSnm??(unit.plan.prelimSnm>0?unit.plan.prelimSnm:null);const geometry=computeAssetPatternGeometry(unit.plan,s);if(geometry.result){const escapes=geometry.result.segments.some((segment)=>[segment.from,segment.to,upsDirect(segment.from,bearingDeg(segment.from,segment.to),distanceNm(segment.from,segment.to)/2)].some((point)=>!pointInOrOnIamsarPolygon(point,polygon)));if(escapes)checks.push({id:`pattern-fit-${unit.id}`,status:'WARNING',message:`Search Pattern ${unit.plan.code} SRU ${unit.id} memiliki leg/titik tengah yang keluar dari rectangle assigned area.`,units:[unit.id]});}}
  for(const zone of zones.filter((item)=>item.type==='no-fly')){const restricted=polygons.reduce((sum,item)=>sum+convexOverlapAreaNm2(item.polygon,zone.polygon),0);if(restricted>0)checks.push({id:`restricted-${zone.id}`,status:'WARNING',message:`No Fly Zone ${zone.id} menutupi sekitar ${restricted.toFixed(2)} NM² pada assigned area. Tandai Restricted/Unsearched dan tentukan Search Disposition dengan SMC/OSC; area ini tidak dihitung sebagai searched.`,areaNm2:restricted,units:polygons.filter((item)=>convexOverlapAreaNm2(item.polygon,zone.polygon)>0).map((item)=>item.unit.id)});}
  if(polygons.length>1&&checks.every((c)=>c.status==='PASS')) checks.push({id:'subarea-pairs',status:'PASS',message:'Tidak ditemukan overlap rectangle antar-SRU di atas toleransi sliver 0.05 NM²; gap/coverage overall tetap perlu diperiksa terhadap Overall Search Area.'});
  return checks;
}

export interface IamsarCscMidpointRow { leg:number; aircraftMidpoint:LatLng; vesselPosition:LatLng; separationNm:number; alongTrackDifferenceNm:number; crossTrackDifferenceNm:number; expectedCrossingTimeMinutes:number; aircraftGroundTrackDegT:number; plannedVesselSpeedKts:number; actualVesselSpeedKts:number|null; status:'CSC_THEORETICAL_PASS'|'CSC_MIDPOINT_CROSSING_MISMATCH'; }
export interface IamsarCscCheck { status:'PASS'|'WARNING'|'MISSING'; requiredSpeedKts:number|null; plannedSpeedKts:number|null; speedDifferenceKts:number|null; missing:string[]; warnings:string[]; midpointCrossings:Array<{leg:number; aircraftMidpoint:LatLng; vesselPosition:LatLng; separationNm:number}>; /** Baris lengkap per midpoint (§11.1) — skenario turn sesuai input. */ rows:IamsarCscMidpointRow[]; /** Audit fase awal eksplisit (§10.1). */ initialPhase:CscInitialPhaseAudit|null; /** Skenario ideal tanpa turn (baseline matematis). */ baseline:CscSimulationResult|null; /** Klasifikasi level validasi — tanpa klaim operasional otomatis. */ validationLevel:string; baselineStatus:'THEORETICAL_BASELINE_PASS'|'THEORETICAL_BASELINE_REVIEW_REQUIRED'|'NOT_EVALUATED'; }
export function validateIamsarCsc(input:{aircraft:IamsarMultiUnit|undefined;vessel:IamsarMultiUnit|undefined;finalSnm:number|null;aircraftTasKts:number|null;plannedVesselSpeedKts:number|null;aircraftStartTime:string;vesselStartTime:string;turnTimeMinutes:number;vesselTrackStart:LatLng|null;vesselTrackEnd:LatLng|null}):IamsarCscCheck{
  const missing:string[]=[];const warnings:string[]=[];const aircraft=input.aircraft;const vessel=input.vessel;
  if(!aircraft)missing.push('SRU aircraft');if(!vessel)missing.push('SRU vessel');
  if(aircraft?.plan.code!=='CS')missing.push('pattern aircraft = CS');if(!(input.finalSnm&&input.finalSnm>0))missing.push('Final S dari Effort Allocation baris 10');
  if(!aircraft?.plan.center||!(aircraft.plan.widthNm>0))missing.push('geometri area CS dan panjang leg L');if(!(aircraft && aircraft.plan.callSign))missing.push('identitas aircraft/call sign');if(!(input.aircraftTasKts&&input.aircraftTasKts>0))missing.push('Aircraft TAS (Va) terkonfirmasi');
  if(!input.plannedVesselSpeedKts||input.plannedVesselSpeedKts<=0)missing.push('kecepatan kapal yang direncanakan');if(!input.aircraftStartTime)missing.push('waktu mulai aircraft');if(!input.vesselStartTime)missing.push('waktu mulai vessel');
  if(!input.vesselTrackStart||!input.vesselTrackEnd||!(distanceNm(input.vesselTrackStart,input.vesselTrackEnd)>0))missing.push('titik awal dan akhir track vessel yang berbeda');
  if(!Number.isFinite(input.turnTimeMinutes)||input.turnTimeMinutes<0)missing.push('waktu maneuver/turn antar-leg tidak valid');
  else if(input.turnTimeMinutes===0)warnings.push('Turn time 0 menit hanya baseline teoritis; bukan representasi manuver aktual.');
  let requiredSpeedKts:number|null=null;const planned=input.plannedVesselSpeedKts;
  let geometry=undefined as ReturnType<typeof computeAssetPatternGeometry>|undefined;
  if(aircraft&&input.finalSnm&&aircraft.plan.widthNm>0){const eff=resolveEffectiveTrackSpacing(aircraft.plan,input.finalSnm);geometry=computeAssetPatternGeometry(aircraft.plan,eff.sNm);const leg=geometry.result?.segments.find((s)=>s.legIndex===1)?.distanceNm;if(leg&&input.aircraftTasKts){requiredSpeedKts=cscSurfaceSpeedKts(input.finalSnm,input.aircraftTasKts,leg);}else if(!leg)missing.push('panjang leg CS yang dihasilkan engine');}
  const vesselBearing=input.vesselTrackStart&&input.vesselTrackEnd?bearingDeg(input.vesselTrackStart,input.vesselTrackEnd):null;
  if(vesselBearing!==null&&aircraft&&Math.abs(((vesselBearing-aircraft.plan.orientationDeg+540)%360)-180)>0.01)warnings.push('Track vessel tidak sejajar major-axis bearing yang direncanakan aircraft CS (pemeriksaan numerik 0.01°).');
  if(vesselBearing!==null&&geometry?.result?.segments.some((segment)=>{const d=Math.abs(((bearingDeg(segment.from,segment.to)-vesselBearing+540)%360)-180);return d>45&&Math.abs(d-90)>0.01;}))warnings.push('Ada search leg aircraft yang tidak tegak lurus terhadap track vessel (pemeriksaan numerik 0.01°; bukan toleransi operasional).');
  if(vessel&&aircraft&&vessel.plan.center&&aircraft.plan.center&&distanceNm(vessel.plan.center,aircraft.plan.center)>IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM)warnings.push('Titik referensi track vessel berbeda dari pusat geometri aircraft; periksa keselarasan major axis.');
  if(input.aircraftStartTime!==input.vesselStartTime)warnings.push('Waktu mulai aircraft dan vessel berbeda; midpoint crossing dihitung terhadap selisih waktu yang dicatat, planner perlu memastikan phase start.');
  const speedDifferenceKts=requiredSpeedKts!==null&&planned!==null?planned-requiredSpeedKts:null;
  if(speedDifferenceKts!==null&&Math.abs(speedDifferenceKts)>0.01)warnings.push(`Kecepatan kapal berbeda dari nilai teoritis CSC sebesar ${speedDifferenceKts.toFixed(2)} kt; CSC speed requirement belum terpenuhi.`);
  const midpointCrossings:Array<{leg:number;aircraftMidpoint:LatLng;vesselPosition:LatLng;separationNm:number}>=[];
  let rows:IamsarCscMidpointRow[]=[];let initialPhase:CscInitialPhaseAudit|null=null;let baseline:CscSimulationResult|null=null;
  let validationLevel:string='OPERATIONAL_NOT_VALIDATED';let baselineStatus:IamsarCscCheck['baselineStatus']='NOT_EVALUATED';
  const tas = input.aircraftTasKts;
  if(geometry?.result&&tas&&tas>0&&input.plannedVesselSpeedKts&&input.vesselTrackStart&&input.vesselTrackEnd){
    const parseTime=(value:string)=>{const [h,m]=value.split(':').map(Number);return Number.isFinite(h)&&Number.isFinite(m)?h*60+m:null;};
    const airStart=parseTime(input.aircraftStartTime);const vesselStart=parseTime(input.vesselStartTime);
    const simInput={
      segments:geometry.result.segments,aircraftTasKts:tas,plannedVesselSpeedKts:input.plannedVesselSpeedKts,
      vesselTrackStart:input.vesselTrackStart,vesselTrackEnd:input.vesselTrackEnd,
      aircraftStartMinute:airStart??0,vesselStartMinute:vesselStart??0,
      turnTimeMinutes:Math.max(0,input.turnTimeMinutes),useTurnArcs:false,turnRateDegPerSec:3,
    };
    // Baseline matematis (ideal, tanpa turn) — terpisah dari skenario operasional (§10/§11).
    baseline=simulateIamsarCscMidpoints({...simInput,turnTimeMinutes:0});
    baselineStatus=baseline.validationLevel==='THEORETICAL_BASELINE_PASS'?'THEORETICAL_BASELINE_PASS':'THEORETICAL_BASELINE_REVIEW_REQUIRED';
    // Skenario sesuai input planner (turn time abstrak; tanpa arc — data trajectory tidak tersedia).
    const scenario=simulateIamsarCscMidpoints(simInput);
    rows=scenario.rows;initialPhase=scenario.initialPhase;validationLevel=scenario.validationLevel;
    scenario.warnings.forEach((w)=>warnings.push(w));
    midpointCrossings.push(...rows.map((r)=>({leg:r.leg,aircraftMidpoint:r.aircraftMidpoint,vesselPosition:r.vesselPosition,separationNm:r.separationNm})));
    if(!rows.length)warnings.push('Tidak ada search leg aircraft yang tegak lurus terhadap track vessel; midpoint tidak dapat disimulasikan.');
    if(midpointCrossings.some((point)=>point.separationNm>CSC_COMPARISON_GATE_NM))warnings.push('CSC MIDPOINT CROSSING MISMATCH · lihat selisih posisi per leg; ambang hanya pembulatan koordinat, bukan toleransi operasi. Tidak ada timing/geometri yang dikoreksi otomatis.');
    if(!baseline.rows.some((r)=>r.status==='CSC_THEORETICAL_PASS')&&baseline.rows.length)warnings.push('Baseline teoritis ideal tidak seluruhnya lolos — periksa fase awal, geometri leg/connector, dan model geodesik (THEORETICAL_BASELINE_REVIEW_REQUIRED).');
    warnings.push('Model CSC tetap teoritis (tanpa arc trajectory, angin, ground speed, dan maneuver kapal) — status operasional: OPERATIONAL_VALIDATION_PENDING.');
  }
  if(!midpointCrossings.length)missing.push('data lengkap untuk simulasi midpoint crossing (waktu, TAS, speed, vessel track, dan geometry CS)');
  return{status:missing.length?'MISSING':warnings.length?'WARNING':'PASS',requiredSpeedKts,plannedSpeedKts:planned,speedDifferenceKts,missing,warnings,midpointCrossings,rows,initialPhase,baseline,validationLevel,baselineStatus};
}

export interface IamsarMultiUnit { id: string; name: string; type: string; searchSpeedKts?: number; finalSnm?: number | null; plan: IamsarAssetPatternPlan;
  /** Polygon sub-area kanonik (dari pembagian sub-area worksheet — strip berbagi
   *  koordinat batas dengan overall). Bila disertakan, validasi geometri
   *  memakai polygon ini alih-alih re-derivasi dari center/dimensi (menghapus
   *  sliver geodesi konstruksi mandiri). Dihitung runtime — tidak dipersist. */
  subAreaPolygon?: ReadonlyArray<LatLng> | null }

/** Warnings are actionable planner prompts; no configuration is silently corrected. */
export function validateIamsarMultiUnit(group: IamsarOperationGroup, units: ReadonlyArray<IamsarMultiUnit>): string[] {
  if (group.mode !== 'multi') return [];
  const warnings: string[] = [];
  if (units.length < 2) warnings.push('Mode multi-unit memerlukan sedikitnya dua SRU yang terdaftar.');
  if (!group.operationId.trim()) warnings.push('Isi Operation ID agar rencana lintas worksheet memiliki identitas bersama.');
  const aircraft = units.filter((u) => u.type === 'fixed-wing-aircraft' || u.type === 'helicopter');
  const vessels = units.filter((u) => !['fixed-wing-aircraft','helicopter'].includes(u.type));
  if (aircraft.length > 1 && !group.aco.trim()) warnings.push('Beberapa aircraft beroperasi: SMC perlu memutuskan penunjukan ACO dan mengisi identitasnya bila ditunjuk.');
  if (group.method === 'flow') {
    if (aircraft.length < 2) warnings.push('Flow Method memerlukan aircraft pada adjacent search areas.');
    const ps = aircraft.filter((u) => u.plan.code === 'PS');
    if (ps.length !== aircraft.length) warnings.push('Flow Method standar di sini hanya ditandai siap jika setiap aircraft memakai PS; periksa penugasan pola.');
    if (new Set(ps.map((u) => u.plan.orientationDeg)).size > 1) warnings.push('Bearing/orientasi PS berbeda; verifikasi alignment legs sebelum menyetujui Flow Method.');
    if (new Set(ps.map((u) => u.plan.subAreaId.trim().toLowerCase())).size !== ps.length) warnings.push('Sub-area aircraft belum unik; Flow Method memerlukan area adjacent yang ditetapkan terpisah.');
    if (new Set(ps.map((u) => u.plan.searchSequence)).size !== ps.length) warnings.push('Urutan Search Sequence aircraft belum unik.');
    const ordered=[...ps].sort((a,b)=>a.plan.searchSequence-b.plan.searchSequence);
    for(let i=0;i<ordered.length-1;i++){
      const a=assetSearchAreaPolygon(ordered[i].plan),b=assetSearchAreaPolygon(ordered[i+1].plan);
      if(!a||!b)warnings.push(`Geometri ${ordered[i].plan.subAreaId}/${ordered[i+1].plan.subAreaId} belum lengkap untuk adjacency check.`);
      else if(sharedBoundaryLengthNm(a,b)===0)warnings.push(`Tidak ditemukan shared boundary antar ${ordered[i].plan.subAreaId} dan ${ordered[i+1].plan.subAreaId}; periksa gap/topologi koordinat.`);
    }
    if (ps.some((u) => !u.plan.commenceTime)) warnings.push('Isi waktu mulai pencarian tiap aircraft untuk memeriksa urutan dan pemisahan waktu.');
    if (ps.some((u) => u.plan.searchSequence < 1)) warnings.push('Tetapkan urutan Flow Method secara eksplisit; aircraft pertama tiba mendapat area terjauh searah creep setelah planner memeriksa peta.');
    warnings.push('Periksa pada peta bahwa sub-area benar-benar adjacent tanpa gap/overlap, CSP terpisah, arah creep sama, dan urutan aircraft pertama sesuai IAMSAR 7.5.5. Pemeriksaan otomatis belum menyertifikasi topologi area.');
    const altitudes = ps.map((u) => u.plan.searchAltitudeM).filter((v) => v > 0);
    if (altitudes.length !== ps.length) warnings.push('Altitude belum lengkap pada semua aircraft; tetapkan common reference dan nilai oleh planner/ACO.');
    else if (altitudes.some((v, i) => altitudes.some((w, j) => j > i && Math.abs(v - w) < 150))) warnings.push('Altitude aircraft adjacent berjarak kurang dari 150 m; periksa acuan dan separation menurut IAMSAR 5.10.11.');
  }
  if (group.method === 'csc') {
    if (aircraft.length !== 1 || vessels.length !== 1) warnings.push('CSC memerlukan satu aircraft dan satu surface vessel.');
    if (aircraft[0]?.plan.code !== 'CS') warnings.push('Aircraft pada CSC harus memakai Creeping Line (CS); geometri code lain tidak memenuhi konfigurasi ini.');
    if (!vessels[0]) warnings.push('Pilih satu vessel pendamping pada worksheet Alokasi Aset Laut.');
    warnings.push('CSC belum dapat dinyatakan feasible oleh pemeriksaan ini: planner harus memastikan vessel mengikuti major axis searah creep, legs aircraft tegak lurus, waypoint tersinkron, dan kecepatan memenuhi Vs=(S×Va)/(L+S).');
  }
  if (group.method === 'independent-sector') {
    if (aircraft.length !== 1 || vessels.length !== 1) warnings.push('Independent Sector Search dibatasi satu aircraft dan satu vessel.');
    if (units.some((u) => u.plan.code !== 'VS')) warnings.push('Setiap unit pada konfigurasi ini harus memiliki Sector Search (VS) sendiri.');
    if (units.length === 2 && (!units[0].plan.center || !units[1].plan.center)) warnings.push('Datum pusat untuk kedua sector harus diisi.');
    else if (units.length === 2 && units[0].plan.center && units[1].plan.center && (units[0].plan.center.lat !== units[1].plan.center.lat || units[0].plan.center.lng !== units[1].plan.center.lng)) warnings.push('Kedua sector tidak memakai datum pusat yang sama.');
  }
  if (group.method === 'electronic-visual') {
    if (!units.some((u) => u.plan.searchRole === 'electronic') || !units.some((u) => u.plan.searchRole === 'visual')) warnings.push('Tandai fasilitas electronic dan visual secara terpisah; sensor, ketinggian, area, dan coverage tidak disamakan.');
  }
  if (units.some((u) => u.plan.code === 'OS' && (!u.plan.cspOverride || !u.plan.exitOverride))) warnings.push('Contour Search (OS) tetap fail-closed: isi CSP dan Exit melalui Planner Override; geometri otomatis tidak tersedia.');
  if (group.method === 'surface-parallel' && vessels.some((u) => !u.plan.tlStart || !u.plan.tlEnd)) warnings.push('Tentukan start dan end track untuk setiap kapal; jalur ditetapkan planner, bukan pola universal.');
  if (units.some((u) => !u.plan.callSign.trim())) warnings.push('Lengkapi call sign tiap SRU untuk briefing dan identifikasi peta.');
  return warnings;
}

// ---------------------------------------------------------------------------
// VALIDASI KESIAPAN OPERASI (master prompt §10) — Draft / Needs Planner Review
// / Confirmed by Planner. Status "Confirmed" bukan izin atau clearance
// penerbangan. Setiap item memberi tahu: apa masalahnya, SRU terdampak,
// modul sumber perbaikan, dan data yang perlu dilengkapi — bukan pesan umum.
// ---------------------------------------------------------------------------

export interface IamsarReadinessItem {
  id: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  sruIds: string[];
  /** Modul tempat perbaikan dilakukan. */
  sourceModule: string;
  fixHint: string;
}

export interface IamsarReadinessContext {
  /** Identitas dari sumber kebenarannya (worksheet Identity: id.caseNumber dst). */
  identity: { caseId: string; datumId: string; searchPlanId: string };
  overallAreaReady: boolean;
  /**
   * KOREKSI TERARAH §4 (aditif): polygon Overall Search Area untuk validasi
   * rute LineString penuh — null = area belum tersedia (rute → Not Evaluated).
   */
  overallPolygon?: ReadonlyArray<LatLng> | null;
  /** Hasil validateIamsarSubAreas (geometri + topologi). */
  geometryErrors: string[];
  /** Temuan engine deconfliction terkait altitude. */
  altitudeIssues: string[];
  deconflictionRequired: boolean;
  deconflictionStale: boolean;
  zoneWarnings: string[];
}

export interface IamsarOperationReadiness {
  /** true = planner BOLEH mengonfirmasi (masih bukan clearance penerbangan). */
  canConfirm: boolean;
  computedStatus: IamsarOperationStatus;
  items: IamsarReadinessItem[];
}

/** Evaluasi kesiapan penerbitan Search Action Plan (master prompt §10). */
export function evaluateIamsarOperationReadiness(group: IamsarOperationGroup, units: ReadonlyArray<IamsarMultiUnit>, context: IamsarReadinessContext): IamsarOperationReadiness {
  const items: IamsarReadinessItem[] = [];
  const push = (id: string, severity: IamsarReadinessItem['severity'], message: string, sourceModule: string, fixHint: string, sruIds: string[] = []) => items.push({ id, severity, message, sruIds, sourceModule, fixHint });
  const searchUnits = units.filter((u) => group.sruRoles[u.id] === 'search-unit' || (!group.sruRoles[u.id] && u.plan.code));
  const aircraft = units.filter((u) => u.type === 'fixed-wing-aircraft' || u.type === 'helicopter');

  if (!context.identity.caseId.trim()) push('case-id', 'error', 'Case ID belum tersedia.', 'Worksheet Identity', 'Isi Case Number pada worksheet Identity (sumber: id.caseNumber).');
  if (!context.identity.datumId.trim()) push('datum-id', 'error', 'Datum ID belum tersedia.', 'Worksheet Datum', 'Lengkapi Datum Number pada worksheet Identity/Datum (sumber: id.datumNumber).');
  if (!context.identity.searchPlanId.trim()) push('search-plan-id', 'error', 'Search Plan ID belum tersedia.', 'Worksheet Identity', 'Lengkapi Search Plan pada worksheet Identity (sumber: id.searchPlan).');
  if (!context.overallAreaReady) push('overall-area', 'error', 'Overall Search Area belum tersedia — geometri operasi belum dapat divalidasi.', 'Worksheet EA / Zta', 'Hitung area pencarian pada worksheet Effort Allocation hingga kotak area muncul di peta.');

  const unassignedSearchUnits = searchUnits.filter((u) => !u.plan.subAreaId || u.plan.subAreaId === '-');
  if (searchUnits.length && unassignedSearchUnits.length) {
    push('subarea-assignment', 'error', `Search Unit belum mendapat Search Sub-area: ${unassignedSearchUnits.map((u) => u.plan.callSign || u.name).join(', ')}.`, 'Worksheet Alokasi Aset', 'Pilih assigned sub-area untuk setiap lembar SRU Search Unit (status "Unassigned" tidak boleh lolos ke Search Action Plan).', unassignedSearchUnits.map((u) => u.id));
  }
  const subAreaOwners = new Map<string, string[]>();
  for (const u of searchUnits) {
    const key = u.plan.subAreaId.trim().toLowerCase();
    if (!key || key === '-') continue;
    subAreaOwners.set(key, [...(subAreaOwners.get(key) ?? []), u.id]);
  }
  const conflicted = [...subAreaOwners.entries()].filter(([, owners]) => owners.length > 1);
  if (conflicted.length) push('assignment-conflict', 'error', `Konflik penugasan: satu Search Sub-area ditujukan ke lebih dari satu SRU — ${conflicted.map(([area, owners]) => `${area} (${owners.join(', ')})`).join('; ')}.`, 'Worksheet Alokasi Aset', 'Perbaiki penugasan sub-area agar setiap Search Unit memiliki area sendiri (atau tandai overlap sengaja melalui planner review).', conflicted.flatMap(([, owners]) => owners));
  const missingPattern = searchUnits.filter((u) => !u.plan.code);
  if (searchUnits.length && missingPattern.length) push('pattern-missing', 'error', `Search Pattern belum dipilih untuk: ${missingPattern.map((u) => u.plan.callSign || u.name).join(', ')}.`, 'Worksheet Search Pattern', 'Pilih pola pencarian per lembar SRU pada worksheet Search Pattern.', missingPattern.map((u) => u.id));
  const osMissingCsp = units.filter((u) => u.plan.code === 'OS' && (!u.plan.cspOverride || !u.plan.exitOverride));
  if (osMissingCsp.length) push('os-csp', 'error', `Contour Search (OS) fail-closed: CSP/Exit belum diisi Planner Override untuk ${osMissingCsp.map((u) => u.plan.callSign || u.name).join(', ')}.`, 'Worksheet Search Pattern', 'Isi CSP dan Exit melalui Planner Override pada worksheet Search Pattern.', osMissingCsp.map((u) => u.id));
  for (const item of context.geometryErrors) push(`geometry-${items.length}`, 'warning', item, 'Worksheet Search Pattern', 'Perbaiki geometri sub-area pada worksheet sumber.');
  const aircraftMissingAltitude = aircraft.filter((u) => !(u.plan.searchAltitudeM > 0));
  if (aircraft.length && aircraftMissingAltitude.length) push('altitude-missing', 'error', `Assigned Altitude belum tersedia untuk aircraft: ${aircraftMissingAltitude.map((u) => u.plan.callSign || u.name).join(', ')}.`, 'Worksheet Alokasi Aset (SRU Assignment)', 'Tetapkan ketinggian pencarian pada lembar SRU terkait — tanpa default otomatis.', aircraftMissingAltitude.map((u) => u.id));
    if (aircraft.length >= 2) {
      if (!group.altitudeReference.trim()) push('altitude-reference', 'error', 'Common Altitude Reference belum dipilih planner.', 'Multi-Unit Planner (Bagian C)', 'Pilih referensi altitude bersama pada Bagian C — semua aircraft wajib memakai referensi yang sama.');
      context.altitudeIssues.forEach((issue, index) => push(`altitude-${index}`, issue.includes('INSUFFICIENT') || issue.includes('belum lengkap') || issue.includes('belum dapat divalidasi') ? 'error' : 'warning', issue, 'Worksheet Alokasi Aset / Multi-Unit Planner (Bagian C)', 'Sesuaikan altitude melalui keputusan planner/ACO — sistem tidak mengubah altitude otomatis.'));
      // KOREKSI TERARAH §6: keputusan ACO eksplisit — field kosong TIDAK berarti
      // ACO tidak diperlukan; status mencerminkan keputusan operasional.
      const acoDecision = group.acoDecision;
      if (!acoDecision) {
        push('aco-review', 'warning', `Keputusan ACO belum dinilai (Pending Assessment) — ${aircraft.length} aircraft beroperasi; field ACO kosong tidak berarti ACO tidak diperlukan (IAMSAR §5.10.11).`, 'Multi-Unit Planner (Bagian A)', 'Lakukan penilaian kebutuhan ACO pada Bagian A: sistem mendeteksi kebutuhan dari kedekatan aircraft, lalu SMC menunjuk ACO atau mencatat keputusan tidak menunjuk beserta alasannya.');
      } else if (acoDecision.status === 'required') {
        push('aco-review', 'warning', 'ACO REQUIRED oleh deteksi sistem: beberapa aircraft beroperasi berdekatan (IAMSAR §5.10.11) — keputusan belum ditindaklanjuti.', 'Multi-Unit Planner (Bagian A)', 'Tunjuk ACO (nama + saluran komunikasi utama) atau catat keputusan SMC tidak menunjuk beserta alasan; keputusan tidak menunjuk saat proximity terdeteksi menjadi Needs SMC Review.');
      } else if (acoDecision.status === 'not-appointed') {
        if (acoDecision.needsSmcReview) {
          push('aco-review', 'error', 'ACO TIDAK ditunjuk padahal sistem mendeteksi aircraft beroperasi berdekatan — keputusan ini memerlukan NEEDS SMC REVIEW dan konfigurasi tidak dianggap siap diterapkan.', 'Multi-Unit Planner (Bagian A) / SMC', 'SMC meninjau ulang: tunjuk ACO atau sahkan keputusan dengan dasar pertimbangan + pengaturan keselamatan alternatif yang eksplisit.');
        }
        if (!evaluateAcoDecisionCompleteness(acoDecision).complete) {
          push('aco-decision-incomplete', 'error', `Keputusan ACO Not Appointed belum lengkap: ${evaluateAcoDecisionCompleteness(acoDecision).missing.join(' ')}`, 'Multi-Unit Planner (Bagian A)', 'Lengkapi alasan, dasar pertimbangan, pihak pengambil keputusan, dan waktu keputusan pada Bagian A.');
        }
      } else if (acoDecision.status === 'appointed') {
        if (!evaluateAcoDecisionCompleteness(acoDecision).complete) {
          push('aco-decision-incomplete', 'error', `Penunjukan ACO belum lengkap: ${evaluateAcoDecisionCompleteness(acoDecision).missing.join(' ')}`, 'Multi-Unit Planner (Bagian A)', 'Lengkapi identitas ACO dan Primary Communication Channel pada Bagian A.');
        }
        if (!group.aco.trim() && acoDecision.appointed.name.trim()) push('aco-field-sync', 'info', 'Field ACO pada struktur komando belum mengikuti nama ACO yang ditunjuk — sinkronkan identitas.', 'Multi-Unit Planner (Bagian A)', 'Isi field ACO sama dengan nama ACO yang ditunjuk (sinkronisasi manual, tanpa perubahan otomatis).');
      }
    }
  if (group.mode === 'multi') {
    if (!group.smc.trim()) push('smc', 'error', 'SMC belum tercatat — struktur koordinasi belum lengkap.', 'Multi-Unit Planner (Bagian A)', 'Pilih personel SMC yang valid.');
    if (!group.osc.trim()) push('osc', 'warning', 'OSC belum ditunjuk — koordinasi on-scene perlu penunjukan oleh SMC (IAMSAR §1.2.4).', 'Multi-Unit Planner (Bagian A)', 'Tunjuk OSC; bila OSC berasal dari SRU, pilih SRU asalnya.');
    if (!group.primaryChannel.trim()) push('primary-channel', 'error', 'Primary Communication Channel belum tersedia.', 'Multi-Unit Planner (Bagian A)', 'Isi kanal komunikasi utama — jangan mengarang kanal; gunakan kanal yang benar-benar dialokasikan.');
    if (group.deconfliction && context.deconflictionStale) push('deconfliction-stale', 'error', 'Configuration Outdated — Recalculation Required: data sumber konfigurasi deconfliction telah berubah.', 'Multi-Unit Planner (Bagian D)', 'Hitung ulang opsi deconfliction, lalu pilih dan konfirmasi ulang.');
    if (context.deconflictionRequired && !group.deconfliction) push('deconfliction-missing', 'error', `Metode Aircraft Deconfliction belum dipilih padahal ${aircraft.length} aircraft memerlukan pengaturan pemisahan.`, 'Multi-Unit Planner (Bagian D)', 'Bandingkan empat opsi terhitung, pilih satu metode utama, lalu konfirmasi.');
    context.zoneWarnings.forEach((warning, index) => push(`zone-${index}`, 'error', warning, 'Multi-Unit Planner (Bagian D)', 'Perbaiki geometri/prosedur zona pada Bagian D sebelum konfirmasi.'));
    for (const unit of units) {
      if (group.sruRoles[unit.id] !== 'surface-support-evacuation') continue;
      const route = group.evacuationRoutes[unit.id];
      const callSign = unit.plan.callSign || unit.name;
      if (!route) {
        push(`evacuation-route-${unit.id}`, 'warning', `SRU ${callSign} ber-role Surface Support / Evacuation namun belum memiliki rute pendukung — kapal evakuasi tidak mengikuti pola pencarian pesawat dan memerlukan rute tersendiri.`, 'Multi-Unit Planner (Bagian B)', 'Usulkan rute pada Bagian B, tinjau pada peta (keselamatan navigasi, batas area), lalu konfirmasi geometrinya.', [unit.id]);
        continue;
      }
      // KOREKSI TERARAH §4.2: validasi LineString PENUH (bukan midpoint) per
      // jenis rute — seluruh segmen, titik belok, dan potongan keluar area.
      // Referensi: Overall Search Area + area operasi kapal yang ditentukan
      // (assigned pattern area — §4.3B).
      const kind: IamsarRouteKind = route.kind ?? 'evacuation';
      const operationArea = assetSearchAreaPolygon(unit.plan);
      const validation = validateIamsarRoute(route.points, kind, [
        { id: 'overall', label: 'Overall Search Area', polygon: context.overallPolygon ?? null },
        { id: 'operation', label: 'Area operasi kapal (assigned pattern)', polygon: operationArea },
      ]);
      if (validation.status === 'invalid-geometry') {
        push(`route-geometry-${unit.id}`, 'error', `Rute ${IAMSAR_ROUTE_KIND_LABELS[kind]} SRU ${callSign} invalid: ${validation.geometryErrors.join('; ')}`, 'Multi-Unit Planner (Bagian B)', 'Perbaiki titik rute pada peta Bagian E (koordinat lengkap, tidak ada segmen nol panjang).', [unit.id]);
      } else if (validation.status === 'needs-planner-review') {
        const portions = validation.outsidePortions.map((p) => `${p.classification === 'endpoint-exception' ? 'endpoint-exception' : 'segmen'} keluar ${p.areaLabel} ${p.lengthNm.toFixed(2)} NM${p.exitBoundary ? ` (keluar di ${p.exitBoundary.lat.toFixed(4)}, ${p.exitBoundary.lng.toFixed(4)})` : ''}`).join('; ');
        push(`route-outside-${unit.id}`, 'warning', `Rute SRU ${callSign} (${IAMSAR_ROUTE_KIND_LABELS[kind]}) Needs Planner Review: ${portions}. Keselamatan navigasi tetap diperiksa planner.`, 'Multi-Unit Planner (Bagian B)', 'Tinjau segmen keluar pada peta Bagian E; perbaiki rute atau nyatakan endpoint-exception sebagai bagian evakuasi/transit yang direncanakan, lalu konfirmasi.', [unit.id]);
      } else if (validation.status === 'not-evaluated') {
        push(`route-ref-${unit.id}`, 'info', `Rute SRU ${callSign}: ${validation.reasons.join(' ')}`, 'Multi-Unit Planner (Bagian B)', 'Hitung Overall Search Area pada worksheet EA agar rute dapat dievaluasi terhadap batas area.', [unit.id]);
      }
      if (!route.confirmed) push(`evacuation-route-confirm-${unit.id}`, 'warning', `Rute SRU ${callSign} belum dikonfirmasi planner.`, 'Multi-Unit Planner (Bagian B)', 'Tinjau rute pada peta (keselamatan navigasi, batas area) lalu konfirmasi geometrinya.', [unit.id]);
    }
  }
  const errors = items.filter((item) => item.severity === 'error');
  const canConfirm = errors.length === 0;
  // "Keputusan" = ada isian planner riil (bukan sekadar mode multi).
  const hasAnyDecision = Boolean(group.smc || group.osc || group.deconfliction || group.primaryChannel || Object.keys(group.sruRoles).length || group.acoDecision);
  // Status mengikuti keputusan planner yang tersimpan; error menurunkannya
  // (Confirmed tidak boleh bertahan atas data yang bermasalah). Warning tidak
  // memblokir konfirmasi — keputusan akhir tetap pada planner.
  const computedStatus: IamsarOperationStatus = !hasAnyDecision
    ? 'draft'
    : !canConfirm
      ? (group.operationStatus === 'confirmed-by-planner' ? 'needs-planner-review' : hasAnyDecision ? 'needs-planner-review' : 'draft')
      : group.operationStatus === 'confirmed-by-planner'
        ? 'confirmed-by-planner'
        : group.operationStatus === 'draft' && !group.smc && !group.deconfliction
          ? 'draft'
          : 'needs-planner-review';
  return { canConfirm, computedStatus, items };
}
