/**
 * POLA PENCARIAN IAMSAR — Vol II 2022 §5.5 (Visual search patterns) & §5.6
 * (Electronic search patterns) — sub-tahap 6G.
 *
 * SUMBER RESMI (diekstrak dari PDF resmi milik pengguna,
 * upload/iamsar 2022 vol 2.pdf, hal. 5-6…5-14 / PDF p.137-140):
 *
 * VERIFIED (teks cetak §5.5.1-§5.5.17, §5.6.1-§5.6.4):
 *  - Katalog pola: VS (sector), SS (expanding square), TS → TSR/TSN (track
 *    line), PS (parallel sweep), CS (creeping line), CSC (creeping line,
 *    coordinated), OS (contour) + shoreline search (5.5.17). CATATAN: kode
 *    "parallel sweep NS/SS" EDISI LAMA tidak ada lagi di edisi 2022 —
 *    satu-satunya "SS" di §5.5 adalah expanding square.
 *  - VS: area lingkaran pada datum; radius pesawat 5-20 NM, kapal 2-5 NM;
 *    tiap belokan 120° (kapal), semua belokan ke kanan (starboard); kaki
 *    pertama umumnya down-drift; pencarian kedua diputar sehingga kaki jatuh
 *    di tengah antara kaki pencarian pertama (§5.5.3).
 *  - SS: CSP selalu di datum; dua kaki pertama = S; tiap pasangan berikut
 *    bertambah S; kaki pertama menghadap angin; pencarian berikutnya diputar
 *    45° (§5.5.4-5.5.5).
 *  - TS: TSR = menyusuri satu sisi dan kembali di arah berlawanan (Fig 5-4,
 *    offset ½S); TSN = menyusuri jalur dan sekali di tiap sisi tanpa kembali
 *    (Fig 5-5, offset S).
 *  - PS: CSP satu-half track space di dalam sudut persegi; kaki pertama ½S
 *    dari sisi panjang terdekat; kaki-kaki berjarak S; arah creep sepanjang
 *    lebar (§5.5.9, Fig 5-6).
 *  - CS: sama dengan PS tetapi kaki sejajar sisi PENDEK (§5.5.11).
 *  - CSC: pesawat CS + kapal menyusuri sumbu utama searah creep; pesawat
 *    melewati kapal di tengah tiap kaki; Vs = (S × Va)/(L + S) (§5.5.13).
 *  - OS: gunung dicari puncak ke bawah; lembah dalam lingkaran bergeser satu
 *    track spacing tiap putaran; angin > 30 kts → hindari (§5.5.14-5.5.16).
 *  - Elektronik (§5.6.3): pola PS/CS; pencarian kedua kaki TEGAK LURUS;
 *    pencarian ketiga sejajar pertama dengan offset ½S; sweep width ≈ ½
 *    horizon range (Table N-12).
 *
 * GEOMETRI: PS/CS/SS/VS memakai engine bersama yang tervalidasi Basarnas
 * (src/lib/sar/searchPatterns.ts — baseline dibekukan). TSR/TSN digambar di
 * sini mengikuti Fig 5-4/5-5 (kaki pada ±½S / ±S dari jalur; sisi terhadap
 * jalur = keputusan planner). Semua hasil membawa label edisi.
 */

import {
  type LatLng,
  project,
  distanceNm,
  bearingDeg,
} from '../../lib/sar/sarCalculations';
import {
  type SearchPatternParams,
  type SearchPatternResult,
  generateSearchPattern,
} from '../../lib/sar/searchPatterns';

export type { LatLng } from '../../lib/sar/sarCalculations';

/** Label edisi yang dibawa setiap hasil pola & layer plot. */
export const IAMSAR_PATTERN_EDITION = 'IAMSAR Vol II (2022 ed.), §5.5-§5.6';

export type IamsarPatternCode =
  | 'VS' | 'SS' | 'TSR' | 'TSN' | 'PS' | 'CS' | 'CSC' | 'OS';

export interface IamsarPatternInfo {
  code: IamsarPatternCode;
  name: string;
  reference: string;
  /** Kapan pola dipakai (ringkasan instruksi tercetak). */
  usage: string;
  /** Geometri dihitung engine (true) atau hanya panduan non-geometrik (false). */
  geometric: boolean;
}

