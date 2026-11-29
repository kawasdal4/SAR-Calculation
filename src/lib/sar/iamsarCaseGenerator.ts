/**
 * GENERATOR SOAL IAMSAR (deterministik ber-seed, tanpa LLM) — profil IAMSAR.
 *
 * Pemisahan profil §5b: lib ini MANDIRI dari generator AusSAR
 * (src/lib/sar/caseGenerator.ts) — hanya pola arsitektur + PRNG (mulberry32)
 * yang dipakai sama. Keluaran versi IAMSAR: soal dengan DATA LENGKAP untuk
 * rantai hitung IAMSAR Manual 2022 (App. K marine drift: ASW → WC/LW → TWC →
 * Datum; aeronautical: AWA K-10 → ADW K-6/K-7; ground: App. L darat) +
 * RENCANA ISIAN per worksheet (storeKey registry, src/methods/iamsar/forms/
 * registry) yang bisa diterapkan ke form asli lewat bridge IAMSAR.
 *
 * BANK DATA ALUT (permintaan operator — copy dari profil AusSAR): komposisi
 * SRU + pangkalan asal diambil dari bank alut udara & laut + bank bandara/
 * pelabuhan/terminal-dermaga (src/lib/sar/iamsarAssetBank.ts — satu sumber
 * dengan worksheet Alokasi Aset & layer peta) untuk keperluan generator soal,
 * penentuan lokasi alut, dan layer di peta. Bank kecil hardcoded tinggal
 * fallback.
 *
 * ATURAN ANGKA (anti-mengarang):
 * - Angka langsung dari bank/rentang fisik (arah/kecepatan angin, arus, SRU)
 *   — bagian soal "Diketahui".
 * - Nilai yang di IAMSAR dibaca dari Figure/Tabel cetak (Figure N-1 wind
 *   current & divergence; Tabel N-14 dp) DIKUTIP sebagai data soal
 *   ("hasil baca Figure N-1: …") — praktik standar naskah ujian; TIDAK ada
 *   tabel cetak yang disimulasikan diam-diam.
 * - Field yang dihitung engine (hours A.1 ASW, kft AWA, TPE, posisi datum,
 *   C.8/C.9 bila tidak dikutip) TIDAK diisi plan — ditandai completeness.
 */

import { hashSeedToNumber, mulberry32 } from './caseGenerator';
import { formatBasarnasDateLabel } from '@/methods/aussar/aswTime';
import { serializeAswSourceWindData } from './iamsarAswIntervals';
import { buildAswWorksheetRows } from './iamsarAswIntervals';
import {
  IAMSAR_ALUT_BANK,
  IAMSAR_TRANSPORT_BASES,
  type IamsarBaseFacility,
} from './iamsarAssetBank';

// ============================================================================
// Tipe & bank
// ============================================================================

export const IAMSAR_SCENARIO_TYPES = ['marine', 'aeronautical', 'ground'] as const;
export type IamsarScenarioType = (typeof IAMSAR_SCENARIO_TYPES)[number];

export const IAMSAR_SCENARIO_LABELS: Record<IamsarScenarioType, string> = {
  marine: 'Marine Drift (App. K — kapal/PIW hanyut)',
  aeronautical: 'Aeronautical (ditching — K-10 + K-6/K-7)',
  ground: 'Darat / Ground Team (App. L, bukan marine drift)',
};

export const IAMSAR_GEN_STYLES = ['ujian', 'resmi', 'kronologi'] as const;
export type IamsarGenStyle = (typeof IAMSAR_GEN_STYLES)[number];
export const IAMSAR_GEN_STYLE_LABELS: Record<IamsarGenStyle, string> = {
  ujian: 'Soal ujian (Diketahui/Ditanya)',
  resmi: 'Pesan RCC / laporan operasi',
  kronologi: 'Narasi kronologi insiden',
};

export type IamsarGenDifficulty = 'mudah' | 'sedang' | 'sulit';
export const IAMSAR_GEN_DIFFICULTIES: IamsarGenDifficulty[] = ['mudah', 'sedang', 'sulit'];

/** Tanggal dasar deterministik (tanpa Date.now di jalur generate). */
const BASE_DATE = '2026-01-15';

interface LkpBank {
  label: string;
  lat: number;
  lng: number;
}
/** Bank lokasi LKP (AOR BASARNAS) — jitter seeded ±0.25°. */
const LKP_BANK: LkpBank[] = [
  { label: 'perairan Selat Sunda', lat: -5.95, lng: 105.85 },
  { label: 'perairan Selat Makassar', lat: -3.5, lng: 118.2 },
  { label: 'Laut Jawa utara Jepara', lat: -6.1, lng: 110.4 },
  { label: 'perairan Selat Bangka', lat: -2.1, lng: 106.1 },
  { label: 'Selat Lombok utara', lat: -7.9, lng: 115.85 },
  { label: 'perairan Biak, Teluk Cenderawasih', lat: -1.7, lng: 135.9 },
];

interface LeewayBank {
  object: string;
  /** Leeway speed (% dari kecepatan angin) — dikutip sebagai data soal. */
  pct: number;
  /** Divergence leeway (±°). */
  divDeg: number;
  /** Label objek katalog N-4 (searchObjectCatalog) — wiring WS2/Zta otomatis. */
  searchObject: string;
  /** Id kategori leeway Figure N-2/N-3 (leeway_iamsar2022.json) — kunci lw.entry. */
  lwCategory: string;
}
const LEEWAY_BANK: LeewayBank[] = [
  { object: 'kapal karet 6 orang (liferaft)', pct: 1.3, divDeg: 15, searchObject: '6-person liferaft', lwCategory: 'n2-no-ballast-canopy-unknown' },
  { object: 'perahu kayu tanpa daya', pct: 1.8, divDeg: 20, searchObject: 'Boat <5 m (17 ft)', lwCategory: 'n3-skiff-flat-bottom' },
  { object: 'perahu motor 7 m tanpa daya', pct: 1.6, divDeg: 25, searchObject: 'Boat 7 m (23 ft)', lwCategory: 'n3-sport-boats-cuddy' },
  { object: 'kapal nelayan 5 GT tanpa daya', pct: 1.2, divDeg: 18, searchObject: 'Boat 12 m (40 ft)', lwCategory: 'n3-coastal-fishing-vessel-125m' },
];

interface SruBank {
  type: string;
  speedKts: number;
  enduranceH: number;
}
/**
 * FALLBACK bank SRU — dipakai HANYA bila bank aset AusSAR (iamsarAssetBank)
 * tidak menyediakan entri cukup. Data utama kini dari bank: armada ALUT
 * Basarnas 80 kapal + katalog helikopter/pesawat (VERIFIED/SIMULATION).
 */
