/**
 * LEMBAR EST AIR / EST MARITIME — PROFIL IAMSAR (worksheet alokasi aset).
 *
 * Template ASLI: Formula_IAMSAR.xlsx (public/templates/iamsar/) — sheet
 * "EST Air" (alut udara) & "EST Mar" (alut laut), master "OSE Formula*"
 * tetap hidden. Worksheet ini BERHENTI di penghitungan OSE (master prompt §6):
 * hasil OSE diteruskan ke worksheet Zta (L-1 baris 4) via matchAssetAllocation.
 *
 * ENGINE OSE mengikuti profil AusSAR (src/lib/sar/assetAllocation.ts —
 * calculateSruAsset, permintaan operator) dengan PERBEDAAN IAMSAR:
 *  1. TANPA penghitungan EST — faktor 0.85 × OSE tidak dipakai; waktu cari =
 *     OSE/60 jam dan luas sapuan A = (OSE/60) × V cari × S.
 *  2. Jarak transit diukur DI PETA dengan skala 1 MENIT PETA = 1 NM
 *     (chartMinutesNm — metode menit peta: dLat'² + (dLon'×cos(lat))²),
 *     bukan geodesi bola Haversine milik profil AusSAR.
 *  3. TSF udara tetap = Tr Go + Tr Back + variable transit (piston 15% /
 *     turbin-helikopter 10%) + reserve (piston 45' / turbin 30' / helikopter
 *     30') + TAF (cerah 0' / inter 30' / tempo 60'); TSF laut = Tr Go + Tr
 *     Back. OSE = endurance − TSF. Extra Fuel (On Scene Weather) pada sheet
 *     diisi manual operator di file Excel (di luar engine — paritas AusSAR).
 *
 * Modul juga membangun PATCH SEL untuk file template ASLI (tanpa generate
 * ulang — file xlsx asli dipatch in-place oleh forms/exportEstWorksheet.ts):
 * header (SRU NAME, CAPTAIN/PIC, E, V, V search, S) diisi dari data lembar
 * (sumber utama ekstraksi soal Kasus AI Asisten), S go/S back dari jarak
 * peta, wiring piston/turbin & TAF per jenis mesin, dan baris NOTES.
 */

import { type LatLng } from '@/lib/sar/sarCalculations';
import { type SruAssetInput, assetDomain } from '@/lib/sar/assetAllocation';

/** Lokasi template Excel ASLI (file asli dipatch — tidak dibuat ulang). */
export const EST_TEMPLATE_PATH = '/templates/iamsar/Formula_IAMSAR.xlsx';
export const EST_AIR_BASE_SHEET = 'EST Air';
export const EST_MAR_BASE_SHEET = 'EST Mar';

export type EstEngineType = 'piston' | 'turbine' | 'helicopter';

/** Klasifikasi mesin alut udara untuk variable transit & reserve. */
function estEngineType(input: SruAssetInput): EstEngineType | undefined {
  return input.type === 'helicopter' ? 'helicopter' : input.airEngineType;
}

/**
 * Jarak DI PETA (NM) dengan skala 1 menit peta = 1 NM — metode menit peta
 * standar pengukuran chart: komponen utara-selatan = selisih latitude dalam
 * menit; komponen timur-barat = selisih longitude (menit) × cos(lat rata-rata)
 * karena 1 menit longitude menyusut dengan cosinus latitude pada skala
 * latitude chart. Resultan kedua komponen = jarak dalam NM.
 */
export function chartMinutesNm(a: LatLng, b: LatLng): number {
  const dLatMin = (b.lat - a.lat) * 60;
  const dLngMin = (b.lng - a.lng) * 60;
  const meanLatRad = (((a.lat + b.lat) / 2) * Math.PI) / 180;
  const eastMin = Math.abs(dLngMin) * Math.cos(meanLatRad);
  return Math.sqrt(dLatMin * dLatMin + eastMin * eastMin);
}