/** Katalog pola pencarian individual Vol II §5.5 (teks tercetak). */
export const IAMSAR_SEARCH_PATTERNS: IamsarPatternInfo[] = [
  { code: 'VS', name: 'Sector pattern (single-unit)', reference: '§5.5.1-5.5.3, Fig 5-1',
    usage: 'Posisi objek diketahui teliti & area kecil; radius pesawat 5-20 NM, kapal 2-5 NM; tiap belokan 120° ke starboard; kaki pertama umumnya down-drift; pencarian kedua diputar 30° (kaki di tengah kaki pertama). Tidak untuk beberapa pesawat bersamaan.',
    geometric: true },
  { code: 'SS', name: 'Expanding square search', reference: '§5.5.4-5.5.5, Fig 5-2/5-3',
    usage: 'Posisi relatif baik; CSP = datum; dua kaki pertama = S, tiap pasangan berikut +S; kaki pertama menghadap angin; pencarian berikutnya diputar 45°. Cocok kapal/boat/helikopter (DR navigation otomatis kompensasi current).',
    geometric: true },
  { code: 'TSR', name: 'Track line search, return', reference: '§5.5.6, Fig 5-4',
    usage: 'Pesawat/kapal hilang tanpa jejak di sepanjang rute; kaki ½S di kedua sisi jalur, keluar-kembali (return); sering pencarian awal cepat.',
    geometric: true },
  { code: 'TSN', name: 'Track line search, non-return', reference: '§5.5.6, Fig 5-5',
    usage: 'Sama TSR tetapi fasilitas menyusuri jalur dan sekali di tiap sisi (offset S) lalu lanjut tanpa kembali.',
    geometric: true },
  { code: 'PS', name: 'Parallel sweep search', reference: '§5.5.8-5.5.10, Fig 5-6',
    usage: 'Ketidakpastian besar, area luas dengan tutupan seragam; kaki sejajar sisi panjang; CSP ½S di dalam sudut; paling efisien untuk sub-area banyak fasilitas.',
    geometric: true },
  { code: 'CS', name: 'Creeping line search', reference: '§5.5.11, Fig 5-10',
    usage: 'Sama PS tetapi kaki sejajar sisi pendek; lebih banyak belokan → kurang efisien kecuali koordinasi udara-laut (CSC).',
    geometric: true },
  { code: 'CSC', name: 'Creeping line search, coordinated', reference: '§5.5.12-5.5.13, Fig 5-11',
    usage: 'Pesawat CS sejajar sisi pendek + kapal menyusuri sumbu utama searah creep; pesawat melewati atas kapal di tengah tiap kaki; kecepatan kapal Vs = (S×Va)/(L+S).',
    geometric: true },
  { code: 'OS', name: 'Contour search', reference: '§5.5.14-5.5.16, Fig 5-12',
    usage: 'Gunung/lembah: puncak ke bawah, never bottom-to-top; lembah = lingkaran bergeser satu S per putaran; hindari angin > 30 kts; satu pesawat per area.',
    geometric: false },
];

export function getIamsarPatternInfo(code: IamsarPatternCode): IamsarPatternInfo {
  const info = IAMSAR_SEARCH_PATTERNS.find((p) => p.code === code);
  if (!info) throw new Error(`Kode pola IAMSAR tidak dikenal: ${code}`);
  return info;
}

// ---------------------------------------------------------------------------
// Geometri TSR / TSN (Fig 5-4 / 5-5) — kaki pada ±offset dari jalur pesawat.
// ---------------------------------------------------------------------------

export interface TrackLineParams {
  /** Titik awal jalur pesawat/kapal yang hilang. */
  trackStart: LatLng;
  /** Titik akhir jalur pesawat/kapal yang hilang. */
  trackEnd: LatLng;
  /** Track spacing (NM) — sumber offset ½S (TSR) / S (TSN). */
  trackSpacingNm: number;
  /** Sisi offset terhadap arah jalur (keputusan planner): 'right' | 'left'. */
  side: 'right' | 'left';
  /** Kecepatan fasilitas pencarian (knot) untuk estimasi jam. */
  speedKts: number;
}

export interface IamsarPatternResult {
  code: IamsarPatternCode;
  name: string;
  reference: string;
  edition: string;
  csp: LatLng;
  exitPoint: LatLng;
  waypoints: LatLng[];
  segments: { from: LatLng; to: LatLng; legIndex: number; distanceNm: number }[];
  totalDistanceNm: number;
  estimatedHours: number;
  description: string;
}

