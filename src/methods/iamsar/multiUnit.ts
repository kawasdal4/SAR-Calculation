/** Coordination checks for the IAMSAR multi-unit planning layer.
 * Planner choices are recorded as inputs; checks warn and never auto-assign.
 */
import type { IamsarAssetPatternPlan } from './assetPattern';

export type IamsarOperationMode = 'single' | 'multi';
export type IamsarCoordinationMethod = 'visual' | 'flow' | 'csc' | 'independent-sector' | 'surface-parallel' | 'electronic-visual';

export interface IamsarOperationGroup {
  operationId: string;
  caseId: string;
  datumId: string;
  searchPlanId: string;
  mode: IamsarOperationMode;
  method: IamsarCoordinationMethod;
  smc: string;
  osc: string;
  aco: string;
  coordinationFrequency: string;
  altitudeReference: string;
}

export const IAMSAR_OPERATION_GROUP_KEY = 'sar.iamsar.operationGroup.v1';

export const EMPTY_IAMSAR_OPERATION_GROUP: IamsarOperationGroup = {
  operationId: '', caseId: '', datumId: '', searchPlanId: '', mode: 'single',
  method: 'visual', smc: '', osc: '', aco: '', coordinationFrequency: '', altitudeReference: 'MSL',
};

export function sanitizeIamsarOperationGroup(value: unknown): IamsarOperationGroup {
  if (!value || typeof value !== 'object') return EMPTY_IAMSAR_OPERATION_GROUP;
  const v = value as Partial<IamsarOperationGroup>;
  const method: IamsarCoordinationMethod = ['visual','flow','csc','independent-sector','surface-parallel','electronic-visual'].includes(v.method ?? '')
    ? v.method as IamsarCoordinationMethod : 'visual';
  return {
    operationId: v.operationId ?? '', caseId: v.caseId ?? '', datumId: v.datumId ?? '', searchPlanId: v.searchPlanId ?? '',
    mode: v.mode === 'multi' ? 'multi' : 'single', method,
    smc: v.smc ?? '', osc: v.osc ?? '', aco: v.aco ?? '', coordinationFrequency: v.coordinationFrequency ?? '',
    altitudeReference: v.altitudeReference ?? 'MSL',
  };
}

export interface IamsarMultiUnit { id: string; name: string; type: string; plan: IamsarAssetPatternPlan }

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
