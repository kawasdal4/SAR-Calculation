/**
 * ENGINE Zta (L-1) IAMSAR — total available search effort, 5 sub-area.
 *
 * Rumus PERSIS form (hlm 387) & instruksi L-2, memakai engine podEffort yang
 * sudah terevaluasi (uji tests/methods/iamsarPodEffort.test.ts):
 *  - baris 6: T = 85% × lesser(endurance, daylight) — computeSearchEnduranceH;
 *  - baris 12: W = Wu × fw × fv × ff (fv pesawat saja — kolom tanpa fv = 1);
 *  - baris 13: Z = V × T × W;
 *  - baris 14: Zta = ΣZ (kolom terisi);
 *  - baris 15: SR baca-balik dari H.3 Datum worksheet (null bila datum kosong).
 *  - baris 16: SR > 4 → Widely diverging datums worksheet (peringatan/arah).
 * Tabel 5 kolom; kolom tanpa isian V diabaikan dari Zta.
 */
import {
  computeCorrectedSweepWidthZta,
  computeSearchEffortNm2,
  computeSearchEnduranceH,
  computeTotalAvailableEffortNm2,
} from '@/methods/iamsar/podEffort';

export interface IamsarZtaColumnInput {
  /** baris 1 — designation (teks). */
  designation: string;
  /** baris 2 — search facility (teks). */
  facility: string;
  /** baris 3 — V (kts). */
  v: string;
  /** baris 4 — on-scene endurance (jam). */
  endurance: string;
  /** baris 5 — daylight hours remaining (jam). */
  daylight: string;
  /** baris 7 — search altitude. */
  altitude: string;
  /** baris 8 — Wu (NM). */
  wu: string;
  /** baris 9 — fw atau ft. */
  fw: string;
  /** baris 10 — fv (pesawat saja; kosong = 1). */
  fv: string;
  /** baris 11 — ff (kosong = 1; 0.9 bila signifikan). */
  ff: string;
}

export interface IamsarZtaInput {
  columns: IamsarZtaColumnInput[];
  /** Satuan ketinggian baris 7 (keputusan operator). */
  unit: 'metres' | 'feet' | '';
}

export interface IamsarZtaColumnResult {
  /** baris 6 — T. */
  tH: number | null;
  /** baris 12 — W. */
  wNm: number | null;
  /** baris 13 — Z. */
  zNm2: number | null;
  valid: boolean;
}

export interface IamsarZtaResult {
  columns: IamsarZtaColumnResult[];
  /** baris 14 — Zta. */
  ztaNm2: number | null;
  /** baris 15 — SR baca-balik Datum H.3. */
  sr: number | null;
  /** baris 16 — true bila SR > 4 (arah ke worksheet Widely diverging). */
  srOver4: boolean;
  /** true bila kolom terisi tetapi V/T/W belum lengkap. */
  incomplete: boolean;
}

const num = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) && v >= 0 ? v : null;
};

/** Engine Zta — fungsi murni; tanpa pembulatan rantai. */
export function computeIamsarZta(input: IamsarZtaInput, srFromDatum: number | null): IamsarZtaResult {
  const columns: IamsarZtaColumnResult[] = [];
  const efforts: number[] = [];
  let incomplete = false;
  for (const col of input.columns) {
    const v = num(col.v);
    const endurance = num(col.endurance);
    const daylight = num(col.daylight);
    const wu = num(col.wu);
    const fw = num(col.fw);
    const fv = num(col.fv);
    const ff = num(col.ff);
    const hasAny = [v, endurance, daylight, wu, fw].some((x) => x !== null);
    let t: number | null = null;
    let w: number | null = null;
    let z: number | null = null;
    if (endurance !== null && daylight !== null) {
      t = computeSearchEnduranceH(endurance, daylight);
    }
    if (wu !== null && fw !== null) {
      try {
        w = computeCorrectedSweepWidthZta(wu, { fw, fv: fv ?? undefined, ff: ff ?? undefined });
      } catch {
        w = null;
      }
    }
    if (v !== null && t !== null && w !== null) {
      z = computeSearchEffortNm2(v, t, w);
      efforts.push(z);
    } else if (hasAny) {
      incomplete = true;
    }
    columns.push({ tH: t, wNm: w, zNm2: z, valid: z !== null });
  }
  const zta = efforts.length ? computeTotalAvailableEffortNm2(efforts) : null;
  return {
    columns,
    ztaNm2: zta,
    sr: srFromDatum,
    srOver4: srFromDatum !== null && srFromDatum > 4,
    incomplete,
  };
}
