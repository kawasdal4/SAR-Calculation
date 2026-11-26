/**
 * BANK DATA ASET SRU PROFIL IAMSAR — COPY dari profil AusSAR (permintaan
 * operator: "Copy semua data alut udara dan laut yang ada di profile AusSAR
 * sebagai bank data, untuk keperluan generator soal, untuk penentuan lokasi
 * alut, untuk layer di peta" + "copy juga seluruh data bandara, dermaga,
 * pelabuhan").
 *
 * SATU SUMBER DATA (tidak ada duplikasi data — copy = memakai bank yang sama
 * dengan jalur AusSAR):
 *  - Aset alut  : `src/data/assets.json` via scenarioBank (SCENARIO_BANK_SEED)
 *    — armada ALUT Basarnas 80 kapal (KN SAR/RB, hull + pelabuhan sandar),
 *    helikopter & pesawat (VERIFIED) + katalog SIMULASI latihan.
 *  - Fasilitas  : `src/data/transportFacilities.json` (170 bandara/pelabuhan/
 *    terminal-dermaga koordinat VERIFIED dari CSV pemilik) + entri bandara/
 *    pelabuhan/helipad `src/data/locations.json` — sama dengan layer peta
 *    SeaMap dan pencocokan pangkalan AI (sruBases.matchSruBaseFacility).
 *
 * Pemakaian di profil IAMSAR:
 *  - Generator soal (iamsarCaseGenerator): komposisi SRU + pangkalan asal.
 *  - Penentuan lokasi alut: matchIamsarBaseLocation (nama pangkalan bebas →
 *    koordinat bank, TANPA mengarang — tanpa kecocokan → null).
 *  - Layer peta: iamsarAssetBankMapPoints (marker alut di pangkalan sandarnya).
 *  - Worksheet Alokasi Aset IAMSAR: preset pangkalan penuh + tambah lembar
 *    dari bank.
 *
 * Provenance tiap entri dipertahankan apa adanya (VERIFIED/UNVERIFIED/
 * SIMULATION) — tanpa penambahan data rekaan.
 */

import { listScenarioBank, type BankEntry } from './scenarioBank';
import {
  SAR_OFFICES,
  TRANSPORT_FACILITIES,
  type SarOfficeEntry,
  type TransportFacilityEntry,
} from './transportFacilities';
import type { SruType } from './assetAllocation';
import type { LatLng } from './sarCalculations';

// ---------------------------------------------------------------------------
// Bank ALUT (alut udara & laut) — dari bank aset AusSAR
// ---------------------------------------------------------------------------

/** Kategori bank aset yang dianggap ALUT pencari (udara/laut). */
const ALUT_CATEGORIES = new Set(['helicopter', 'fixed-wing', 'vessel']);

export interface IamsarAlutBankEntry {
  id: string;
  /** Nama bank (callsign armada / tipe pesawat-helikopter). */
  name: string;
  category: 'helicopter' | 'fixed-wing' | 'vessel';
  /** Domain alut — penentu tab Alokasi Aset tujuan. */
  domain: 'udara' | 'laut';
  /** Tipe SRU worksheet alokasi (klasifikasi udara/laut). */
  sruType: SruType;
  /** Nomor lambung armada ALUT (bila ada). */
  hullNo?: string;
  /** Teks pelabuhan/bandara sandar dari bank (belum tentu berkoordinat). */
  homeBaseName?: string;
  /** Koordinat sandar HASIL RESOLUSI bank lokasi (undefined = belum ketemu). */
  homeBasePos?: LatLng;
  /** Nama entri bank lokasi yang cocok (provenance resolusi). */
  homeBaseResolvedFrom?: string;
  verification: string;
  source: string;
  specs: {
    engine?: 'turbine' | 'piston';
    enduranceHours?: number;
    enduranceMinutes?: number;
    tasMaxKts?: number;
    tasSearchKts?: number;
    visibilityKm?: number;
    sruType?: 'rescue-vessel' | 'patrol-boat' | 'rib' | 'sea-rider';
    readinessStatus?: 'S' | 'US';
    readinessEnduranceHours?: number;
    readinessSpeedKts?: number;
    lengthM?: number;
    wingspanM?: number;
    mtowKg?: number;
    seatsPax?: number;
    cruiseSpeedKts?: number;
  };
}