const SRU_MARINE: SruBank[] = [
  { type: 'helikopter SAR', speedKts: 120, enduranceH: 3 },
  { type: 'pesawat CN-235 MPA', speedKts: 180, enduranceH: 6 },
  { type: 'kapal patroli', speedKts: 18, enduranceH: 24 },
  { type: 'perahu patroli cepat', speedKts: 30, enduranceH: 8 },
];

const SRU_AERO: SruBank[] = [
  { type: 'helikopter SAR', speedKts: 120, enduranceH: 3 },
  { type: 'pesawat fixed-wing SAR', speedKts: 160, enduranceH: 5 },
];

/**
 * Komposisi SRU dari BANK ASET AusSAR yang di-copy untuk IAMSAR
 * (iamsarAssetBank — armada ALUT + katalog alut udara/laut): tipe alut,
 * kecepatan cari, endurance, dan PANGKALAN ASAL (penentuan lokasi alut) dari
 * bank bandara (alut udara) / pelabuhan-terminal/dermaga (alut laut).
 * Deterministik ber-seed. Fallback ke bank lama bila bank aset kosong.
 */
function pickSruFromBank(
  scenarioType: IamsarScenarioType,
  count: number,
  rand: () => number,
): IamsarSruData[] {
  const wantedDomain = scenarioType === 'aeronautical' ? 'udara' : 'laut';
  // Urutan: entri VERIFIED (armada/katalog resmi) dulu, lalu SIMULASI latihan.
  const pool = IAMSAR_ALUT_BANK
    .filter((entry) => entry.domain === wantedDomain)
    .sort((a, b) => (a.verification === 'VERIFIED' ? 0 : 1) - (b.verification === 'VERIFIED' ? 0 : 1));
  // Pangkalan asal sesuai domain: bandara/helipad untuk udara, pelabuhan +
  // terminal/dermaga untuk laut — seluruh data bandara/dermaga/pelabuhan
  // bank (koordinat VERIFIED CSV pemilik diprioritaskan).
  const baseCategories = wantedDomain === 'udara'
    ? ['bandara', 'helipad']
    : ['pelabuhan', 'terminal-dermaga'];
  const bases = IAMSAR_TRANSPORT_BASES
    .filter((base) => baseCategories.includes(base.category))
    .sort((a, b) => (a.verification === 'VERIFIED' ? 0 : 1) - (b.verification === 'VERIFIED' ? 0 : 1));

  const result: IamsarSruData[] = [];
  const usedIdx = new Set<number>();
  const usedBaseIdx = new Set<number>();
  for (let i = 0; i < count && i < pool.length; i++) {
    let idx = Math.floor(rand() * pool.length);
    while (usedIdx.has(idx)) idx = (idx + 1) % pool.length;
    usedIdx.add(idx);
    const entry = pool[idx];
    const enduranceH = entry.specs.enduranceHours
      ?? (wantedDomain === 'udara' ? 3 : 24);
    let base: IamsarBaseFacility | undefined;
    if (bases.length > 0) {
      let bIdx = Math.floor(rand() * bases.length);
      while (usedBaseIdx.has(bIdx)) bIdx = (bIdx + 1) % bases.length;
      usedBaseIdx.add(bIdx);
      base = bases[bIdx];
    }
    result.push({
      type: entry.hullNo?.trim() || entry.name,
      speedKts: entry.specs.tasSearchKts ?? entry.specs.tasMaxKts
        ?? (wantedDomain === 'udara' ? 120 : 18),
      enduranceH,
      daylightH: rangeInt(rand, 6, 10),
      sruType: entry.sruType,
      domain: wantedDomain,
      baseName: base?.name ?? entry.homeBaseName?.trim() ?? '',
      baseLat: base?.lat,
      baseLng: base?.lng,
      baseSource: base ? `${base.verification.toLowerCase()} (${base.source})` : undefined,
      verification: entry.verification,
    });
  }
  return result;
}

/** Figure N-1 (App. N) — wind current & divergence per band kecepatan angin.
 *  Nilai dikutip di naskah sebagai hasil baca figur (data soal). */
export const FIGURE_N1_BANDS: Array<{ maxKts: number; currentKts: number; divDeg: number }> = [
  { maxKts: 10, currentKts: 0.1, divDeg: 45 },
  { maxKts: 20, currentKts: 0.2, divDeg: 40 },
  { maxKts: 30, currentKts: 0.3, divDeg: 35 },
  { maxKts: 40, currentKts: 0.4, divDeg: 30 },
  { maxKts: 50, currentKts: 0.5, divDeg: 25 },
  { maxKts: 60, currentKts: 0.6, divDeg: 20 },
  { maxKts: Number.POSITIVE_INFINITY, currentKts: 0.7, divDeg: 15 },
];

export function figureN1Lookup(windKts: number): { currentKts: number; divDeg: number } {
  const band = FIGURE_N1_BANDS.find((b) => windKts <= b.maxKts) ?? FIGURE_N1_BANDS[FIGURE_N1_BANDS.length - 1];
  return { currentKts: band.currentKts, divDeg: band.divDeg };
}

// ============================================================================
// Kasus hasil generate
// ============================================================================

export interface IamsarWindRow {
  /** Waktu observasi (HHMM Z) — marine. */
  obsTime?: string;
  /** Ketinggian observasi (ft) — aeronautical. */
  altFt?: number;
  /** Interval bawah band (marine: HHMM Z; aero: ft). */
  intFrom: string;
  /** Interval atas band. */
  intTo: string;
  dirDeg: number;
  spdKts: number;
}

export interface IamsarSruData {
  /** Label jenis/nama alut — dari bank aset AusSAR (armada/katalog). */
  type: string;
  /** Kecepatan pencarian (kts) — bank tasSearchKts/tasMaxKts atau default. */
  speedKts: number;
  enduranceH: number;
  /** Jam siang tersedia untuk pencarian. */
  daylightH: number;
  /** Tipe SRU worksheet alokasi (klasifikasi udara/laut) — dari bank. */
  sruType: 'rescue-vessel' | 'patrol-boat' | 'rib' | 'sea-rider' | 'helicopter' | 'fixed-wing-aircraft';
  /** Domain alut — penentu tab Alokasi Aset (udara/laut). */
  domain: 'udara' | 'laut';
  /** Pangkalan asal alut — bank bandara/pelabuhan/dermaga (penentuan lokasi). */
  baseName: string;
  baseLat?: number;
  baseLng?: number;
  /** Provenance pangkalan (VERIFIED CSV / bank lokasi). */
  baseSource?: string;
  /** Provenance bank aset (VERIFIED/UNVERIFIED/SIMULATION). */
  verification?: string;
}

