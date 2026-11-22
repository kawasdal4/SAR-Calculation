/**
 * ENGINE ASW (K-19) IAMSAR — rata-rata berbobot vektor angin permukaan.
 *
 * Rumus PERSIS instruksi K-20 (hlm 362, teks asli):
 *  - A.1: kontribusi per baris = kecepatan angin × jumlah jam interval.
 *  - (D) = Σ jam; (E) = arah jumlah vektor kontribusi; (F) = magnitudo.
 *  - A.2: ASW arah = E; ASW laju = F/D.
 *  - B.1/B.2 (ASWe/ASWDVe) = estimasi manual (default 5/8 kt dan 0.3/0.5 kt
 *    sesuai instruksi) — INPUT, bukan hasil engine (tidak dikarang).
 *  - Peringatan: interval perataan (D) > 24 jam tanpa justifikasi (K-20:
 *    "wind averages should not be used for intervals exceeding 24 hours").
 *
 * Vektor dijumlahkan PER KOMPONEN (bukan derajat) via addVectors (geo.ts);
 * arah baris dipakai apa adanya (arah FROM angin) — jumlah vektor arah-FROM
 * menghasilkan arah FROM rata-rata, persis instruksi ("direction of the
 * vector sum"). Pembulatan TIDAK dilakukan di engine (nilai mentah penuh);
 * pembulatan hanya saat tampil.
 */
import { addVectors, normalizeAngle, type Vector } from '@/lib/sar/geo';

/** Baris A.1 worksheet ASW (8 baris tercetak). */
export interface IamsarAswRowInput {
  /** Time of observation (bebas, tidak dihitung). */
  time: string;
  /** Time interval dari–ke (HHMM atau jam desimal). */
  intFrom: string;
  intTo: string;
  /** Number of hours (A) — manual; dipakai bila interval tidak terurai. */
  hours: string;
  /** Wind direction (B) — °T FROM. */
  dir: string;
  /** Wind speed (C) — kts. */
  spd: string;
}

export interface IamsarAswInput {
  rows: IamsarAswRowInput[];
  /** B.1 — ASWe (kts, input estimasi). */
  asweKts: string;
  /** Justifikasi bila total jam > 24 (teks bebas; kosong = tanpa justifikasi). */
  justifyOver24h: string;
}

export interface IamsarAswRowResult {
  /** Jam efektif baris (dari interval atau manual) — null bila tidak valid. */
  hours: number | null;
  /** Kontribusi A×C (jam × kts) — null bila baris belum lengkap. */
  contribNm: number | null;
}

export interface IamsarAswResult {
  rows: IamsarAswRowResult[];
  /** (D) — total jam. */
  totalHours: number | null;
  /** (E) — arah jumlah vektor kontribusi (°T FROM). */
  sumDirDegT: number | null;
  /** (F) — magnitudo jumlah vektor. */
  sumMagNm: number | null;
  /** A.2 — arah ASW (°T) = E. */
  aswDirDegT: number | null;
  /** A.2 — laju ASW (kts) = F/D. */
  aswSpeedKts: number | null;
  /** Peringatan D > 24 jam tanpa justifikasi (aturan MB B.6). */
  warningOver24h: boolean;
}

/** Parse HHMM ("0630") atau jam desimal ("6.5") → jam. null bila tidak valid. */
export function parseHourText(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  if (/^\d{3,4}$/.test(t)) {
    const h = parseInt(t.slice(0, -2), 10);
    const m = parseInt(t.slice(-2), 10);
    if (m > 59 || h > 47) return null;
    return h + m / 60;
  }
  const v = parseFloat(t);
  return Number.isFinite(v) && v >= 0 ? v : null;
}

/**
 * Selisih interval (to − from); melewati tengah malam (+24). null bila
 * salah satu ujung tidak valid.
 */
export function parseTimeSpanHours(from: string, to: string): number | null {
  const f = parseHourText(from);
  const t = parseHourText(to);
  if (f === null || t === null) return null;
  let span = t - f;
  if (span < 0) span += 24;
  return span;
}

const num = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) ? v : null;
};

/** Engine ASW — fungsi murni dari baris form; tanpa pembulatan rantai. */
export function computeIamsarAsw(input: IamsarAswInput): IamsarAswResult {
  const rows: IamsarAswRowResult[] = [];
  const vectors: Vector[] = [];
  let totalHours = 0;
  let anyHours = false;
  for (const row of input.rows) {
    const dir = num(row.dir);
    const spd = num(row.spd);
    const span = parseTimeSpanHours(row.intFrom, row.intTo);
    const hoursManual = num(row.hours);
    const hours = span ?? hoursManual;
    const contrib =
      hours !== null && dir !== null && spd !== null && hours >= 0 ? hours * spd : null;
    rows.push({ hours, contribNm: contrib });
    if (hours !== null) {
      totalHours += hours;
      anyHours = true;
    }
    if (contrib !== null && dir !== null) {
      vectors.push({ dir, mag: contrib });
    }
  }
  const sum = vectors.length ? addVectors(...vectors) : null;
  const totalHoursOut = anyHours ? totalHours : null;
  const speed =
    sum && totalHoursOut !== null && totalHoursOut > 0 ? sum.mag / totalHoursOut : null;
  return {
    rows,
    totalHours: totalHoursOut,
    sumDirDegT: sum ? normalizeAngle(sum.dir) : null,
    sumMagNm: sum ? sum.mag : null,
    aswDirDegT: sum ? normalizeAngle(sum.dir) : null,
    aswSpeedKts: speed,
    warningOver24h: totalHoursOut !== null && totalHoursOut > 24 && input.justifyOver24h.trim() === '',
  };
}
