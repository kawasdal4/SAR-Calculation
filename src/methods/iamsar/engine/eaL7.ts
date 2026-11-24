/**
 * ENGINE Effort allocation (L-7/L-8) IAMSAR — single point, leeway divergence
 * atau line datum (satu worksheet per datum).
 *
 * Rumus PERSIS form (hlm 393-394), engine podEffort yang sudah terevaluasi:
 *  1  Za (dari Zta baris 14 / WDD 5.a / 5.b) — input readback;
 *  2  fZ: titik/leeway fZp = E²; garis fZl = E × L (computeEffortFactor);
 *  3  Zr = Za / fZ;  4 Zrc = kumulatif;
 *  5  fs Ideal & Normal dari Figure N-5/N-6/N-7 (lookupOptimalSearchFactor…),
 *     fs terpilih = keputusan operator (ideal|normal);
 *  6  Ro = fs × E;  7 Ao (titik 4Ro²; leeway 4Ro²+2Ro·DD; garis 2Ro·L);
 *  8  Co = Za / Ao; 9 So = W / Co (W per kolom dari baris 12 Zta);
 *  10 S = nearest assignable (input per kolom);
 *  11 A = V × T × S (V/T dari Zta kolom sama);
 *  12 At = ΣA; 13 R: titik √(At/2); leeway (√(DD²+4At)−DD)/4; garis At/(2L);
 *  14 dimensi: panjang 2R | 2R+DD | Lb(+ekstensi: Lb / R+Lb / 2R+Lb), lebar 2R.
 */
import {
  computeAreaSearchedNm2,
  computeCumulativeRelativeEffort,
  computeEffortFactor,
  computeOptimalCoverageFactor,
  computeOptimalSearchAreaNm2,
  computeOptimalSearchRadiusNm,
  computeOptimalTrackSpacingNm,
  computeRelativeEffort,
  lookupOptimalSearchFactorLine,
  lookupOptimalSearchFactorPoint,
} from '@/methods/iamsar/podEffort';

export type IamsarEaDatumKind = 'point' | 'leeway' | 'line';
export type IamsarEaConditions = 'ideal' | 'normal';
export type IamsarEaExtension = '' | 'none' | 'one' | 'two';

export interface IamsarEaColumnInput {
  /** baris 9 — nearest assignable track spacing S (NM). */
  s: string;
}

export interface IamsarEaInput {
  /** 1 — Za (NM²). */
  za: string;
  /** 2.a — E (NM). */
  eNm: string;
  /** 2.b — L (NM, garis datum). */
  lineLengthNm: string;
  /** DD (baca-balik Datum, leeway divergence). */
  ddNm: string;
  /** Jenis datum — keputusan operator. */
  datumKind: IamsarEaDatumKind | '';
  /** Kondisi kurva fs — keputusan operator (ideal|normal). */
  fsMode: IamsarEaConditions | '';
  /** 10 — S per kolom (5 kolom). */
  columns: IamsarEaColumnInput[];
  /** W per kolom (baris 12 Zta — baca-balik engine Zta). */
  wByColumn: (number | null)[];
  /** V per kolom (baris 3 Zta). */
  vByColumn: (number | null)[];
  /** T per kolom (baris 6 Zta). */
  tByColumn: (number | null)[];
  /** Zrc sebelumnya (worksheet EA lain, default 0). */
  previousZrc: string;
  /** 14.a.iii — panjang garis dasar Lb (input, garis datum). */
  lbNm: string;
  /** 14.a.iii — ekstensi garis (keputusan operator). */
  extension: IamsarEaExtension;
}

export interface IamsarEaColumnResult {
  sNm: number | null;
  aNm2: number | null;
  valid: boolean;
}

export interface IamsarEaResult {
  zaNm2: number | null;
  eNm: number | null;
  lineLengthNm: number | null;
  fZNm2: number | null;
  zr: number | null;
  zrc: number | null;
  fsIdeal: number | null;
  fsNormal: number | null;
  /** fs terpilih sesuai keputusan operator (null bila belum memilih). */
  fsChosen: number | null;
  roNm: number | null;
  aoNm2: number | null;
  co: number | null;
  /** baris 9 — So per kolom (W dari Zta). */
  soByColumn: (number | null)[];
  columns: IamsarEaColumnResult[];
  atNm2: number | null;
  rNm: number | null;
  /** 14.a — panjang area (per jenis datum + ekstensi garis). */
  lengthNm: number | null;
  /** 14.a.iii — panjang garis dasar Lb (input, garis datum). */
  lbNm: number | null;
  /** 14.b — lebar = 2 × R. */
  widthNm: number | null;
  missingKind: boolean;
}

const num = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) ? v : null;
};

