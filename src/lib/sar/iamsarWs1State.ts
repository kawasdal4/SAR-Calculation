/**
 * W1 — Logika murni panel Worksheet Datum marine IAMSAR (App. K-13).
 *
 * Pemisahan §5b: state panel IAMSAR mandiri (localStorage namespace
 * `sar.iamsar.*`) — TIDAK membaca/mengubah state AusSAR apa pun. File ini
 * bebas React agar bisa diuji bun test; komponen-nya di
 * src/components/sar/IamsarDatumWorksheet.tsx.
 */

import type { MarineDatumInput } from '@/methods/iamsar/datum';

/** Input panel (semua string — input pengguna mentah; divalidasi saat parse). */
export interface IamsarWs1Inputs {
  /** A.3 — LKP/EIP/PD (terima desimal atau derajat-menit, mis. "37-10"). */
  lat: string;
  lng: string;
  /** B.2 — interval drift (jam). */
  intervalHours: string;
  /** C.2 — ASWDVe (kts, dari worksheet ASW). */
  aswdVeKts: string;
  /** D — TWC arah (°T) / laju (kts) / error (kts). */
  twcDir: string;
  twcSpeed: string;
  twcError: string;
  /** E — LW kiri/kanan arah (°T) / laju (kts) + LWe (kts). */
  lwLeftDir: string;
  lwLeftSpeed: string;
  lwRightDir: string;
  lwRightSpeed: string;
  lwError: string;
  /** Worksheet E-A — fix error (NM), DR rate (%), jarak DR (NM) → X. */
  fixErrorNm: string;
  drRatePct: string;
  drDistanceNm: string;
  /** Worksheet E-C — fix error unit pencari (NM) → Y. */
  facilityFixErrorNm: string;
}

/**
 * Contoh kerja default = golden App. Q (uji kontrak tests/methods/
 * iamsarDatum.test.ts): LKP 37-10N 065-45W, interval 18.75 jam → datum kiri
 * 37-48.7N 065-26.3W, DD ≈ 37.5, SR ≈ 1.18.
 */
export const IAMSAR_WS1_DEFAULTS: IamsarWs1Inputs = {
  lat: '37-10',
  lng: '065-45W',
  intervalHours: '18.75',
  aswdVeKts: '0.3',
  twcDir: '57',
  twcSpeed: '1.86',
  twcError: '0.42',
  lwLeftDir: '324',
  lwLeftSpeed: '1.3',
  lwRightDir: '64',
  lwRightSpeed: '1.3',
  lwError: '0.3',
  fixErrorNm: '2.0',
  drRatePct: '15',
  drDistanceNm: '184',
  facilityFixErrorNm: '0.1',
};

/**
 * Kondisi BERSIH worksheet WS 1 (permintaan operator: setelah login / "Bersihkan
 * Semua" semua worksheet bersih) — angka '0', koordinat (teks) '-', TANPA contoh
 * kerja App. Q. Fallback panel legacy IamsarDatumWorksheet saat storage kosong.
 * IAMSAR_WS1_DEFAULTS TETAP dipakai fixture uji kontrak golden & migrasi lama.
 */
export const IAMSAR_WS1_CLEAN_INPUTS: IamsarWs1Inputs = {
  lat: '-',
  lng: '-',
  intervalHours: '0',
  aswdVeKts: '0',
  twcDir: '0',
  twcSpeed: '0',
  twcError: '0',
  lwLeftDir: '0',
  lwLeftSpeed: '0',
  lwRightDir: '0',
  lwRightSpeed: '0',
  lwError: '0',
  fixErrorNm: '0',
  drRatePct: '0',
  drDistanceNm: '0',
  facilityFixErrorNm: '0',
};

/**
 * Parse teks koordinat → derajat desimal bertanda. Format diterima:
 * - desimal: "37.1667"
 * - derajat-menit: "37-10", "37°10'", "37 10"
 * - derajat-menit-detik (DMS — format seragam worksheet IAMSAR, dengan
 *   simbol/spasi sesuai contoh operator "06° 30' 50\" S"):
 *   "37-10-05", "4°59'00\"S", "06° 30' 50\" S", "105° 03' 45\" E"
 * - suffix belahan: "065-45W" (W/S → negatif; "N"/"E"/tanpa → positif).
 * Gagal / tak finite → null.
 */
