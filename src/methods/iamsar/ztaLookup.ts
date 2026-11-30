/**
 * RESOLVER FACTOR Zta (L-1 baris 8/9/10) dari tabel Appendix N yang sudah
 * terevaluasi (sweepWidthN.ts + podEffort.ts) — spesifikasi panduan §5.2 dan
 * klasifikasi §9: pemilihan tabel menurut PLATFORM + LINGKUNGAN OPERASI
 * FASILITAS, bukan posisi target.
 *
 * Aturan:
 *  - Nilai MANUAL (kolom Wu/fw/fv terisi) SELALU menang — resolver hanya
 *    mengisi yang kosong (tidak ada overwrite diam-diam).
 *  - Band visibilitas dipilih dengan konvensi aplikasi terdokumentasi
 *    (selectMarineVisibilityBandNm/selectAirVisibilityBandNm); altitude
 *    di-snap ke baris tabel terdekat (500/1000/2000 ft udara,
 *    500/1000/1500/2000 ft darat) — tanpa interpolasi.
 *  - fv: kapal & land = 1.0 (L-3, AT-18); aircraft = Table N-8 dengan band
 *    kecepatan eksplisit — tanpa band/objectClass → null (fail-closed).
 *  - Setiap nilai membawa sumber (tableId) untuk provenance.
 */
import {
  lookupWuN4,
  lookupWuN5,
  lookupWuN6,
  lookupWuN9,
  lookupFwN7,
  lookupFsN8,
  selectMarineVisibilityBandNm,
  selectAirVisibilityBandNm,
  type MarineObjectN4,
  type AirObjectN56,
  type LandObjectN9,
  type ObjectClassN8,
  type AirAltitudeFt,
  type LandAltitudeFt,
  type SpeedBandN8Fw,
  type SpeedBandN8Heli,
} from './sweepWidthN';
import { lookupFtN10, type LandObjectN10, type TerrainBandN10 } from './podEffort';

export type ZtaLookupPlatform = 'merchant_vessel' | 'helicopter' | 'fixed_wing' | 'land_visual';

export interface ZtaLookupRequest {
  /** Platform menentukan tabel Wu (N-4/N-5/N-6/N-9). */
  platform: ZtaLookupPlatform;
  /** Kategori objek sesuai tabel platform (mis. 'piw', 'liferaft-6', 'ship-gt91m', 'person'). */
  object: string;
  /** Visibilitas aktual (NM) → band tabel terpilih. */
  visibilityNm: number;
  /** Altitude pencarian (ft) — wajib untuk udara/darat. */
  altitudeFt?: number;
  /** Band cuaca N-7 (angin ATAU laut, pakai yang lebih buruk — keputusan operator). */
  weatherBand?: 'calm' | 'moderate' | 'severe';
  /** Kelompok objek kolom N-7. */
  objectClassN7?: 'piw-raft-small-boat' | 'other';
  /** Table N-8: klasifikasi objek (aircraft saja). */
  objectClassN8?: ObjectClassN8;
  /** Table N-8: band kecepatan pencarian eksplisit (aircraft saja). */
  speedBandN8?: 150 | 180 | 210 | 60 | 90 | 120 | 140;
  /** Table N-10 (land): objek + band vegetasi/terrain. */
  objectN10?: LandObjectN10;
  terrainBandN10?: TerrainBandN10;
  /** Footnote N-5/N-6: PIW @500 ft ×4 bila dipastikan memakai PFD. */
  piwPfdKnown?: boolean;
}

export interface ZtaLookupResult {
  wuNm: number | null;
  fwNm: number | null;
  fvNm: number | null;
  /** Provenance per nilai (tableId + parameter kunci). */
  sources: string[];
  /** Kegagalan fail-closed (objek tak dikenal, altitude di luar tabel, dst.). */
  errors: string[];
}

const AIR_ALT: AirAltitudeFt[] = [500, 1000, 2000];
const LAND_ALT: LandAltitudeFt[] = [500, 1000, 1500, 2000];

function snapAltitude(altFt: number | undefined, allowed: number[]): number | null {
  if (altFt === undefined || !Number.isFinite(altFt)) return null;
  let best = allowed[0];
  for (const a of allowed) if (Math.abs(a - altFt) < Math.abs(best - altFt)) best = a;
  return best;
}

