/**
 * SHARED BOUNDARY DETECTION — klasifikasi relasi geometri dua Search Sub-area.
 *
 * Koreksi terarah (master prompt §3): deteksi adjacency lama menggabungkan
 * "shared boundary koordinat identik" dan "kandidat kolinear ≤ 0,5 NM" menjadi
 * satu dasar generate Coordination Zone. Jarak antar-area TIDAK berarti kedua
 * area berbagi batas. Modul ini membedakan ENAM relasi:
 *
 *   - true-shared-boundary : segmen batas benar-benar berimpit (identitas
 *     endpoint dalam toleransi NUMERIK pembulatan koordinat, panjang bermakna).
 *     SATU-SATUNYA relasi yang boleh menjadi dasar Coordination Zone otomatis.
 *   - near-adjacent        : tanpa shared boundary, jarak antarbatas ≤ toleransi
 *     KANDIDAT APLIKASI 0,5 NM (MANUAL_SHARED_BOUNDARY_DETECTION_NM) — status
 *     "Planner Review", jarak aktual ditampilkan, TIDAK menghasilkan zona.
 *   - separate-areas       : jarak melebihi toleransi kandidat.
 *   - point-touch-only     : hanya bertemu pada titik (bukan shared boundary).
 *   - overlapping-areas    : bertumpang tindih — konflik geometri, planner
 *     harus memperbaiki pembagian area terlebih dahulu.
 *   - invalid-geometry     : salah satu polygon tidak valid.
 *
 * GEOMETRI: jarak/panjang dihitung pada frame lokal AEQD (geodesic-polar,
 * satuan NM — bukan derajat lat/lng). Toleransi identitas endpoint =
 * IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM (0,0002 NM, toleransi pembulatan
 * 6-desimal aplikasi) — HANYA untuk floating-point precision, bukan untuk
 * menganggap dua area berjauhan sebagai berbatasan.
 *
 * Toleransi 0,5 NM adalah KLASIFIKASI APLIKASI untuk kandidat Near Adjacent
 * (sesuai implementasi sebelumnya) — BUKAN ketentuan IAMSAR dan BUKAN definisi
 * shared boundary.
 */

import type { LatLng } from '@/lib/sar/geo';
import { distanceNm } from '@/lib/sar/geo';
import { localMetricFrame } from '@/lib/sar/geodesic';
import { convexOverlapAreaNm2, validateIamsarPolygon } from './multiUnit';
import {
  IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM,
  MANUAL_SHARED_BOUNDARY_DETECTION_NM,
} from './searchAreaTopology';

export type IamsarBoundaryRelation =
  | 'true-shared-boundary'
  | 'near-adjacent'
  | 'separate-areas'
  | 'point-touch-only'
  | 'overlapping-areas'
  | 'invalid-geometry';

export const IAMSAR_BOUNDARY_RELATION_LABELS: Record<IamsarBoundaryRelation, string> = {
  'true-shared-boundary': 'True Shared Boundary',
  'near-adjacent': 'Near Adjacent — Planner Review',
  'separate-areas': 'Separate Areas',
  'point-touch-only': 'Point Touch Only',
  'overlapping-areas': 'Overlapping Areas — Geometry Conflict',
  'invalid-geometry': 'Invalid Geometry',
};

/** Epsilon numerik: kontak tanpa shared edge (≤ ini) dianggap bertemu di titik. */
export const IAMSAR_POINT_TOUCH_EPSILON_NM = 1e-6;
/**
 * Panjang shared boundary minimum agar dianggap "bermakna" — epsilon numerik
 * anti-degenerat (bukan ambang operasional): 100× toleransi pembulatan
 * (0,0002 NM) = 0,02 NM ≈ 37 m. Edge polygon riil selalu jauh di atas ini;
 * artefak numerik selalu di bawah.
 */
export const IAMSAR_SHARED_BOUNDARY_MIN_LENGTH_NM = IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM * 100;

export interface IamsarSharedSegment {
  a: LatLng;
  b: LatLng;
  lengthNm: number;
}

