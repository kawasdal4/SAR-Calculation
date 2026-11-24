/**
 * ENGINE LW (K-28) IAMSAR — leeway dari ASW + Figure N-2/N-3 (leewayN.ts).
 *
 * Baris form (hlm 370):
 *  1. ASW (baca-balik Datum C.1) — read-only.
 *  2. Downwind = ASW ± 180°.
 *  3. Leeway speed — dari garis graf entri objek pada kecepatan ASW
 *     (leewayN: slope × wind + intercept; APPROX baca graf, tidak
 *     diekstrapolasi di luar 0–34 kts).
 *  4. Divergence angle ±X° — tercetak pada legenda entri (VERIFIED).
 *  5a/5b. Arah LW kiri/kanan = downwind ∓/+ divergence.
 *  6a/6b. LW kiri/kanan (arah baris 5 + laju baris 3) → Datum E.1/E.2.
 *  7. LWe — probable leeway error entri (VERIFIED, tercetak); entri dengan
 *     sub-kasus wajib dipilih sub-kasusnya oleh operator ('lw.errSub').
 *
 * Sisi kiri/kanan dipetakan port/starboard terhadap arah turun-angin
 * (kiri = port/−, kanan = starboard/+). Tidak ada default diam-diam.
 */
import { normalizeAngle } from '@/lib/sar/geo';
import {
  computeIamsarLeewayVector,
  getIamsarLeewayEntry,
  lookupIamsarLeewaySpeedKts,
} from '@/methods/iamsar/leewayN';

export interface IamsarLwInput {
  /** Entri objek leeway (id IAMSAR_LEEWAY_ENTRIES) — keputusan operator. */
  entryId: string;
  /** Baris 1 — readback ASW (null bila worksheet ASW belum lengkap). */
  aswDirDegT: number | null;
  aswSpeedKts: number | null;
  /** Sub-kasus error (untuk entri ber-legenda ganda) — keputusan operator. */
  errSubLabel: string;
}

export interface IamsarLwVector {
  dirDegT: number;
  speedKts: number;
}

export interface IamsarLwResult {
  /** Entri tidak dikenal / belum dipilih. */
  entryMissing: boolean;
  aswReadback: IamsarLwVector | null;
  downwindDegT: number | null;
  leewaySpeedKts: number | null;
  divergenceDeg: number | null;
  leftDirDegT: number | null;
  rightDirDegT: number | null;
  left: IamsarLwVector | null;
  right: IamsarLwVector | null;
  lwErrorKts: number | null;
  /** Sub-kasus wajib dipilih tapi belum — baris 7 kosong. */
  errSubMissing: boolean;
  /** Kecepatan angin di luar rentang graf (tidak diekstrapolasi). */
  windOutOfRange: boolean;
}

/** Engine LW — fungsi murni. */
export function computeIamsarLw(input: IamsarLwInput): IamsarLwResult {
  const entry = getIamsarLeewayEntry(input.entryId);
  if (!entry) {
    return {
      entryMissing: true,
      aswReadback: null,
      downwindDegT: null,
      leewaySpeedKts: null,
      divergenceDeg: null,
      leftDirDegT: null,
      rightDirDegT: null,
      left: null,
      right: null,
      lwErrorKts: null,
      errSubMissing: false,
      windOutOfRange: false,
    };
  }
  const aswDir = input.aswDirDegT;
  const aswSpd = input.aswSpeedKts;
  const downwind = aswDir === null ? null : normalizeAngle(aswDir + 180);
  const speed =
    aswSpd === null
      ? null
      : (() => {
          try {
            const s = lookupIamsarLeewaySpeedKts(input.entryId, aswSpd);
            return s;
          } catch {
            return null;
          }
        })();
  const windOutOfRange = speed === null && aswSpd !== null;

  const left =
    downwind !== null && aswSpd !== null
      ? computeIamsarLeewayVector(input.entryId, aswSpd, downwind, 'port')
      : null;
  const right =
    downwind !== null && aswSpd !== null
      ? computeIamsarLeewayVector(input.entryId, aswSpd, downwind, 'starboard')
      : null;

  // Baris 7 — LWe entri; entri ber-sub-kasus wajib pilih sub-kasus.
  let lwError: number | null = null;
  let errSubMissing = false;
  if (typeof entry.leewayErrorKts === 'number') {
    lwError = entry.leewayErrorKts;
  } else if (input.errSubLabel.trim()) {
    const sub = entry.leewayErrorKts.find((s) => s.label === input.errSubLabel.trim());
    lwError = sub ? sub.leewayErrorKts : null;
    errSubMissing = sub ? false : true;
  } else {
    errSubMissing = true;
  }

  return {
    entryMissing: false,
    aswReadback: aswDir !== null && aswSpd !== null ? { dirDegT: aswDir, speedKts: aswSpd } : null,
    downwindDegT: downwind,
    leewaySpeedKts: speed ? speed.leewaySpeedKts : null,
    divergenceDeg: entry.divergenceDeg,
    leftDirDegT: left ? left.directionDeg : null,
    rightDirDegT: right ? right.directionDeg : null,
    left: left ? { dirDegT: left.directionDeg, speedKts: left.leewaySpeedKts } : null,
    right: right ? { dirDegT: right.directionDeg, speedKts: right.leewaySpeedKts } : null,
    lwErrorKts: lwError,
    errSubMissing,
    windOutOfRange,
  };
}
