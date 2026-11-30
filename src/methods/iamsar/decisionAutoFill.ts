/**
 * AUTO-FILL KEPUTUSAN IAMSAR — Pusat Keputusan mengisi kekosongan otomatis
 * (permintaan operator: "rekomendasi dan opsi lain kalau di klik dan disimpan
 * pada notifikasi keputusan user, langsung otomatis mengisi kekosongan semua
 * isian worksheet atau keputusan user lain yang masih kosong").
 *
 * SUMBER NILAI (semua terverifikasi — TANPA angka rekaan):
 *  - Worksheet lain      : datum (G.1-G.3, F.1), ASWDVe (ASW), S (EA baris 10),
 *                          endpoint base line (ea.left/right Lat-Lng), Alokasi
 *                          Aset (home base, V transit/cari, sweep width),
 *                          waktu keberangkatan (depTimeByAsset).
 *  - Ketentuan IAMSAR    : DD vs 4E (Fig L-2/L-3), orientasi legs sejajar arah
 *                          drift (App. L-13) = arah LKP → Titik Datum, VS semua
 *                          belokan starboard + sektor 120° (§5.5.3), radius VS
 *                          pesawat 5-20 NM / kapal 2-5 NM (§5.5.1), kondisi
 *                          sweep width ideal/normal (App. N Figure N-3/N-4),
 *                          pembagian sub-area A = V×T×S (App. L-23/L-13).
 *  - Data kasus AI       : nilai yang diekstraksi asisten masuk lewat store/
 *                          Alokasi Aset — modul ini hanya MEMBACA store.
 *
 * ATURAN MAIN (fail-closed, konsisten dengan modul lain):
 *  - HANYA field yang masih KOSONG yang diisi — keputusan planner TIDAK pernah
 *    ditimpa (aturan yang sama dengan withComputedMultiUnitDefaults).
 *  - Tidak ada data pendukung → TIDAK ada saran (suggestion dilewati, bukan
 *    dikarang) — sebab tetap tampil sebagai keputusan yang diperlukan.
 *  - Setiap saran membawa alasan + referensi IAMSAR agar planner bisa
 *    memverifikasi pada tab IAMSAR Manual.
 */

import { bearingDeg, distanceNm, type LatLng } from '../../lib/sar/sarCalculations';
import { calculateSruAsset, type SruAssetInput } from '../../lib/sar/assetAllocation';
import type { IamsarFormStore } from '../../lib/sar/iamsarFormState';
import type { IamsarEngineResults } from './forms/types';
import { iamsarLkpDatumBearing } from '../../lib/sar/iamsarPatternState';
import { parseDegText } from '../../lib/sar/iamsarWs1State';
import {
  splitIamsarSubAreas,
  type IamsarSubAreaFacility,
  type IamsarSubAreaGeom,
} from '../../lib/sar/iamsarSubAreas';
import {
  computeAssetPatternGeometry,
  effectivePlanPoints,
  emptyAssetPatternPlan,
  type IamsarAssetPatternPlan,
} from './assetPattern';
import { iamsarHemisphereFromLatitude } from './engine/wcK26';
import type { IamsarCoordinatedPatternMethod } from './multiUnit';
import {
  recommendIamsarSearchPatterns,
  getIamsarPatternInfo,
} from './patternsN';
import {
  ftFromMeters,
  parseWeatherBandN7,
  resolveIamsarTrackSpacing,
  type IamsarTrackSpacingFacility,
} from './iamsarTrackSpacing';
import {
  readIamsarAssetAllocPersist,
  writeIamsarAssetAllocPersist,
} from '../../lib/sar/iamsarAssetAllocStore';
import { deriveIamsarDatumTimeDtg } from './forms/identityHeader';

/* ============================================================
 * TIPE
 * ========================================================== */

export interface IamsarAutoFillAssetEntry {
  asset: SruAssetInput;
  plan: IamsarAssetPatternPlan | null;
  domain: 'udara' | 'laut';
  /** Waktu keberangkatan "HH:MM" dari Alokasi Aset (depTimeByAsset). */
  depTime: string;
}

/** Satu saran nilai store (worksheet/keputusan) dengan alasan + referensi. */
export interface IamsarDecisionSuggestion {
  /** Kunci store tujuan (mis. 'ea.datumKind', 'sa.fac.1.name'). */
  key: string;
  value: string;
  label: string;
  reason: string;
  reference: string;
}

/** Patch rencana pattern satu SRU — hanya field yang masih kosong. */
export interface IamsarPlanFillSuggestion {
  assetId: string;
  assetName: string;
  patch: Partial<IamsarAssetPatternPlan>;
  reasons: string[];
}

/** Patch data aset (assignedSubArea / sweepWidthNm) — hanya field yang masih kosong. */
export interface IamsarAssetPatchSuggestion {
  assetId: string;
  patch: Partial<Pick<SruAssetInput, 'assignedSubArea' | 'sweepWidthNm'>>;
  reason: string;
}

export interface IamsarAutoFillSuggestions {
  /** Saran nilai store (datumKind, fsMode, map.domain, areaShape, sa.fac.*). */
  decisions: IamsarDecisionSuggestion[];
  /** Patch rencana pattern per SRU (code, orientasi, dimensi, transit). */
  planFills: IamsarPlanFillSuggestion[];
  /** Patch data aset (assignedSubArea). */
  assetPatches: IamsarAssetPatchSuggestion[];
  /** Mode Operation Group dari jumlah SRU (null = sudah dikonfigurasi). */
  groupMode: { value: 'single' | 'multi'; reason: string } | null;
  /** Kemiringan (orientasi) search pattern: arah LKP → Titik Datum / area. */
  patternOrientationDeg: { value: number; source: string } | null;
  /** Arah putar SS/VS (VS = starboard §5.5.3; SS = default sistem). */
  turnDirection: { value: 'right' | 'left'; reason: string; reference: string } | null;
  /** Parameter sektor VS (§5.5.1/§5.5.3) bila pola VS dipilih. */
  vsSector: { sectorAngleDeg: number; sectorLegLengthNm: number; sectorLegCount: number; reason: string } | null;
  /** SRU otomatis untuk worksheet Search Pattern tunggal (bila belum pilih). */
  sruSelection: { value: string; reason: string } | null;
}

export interface IamsarAutoFillContext {
  store: IamsarFormStore;
  results: IamsarEngineResults;
  /** Entri Alokasi Aset (persist) — plan boleh null (belum dibuat). */
  entries: IamsarAutoFillAssetEntry[];
  /** CSP/Exit global persist (fallback perhitungan OSE per aset). */
  persistCsp: LatLng | null;
  persistExit: LatLng | null;
  /** Operation Group SUDAH dikonfigurasi planner (raw localStorage ada)? */
  operationGroupConfigured: boolean;
  /** Metode koordinasi CSC aktif → aircraft CS, vessel mengikuti sumbu utama. */
  coordinatedMethod: string;
}

/* ============================================================
 * HELPER KECIL
 * ========================================================== */

const isFilled = (raw: string | undefined | null): boolean => raw != null && String(raw).trim() !== '' && String(raw).trim() !== '-';

const norm360 = (deg: number): number => ((deg % 360) + 360) % 360;