/** Engine L-7/L-8 — fungsi murni; tanpa pembulatan rantai. */
export function computeIamsarEa(input: IamsarEaInput): IamsarEaResult {
  const za = num(input.za);
  const e = num(input.eNm);
  const l = num(input.lineLengthNm);
  const dd = num(input.ddNm);
  const prevZrc = num(input.previousZrc) ?? 0;
  const kind = input.datumKind;
  const missingKind = za !== null && e !== null && kind === '';

  // baris 2.c — fZ
  let fZ: number | null = null;
  if (e !== null && kind !== '') {
    try {
      // fZp = E² untuk titik & leeway divergence; fZl = E × L untuk garis
      fZ = computeEffortFactor(kind === 'line' ? 'line' : 'point', e, kind === 'line' ? (l ?? undefined) : undefined);
    } catch {
      fZ = null;
    }
  }
  // baris 3-4 — Zr, Zrc
  let zr: number | null = null;
  let zrc: number | null = null;
  if (za !== null && fZ !== null && fZ > 0) {
    zr = computeRelativeEffort(za, fZ);
    zrc = computeCumulativeRelativeEffort(prevZrc, zr);
  }
  // baris 5 — fs Ideal/Normal (APPROX graf; null di luar rentang)
  let fsIdeal: number | null = null;
  let fsNormal: number | null = null;
  if (zrc !== null && zrc > 0) {
    if (kind === 'line') {
      fsIdeal = lookupOptimalSearchFactorLine(zrc, 'ideal');
      fsNormal = lookupOptimalSearchFactorLine(zrc, 'normal');
    } else {
      fsIdeal = lookupOptimalSearchFactorPoint(zrc, 'ideal');
      fsNormal = lookupOptimalSearchFactorPoint(zrc, 'normal');
    }
  }
  const fsChosen =
    input.fsMode === 'ideal' ? fsIdeal : input.fsMode === 'normal' ? fsNormal : null;
  // baris 6-8
  let ro: number | null = null;
  let ao: number | null = null;
  let co: number | null = null;
  if (fsChosen !== null && e !== null) {
    ro = computeOptimalSearchRadiusNm(fsChosen, e);
    if (kind !== '') {
      try {
        ao = computeOptimalSearchAreaNm2(kind, ro, {
          divergenceDistanceNm: kind === 'leeway' ? (dd ?? undefined) : undefined,
          lineLengthNm: kind === 'line' ? (l ?? undefined) : undefined,
        });
      } catch {
        ao = null;
      }
    }
    if (ao !== null && za !== null) co = computeOptimalCoverageFactor(za, ao);
  }
  // baris 9-11 — per kolom
  const soByColumn: (number | null)[] = [];
  const columns: IamsarEaColumnResult[] = [];
  const areas: number[] = [];
  let incomplete = false;
  for (let i = 0; i < 5; i++) {
    const w = input.wByColumn[i] ?? null;
    const sRaw = num(input.columns[i]?.s ?? '');
    const so = w !== null && co !== null && co > 0 ? computeOptimalTrackSpacingNm(w, co) : null;
    soByColumn.push(so);
    const v = input.vByColumn[i] ?? null;
    const t = input.tByColumn[i] ?? null;
    let a: number | null = null;
    if (sRaw !== null && v !== null && t !== null) {
      try {
        a = computeAreaSearchedNm2(v, t, sRaw);
        areas.push(a);
      } catch {
        a = null;
      }
    } else if (sRaw !== null) {
      incomplete = true;
    }
    columns.push({ sNm: sRaw, aNm2: a, valid: a !== null });
  }
  const at = areas.length ? areas.reduce((s, x) => s + x, 0) : null;
  // baris 13 — R per jenis datum (rumus tercetak L-7/L-8: point R=√At/2,
  // leeway R=(√(DD²+4At)−DD)/4, line R=At/(2L))
  let r: number | null = null;
  if (at !== null && at > 0 && kind !== '') {
    if (kind === 'point') r = Math.sqrt(at) / 2;
    else if (kind === 'leeway' && dd !== null) r = (Math.sqrt(dd * dd + 4 * at) - dd) / 4;
    else if (kind === 'line' && l !== null && l > 0) r = at / (2 * l);
  }
  // baris 14 — dimensi
  const lb = num(input.lbNm);
  let length: number | null = null;
  let width: number | null = null;
  if (r !== null && kind !== '') {
    width = 2 * r;
    if (kind === 'point') length = 2 * r;
    else if (kind === 'leeway' && dd !== null) length = 2 * r + dd;
    else if (kind === 'line' && lb !== null) {
      length =
        input.extension === 'one' ? r + lb : input.extension === 'two' ? 2 * r + lb : lb;
    }
  }
  return {
    zaNm2: za,
    eNm: e,
    lineLengthNm: l,
    fZNm2: fZ,
    zr,
    zrc,
    fsIdeal,
    fsNormal,
    fsChosen,
    roNm: ro,
    aoNm2: ao,
    co,
    soByColumn,
    columns,
    atNm2: at,
    rNm: r,
    lengthNm: length,
    lbNm: lb,
    widthNm: width,
    missingKind,
  };
}