/** Resolve Wu/fw/fv dari tabel Appendix N — tanpa interpolasi; gagal → null + alasan. */
export function resolveZtaFactors(req: ZtaLookupRequest): ZtaLookupResult {
  const sources: string[] = [];
  const errors: string[] = [];
  let wuNm: number | null = null;
  let fwNm: number | null = null;
  let fvNm: number | null = null;

  if (req.platform === 'merchant_vessel') {
    try {
      wuNm = lookupWuN4(req.object as MarineObjectN4, selectMarineVisibilityBandNm(req.visibilityNm));
      sources.push(`Table N-4 (object=${req.object}, vis=${selectMarineVisibilityBandNm(req.visibilityNm)} NM)`);
    } catch (e) {
      errors.push(`Table N-4: ${(e as Error).message}`);
    }
    fwNm = lookupFwN7(req.weatherBand ?? 'calm', req.objectClassN7 ?? 'other');
    sources.push(`Table N-7 (band=${req.weatherBand ?? 'calm'}, class=${req.objectClassN7 ?? 'other'})`);
    // AT-18: N-8 bukan untuk kapal — fv = 1.0 per instruksi L-3.
    fvNm = 1;
    sources.push('fv = 1.0 (Appendix L-3: vessel tidak memakai Table N-8)');
  } else if (req.platform === 'helicopter' || req.platform === 'fixed_wing') {
    const alt = snapAltitude(req.altitudeFt, AIR_ALT);
    if (alt === null) {
      errors.push('Altitude (ft) wajib untuk lookup Table N-5/N-6 (baris 500/1000/2000 ft).');
    } else {
      const band = selectAirVisibilityBandNm(req.visibilityNm);
      try {
        const opts = { piwPfdKnown: req.piwPfdKnown };
        wuNm =
          req.platform === 'helicopter'
            ? lookupWuN5(req.object as AirObjectN56, alt as AirAltitudeFt, band, opts)
            : lookupWuN6(req.object as AirObjectN56, alt as AirAltitudeFt, band, opts);
        sources.push(`Table ${req.platform === 'helicopter' ? 'N-5' : 'N-6'} (object=${req.object}, alt=${alt} ft, vis=${band} NM${req.piwPfdKnown ? ', PIW-PFD' : ''})`);
      } catch (e) {
        errors.push(`Table ${req.platform === 'helicopter' ? 'N-5' : 'N-6'}: ${(e as Error).message}`);
      }
      if (req.objectClassN8 !== undefined && req.speedBandN8 !== undefined) {
        try {
          // FacilityN8 memakai tanda hubung ('fixed-wing'); platform modul
          // memakai underscore — petakan eksplisit.
          const facilityN8 = req.platform === 'fixed_wing' ? ('fixed-wing' as const) : ('helicopter' as const);
          fvNm = lookupFsN8(facilityN8, req.objectClassN8, req.speedBandN8 as 150 | 60);
          sources.push(`Table N-8 (${req.platform}, object=${req.objectClassN8}, band=${req.speedBandN8} kts)`);
        } catch (e) {
          errors.push(`Table N-8: ${(e as Error).message}`);
        }
      } else {
        errors.push('Table N-8 butuh objectClassN8 + speedBandN8 eksplisit — fv dibiarkan kosong (fail-closed, tanpa tebak band).');
      }
      fwNm = lookupFwN7(req.weatherBand ?? 'calm', req.objectClassN7 ?? 'other');
      sources.push(`Table N-7 (band=${req.weatherBand ?? 'calm'}, class=${req.objectClassN7 ?? 'other'})`);
    }
  } else {
    // land_visual — AT-04: Wu dari N-9, ft dari N-10, fv = 1.0.
    const alt = snapAltitude(req.altitudeFt, LAND_ALT);
    if (alt === null) {
      errors.push('Altitude (ft) wajib untuk lookup Table N-9 (baris 500/1000/1500/2000 ft).');
    } else {
      const band = selectMarineVisibilityBandNm(req.visibilityNm);
      const wu = lookupWuN9(req.object as LandObjectN9, alt as LandAltitudeFt, band);
      if (wu === null) {
        errors.push(`Table N-9 tidak memberi nilai ("—") untuk object=${req.object}, alt=${alt} ft, vis=${band} NM — minta sumber/approval, jangan interpolasi.`);
      } else {
        wuNm = wu;
        sources.push(`Table N-9 (object=${req.object}, alt=${alt} ft, vis=${band} NM)`);
      }
      if (req.objectN10 !== undefined && req.terrainBandN10 !== undefined) {
        fwNm = lookupFtN10(req.objectN10, req.terrainBandN10);
        sources.push(`Table N-10 (object=${req.objectN10}, terrain=${req.terrainBandN10})`);
      } else {
        errors.push('Table N-10 butuh objectN10 + terrainBandN10 — ft dibiarkan kosong (fail-closed).');
      }
      fvNm = 1;
      sources.push('fv = 1.0 (Appendix L-3: land search tidak memakai Table N-8)');
    }
  }

  return { wuNm, fwNm, fvNm, sources, errors };
}