/** Entri mentah bank aset (helikopter/fixed-wing/vessel — tanpa liferaft). */
export const IAMSAR_ALUT_BANK_SEED: BankEntry[] = listScenarioBank('asset')
  .filter((entry) => ALUT_CATEGORIES.has(entry.category));

function sruTypeFromBank(entry: BankEntry): SruType {
  if (entry.category === 'helicopter') return 'helicopter';
  if (entry.category === 'fixed-wing') return 'fixed-wing-aircraft';
  const declared = entry.specs.sruType;
  return declared ?? 'rescue-vessel';
}

/**
 * Bank ALUT IAMSAR — entri mentah + resolusi pangkalan (usaha pertama; entri
 * yang pangkalannya belum ketemu tetap masuk daftar, tanpa koordinat).
 */
export const IAMSAR_ALUT_BANK: IamsarAlutBankEntry[] = IAMSAR_ALUT_BANK_SEED.map((entry) => {
  const sruType = sruTypeFromBank(entry);
  return {
    id: entry.id,
    name: entry.name,
    category: entry.category as IamsarAlutBankEntry['category'],
    domain: sruType === 'helicopter' || sruType === 'fixed-wing-aircraft' ? 'udara' : 'laut',
    sruType,
    hullNo: entry.specs.hullNo,
    homeBaseName: entry.specs.homeBase,
    verification: entry.verification,
    source: entry.source,
    specs: {
      engine: entry.specs.engine,
      enduranceHours: entry.specs.enduranceHours,
      enduranceMinutes: entry.specs.enduranceMinutes,
      tasMaxKts: entry.specs.tasMaxKts,
      tasSearchKts: entry.specs.tasSearchKts,
      visibilityKm: entry.specs.visibilityKm,
      sruType: entry.specs.sruType,
      readinessStatus: entry.specs.readinessStatus,
      readinessEnduranceHours: entry.specs.readinessEnduranceHours,
      readinessSpeedKts: entry.specs.readinessSpeedKts,
      lengthM: entry.specs.lengthM,
      wingspanM: entry.specs.wingspanM,
      mtowKg: entry.specs.mtowKg,
      seatsPax: entry.specs.seatsPax,
      cruiseSpeedKts: entry.specs.cruiseSpeedKts,
    },
  };
});

// ---------------------------------------------------------------------------
// Bank bandara / pelabuhan / terminal-dermaga
// ---------------------------------------------------------------------------

export type IamsarBaseCategory = 'bandara' | 'pelabuhan' | 'terminal-dermaga' | 'helipad';

export interface IamsarBaseFacility {
  id: string;
  name: string;
  /** Kategori — transport (bandara/pelabuhan/terminal-dermaga/helipad) atau kantor SAR. */
  category: IamsarBaseCategory | 'kantor-sar' | 'kantor-pusat';
  lat: number;
  lng: number;
  verification: string;
  source: string;
  code?: string;
  cityRegion?: string;
}

const normalizeBaseName = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Seluruh bandara, pelabuhan, terminal/dermaga (+ helipad bank) BERKOORDINAT —
 * gabungan fasilitas CSV pemilik (VERIFIED) dan entri lokasi bank. Dedupe
 * berdasar nama ternormalisasi: entri CSV VERIFIED menang di atas entri bank
 * dengan nama sama.
 */