export interface IamsarGeneratedCase {
  scenarioType: IamsarScenarioType;
  params: Required<Omit<GenerateIamsarCaseParams, 'seed' | 'incidentDateISO'>> & { seed: string; incidentDateISO: string };
  incident: { dateISO: string; distressTimeZ: string; label: string };
  lkp: { lat: number; lng: number; label: string; latStr: string; lngStr: string };
  /** Waktu datum (distress + drift interval, Z). */
  datumTimeZ: string;
  /** Tanggal datum (bisa besok bila interval melewati tengah malam). */
  datumDateISO: string;
  driftIntervalH: number;
  /** Angin permukaan per interval (marine). */
  windSurface: IamsarWindRow[];
  /** Angin atas per ketinggian (aeronautical). */
  windAloft: IamsarWindRow[];
  currents: {
    tc: { dirDeg: number; spdKts: number; src: string };
    sc?: { dirDeg: number; spdKts: number; src: string };
    owc?: { dirDeg: number; spdKts: number; src: string };
  };
  leeway: LeewayBank;
  /** Angin efektif rata-rata (kts) untuk kutipan Figure N-1. */
  n1WindKts: number;
  n1: { currentKts: number; divDeg: number };
  /** Probable error angin current (kts) — data soal (WC baris 7). */
  wcErrorKts: number;
  /** Visibilitas aktual (NM) — data soal marine; wiring lookup WS2/Zta (N-4/N-5/N-6). */
  visibilityNm: number;
  aircraft?: {
    tasKts: number;
    glideRatio: number;
    /** Heading saat insiden (°T); null = tidak diketahui (sulit). */
    headingDeg: number | null;
    altmaxFt: number;
    altminFt: number;
    parachuteAltFt: number;
    terrainAltFt: number;
  };
  ground?: {
    lastSeen: string;
    visibilityKm: number;
    teamSize: number;
    terrain: string;
    mapScale: string;
  };
  sru: IamsarSruData[];
}

export interface GenerateIamsarCaseParams {
  seed: string;
  scenarioType: IamsarScenarioType;
  difficulty?: IamsarGenDifficulty;
  datumIntervalH?: number;
  /** Override tanggal insiden (ISO) — default deterministik dari BASE_DATE. */
  incidentDateISO?: string;
}

// ============================================================================
// Helpers deterministik
// ============================================================================