/** Hasil hitung SATU lembar EST (udara/laut) — berhenti di OSE. */
export interface EstWorksheetResult {
  asset: SruAssetInput;
  transitGoDistanceNm: number;
  transitGoHours: number;
  transitBackDistanceNm: number;
  transitBackHours: number;
  /** TSF (Total Safety Fuel) menit — null bila data udara belum lengkap. */
  tsfMinutes: number | null;
  variableTransitMinutes: number | null;
  reserveMinutes: number | null;
  tafMinutes: number | null;
  enduranceMinutes: number;
  /** OSE (On Scene Endurance) menit = endurance − TSF. */
  oseMinutes: number | null;
  oseHours: number | null;
  /** Waktu cari (jam) = OSE/60 — TANPA faktor EST 0.85 (profil IAMSAR). */
  searchTimeHours: number;
  /** Luas sapuan A (NM²) = searchTimeHours × V cari × S. */
  sweepAreaNm2: number;
  /** Luas area yang dinilai (NM²): luas sub-area ditugaskan, fallback Ao. */
  assignedAreaNm2: number;
  /** Waktu sapu dibutuhkan (jam) = area ÷ (V cari × S). */
  sweepTimeNeededHours: number | null;
  /** Selisih waktu (>0 = defisit; jam): butuh − tersedia. */
  timeDeficitHours: number | null;
  notes: string[];
  isValid: boolean;
  isEnduranceDeficit: boolean;
  statusMessage: string;
}

const fmt = (value: number, digits = 2): string => {
  const rounded = Number(value.toFixed(digits));
  return String(rounded);
};

/**
 * Baris NOTES lembar EST (permintaan operator): apakah alut mampu menyapu
 * search area yang ditugaskan atau tidak; bila tidak, alasannya dan selisih
 * waktunya. Tanpa angka rekaan — data belum lengkap → belum dapat dinilai.
 */
function buildEstNotesLines(params: {
  isAir: boolean;
  validInputs: boolean;
  /** true = CSP/Exit Point masih marker kosong (0,0) — transit tidak dihitung. */
  transitUnset?: boolean;
  tsfMinutes: number | null;
  enduranceMinutes: number;
  oseMinutes: number | null;
  oseHours: number | null;
  sweepAreaNm2: number;
  assignedAreaNm2: number;
  subAreaLabel: string;
  sweepTimeNeededHours: number | null;
  timeDeficitHours: number | null;
}): string[] {
  const {
    isAir, validInputs, tsfMinutes, enduranceMinutes, oseMinutes, oseHours,
    sweepAreaNm2, assignedAreaNm2, subAreaLabel, sweepTimeNeededHours, timeDeficitHours,
  } = params;
  const areaLabel = subAreaLabel !== '' && subAreaLabel !== '-'
    ? ` (sub-area ${subAreaLabel})`
    : '';

  if (params.transitUnset === true) {
    return [
      'BELUM DAPAT DINILAI — CSP / Exit Point belum diisi (marker 0,0 = kosong).',
      'Transit Go (pangkalan → CSP) dan Transit Back (Exit Point → pangkalan) tidak dihitung tanpa titik tersebut — tanpa jarak rekaan ke (0,0).',
      'Isi CSP & Exit Point pada Konteks Operasi lembar ini (atau rencana Search Pattern-nya), lalu TSF/OSE dihitung otomatis.',
    ];
  }
  if (!validInputs) {
    return [
      'BELUM DAPAT DINILAI — data lembar EST belum lengkap.',
      isAir
        ? 'Lengkapi endurance, V TAS, V cari, S, engine type, dan TAF; TSF udara = Tr Go + Tr Back + variable transit + reserve + TAF.'
        : 'Lengkapi endurance, Speed (V), V cari, dan S; TSF laut = Tr Go + Tr Back (otomatis).',
    ];
  }
  if (oseMinutes !== null && oseMinutes <= 0) {
    return [
      'TIDAK MAMPU menyapu search area.',
      `Alasan: TSF ${fmt(tsfMinutes ?? 0)} menit >= Endurance ${fmt(enduranceMinutes)} menit — transit pergi/pulang${
        isAir ? ' (+ variable transit/reserve/TAF)' : ''
      } sudah melebihi ketahanan alut.`,
      `Selisih waktu: TSF melebihi endurance ${fmt((tsfMinutes ?? 0) - enduranceMinutes)} menit (OSE defisit; tidak ada waktu sapu tersisa).`,
    ];
  }
  if (assignedAreaNm2 <= 0) {
    return [
      `Kapasitas sapuan A = (OSE/60) × V cari × S = ${fmt(sweepAreaNm2)} NM² (OSE ${fmt(oseMinutes ?? 0)} menit).`,
      'Luas search area yang ditugaskan belum diisi — nilai mampu/tidak belum dapat ditentukan (tanpa angka rekaan).',
    ];
  }
  if (sweepTimeNeededHours !== null && timeDeficitHours !== null && timeDeficitHours <= 0) {
    return [
      `MAMPU menyapu search area${areaLabel} seluas ${fmt(assignedAreaNm2)} NM².`,
      `Waktu sapu dibutuhkan ${fmt(sweepTimeNeededHours)} jam <= OSE ${fmt(oseHours ?? 0)} jam; kapasitas sapuan ${fmt(sweepAreaNm2)} NM² (surplus ${fmt(sweepAreaNm2 - assignedAreaNm2)} NM²).`,
    ];
  }
  return [
    `TIDAK MAMPU menyapu search area${areaLabel} seluas ${fmt(assignedAreaNm2)} NM² secara penuh.`,
    `Alasan: waktu sapu yang dibutuhkan ${fmt(sweepTimeNeededHours ?? 0)} jam (area ÷ (V cari × S)) melebihi OSE ${fmt(oseHours ?? 0)} jam.`,
    `Selisih waktu: ${fmt(timeDeficitHours ?? 0)} jam (butuh ${fmt(sweepTimeNeededHours ?? 0)} jam, tersedia ${fmt(oseHours ?? 0)} jam) — perlu SRU tambahan atau pembagian sub-area.`,
  ];
}

