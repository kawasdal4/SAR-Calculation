/**
 * MONTE CARLO — model dua fase pesawat/helikopter (spesifikasi §3.5).
 *
 * Fase udara: offset dari titik kejadian memakai angin lapisan atas
 * (rata-rata berbobot dari WindAloftProvider) + Table N-13 (rate of descent
 * & glide ratio) dan Table N-14 (jarak drift parasut, zero glide).
 * Hasil: sebaran posisi awal fase permukaan + error sebaran udara.
 * Fase permukaan: kategori objek N-2/N-3 → algoritma drift maritim (engine).
 *
 * Pencarian DARAT di luar lingkup v1 (keputusan final §8 no.5).
 */

import rawTables from './data/tablesN13N14.json';
import { dirFromUV } from './leeway';

export interface N13Row {
  id: string;
  label: string;
  rodSeaLevelFtMin: number | null;
  rod7000FtMin: number | null;
  rodRangeFtMin?: [number, number] | null;
  glideRatio: number;
  experimental: boolean;
}

interface TablesJson {
  meta: { source: string; note: string };
  n13_parachutes: N13Row[];
  n14_opening_alts_ft: number[];
  n14_winds_kt: number[];
  n14_drift_distance_miles: Record<string, number[]>;
}

const TABLES = rawTables as unknown as TablesJson;

export function listParachutes(): N13Row[] {
  return TABLES.n13_parachutes;
}

export function getParachute(id: string): N13Row | undefined {
  return TABLES.n13_parachutes.find((p) => p.id === id);
}

/**
 * Rate of descent Table N-13 (ft/min): kolom terdekat ketinggian pembukaan —
 * ≤ 3.500 ft → kolom sea level; > 3.500 ft → kolom 7.000 ft bila ada.
 * Baris eksperimental (rentang 600–900) → null (planner wajib menetapkan).
 */
export function rateOfDescentFtMin(id: string, openingAltFt: number): {
  rodFtMin: number | null;
  column: 'sea-level' | '7000ft' | 'range' | null;
} {
  const row = getParachute(id);
  if (!row) return { rodFtMin: null, column: null };
  if (row.experimental) return { rodFtMin: null, column: 'range' };
  const use7000 = openingAltFt > 3500 && row.rod7000FtMin !== null;
  return use7000
    ? { rodFtMin: row.rod7000FtMin, column: '7000ft' }
    : { rodFtMin: row.rodSeaLevelFtMin, column: 'sea-level' };
}

/** Interpolasi bilinear Table N-14 (drift parasut, MIL → NM = ×0.868976). */
export function n14DriftDistanceNm(openingAltFt: number, windKts: number): number | null {
  const alts = TABLES.n14_opening_alts_ft;
  const winds = TABLES.n14_winds_kt;
  const a = Math.min(Math.max(openingAltFt, alts[alts.length - 1]), alts[0]);
  const w = Math.min(Math.max(windKts, winds[0]), winds[winds.length - 1]);
  const interp = (vals: number[], x: number): number => {
    for (let i = 0; i < vals.length - 1; i++) {
      if (x >= vals[i] && x <= vals[i + 1]) {
        const t = (x - vals[i]) / (vals[i + 1] - vals[i]);
        return t;
      }
    }
    return x >= vals[vals.length - 1] ? vals.length - 2 : 0;
  };
  const ai = interp(alts, a);
  const wi = interp(winds, w);
  const tbl = TABLES.n14_drift_distance_miles;
  const m00 = tbl[String(alts[ai])][wi];
  const m10 = tbl[String(alts[ai + 1])][wi];
  const m01 = tbl[String(alts[ai])][wi + 1];
  const m11 = tbl[String(alts[ai + 1])][wi + 1];
  const ta = (a - alts[ai]) / (alts[ai + 1] - alts[ai]);
  const tw = (w - winds[wi]) / (winds[wi + 1] - winds[wi]);
  const miles = m00 * (1 - ta) * (1 - tw) + m10 * ta * (1 - tw) + m01 * (1 - ta) * tw + m11 * ta * tw;
  return miles * 0.868976; // MIL → NM
}

export interface AirPhaseResult {
  /** Durasi fase udara (jam). */
  durationHours: number;
  /** Offset rata-rata posisi permukaan awal dari titik kejadian (NM, x/y). */
  offsetXNm: number;
  offsetYNm: number;
  /** Error sebaran fase udara (NM, probable error radius 50%). */
  aerialErrorNm: number;
  /** Rujukan yang dipakai (untuk catatan UI/laporan). */
  notes: string[];
}