const fmtHM = (h: number): string => `${String(Math.floor(((h % 24) + 24) % 24)).padStart(2, '0')}${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

function addHoursISO(dateISO: string, hours: number): { dateISO: string; timeZ: string } {
  const d = new Date(`${dateISO}T00:00:00Z`);
  d.setUTCMinutes(d.getUTCMinutes() + Math.round(hours * 60));
  const out = d.toISOString().slice(0, 10);
  const t = d.toISOString().slice(11, 16).replace(':', '');
  return { dateISO: out, timeZ: t };
}

/** Format lintang/bujur desimal → string sudut biasa (parseDegText kompatibel). */
const fmtCoord = (v: number): string => v.toFixed(4);

function pick<T>(rand: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}
function rangeInt(rand: () => number, min: number, max: number, step = 1): number {
  const n = min + Math.floor((rand() * (max - min + step)) / step) * step;
  return Math.min(max, n);
}
const rangeFloat = (rand: () => number, min: number, max: number, dp = 1): number =>
  Number((min + rand() * (max - min)).toFixed(dp));

// ============================================================================
// Generator
// ============================================================================

/** Kasus IAMSAR deterministik: seed sama + parameter sama → keluaran identik. */
export function generateIamsarCase(params: GenerateIamsarCaseParams): {
  case: IamsarGeneratedCase;
  warnings: string[];
  resolvedKnobs: Record<string, unknown>;
} {
  if (!params.seed || typeof params.seed !== 'string') {
    throw new Error('seed wajib diisi (string apa pun).');
  }
  if (!IAMSAR_SCENARIO_TYPES.includes(params.scenarioType)) {
    throw new Error(`scenarioType harus salah satu dari: ${IAMSAR_SCENARIO_TYPES.join(', ')}.`);
  }
  const difficulty = params.difficulty ?? 'sedang';
  if (!IAMSAR_GEN_DIFFICULTIES.includes(difficulty)) {
    throw new Error('difficulty harus mudah/sedang/sulit.');
  }
  const rand = mulberry32(hashSeedToNumber(`${params.seed}|${params.scenarioType}|${difficulty}`));
  const warnings: string[] = [];

  const knob = {
    mudah: { windRows: 2, currentLayers: 1, sruCount: 1, headingGiven: true },
    sedang: { windRows: 3, currentLayers: 2, sruCount: 2, headingGiven: true },
    sulit: { windRows: 4, currentLayers: 3, sruCount: 2, headingGiven: false },
  }[difficulty];

  const datumIntervalH = params.datumIntervalH ?? 15;
  if (![6, 12, 15, 18, 24].includes(datumIntervalH)) {
    throw new Error('datumIntervalH harus 6/12/15/18/24 jam.');
  }

  const loc = pick(rand, LKP_BANK);
  const lat = rangeFloat(rand, loc.lat - 0.25, loc.lat + 0.25, 4);
  const lng = rangeFloat(rand, loc.lng - 0.25, loc.lng + 0.25, 4);

  // Waktu insiden: hari ke-0..30 dari BASE_DATE, jam 00-18Z.
  const dayOffset = rangeInt(rand, 0, 30);
  const baseDate = new Date(`${BASE_DATE}T00:00:00Z`);
  baseDate.setUTCDate(baseDate.getUTCDate() + dayOffset);
  const dateISO = params.incidentDateISO ?? baseDate.toISOString().slice(0, 10);
  const distressHour = rangeInt(rand, 0, 18);
  const distressTimeZ = fmtHM(distressHour);
  const datumTime = addHoursISO(dateISO, distressHour + datumIntervalH);

  // Angin permukaan = OBSERVASI BMKG per 6 jam pada JAM SINKOPTIK
  // (00/06/12/18 — format tabel BMKG di soal kasus nyata): rentang observasi
  // mencakup distress→datum. Jam sinkoptik WAJIB karena potongan jendela
  // worksheet ASW (buildAswWorksheetRows, pasangan angin ±15 menit) hanya
  // menempel angin pada jendela ber-jam obs sinkoptik; obs di jam lain
  // membuat jendela tanpa angin → leeway kosong → datum null.
  const spanEndH = distressHour + datumIntervalH;
  const synStart = Math.floor(distressHour / 6) * 6;
  const synEnd = Math.ceil(spanEndH / 6) * 6;
  const synObs: Array<{ obsTime: string; dirDeg: number; spdKts: number }> = [];
  for (let h = synStart; h <= synEnd; h += 6) {
    synObs.push({
      obsTime: fmtHM(((h % 24) + 24) % 24),
      dirDeg: rangeInt(rand, 250, 340),
      spdKts: rangeInt(rand, 8, 25),
    });
  }
  const distressHhmm = fmtHM(distressHour);
  const datumHhmm = fmtHM(spanEndH % 24);
  const cutRows = buildAswWorksheetRows(
    synObs.map((o) => ({ obsTime: o.obsTime, windDirFrom: o.dirDeg, windSpeedKts: o.spdKts })),
    distressHhmm,
    datumHhmm,
    '6h',
  ) ?? [];
  const windSurface: IamsarWindRow[] = cutRows.length >= 2
    ? cutRows.map((row) => ({
      obsTime: row.timeObs,
      intFrom: row.intFrom,
      intTo: row.intTo,
      dirDeg: row.windDirFrom ?? 0,
      spdKts: row.windSpeedKts ?? 0,
    }))
    : synObs.map((o, i) => ({
      obsTime: o.obsTime,
      intFrom: o.obsTime,
      intTo: fmtHM(((((synStart + (i + 1) * 6) % 24) + 24) % 24)),
      dirDeg: o.dirDeg,
      spdKts: o.spdKts,
    }));
  // Angin efektif untuk kutipan Figure N-1: rata-rata tertimbang durasi
  // jendela distress→datum (hasil potongan resmi — bukan asumsi 6 jam flat).
  const totalH = cutRows.length >= 2
    ? cutRows.reduce((s, r) => s + r.hours, 0)
    : windSurface.length * 6;
  const n1WindKts = cutRows.length >= 2
    ? Math.round(cutRows.reduce((s, r) => s + (r.windSpeedKts ?? 0) * r.hours, 0) / Math.max(1e-9, totalH))
    : Math.round(windSurface.reduce((s, r) => s + r.spdKts, 0) / Math.max(1, windSurface.length));
  const n1 = figureN1Lookup(n1WindKts);
  const wcErrorKts = rangeFloat(rand, 0.1, 0.3, 1);

  // Arus: tidal selalu; sea current layer 2; OWC layer 3 (sulit).
  const currents: IamsarGeneratedCase['currents'] = {
    tc: { dirDeg: rangeInt(rand, 40, 120), spdKts: rangeFloat(rand, 0.3, 1.2, 1), src: 'tabel arus tidal (atlantis)' },
  };
  if (knob.currentLayers >= 2) {
    currents.sc = { dirDeg: rangeInt(rand, 180, 280), spdKts: rangeFloat(rand, 0.2, 0.8, 1), src: 'prakiraan arus permukaan BMKG' };
  }
  if (knob.currentLayers >= 3) {
    currents.owc = { dirDeg: rangeInt(rand, 0, 350), spdKts: rangeFloat(rand, 0.1, 0.5, 1), src: 'pengamatan kapal penjaga pantai' };
  }

  const leeway = pick(rand, LEEWAY_BANK);

  // SRU dari BANK ASET AusSAR yang di-copy (alut udara/laut + pangkalan
  // bandara/pelabuhan/dermaga); fallback ke bank kecil bila bank kosong.
  const sru: IamsarSruData[] = pickSruFromBank(params.scenarioType, knob.sruCount, rand);
  if (sru.length < knob.sruCount) {
    const bank = params.scenarioType === 'aeronautical' ? SRU_AERO : SRU_MARINE;
    const usedIdx = new Set<number>();
    for (let i = sru.length; i < knob.sruCount && i < bank.length; i++) {
      let idx = Math.floor(rand() * bank.length);
      while (usedIdx.has(idx)) idx = (idx + 1) % bank.length;
      usedIdx.add(idx);
      const b = bank[idx];
      sru.push({
        type: b.type,
        speedKts: b.speedKts,
        enduranceH: b.enduranceH,
        daylightH: rangeInt(rand, 6, 10),
        sruType: params.scenarioType === 'aeronautical'
          ? 'helicopter'
          : 'rescue-vessel',
        domain: params.scenarioType === 'aeronautical' ? 'udara' : 'laut',
        baseName: '',
      });
    }
    if (sru.length < knob.sruCount) {
      warnings.push(`Bank aset SRU hanya menyediakan ${sru.length} entri lengkap — jumlah SRU dikurangi.`);
    }
  }

  // Aeronautical: ditching — angin atas di 3000/6000/9000 ft (band ±1500 ft),
  // data pesawat dari bank; heading diberikan kecuali difficulty sulit.
  let aircraft: IamsarGeneratedCase['aircraft'] | undefined;
  const windAloft: IamsarWindRow[] = [];
  if (params.scenarioType === 'aeronautical') {
    const alts = [3000, 6000, 9000].slice(0, Math.max(2, knob.windRows - 1));
    for (const alt of alts) {
      windAloft.push({
        altFt: alt,
        intFrom: String(alt + 1500),
        intTo: String(alt - 1500),
        dirDeg: rangeInt(rand, 220, 320),
        spdKts: rangeInt(rand, 15, 55, 5),
      });
    }
    aircraft = {
      tasKts: rangeInt(rand, 120, 160, 5),
      glideRatio: pick(rand, [7, 8, 9, 10]),
      headingDeg: knob.headingGiven ? rangeInt(rand, 240, 340) : null,
      altmaxFt: pick(rand, [9000, 11000, 12000]),
      altminFt: 0,
      parachuteAltFt: pick(rand, [6000, 8000]),
      terrainAltFt: 0,
    };
    if (!knob.headingGiven) {
      warnings.push('Heading tidak diberikan (sulit) — displacement pesawat TIDAK dihitung; hanya drift parasut + TPE.');
    }
  }

  // Ground: data darat — marine drift worksheet TIDAK berlaku.
  let ground: IamsarGeneratedCase['ground'] | undefined;
  if (params.scenarioType === 'ground') {
    ground = {
      lastSeen: pick(rand, ['pos shelter ketinggian 2.400 m', 'jalur pendakian km 7', 'puncak bukit sekunder 1.850 m']),
      visibilityKm: pick(rand, [5, 10, 15]),
      teamSize: rangeInt(rand, 6, 18),
      terrain: pick(rand, ['lereng hutan tebal', 'padang rumput alpin', 'lereng berbatu curam']),
      mapScale: '1:50.000',
    };
    warnings.push('Skenario darat: worksheet marine drift App. K TIDAK berlaku — pakai pencarian darat (App. L, spacing/POD darat).');
  }

  // Visibilitas aktual MARINE (data soal — wiring lookup WS2/Zta Appendix N):
  // dipilih persis di kolom Tabel N-4 (5/10/15/20 NM) agar rantai lookup
  // berjalan tanpa keputusan planner tambahan.
  const visibilityNm = params.scenarioType === 'marine' ? pick(rand, [5, 10, 15, 20]) : 0;

  const caseOut: IamsarGeneratedCase = {
    scenarioType: params.scenarioType,
    params: { seed: params.seed, scenarioType: params.scenarioType, difficulty, datumIntervalH, incidentDateISO: dateISO },
    incident: { dateISO, distressTimeZ, label: pick(rand, ['kapal karet terbalik', 'kapal tunda mengalami kebocoran', 'pesawat ditching', 'pendaki dilaporkan hilang']) },
    lkp: { lat, lng, label: loc.label, latStr: fmtCoord(lat), lngStr: fmtCoord(lng) },
    datumTimeZ: datumTime.timeZ,
    datumDateISO: datumTime.dateISO,
    driftIntervalH: datumIntervalH,
    windSurface,
    windAloft,
    currents,
    leeway,
    n1WindKts,
    n1,
    wcErrorKts,
    visibilityNm,
    aircraft,
    ground,
    sru,
  } as IamsarGeneratedCase;

  return {
    case: caseOut,
    warnings,
    resolvedKnobs: { difficulty, windRows: knob.windRows, currentLayers: knob.currentLayers, sruCount: knob.sruCount, headingGiven: knob.headingGiven },
  };
}

// ============================================================================
// Rencana isian worksheet (storeKey registry) — data soal → form asli IAMSAR
// ============================================================================

export interface IamsarPlanEntry {
  formId: string;
  /** storeKey → nilai (sudah sesuai registry — divalidasi di test + client). */
  values: Record<string, string>;
  /** Catatan sumber baris plan (mis. "dikutip dari Figure N-1"). */
  note?: string;
}

/**
 * Peta kasus → nilai per form asli IAMSAR. Field yang dihitung engine
 * (hours/kft, posisi datum, TPE) TIDAK diisi; lookup buku yang tidak
 * dikutip soal (Tabel N-14 dp) dibiarkan + ditandai completeness.
 */
export function buildIamsarApplyPlan(c: IamsarGeneratedCase): IamsarPlanEntry[] {
  const plan: IamsarPlanEntry[] = [];

  if (c.scenarioType === 'marine') {
    // ASW (K-19 part A) — baris observasi per interval 6 jam; hours (A)
    // dihitung engine dari interval → tidak diisi.
    const asw: Record<string, string> = {};
    c.windSurface.forEach((r, i) => {
      const rk = i + 1;
      asw[`asw.A.1-r${rk}-time`] = r.obsTime ?? '';
      asw[`asw.A.1-r${rk}-intFrom`] = r.intFrom;
      asw[`asw.A.1-r${rk}-intTo`] = r.intTo;
      asw[`asw.A.1-r${rk}-dir`] = String(r.dirDeg);
      asw[`asw.A.1-r${rk}-spd`] = String(r.spdKts);
    });
    // SUMBER ANGIN (kunci keputusan asw.sourceWindData) — data BMKG soal
    // sebagai deret observasi: panel ASW memotong jendela distress→datum
    // dari deret INI (buildAswWorksheetRows — angin menempel per jendela,
    // ±15 menit) sehingga potong-ulang otomatis TIDAK PERNAH menghapus
    // angin (root cause lama: baris dir/spd langsung tertimpa '' saat
    // pemotongan jendela → leeway LW (K-28) kosong → datum G.1/G.2 null →
    // seluruh rantai Zta/EA mati).
    asw['asw.sourceWindData'] = serializeAswSourceWindData(
      c.windSurface.map((r) => ({
        obsTime: r.obsTime ?? '',
        windDirFrom: r.dirDeg,
        windSpeedKts: r.spdKts,
      })),
    );
    asw['asw.obsIntervalMode'] = '6h';
    // WAKTU DISTRESS/DATUM (format Basarnas "MMDD.HHMM" — data soal):
    // kunci keputusan rantai hilir — kotak Date/time header L-1/L-4/L-7
    // (identityHeader) dan seed waktu keberangkat Pusat Keputusan membaca
    // kunci ini; tanpa itu ETA/daylight/T/Z seluruhnya kosong.
    const mmddOf = (iso: string): string => {
      const m = iso.match(/^\d{4}-(\d{2})-(\d{2})/);
      return m ? `${m[1]}${m[2]}` : '';
    };
    const hhmmOf = (z: string): string => (z.match(/(\d{4})/)?.[1] ?? '');
    if (mmddOf(c.incident.dateISO) && hhmmOf(c.incident.distressTimeZ)) {
      asw['asw.distressTime'] = `${mmddOf(c.incident.dateISO)}.${hhmmOf(c.incident.distressTimeZ)}`;
    }
    if (mmddOf(c.datumDateISO) && hhmmOf(c.datumTimeZ)) {
      asw['asw.datumTime'] = `${mmddOf(c.datumDateISO)}.${hhmmOf(c.datumTimeZ)}`;
    }
    plan.push({ formId: 'iamsar-asw', values: asw });

    // WC (K-26) — baris 3/4 dikutip dari Figure N-1 (data soal); baris 7
    // WCe = data soal.
    plan.push({
      formId: 'iamsar-wc',
      values: {
        'wc.3': c.n1.currentKts.toFixed(1),
        'wc.4': String(c.n1.divDeg),
        'wc.7': c.wcErrorKts.toFixed(1),
      },
      note: `wc.3/wc.4 = baca Figure N-1 pada angin efektif ${c.n1WindKts} kts (tercantum di soal).`,
    });

    // TWC (K-22) — part B sumber arus; komponen error (B.1c/B.2c/B.4c) pakai
    // default instruksi worksheet → tidak diisi.
    const twc: Record<string, string> = {
      'twc.B.1a': c.currents.tc.src,
      'twc.B.1b-dir': String(c.currents.tc.dirDeg),
      'twc.B.1b-spd': c.currents.tc.spdKts.toFixed(1),
    };
    if (c.currents.sc) {
      twc['twc.B.2a'] = c.currents.sc.src;
      twc['twc.B.2b-dir'] = String(c.currents.sc.dirDeg);
      twc['twc.B.2b-spd'] = c.currents.sc.spdKts.toFixed(1);
    }
    if (c.currents.owc) {
      twc['twc.B.4a'] = c.currents.owc.src;
      twc['twc.B.4b-dir'] = String(c.currents.owc.dirDeg);
      twc['twc.B.4b-spd'] = c.currents.owc.spdKts.toFixed(1);
    }
    plan.push({ formId: 'iamsar-twc', values: twc });

    // Datum (K-13/K-14) — LKP + interval; C.2 ASWDVe dari worksheet ASW →
    // tidak diisi (hulu).
    plan.push({
      formId: 'iamsar-k13-datum',
      values: {
        lat: c.lkp.latStr,
        lng: c.lkp.lngStr,
        intervalHours: String(c.driftIntervalH),
      },
    });

    // Total probable error (K-31) — default panduan instruksi A.1/C.1
    // (Tabel N-1/N-2: GPS fix error 0.1 NM; DR rate Tabel N-3; jarak DR 0 —
    // posisi soal adalah fix). Tanpa ini rantai Datum → peta tidak jalan.
    plan.push({
      formId: 'iamsar-total-e',
      values: {
        fixErrorNm: '0.1',
        drRatePct: '15',
        drDistanceNm: '0',
        facilityFixErrorNm: '0.1',
      },
      note: 'Default instruksi K-31: fix error Tabel N-1/N-2 (GPS 0.1 NM), DR rate Tabel N-3, jarak DR 0 (posisi fix).',
    });

    // SEARCH CONDITIONS + IDENTITAS (wiring hilir otomatis — permintaan
    // operator "Zta, Ea, dan seterusnya masih belum terisi"): objek katalog
    // N-4, visibilitas aktual (kolom persis Tabel N-4) dan band cuaca N-7
    // dari angin efektif — ketiga kunci ini dipakai lookup WS2 (Wu/fw) dan
    // Zta (baris 8/9) sehingga W otomatis mengalir ke baris 12 L-1.
    plan.push({
      formId: 'iamsar-zta',
      values: {
        'id.caseTitle': c.incident.label,
        'id.searchObject': c.leeway.searchObject,
        'zta.visNm': String(c.visibilityNm),
        'zta.weather': c.n1WindKts > 25 ? 'severe' : c.n1WindKts > 15 ? 'moderate' : 'calm',
      },
      note: `Objek katalog N-4 (${c.leeway.searchObject}), visibilitas ${c.visibilityNm} NM, band N-7 dari angin efektif ${c.n1WindKts} kts.`,
    });

    // LEEWAY ENTRY (K-28) — kategori Figure N-2/N-3 untuk objek soal →
    // engine Leeway → rantai Datum E.1/E.2/E.3. Tanpa ini baris Datum (G.1/G.2)
    // kosong dan Zta/EA tidak mengalir.
    plan.push({
      formId: 'iamsar-lw',
      values: { 'lw.entry': c.leeway.lwCategory },
      note: `Kategori leeway Figure N-2/N-3 untuk objek soal (${c.leeway.object}).`,
    });
  }

  if (c.scenarioType === 'aeronautical' && c.aircraft) {
    // AWA (K-10) — baris band ketinggian; kft (A) dihitung engine.
    const awa: Record<string, string> = {};
    c.windAloft.forEach((r, i) => {
      const rk = i + 1;
      awa[`awa.A.1-r${rk}-alt`] = String(r.altFt);
      awa[`awa.A.1-r${rk}-intFrom`] = r.intFrom;
      awa[`awa.A.1-r${rk}-intTo`] = r.intTo;
      awa[`awa.A.1-r${rk}-dir`] = String(r.dirDeg);
      awa[`awa.A.1-r${rk}-spd`] = String(r.spdKts);
    });
    plan.push({ formId: 'iamsar-awa', values: awa });

    // ADW (K-6/K-7) — part A insiden, part B data pesawat (pass aktif),
    // C.4/C.5 parasut/medan. C.2/C.3 (datum) & C.8/C.9 (dp Tabel N-14)
    // tidak diisi generator — baris C dihitung/dibaca saat pengerjaan.
    const a = c.aircraft;
    const adw: Record<string, string> = {
      // Identitas header — kunci bersama seluruh worksheet ber-header
      // (judul/objek insiden soal; di layar tetap editable oleh operator).
      'id.caseTitle': c.incident.label,
      'id.searchObject': c.incident.label,
      // Tanggal A.1 = format Basarnas "17 Nov 2026" (tanpa jam — jam ada di
      // kotak A.1 berikutnya yang menampilkan Z tercetak template).
      'adw.A.1-date': formatBasarnasDateLabel(c.incident.dateISO) ?? c.incident.dateISO,
      'adw.A.1-time': c.incident.distressTimeZ,
      'adw.A.2-lat': c.lkp.latStr,
      'adw.A.2-lng': c.lkp.lngStr,
      'adw.pass.B.1': String(a.altmaxFt),
      'adw.pass.B.2': String(a.altminFt),
      'adw.pass.B.4': String(a.glideRatio),
      'adw.pass.B.5': String(a.tasKts),
      'adw.C.4': String(a.parachuteAltFt),
      'adw.C.5': String(a.terrainAltFt),
    };
    if (a.headingDeg !== null) adw['adw.pass.B.9'] = String(a.headingDeg);
    plan.push({ formId: 'iamsar-adw', values: adw });
  }

  // Ground: marine drift worksheet TIDAK berlaku — tanpa plan worksheet.
  return plan;
}

// ============================================================================
// Kelengkapan data & kapabilitas
// ============================================================================

export interface IamsarCompletenessRow {
  label: string;
  status: 'ok' | 'lookup' | 'engine' | 'na';
  detail: string;
}

/** Peta kelengkapan: data soal (ok), lookup buku, hasil engine, atau tidak relevan. */
export function checkIamsarPlanCompleteness(c: IamsarGeneratedCase): IamsarCompletenessRow[] {
  const rows: IamsarCompletenessRow[] = [];
  if (c.scenarioType === 'marine') {
    rows.push({ label: 'Angin permukaan per interval (ASW K-19 part A)', status: 'ok', detail: `${c.windSurface.length} baris @6 jam` });
    rows.push({ label: 'Durasi tiap interval (A.1 hours)', status: 'engine', detail: 'dihitung engine dari interval From/To' });
    rows.push({ label: 'ASWe (B.1) & ASWDVe (B.2/C.2)', status: 'lookup', detail: 'pakai default instruksi worksheet bila soal tidak memberi' });
    rows.push({ label: 'Wind current + divergence (WC K-26 baris 3/4)', status: 'ok', detail: `dikutip Figure N-1 @ ${c.n1WindKts} kts: ${c.n1.currentKts} kts / ±${c.n1.divDeg}°` });
    rows.push({ label: 'WCe (baris 7)', status: 'ok', detail: `${c.wcErrorKts} kts` });
    rows.push({ label: 'Arus tidal / sea / OWC (TWC K-22 part B)', status: 'ok', detail: Object.keys(c.currents).length + ' komponen arus' });
    rows.push({ label: 'Leeway object (% + divergence)', status: 'ok', detail: `${c.leeway.object}: ${c.leeway.pct}% / ±${c.leeway.divDeg}°` });
    rows.push({ label: 'LKP + drift interval (Datum K-13 A.3/B.2)', status: 'ok', detail: `${c.lkp.latStr}, ${c.lkp.lngStr} · ${c.driftIntervalH} jam` });
    rows.push({ label: 'Posisi datum & TPE (Datum C/E)', status: 'engine', detail: 'dihitung engine dari worksheet hulu' });
    rows.push({ label: `SRU (${c.sru.length}) kecepatan/endurance/daylight`, status: 'ok', detail: c.sru.map((s) => `${s.type} ${s.speedKts} kts/${s.enduranceH}j`).join('; ') });
  } else if (c.scenarioType === 'aeronautical') {
    rows.push({ label: 'Angin atas per ketinggian (AWA K-10 part A)', status: 'ok', detail: `${c.windAloft.length} baris band ±1500 ft` });
    rows.push({ label: 'Ribuan feet per band (A.1 kft)', status: 'engine', detail: 'dihitung engine dari interval' });
    rows.push({ label: 'Altmax/Altmin, glide ratio, TASg (ADW part B)', status: 'ok', detail: `${c.aircraft?.altmaxFt}/${c.aircraft?.altminFt} ft · gr ${c.aircraft?.glideRatio} · ${c.aircraft?.tasKts} kts` });
    rows.push({ label: 'Heading (B.9)', status: c.aircraft?.headingDeg !== null ? 'ok' : 'na', detail: c.aircraft?.headingDeg !== null ? `${c.aircraft?.headingDeg}°T` : 'tidak diketahui — displacement pesawat tidak dihitung' });
    rows.push({ label: 'dp1/dp2 (C.8/C.9)', status: 'lookup', detail: 'baca Tabel N-14 dari ketinggian opening/terrain saat pengerjaan' });
    rows.push({ label: 'Posisi/jam datum (C.2/C.3, C.11)', status: 'engine', detail: 'hasil ADW part B (glide) + waktu turun' });
    rows.push({ label: `SRU (${c.sru.length}) kecepatan/endurance/daylight`, status: 'ok', detail: c.sru.map((s) => `${s.type} ${s.speedKts} kts/${s.enduranceH}j`).join('; ') });
  } else {
    rows.push({ label: 'Marine drift worksheet (App. K)', status: 'na', detail: 'TIDAK berlaku — skenario darat' });
    rows.push({ label: 'Posisi terakhir terlihat + medan', status: 'ok', detail: `${c.ground?.lastSeen} · ${c.ground?.terrain}` });
    rows.push({ label: 'Visibilitas + ukuran tim', status: 'ok', detail: `${c.ground?.visibilityKm} km · ${c.ground?.teamSize} orang` });
    rows.push({ label: 'Peta', status: 'ok', detail: c.ground?.mapScale ?? '' });
    rows.push({ label: 'Spacing/POD darat (App. L)', status: 'lookup', detail: 'tabel pencarian darat App. L saat pengerjaan' });
  }
  return rows;
}

/** Kapabilitas generator (GET) untuk form UI. */
export function describeIamsarGeneratorCapabilities(): Record<string, unknown> {
  return {
    scenarioTypes: IAMSAR_SCENARIO_TYPES.map((s) => ({ id: s, label: IAMSAR_SCENARIO_LABELS[s] })),
    styles: IAMSAR_GEN_STYLES.map((s) => ({ id: s, label: IAMSAR_GEN_STYLE_LABELS[s] })),
    difficulties: IAMSAR_GEN_DIFFICULTIES,
    datumIntervals: [6, 12, 15, 18, 24],
    banks: { lkp: LKP_BANK.length, leeway: LEEWAY_BANK.length, sruMarine: IAMSAR_ALUT_BANK.filter((e) => e.domain === 'laut').length, sruAero: IAMSAR_ALUT_BANK.filter((e) => e.domain === 'udara').length },
    note: 'Deterministik ber-seed (mulberry32) — tanpa LLM; nilai Figure N-1/Tabel N-14 dikutip sebagai data soal, bukan disimulasikan.',
  };
}

// ============================================================================
// Naskah soal versi IAMSAR (3 gaya, deterministik)
// ============================================================================

const fmtZ = (timeZ: string): string => `${timeZ.slice(0, 2)}:${timeZ.slice(2, 4)}Z`;

/** Format lintang/bujur desimal → string derajat-menit hemisfer (gaya naskah). */
export function formatCoordStr(latStr: string, lngStr: string): string {
  const lat = Number(latStr);
  const lng = Number(lngStr);
  const ns = lat < 0 ? 'S' : 'N';
  const ew = lng < 0 ? 'W' : 'E';
  const dm = (v: number, h: string): string => {
    const a = Math.abs(v);
    return `${Math.floor(a)}°${((a - Math.floor(a)) * 60).toFixed(1)}'${h}`;
  };
  return `${dm(lat, ns)} ${dm(lng, ew)}`;
}

