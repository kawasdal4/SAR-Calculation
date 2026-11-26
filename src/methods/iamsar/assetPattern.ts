/**
 * SEARCH PATTERN & TRANSIT ROUTE PLANNING — ALOKASI ASET SRU PROFIL IAMSAR
 * (Air Asset Allocation & Sea Asset Allocation).
 *
 * Tujuan (master prompt):
 *  - Transit Go dihitung dari Departure Point → CSP, Transit Back dari
 *    Exit Point → Return Destination. CSP/Exit Point BUKAN dipaksakan sama
 *    dengan datum/pusat area/pangkalan — keduanya berasal dari geometri
 *    search pattern yang dipilih (waypoint pertama & terakhir).
 *  - Track Spacing dibedakan: PRELIMINARY (keputusan planner, untuk transit
 *    awal sebelum Effort Allocation tersedia) vs FINAL = Nearest Assignable
 *    Track Spacing (S) baris 10 worksheet Effort Allocation (kolom `ea.cN.s`).
 *    So baris 9 TIDAK pernah dipakai sebagai S final.
 *  - Satu geometry engine untuk seluruh aplikasi: `patternsN.ts`
 *    (IAMSAR Vol II 2022 §5.5/§5.6 — katalog & geometri yang sama dengan tab
 *    Pola & Plotting dan Search Action Plan). Tidak ada generator duplikat.
 *
 * Ketentuan geometri per kode (sumber engine):
 *  - PS (§5.5.9, Fig 5-6): CSP ½S di dalam dua sisi sudut rectangle; kaki
 *    sejajar sisi panjang; kaki pertama ½S dari sisi terdekat; antar-leg S.
 *  - CS (§5.5.11): sama PS tetapi kaki sejajar sisi PENDEK.
 *  - CSC (§5.5.12-5.5.13): CS terkoordinasi; kecepatan kapal permukaan
 *    Vs = (S × Va) / (L + S) — fungsi cscSurfaceSpeedKts, HANYA untuk CSC.
 *  - SS (§5.5.4, Fig 5-2): CSP = datum (center pola); kaki 1S,1S,2S,2S,…
 *  - VS (§5.5.1-5.5.3, Fig 5-1): sector pada datum; radius/heading/jumlah
 *    leg = parameter sector; TIDAK memakai track spacing.
 *  - TSR/TSN (§5.5.6, Fig 5-4/5-5): kaki ½S / S di sisi jalur (side = putusan
 *    planner); S dipakai sebagai offset jalur.
 *  - OS (§5.5.14-5.5.16): kontur gunung/lembah — TIDAK geometrik di engine
 *    (katalog geometric:false) → CSP/Exit Point wajib diisi planner
 *    (Planner Override) — fail-closed, tanpa koordinat rekaan.
 *
 * Status chain & iterasi terbatas (circular dependency OSE↔Zta↔EA↔S):
 *  - Setiap perubahan nilai efektif (S, CSP, Exit, transit, OSE) dicatat
 *    sebagai SATU iterasi berstempel waktu (history dibatasi).
 *  - Jumlah pergantian S > maxIterations dan nilai masih berubah → status
 *    `Planner Review Required` (hasil TIDAK dikunci otomatis).
 *  - Konfirmasi planner → `Confirmed Final Plan`.
 *
 * MURNI (tanpa React/store) — persist & wiring UI di
 * lib/sar/iamsarAssetAllocStore.ts dan worksheet alokasi aset.
 */

import { type LatLng } from '@/lib/sar/sarCalculations';
import {
  buildIamsarSearchPattern,
  buildTrackLineReturn,
  buildTrackLineNonReturn,
  getIamsarPatternInfo,
  IAMSAR_PATTERN_EDITION,
  IAMSAR_SEARCH_PATTERNS,
  type IamsarPatternCode,
  type IamsarPatternResult,
} from './patternsN';

/** Kode pola pada panel alokasi aset (= katalog patternsN, tidak ada daftar baru). */
export type IamsarAssetPatternCode = IamsarPatternCode;

/** Kode yang geometrinya memakai track spacing sebagai parameter utama. */
const S_CODES: ReadonlyArray<IamsarAssetPatternCode> = ['PS', 'CS', 'CSC', 'SS', 'TSR', 'TSN'];

/** Pattern memakai S? (VS sector pakai radius; OS kontur non-geometrik.) */
export function patternNeedsTrackSpacing(code: IamsarAssetPatternCode | ''): boolean {
  return code !== '' && S_CODES.includes(code);
}

