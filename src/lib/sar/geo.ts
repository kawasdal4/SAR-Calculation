/**
 * Utilitas generik metode-agnostik (hasil ekstraksi Tahap 3 dari
 * sarCalculations.ts): vektor, geodesi, galat posisi E, dan helper format.
 * Dipakai bersama oleh profil AusSAR (src/methods/aussar) dan IAMSAR
 * (src/methods/iamsar) — JANGAN menaruh tabel/konstanta spesifik manual di sini.
 *
 * GEOSPATIAL MODEL (koreksi koreksi geodesi — lihat src/lib/sar/geodesic.ts):
 * distanceNm / bearingDeg / project / rectangleCorners kini DELEGASI ke engine
 * geodesik WGS-84 terdokumentasi (Vincenty pada ellipsoid WGS-84). Radius bola
 * hard-coded 3440.065 NM TIDAK lagi dipakai menghasilkan geometri operasional.
 * Perubahan model ini menyentuh semua pemanggil (migration impact assessment
 * ada pada tools/independent-iamsar-validation/VALIDATION_REPORT.md).
 */

import {
  GEOSPATIAL_MODEL,
  geodesicDirect,
  geodesicInverse,
} from './geodesic';

export { GEOSPATIAL_MODEL };

// ============================================================================
// VECTOR UTILITIES
// ============================================================================

export interface Vector {
  /** Direction toward which the vector points, in degrees True (0-360). */
  dir: number;
  /** Magnitude (speed in knots or distance in NM). */
  mag: number;
}

/** Normalize an angle to the [0, 360) range. */
export function normalizeAngle(deg: number): number {
  let x = deg % 360;
  if (x < 0) x += 360;
  return x;
}

/** Convert a direction/speed vector to (u, v) components where:
 *  u = eastward  (+ east, - west)
 *  v = northward (+ north, - south)
 */
export function vectorToUV(v: Vector): { u: number; v: number } {
  const rad = (v.dir * Math.PI) / 180;
  return {
    u: v.mag * Math.sin(rad),
    v: v.mag * Math.cos(rad),
  };
}

/** Convert (u, v) components back to a direction/magnitude vector. */
export function uvToVector(u: number, v: number): Vector {
  const mag = Math.sqrt(u * u + v * v);
  const dirDeg = (Math.atan2(u, v) * 180) / Math.PI;
  return { dir: normalizeAngle(dirDeg), mag };
}

/** Add two or more vectors (head-to-tail). Returns the resultant vector. */
export function addVectors(...vectors: Vector[]): Vector {
  let u = 0;
  let v = 0;
  for (const vec of vectors) {
    const comp = vectorToUV(vec);
    u += comp.u;
    v += comp.v;
  }
  return uvToVector(u, v);
}

// ============================================================================
// GEOGRAPHIC UTILITIES
// ============================================================================

export interface LatLng {
  lat: number;
  lng: number;
}

/** Distance between two points in nautical miles — WGS-84 ellipsoidal (geodesic inverse). */
export function distanceNm(a: LatLng, b: LatLng): number {
  return geodesicInverse(a, b).distanceNm;
}

/** Initial bearing from point `a` to point `b` in degrees True [0, 360) — WGS-84 geodesic. */
export function bearingDeg(a: LatLng, b: LatLng): number {
  return geodesicInverse(a, b).initialBearingDegT;
}

/** Project a position from a starting point given a direction (degT) and distance (NM) — WGS-84 geodesic direct. */
export function project(from: LatLng, dirDeg: number, distanceNm: number): LatLng {
  return geodesicDirect(from, ((dirDeg % 360) + 360) % 360, distanceNm);
}

/** Compute the four corner points of a search rectangle centered on `center` — WGS-84 geodesic construction. */
export function rectangleCorners(
  center: LatLng,
  lengthNm: number,
  widthNm: number,
  orientationDeg: number,
): LatLng[] {
  const halfLen = lengthNm / 2;
  const halfWid = widthNm / 2;
  const fwd = orientationDeg;
  const perpRight = normalizeAngle(orientationDeg + 90);
  const perpLeft = normalizeAngle(orientationDeg - 90);

  const startCenter = project(center, normalizeAngle(fwd + 180), halfLen);
  const c1 = project(startCenter, perpLeft, halfWid);
  const c2 = project(startCenter, perpRight, halfWid);
  const c3 = project(c2, fwd, lengthNm);
  const c4 = project(c1, fwd, lengthNm);
  return [c1, c2, c3, c4];
}

// ============================================================================
// TOTAL PROBABLE ERROR OF POSITION (E) WORKSHEET - Appendix K-31
// ============================================================================

export interface EInput {
  X: number;
  De: number;
  Y: number;
}

export interface EResult {
  X: number;
  De: number;
  Y: number;
  E2: number;
  E: number;
}

export function computeE(input: EInput): EResult {
  const { X, De, Y } = input;
  const E2 = X * X + De * De + Y * Y;
  const E = Math.sqrt(E2);
  return { X, De, Y, E2, E };
}

// ============================================================================
// FORMATTING HELPERS
// ============================================================================

export function formatNumber(n: number, decimals = 2): string {
  if (!isFinite(n)) return '—';
  return n.toFixed(decimals);
}

export function formatLatLng(p: LatLng): string {
  const format = (value: number, axis: 'lat' | 'lng') => {
    const absolute = Math.abs(value);
    const degrees = Math.floor(absolute);
    const minuteValue = (absolute - degrees) * 60;
    const minutes = Math.floor(minuteValue);
    const seconds = Math.round((minuteValue - minutes) * 60);
    let d = degrees;
    let m = minutes;
    let s = seconds;
    if (s >= 60) { s -= 60; m += 1; }
    if (m >= 60) { m -= 60; d += 1; }
    const hemisphere = axis === 'lat'
      ? (value >= 0 ? 'N' : 'S')
      : (value >= 0 ? 'E' : 'W');
    return `${String(d).padStart(axis === 'lat' ? 2 : 3, '0')}°${String(m).padStart(2, '0')}′${String(s).padStart(2, '0')}″${hemisphere}`;
  };
  return `${format(p.lat, 'lat')} ${format(p.lng, 'lng')}`;
}

export function formatDir(deg: number): string {
  return `${normalizeAngle(deg).toFixed(1)}°T`;
}

export function dirToCompass(deg: number): string {
  const dirs = [
    'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
    'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
  ];
  const idx = Math.round(normalizeAngle(deg) / 22.5) % 16;
  return dirs[idx];
}