function marineDataBlock(c: IamsarGeneratedCase): string[] {
  const rows = c.windSurface.map(
    (r, i) => `  • Observasi angin BMKG ${i + 1} (jam ${r.obsTime}Z, interval ${r.intFrom}–${r.intTo}Z): arah ${r.dirDeg}°T, kecepatan ${r.spdKts} kts`,
  );
  const currents = [
    `  • Arus tidal: ${c.currents.tc.dirDeg}°T / ${c.currents.tc.spdKts} kts`,
  ];
  if (c.currents.sc) currents.push(`  • Arus permukaan (SC): ${c.currents.sc.dirDeg}°T / ${c.currents.sc.spdKts} kts`);
  if (c.currents.owc) currents.push(`  • Arus lain (OWC): ${c.currents.owc.dirDeg}°T / ${c.currents.owc.spdKts} kts`);
  return [
    `  • LKP: ${formatCoordStr(c.lkp.latStr, c.lkp.lngStr)} (${c.lkp.label})`,
    `  • Waktu distress: ${c.incident.dateISO} ${fmtZ(c.incident.distressTimeZ)}`,
    `  • Waktu datum: ${fmtZ(c.datumTimeZ)} (${c.driftIntervalH} jam setelah distress)`,
    `  • Objek: ${c.leeway.object} — leeway ${c.leeway.pct}% dari angin, divergence ±${c.leeway.divDeg}°`,
    ...(c.visibilityNm > 0 ? [`  • Visibilitas aktual: ${c.visibilityNm} NM`] : []),
    ...rows,
    ...currents,
    `  • Wind current (baca Figure N-1 pada angin efektif ${c.n1WindKts} kts): ${c.n1.currentKts} kts, divergence ±${c.n1.divDeg}°`,
    `  • Probable error wind current (WCe): ${c.wcErrorKts} kts`,
    `  • SRU: ${c.sru.map((s) => `${s.type} ${s.speedKts} kts (endurance ${s.enduranceH} j, daylight ${s.daylightH} j${s.baseName ? `, pangkalan ${s.baseName}` : ''})`).join('; ')}`,
  ];
}