/** Status chain perhitungan (8 keadaan master prompt §11). */
export type IamsarAssetChainStatus =
  | 'initial-estimate'
  | 'preliminary-transit'
  | 'ea-pending'
  | 'final-s-applied'
  | 'recalc-required'
  | 'stable-awaiting-confirm'
  | 'planner-review'
  | 'confirmed';

export const IAMSAR_ASSET_CHAIN_STATUS_LABELS: Record<IamsarAssetChainStatus, string> = {
  'initial-estimate': 'Initial Estimate',
  'preliminary-transit': 'Preliminary Transit Calculation',
  'ea-pending': 'Effort Allocation Pending',
  'final-s-applied': 'Final Track Spacing Applied',
  'recalc-required': 'Recalculation Required',
  'stable-awaiting-confirm': 'Stable — Awaiting Planner Confirmation',
  'planner-review': 'Planner Review Required',
  confirmed: 'Confirmed Final Plan',
};

/** Override titik oleh planner — koordinat geometri asli tetap tersimpan. */
export interface IamsarAssetPointOverride {
  pos: LatLng;
  reason: string;
  /** S efektif saat override dibuat — deteksi override tidak sesuai geometri baru. */
  ackSnm: number;
  setAt: string;
}

/** Satu iterasi kalkulasi rantai (berstempel waktu — riwayat perubahan). */
export interface IamsarAssetChainIteration {
  n: number;
  at: string;
  /** S efektif yang dipakai geometri iterasi ini. */
  sNm: number | null;
  sSource: 'preliminary' | 'ea-final';
  csp: LatLng | null;
  exit: LatLng | null;
  transitGoNm: number | null;
  transitBackNm: number | null;
  oseMinutes: number | null;
  /** Pemicu iterasi: 'preliminary' | 'ea-final' | 'planner-override' | 'parameter'. */
  trigger: string;
}

/** Rencana Search Pattern & Transit Route SATU SRU (1 worksheet = 1 SRU). */
export interface IamsarAssetPatternPlan {
  /** Pemilik rencana = SruAssetInput.id (Asset ID stabil). */
  assetId: string;
  /** Search Sub-area Designation (teks lembar; '-' = belum ditugaskan). */
  subAreaId: string;
  /** Kolom EA (Search Facility) 1..5 — sumber S final baris 10; 0 = belum tertaut. */
  eaColumn: number;
  /** Search Pattern — '' = belum dipilih planner. */
  code: IamsarAssetPatternCode | '';
  /** Preliminary / Requested Track Spacing (NM) — 0 = belum ada (tanpa nilai standar otomatis). */
  prelimSnm: number;
  /** Sumber S preliminary (rencana operasi/tasking/planner) — teks bebas. */
  prelimSource: string;
  /* --- Parameter geometri (hanya yang relevan dipakai per kode) --- */
  /** Search Direction / Orientation (°T) — juga heading leg pertama SS/VS. */
  orientationDeg: number;
  /** Dimensi area: PS/CSC sisi panjang; CS sisi panjang (sumbu creep); SS sisi persegi. */
  lengthNm: number;
  /** Dimensi lebar rectangle (PS/CS/CSC). */
  widthNm: number;
  /** Pusat search area rectangle (PS/CS/CSC) / datum (SS/VS). */
  center: LatLng | null;
  turnDirection: 'right' | 'left' | '';
  sectorAngleDeg: number;
  sectorLegLengthNm: number;
  sectorLegCount: number;
  /** Track line (TSR/TSN): jalur pesawat/kapal hilang + sisi offset. */
  tlStart: LatLng | null;
  tlEnd: LatLng | null;
  tlSide: 'right' | 'left' | '';
  /* --- Rute transit --- */
  /** Departure Point (pangkalan/pelabuhan/lokasi keberangkatan); null → posisi pangkalan lembar. */
  departureName: string;
  departurePos: LatLng | null;
  /** Return Destination (bisa berbeda dari departure: alternate airfield dll.); null → pangkalan. */
  returnName: string;
  returnPos: LatLng | null;
  /** Transit Speed Go/Back (kt) — 0 → pakai V transit lembar (jangan dicampur V cari). */
  transitSpeedGoKts: number;
  transitSpeedBackKts: number;
  /* --- Override planner (disimpan terpisah dari geometri) --- */
  cspOverride: IamsarAssetPointOverride | null;
  exitOverride: IamsarAssetPointOverride | null;
  /* --- Konfirmasi & iterasi --- */
  confirmed: boolean;
  maxIterations: number;
  history: IamsarAssetChainIteration[];
}

