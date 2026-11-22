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