function aeroDataBlock(c: IamsarGeneratedCase): string[] {
  const a = c.aircraft!;
  const rows = c.windAloft.map(
    (r) => `  • ${r.altFt} ft (band ${r.intTo}–${r.intFrom} ft): arah ${r.dirDeg}°T, kecepatan ${r.spdKts} kts`,
  );
  return [
    `  • Waktu/jam insiden (bailout): ${c.incident.dateISO} ${fmtZ(c.incident.distressTimeZ)}`,
    `  • Posisi insiden: ${formatCoordStr(c.lkp.latStr, c.lkp.lngStr)}`,
    `  • Pesawat: TAS ${a.tasKts} kts, glide ratio ${a.glideRatio}:1, heading ${a.headingDeg !== null ? `${a.headingDeg}°T` : 'TIDAK DIKETAHUI'}`,
    `  • Ketinggian: Altmax ${a.altmaxFt} ft, Altmin ${a.altminFt} ft (permukaan laut), altitude parasut terbuka ${a.parachuteAltFt} ft`,
    ...rows,
    `  • SRU: ${c.sru.map((s) => `${s.type} ${s.speedKts} kts (endurance ${s.enduranceH} j${s.baseName ? `, pangkalan ${s.baseName}` : ''})`).join('; ')}`,
  ];
}