/** Rencana kosong (tanpa nilai rekaan — semua keputusan planner). */
export function emptyAssetPatternPlan(assetId: string): IamsarAssetPatternPlan {
  return {
    assetId,
    subAreaId: '-',
    eaColumn: 0,
    code: '',
    prelimSnm: 0,
    prelimSource: '',
    orientationDeg: 0,
    lengthNm: 0,
    widthNm: 0,
    center: null,
    turnDirection: '',
    sectorAngleDeg: 0,
    sectorLegLengthNm: 0,
    sectorLegCount: 0,
    tlStart: null,
    tlEnd: null,
    tlSide: '',
    departureName: '',
    departurePos: null,
    returnName: '',
    returnPos: null,
    transitSpeedGoKts: 0,
    transitSpeedBackKts: 0,
    cspOverride: null,
    exitOverride: null,
    confirmed: false,
    maxIterations: 5,
    history: [],
  };
}

/** Normalisasi rencana dari persist lama/bercak (backward compatible). */
export function sanitizeAssetPatternPlan(raw: unknown, assetId: string): IamsarAssetPatternPlan {
  const base = emptyAssetPatternPlan(assetId);
  if (!raw || typeof raw !== 'object') return base;
  const p = raw as Partial<IamsarAssetPatternPlan>;
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const pos = (v: unknown): LatLng | null =>
    v && typeof v === 'object'
      && typeof (v as LatLng).lat === 'number' && Number.isFinite((v as LatLng).lat)
      && typeof (v as LatLng).lng === 'number' && Number.isFinite((v as LatLng).lng)
      ? { lat: (v as LatLng).lat, lng: (v as LatLng).lng }
      : null;
  const over = (v: unknown): IamsarAssetPointOverride | null => {
    const o = v as Partial<IamsarAssetPointOverride> | null;
    return o && pos(o.pos) && typeof o.reason === 'string' && o.reason.trim() !== ''
      ? { pos: pos(o.pos)!, reason: o.reason.trim(), ackSnm: num(o.ackSnm), setAt: typeof o.setAt === 'string' ? o.setAt : '' }
      : null;
  };
  return {
    assetId,
    subAreaId: typeof p.subAreaId === 'string' && p.subAreaId.trim() !== '' ? p.subAreaId : '-',
    eaColumn: p.eaColumn !== undefined ? Math.min(5, Math.max(0, Math.round(num(p.eaColumn)))) : 0,
    code: p.code !== undefined && p.code !== '' ? (p.code as IamsarAssetPatternCode) : '',
    prelimSnm: num(p.prelimSnm),
    prelimSource: typeof p.prelimSource === 'string' ? p.prelimSource : '',
    orientationDeg: num(p.orientationDeg),
    lengthNm: num(p.lengthNm),
    widthNm: num(p.widthNm),
    center: pos(p.center),
    turnDirection: p.turnDirection === 'right' || p.turnDirection === 'left' ? p.turnDirection : '',
    sectorAngleDeg: num(p.sectorAngleDeg),
    sectorLegLengthNm: num(p.sectorLegLengthNm),
    sectorLegCount: num(p.sectorLegCount),
    tlStart: pos(p.tlStart),
    tlEnd: pos(p.tlEnd),
    tlSide: p.tlSide === 'right' || p.tlSide === 'left' ? p.tlSide : '',
    departureName: typeof p.departureName === 'string' ? p.departureName : '',
    departurePos: pos(p.departurePos),
    returnName: typeof p.returnName === 'string' ? p.returnName : '',
    returnPos: pos(p.returnPos),
    transitSpeedGoKts: num(p.transitSpeedGoKts),
    transitSpeedBackKts: num(p.transitSpeedBackKts),
    cspOverride: over(p.cspOverride),
    exitOverride: over(p.exitOverride),
    confirmed: p.confirmed === true,
    maxIterations: num(p.maxIterations) > 0 ? Math.round(num(p.maxIterations)) : 5,
    history: Array.isArray(p.history) ? p.history.slice(-48) : [],
  };
}

/* ============================================================
 * Track spacing — preliminary vs final (master prompt §2/§10)
 * ========================================================== */

export interface EffectiveTrackSpacing {
  sNm: number | null;
  source: 'preliminary' | 'ea-final';
  /** Penjelasan sumber (ditampilkan di UI). */
  note: string;
}

