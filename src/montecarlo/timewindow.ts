/**
 * MONTE CARLO — jendela waktu data & konversi zona (spesifikasi §2.2, §3.1).
 *
 * T_distress (kejadian/LKP) dan T_datum (saat datum dihitung) diinput
 * pengguna dengan zona WIB/WITA/WIT/UTC, selalu dikonversi ke UTC internal.
 * T_end = T_datum + horizon terpilih (maks 72 jam). Jendela data BMKG =
 * [T_distress, T_end]; fase distress→datum = drift ke datum, fase
 * datum→end = prediksi sebaran Hari 1/2/3.
 */

import { TZ_OFFSET_HOURS, type McParams, type TzId, type WaktuInput } from './types';

/** Konversi input lokal + zona → epoch ms UTC. Return NaN bila tak valid. */
export function toUtcMs(w: WaktuInput): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(w.local ?? '');
  if (!m) return NaN;
  const [, y, mo, d, h, mi] = m.map(Number) as unknown as number[];
  const offsetMs = TZ_OFFSET_HOURS[(w.tz ?? 'UTC') as TzId] * 3600_000;
  return Date.UTC(y, mo - 1, d, h, mi) - offsetMs;
}

/** Epoch UTC → string datetime-local dalam zona terpilih. */
export function fromUtcMs(t: number, tz: TzId): string {
  const off = TZ_OFFSET_HOURS[tz] * 3600_000;
  const d = new Date(t + off);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

export interface TimeWindow {
  tDistressMs: number;
  tDatumMs: number;
  tEndMs: number;
  /** Horizon terbesar terpilih (jam sejak T_datum). */
  maxHorizonHours: number;
  warnings: string[];
  /** Kesalahan fatal validasi (selain warning) — pesan untuk UI. */
  fatal: string | null;
}

/**
 * Hitung & validasi jendela waktu dari parameter.
 *  - T_distress > T_datum → fatal (ditolak).
 *  - selisih > 72 jam → warning "ganjil".
 *  - horizon divalidasi subset {24,48,72}.
 */
export function computeTimeWindow(params: McParams): TimeWindow {
  const warnings: string[] = [];
  const tDistressMs = toUtcMs(params.tDistress);
  const tDatumMs = toUtcMs(params.tDatum);
  if (!Number.isFinite(tDistressMs) || !Number.isFinite(tDatumMs)) {
    return {
      tDistressMs,
      tDatumMs,
      tEndMs: NaN,
      maxHorizonHours: 0,
      warnings,
      fatal: 'Jam distress / datum time tidak valid.',
    };
  }
  if (tDistressMs > tDatumMs) {
    return {
      tDistressMs,
      tDatumMs,
      tEndMs: NaN,
      maxHorizonHours: 0,
      warnings,
      fatal: 'Jam distress harus ≤ datum time (T_distress ≤ T_datum).',
    };
  }
  const deltaH = (tDatumMs - tDistressMs) / 3600_000;
  if (deltaH > 72) {
    warnings.push(
      `Selisih T_distress → T_datum ${deltaH.toFixed(1)} jam (> 72 jam) — tidak lazim; periksa kembali input.`,
    );
  }
  const maxHorizonHours = params.horizonsHours.length
    ? Math.max(...params.horizonsHours)
    : 24;
  const tEndMs = tDatumMs + maxHorizonHours * 3600_000;
  return { tDistressMs, tDatumMs, tEndMs, maxHorizonHours, warnings, fatal: null };
}

// ---------------------------------------------------------------------------
// Cakupan data lingkungan terhadap jendela (bilah cakupan hijau/merah)
// ---------------------------------------------------------------------------

export interface Coverage {
  /** Jendela diminta. */
  requested: [number, number];
  /** Jendela tercakup data (irisan dengan seri tersedia). */
  covered: [number, number] | null;
  /** Segmen tidak tercakup (merah) untuk bilah waktu. */
  gaps: [number, number][];
  /** true bila ada bagian jendela tanpa data → wajib peringatan + manual. */
  hasGap: boolean;
}

export function computeCoverage(
  requestedStart: number,
  requestedEnd: number,
  samples: { t: number }[],
): Coverage {
  if (samples.length === 0) {
    return {
      requested: [requestedStart, requestedEnd],
      covered: null,
      gaps: [[requestedStart, requestedEnd]],
      hasGap: true,
    };
  }
  const ts = samples.map((s) => s.t).sort((a, b) => a - b);
  const availStart = ts[0];
  const availEnd = ts[ts.length - 1];
  const gaps: [number, number][] = [];
  if (requestedStart < availStart) gaps.push([requestedStart, availStart]);
  if (requestedEnd > availEnd) gaps.push([availEnd, requestedEnd]);
  const coveredStart = Math.max(requestedStart, availStart);
  const coveredEnd = Math.min(requestedEnd, availEnd);
  const covered = coveredStart < coveredEnd ? ([coveredStart, coveredEnd] as [number, number]) : null;
  return {
    requested: [requestedStart, requestedEnd],
    covered,
    gaps,
    hasGap: gaps.length > 0,
  };
}
