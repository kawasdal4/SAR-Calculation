/**
 * ENGINE AWA (K-10) IAMSAR — rata-rata berbobot vektor angin ketinggian.
 *
 * Rumus PERSIS instruksi K-11 (hlm 353, teks asli):
 *  - A = thousands of feet interval = (alt atas − alt bawah)/1000 (dihitung
 *    dari interval; bila interval tidak terurai, pakai isian manual A).
 *  - Kontribusi per baris = kecepatan angin × A (A×C).
 *  - (D) = Σ A (total altitude loss, thousands of feet); (E) = arah jumlah
 *    vektor; (F) = magnitudo.
 *  - AWA: arah = E; laju = F/D.
 *  - Hasil mengalir ke ADW B.10 (AWAg) dan C.7 (AWAp) — instruksi K-11.5.
 *
 * Vektor dijumlahkan PER KOMPONEN (addVectors); tanpa pembulatan rantai.
 */
import { addVectors, normalizeAngle, type Vector } from '@/lib/sar/geo';
import { parseHourText } from './aswK19';

export interface IamsarAwaRowInput {
  /** Altitude of observation (teks bebas, mis. FL350). */
  alt: string;
  /** Altitude interval dari–ke (ft). */
  intFrom: string;
  intTo: string;
  /** Thousands of feet (A) — manual; dipakai bila interval tidak terurai. */
  kft: string;
  /** Wind direction (B) — °T FROM. */
  dir: string;
  /** Wind speed (C) — kts. */
  spd: string;
}

export interface IamsarAwaInput {
  rows: IamsarAwaRowInput[];
}

export interface IamsarAwaRowResult {
  kft: number | null;
  contribKtFt: number | null;
}

export interface IamsarAwaResult {
  rows: IamsarAwaRowResult[];
  /** (D) — total altitude loss (thousands of feet). */
  totalKft: number | null;
  /** (E) — arah jumlah vektor (°T FROM). */
  sumDirDegT: number | null;
  /** (F) — magnitudo jumlah vektor. */
  sumMagKtFt: number | null;
  /** AWA arah (°T) = E. */
  awaDirDegT: number | null;
  /** AWA laju (kts) = F/D. */
  awaSpeedKts: number | null;
}

const num = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) ? v : null;
};

/** Kft baris = (atas − bawah)/1000 dari interval ft; fallback manual. */
function rowKft(row: IamsarAwaRowInput): number | null {
  const hi = num(row.intFrom);
  const lo = num(row.intTo);
  if (hi !== null && lo !== null && hi > lo) return (hi - lo) / 1000;
  return parseHourText(row.kft);
}

/** Engine AWA — fungsi murni dari baris form. */
export function computeIamsarAwa(input: IamsarAwaInput): IamsarAwaResult {
  const rows: IamsarAwaRowResult[] = [];
  const vectors: Vector[] = [];
  let totalKft = 0;
  let anyKft = false;
  for (const row of input.rows) {
    const kft = rowKft(row);
    const dir = num(row.dir);
    const spd = num(row.spd);
    const contrib = kft !== null && dir !== null && spd !== null ? kft * spd : null;
    rows.push({ kft, contribKtFt: contrib });
    if (kft !== null) {
      totalKft += kft;
      anyKft = true;
    }
    if (contrib !== null && dir !== null) vectors.push({ dir, mag: contrib });
  }
  const sum = vectors.length ? addVectors(...vectors) : null;
  const totalOut = anyKft ? totalKft : null;
  const speed = sum && totalOut !== null && totalOut > 0 ? sum.mag / totalOut : null;
  return {
    rows,
    totalKft: totalOut,
    sumDirDegT: sum ? normalizeAngle(sum.dir) : null,
    sumMagKtFt: sum ? sum.mag : null,
    awaDirDegT: sum ? normalizeAngle(sum.dir) : null,
    awaSpeedKts: speed,
  };
}