/**
 * S efektif untuk geometri: S final = baris 10 kolom EA tertaut bila terisi
 * (> 0); selain itu S preliminary (kalau pattern memerlukannya). So baris 9
 * TIDAK dipakai di sini (bukan nilai final).
 */
export function resolveEffectiveTrackSpacing(
  plan: IamsarAssetPatternPlan,
  eaColumnSnm: number | null,
): EffectiveTrackSpacing {
  if (!patternNeedsTrackSpacing(plan.code)) {
    return { sNm: null, source: 'preliminary', note: 'Pattern tidak memakai track spacing (parameter geometri pattern).' };
  }
  if (plan.eaColumn >= 1 && eaColumnSnm !== null && eaColumnSnm > 0) {
    return {
      sNm: eaColumnSnm,
      source: 'ea-final',
      note: `FINAL — Nearest Assignable Track Spacing (S) baris 10 Effort Allocation kolom ${plan.eaColumn}`,
    };
  }
  if (plan.prelimSnm > 0) {
    return {
      sNm: plan.prelimSnm,
      source: 'preliminary',
      note: `PRELIMINARY — FOR INITIAL TRANSIT CALCULATION (sumber: ${plan.prelimSource.trim() || 'keputusan planner'})`,
    };
  }
  return { sNm: null, source: 'preliminary', note: 'S belum tersedia — isi Preliminary Track Spacing atau tunggu S final Effort Allocation.' };
}

/* ============================================================
 * Geometri — SATU engine (patternsN, Vol II 2022 §5.5/§5.6)
 * ========================================================== */

export interface AssetPatternGeometry {
  result: IamsarPatternResult | null;
  /** CSP hasil geometri (waypoint pertama) — null bila gagal. */
  csp: LatLng | null;
  /** Exit Point hasil geometri (waypoint terakhir) — null bila gagal. */
  exit: LatLng | null;
  error: string | null;
}

/** Ketentuan input minimum per kode (fail-closed — tanpa koordinat rekaan). */
export function patternGeometryError(plan: IamsarAssetPatternPlan, sNm: number | null): string | null {
  const code = plan.code;
  if (code === '') return 'Search Pattern belum dipilih planner.';
  if (code === 'OS') {
    return 'Contour search (OS) non-geometrik di engine — CSP & Exit Point wajib ditentukan planner (Planner Override).';
  }
  if (patternNeedsTrackSpacing(code) && !(sNm !== null && sNm > 0)) {
    return 'Track spacing (S) belum tersedia untuk pattern ini.';
  }
  if (code === 'PS' || code === 'CS' || code === 'CSC') {
    if (!plan.center) return 'Pusat search area (rectangle) belum tersedia.';
    if (!(plan.lengthNm > 0) || !(plan.widthNm > 0)) return 'Dimensi rectangle (panjang × lebar, NM) belum lengkap.';
    return null;
  }
  if (code === 'SS') {
    if (!plan.center) return 'Datum (pusat expanding square) belum tersedia.';
    return null;
  }
  if (code === 'VS') {
    if (!plan.center) return 'Datum (pusat sector search) belum tersedia.';
    if (!(plan.sectorAngleDeg > 0 && plan.sectorAngleDeg < 360)) return 'Sector angle belum ditentukan planner.';
    if (!(plan.sectorLegLengthNm > 0)) return 'Panjang leg sector (radius) belum ditentukan planner.';
    if (!(plan.sectorLegCount >= 3)) return 'Jumlah leg sector minimal 3.';
    return null;
  }
  // TSR / TSN
  if (!plan.tlStart || !plan.tlEnd) return 'Jalur track line (start & end) belum tersedia.';
  return null;
}

/**
 * Generate seluruh search pattern via engine tunggal patternsN.
 * CSP = waypoint pertama; Exit Point = waypoint terakhir (aturan §6.1) —
 * untuk pattern yang kembali ke titik awal (mis. TSR) keduanya boleh sama.
 */