/**
 * Luas area yang dinilai: luas sub-area yang diisi operator; bila kosong dan
 * lembar tidak ditugaskan sub-area tertentu ('-'), fallback ke Ao penuh.
 */
function resolveAssignedAreaNm2(input: SruAssetInput, aoNm2: number): number {
  const explicit = input.assignedAreaNm2 ?? 0;
  if (explicit > 0) return explicit;
  const sub = (input.assignedSubArea ?? '').trim();
  if ((sub === '' || sub === '-') && aoNm2 > 0) return aoNm2;
  return 0;
}

function estCommon(input: SruAssetInput, csp: LatLng, exitPoint: LatLng, aoNm2: number, route?: EstRoutePoints) {
  const validTransitSpeed = input.transitSpeedKts > 0;
  // Rute transit (master prompt §7/§8): Transit Go = Departure Point → CSP;
  // Transit Back = Exit Point → Return Destination. Kosong → fallback posisi
  // pangkalan lembar (perilaku lama — pemanggil tanpa rute tidak berubah).
  const goFrom = route?.goFrom ?? input.homeBasePos;
  const backTo = route?.backTo ?? input.homeBasePos;
  // FAIL-CLOSED titik kosong: CSP/Exit Point {0,0} adalah PENANDA BELUM DIISI
  // (IAMSAR_ASSET_ALLOC_EMPTY_POS), bukan koordinat sah di Teluk Guinea.
  // Sebelum guard ini, lembar yang baru diisi AI (CSP/Exit masih kosong
  // — keduanya keputusan planner) menghitung transit ke (0,0) ~ ribuan NM dan
  // menampilkan TSF/OSE omong-kosong di lembar EST asli. Dengan guard:
  // transit tidak dihitung (0) dan TSF/OSE = null ("belum dihitung") sampai
  // planner mengisi CSP/Exit atau rencana Search Pattern menyediakan geometri.
  // (geometri rencana Search Pattern sudah digabung pemanggil ke argumen
  // csp/exitPoint — route hanya membawa departure/return & kecepatan leg.)
  const cspUnset = csp.lat === 0 && csp.lng === 0;
  const exitUnset = exitPoint.lat === 0 && exitPoint.lng === 0;
  const transitUnset = cspUnset || exitUnset;
  const transitGoDist = cspUnset ? 0 : chartMinutesNm(goFrom, csp);
  const transitBackDist = exitUnset ? 0 : chartMinutesNm(exitPoint, backTo);
  const goSpeedKts = route?.goSpeedKts ?? input.transitSpeedKts;
  const backSpeedKts = route?.backSpeedKts ?? input.transitSpeedKts;
  const transitGoHours = goSpeedKts > 0 ? transitGoDist / goSpeedKts : 0;
  const transitBackHours = backSpeedKts > 0 ? transitBackDist / backSpeedKts : 0;
  const totalTransitMinutes = (transitGoHours + transitBackHours) * 60;
  return {
    validTransitSpeed,
    transitUnset,
    transitGoDist,
    transitGoHours,
    transitBackDist,
    transitBackHours,
    totalTransitMinutes,
    enduranceMinutes: input.enduranceHours * 60,
    assignedAreaNm2: resolveAssignedAreaNm2(input, aoNm2),
  };
}

