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
 * Ketentuan §18 (hasil implementasi, batasan & known limitations — pelaporan
 * transparan):
 *  - OS fail-closed: TIDAK ada CSP/Exit otomatis dari perkiraan geometri —
 *    wajib Planner Override (koordinat + alasan + identitas planner + waktu)
 *    dengan status `Contour Search (OS): Manual CSP / Exit Point Required`.
 *    Transit Go/Back final tidak dihitung sebelum kedua koordinat tersedia.
 *  - Iterasi event-driven BERBATAS: setiap perubahan S (prev → baru), CSP,
 *    Exit Point, jarak & waktu transit, OSE, dan Z dicatat sebagai satu
 *    iterasi; osilasi/lewat batas → `Planner Review Required`; konfirmasi
 *    planner diperlukan sebelum hasil iterasi berikutnya menjadi rencana
 *    final (perubahan setelah konfirmasi = tidak final lagi).
 *  - Ekspor Excel TETAP memakai SATU pasangan CSP/Exit GLOBAL (referensi sel
 *    template asli tidak diubah) — keterbatasan kompatibilitas ekspor,
 *    BUKAN dukungan per-SRU; peringatan muncul bila fasilitas berbeda.
 *  - Lembar dengan rencana pola aktif yang titiknya belum lengkap TIDAK
 *    jatuh ke CSP/Exit global (fail-closed — tanpa perkiraan geometri).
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
  /** Identitas planner yang membuat override (ketentuan §18.1.6). */
  by: string;
}

/** Satu iterasi kalkulasi rantai (berstempel waktu — riwayat perubahan). */
export interface IamsarAssetChainIteration {
  n: number;
  at: string;
  /** S efektif yang dipakai geometri iterasi ini. */
  sNm: number | null;
  /** S efektif iterasi SEBELUMNYA (prev → baru — ketentuan §18.2.2). */
  prevSnm: number | null;
  sSource: 'preliminary' | 'ea-final';
  csp: LatLng | null;
  exit: LatLng | null;
  transitGoNm: number | null;
  transitBackNm: number | null;
  /** Waktu transit Go (menit) — dampak perubahan tercatat (§18.2.3). */
  transitGoMin: number | null;
  /** Waktu transit Back (menit) — dampak perubahan tercatat (§18.2.3). */
  transitBackMin: number | null;
  oseMinutes: number | null;
  /**
   * Z kolom fasilitas ini (baris 13, NM²) dari engine Zta yang SAMA
   * (formResults.zta via assetAlloc snapshot — bukan duplikasi engine);
   * null bila worksheet Zta belum menghasilkan kolom untuk fasilitas ini.
   */
  ztaNm2: number | null;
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
  /**
   * Signature iterasi saat planner mengonfirmasi (§18.2.7/§18.2.8) —
   * perubahan apa pun setelah konfirmasi = hasil TIDAK final lagi
   * (ditampilkan, tetapi menunggu konfirmasi ulang; tidak dikunci otomatis).
   * null = data lama sebelum §18 (perilaku legacy: confirmed tetap final).
   */
  confirmedSig: string | null;
  maxIterations: number;
  history: IamsarAssetChainIteration[];
  /** Koordinasi multi-unit; diisi planner, bukan diestimasi dari geometri. */
  callSign: string;
  searchAltitudeM: number;
  arrivalTime: string;
  commenceTime: string;
  searchSequence: number;
  searchRole: 'visual' | 'electronic' | 'surface' | '';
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
    confirmedSig: null,
    maxIterations: 5,
    history: [],
    callSign: '',
    searchAltitudeM: 0,
    arrivalTime: '',
    commenceTime: '',
    searchSequence: 0,
    searchRole: '',
  };
}