export function computeAssetPatternGeometry(
  plan: IamsarAssetPatternPlan,
  sNm: number | null,
): AssetPatternGeometry {
  const error = patternGeometryError(plan, sNm);
  if (error) return { result: null, csp: null, exit: null, error };
  const code = plan.code as IamsarAssetPatternCode;
  const speed = Math.max(plan.transitSpeedGoKts, plan.transitSpeedBackKts) > 0
    ? plan.transitSpeedGoKts || plan.transitSpeedBackKts
    : 0;
  try {
    if (code === 'TSR' || code === 'TSN') {
      const params = {
        trackStart: plan.tlStart!,
        trackEnd: plan.tlEnd!,
        trackSpacingNm: sNm!,
        side: (plan.tlSide || 'right') as 'right' | 'left',
        speedKts: speed > 0 ? speed : 1, // estimasi jam engine; titik tak terpengaruh
      };
      const result = code === 'TSR' ? buildTrackLineReturn(params) : buildTrackLineNonReturn(params);
      return { result, csp: result.csp, exit: result.exitPoint, error: null };
    }
    const built = buildIamsarSearchPattern({
      code,
      center: plan.center!,
      // Guard awal engine bersama menuntut L>0 & W>0 untuk SEMUA kode, padahal
      // SS memakai kaki S dan VS memakai parameter sector (L/W diabaikan
      // geometrinya). Beri nilai padanan yang TIDAK mengubah geometri:
      // SS → sisi = S; VS → radius sector. Engine tetap dibekukan.
      lengthNm: plan.lengthNm > 0
        ? plan.lengthNm
        : code === 'SS' ? (sNm ?? 0) : plan.sectorLegLengthNm,
      widthNm: plan.widthNm > 0
        ? plan.widthNm
        : code === 'SS' ? (sNm ?? 0) : plan.sectorLegLengthNm,
      orientationDeg: plan.orientationDeg,
      trackSpacingNm: sNm ?? 0,
      turnDirection: plan.turnDirection === 'left' ? 'left' : 'right',
      sectorAngleDeg: plan.sectorAngleDeg,
      sectorLegLengthNm: plan.sectorLegLengthNm,
      sectorLegCount: Math.round(plan.sectorLegCount),
      startPoint: undefined,
    });
    if ('guide' in built) {
      return { result: null, csp: null, exit: null, error: 'Kode pola tidak geometrik — CSP/Exit wajib Planner Override.' };
    }
    return { result: built, csp: built.csp, exit: built.exitPoint, error: null };
  } catch (err) {
    return { result: null, csp: null, exit: null, error: `Geometry engine gagal: ${(err as Error).message}` };
  }
}

/* ============================================================
 * Titik efektif + override (master prompt §6.2)
 * ========================================================== */

export interface EffectivePlanPoints {
  csp: LatLng | null;
  exit: LatLng | null;
  cspSource: 'geometry' | 'override' | 'missing';
  exitSource: 'geometry' | 'override' | 'missing';
  /** Override tidak sesuai geometri terbaru (S berubah setelah override dibuat). */
  overrideStale: boolean;
  staleNote: string;
}

/** Titik yang dipakai perhitungan transit = override planner ?? geometri. */
export function effectivePlanPoints(
  plan: IamsarAssetPatternPlan,
  geometry: AssetPatternGeometry,
  sNm: number | null,
): EffectivePlanPoints {
  const csp = plan.cspOverride?.pos ?? geometry.csp;
  const exit = plan.exitOverride?.pos ?? geometry.exit;
  const stale: string[] = [];
  const eps = 1e-9;
  if (patternNeedsTrackSpacing(plan.code) && sNm !== null && sNm > 0) {
    if (plan.cspOverride && Math.abs(plan.cspOverride.ackSnm - sNm) > eps) {
      stale.push('CSP override dibuat pada S ' + plan.cspOverride.ackSnm + ' NM — geometri kini memakai S ' + sNm + ' NM.');
    }
    if (plan.exitOverride && Math.abs(plan.exitOverride.ackSnm - sNm) > eps) {
      stale.push('Exit Point override dibuat pada S ' + plan.exitOverride.ackSnm + ' NM — geometri kini memakai S ' + sNm + ' NM.');
    }
  }
  return {
    csp,
    exit,
    cspSource: plan.cspOverride ? 'override' : geometry.csp ? 'geometry' : 'missing',
    exitSource: plan.exitOverride ? 'override' : geometry.exit ? 'geometry' : 'missing',
    overrideStale: stale.length > 0,
    staleNote: stale.join(' '),
  };
}

/* ============================================================
 * CSC — hubungan kecepatan koordinasi (§5.5.13, HANYA untuk CSC)
 * ========================================================== */

/** Vs = (S × Va) / (L + S) — IAMSAR Vol II §5.5.13 (coordinated creeping line). */
export function cscSurfaceSpeedKts(sNm: number, aircraftSpeedKts: number, legLengthNm: number): number | null {
  if (!(sNm > 0) || !(aircraftSpeedKts > 0) || !(legLengthNm > 0)) return null;
  return (sNm * aircraftSpeedKts) / (legLengthNm + sNm);
}