/** "HH:MM" → menit sejak 00:00 (null bila tidak valid). */
export function parseHmMinutes(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((value ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** Menit sejak 00:00 → "HH:MM" (mod 24 jam). */
export function formatHmMinutes(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const min = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/* ============================================================
 * RUTE TRANSIT (garis putus-putus peta) — Tr Go = Departure → CSP,
 * Tr Back = Exit → Return (EST: Tr masuk TSF; master prompt §7/§8).
 * Fungsi MURNI — dipakai overlay peta (multi-unit & pola tunggal) dan test.
 * ========================================================== */

export const IAMSAR_TRANSIT_COLOR_GO = '#475569';
export const IAMSAR_TRANSIT_COLOR_BACK = '#a16207';

export const IAMSAR_TRANSIT_SOURCE = 'EST worksheet Tr Go/Tr Back — Tr Go = Departure → CSP, Tr Back = Exit → Return (masuk TSF/EST; garis putus-putus = rute transit, bukan area pencarian)';

export interface IamsarTransitLine {
  kind: 'Tr Go' | 'Tr Back';
  name: string;
  from: LatLng;
  to: LatLng;
  dirDegT: number;
  distNm: number;
  /** Menit tempuh @ kecepatan transit (null bila kecepatan belum ada). */
  minutes: number | null;
  color: string;
  label: string;
  /** Marker titik ujung rute (Departure untuk Tr Go, Return untuk Tr Back). */
  endpointMarker: { position: LatLng; label: string };
  source: string;
}

const fmtMapNm = (v: number): string => {
  const rounded = Math.round(v * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
};

/**
 * Bangun satu garis transit. Null bila jarak ≈ 0 (departure = CSP) —
 * tanpa garis kosong, tanpa angka rekaan.
 */
export function buildIamsarTransitLine(
  kind: 'Tr Go' | 'Tr Back',
  name: string,
  from: LatLng,
  to: LatLng,
  speedKts: number,
): IamsarTransitLine | null {
  const distNm = distanceNm(from, to);
  if (!(distNm > 0.01)) return null;
  const minutes = speedKts > 0 ? Math.round((distNm / speedKts) * 60) : null;
  const color = kind === 'Tr Go' ? IAMSAR_TRANSIT_COLOR_GO : IAMSAR_TRANSIT_COLOR_BACK;
  const dirDegT = norm360(bearingDeg(from, to));
  const label = `${kind} · ${name} - ${Math.round(dirDegT)}°/${fmtMapNm(distNm)} nm${minutes !== null ? ` · ${minutes} min` : ''}`;
  return {
    kind,
    name,
    from,
    to,
    dirDegT,
    distNm,
    minutes,
    color,
    label,
    endpointMarker: {
      position: kind === 'Tr Go' ? from : to,
      label: `${kind === 'Tr Go' ? 'Departure' : 'Return'} · ${name}`,
    },
    source: IAMSAR_TRANSIT_SOURCE,
  };
}

/* ============================================================
 * METODE KOORDINASI (dipindah dari IamsarDecisionCenter — satu
 * sumber untuk dialog & auto-fill)
 * ========================================================== */

export interface CoordinatedRecommendation {
  method: IamsarCoordinatedPatternMethod;
  reason: string;
}

/** Rekomendasi Coordinated Search Pattern dari komposisi SRU (IAMSAR Vol II
 *  §5.5.12–5.5.13 CSC air–surface; §5.5.8–5.5.10 parallel multi-unit surface;
 *  §5.5.1 Independent Sector — "an aircraft and a vessel may be used together
 *  to perform independent sector searches of the same area" = TEPAT satu
 *  aircraft dan satu vessel). KOMPOSISI dipilih agar rekomendasi sistem tidak
 *  bertentangan dengan syarat metodenya sendiri (laporan operator: sistem
 *  memilih independent-sector untuk 2 helikopter + 1 kapal lalu validator
 *  menolak komposisi itu). Komposisi tanpa pola koordinasi yang memenuhi
 *  (mis. 2 aircraft + 1 vessel pada sub-area sendiri) → null: rencana
 *  tetap tiap-SRU-sub-area-sendiri + deconfliction aircraft (§5.4.3/
 *  §7.5.4), bukan pola gabungan. */
export function recommendCoordinatedMethod(
  assetEntries: IamsarAutoFillAssetEntry[],
  patternCode: string,
): CoordinatedRecommendation | null {
  const aircraftCount = assetEntries.filter(({ domain }) => domain === 'udara').length;
  const vesselCount = assetEntries.filter(({ domain }) => domain === 'laut').length;
  if (patternCode === 'CSC') return { method: 'csc', reason: 'Pola CSC dipilih pada Search Pattern — CSC (Creeping line search, coordinated) IAMSAR §5.5.12–5.5.13.' };
  if (aircraftCount === 1 && vesselCount === 1) {
    const codes = assetEntries.map(({ plan }) => plan?.code ?? '');
    if (codes.every((code) => code === '' || code === 'VS')) {
      return { method: 'independent-sector', reason: 'Satu aircraft dan satu vessel — Independent Sector Search (Vol II §5.5.1: "an aircraft and a vessel may be used together to perform independent sector searches of the same area").' };
    }
    return null;
  }
  if (vesselCount >= 2 && aircraftCount === 0) return { method: 'surface-parallel', reason: 'Beberapa fasilitas laut tanpa aircraft — Surface Parallel Tracks (IAMSAR §5.5.8–5.5.10).' };
  if (aircraftCount >= 1 && vesselCount === 0) return { method: 'electronic-visual', reason: 'Hanya aircraft pada Alokasi Aset — kombinasi deteksi electronic + visual.' };
  return null;
}

/* ============================================================
 * SARAN KEPUTUSAN STORE (hanya bila field masih kosong)
 * ========================================================== */

/**
 * Jenis datum (ea.datumKind) dari kondisi engine Datum:
 *  - endpoint base line ea.left/right terisi → 'line' (App. L-13);
 *  - DD > 0 tanpa base line → datum menyebar divergence → 'leeway' (App. L-12);
 *  - datum tunggal (DD ≈ 0) → 'point'.
 */
export function recommendIamsarDatumKind(
  store: IamsarFormStore,
  results: IamsarEngineResults,
): IamsarDecisionSuggestion | null {
  if (isFilled(store.values['ea.datumKind'])) return null;
  const leftLat = parseDegText(store.values['ea.leftLat'] ?? '');
  const leftLng = parseDegText(store.values['ea.leftLng'] ?? '');
  const rightLat = parseDegText(store.values['ea.rightLat'] ?? '');
  const rightLng = parseDegText(store.values['ea.rightLng'] ?? '');
  if (leftLat !== null && leftLng !== null && rightLat !== null && rightLng !== null) {
    return {
      key: 'ea.datumKind', value: 'line', label: 'Line Datum',
      reason: 'Endpoint base line terisi pada worksheet EA (left/right Lat-Lng) — area menyebar sepanjang datum line.',
      reference: 'IAMSAR Vol II App. L-13 (line datum)',
    };
  }
  const ddNm = results.datum?.ddNm ?? null;
  const datumExists = Boolean(results.datum?.datumLeft || results.datum?.datumRight);
  if (datumExists && ddNm !== null && ddNm > 0.05) {
    return {
      key: 'ea.datumKind', value: 'leeway', label: 'Area Datum (leeway)',
      reason: `Divergence leeway menghasilkan dua datum terpisah (DD ${ddNm.toFixed(1)} NM > 0, Datum F.1/G.3) — datum menyebar mengikuti drift angin.`,
      reference: 'IAMSAR Vol II App. L-12 (datum distribution — Fig L-2/L-3)',
    };
  }
  if (datumExists) {
    return {
      key: 'ea.datumKind', value: 'point', label: 'Point Datum',
      reason: 'Datum tunggal terhitung pada Worksheet Datum (G.1) tanpa pemisahan divergence berarti — satu perkiraan posisi.',
      reference: 'IAMSAR Vol II App. L-11 / §5.5.4 (point datum)',
    };
  }
  return null;
}

/**
 * Kondisi sweep width (ea.fsMode) dari indikator lingkungan: arus angin
 * efektif ASWDVe (worksheet ASW) + TAF alut udara. Ideal = laut tenang
 * (ASWDVe kecil) tanpa cuaca menurun; selain itu normal (App. N).
 */
export function recommendIamsarFsMode(
  store: IamsarFormStore,
  results: IamsarEngineResults,
  entries: IamsarAutoFillAssetEntry[],
): IamsarDecisionSuggestion | null {
  if (isFilled(store.values['ea.fsMode'])) return null;
  const aswdVeKts = results.datumInput?.aswdVeKts ?? null;
  if (aswdVeKts === null) return null;
  const degradedTaf = entries.some(({ asset, domain }) =>
    domain === 'udara' && (asset.tafCondition === 'inter' || asset.tafCondition === 'tempo'));
  const value = aswdVeKts < 0.5 && !degradedTaf ? 'ideal' : 'normal';
  return {
    key: 'ea.fsMode', value, label: value === 'ideal' ? 'Ideal conditions' : 'Normal conditions',
    reason: `Arus angin efektif ASWDVe ${aswdVeKts.toFixed(2)} kts (worksheet ASW/ASWDVe)${degradedTaf ? ' + TAF INTER/TEMPO alut udara' : ''} → kondisi ${value}.`,
    reference: 'IAMSAR Vol II App. N — Figure N-3/N-4 (ideal vs normal conditions)',
  };
}

/** Domain peta (map.domain): ada SRU laut → media peta laut. */
export function recommendIamsarMapDomain(
  store: IamsarFormStore,
  entries: IamsarAutoFillAssetEntry[],
): IamsarDecisionSuggestion | null {
  if (isFilled(store.values['map.domain'])) return null;
  const hasVessel = entries.some(({ domain }) => domain === 'laut');
  if (!hasVessel) return null;
  return {
    key: 'map.domain', value: 'laut', label: 'Peta laut',
    reason: 'Alokasi Aset memuat SRU laut — media plot utama mengikuti area operasi maritim.',
    reference: 'IAMSAR Vol III (UPS/media) — media mengikuti area operasi',
  };
}

/**
 * Bentuk area leeway (ea.areaShape) dari aturan tercetak App. L-12:
 * DD < 4E → single rectangle (Fig L-2); DD > 4E → two squares (Fig L-3).
 */
export function recommendIamsarAreaShape(
  store: IamsarFormStore,
  results: IamsarEngineResults,
  datumKind: string,
): IamsarDecisionSuggestion | null {
  if (datumKind !== 'leeway' || isFilled(store.values['ea.areaShape'])) return null;
  const ddNm = results.datum?.ddNm ?? null;
  const eNm = results.datum?.e?.E ?? null;
  if (ddNm === null || eNm === null || !(eNm > 0)) return null;
  const value = ddNm < 4 * eNm ? 'rectangle' : 'squares';
  return {
    key: 'ea.areaShape', value, label: value === 'rectangle' ? 'Rectangle — satu kotak panjang' : 'Two squares — dua kotak',
    reason: `DD ${ddNm.toFixed(1)} NM vs 4×E ${(4 * eNm).toFixed(1)} NM → ${value === 'rectangle' ? 'single rectangle (Fig L-2)' : 'two squares (Fig L-3)'}.`,
    reference: 'IAMSAR Vol II App. L-12 (teks/caption Fig L-2/L-3)',
  };
}

/**
 * Kemiringan (orientasi) search pattern — permintaan operator: dari arah
 * LKP → Titik Datum. Prioritas: orientasi search area (ea.orientation, yang
 * sendirinya otomatis dari arah drift) → fallback arah LKP → Datum langsung
 * (iamsarLkpDatumBearing). Null bila tidak ada sumber.
 */
export function recommendIamsarPatternOrientation(
  store: IamsarFormStore,
  results: IamsarEngineResults,
): { value: number; source: string } | null {
  const eaRaw = parseFloat((store.values['ea.orientation'] ?? '').trim());
  if (Number.isFinite(eaRaw) && eaRaw >= 0 && eaRaw < 360) {
    return { value: norm360(eaRaw), source: 'orientasi search area (ea.orientation — legs sejajar arah drift, App. L-13)' };
  }
  const bearing = iamsarLkpDatumBearing(store, results).bearingDegT;
  if (bearing !== null) {
    return { value: norm360(bearing), source: 'arah LKP → Titik Datum (kemiringan mengikuti arah drift — App. L-13)' };
  }
  return null;
}

/* ============================================================
 * SUB-AREA (sa.enabled + sa.fac.*) — pembagian area per SRU
 * ========================================================== */

/**
 * Saran pembagian sub-area: aktifkan panel Sub-area (sa.enabled) + isi
 * fasilitas dari data Alokasi Aset (nama, V cari, S sweep width, T = EST
 * on-scene × 85%). Hanya field kosong yang diisi.
 */
export function recommendIamsarSubAreaFill(
  store: IamsarFormStore,
  results: IamsarEngineResults,
  entries: IamsarAutoFillAssetEntry[],
  persistCsp: LatLng | null,
  persistExit: LatLng | null,
): IamsarDecisionSuggestion[] {
  const suggestions: IamsarDecisionSuggestion[] = [];
  if (entries.length === 0 || entries.length > 4) return suggestions;
  if (!(results.ea?.lengthNm && results.ea.widthNm)) return suggestions;
  if (!isFilled(store.values['sa.enabled'])) {
    suggestions.push({
      key: 'sa.enabled', value: 'ya', label: 'Aktifkan pembagian sub-area',
      reason: `Area ${results.ea.lengthNm.toFixed(1)} × ${results.ea.widthNm.toFixed(1)} NM dengan ${entries.length} SRU — pembagian per fasilitas A = V×T×S.`,
      reference: 'IAMSAR Vol II App. L-23/L-13 (sub-area per fasilitas)',
    });
  }
  entries.slice(0, 4).forEach(({ asset }, idx) => {
    const i = idx + 1;
    if (!isFilled(store.values[`sa.fac.${i}.name`])) {
      suggestions.push({
        key: `sa.fac.${i}.name`, value: asset.name, label: `Fasilitas ${i} = ${asset.name}`,
        reason: 'Nama fasilitas dari lembar Alokasi Aset (pemilik rencana pattern).',
        reference: 'IAMSAR Vol II App. L-23 (identity of facility)',
      });
    }
    if (!isFilled(store.values[`sa.fac.${i}.v`]) && asset.searchSpeedKts > 0) {
      suggestions.push({
        key: `sa.fac.${i}.v`, value: String(asset.searchSpeedKts), label: `V ${asset.name} = ${asset.searchSpeedKts} kt`,
        reason: 'Kecepatan cari (V) dari lembar Alokasi Aset.',
        reference: 'IAMSAR Vol II App. L-23 baris 3 (speed of the search facility)',
      });
    }
    if (!isFilled(store.values[`sa.fac.${i}.s`]) && asset.sweepWidthNm > 0) {
      suggestions.push({
        key: `sa.fac.${i}.s`, value: String(asset.sweepWidthNm), label: `S ${asset.name} = ${asset.sweepWidthNm} NM`,
        reason: 'Track spacing S rencana dari lembar Alokasi Aset (fallback sweep width aset).',
        reference: 'IAMSAR Vol II App. L-23 baris 10 (nearest assignable track spacing)',
      });
    }
    if (!isFilled(store.values[`sa.fac.${i}.t`]) && persistCsp && persistExit) {
      const calc = calculateSruAsset(asset, persistCsp, persistExit);
      if (calc.effectiveSearchHours > 0) {
        suggestions.push({
          key: `sa.fac.${i}.t`, value: calc.effectiveSearchHours.toFixed(2), label: `T ${asset.name} = ${calc.effectiveSearchHours.toFixed(2)} jam`,
          reason: `Endurance efektif on-scene = (endurance − TSF) × 85% (TSF ${calc.totalSafetyFuelMinutes?.toFixed(0) ?? '—'} menit).`,
          reference: 'IAMSAR Vol III EST — on-scene endurance × 85% (App. L-23 baris 6)',
        });
      }
    }
  });
  return suggestions;
}

/* ============================================================
 * TRACK SPACING S DARI TABEL/KURVA IAMSAR (permintaan operator:
 * nilai S tidak menyusahkan user — dari Tabel App. N + EA baris 9/10;
 * worksheet Alokasi Aset memakai S + jarak transit S go/S back untuk
 * TSF → OSE, dan OSE diteruskan ke worksheet Zta)
 * ========================================================== */

/**
 * Rantai S per fasilitas dari kondisi worksheet + Alokasi Aset — hasil penuh
 * (pilihan + alasan) untuk chip Pusat Keputusan dan saran auto-fill. MURNI.
 */
/** Band N-7 dari pengamatan angin/sea state — paritas kartu WS2
 *  (IamsarSweepWidthWorksheet.n7BandFromWindSea): angin & sea saling
 *  mengapit → band; konflik (beda band) → null (planner memutuskan). MURNI. */
function n7BandFromWindSeaObservation(
  windKts: number | null,
  seaM: number | null,
): 'calm' | 'moderate' | 'severe' | null {
  const wind = windKts === null ? null : windKts > 25 ? 'severe' : windKts > 15 ? 'moderate' : 'calm';
  const sea = seaM === null ? null : seaM > 1.524 ? 'severe' : seaM > 0.9144 ? 'moderate' : 'calm';
  if (wind && sea && wind !== sea) return null;
  return (wind ?? sea ?? null) ?? null;
}

export function iamsarTrackSpacingFacilityResults(
  store: IamsarFormStore,
  results: IamsarEngineResults,
  entries: IamsarAutoFillAssetEntry[],
): IamsarTrackSpacingFacility[] {
  const env = {
    objectText: `${store.values['id.searchObject'] ?? ''} ${store.values['lw.entry'] ?? ''}`.trim(),
    visibilityNm: numberOrNull(store.values['zta.visNm']),
    // Band N-7: keputusan zta.weather → fallback angin/sea state (laporan
    // operator "search altitude belum auto-select"): kartu WS2 memakai band
    // dari angin/sea state (n7BandFromWindSea: >25 kt severe, >15 kt moderate,
    // sea >1.524 m severe, >0.9144 m moderate), tetapi rantai S/altitude di
    // sini dulu HANYA membaca zta.weather — kasus dengan angin 20 kt tanpa
    // keputusan zta.weather gagal fail-closed → seed r7 dan auto-adopt
    // altitude Alokasi Aset tidak pernah berjalan. Paritas kartu: band
    // berkonflik (angin ≠ sea) tetap null → planner memutuskan.
    weatherBand: parseWeatherBandN7(store.values['zta.weather']) ?? n7BandFromWindSeaObservation(
      numberOrNull(store.values['zta.windSpeedKts']),
      numberOrNull(store.values['zta.seaStateM']),
    ),
  };
  const facilities = entries.slice(0, 5).map(({ asset, plan, domain }, idx) => {
    // Kolom EA fasilitas (plan.eaColumn menang; fallback urutan daftar).
    const column = Math.min(5, Math.max(1, plan?.eaColumn || idx + 1));
    const ztaW = results.zta?.columns[column - 1]?.wNm ?? null;
    const authoritativeWNm = ztaW !== null && ztaW > 0 ? ztaW : null;
    const altitudeFt = plan?.searchAltitudeM != null && plan.searchAltitudeM > 0
      ? ftFromMeters(plan.searchAltitudeM)
      : numberOrNull(store.values[`zta.c${column}.r7`]);
    return {
      facilityId: asset.id,
      name: asset.name,
      domain,
      assetType: String(asset.type),
      searchSpeedKts: asset.searchSpeedKts,
      altitudeFt,
      coNm: results.ea?.co ?? null,
      authoritativeWNm,
      eaColumn: column,
      currentSNm: numberOrNull(store.values[`ea.c${column}.s`]),
    };
  });
  return resolveIamsarTrackSpacing(env, facilities);
}

/** Band altitude udara dengan W terbesar (deterministik) — null bila nihil. */
export function pickIamsarAltitudeForLookup(
  facility: IamsarTrackSpacingFacility,
): { altitudeFt: number; altitudeM: number; wNm: number | null; recommendedNm: number | null; sources: string[] } | null {
  if (!facility.needsAltitude) return null;
  const valid = facility.altitudeAlternatives.filter((a) => a.recommendedNm !== null);
  if (valid.length === 0) return null;
  const best = valid.reduce((acc, a) => ((a.wNm ?? 0) > (acc.wNm ?? 0) ? a : acc));
  return { altitudeFt: best.altitudeFt, altitudeM: best.altitudeM, wNm: best.wNm, recommendedNm: best.recommendedNm, sources: best.sources };
}

/**
 * SEED SEARCH ALTITUDE LEVEL STORE (bug laporan operator "search altitude
 * masih belum di otomatisasi oleh sistem" — efek auto-fill di kartu WS2 tidak
 * selalu berjalan): untuk setiap fasilitas UDARA yang memerlukan altitude
 * (Tabel N-5/N-6) dengan kolom Zta baris 7 KOSONG, tulis pilihan sistem =
 * baris altitude dengan Corrected Sweep Width (W) TERBESAR — sumber sama
 * dengan badge rekomendasi WS2. MURNI: hanya kolom kosong yang diisi,
 * keputusan planner TIDAK pernah ditimpa; tanpa baris sah → tanpa seed
 * (fail-closed). Return values BARU bila ada seed, null bila tidak ada.
 */
export function seedIamsarSearchAltitudeValues(
  store: IamsarFormStore,
  results: IamsarEngineResults,
  entries: IamsarAutoFillAssetEntry[],
): Record<string, string> | null {
  const facilities = iamsarTrackSpacingFacilityResults(store, results, entries);
  const updates: Record<string, string> = {};
  facilities.forEach((facility) => {
    if (facility.domain !== 'udara' || !facility.needsAltitude) return;
    const key = `zta.c${facility.eaColumn}.r7`;
    if ((store.values[key] ?? '').trim() !== '' || updates[key]) return;
    const pick = pickIamsarAltitudeForLookup(facility);
    if (!pick) return;
    updates[key] = String(pick.altitudeFt);
  });
  if (Object.keys(updates).length === 0) return null;
  return { ...store.values, ...updates };
}

/**
 * SEED IDENTITAS KOLOM L-1 (baris 1 "Search sub-area designation" & baris 2
 * "Search facility assigned" — laporan operator "worksheet Zta ada yang masih
 * kosong nilainya"): fallback POSISI engine (iamsarAllocColumnOrder →
 * ztaColumnInputs) sudah memasangkan aset Alokasi Aset ke kolom tanpa
 * identitas, tetapi hasilnya hanya hidup di `results.zta` — field store r1/r2
 * yang dirender worksheet tetap kosong. Seed ini MENULIS balik identitas
 * kolom yang sudah terpasang engine: r2 = nama/call sign alut (assetName),
 * r1 = designation sub-area yang ditugaskan (assignedSubArea). MURNI: hanya
 * kolom kosong yang diisi (aturan b.2 — ketikan operator/AI tidak pernah
 * ditimpa); kolom tanpa alokasi dibiarkan kosong (fail-closed).
 */
export function seedIamsarZtaIdentityValues(
  store: IamsarFormStore,
  results: IamsarEngineResults,
): Record<string, string> | null {
  const updates: Record<string, string> = {};
  (results.zta?.columns ?? []).forEach((col, idx) => {
    const c = idx + 1;
    if (!col.allocation) return;
    const name = (col.allocation.assetName ?? '').trim();
    const desig = (col.allocation.assignedSubArea ?? '').trim();
    const r2Key = `zta.c${c}.r2`;
    const r1Key = `zta.c${c}.r1`;
    if (name !== '' && (store.values[r2Key] ?? '').trim() === '' && updates[r2Key] === undefined) {
      updates[r2Key] = name;
    }
    if (desig !== '' && (store.values[r1Key] ?? '').trim() === '' && updates[r1Key] === undefined) {
      updates[r1Key] = desig;
    }
  });
  if (Object.keys(updates).length === 0) return null;
  return { ...store.values, ...updates };
}

/**
 * SEED PEMECAHAN USAHA L-4 Widely diverging datums (laporan operator "worksheet
 * Datum Diverging ada yang masih kosong nilainya"): baris 5.a/5.b adalah
 * input operator tanpa nilai awal, padahal Zta (baris 1) sudah tersedia.
 * Seed ini mengisi baris 5.a/5.b yang KOSONG DUA-DUANYA dengan pemecahan
 * ekuilibrum Zta/2 (dibulatkan 2 desimal; 5.b = Zta − 5.a agar jumlah 5.c
 * PERSIS baris 1 — tanpa mismatch validasi). Pemecahan proporsional lain
 * tetap bisa diketik planner — ketikan SELALU menang; salah satu 5.a/5.b
 * sudah terisi → tanpa seed (fail-closed, tidak menebak sisanya).
 */
export function seedIamsarWddSplitValues(
  store: IamsarFormStore,
  results: IamsarEngineResults,
): Record<string, string> | null {
  const zta = results.wdd?.ztaReadback ?? null;
  if (zta === null || zta <= 0) return null;
  const leftKey = 'wdd.5a';
  const rightKey = 'wdd.5b';
  if ((store.values[leftKey] ?? '').trim() !== '' || (store.values[rightKey] ?? '').trim() !== '') {
    return null;
  }
  const half = Math.round((zta / 2) * 100) / 100;
  const right = Math.round((zta - half) * 100) / 100;
  return {
    ...store.values,
    [leftKey]: String(half),
    [rightKey]: String(right),
  };
}

/**
 * SEED FATIGUE CORRECTION FACTOR L-1 baris 11 (laporan operator "worksheet
 * Zta masih ada yang kosong, padahal kondisi observer ada di soal kasus" +
 * "buat angka default untuk fatigue nilainya 1.0 (editable oleh user)"):
 * sel `zta.c{c}.r11` yang KOSONG pada kolom ber-alokasi diisi default 1.0 —
 * observer fresh (kondisi di soal kasus) → ff = 1.0 persis panduan IAMSAR
 * (fatigue tidak signifikan → faktor 1.0; engine podEffort juga memakai
 * ff = 1.0 implisit sehingga W/Z TIDAK berubah). Ketikan planner SELALU
 * menang (aturan b.2 — hanya sel kosong yang diisi); nilai ter-seed tetap
 * EDITABLE di worksheet. Kolom tanpa alokasi dibiarkan kosong (fail-closed).
 */
export function seedIamsarZtaFatigueValues(
  store: IamsarFormStore,
  results: IamsarEngineResults,
): Record<string, string> | null {
  const updates: Record<string, string> = {};
  (results.zta?.columns ?? []).forEach((col, idx) => {
    const c = idx + 1;
    const hasAllocation = col.allocation != null;
    const hasIdentity =
      (store.values[`zta.c${c}.r1`] ?? '').trim() !== '' ||
      (store.values[`zta.c${c}.r2`] ?? '').trim() !== '';
    if (!hasAllocation && !hasIdentity) return;
    const key = `zta.c${c}.r11`;
    if ((store.values[key] ?? '').trim() !== '' || updates[key] !== undefined) return;
    updates[key] = '1.0';
  });
  if (Object.keys(updates).length === 0) return null;
  return { ...store.values, ...updates };
}

/**
 * SEED KURVA POD TRIAL L-18 (lingkaran I/P baris 7/12/17): keputusan
 * `eg.t{n}.mode` yang KOSONG di-seed default 'P' (Normal — 1−e^(−C), rumus
 * tercetak pada form; kondisi kasus latihan umumnya bukan ideal) supaya
 * rantai POS → best trial → Ao/Co/So mengalir tanpa ketikan ulang. Seed hanya
 * bila Zta sudah tersedia (rantai trial hidup); lingkaran operator TIDAK
 * pernah ditimpa (hanya kunci kosong).
 */
export function seedIamsarEgTrialModeValues(
  store: IamsarFormStore,
  results: IamsarEngineResults,
): Record<string, string> | null {
  const zta = results.eg?.ztaNm2 ?? null;
  if (zta === null || zta <= 0) return null;
  const updates: Record<string, string> = {};
  ([1, 2, 3] as const).forEach((n) => {
    const key = `eg.t${n}.mode`;
    if ((store.values[key] ?? '').trim() !== '') return;
    updates[key] = 'P';
  });
  if (Object.keys(updates).length === 0) return null;
  return { ...store.values, ...updates };
}

/**
 * Rekomendasi S FINAL satu fasilitas — satu sumber untuk chip Pusat Keputusan,
 * patch aset, DAN auto-adopt lembar Alokasi Aset (laporan operator "nilai S
 * belum muncul"): W authoritative/lookup utama menang; alut udara TANPA
 * altitude memakai pilihan per-altitude (baris N-5/N-6 dengan W terbesar).
 * Return null = rantai tabel belum dapat menghasilkan S (fail-closed).
 */
export function iamsarFacilityRecommendedSNm(
  facility: IamsarTrackSpacingFacility,
): { sNm: number; altitudePick: ReturnType<typeof pickIamsarAltitudeForLookup> } | null {
  const pick = pickIamsarAltitudeForLookup(facility);
  const sNm = facility.recommendedNm ?? pick?.recommendedNm ?? null;
  return sNm !== null && sNm > 0 ? { sNm, altitudePick: pick } : null;
}

/* ============================================================
 * AGREGATOR UTAMA — kumpulkan SEMUA saran (hanya-empty)
 * ========================================================== */

/**
 * Hitung seluruh saran auto-fill dari kondisi worksheet + Alokasi Aset.
 * MURNI — tidak menulis state; pemanggil (Pusat Keputusan) yang menerapkan.
 */
export function buildIamsarAutoFillSuggestions(ctx: IamsarAutoFillContext): IamsarAutoFillSuggestions {
  const { store, results, entries, persistCsp, persistExit, operationGroupConfigured } = ctx;
  const decisions: IamsarDecisionSuggestion[] = [];

  // 1) Jenis datum → menentukan saran turunan lain.
  const datumSuggestion = recommendIamsarDatumKind(store, results);
  const datumKind = datumSuggestion?.value ?? (store.values['ea.datumKind'] ?? '').trim();
  if (datumSuggestion) decisions.push(datumSuggestion);
  if (datumKind) {
    const fsMode = recommendIamsarFsMode(store, results, entries);
    if (fsMode) decisions.push(fsMode);
    const domain = recommendIamsarMapDomain(store, entries);
    if (domain) decisions.push(domain);
    const shape = recommendIamsarAreaShape(store, results, datumKind);
    if (shape) decisions.push(shape);
  }

  // 2) Kemiringan pola (arah LKP → Datum / orientasi area).
  const patternOrientationDeg = recommendIamsarPatternOrientation(store, results);

  // 3) Rekomendasi pola dari data worksheet (katalog §5.5).
  const recommendedPatternCode = (() => {
    const list = recommendIamsarSearchPatterns({
      datumKind,
      datumAvailable: Boolean(results.datum?.datumLeft || results.datum?.datumRight),
      areaLengthNm: results.ea?.lengthNm ?? 0,
      areaWidthNm: results.ea?.widthNm ?? 0,
      aircraftCount: entries.filter(({ domain }) => domain === 'udara').length,
      vesselCount: entries.filter(({ domain }) => domain === 'laut').length,
    });
    return list.find((item) => item.fit === 'recommended')?.code ?? null;
  })();

  // 4) Sub-area: aktifkan + isi fasilitas dari Alokasi Aset / EST.
  const subAreaSuggestions = recommendIamsarSubAreaFill(store, results, entries, persistCsp, persistExit);
  decisions.push(...subAreaSuggestions);

  // 4b) Track spacing S (EA baris 10) dari tabel/kurva IAMSAR — pilihan
  //     "nearest assignable" terhitung; HANYA kolom KOSONG yang diisi
  //     (keputusan planner menang). S makanan rantai OSE: S + jarak transit
  //     go/back (lembar EST) → TSF → OSE → Zta.
  const planFills: IamsarPlanFillSuggestion[] = [];
  const assetPatches: IamsarAssetPatchSuggestion[] = [];
  const spacingFacilities = iamsarTrackSpacingFacilityResults(store, results, entries);
  for (const facility of spacingFacilities) {
    const storeKey = `ea.c${facility.eaColumn}.s`;
    if (!isFilled(store.values[storeKey])) {
      const altitudePick = pickIamsarAltitudeForLookup(facility);
      const recommended = facility.recommendedNm ?? altitudePick?.recommendedNm ?? null;
      if (recommended !== null) {
        decisions.push({
          key: storeKey,
          value: String(recommended),
          label: `S ${facility.name} = ${recommended} NM (EA baris 10, kolom ${facility.eaColumn})`,
          reason: altitudePick
            ? `Lookup Tabel App. N untuk alut udara memakai baris altitude: dipilih ${altitudePick.altitudeM} m (${altitudePick.altitudeFt} ft — baris dengan W terbesar). ${altitudePick.sources.join(' ')} So = W/Co (EA baris 9) → S nearest assignable = ${recommended} NM.`
            : `Nilai dari tabel/kurva IAMSAR: ${facility.sources.join(' ') || 'W = Zta baris 12'} So = W/Co (EA baris 9) → S = nearest assignable ${recommended} NM (EA baris 10).`,
          reference: 'IAMSAR Vol II — App. N (Tabel Wu/fw/fv) + App. L-7/L-8 baris 8-10',
        });
      }
    }
    // S aset (Alokasi Aset) otomatis dari rantai yang sama — worksheet EST
    // memakai S ini untuk A = (OSE/60) × V cari × S.
    // PERBAIKAN "S aset belum muncul" (laporan operator): alut udara TANPA
    // altitude tidak punya facility.recommendedNm (lookup utama gagal — butuh
    // baris altitude N-5/N-6) walau pilihan per-altitude tersedia; patch aset
    // sebelumnya mensyaratkan recommendedNm ≠ null → S aset tidak pernah
    // diisi untuk lembar udara. Sekarang memakai fallback pilihan per-altitude
    // yang SAMA dengan saran kolom EA di atas (konsisten — satu keputusan).
    const spacingAsset = entries.find((entry) => entry.asset.id === facility.facilityId)?.asset;
    const altitudePickForAsset = pickIamsarAltitudeForLookup(facility);
    const recommendedAssetS = facility.recommendedNm ?? altitudePickForAsset?.recommendedNm ?? null;
    if (spacingAsset && !(spacingAsset.sweepWidthNm > 0) && recommendedAssetS !== null) {
      assetPatches.push({
        assetId: facility.facilityId,
        patch: { sweepWidthNm: recommendedAssetS },
        reason: altitudePickForAsset
          ? `Track spacing S ${facility.name} = ${recommendedAssetS} NM dari tabel/kurva IAMSAR — baris altitude ${altitudePickForAsset.altitudeM} m (${altitudePickForAsset.altitudeFt} ft, W terbesar) ${altitudePickForAsset.sources.join(' ')}; So = W/Co → nearest assignable — dipakai lembar EST untuk A = (OSE/60) × V cari × S.`
          : `Track spacing S ${facility.name} = ${recommendedAssetS} NM dari tabel/kurva IAMSAR (${facility.sources.join(' ') || 'W = Zta baris 12'}; So = W/Co → nearest assignable) — dipakai lembar EST untuk A = (OSE/60) × V cari × S.`,
      });
    }
  }

  // 5) Geometri sub-area SETELAH saran dianggap terisi — sumber rect per SRU.
  const mergedFacilities = (() => {
    const apply = new Map(subAreaSuggestions.map((s) => [s.key, s.value]));
    const valueFor = (key: string): string => apply.get(key) ?? (store.values[key] ?? '');
    const facilities: IamsarSubAreaFacility[] = [];
    for (let i = 1; i <= 4; i += 1) {
      const name = valueFor(`sa.fac.${i}.name`).trim();
      const v = parseFloat(valueFor(`sa.fac.${i}.v`));
      const t = parseFloat(valueFor(`sa.fac.${i}.t`));
      const s = parseFloat(valueFor(`sa.fac.${i}.s`));
      if (!name && !Number.isFinite(v)) continue;
      facilities.push({
        name: name || `SRU ${i}`,
        vKts: Number.isFinite(v) ? v : 0,
        tHours: Number.isFinite(t) ? t : 0,
        sNm: Number.isFinite(s) && s > 0 ? s : null,
        soNm: results.ea?.soByColumn?.[i - 1] ?? null,
      });
    }
    return facilities;
  })();
  const areaOrientationRaw = parseFloat((store.values['ea.orientation'] ?? '').trim());
  const areaOrientation = Number.isFinite(areaOrientationRaw) && areaOrientationRaw >= 0 && areaOrientationRaw < 360
    ? areaOrientationRaw
    : (patternOrientationDeg?.value ?? null);
  const subAreas: IamsarSubAreaGeom[] = (() => {
    if (areaOrientation === null) return [];
    if (!(results.ea?.lengthNm && results.ea.widthNm)) return [];
    if (!results.datum?.datumLeft && !results.datum?.datumRight) return [];
    const datumMid = results.datum?.datumLeft && results.datum?.datumRight
      ? {
          lat: (results.datum.datumLeft.lat + results.datum.datumRight.lat) / 2,
          lng: (results.datum.datumLeft.lng + results.datum.datumRight.lng) / 2,
        }
      : results.datum?.datumLeft ?? results.datum?.datumRight ?? null;
    if (!datumMid) return [];
    const split = splitIamsarSubAreas({
      center: datumMid,
      lengthNm: results.ea.lengthNm,
      widthNm: results.ea.widthNm,
      orientationDegT: areaOrientation,
      facilities: mergedFacilities,
    });
    return split.subAreas;
  })();

  // 6) Patch rencana per SRU (hanya field kosong).
  const spacingByAsset = new Map(spacingFacilities.map((f) => [f.facilityId, f]));
  for (const { asset, plan, domain, depTime } of entries) {
    const base = plan ?? emptyAssetPatternPlan(asset.id);
    const patch: Partial<IamsarAssetPatternPlan> = {};
    const reasons: string[] = [];

    // Sub-area rect milik SRU ini (cocokkan eaColumn / nama / urutan).
    const subArea = (() => {
      if (subAreas.length === 0) return null;
      const byColumn = base.eaColumn >= 1
        ? mergedFacilities[base.eaColumn - 1]?.name ?? null : null;
      if (byColumn) {
        const hit = subAreas.find((sa) => sa.facilityName === byColumn);
        if (hit) return hit;
      }
      const byName = subAreas.find((sa) => sa.facilityName.trim().toLowerCase() === asset.name.trim().toLowerCase());
      if (byName) return byName;
      const idx = mergedFacilities.findIndex((f) => f.name.trim().toLowerCase() === asset.name.trim().toLowerCase());
      const byOrder = idx >= 0 ? subAreas.filter((sa) => sa.facilityName === mergedFacilities[idx].name)[0] ?? null : null;
      return byOrder;
    })();

    // Kode pola: CSC → aircraft CS; selain itu pola rekomendasi §5.5.
    if (base.code === '' && recommendedPatternCode) {
      if (ctx.coordinatedMethod === 'csc' && domain === 'udara') {
        patch.code = 'CS';
        reasons.push('code = CS — aircraft pada CSC (§5.5.12–5.5.13: pesawat CS, kapal menyusuri sumbu utama).');
      } else if (ctx.coordinatedMethod === 'csc' && domain === 'laut') {
        reasons.push('code dibiarkan kosong — track kapal CSC digambar dari sumbu utama CS aircraft (§5.5.13), bukan pola CS terpisah.');
      } else {
        patch.code = recommendedPatternCode;
        reasons.push(`code = ${recommendedPatternCode} — ${getIamsarPatternInfo(recommendedPatternCode).name} (${getIamsarPatternInfo(recommendedPatternCode).reference}).`);
      }
    }
    const effectiveCode = patch.code ?? base.code;

    // Orientasi pola = kemiringan otomatis (arah drift / LKP → Datum).
    if (base.orientationDeg === 0 && patternOrientationDeg) {
      patch.orientationDeg = Math.round(patternOrientationDeg.value * 10) / 10;
      reasons.push(`orientation = ${patch.orientationDeg}°T — ${patternOrientationDeg.source}.`);
    }

    // Dimensi + pusat dari rect sub-area; fallback area penuh bila 1 SRU.
    if (base.center === null && base.lengthNm === 0 && base.widthNm === 0) {
      if (subArea) {
        patch.center = subArea.center;
        patch.lengthNm = subArea.lengthNm;
        patch.widthNm = subArea.widthNm;
        reasons.push(`center/dimensi = sub-area ${subArea.designation} (${subArea.lengthNm.toFixed(1)} × ${subArea.widthNm.toFixed(1)} NM) — pembagian A = V×T×S (App. L-23).`);
      } else if (entries.length === 1 && results.ea?.lengthNm && results.ea.widthNm && areaOrientation !== null && datumMidFor(results)) {
        patch.center = datumMidFor(results)!;
        patch.lengthNm = results.ea.lengthNm;
        patch.widthNm = results.ea.widthNm;
        reasons.push('center/dimensi = kotak search area penuh (EA baris 14) — satu SRU menutup seluruh area.');
      }
    }

    // Sub-area designation + link kolom EA.
    if (subArea && (base.subAreaId === '-' || base.subAreaId === '')) {
      patch.subAreaId = subArea.designation;
      reasons.push(`subAreaId = ${subArea.designation} — designation hasil pembagian sub-area (App. L-23).`);
      if (!isFilled(asset.assignedSubArea ?? '')) {
        assetPatches.push({
          assetId: asset.id,
          patch: { assignedSubArea: subArea.designation },
          reason: `assignedSubArea = ${subArea.designation} — penugasan mengikuti pembagian sub-area (App. L-23).`,
        });
      }
    }
    if (base.eaColumn === 0 && subArea) {
      const idx = mergedFacilities.findIndex((f) => f.name === subArea.facilityName);
      if (idx >= 0) {
        patch.eaColumn = idx + 1;
        reasons.push(`eaColumn = ${idx + 1} — S final diambil dari baris 10 kolom EA fasilitas ini.`);
      }
    }

    // Rute transit: departure/return default pangkalan + V transit aset.
    if (base.departurePos === null && asset.homeBasePos) {
      patch.departurePos = asset.homeBasePos;
      patch.departureName = asset.homeBaseName || 'Pangkalan';
      reasons.push(`departure = ${asset.homeBaseName || 'pangkalan'} (Alokasi Aset — Tr Go = departure → CSP).`);
    }
    if (base.returnPos === null && asset.homeBasePos) {
      patch.returnPos = asset.homeBasePos;
      patch.returnName = asset.homeBaseName || 'Pangkalan';
      reasons.push(`return = ${asset.homeBaseName || 'pangkalan'} (Alokasi Aset — Tr Back = exit → return).`);
    }
    if (base.transitSpeedGoKts === 0 && asset.transitSpeedKts > 0) {
      patch.transitSpeedGoKts = asset.transitSpeedKts;
      reasons.push(`V transit Go = ${asset.transitSpeedKts} kt (V jelajah Alokasi Aset — bukan V cari).`);
    }
    if (base.transitSpeedBackKts === 0 && asset.transitSpeedKts > 0) {
      patch.transitSpeedBackKts = asset.transitSpeedKts;
      reasons.push(`V transit Back = ${asset.transitSpeedKts} kt (V jelajah Alokasi Aset).`);
    }

    // Altitude cari (udara) dari baris altitude Tabel N-5/N-6 — lookup Wu
    // fail-closed tanpa altitude; dipilih baris dengan W terbesar
    // (deterministik, dari tabel — bukan angka rekaan).
    const spacingFacility = spacingByAsset.get(asset.id);
    if (domain === 'udara' && base.searchAltitudeM === 0 && spacingFacility?.needsAltitude) {
      const altitudePick = pickIamsarAltitudeForLookup(spacingFacility);
      if (altitudePick && altitudePick.altitudeM > 0) {
        patch.searchAltitudeM = altitudePick.altitudeM;
        reasons.push(`searchAltitude = ${altitudePick.altitudeM} m (${altitudePick.altitudeFt} ft) — baris altitude Tabel N-5/N-6 dengan W terbesar (${altitudePick.wNm ?? '—'} NM) yang dibutuhkan lookup Wu (tanpa altitude, Wu fail-closed).`);
      }
    }

    // Arah putar SS/VS.
    if (effectiveCode === 'SS' || effectiveCode === 'VS') {
      const lat = results.datum?.datumLeft?.lat ?? results.datum?.datumRight?.lat ?? null;
      const hemi = iamsarHemisphereFromLatitude(lat);
      if (base.turnDirection === '') {
        if (effectiveCode === 'VS') {
          patch.turnDirection = 'right';
          reasons.push('turnDirection = right — semua belokan VS ke starboard (§5.5.3).');
        } else {
          patch.turnDirection = 'right';
          reasons.push(`turnDirection = right — default sistem (belahan ${hemi || '—'}); arah putar SS adalah pilihan planner (§5.5.4–5.5.5).`);
        }
      }
    }

    // Parameter sektor VS (§5.5.1/§5.5.3).
    if (effectiveCode === 'VS' && base.sectorAngleDeg === 0) {
      const radius = recommendSectorLegLength(results.ea?.widthNm ?? 0, domain);
      if (radius !== null) {
        patch.sectorAngleDeg = 120;
        patch.sectorLegCount = 3;
        patch.sectorLegLengthNm = radius;
        reasons.push(`VS sector = 120°, 3 leg, radius ${radius} NM (radius ${domain === 'udara' ? 'pesawat 5-20' : 'kapal 2-5'} NM — §5.5.1; sektor 120° §5.5.3).`);
      }
    }

    // ETA/commence dari waktu keberangkatan + Tr Go (master prompt §5.1/§7).
    // Geometri pola bisa gagal bila S belum tersedia → fail-closed (tanpa ETA).
    const eta = (() => {
      const depMin = parseHmMinutes(depTime);
      if (depMin === null) return null;
      try {
        const working: IamsarAssetPatternPlan = { ...base, ...patch };
        if (!working.center || !(working.lengthNm > 0) || !isFilled(working.code)) return null;
        // S untuk estimasi Tr Go: EA baris 10 → preliminary plan → sweep width
        // aset (estimasi saja — TIDAK ditulis ke rencana; S final tetap EA).
        const eaS = working.eaColumn >= 1 ? numberOrNull(store.values[`ea.c${working.eaColumn}.s`]) : null;
        const sNm = eaS
          ?? (working.prelimSnm > 0 ? working.prelimSnm : null)
          ?? (asset.sweepWidthNm > 0 ? asset.sweepWidthNm : null);
        const geometry = computeAssetPatternGeometry(working, sNm);
        const points = effectivePlanPoints(working, geometry, sNm);
        if (!points.csp) return null;
        const departure = working.departurePos ?? asset.homeBasePos ?? null;
        if (!departure) return null;
        const goSpeed = working.transitSpeedGoKts > 0 ? working.transitSpeedGoKts : asset.transitSpeedKts;
        if (!(goSpeed > 0)) return null;
        const goNm = distanceNm(departure, points.csp);
        const minutes = (goNm / goSpeed) * 60;
        return { arrival: formatHmMinutes(depMin + minutes), goMinutes: Math.round(minutes), goNm };
      } catch {
        return null;
      }
    })();
    if (eta) {
      if (base.arrivalTime === '') {
        patch.arrivalTime = eta.arrival;
        reasons.push(`ETA = keberangkatan ${depTime} + Tr Go ${eta.goNm.toFixed(1)} NM (${eta.goMinutes} menit @ V transit) = ${eta.arrival}.`);
      }
      if (base.commenceTime === '') {
        patch.commenceTime = eta.arrival;
        reasons.push(`commence search = ETA on-scene ${eta.arrival} — pencarian mulai saat tiba di CSP (disesuaikan planner bila ada persiapan).`);
      }
    }

    if (Object.keys(patch).length > 0) {
      planFills.push({ assetId: asset.id, assetName: asset.name, patch, reasons });
    }
  }

  // 7) Mode Operation Group dari jumlah SRU (hanya bila belum dikonfigurasi).
  const groupMode = !operationGroupConfigured && entries.length > 0
    ? {
        value: entries.length >= 2 ? ('multi' as const) : ('single' as const),
        reason: `${entries.length} SRU terdaftar pada Alokasi Aset — ${entries.length >= 2 ? 'Multi-unit Search Planning' : 'single-unit'}.`,
      }
    : null;

  // 8) SRU otomatis untuk pola tunggal (bila belum memilih).
  const sruSelection = (() => {
    if (entries.length === 0) return null;
    const withSequence = [...entries].sort((a, b) =>
      (a.plan?.searchSequence || 99) - (b.plan?.searchSequence || 99));
    const pick = entries.length === 1 ? entries[0] : withSequence[0];
    return {
      value: `${pick.domain}:${pick.asset.id}`,
      reason: entries.length === 1
        ? 'Satu-satunya SRU pada Alokasi Aset — tidak ada pilihan lain.'
        : `SRU dengan search sequence terdepan (Alokasi Aset) — pola tunggal digambar untuk SRU ini.`,
    };
  })();

  // 9) Arah putar & sektor untuk worksheet pola tunggal (dialog).
  const turnDirection = (() => {
    const lat = results.datum?.datumLeft?.lat ?? results.datum?.datumRight?.lat ?? null;
    const hemi = iamsarHemisphereFromLatitude(lat);
    return {
      value: 'right' as const,
      reason: `VS: semua belokan starboard (§5.5.3${hemi ? `; belahan ${hemi}` : ''}). SS: default sistem — pilihan planner.`,
      reference: 'IAMSAR Vol II §5.5.3 (VS) / §5.5.4–5.5.5 (SS)',
    };
  })();
  const vsSector = (() => {
    const radius = recommendSectorLegLength(results.ea?.widthNm ?? 0, entries.some(({ domain }) => domain === 'udara') ? 'udara' : 'laut');
    if (radius === null) return null;
    return {
      sectorAngleDeg: 120,
      sectorLegLengthNm: radius,
      sectorLegCount: 3,
      reason: `Sektor 120°, 3 leg, radius ${radius} NM (batas radius §5.5.1; sektor 120° §5.5.3).`,
    };
  })();

  return {
    decisions,
    planFills,
    assetPatches,
    groupMode,
    patternOrientationDeg,
    turnDirection,
    vsSector,
    sruSelection,
  };
}

/** Radius sektor VS dari lebar area — dijepit ke batas §5.5.1 per domain. */
export function recommendSectorLegLength(areaWidthNm: number, domain: 'udara' | 'laut'): number | null {
  const bounds = domain === 'udara' ? { min: 5, max: 20 } : { min: 2, max: 5 };
  if (!(areaWidthNm > 0)) return null;
  const half = areaWidthNm / 2;
  return Math.min(bounds.max, Math.max(bounds.min, Math.round(half * 10) / 10));
}

function datumMidFor(results: IamsarEngineResults): LatLng | null {
  const dl = results.datum?.datumLeft ?? null;
  const dr = results.datum?.datumRight ?? null;
  if (dl && dr) return { lat: (dl.lat + dr.lat) / 2, lng: (dl.lng + dr.lng) / 2 };
  return dl ?? dr;
}

function numberOrNull(raw: string | undefined): number | null {
  const v = parseFloat((raw ?? '').trim());
  return Number.isFinite(v) && v > 0 ? v : null;
}

/* ============================================================
 * SEED RANTAI TRANSIT (CSP/Exit global + waktu berangkat) —
 * helper bersama Pusat Keputusan (Simpan) & lembar Alokasi Aset
 * (auto saat datum tersedia). Laporan operator: nilai S go/S back
 * lembar EST tidak muncul karena CSP/Exit global masih (0,0).
 * ========================================================== */


/**
 * Isi CSP/Exit Point GLOBAL yang masih kosong (0,0) dengan TITIK DATUM engine
 * (tengah G.1–G.2, atau titik tunggal) + waktu keberangkat lembar yang masih
 * kosong dengan Datum Time kasus (id.dateTime "MMDD.HHMM Z", fallback DTG
 * worksheet ASW). Idempotent — hanya mengisi kekosongan (0,0 / ''); rencana
 * Search Pattern lengkap selalu menimpa lewat geometri pola per lembar.
 * Return daftar ringkasan perubahan (untuk toast/log).
 */
export function seedIamsarAssetAllocTransitFromDatum(
  results: IamsarEngineResults | null | undefined,
  storeValues: Record<string, string>,
): string[] {
  const summaries: string[] = [];
  const datumSeedPt = datumMidFor(results ?? ({} as IamsarEngineResults));
  if (!datumSeedPt) return summaries;
  const datumTimeSeedM = (storeValues['id.dateTime'] ?? '').trim().match(/\d{2}\.(\d{4})(?:\s*Z)?$/);
  const datumTimeDerivedM = (() => {
    if (datumTimeSeedM) return null;
    const dtg = deriveIamsarDatumTimeDtg((k) => storeValues[k] ?? '').trim();
    const m = dtg.match(/^(\d{2})(\d{2})\s*Z$/);
    return m ? `${m[1]}:${m[2]}` : null;
  })();
  const depSeed = datumTimeSeedM
    ? `${datumTimeSeedM[1].slice(0, 2)}:${datumTimeSeedM[1].slice(2, 4)}`
    : datumTimeDerivedM ?? '';
  if (!datumSeedPt && !depSeed) return summaries;
  const isPosUnset = (p: { lat: number; lng: number }): boolean => p.lat === 0 && p.lng === 0;
  for (const domain of ['udara', 'laut'] as const) {
    const persist = readIamsarAssetAllocPersist(domain);
    if (persist.assets.length === 0) continue;
    const persistNext = { ...persist };
    let changed = false;
    if (datumSeedPt && isPosUnset(persist.csp)) {
      persistNext.csp = datumSeedPt;
      changed = true;
      summaries.push(`${domain}: CSP global = titik datum engine (seed awal transit Tr Go — rencana pola lengkap selalu menimpa)`);
    }
    if (datumSeedPt && isPosUnset(persist.exitPoint)) {
      persistNext.exitPoint = datumSeedPt;
      changed = true;
      summaries.push(`${domain}: Exit Point global = titik datum engine (seed awal transit Tr Back)`);
    }
    if (depSeed) {
      const depNext = { ...(persist.depTimeByAsset ?? {}) };
      let added = 0;
      persist.assets.forEach((asset) => {
        if ((depNext[asset.id] ?? '').trim() !== '') return;
        depNext[asset.id] = depSeed;
        added += 1;
      });
      if (added > 0) {
        persistNext.depTimeByAsset = depNext;
        changed = true;
        summaries.push(`${domain}: waktu berangkat ${added} lembar = ${depSeed} (Datum Time kasus — planner dapat menimpa di Alokasi Aset)`);
      }
    }
    if (changed) writeIamsarAssetAllocPersist(domain, persistNext);
  }
  return summaries;
}