/**
 * Titik & kecepatan rute transit per-leg (master prompt §7/§8) — Transit Go
 * dihitung Departure Point → CSP (BUKAN pangkalan → datum/pusat area),
 * Transit Back Exit Point → Return Destination (BUKAN area → pusat/datum).
 * Kecepatan per-leg kosong → fallback V transit lembar (tidak dicampur V cari).
 */
export interface EstRoutePoints {
  /** Departure Point rute Transit Go (default: posisi pangkalan lembar). */
  goFrom?: LatLng;
  /** Return Destination rute Transit Back (default: posisi pangkalan lembar). */
  backTo?: LatLng;
  /** Transit Speed Go (kt) — kosong → V transit lembar. */
  goSpeedKts?: number;
  /** Transit Speed Back (kt) — kosong → V transit lembar. */
  backSpeedKts?: number;
}

/** Lembar EST AIR — engine AusSAR (calculateSruAsset) TANPA EST. */
export function computeEstAirWorksheet(
  input: SruAssetInput,
  csp: LatLng,
  exitPoint: LatLng,
  aoNm2 = 0,
  route?: EstRoutePoints,
): EstWorksheetResult {
  const t = estCommon(input, csp, exitPoint, aoNm2, route);
  const engine = estEngineType(input);
  // Paritas AusSAR: variable 15% piston / 10% turbin & helikopter; reserve
  // 45' piston / 30' turbin & helikopter; TAF cerah 0' / inter 30' / tempo 60'.
  const variableTransitMinutes = engine
    ? t.totalTransitMinutes * (engine === 'piston' ? 0.15 : 0.10)
    : null;
  const reserveMinutes = engine ? (engine === 'piston' ? 45 : 30) : null;
  const tafMinutes = input.tafCondition
    ? input.tafCondition === 'cerah' ? 0 : input.tafCondition === 'inter' ? 30 : 60
    : null;
  // CSP/Exit kosong → transit belum bisa dihitung → TSF/OSE null (fail-closed,
  // paritas calculateIamsarSruAssetBlocked — bukan hasil nol yang sah).
  const tsfMinutes = t.transitUnset
    ? null
    : variableTransitMinutes !== null && reserveMinutes !== null && tafMinutes !== null
      ? t.totalTransitMinutes + variableTransitMinutes + reserveMinutes + tafMinutes
      : null;

  const oseMinutes = tsfMinutes === null || !(input.enduranceHours > 0) ? null : t.enduranceMinutes - tsfMinutes;
  const isEnduranceDeficit = oseMinutes !== null && oseMinutes <= 0;
  const validInputs = t.validTransitSpeed
    && input.name.trim() !== '' && input.name !== '-'
    && input.homeBaseName.trim() !== '' && input.homeBaseName !== '-'
    && input.searchSpeedKts > 0 && input.sweepWidthNm > 0
    && input.enduranceHours > 0 && tsfMinutes !== null;
  // TANPA EST: waktu cari = OSE/60 (faktor 0.85 tidak dipakai di IAMSAR).
  const searchTimeHours = validInputs && oseMinutes !== null && oseMinutes > 0
    ? oseMinutes / 60
    : 0;
  const sweepAreaNm2 = searchTimeHours * input.searchSpeedKts * input.sweepWidthNm;
  const isValid = validInputs && oseMinutes !== null && oseMinutes > 0;
  const oseHours = oseMinutes !== null ? oseMinutes / 60 : null;
  const sweepTimeNeededHours = input.searchSpeedKts > 0 && input.sweepWidthNm > 0 && t.assignedAreaNm2 > 0
    ? t.assignedAreaNm2 / (input.searchSpeedKts * input.sweepWidthNm)
    : null;
  const timeDeficitHours = sweepTimeNeededHours !== null && oseHours !== null && oseHours > 0
    ? sweepTimeNeededHours - oseHours
    : null;

  const notes = buildEstNotesLines({
    isAir: true,
    validInputs,
    transitUnset: t.transitUnset,
    tsfMinutes,
    enduranceMinutes: t.enduranceMinutes,
    oseMinutes,
    oseHours,
    sweepAreaNm2,
    assignedAreaNm2: t.assignedAreaNm2,
    subAreaLabel: (input.assignedSubArea ?? '').trim(),
    sweepTimeNeededHours,
    timeDeficitHours,
  });

  const statusMessage = !validInputs
    ? 'Lengkapi endurance, V_TAS, V cari, S, engine type, dan TAF (TSF udara = total transit + variable + reserve + TAF).'
    : isEnduranceDeficit
      ? `OSE tidak positif (${oseMinutes?.toFixed(2)} menit); kapasitas sapuan tidak tersedia.`
      : 'Perhitungan OSE dan Sweep Width Area valid (tanpa EST — profil IAMSAR).';

  return {
    asset: input,
    transitGoDistanceNm: t.transitGoDist,
    transitGoHours: t.transitGoHours,
    transitBackDistanceNm: t.transitBackDist,
    transitBackHours: t.transitBackHours,
    tsfMinutes,
    variableTransitMinutes,
    reserveMinutes,
    tafMinutes,
    enduranceMinutes: t.enduranceMinutes,
    oseMinutes,
    oseHours,
    searchTimeHours,
    sweepAreaNm2,
    assignedAreaNm2: t.assignedAreaNm2,
    sweepTimeNeededHours,
    timeDeficitHours,
    notes,
    isValid,
    isEnduranceDeficit,
    statusMessage,
  };
}