/* ============================================================
 * Status chain + iterasi berbatas (master prompt §10/§11)
 * ========================================================== */

/** Kuantisasi banding nilai iterasi (hindari noise float). */
const q4 = (v: number | null): string => (v === null ? '—' : v.toFixed(4));
const ptKey = (p: LatLng | null): string => (p ? `${q4(p.lat)},${q4(p.lng)}` : '—');

/** Signature hasil satu iterasi — perubahan apapun = iterasi baru. */
export function iterationSignature(entry: Omit<IamsarAssetChainIteration, 'n' | 'at' | 'trigger'>): string {
  return [
    q4(entry.sNm), entry.sSource, ptKey(entry.csp), ptKey(entry.exit),
    q4(entry.transitGoNm), q4(entry.transitBackNm), q4(entry.oseMinutes),
  ].join('|');
}

/**
 * Status chain (machine §11). Argumen dihitung di worksheet (useMemo) dari
 * plan + geometri + hasil EST; riwayat & batas iterasi disimpan di plan.
 */
export function resolveChainStatus(args: {
  plan: IamsarAssetPatternPlan;
  sNm: number | null;
  sSource: 'preliminary' | 'ea-final';
  pointsOk: boolean;
  /** Jumlah pergantian nilai S pada history (iterasi S). */
  sChangeCount: number;
  /** Signature iterasi terakhir yang sudah dicatat (null = belum ada). */
  lastRecordedSig: string | null;
  /** Signature hasil perhitungan berjalan. */
  currentSig: string | null;
}): IamsarAssetChainStatus {
  const { plan, sNm, sSource, pointsOk, sChangeCount, lastRecordedSig, currentSig } = args;
  const needsS = patternNeedsTrackSpacing(plan.code);
  if (plan.code === '' || (needsS && sNm === null) || !pointsOk) return 'initial-estimate';
  if (plan.confirmed) return 'confirmed';
  // Tidak stabil: S terus berubah melewati batas iterasi → planner review
  // (hasil terbaru TETAP ditampilkan — tidak dikunci otomatis).
  if (sSource === 'ea-final' && sChangeCount > plan.maxIterations) return 'planner-review';
  if (lastRecordedSig !== null && currentSig !== null && currentSig !== lastRecordedSig) {
    return sSource === 'ea-final' ? 'final-s-applied' : 'recalc-required';
  }
  if (sSource === 'ea-final') return 'stable-awaiting-confirm';
  if (plan.eaColumn >= 1) return 'ea-pending';
  return 'preliminary-transit';
}

/**
 * Catat satu iterasi bila signature berubah terhadap entri terakhir
 * (riwayat berbatas — maksimum 48 entri; n berurut). MURNI — hasil plan baru.
 */
export function recordChainIteration(
  plan: IamsarAssetPatternPlan,
  entry: Omit<IamsarAssetChainIteration, 'n' | 'at' | 'trigger'> & { trigger?: string },
): IamsarAssetPatternPlan {
  const sig = iterationSignature(entry);
  const last = plan.history[plan.history.length - 1];
  if (last && iterationSignature(last) === sig) return plan;
  const trigger = entry.trigger
    ?? (entry.sSource === 'ea-final' ? 'ea-final' : 'preliminary');
  const next: IamsarAssetChainIteration = {
    ...entry,
    trigger,
    n: (last?.n ?? 0) + 1,
    at: new Date().toISOString(),
  };
  return { ...plan, history: [...plan.history, next].slice(-48) };
}

/** Jumlah pergantian S pada history (dipakai deteksi tidak stabil). */
export function countTrackSpacingChanges(plan: IamsarAssetPatternPlan): number {
  let count = 0;
  let prev: string | null = null;
  for (const it of plan.history) {
    const key = q4(it.sNm) + '|' + it.sSource;
    if (prev !== null && key !== prev) count += 1;
    prev = key;
  }
  return count;
}

/** Label katalog pola (katalog patternsN — satu sumber dengan Search Action Plan). */
export function assetPatternCatalog(): ReadonlyArray<{ code: IamsarAssetPatternCode; name: string; reference: string; geometric: boolean }> {
  return IAMSAR_SEARCH_PATTERNS.map((p) => ({
    code: p.code,
    name: p.name,
    reference: p.reference,
    geometric: p.geometric,
  }));
}

export { IAMSAR_PATTERN_EDITION, getIamsarPatternInfo };
export type { IamsarPatternResult };