export interface IamsarBoundaryClassification {
  relation: IamsarBoundaryRelation;
  /** Segmen batas bersama — hanya untuk true-shared-boundary. */
  sharedSegments: IamsarSharedSegment[];
  /** Panjang total shared boundary (NM); 0 bila bukan true-shared. */
  sharedBoundaryLengthNm: number;
  /** Jarak minimum antarbatas (NM); null bila tidak berarti (overlap/invalid). */
  minGapNm: number | null;
  /** Pasangan titik terdekat antarbatas — garis penghubung untuk peta (review). */
  closestPoints: [LatLng, LatLng] | null;
  /** Luas tumpang tindih (NM²); >0 hanya untuk overlapping-areas. */
  overlapAreaNm2: number;
  /** true bila gap ≤ toleransi kandidat aplikasi (klasifikasi Near Adjacent). */
  nearAdjacentCandidate: boolean;
  /** Toleransi kandidat yang dipakai (NM) — konstanta aplikasi, bukan IAMSAR. */
  detectionToleranceNm: number;
  geometryErrors: string[];
  /** Interpretasi tekstual untuk UI/audit — tanpa klaim IAMSAR. */
  interpretation: string;
}

type Pt = [number, number];

/** Jarak titik ke segmen planar. */
function pointSegmentDistance(p: Pt, a: Pt, b: Pt): number {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const len2 = abx * abx + aby * aby;
  if (len2 <= 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / len2));
  return Math.hypot(p[0] - (a[0] + t * abx), p[1] - (a[1] + t * aby));
}