function buildResult(
  code: IamsarPatternCode,
  info: IamsarPatternInfo,
  waypoints: LatLng[],
  speedKts: number,
  description: string,
): IamsarPatternResult {
  const segments: IamsarPatternResult['segments'] = [];
  let total = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const d = distanceNm(waypoints[i], waypoints[i + 1]);
    segments.push({ from: waypoints[i], to: waypoints[i + 1], legIndex: i + 1, distanceNm: d });
    total += d;
  }
  return {
    code,
    name: info.name,
    reference: info.reference,
    edition: IAMSAR_PATTERN_EDITION,
    csp: waypoints[0],
    exitPoint: waypoints[waypoints.length - 1],
    waypoints,
    segments,
    totalDistanceNm: total,
    estimatedHours: speedKts > 0 ? total / speedKts : 0,
    description,
  };
}

function offsetSide(trackDirDeg: number, side: 'right' | 'left'): number {
  return side === 'right' ? (trackDirDeg + 90) % 360 : (trackDirDeg + 270) % 360;
}

/**
 * TSR (Fig 5-4): kaki pergi pada +½S, kaki kembali pada −½S (total celah S).
 * CSP di awal jalur sisi terpilih; exit di awal jalur sisi lain.
 */
export function buildTrackLineReturn(p: TrackLineParams): IamsarPatternResult {
  if (!(p.trackSpacingNm > 0)) throw new Error('Track spacing (S) wajib > 0.');
  if (!(p.speedKts > 0)) throw new Error('Kecepatan fasilitas wajib > 0.');
  const dir = bearingDeg(p.trackStart, p.trackEnd);
  const sideDir = offsetSide(dir, p.side);
  const oppDir = offsetSide(dir, p.side === 'right' ? 'left' : 'right');
  const half = p.trackSpacingNm / 2;
  const aPlus = project(p.trackStart, sideDir, half);
  const bPlus = project(p.trackEnd, sideDir, half);
  const bMinus = project(p.trackEnd, oppDir, half);
  const aMinus = project(p.trackStart, oppDir, half);
  return buildResult('TSR', getIamsarPatternInfo('TSR'),
    [aPlus, bPlus, bMinus, aMinus], p.speedKts,
    `TSR IAMSAR (Fig 5-4): kaki ½S di kedua sisi jalur pesawat (celah total ${p.trackSpacingNm} NM), keluar-kembali. Sisi offset: ${p.side} terhadap jalur ${dir.toFixed(0)}°T. ${IAMSAR_PATTERN_EDITION}`);
}

/**
 * TSN (Fig 5-5): menyusuri jalur sekali di tiap sisi (kaki pada +S dan −S),
 * tanpa kembali ke jalur; keluar melanjutkan arah.
 */
export function buildTrackLineNonReturn(p: TrackLineParams): IamsarPatternResult {
  if (!(p.trackSpacingNm > 0)) throw new Error('Track spacing (S) wajib > 0.');
  if (!(p.speedKts > 0)) throw new Error('Kecepatan fasilitas wajib > 0.');
  const dir = bearingDeg(p.trackStart, p.trackEnd);
  const sideDir = offsetSide(dir, p.side);
  const oppDir = offsetSide(dir, p.side === 'right' ? 'left' : 'right');
  const s = p.trackSpacingNm;
  const aPlus = project(p.trackStart, sideDir, s);
  const bPlus = project(p.trackEnd, sideDir, s);
  const bMinus = project(p.trackEnd, oppDir, s);
  const aMinus = project(p.trackStart, oppDir, s);
  return buildResult('TSN', getIamsarPatternInfo('TSN'),
    [aPlus, bPlus, bMinus, aMinus], p.speedKts,
    `TSN IAMSAR (Fig 5-5): kaki pada S di tiap sisi jalur pesawat (celah antar-kaki ${2 * s} NM), sekali di tiap sisi tanpa kembali. Sisi offset: ${p.side} terhadap jalur ${dir.toFixed(0)}°T. ${IAMSAR_PATTERN_EDITION}`);
}

// ---------------------------------------------------------------------------
// Wrapper pola geometrik lain ke engine bersama (PS/CS/SS/VS).
// ---------------------------------------------------------------------------

export interface IamsarPatternParams extends Omit<SearchPatternParams, 'type' | 'tsReturn' | 'tsReturnOffsetNm'> {
  code: IamsarPatternCode;
}

