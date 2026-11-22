/**
 * ENGINE WC (K-26) IAMSAR — wind current dari ASW + figure N-1.
 *
 * Rumus PERSIS baris form (hlm 368) & instruksi K-27:
 *  1. ASW (baca-balik Datum C.1 = hasil worksheet ASW) — read-only.
 *  2. Downwind = ASW ± 180°.
 *  3. Wind current drift (kts, dari figure N-1) — INPUT.
 *  4. Divergence wind current (±°, dari figure N-1) — INPUT.
 *  5. WC set = downwind ± divergence (ADD divergence di hemisfer utara,
 *     SUBTRACT di hemisfer selatan — tercetak pada form).
 *  6. WC set/drift = arah baris 5 + laju baris 3.
 *  7. WCe (kts) — INPUT estimasi (bukan hasil engine).
 *  8. Menuang ke TWC B.3.
 *
 * Hemisfer = KEPUTUSAN OPERATOR ('north'|'south'), tidak dipilih diam-diam;
 * UI menyarankan hemisfer dari latitudo datum (saran, tetap dipilih operator).
 */
import { normalizeAngle } from '@/lib/sar/geo';

export type IamsarHemisphere = 'north' | 'south' | '';

export interface IamsarWcInput {
  /** Baris 1 — readback ASW (null bila worksheet ASW belum lengkap). */
  aswDirDegT: number | null;
  aswSpeedKts: number | null;
  /** Baris 3 — wind current drift (kts, figure N-1). */
  driftKts: string;
  /** Baris 4 — divergence (±°, figure N-1). */
  divergenceDeg: string;
  /** Keputusan operator: hemisfer untuk aturan ± divergence baris 5. */
  hemisphere: IamsarHemisphere;
}

export interface IamsarWcResult {
  /** Baris 2 — downwind direction (°T). */
  downwindDegT: number | null;
  /** Baris 5 — wind current set (°T). */
  wcSetDegT: number | null;
  /** Baris 6 — WC set/drift (arah = baris 5, laju = baris 3). */
  wcDirDegT: number | null;
  wcSpeedKts: number | null;
  /** true bila baris 3/4 sudah terisi tetapi hemisfer belum dipilih. */
  missingHemisphere: boolean;
}

const num = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) ? v : null;
};

/** Engine WC — fungsi murni. */
export function computeIamsarWc(input: IamsarWcInput): IamsarWcResult {
  const aswDir = input.aswDirDegT;
  const downwind = aswDir === null ? null : normalizeAngle(aswDir + 180);
  const drift = num(input.driftKts);
  const divergence = num(input.divergenceDeg);
  const needHemisphere = drift !== null && divergence !== null && input.hemisphere === '';
  let wcSet: number | null = null;
  if (downwind !== null && divergence !== null && input.hemisphere !== '') {
    const sign = input.hemisphere === 'north' ? 1 : -1;
    wcSet = normalizeAngle(downwind + sign * divergence);
  }
  return {
    downwindDegT: downwind,
    wcSetDegT: wcSet,
    wcDirDegT: wcSet,
    wcSpeedKts: drift,
    missingHemisphere: needHemisphere,
  };
}