export const IAMSAR_BASE_FACILITIES: IamsarBaseFacility[] = (() => {
  const merged: IamsarBaseFacility[] = [];
  const seen = new Set<string>();
  const push = (entry: IamsarBaseFacility) => {
    const key = normalizeBaseName(entry.name);
    if (seen.has(key)) return;
    seen.add(key);
    merged.push(entry);
  };
  // 1) CSV pemilik — VERIFIED (bandara 132, pelabuhan 19, terminal/dermaga 19).
  for (const f of TRANSPORT_FACILITIES) {
    push({
      id: f.id,
      name: f.name,
      category: f.category,
      lat: f.lat,
      lng: f.lng,
      verification: f.verification,
      source: f.source,
      code: f.specs.code,
      cityRegion: f.specs.cityRegion,
    });
  }
  // 2) Kantor SAR hasil audit pemilik — jangkar pencocokan nama kota (mis.
  //    homeBase "Balikpapan"/"Banjarmasin" pada armada ALUT).
  for (const o of SAR_OFFICES) {
    push({
      id: o.id,
      name: o.name,
      category: o.category === 'kantor-pusat' ? 'kantor-pusat' : 'kantor-sar',
      lat: o.lat,
      lng: o.lng,
      verification: o.verification,
      source: o.source,
      cityRegion: o.specs.address,
    });
  }
  // 3) Entri lokasi bank (bandara/pelabuhan/helipad berkoordinat) yang belum
  //    terwakili CSV — tetap disimpan dengan provenance-nya sendiri.
  const facilityKinds = new Set(['bandara', 'pelabuhan', 'helipad']);
  for (const entry of listScenarioBank('location')) {
    if (!facilityKinds.has(entry.category)) continue;
    if (entry.lat === undefined || entry.lng === undefined) continue;
    push({
      id: entry.id,
      name: entry.name,
      category: entry.category as IamsarBaseCategory,
      lat: entry.lat,
      lng: entry.lng,
      verification: entry.verification,
      source: entry.source,
    });
  }
  return merged;
})();

/** Hanya bandara / pelabuhan / terminal-dermaga / helipad (tanpa kantor SAR). */
export const IAMSAR_TRANSPORT_BASES: IamsarBaseFacility[] = IAMSAR_BASE_FACILITIES.filter(
  (entry) => entry.category !== 'kantor-sar' && entry.category !== 'kantor-pusat',
);

export const IAMSAR_BASE_CATEGORY_LABELS: Record<IamsarBaseCategory | 'kantor-sar' | 'kantor-pusat', string> = {
  'bandara': 'Bandara',
  'pelabuhan': 'Pelabuhan',
  'terminal-dermaga': 'Terminal / Dermaga',
  'helipad': 'Helipad',
  'kantor-sar': 'Kantor SAR',
  'kantor-pusat': 'Kantor Pusat',
};

// ---------------------------------------------------------------------------
// Pencocokan nama pangkalan → koordinat bank (tanpa mengarang)
// ---------------------------------------------------------------------------

export interface IamsarBaseMatch {
  name: string;
  pos: LatLng;
  category: IamsarBaseCategory | 'kantor-sar' | 'kantor-pusat';
  verification: string;
  source: string;
}

interface IndexedBase {
  entry: IamsarBaseFacility;
  tokens: Set<string>;
  norm: string;
}

let baseIndexCache: IndexedBase[] | null = null;

function getBaseIndex(): IndexedBase[] {
  if (baseIndexCache) return baseIndexCache;
  baseIndexCache = IAMSAR_BASE_FACILITIES.map((entry) => {
    const norm = normalizeBaseName(entry.name);
    const tokens = new Set<string>([
      ...norm.split(' '),
      ...normalizeBaseName(entry.code ?? '').split(' '),
      ...(entry.cityRegion ? normalizeBaseName(entry.cityRegion).split(' ') : []),
    ].filter((t) => t !== ''));
    return { entry, tokens, norm };
  });
  return baseIndexCache;
}

const BASE_STOP_TOKENS = new Set([
  'bandara', 'airport', 'international', 'pelabuhan', 'port', 'terminal',
  'dermaga', 'pangkalan', 'kantor', 'sar', 'basarnas', 'tni', 'al', 'udara',
  'the', 'of', 'and', 'city',
]);

/**
 * Petakan nama pangkalan bebas (teks soal/AI/homeBase bank, mis. "DERMAGA
 * BRIN AMBON", "Balikpapan", "Bandara Juanda") → titik bank berkoordinat.
 * Skor token konservatif (≥ 0.5, minimal satu token kata utuh/nama ≥ 4 huruf);
 * entri VERIFIED diprioritaskan saat skor sama. Tanpa kecocokan → null
 * (pemanggil kembali ke perilaku lama — koordinat TIDAK dikarang).
 */