/**
 * Pola geometrik IAMSAR via engine bersama. TS (TSR/TSN) TIDAK lewat sini —
 * pakai buildTrackLineReturn/buildTrackLineNonReturn (geometri Fig 5-4/5-5).
 */
export function buildIamsarSearchPattern(
  params: IamsarPatternParams,
): IamsarPatternResult | IamsarSearchPatternGuide {
  const info = getIamsarPatternInfo(params.code);
  if (params.code === 'TSR' || params.code === 'TSN' || params.code === 'OS') {
    return guideFor(params.code);
  }
  const engineType = params.code === 'CSC' ? 'CS' : params.code;
  const base = generateSearchPattern({
    ...params,
    type: engineType,
  } as SearchPatternParams) as SearchPatternResult;
  return {
    code: params.code,
    name: info.name,
    reference: info.reference,
    edition: IAMSAR_PATTERN_EDITION,
    csp: base.csp,
    exitPoint: base.exitPoint,
    waypoints: base.waypoints,
    segments: base.segments,
    totalDistanceNm: base.totalDistanceNm,
    estimatedHours: base.estimatedHours,
    description: `${info.name} — ${base.description} ${IAMSAR_PATTERN_EDITION}`,
  };
}

export interface IamsarSearchPatternGuide {
  code: IamsarPatternCode;
  guide: true;
  name: string;
  reference: string;
  edition: string;
  usage: string;
}

/** Pola non-geometrik (OS) / TSR-TSN lewat fungsi khusus → panduan. */
export function guideFor(code: 'TSR' | 'TSN' | 'OS'): IamsarSearchPatternGuide {
  const info = getIamsarPatternInfo(code);
  return {
    code, guide: true, name: info.name, reference: info.reference,
    edition: IAMSAR_PATTERN_EDITION,
    usage: code === 'OS' ? info.usage
      : 'Gunakan buildTrackLineReturn (TSR, offset ½S) atau buildTrackLineNonReturn (TSN, offset S).',
  };
}

// ---------------------------------------------------------------------------
// Aturan pencarian kedua / koordinasi (teks tercetak).
// ---------------------------------------------------------------------------

/**
 * Pencarian kedua VS (§5.5.3): kaki kedua jatuh di TENGAH antara kaki
 * pertama → rotasi = setengah sudut sektor (120° → 60°).
 */
export function vsSecondSearchRotationDeg(sectorAngleDeg = 120): number {
  return sectorAngleDeg / 2;
}

/** Pencarian berikutnya SS (§5.5.5): arah kaki diubah 45°. */
export const SS_NEXT_SEARCH_ROTATION_DEG = 45;

/**
 * Elektronik (§5.6.3): pencarian kedua kaki tegak lurus; pencarian ketiga
 * sejajar pencarian pertama dengan offset ½S.
 */
export const ELECTRONIC_SECOND_SEARCH_CROSS_DEG = 90;
export const ELECTRONIC_THIRD_SEARCH_OFFSET_FACTOR = 0.5;

/**
 * Kecepatan fasilitas laut CSC (§5.5.13, formula tercetak):
 *   Vs = (S × Va) / (L + S)
 * S = track spacing (NM), Va = TAS pesawat (kt), L = panjang kaki pencarian
 * pesawat (NM). Pesawat melewati atas kapal di tengah tiap kaki.
 */
export function computeCscVesselSpeedKts(
  trackSpacingNm: number,
  aircraftTasKts: number,
  legLengthNm: number,
): number {
  if (!(trackSpacingNm > 0) || !(aircraftTasKts > 0) || !(legLengthNm > 0)) {
    throw new Error('S, Va, dan L wajib > 0.');
  }
  return (trackSpacingNm * aircraftTasKts) / (legLengthNm + trackSpacingNm);
}

/** Invers CSC: panjang kaki pesawat L agar kapal berkecepatan Vs tertentu. */
export function computeCscLegLengthNm(
  trackSpacingNm: number,
  aircraftTasKts: number,
  vesselSpeedKts: number,
): number {
  if (!(trackSpacingNm > 0) || !(aircraftTasKts > 0) || !(vesselSpeedKts > 0)) {
    throw new Error('S, Va, dan Vs wajib > 0.');
  }
  if (vesselSpeedKts >= aircraftTasKts) {
    throw new Error('Vs harus < Va (kapal lebih lambat dari pesawat).');
  }
  return (trackSpacingNm * (aircraftTasKts - vesselSpeedKts)) / vesselSpeedKts;
}