/** Normalisasi entri riwayat lama/bercak (field §18 bisa belum ada di persist). */
function normalizeHistoryEntry(raw: unknown): IamsarAssetChainIteration {
  const it = (raw ?? {}) as Partial<IamsarAssetChainIteration>;
  const num = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) ? v : null;
  const pos = (v: unknown): LatLng | null =>
    v && typeof v === 'object'
      && typeof (v as LatLng).lat === 'number' && Number.isFinite((v as LatLng).lat)
      && typeof (v as LatLng).lng === 'number' && Number.isFinite((v as LatLng).lng)
      ? { lat: (v as LatLng).lat, lng: (v as LatLng).lng }
      : null;
  return {
    n: typeof it.n === 'number' && Number.isFinite(it.n) ? it.n : 0,
    at: typeof it.at === 'string' ? it.at : '',
    sNm: num(it.sNm),
    prevSnm: num(it.prevSnm),
    sSource: it.sSource === 'ea-final' ? 'ea-final' : 'preliminary',
    csp: pos(it.csp),
    exit: pos(it.exit),
    transitGoNm: num(it.transitGoNm),
    transitBackNm: num(it.transitBackNm),
    transitGoMin: num(it.transitGoMin),
    transitBackMin: num(it.transitBackMin),
    oseMinutes: num(it.oseMinutes),
    ztaNm2: num(it.ztaNm2),
    trigger: typeof it.trigger === 'string' && it.trigger !== '' ? it.trigger : 'preliminary',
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
      ? {
        pos: pos(o.pos)!,
        reason: o.reason.trim(),
        ackSnm: num(o.ackSnm),
        setAt: typeof o.setAt === 'string' ? o.setAt : '',
        by: typeof o.by === 'string' ? o.by.trim() : '',
      }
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
    confirmedSig: typeof p.confirmedSig === 'string' && p.confirmedSig !== '' ? p.confirmedSig : null,
    maxIterations: num(p.maxIterations) > 0 ? Math.round(num(p.maxIterations)) : 5,
    history: Array.isArray(p.history) ? p.history.slice(-48).map(normalizeHistoryEntry) : [],
    callSign: typeof p.callSign === 'string' ? p.callSign : '',
    searchAltitudeM: num(p.searchAltitudeM),
    arrivalTime: typeof p.arrivalTime === 'string' ? p.arrivalTime : '',
    commenceTime: typeof p.commenceTime === 'string' ? p.commenceTime : '',
    searchSequence: Math.max(0, Math.round(num(p.searchSequence))),
    searchRole: p.searchRole === 'visual' || p.searchRole === 'electronic' || p.searchRole === 'surface' ? p.searchRole : '',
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
 * §18.1 — Contour Search (OS) fail-closed + blok rute aktif
 * ========================================================== */

/** Status yang ditampilkan untuk pattern OS (ketentuan §18.1). */
export const IAMSAR_OS_STATUS = 'Contour Search (OS): Manual CSP / Exit Point Required';

/** Pattern Contour Search (OS) aktif — status line di panel/worksheet. */
export function isContourSearchOs(code: IamsarAssetPatternCode | ''): boolean {
  return code === 'OS';
}

/**
 * Rencana pola AKTIF (code ≠ '') tetapi CSP/Exit belum lengkap → rute transit
 * DIBLOKIR (fail-closed §18.1): pemanggil JANGAN jatuh ke CSP/Exit global —
 * tanpa perkiraan geometri, tanpa koordinat rekaan. undefined/'' = tanpa
 * rencana → fallback global legacy tetap boleh (perilaku lama §12).
 */
export function isPlanRouteBlocked(
  plan: IamsarAssetPatternPlan | undefined,
  points: { csp: LatLng | null; exit: LatLng | null },
): boolean {
  if (!plan || plan.code === '') return false;
  return points.csp === null || points.exit === null;
}

/* ============================================================
 * §18.3 — Ekspor Excel: CSP & Exit Point masih GLOBAL
 * ========================================================== */

/** Informasi batasan ekspor (selalu tampil saat ekspor — §18.3.4). */
export const IAMSAR_EXCEL_GLOBAL_NOTICE =
  'Ekspor Excel EST masih memakai SATU pasangan CSP & Exit Point GLOBAL '
  + '(referensi sel template Excel asli) — CSP/Exit per Search Facility belum '
  + 'ditulis per SRU. Template & formula asli tidak diubah.';

export interface ExcelGlobalRefFacility {
  assetId: string;
  label: string;
  csp: LatLng;
  exit: LatLng;
}

export interface ExcelGlobalRefCheck {
  /** Fasilitas dengan CSP/Exit BERBEDA dari pasangan global (periksa konsistensi). */
  differingAssetIds: string[];
  differingLabels: string[];
  /** ≥ 2 pasangan unik dalam satu operasi → peringatan konsistensi (§18.3.5). */
  multiPairWarning: boolean;
  distinctPairs: string[];
  /** Informasi batasan (IAMSAR_EXCEL_GLOBAL_NOTICE). */
  notice: string;
}

/** Periksa konsistensi pasangan CSP/Exit per fasilitas terhadap pasangan GLOBAL ekspor. */
export function excelGlobalReferenceCheck(
  facilities: ReadonlyArray<ExcelGlobalRefFacility>,
  globalCsp: LatLng | null,
  globalExit: LatLng | null,
): ExcelGlobalRefCheck {
  const hasGlobal = globalCsp !== null && globalExit !== null;
  const distinct = new Set<string>();
  if (hasGlobal) distinct.add(`${ptKey(globalCsp)}→${ptKey(globalExit)}`);
  const differingAssetIds: string[] = [];
  const differingLabels: string[] = [];
  for (const f of facilities) {
    distinct.add(`${ptKey(f.csp)}→${ptKey(f.exit)}`);
    if (hasGlobal && (ptKey(f.csp) !== ptKey(globalCsp) || ptKey(f.exit) !== ptKey(globalExit))) {
      differingAssetIds.push(f.assetId);
      differingLabels.push(f.label);
    }
  }
  return {
    differingAssetIds,
    differingLabels,
    multiPairWarning: distinct.size > 1,
    distinctPairs: [...distinct],
    notice: IAMSAR_EXCEL_GLOBAL_NOTICE,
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

/** Kuantisasi banding nilai iterasi (hindari noise float; undefined = null). */
const q4 = (v: number | null | undefined): string => (v === null || v === undefined ? '—' : v.toFixed(4));
const ptKey = (p: LatLng | null): string => (p ? `${q4(p.lat)},${q4(p.lng)}` : '—');

/** Signature hasil satu iterasi — perubahan apapun = iterasi baru. */
export function iterationSignature(
  entry: Omit<IamsarAssetChainIteration, 'n' | 'at' | 'trigger' | 'prevSnm'>
    & Partial<Pick<IamsarAssetChainIteration, 'prevSnm' | 'transitGoMin' | 'transitBackMin' | 'ztaNm2'>>,
): string {
  return [
    q4(entry.sNm), entry.sSource, ptKey(entry.csp), ptKey(entry.exit),
    q4(entry.transitGoNm), q4(entry.transitBackNm),
    q4(entry.transitGoMin), q4(entry.transitBackMin),
    q4(entry.oseMinutes), q4(entry.ztaNm2),
  ].join('|');
}

/**
 * Status chain (machine §11 + §18.2). Argumen dihitung di worksheet (useMemo)
 * dari plan + geometri + hasil EST; riwayat & batas iterasi disimpan di plan.
 * `oscillating` = deteksi osilasi hasil (A→B→A) dari riwayat iterasi.
 */
export function resolveChainStatus(args: {
  plan: IamsarAssetPatternPlan;
  sNm: number | null;
  sSource: 'preliminary' | 'ea-final';
  pointsOk: boolean;
  /** Jumlah pergantian NILAI S pada history (semua sumber — §18.2). */
  sChangeCount: number;
  /** True bila riwayat menunjukkan pola osilasi A→B→A (§18.2.4). */
  oscillating?: boolean;
  /** Signature iterasi terakhir yang sudah dicatat (null = belum ada). */
  lastRecordedSig: string | null;
  /** Signature hasil perhitungan berjalan. */
  currentSig: string | null;
}): IamsarAssetChainStatus {
  const { plan, sNm, sSource, pointsOk, sChangeCount, oscillating, lastRecordedSig, currentSig } = args;
  const needsS = patternNeedsTrackSpacing(plan.code);
  if (plan.code === '' || (needsS && sNm === null) || !pointsOk) return 'initial-estimate';
  if (plan.confirmed) {
    // §18.2.8: perubahan setelah konfirmasi = hasil TIDAK final lagi (jangan
    // mengunci final selama ada perubahan yang belum dikonfirmasi) — hasil
    // terakhir tetap ditampilkan dan menunggu konfirmasi ulang.
    // Pembanding = signature HASIL BERJALAN (bukan yang tercatat — riwayat
    // bisa lag satu peristiwa terhadap nilai yang sedang dihitung); bila
    // tidak ada hasil berjalan (pattern kosong) pakai entri terakhir.
    if (plan.confirmedSig === null) return 'confirmed'; // data lama §18 — legacy
    const sigToCompare = currentSig ?? lastRecordedSig;
    if (sigToCompare !== null && sigToCompare === plan.confirmedSig) return 'confirmed';
  }
  // Tidak stabil: pergantian S melewati batas iterasi ATAU pola osilasi
  // (A→B→A) → planner review (hasil terbaru TETAP ditampilkan — tidak
  // dikunci otomatis; §18.2.5/§18.2.6).
  if (sChangeCount > plan.maxIterations || oscillating === true) return 'planner-review';
  if (lastRecordedSig !== null && currentSig !== null && currentSig !== lastRecordedSig) {
    return sSource === 'ea-final' ? 'final-s-applied' : 'recalc-required';
  }
  if (sSource === 'ea-final') return 'stable-awaiting-confirm';
  if (plan.eaColumn >= 1) return 'ea-pending';
  return 'preliminary-transit';
}

/** Input pencatatan iterasi — field dampak §18 boleh null/absen (old caller). */
type ChainIterationInput = Omit<IamsarAssetChainIteration, 'n' | 'at' | 'trigger' | 'prevSnm'>
  & Partial<Pick<IamsarAssetChainIteration, 'prevSnm' | 'transitGoMin' | 'transitBackMin' | 'ztaNm2'>>
  & { trigger?: string };

/**
 * Catat satu iterasi bila signature berubah terhadap entri terakhir
 * (riwayat berbatas — maksimum 48 entri; n berurut). Setiap entri menyimpan
 * S sebelumnya (prev → baru, §18.2.2) dan dampak CSP/Exit/transit (jarak &
 * waktu)/OSE/Z (§18.2.3). MURNI — hasil plan baru.
 */
export function recordChainIteration(
  plan: IamsarAssetPatternPlan,
  entry: ChainIterationInput,
): IamsarAssetPatternPlan {
  const sig = iterationSignature(entry);
  const last = plan.history[plan.history.length - 1];
  if (last && iterationSignature(last) === sig) return plan;
  const trigger = entry.trigger
    ?? (entry.sSource === 'ea-final' ? 'ea-final' : 'preliminary');
  const next: IamsarAssetChainIteration = {
    ...entry,
    prevSnm: entry.prevSnm !== undefined ? entry.prevSnm : (last?.sNm ?? null),
    transitGoMin: entry.transitGoMin ?? null,
    transitBackMin: entry.transitBackMin ?? null,
    ztaNm2: entry.ztaNm2 ?? null,
    trigger,
    n: (last?.n ?? 0) + 1,
    at: new Date().toISOString(),
  };
  return { ...plan, history: [...plan.history, next].slice(-48) };
}

/**
 * Jumlah PENGANTIAN NILAI S pada history — SEMUA sumber (preliminary &
 * ea-final) memicu iterasi tercatat (§18.2.1); dipakai deteksi tidak stabil.
 */
export function countTrackSpacingChanges(plan: IamsarAssetPatternPlan): number {
  let count = 0;
  let prev: number | null | undefined; // undefined = belum ada entri riwayat
  for (const it of plan.history) {
    if (prev !== undefined && it.sNm !== prev) count += 1;
    prev = it.sNm;
  }
  return count;
}

/** Deteksi osilasi hasil (A→B→A dalam entri terakhir) — §18.2.4. */
export function detectOscillation(plan: IamsarAssetPatternPlan): boolean {
  const sigs = plan.history.slice(-5).map((it) => iterationSignature(it));
  for (let i = 2; i < sigs.length; i += 1) {
    if (sigs[i] === sigs[i - 2] && sigs[i] !== sigs[i - 1]) return true;
  }
  return false;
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