/** Lembar EST MARITIME — TSF = Tr Go + Tr Back; OSE = endurance − TSF. */
export function computeEstMaritimeWorksheet(
  input: SruAssetInput,
  csp: LatLng,
  exitPoint: LatLng,
  aoNm2 = 0,
  route?: EstRoutePoints,
): EstWorksheetResult {
  const t = estCommon(input, csp, exitPoint, aoNm2, route);
  // CSP/Exit kosong → TSF/OSE null (fail-closed — lihat estCommon).
  const tsfMinutes = t.transitUnset ? null : t.totalTransitMinutes;

  const oseMinutes = input.enduranceHours > 0 && tsfMinutes !== null
    ? t.enduranceMinutes - tsfMinutes
    : null;
  const isEnduranceDeficit = oseMinutes !== null && oseMinutes <= 0;
  const validInputs = t.validTransitSpeed
    && input.name.trim() !== '' && input.name !== '-'
    && input.homeBaseName.trim() !== '' && input.homeBaseName !== '-'
    && input.searchSpeedKts > 0 && input.sweepWidthNm > 0
    && input.enduranceHours > 0;
  const searchTimeHours = validInputs && oseMinutes !== null && oseMinutes > 0
    ? oseMinutes / 60
    : 0;
  const sweepAreaNm2 = searchTimeHours * input.searchSpeedKts * input.sweepWidthNm;
  const isValid = validInputs && oseMinutes !== null && oseMinutes > 0;
  const oseHours = oseMinutes !== null ? oseMinutes / 60 : null;
  const sweepTimeNeededHours = input.searchSpeedKts > 0 && input.sweepWidthNm > 0 && t.assignedAreaNm2 > 0
    ? t.assignedAreaNm2 / (input.searchSpeedKts * input.sweepWidthNm)
    : null;
  const timeDeficitHours = sweepTimeNeededHours !== null && oseHours !== null && oseHours > 0
    ? sweepTimeNeededHours - oseHours
    : null;

  const notes = buildEstNotesLines({
    isAir: false,
    validInputs,
    transitUnset: t.transitUnset,
    tsfMinutes,
    enduranceMinutes: t.enduranceMinutes,
    oseMinutes,
    oseHours,
    sweepAreaNm2,
    assignedAreaNm2: t.assignedAreaNm2,
    subAreaLabel: (input.assignedSubArea ?? '').trim(),
    sweepTimeNeededHours,
    timeDeficitHours,
  });

  const statusMessage = !validInputs
    ? 'Lengkapi endurance, Speed (V), V cari, dan S; TSF laut = Tr Go + Tr Back (otomatis).'
    : isEnduranceDeficit
      ? `OSE tidak positif (${oseMinutes?.toFixed(2)} menit); kapasitas sapuan tidak tersedia.`
      : 'Perhitungan OSE dan Sweep Width Area valid (tanpa EST — profil IAMSAR).';

  return {
    asset: input,
    transitGoDistanceNm: t.transitGoDist,
    transitGoHours: t.transitGoHours,
    transitBackDistanceNm: t.transitBackDist,
    transitBackHours: t.transitBackHours,
    tsfMinutes,
    variableTransitMinutes: null,
    reserveMinutes: null,
    tafMinutes: null,
    enduranceMinutes: t.enduranceMinutes,
    oseMinutes,
    oseHours,
    searchTimeHours,
    sweepAreaNm2,
    assignedAreaNm2: t.assignedAreaNm2,
    sweepTimeNeededHours,
    timeDeficitHours,
    notes,
    isValid,
    isEnduranceDeficit,
    statusMessage,
  };
}