function groundDataBlock(c: IamsarGeneratedCase): string[] {
  const g = c.ground!;
  return [
    `  • LKP / terakhir terlihat: ${g.lastSeen}`,
    `  • Medan: ${g.terrain}, peta ${g.mapScale}`,
    `  • Visibilitas: ${g.visibilityKm} km`,
    `  • Ground team: ${g.teamSize} orang`,
    `  • Waktu insiden: ${c.incident.dateISO} ${fmtZ(c.incident.distressTimeZ)}`,
  ];
}

/** Naskah soal versi IAMSAR — semua data rantai hitung App. K/L tercantum. */
export function buildIamsarNaskah(c: IamsarGeneratedCase, style: IamsarGenStyle): { style: IamsarGenStyle; text: string } {
  const isMarine = c.scenarioType === 'marine';
  const isAero = c.scenarioType === 'aeronautical';
  const data = isMarine ? marineDataBlock(c) : isAero ? aeroDataBlock(c) : groundDataBlock(c);
  const scope =
    isMarine
      ? 'worksheet Marine Drift IAMSAR Manual 2022: ASW (K-19), Wind Current (K-26), Total Water Current (K-22), Datum (K-13/K-14)'
      : isAero
        ? 'worksheet Aeronautical IAMSAR Manual 2022: AWA (K-10) dan Aeronautical Drift (K-6/K-7)'
        : 'pencarian DARAT IAMSAR App. L (marine drift App. K TIDAK berlaku)';
  const questions = isMarine
    ? [
        'a. Hitung ASW (arah & kecepatan angin permukaan efektif) — worksheet K-19 part A.',
        'b. Hitung Total Water Current (TWC) — worksheet K-22 (TC + SC + OWC; WC dari K-26).',
        'c. Hitung Datum (posisi & waktu) dengan leeway dan TWC — worksheet K-13/K-14.',
        'd. Jelaskan data apa yang masih kurang bila alokasi usaha (App. L) akan dihitung.',
      ]
    : isAero
      ? [
          'a. Hitung Average Wind Aloft (AWA) — worksheet K-10.',
          'b. Hitung drift/jarak pesawat (glide) dan drift parasut — worksheet K-6/K-7 part B.',
          'c. Tentukan posisi datum permukaan dan TPE — worksheet K-6/K-7 part C.',
          `d. Bila heading ${c.aircraft?.headingDeg !== null ? 'diberikan' : 'TIDAK diketahui'}, jelaskan konsekuensinya pada displacement pesawat.`,
        ]
      : [
          'a. Jelaskan mengapa marine drift worksheet (App. K) TIDAK berlaku pada kasus ini.',
          'b. Usulkan distribusi probabilitas awal pencarian darat dari data medan.',
          'c. Tentukan spacing dan POD yang wajar untuk ground team (App. L).',
        ];

  let text: string;
  if (style === 'ujian') {
    text = [
      `SOAL — PROFIL IAMSAR (IAMSAR Manual 2022, Vol. II)`,
      ``,
      `Skenario: ${IAMSAR_SCENARIO_LABELS[c.scenarioType]}.`,
      `Selesaikan dengan ${scope}.`,
      ``,
      `DIKETAHUI:`,
      ...data,
      ``,
      `DITANYA:`,
      ...questions,
    ].join('\n');
  } else if (style === 'resmi') {
    text = [
      `PESAN RCC — RENCANA PENCARIAN (profil IAMSAR, IAMSAR Manual 2022)`,
      ``,
      `SITUASI: ${c.incident.label} pada ${c.incident.dateISO} ${fmtZ(c.incident.distressTimeZ)}, posisi ${formatCoordStr(c.lkp.latStr, c.lkp.lngStr)} (${c.lkp.label}).`,
      `DATA OPERASI:`,
      ...data,
      ``,
      `TINDAKAN: Olah ${scope}. Hitung datum dan siapkan alokasi usaha berikutnya; laporkan POS/POC setiap siklus pencarian.`,
    ].join('\n');
  } else {
    text = [
      `KRONOLOGI INSIDEN (profil IAMSAR — IAMSAR Manual 2022)`,
      ``,
      `Pada ${c.incident.dateISO} pukul ${fmtZ(c.incident.distressTimeZ)}, ${c.incident.label} dilaporkan di ${c.lkp.label} pada posisi ${formatCoordStr(c.lkp.latStr, c.lkp.lngStr)}.`,
      isMarine
        ? `Objek pencarian ${c.leeway.object} diperkirakan hanyut mengikuti angin dan arus; kondisi lingkungan direkam per interval enam jam:`
        : isAero
          ? `Pesawat melakukan bailout/ditching; kondisi angin atas direkam per ketinggian:`
          : `Tim darat disiapkan; kondisi lapangan:`,
      ...data,
      ``,
      `Sebagai SMC, susun perhitungan dengan ${scope}, mulai dari worksheet hulu hingga Datum.`,
    ].join('\n');
  }
  return { style, text };
}