export function matchIamsarBaseLocation(rawName: string): IamsarBaseMatch | null {
  const query = normalizeBaseName(rawName ?? '');
  if (query === '') return null;
  const meaningful = query.split(' ').filter((t) => t.length >= 3 && !BASE_STOP_TOKENS.has(t));
  if (meaningful.length === 0) return null;

  let best: IndexedBase | null = null;
  let bestScore = 0;
  let bestVerified = false;
  for (const candidate of getBaseIndex()) {
    let hits = 0;
    for (const token of meaningful) {
      if (candidate.tokens.has(token) || candidate.norm.includes(token)) hits += 1;
    }
    if (hits === 0) continue;
    const score = hits / meaningful.length;
    const exactTokenHit = meaningful.some((t) => candidate.tokens.has(t));
    const longTokenHit = meaningful.some((t) => t.length >= 4 && candidate.norm.includes(t));
    if (!exactTokenHit && !longTokenHit) continue;
    const verified = candidate.entry.verification === 'VERIFIED';
    const better = score > bestScore + 1e-9
      || (Math.abs(score - bestScore) <= 1e-9 && verified && !bestVerified);
    if (better) {
      best = candidate;
      bestScore = score;
      bestVerified = verified;
    }
  }
  if (!best || bestScore < 0.5) return null;
  return {
    name: best.entry.name,
    pos: { lat: best.entry.lat, lng: best.entry.lng },
    category: best.entry.category,
    verification: best.entry.verification,
    source: best.entry.source,
  };
}

// Resolusi pangkalan alut dilakukan SETELAH matcher siap (matcher memakai
// IAMSAR_BASE_FACILITIES di atas): teks homeBase bank dicocokkan sekali saat
// modul dimuat; tanpa kecocokan → homeBasePos dibiarkan undefined (TIDAK
// dikarang) dan pencocokan ulang dapat dipanggil pemanggil lewat
// resolveIamsarAlutHomeBase.
export function resolveIamsarAlutHomeBase(entry: IamsarAlutBankEntry): void {
  const query = entry.homeBaseName?.trim() ?? '';
  if (query === '' || entry.homeBasePos) return;
  const match = matchIamsarBaseLocation(query);
  if (!match) return;
  entry.homeBasePos = match.pos;
  entry.homeBaseResolvedFrom = match.name;
}

for (const entry of IAMSAR_ALUT_BANK) resolveIamsarAlutHomeBase(entry);

// ---------------------------------------------------------------------------
// Layer peta — marker alut di pangkalan sandarnya
// ---------------------------------------------------------------------------

export interface IamsarAssetMapPoint {
  id: string;
  name: string;
  domain: 'udara' | 'laut';
  sruType: SruType;
  pos: LatLng;
  /** Teks tooltip peta — nama + pangkalan + spesifikasi + provenance. */
  tooltip: string;
}

/**
 * Titik peta untuk seluruh alut bank yang pangkalannya BERHASIL diresolusi
 * ke koordinat (tanpa mengarang titik). Banyak alut bersandar di kota yang
 * sama — titik tetap dibuat per alut; tooltip membedakannya.
 */
export function iamsarAssetBankMapPoints(): IamsarAssetMapPoint[] {
  const points: IamsarAssetMapPoint[] = [];
  for (const entry of IAMSAR_ALUT_BANK) {
    if (!entry.homeBasePos) continue;
    const specsBits: string[] = [];
    if (entry.specs.enduranceHours !== undefined) specsBits.push(`endurance ${entry.specs.enduranceHours} j`);
    if (entry.specs.tasMaxKts !== undefined) specsBits.push(`TAS max ${entry.specs.tasMaxKts} kts`);
    if (entry.specs.tasSearchKts !== undefined) specsBits.push(`TAS cari ${entry.specs.tasSearchKts} kts`);
    points.push({
      id: entry.id,
      name: entry.name,
      domain: entry.domain,
      sruType: entry.sruType,
      pos: entry.homeBasePos,
      tooltip: [
        entry.name,
        entry.homeBaseName ? `Sandar: ${entry.homeBaseName} → ${entry.homeBaseResolvedFrom ?? ''}` : (entry.homeBaseResolvedFrom ?? ''),
        specsBits.join(', '),
        `${entry.verification.toLowerCase()} (${entry.source})`,
      ].filter((part) => part.trim() !== '').join(' — '),
    });
  }
  return points;
}