/** Hitung lembar EST sesuai domain alut (udara → EST Air, laut → EST Mar). */
export function computeEstWorksheet(
  input: SruAssetInput,
  csp: LatLng,
  exitPoint: LatLng,
  aoNm2 = 0,
  route?: EstRoutePoints,
): EstWorksheetResult {
  return assetDomain(input.type) === 'udara'
    ? computeEstAirWorksheet(input, csp, exitPoint, aoNm2, route)
    : computeEstMaritimeWorksheet(input, csp, exitPoint, aoNm2, route);
}

// ============================================================================
// PATCH SEL FILE TEMPLATE ASLI (Formula_IAMSAR.xlsx — dipatch in-place)
// ============================================================================

export type EstCellPatch =
  | { ref: string; kind: 'number'; value: number; styleFrom?: string }
  | { ref: string; kind: 'text'; value: string; styleFrom?: string }
  | { ref: string; kind: 'formula'; value: string; styleFrom?: string }
  | { ref: string; kind: 'blank' };

export interface EstSheetPatch {
  /** Sheet dasar template yang dipakai/diklon. */
  baseSheet: string;
  /** Nama sheet di file output (unik, ≤31 karakter). */
  sheetName: string;
  patches: EstCellPatch[];
}

const sanitizeSheetName = (name: string, fallback: string): string => {
  const cleaned = name.replace(/[\\/?*[\]:]/g, ' ').trim();
  const base = (cleaned !== '' ? cleaned : fallback).slice(0, 31);
  return base;
};

const num = (value: number): number => Number(value.toFixed(6));

/**
 * Patch sel lembar EST AIR (template "EST Air"):
 *  - header: D5 SRU NAME, M5 CAPTAIN/PIC, D6 E (Mins), D7 V TAS, D8 V search;
 *  - S go (H11) = jarak peta pangkalan → CSP; S back (H12) = Exit Point →
 *    pangkalan (skala 1 menit peta = 1 NM — chartMinutesNm);
 *  - wiring piston/turbin: J15 (=P13) bawaan template hanya untuk piston;
 *    turbin/helikopter → H16 = 0.1 + J16 = P13 (row Turbin 10%);
 *  - reserve: N19 piston 45 / N20 turbin 30 / N21 helikopter 30;
 *  - TAF: N24 cerah 0 / N25 inter 30 / N26 tempo 60;
 *  - NOTES C40..C43 (mampu/tidak + alasan + selisih waktu).
 * Extra Fuel (P29) tidak diisi engine — diisi manual operator di Excel.
 */