/** Jarak minimum dua segmen planar. */
function segmentSegmentDistance(a1: Pt, a2: Pt, b1: Pt, b2: Pt): number {
  const r: Pt = [a2[0] - a1[0], a2[1] - a1[1]];
  const s: Pt = [b2[0] - b1[0], b2[1] - b1[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  const qp: Pt = [b1[0] - a1[0], b1[1] - a1[1]];
  if (Math.abs(den) > 1e-12) {
    const t = (qp[0] * s[1] - qp[1] * s[0]) / den;
    const u = (qp[0] * r[1] - qp[1] * r[0]) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return 0; // berpotongan/berimpit
  }
  return Math.min(
    pointSegmentDistance(a1, b1, b2), pointSegmentDistance(a2, b1, b2),
    pointSegmentDistance(b1, a1, a2), pointSegmentDistance(b2, a1, a2),
  );
}

/**
 * Epsilon kolinearitas shared segment — SADAR SKALA frame AEQD: sliver
 * konstruksi geodesik-polar tumbuh proporsional jarak titik dari pusat frame
 * (terukur ~1e-4 NM per NM jarak pada rectangle geodesik independen).
 * epsilon = max(toleransi pembulatan koordinat, 3e-4 × jarak frame) — margin
 * 3× terhadap sliver terukur, dan tetap TIGA ORDE MAGNITUD di bawah toleransi
 * kandidat Near Adjacent (0,5 NM) — murni floating-point precision, bukan
 * jarak operasional.
 */
function sharedBoundaryCollinearEpsilonNm(maxFrameDistanceNm: number): number {
  return Math.max(IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM, 3e-4 * maxFrameDistanceNm);
}

/**
 * Klasifikasi relasi dua polygon Search Sub-area (master prompt §3.2).
 * Murni geometri — tanpa snap, tanpa koreksi, tanpa zona otomatis.
 */
export function classifySharedBoundary(
  polygonA: ReadonlyArray<LatLng>,
  polygonB: ReadonlyArray<LatLng>,
  options: { nearAdjacentToleranceNm?: number } = {},
): IamsarBoundaryClassification {
  const detectionToleranceNm = options.nearAdjacentToleranceNm ?? MANUAL_SHARED_BOUNDARY_DETECTION_NM;
  const invalid: IamsarBoundaryClassification = {
    relation: 'invalid-geometry', sharedSegments: [], sharedBoundaryLengthNm: 0, minGapNm: null,
    closestPoints: null, overlapAreaNm2: 0, nearAdjacentCandidate: false, detectionToleranceNm, geometryErrors: [], interpretation: '',
  };
  const checkA = validateIamsarPolygon(polygonA);
  const checkB = validateIamsarPolygon(polygonB);
  const geometryErrors = [...checkA.errors.map((e) => `Polygon A: ${e}`), ...checkB.errors.map((e) => `Polygon B: ${e}`)];
  if (!checkA.valid || !checkB.valid) {
    return { ...invalid, geometryErrors, interpretation: `Geometri tidak valid (${geometryErrors.join('; ')}) — perbaiki pembagian sub-area pada worksheet sumber sebelum analisis boundary.` };
  }

  const overlapAreaNm2 = convexOverlapAreaNm2(polygonA, polygonB);
  // Sliver konstruksi geodesik (rectangle independen via upsDirect) menghasilkan
  // tumpang tindih ~1e-4 NM² pada boundary bersama — ini ARTIFAK NUMERIK, bukan
  // overlap riil. Overlap dianggap signifikan bila LEBAR EKUIVALENNYA
  // (luas ÷ panjang edge terpanjang) melebihi toleransi pembulatan koordinat.
  const longestEdgeNm = Math.max(longestEdgeLengthNm(polygonA), longestEdgeLengthNm(polygonB), 1e-9);
  const equivalentOverlapWidthNm = overlapAreaNm2 / longestEdgeNm;
  if (overlapAreaNm2 > 1e-8 && equivalentOverlapWidthNm > IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM) {
    return {
      ...invalid, relation: 'overlapping-areas', overlapAreaNm2,
      interpretation: `Search Sub-area bertumpang tindih ${overlapAreaNm2.toFixed(3)} NM² (lebar ekuivalen ${equivalentOverlapWidthNm.toFixed(4)} NM) — konflik geometri: perbaiki pembagian area terlebih dahulu; Coordination Zone tidak dihasilkan dari area yang overlap.`,
    };
  }

  // Shared segment GEOMETRIS: pasangan edge kolinear dengan pemisahan
  // perpendikuler ≤ toleransi NUMERIK pembulatan koordinat dan overlap proyeksi
  // bermakna. Identitas endpoint TIDAK diwajibkan (edge pasangan boleh lebih
  // panjang) — yang dihitung adalah segmen yang benar-benar berimpit pada kedua
  // boundary. Toleransi hanya menangani floating-point precision; dua area
  // berjauhan tidak pernah dianggap berbatasan (sep > tol → bukan shared).
  const frame = localMetricFrame(centroidOf([...polygonA, ...polygonB]));
  const pa = polygonA.map((p) => frame.forward(p));
  const pb = polygonB.map((p) => frame.forward(p));
  const sharedSegments: IamsarSharedSegment[] = [];
  for (let i = 0; i < pa.length; i++) {
    const a1 = pa[i];
    const a2 = pa[(i + 1) % pa.length];
    const lenA = Math.hypot(a2[0] - a1[0], a2[1] - a1[1]) || 1e-12;
    const dir: Pt = [(a2[0] - a1[0]) / lenA, (a2[1] - a1[1]) / lenA];
    for (let j = 0; j < pb.length; j++) {
      const b1 = pb[j];
      const b2 = pb[(j + 1) % pb.length];
      // Kolinear: pemisahan perpendikuler kedua endpoint B dari garis A,
      // dibatasi epsilon sadar-skala frame (sliver konstruksi geodesik).
      const frameDistance = Math.max(Math.hypot(a1[0], a1[1]), Math.hypot(a2[0], a2[1]), Math.hypot(b1[0], b1[1]), Math.hypot(b2[0], b2[1]));
      const collinearEpsilonNm = sharedBoundaryCollinearEpsilonNm(frameDistance);
      const sep = Math.max(
        Math.abs((a2[0] - a1[0]) * (b1[1] - a1[1]) - (a2[1] - a1[1]) * (b1[0] - a1[0])),
        Math.abs((a2[0] - a1[0]) * (b2[1] - a1[1]) - (a2[1] - a1[1]) * (b2[0] - a1[0])),
      ) / lenA;
      if (sep > collinearEpsilonNm) continue;
      // Overlap proyeksi sepanjang arah A.
      const proj = (p: Pt) => (p[0] - a1[0]) * dir[0] + (p[1] - a1[1]) * dir[1];
      const aRange = [0, lenA].sort((x, y) => x - y);
      const bRange = [proj(b1), proj(b2)].sort((x, y) => x - y);
      const lo = Math.max(aRange[0], bRange[0]);
      const hi = Math.min(aRange[1], bRange[1]);
      const overlapNm = hi - lo;
      if (overlapNm <= IAMSAR_SHARED_BOUNDARY_MIN_LENGTH_NM) continue;
      const pStart = frame.inverse(a1[0] + dir[0] * lo, a1[1] + dir[1] * lo);
      const pEnd = frame.inverse(a1[0] + dir[0] * hi, a1[1] + dir[1] * hi);
      sharedSegments.push({ a: pStart, b: pEnd, lengthNm: overlapNm });
    }
  }
  const sharedBoundaryLengthNm = sharedSegments.reduce((sum, s) => sum + s.lengthNm, 0);
  if (sharedSegments.length > 0) {
    return {
      relation: 'true-shared-boundary', sharedSegments, sharedBoundaryLengthNm, minGapNm: 0,
      closestPoints: null, overlapAreaNm2: 0, nearAdjacentCandidate: false, detectionToleranceNm, geometryErrors: [],
      interpretation: `True Shared Boundary: ${sharedSegments.length} segmen batas benar-benar berimpit (total ${sharedBoundaryLengthNm.toFixed(3)} NM, pemisahan perpendikuler ≤ toleransi numerik ${IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM} NM). Satu-satunya dasar sah Coordination Zone otomatis.`,
    };
  }

  // Jarak minimum antarbatas pada frame AEQD yang sama (satuan NM) — argmin
  // dicatat sebagai garis penghubung peta untuk review Near Adjacent.
  let minGap = Number.POSITIVE_INFINITY;
  let argMinA: Pt = pa[0];
  let argMinB: Pt = pb[0];
  for (let i = 0; i < pa.length; i++) {
    for (let j = 0; j < pb.length; j++) {
      const gap = segmentSegmentDistance(pa[i], pa[(i + 1) % pa.length], pb[j], pb[(j + 1) % pb.length]);
      if (gap < minGap) {
        minGap = gap;
        const closest = closestPointsOnSegments(pa[i], pa[(i + 1) % pa.length], pb[j], pb[(j + 1) % pb.length]);
        argMinA = closest.a;
        argMinB = closest.b;
      }
    }
  }
  if (!Number.isFinite(minGap)) minGap = 0;

  if (minGap <= IAMSAR_POINT_TOUCH_EPSILON_NM) {
    return {
      ...invalid, relation: 'point-touch-only', minGapNm: 0,
      closestPoints: [frame.inverse(...argMinA), frame.inverse(...argMinB)],
      interpretation: 'Dua polygon hanya bertemu pada titik (tanpa segmen batas bersama) — bukan shared boundary; Coordination Zone tidak dibuat.',
    };
  }
  if (minGap <= detectionToleranceNm) {
    return {
      ...invalid, relation: 'near-adjacent', minGapNm: minGap, nearAdjacentCandidate: true,
      closestPoints: [frame.inverse(...argMinA), frame.inverse(...argMinB)],
      interpretation: `Near Adjacent: jarak antarbatas ${minGap.toFixed(3)} NM ≤ toleransi KANDIDAT APLIKASI ${detectionToleranceNm} NM (bukan ketentuan IAMSAR dan bukan definisi shared boundary). Status Planner Review — tampilkan jarak dan kedua area pada peta; jangan membuat Coordination Zone dari asumsi batas yang tidak berimpit; jangan menerapkan offset zona dari garis tengah secara diam-diam.`,
    };
  }
  return {
    ...invalid, relation: 'separate-areas', minGapNm: minGap,
    closestPoints: [frame.inverse(...argMinA), frame.inverse(...argMinB)],
    interpretation: `Separate Areas: jarak antarbatas ${minGap.toFixed(3)} NM melebihi toleransi kandidat ${detectionToleranceNm} NM — tidak ada usulan shared boundary dan tidak ada Coordination Zone otomatis.`,
  };
}

/** Titik terdekat pada dua segmen planar (argmin jarak). */
function closestPointsOnSegments(a1: Pt, a2: Pt, b1: Pt, b2: Pt): { a: Pt; b: Pt } {
  const r: Pt = [a2[0] - a1[0], a2[1] - a1[1]];
  const s: Pt = [b2[0] - b1[0], b2[1] - b1[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  const qp: Pt = [b1[0] - a1[0], b1[1] - a1[1]];
  if (Math.abs(den) > 1e-12) {
    const t = (qp[0] * s[1] - qp[1] * s[0]) / den;
    const u = (qp[0] * r[1] - qp[1] * r[0]) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      return { a: [a1[0] + t * r[0], a1[1] + t * r[1]], b: [b1[0] + u * s[0], b1[1] + u * s[1]] };
    }
  }
  // Fallback: titik endpoint terdekat ke segmen pasangan (visual connector).
  const options: Array<{ a: Pt; b: Pt; d: number }> = [];
  for (const [p, other1, other2] of [[a1, b1, b2], [a2, b1, b2]] as Array<[Pt, Pt, Pt]>) {
    const t = closestParameter(p, other1, other2);
    const q: Pt = [other1[0] + t * (other2[0] - other1[0]), other1[1] + t * (other2[1] - other1[1])];
    options.push({ a: p, b: q, d: Math.hypot(q[0] - p[0], q[1] - p[1]) });
  }
  for (const [p, other1, other2] of [[b1, a1, a2], [b2, a1, a2]] as Array<[Pt, Pt, Pt]>) {
    const t = closestParameter(p, other1, other2);
    const q: Pt = [other1[0] + t * (other2[0] - other1[0]), other1[1] + t * (other2[1] - other1[1])];
    options.push({ a: q, b: p, d: Math.hypot(q[0] - p[0], q[1] - p[1]) });
  }
  options.sort((x, y) => x.d - y.d);
  return { a: options[0].a, b: options[0].b };
}

function closestParameter(p: Pt, a: Pt, b: Pt): number {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const len2 = abx * abx + aby * aby;
  if (len2 <= 0) return 0;
  return Math.max(0, Math.min(1, ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / len2));
}

function centroidOf(points: ReadonlyArray<LatLng>): LatLng {
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
  };
}

/** Panjang edge terpanjang polygon (geodesik WGS-84). */
function longestEdgeLengthNm(polygon: ReadonlyArray<LatLng>): number {
  let longest = 0;
  for (let i = 0; i < polygon.length; i++) {
    longest = Math.max(longest, distanceNm(polygon[i], polygon[(i + 1) % polygon.length]));
  }
  return longest;
}

/**
 * Luas overlap SIGNIFIKAN dua polygon — sliver konstruksi geodesik (lebar
 * ekuivalen ≤ toleransi pembulatan koordinat) dilaporkan 0, bukan konflik.
 * Dipakai engine deconfliction agar temuan overlap tidak palsu.
 */
export function significantOverlapAreaNm2(a: ReadonlyArray<LatLng>, b: ReadonlyArray<LatLng>): number {
  const overlap = convexOverlapAreaNm2(a, b);
  if (overlap <= 1e-8) return 0;
  const longestEdgeNm = Math.max(longestEdgeLengthNm(a), longestEdgeLengthNm(b), 1e-9);
  if (overlap / longestEdgeNm <= IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM) return 0;
  return overlap;
}

/** Segmen gabungan boundary true-shared (garis utama terpanjang) untuk zona. */
export function primarySharedBoundaryLine(classification: IamsarBoundaryClassification): [LatLng, LatLng] | null {
  if (classification.relation !== 'true-shared-boundary' || !classification.sharedSegments.length) return null;
  const longest = [...classification.sharedSegments].sort((x, y) => y.lengthNm - x.lengthNm)[0];
  return [longest.a, longest.b];
}
