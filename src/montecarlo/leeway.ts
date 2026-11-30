/**
 * MONTE CARLO — pemuat & fungsi leeway/wind-current dari
 * data/leeway_iamsar2022.json (Figure N-1, N-2, N-3 IAMSAR 2022 Vol II).
 *
 * ATURAN ISOLASI: data di-load dari JSON milik folder Monte Carlo (salinan
 * sendiri hasil rekonstruksi) — tidak mengimpor modul iamsar/aussar.
 *
 * Aturan pembacaan (spesifikasi §3.3):
 *  - U ≥ kink (6 kt)  : LW = a·U + b   (garis linear)
 *  - U < 6 kt         : LW = LW(6)/6 · U  (interpolasi lurus ke nol)
 *  - garis kind=table (N2-P2): interpolasi linear tabel titik per 2 kt
 *  - U dibatasi ke rentang graf [0, 35] kt; di luar itu diberi peringatan
 *    dan U di-clamp (ekstrapolasi dengan batas atas jelas).
 */

import rawJson from './data/leeway_iamsar2022.json';

export interface LeewayLine {
  id: string;
  figure: 'N-2' | 'N-3';
  kind: 'linear' | 'table';
  a: number | null;
  b: number | null;
  confidence: 'tinggi' | 'sedang' | 'rendah';
  dashed: boolean;
  uncertain: boolean;
  note?: string;
  table?: { u: number[]; lw: number[] };
}

export interface LeewayCategory {
  id: string;
  figure: 'N-2' | 'N-3';
  label: string;
  divergenceDeg: number;
  probableLeewayErrorKts: number;
  lineId: string;
  confidence: 'tinggi' | 'sedang' | 'rendah';
  note?: string;
}

export interface LeewayData {
  meta: {
    source: string;
    provenance: string;
    units: Record<string, string>;
    kink_kts: number;
    wind_min_kts: number;
    wind_max_kts: number;
    verification_page: string;
    status_verifikasi: Record<string, string>;
  };
  lines: LeewayLine[];
  categories: LeewayCategory[];
  wind_current_fig_N1: {
    formula: string;
    table: { u: number[]; wc: number[] };
    latitude_rule_deg: {
      north_of_lat: number;
      south_of_lat: number;
      rotation: number;
      note: string;
    };
  };
}

export const LEEWAY_DATA = rawJson as unknown as LeewayData;

export const KINK_KTS = LEEWAY_DATA.meta.kink_kts; // 6
export const WIND_MIN_KTS = LEEWAY_DATA.meta.wind_min_kts; // 0
export const WIND_MAX_KTS = LEEWAY_DATA.meta.wind_max_kts; // 35

const LINE_BY_ID = new Map(LEEWAY_DATA.lines.map((l) => [l.id, l]));
const CAT_BY_ID = new Map(LEEWAY_DATA.categories.map((c) => [c.id, c]));

export function getLeewayCategory(id: string): LeewayCategory | undefined {
  return CAT_BY_ID.get(id);
}

export function listLeewayCategories(): LeewayCategory[] {
  return LEEWAY_DATA.categories;
}

/** Interpolasi linear dalam tabel titik (u naik, seragam). */
function interpTable(u: number[], v: number[], x: number): number {
  const n = u.length;
  if (x <= u[0]) return v[0];
  if (x >= u[n - 1]) return v[n - 1];
  for (let i = 0; i < n - 1; i++) {
    if (x >= u[i] && x <= u[i + 1]) {
      const t = (x - u[i]) / (u[i + 1] - u[i]);
      return v[i] + t * (v[i + 1] - v[i]);
    }
  }
  return v[n - 1];
}

export interface LeewaySpeedResult {
  /** Kecepatan leeway (kt) setelah clamp angin ke rentang graf. */
  speedKts: number;
  /** Angin efektif yang dipakai (setelah clamp). */
  windUsedKts: number;
  /** true bila angin input di luar rentang graf (ter-clamp). */
  clamped: boolean;
  lineId: string;
  confidence: LeewayLine['confidence'];
}