export function buildEstAirSheetPatches(
  input: SruAssetInput,
  csp: LatLng,
  exitPoint: LatLng,
  aoNm2 = 0,
  index = 0,
): EstSheetPatch {
  const result = computeEstAirWorksheet(input, csp, exitPoint, aoNm2);
  const engine = estEngineType(input);
  const patches: EstCellPatch[] = [];
  const sruName = input.name.trim();
  const pic = (input.pic ?? '').trim();

  if (sruName !== '') patches.push({ ref: 'D5', kind: 'text', value: sruName, styleFrom: 'C5' });
  if (pic !== '') patches.push({ ref: 'M5', kind: 'text', value: pic, styleFrom: 'L5' });
  patches.push({ ref: 'D6', kind: 'number', value: num(result.enduranceMinutes), styleFrom: 'E6' });
  patches.push({ ref: 'D7', kind: 'number', value: num(input.transitSpeedKts), styleFrom: 'E7' });
  patches.push({ ref: 'D8', kind: 'number', value: num(input.searchSpeedKts), styleFrom: 'E8' });
  patches.push({ ref: 'H11', kind: 'number', value: num(result.transitGoDistanceNm), styleFrom: 'I11' });
  patches.push({ ref: 'H12', kind: 'number', value: num(result.transitBackDistanceNm), styleFrom: 'I12' });

  // Variable transit — J15 bawaan template sudah =P13 (piston). Turbin/
  // helikopter memakai baris Turbin 10% (H16 = 0.1, J16 = P13), J15 dikosongkan.
  if (engine === 'piston') {
    patches.push({ ref: 'J16', kind: 'blank' });
    patches.push({ ref: 'N19', kind: 'number', value: 45, styleFrom: 'N16' });
  } else if (engine === 'turbine' || engine === 'helicopter') {
    patches.push({ ref: 'J15', kind: 'blank' });
    patches.push({ ref: 'H16', kind: 'number', value: 0.1, styleFrom: 'H15' });
    patches.push({ ref: 'J16', kind: 'formula', value: 'P13', styleFrom: 'J15' });
    patches.push({ ref: engine === 'turbine' ? 'N20' : 'N21', kind: 'number', value: 30, styleFrom: 'N16' });
  }

  // TAF — isi sel menit kondisi yang dipilih (paritas master OSE Formula).
  if (input.tafCondition === 'cerah') patches.push({ ref: 'N24', kind: 'number', value: 0, styleFrom: 'N16' });
  if (input.tafCondition === 'inter') patches.push({ ref: 'N25', kind: 'number', value: 30, styleFrom: 'N16' });
  if (input.tafCondition === 'tempo') patches.push({ ref: 'N26', kind: 'number', value: 60, styleFrom: 'N16' });

  // NOTES (B40 "NOTES   :" → teks mulai C40, maks 4 baris hingga C43).
  result.notes.slice(0, 4).forEach((line, i) => {
    patches.push({ ref: `C${40 + i}`, kind: 'text', value: line, styleFrom: 'B40' });
  });

  return {
    baseSheet: EST_AIR_BASE_SHEET,
    sheetName: index === 0 ? EST_AIR_BASE_SHEET : sanitizeSheetName(`${EST_AIR_BASE_SHEET} ${index + 1}`, EST_AIR_BASE_SHEET),
    patches,
  };
}

/**
 * Patch sel lembar EST MARITIME (template "EST Mar"):
 *  - header: D5 SRU NAME (merge D5:H5), M5 CAPTAIN/PIC (merge M5:P5),
 *    D6 E (Mins), D7 SPEED V, D8 V search, M8 SPACING S (merge M8:N8);
 *  - S go (H11) / S back (H12) = jarak peta (1 menit peta = 1 NM);
 *  - TSF P17 = =P13 bawaan template (Tr Go + Tr Back — paritas engine laut);
 *  - NOTES C25..C27.
 * Extra Fuel (P15) tidak diisi engine — diisi manual operator di Excel.
 */
export function buildEstMarSheetPatches(
  input: SruAssetInput,
  csp: LatLng,
  exitPoint: LatLng,
  aoNm2 = 0,
  index = 0,
): EstSheetPatch {
  const result = computeEstMaritimeWorksheet(input, csp, exitPoint, aoNm2);
  const patches: EstCellPatch[] = [];
  const sruName = input.name.trim();
  const pic = (input.pic ?? '').trim();

  if (sruName !== '') patches.push({ ref: 'D5', kind: 'text', value: sruName, styleFrom: 'C5' });
  if (pic !== '') patches.push({ ref: 'M5', kind: 'text', value: pic, styleFrom: 'L5' });
  patches.push({ ref: 'D6', kind: 'number', value: num(result.enduranceMinutes), styleFrom: 'C6' });
  patches.push({ ref: 'D7', kind: 'number', value: num(input.transitSpeedKts), styleFrom: 'C7' });
  patches.push({ ref: 'D8', kind: 'number', value: num(input.searchSpeedKts), styleFrom: 'C8' });
  patches.push({ ref: 'M8', kind: 'number', value: num(input.sweepWidthNm), styleFrom: 'L8' });
  patches.push({ ref: 'H11', kind: 'number', value: num(result.transitGoDistanceNm), styleFrom: 'L11' });
  patches.push({ ref: 'H12', kind: 'number', value: num(result.transitBackDistanceNm), styleFrom: 'L12' });

  result.notes.slice(0, 3).forEach((line, i) => {
    patches.push({ ref: `C${25 + i}`, kind: 'text', value: line, styleFrom: 'B25' });
  });

  return {
    baseSheet: EST_MAR_BASE_SHEET,
    sheetName: index === 0 ? EST_MAR_BASE_SHEET : sanitizeSheetName(`${EST_MAR_BASE_SHEET} ${index + 1}`, EST_MAR_BASE_SHEET),
    patches,
  };
}