// ============================================================================
// KLASIFIKASI REQUEST LOOKUP DARI DATA WORKSHEET (wiring tabel Appendix N)
// ============================================================================

/** Input klasifikasi: semua dari worksheet/kunci store yang sudah ada. */
export interface ZtaLookupClassifyInput {
  /** Baris 2 — nama fasilitas (teks bebas). */
  facilityText: string;
  /** Baris 1 — designation/sub-area (teks bebas). */
  designationText: string;
  /** Tipe alut lembar Alokasi Aset bila cocok (SruType — 'helicopter' dll.). */
  assetType?: string;
  /** Teks objek pencarian gabungan (id.searchObject + lw.entry). */
  objectText: string;
  /** Visibilitas aktual (NM) — kunci zta.visNm; null → fail-closed. */
  visibilityNm: number | null;
  /** Altitude (ft) baris 7 — wajib untuk udara/darat. */
  altitudeFt: number | null;
  /** Band cuaca N-7 (keputusan operator/AI — pakai yang lebih buruk). */
  weatherBand: 'calm' | 'moderate' | 'severe' | null;
  /** V cari (kts) baris 3 — memilih band kecepatan Table N-8. */
  searchSpeedKts: number | null;
}

const N4_RAFT_CAPS = [4, 6, 15, 25] as const;
const N56_RAFT_CAPS = [1, 4, 6, 8, 10, 15, 20, 25] as const;
const N8_FW_BANDS: SpeedBandN8Fw[] = [150, 180, 210];
const N8_HELI_BANDS: SpeedBandN8Heli[] = [60, 90, 120, 140];

function nearest<T extends number>(v: number, list: readonly T[]): T {
  return list.reduce((best, x) => (Math.abs(x - v) < Math.abs(best - v) ? x : best));
}

/** Kapasitas rakit dari teks ("life raft kapasitas 6 orang") → null bila nihil. */
function raftCapacity(text: string): number | null {
  const m = /(?:raft|rakit|kolam)[^\d]{0,24}(\d{1,2})\s*(?:orang|person|pax|manusia)?/i.exec(text)
    // Bentuk label kategori ("6-person liferaft", "8 person life raft") — BUG
    // laporan operator "search altitude tidak auto-select": regex lama hanya
    // mencocokkan angka SETELAH kata raft, sehingga label AI "6-person
    // liferaft" (angka sebelum kata) → null → lookup App. N gagal fail-closed
    // → seed/auto-adopt altitude tidak pernah berjalan.
    ?? /(\d{1,2})\s*[- ]?\s*person\s*(?:life\s?raft|raft|rakit|kolam)/i.exec(text);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 1 && n <= 50 ? n : null;
}

/** Panjang kapal dari teks ("KM 12 m", "boat 7m") → null bila nihil. */
function vesselLengthM(text: string): number | null {
  const m = /(\d{1,3}(?:[.,]\d)?)\s*(?:m|meter|metre)\b/i.exec(text);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  return Number.isFinite(n) && n > 0 && n <= 400 ? n : null;
}

function vesselObjectN4(lenM: number): MarineObjectN4 | null {
  if (lenM <= 5) return 'boat-lt5m';
  if (lenM <= 9) return 'boat-7m';
  if (lenM <= 18) return 'boat-12m';
  return 'boat-24m';
}

function airObjectN56(cap: number | null, lenM: number | null, isPiw: boolean, isSail: boolean): AirObjectN56 | null {
  if (isPiw) return 'piw';
  if (cap !== null) return `liferaft-${nearest(cap, N56_RAFT_CAPS)}` as AirObjectN56;
  if (lenM !== null) {
    if (isSail) return lenM <= 5 ? 'sail-boat-5m' : lenM <= 8 ? 'sail-boat-8m' : lenM <= 12 ? 'sail-boat-12m' : 'sail-boat-15m';
    return lenM <= 5 ? 'power-boat-lt5m' : lenM <= 6 ? 'power-boat-6m' : lenM <= 10 ? 'power-boat-10m' : lenM <= 16 ? 'power-boat-16m' : 'power-boat-24m';
  }
  return null;
}