/**
 * Kecepatan leeway (kt) untuk kategori objek pada kecepatan angin U (kt).
 * Di luar rentang graf → clamp + tanda `clamped` (jangan diam-diam).
 */
export function leewaySpeedKts(categoryId: string, windKts: number): LeewaySpeedResult {
  const cat = CAT_BY_ID.get(categoryId);
  if (!cat) throw new Error(`Kategori leeway tidak dikenal: ${categoryId}`);
  const line = LINE_BY_ID.get(cat.lineId);
  if (!line) throw new Error(`Garis leeway tidak dikenal: ${cat.lineId}`);
  if (!Number.isFinite(windKts) || windKts < 0) {
    throw new Error(`Kecepatan angin tidak valid: ${windKts}`);
  }
  const clamped = windKts > WIND_MAX_KTS;
  const u = Math.min(windKts, WIND_MAX_KTS);
  let lw: number;
  if (u < KINK_KTS) {
    // LW(6)/6 · U — lurus ke nol di bawah kink (semua garis)
    const lw6 = leewayAt(line, KINK_KTS);
    lw = (lw6 / KINK_KTS) * u;
  } else {
    lw = leewayAt(line, u);
  }
  // leeway tidak bisa negatif (garis berintersep negatif dapat menghasilkan
  // nilai minus sangat kecil dekat kink — cangkok ke 0)
  return {
    speedKts: Math.max(0, lw),
    windUsedKts: u,
    clamped,
    lineId: line.id,
    confidence: line.confidence,
  };
}

/** Nilai leeway pada garis untuk u ≥ kink (linear atau tabel). */
function leewayAt(line: LeewayLine, u: number): number {
  if (line.kind === 'table' && line.table) {
    return interpTable(line.table.u, line.table.lw, u);
  }
  const a = line.a ?? 0;
  const b = line.b ?? 0;
  return a * u + b;
}

export interface WindCurrentResult {
  /** Kecepatan wind current (kt). */
  speedKts: number;
  /** Arah MENUJU (derajat true) — downwind diputar sesuai aturan lintang. */
  dirToDeg: number;
}

/**
 * Wind current Figure N-1: WC = 0.03576 × U (kt).
 * Arah (menuju) = downwind diputar: utara 10°N → 30° ke kanan (searah
 * jarum jam dilihat dari atas = ke kanan dari arah gerak), 10°N–10°S → 0°,
 * selatan 10°S → 30° ke kiri. `windFromDeg` = arah angin DATANG; downwind =
 * windFrom + 180.
 */
export function windCurrent(windKts: number, windFromDeg: number, lat: number): WindCurrentResult {
  const rule = LEEWAY_DATA.wind_current_fig_N1.latitude_rule_deg;
  const speed = 0.03576 * Math.max(0, windKts);
  const downwind = (windFromDeg + 180) % 360;
  let delta: number;
  if (lat > rule.north_of_lat) delta = rule.rotation; // kanan
  else if (lat < rule.south_of_lat) delta = -rule.rotation; // kiri
  else delta = 0;
  let dirTo = (downwind + delta) % 360;
  if (dirTo < 0) dirTo += 360;
  return { speedKts: speed, dirToDeg: dirTo };
}

/** Arah→komponen (konvensi arah MENUJU). */
export function dirToUV(speedKts: number, dirToDeg: number): [number, number] {
  const r = (dirToDeg * Math.PI) / 180;
  return [speedKts * Math.sin(r), speedKts * Math.cos(r)];
}

/** Arah DATANG→komponen (angin meteorologi: vektor MENUJU = dari+180). */
export function dirFromUV(speedKts: number, dirFromDeg: number): [number, number] {
  return dirToUV(speedKts, (dirFromDeg + 180) % 360);
}

/** Komponen→kecepatan + arah MENUJU. */
export function uvToDirTo(u: number, v: number): [number, number] {
  const speed = Math.hypot(u, v);
  let dir = (Math.atan2(u, v) * 180) / Math.PI;
  if (dir < 0) dir += 360;
  return [speed, dir];
}