/**
 * Fase udara — displacement memakai rata-rata angin lapisan atas berbobot
 * ketinggian (`aloftSpeedKts`, `aloftDirDeg` DATANG). Fallback: angin
 * permukaan (dicatat sebagai catatan). Durasi:
 *  - parasut: ketinggian pembukaan ÷ ROD N-13 (kolom terdekat);
 *  - glide: jarak glide (alt × ratio) ÷ kecepatan glide;
 *  - jatuh-lurus: fase jatuh bebas pendek — 0.1 jam (asumsi, dicatat).
 */
export function computeAirPhase(opts: {
  skenario: 'parasut' | 'glide' | 'jatuh-lurus';
  incidentAltitudeFt: number;
  parachuteTypeId?: string;
  glideRatio?: number;
  glideSpeedKts?: number;
  aloftSpeedKts?: number;
  aloftDirDeg?: number;
  surfaceWindSpeedKts?: number;
  surfaceWindDirDeg?: number;
  aerialErrorNm?: number;
}): AirPhaseResult {
  const notes: string[] = [];
  const useAloft = Number.isFinite(opts.aloftSpeedKts) && (opts.aloftSpeedKts ?? 0) > 0;
  const windKts = useAloft ? (opts.aloftSpeedKts as number) : (opts.surfaceWindSpeedKts ?? 0);
  const windFromDeg = useAloft ? (opts.aloftDirDeg as number) : (opts.surfaceWindDirDeg ?? 0);
  if (!useAloft) {
    notes.push(
      'Angin lapisan atas tidak tersedia — fase udara memakai angin permukaan (asumsi, kurang konservatif).',
    );
  } else {
    notes.push(`Angin lapisan atas rata-rata berbobot: ${windKts.toFixed(1)} kt dari ${Math.round(windFromDeg)}°.`);
  }
  const [wu, wv] = dirFromUV(windKts, windFromDeg); // komponen MENUJU
  let durationH = 0;
  if (opts.skenario === 'parasut') {
    const id = opts.parachuteTypeId ?? 'c9-escape';
    const rod = rateOfDescentFtMin(id, opts.incidentAltitudeFt);
    if (rod.rodFtMin === null) {
      notes.push(
        `Table N-13 baris eksperimental/tanpa nilai — pakai ROD asumsi 900 ft/min (cantumkan di laporan).`,
      );
      durationH = opts.incidentAltitudeFt / 900 / 60;
    } else {
      durationH = opts.incidentAltitudeFt / rod.rodFtMin / 60;
      notes.push(
        `Table N-13 (${id}): ROD ${rod.rodFtMin} ft/min (kolom ${rod.column}); durasi turun ${(durationH * 60).toFixed(1)} menit.`,
      );
    }
  } else if (opts.skenario === 'glide') {
    const ratio = opts.glideRatio ?? 8; // default asumsi glideslope 8:1
    const speed = opts.glideSpeedKts ?? 100;
    const glideNm = (opts.incidentAltitudeFt / 6076.12) * ratio; // ft → NM × ratio
    durationH = glideNm / Math.max(1, speed);
    notes.push(
      `Glide: rasio ${ratio}:1 → jarak ${glideNm.toFixed(1)} NM pada ${speed} kt → ${(durationH * 60).toFixed(1)} menit.`,
    );
  } else {
    durationH = 0.1;
    notes.push('Jatuh lurus (ditching/break-up): drift fase udara pendek — diasumsikan 0.1 jam.');
  }
  // validasi silang Table N-14 (parasut zero-glide): drift = angin × durasi
  const [du, dv] = [wu * durationH, wv * durationH];
  if (opts.skenario === 'parasut' && useAloft) {
    const n14 = n14DriftDistanceNm(opts.incidentAltitudeFt, windKts);
    const dist = Math.hypot(du, dv);
    if (n14 !== null) {
      notes.push(
        `Table N-14 (interpolasi): parachute drift ${n14.toFixed(1)} NM; model angin×durasi: ${dist.toFixed(1)} NM.`,
      );
    }
  }
  return {
    durationHours: durationH,
    offsetXNm: du,
    offsetYNm: dv,
    aerialErrorNm: opts.aerialErrorNm ?? 1,
    notes,
  };
}