/**
 * Susun ZtaLookupRequest dari data worksheet — FAIL-CLOSED: bila platform,
 * objek, atau visibilitas tidak dapat ditentukan → null (tanpa tebakan;
 * kotak tetap diisi manual oleh operator). Nilai manual di kolom tetap
 * menang — engine hanya memakai lookup untuk baris yang kosong.
 */
export function classifyZtaLookupRequest(input: ZtaLookupClassifyInput): ZtaLookupRequest | null {
  if (input.visibilityNm === null || !Number.isFinite(input.visibilityNm) || input.visibilityNm <= 0) return null;
  const text = `${input.assetType ?? ''} ${input.facilityText} ${input.designationText}`;
  // 1) Platform: tipe alut lembar Alokasi Aset menang; sisanya kata kunci.
  let platform: ZtaLookupPlatform | null = null;
  const t = (input.assetType ?? '').toLowerCase();
  if (t === 'fixed-wing-aircraft') platform = 'fixed_wing';
  else if (t === 'helicopter') platform = 'helicopter';
  else if (t === 'rescue-vessel' || t === 'patrol-boat' || t === 'rib' || t === 'sea-rider') platform = 'merchant_vessel';
  else if (/tim\s?(sar|darat)|land\s?team|tim\s?rescue/i.test(text)) platform = 'land_visual';
  else if (/heli/i.test(text)) platform = 'helicopter';
  else if (/fixed.?wing|pesawat|aircraft|c-?130|cn-?235|b7\d\d|boeing|airbus|king\s?air|beech/i.test(text)) platform = 'fixed_wing';
  else if (/kapal|vessel|boat|km\.?\s|kn\.?\s|patroli|rib|sea.?rider|trisula|perahu|feri|ferry|tug/i.test(text)) platform = 'merchant_vessel';
  if (!platform) return null;

  // 2) Objek: teks gabungan id.searchObject + lw.entry.
  const obj = input.objectText.toLowerCase();
  const isPiw = /piw|person\s?in\s?water|orang\s?di\s?air|man\s?overboard|penumpang\s?di\s?air/i.test(obj);
  const isSail = /sail|yacht|layar/i.test(obj);
  const cap = raftCapacity(obj);
  const lenM = vesselLengthM(obj);

  if (platform === 'merchant_vessel') {
    let object: MarineObjectN4 | null = null;
    if (isPiw) object = 'piw';
    else if (cap !== null) object = `liferaft-${nearest(cap, N4_RAFT_CAPS)}` as MarineObjectN4;
    else if (lenM !== null) object = vesselObjectN4(lenM);
    if (!object) return null; // kapal generik tanpa panjang → fail-closed
    return {
      platform,
      object,
      visibilityNm: input.visibilityNm,
      weatherBand: input.weatherBand ?? 'calm',
      objectClassN7: isPiw || cap !== null || (lenM !== null && lenM <= 9) ? 'piw-raft-small-boat' : 'other',
    };
  }

  if (platform === 'helicopter' || platform === 'fixed_wing') {
    const object = airObjectN56(cap, lenM, isPiw, isSail);
    if (!object) return null;
    // Table N-8 butuh objectClass + band kecepatan eksplisit — snap ke band
    // terdekat dari V cari (konvensi aplikasi: kolom N-8 terdekat V).
    const objectClassN8: ObjectClassN8 | undefined =
      isPiw ? 'piw' : cap !== null && cap <= 4 ? 'raft-1-4' : cap !== null ? 'raft-6-25' : lenM !== null && lenM < 8 ? 'power-boat-lt8m' : undefined;
    const speedBandN8 =
      input.searchSpeedKts !== null && input.searchSpeedKts > 0
        ? platform === 'fixed_wing'
          ? nearest(input.searchSpeedKts, N8_FW_BANDS)
          : nearest(input.searchSpeedKts, N8_HELI_BANDS)
        : undefined;
    return {
      platform,
      object,
      visibilityNm: input.visibilityNm,
      altitudeFt: input.altitudeFt ?? undefined,
      weatherBand: input.weatherBand ?? 'calm',
      objectClassN7: isPiw || cap !== null || (lenM !== null && lenM <= 9) ? 'piw-raft-small-boat' : 'other',
      objectClassN8,
      speedBandN8: speedBandN8 as ZtaLookupRequest['speedBandN8'],
    };
  }

  // land_visual — objek darat tidak dipetakan dari teks umum → fail-closed.
  return null;
}
