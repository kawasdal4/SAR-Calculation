/**
 * ENGINE Search action plan — corner-point method (L-23/L-24) IAMSAR.
 *
 * Form asli (hlm 409/410) adalah TEMPLATE PESAN tanpa kotak isian (0 segmen
 * garis — terverifikasi kalibrasi) — nilai TIDAK dioverlay ke halaman asli;
 * tab menyusun pesan + tabel AREA/CORNER POINTS dari hasil worksheet hulu.
 *
 * Geometry corner-point (metode tercetak: "Corner points are given in
 * degrees and minutes", contoh L-24): persegi panjang area dispesifikasi
 * dari TITIK TENGAH (datum / pusat area), panjang × lebar (L-8 baris 14),
 * dan orientasi (keputusan operator — arah creep/legs). Empat sudut =
 * proyeksi WGS-84 (upsDirect) ± setengah panjang/lebar tegak-lurus.
 * Tidak ada konstanta dikarang — geometri euklides pada elipsoid.
 */
import { upsDirect } from '@/lib/sar/upsGeodesic';
import { normalizeAngle, type LatLng } from '@/lib/sar/geo';

export interface IamsarSapAreaInput {
  /** Designation (mis. A-1). */
  designation: string;
  /** Pusat area (WGS-84). */
  center: LatLng;
  /** Panjang area (NM — L-8 baris 14.a). */
  lengthNm: number;
  /** Lebar area (NM — L-8 baris 14.b). */
  widthNm: number;
  /** Orientasi panjang area (°T — keputusan operator; arah legs/creep). */
  orientationDegT: number;
}

export interface IamsarSapCorner {
  /** Sudut 1-4 berlawanan arah jarum jam dari pojok atas-kiri vektor. */
  corner: 1 | 2 | 3 | 4;
  pos: LatLng;
}

export interface IamsarSapAreaResult {
  designation: string;
  corners: IamsarSapCorner[];
}

const HALF = 180;

/** Sudut-sudut persegi panjang area — fungsi murni (WGS-84). */
export function computeIamsarSapCorners(input: IamsarSapAreaInput): IamsarSapAreaResult {
  const halfL = input.lengthNm / 2;
  const halfW = input.widthNm / 2;
  // sumbu panjang searah orientasi; sumbu lebar tegak lurus (kiri = −90°)
  const fwd = input.orientationDegT;
  const back = normalizeAngle(fwd + HALF);
  const left = normalizeAngle(fwd - 90);
  const right = normalizeAngle(fwd + 90);
  // pojok atas-kiri (kiri depan relatif vektor): pusat → maju setengah L → geser kiri setengah W
  const c1 = upsDirect(upsDirect(input.center, fwd, halfL), left, halfW);
  const c2 = upsDirect(upsDirect(input.center, left, halfW), back, halfL);
  const c3 = upsDirect(upsDirect(input.center, back, halfL), right, halfW);
  const c4 = upsDirect(upsDirect(input.center, right, halfW), fwd, halfL);
  return {
    designation: input.designation,
    corners: [
      { corner: 1, pos: c1 },
      { corner: 2, pos: c2 },
      { corner: 3, pos: c3 },
      { corner: 4, pos: c4 },
    ],
  };
}

/** Format derajat-menit untuk pesan (contoh tercetak: 38-52.0N 077-14.0W). */
export function formatSapCorner(pos: LatLng): string {
  const dm = (deg: number, axis: 'lat' | 'lng'): string => {
    const hemi = axis === 'lat' ? (deg < 0 ? 'S' : 'N') : deg < 0 ? 'W' : 'E';
    const abs = Math.abs(deg);
    const d = Math.floor(abs);
    const m = (abs - d) * 60;
    const dd = axis === 'lng' ? String(d).padStart(3, '0') : String(d);
    return `${dd}-${m.toFixed(1).padStart(4, '0')}${hemi}`;
  };
  return `${dm(pos.lat, 'lat')} ${dm(pos.lng, 'lng')}`;
}