export function parseDegText(raw: string): number | null {
  const text = raw.trim();
  if (text === '') return null;
  // Tokenisasi longgar: ambil maks. 3 angka (deg, menit, detik) — pemisah
  // apa pun (° ' " ″ ′ spasi -) diabaikan; sisa karakter selain angka,
  // simbol, spasi, dan huruf belahan tunggal → tidak valid.
  const hemiMatches = text.match(/[NSEWnsew]/g) ?? [];
  if (hemiMatches.length > 1) return null;
  const hemi = hemiMatches[0]?.toUpperCase();
  const numberPattern = /\d+(?:\.\d+)?/g;
  const matches = text.match(numberPattern);
  if (!matches || matches.length === 0 || matches.length > 3) return null;
  const residue = text
    .replace(numberPattern, '')
    .replace(/[NSEWnsew]/, '')
    .replace(/[\s°'″′"-]/g, '');
  if (residue) return null;
  const deg = parseFloat(matches[0]);
  if (!Number.isFinite(deg)) return null;
  const min = matches[1] !== undefined ? parseFloat(matches[1]) : 0;
  if (!Number.isFinite(min) || min >= 60) return null;
  const sec = matches[2] !== undefined ? parseFloat(matches[2]) : 0;
  if (!Number.isFinite(sec) || sec >= 60) return null;
  let value = Math.abs(deg) + min / 60 + sec / 3600;
  const negative = text.trimStart().startsWith('-') || hemi === 'S' || hemi === 'W';
  if (negative) value = -value;
  return value;
}

/** Build input engine dari state panel; null bila ada field tak valid. */
export function buildMarineDatumInput(inputs: IamsarWs1Inputs): MarineDatumInput | null {
  const lat = parseDegText(inputs.lat);
  const lng = parseDegText(inputs.lng);
  if (lat === null || lng === null) return null;
  const num = (raw: string): number | null => {
    const v = parseFloat(raw.trim());
    return Number.isFinite(v) ? v : null;
  };
  const intervalHours = num(inputs.intervalHours);
  const aswdVeKts = num(inputs.aswdVeKts);
  const twcDir = num(inputs.twcDir);
  const twcSpeed = num(inputs.twcSpeed);
  const twcError = num(inputs.twcError);
  const lwLeftDir = num(inputs.lwLeftDir);
  const lwLeftSpeed = num(inputs.lwLeftSpeed);
  const lwRightDir = num(inputs.lwRightDir);
  const lwRightSpeed = num(inputs.lwRightSpeed);
  const lwError = num(inputs.lwError);
  const fixErrorNm = num(inputs.fixErrorNm);
  const drRatePct = num(inputs.drRatePct);
  const drDistanceNm = num(inputs.drDistanceNm);
  const facilityFixErrorNm = num(inputs.facilityFixErrorNm);
  const fields = [
    intervalHours, aswdVeKts, twcDir, twcSpeed, twcError, lwLeftDir, lwLeftSpeed,
    lwRightDir, lwRightSpeed, lwError, fixErrorNm, drRatePct, drDistanceNm, facilityFixErrorNm,
  ];
  if (fields.some((v) => v === null)) return null;
  return {
    startPos: { lat, lng },
    driftIntervalHours: intervalHours!,
    aswdVeKts: aswdVeKts!,
    twc: { dirDegT: twcDir!, speedKts: twcSpeed!, errorKts: twcError! },
    lw: {
      left: { dirDegT: lwLeftDir!, speedKts: lwLeftSpeed! },
      right: { dirDegT: lwRightDir!, speedKts: lwRightSpeed! },
      errorKts: lwError!,
    },
    initial: { fixErrorNm: fixErrorNm!, drRatePct: drRatePct!, drDistanceNm: drDistanceNm! },
    searchFacility: { fixErrorNm: facilityFixErrorNm! },
  };
}

/** Derajat desimal → teks derajat-menit bertanda belahan ("37° 48.7′ N"). */
export function formatDm(deg: number, axis: 'lat' | 'lng'): string {
  const hemi = axis === 'lat' ? (deg < 0 ? 'S' : 'N') : deg < 0 ? 'W' : 'E';
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const m = (abs - d) * 60;
  return `${d}° ${m.toFixed(1)}′ ${hemi}`;
}

export type Ws1StaleState = 'fresh' | 'stale' | 'snapshot';

export interface Ws1Snapshot {
  /** Kunci input saat disahkan (JSON state) — pembanding staleness. */
  inputsKey: string;
  /** Salinan hasil saat disahkan (snapshot tidak dimutasi — aturan TAHAP 3). */
  result: string;
  at: number;
}

/**
 * Aturan hulu→hilir (6B/TAHAP 3): hasil disahkan = snapshot; perubahan
 * input setelah pengesahan → STALE (wajib hitung ulang); tanpa snapshot →
 * fresh (tanpa badge).
 */
export function ws1Staleness(
  snapshot: Ws1Snapshot | null,
  currentInputsKey: string,
): Ws1StaleState {
  if (!snapshot) return 'fresh';
  return snapshot.inputsKey === currentInputsKey ? 'snapshot' : 'stale';
}
