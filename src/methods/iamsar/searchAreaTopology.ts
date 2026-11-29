/**
 * CANONICAL OVERALL SEARCH GEOMETRY & SHARED BOUNDARY TOPOLOGY — IAMSAR.
 *
 * Koreksi temuan validasi independen (prompt koreksi Bagian B):
 *  - Masalah lama: setiap Search Sub-area dibentuk sebagai rectangle
 *    independen dari center + dimensions masing-masing → koordinat batas
 *    bersama "hampir sama tetapi tidak identik" → sliver gap/overlap
 *    (B1 0.0258 NM² dsb.) dan shared edge tidak teridentifikasi.
 *  - Koreksi: satu Overall Search Area geometry dibangun SATU KALI, garis
 *    subdivisi diturunkan dari ring yang SAMA, polygon tiap sub-area
 *    diturunkan dari garis subdivisi tersebut, sehingga kedua sisi shared
 *    boundary memakai KOORDINAT PERSIS SAMA (single source of truth).
 *  - Tidak ada silent snapping. Polygon manual TIDAK digeser otomatis.
 *
 * LOCAL METRIC (§3.3/§8): pembangunan & pengukuran memakai koordinat metrik
 * lokal per-operasi (frame Azimuthal Equidistant deklaratif dari
 * src/lib/sar/geodesic.ts) — bukan konversi center-longitude kasar.
 * Koordinat geografis tetap disimpan sebagai WGS-84 hasil frame yang sama.
 */

import {
  evaluateLocalGeometryModel,
  geodesicInverse,
  localMetricFrame,
  type LatLng,
  type LocalGeometryModelInfo,
} from '@/lib/sar/geodesic';

/** Identitas satu shared edge yang dirujuk dua sub-area bersebelahan. */
export interface SharedBoundary {
  id: string;
  /** ID Overall Search Area induk. */
  parentOverallId: string;
  /** Sub-area di satu sisi edge. */
  subAreaAId: string;
  /** Sub-area di sisi lain edge. */
  subAreaBId: string;
  /** Koordinat ordered — objek yang PERSIS SAMA dirujuk kedua polygon. */
  coordinates: LatLng[];
  boundaryLengthNm: number;
  creationMethod: 'canonical-subdivision' | 'planner-confirmed-merge';
  /** Konfirmasi planner wajib untuk merge manual; subdivision otomatis tetap tercatat. */
  plannerConfirmed: boolean;
  confirmedBy: string | null;
  confirmedAt: string | null;
}

export interface CanonicalSubArea {
  id: string;
  /** Ring polygon hasil subdivisi — berbagi objek koordinat dengan tetangga. */
  polygon: LatLng[];
  /** ID SharedBoundary yang menyentuh sub-area ini. */
  sharedBoundaryIds: string[];
}

export interface CanonicalSearchAreaGeometry {
  overallId: string;
  overallPolygon: LatLng[];
  /** Garis subdivisi (koordinat sama dengan yang dirujuk sub-area). */
  subdivisionLines: Array<{ id: string; coordinates: LatLng[] }>;
  subAreas: CanonicalSubArea[];
  sharedBoundaries: SharedBoundary[];
  /** Strip yang tidak dialokasikan (mis. intentional gap B2). */
  unassignedRegions: Array<{ id: string; polygon: LatLng[] }>;
  model: LocalGeometryModelInfo;
}

export interface OverallAreaInput {
  center: LatLng;
  lengthNm: number;
  widthNm: number;
  orientationDeg: number;
}

export interface SubdivisionCut {
  /** Posisi cut di sepanjang sumbu panjang (fraksi 0..1 dari sisi awal). */
  fractionAlongLength: number;
  /** Label opsional. */
  id?: string;
}

/**
 * Bangun canonical overall geometry dengan subdivisi sejajar sisi lebar
 * (pembagian memanjang sumbu panjang — skenario alokasi sub-area A-1/A-2/…).
 * Semua polygon diturunkan dari SATU ring overall: koordinat shared boundary
 * identik bitwise antar polygon bertetangga.
 */
export function buildCanonicalOverallSearchArea(
  overallId: string,
  overall: OverallAreaInput,
  cuts: SubdivisionCut[],
): CanonicalSearchAreaGeometry {
  const frame = localMetricFrame(overall.center);
  const model = evaluateLocalGeometryModel(
    overall.center,
    Math.hypot(overall.lengthNm, overall.widthNm),
  );

  // Ring overall dalam koordinat metrik lokal (NM): sumbu panjang = +X.
  const halfL = overall.lengthNm / 2;
  const halfW = overall.widthNm / 2;
  const cornersNm: Array<[number, number]> = [
    [-halfL, -halfW],
    [halfL, -halfW],
    [halfL, halfW],
    [-halfL, halfW],
  ];

  // Cut points di sisi bawah (-W) dan atas (+W) pada fraksi yang sama.
  const validCuts = cuts
    .filter((c) => Number.isFinite(c.fractionAlongLength) && c.fractionAlongLength > 0 && c.fractionAlongLength < 1)
    .sort((a, b) => a.fractionAlongLength - b.fractionAlongLength);
  const cutPoints = validCuts.map((c, idx) => {
    const x = -halfL + c.fractionAlongLength * overall.lengthNm;
    return {
      id: c.id ?? `${overallId}-cut-${idx + 1}`,
      bottom: [x, -halfW] as [number, number],
      top: [x, halfW] as [number, number],
    };
  });

  // Sub-area: antara cut berurutan (termasuk tepi overall).
  const xs = [-halfL, ...cutPoints.map((p) => p.bottom[0]), halfL];
  const subAreas: CanonicalSubArea[] = [];
  const sharedBoundaries: SharedBoundary[] = [];
  // Koordinat cut dibangun SEKALI — objek yang sama dipakai subdivision line,
  // record SharedBoundary, DAN kedua polygon sub-area yang bertetangga
  // (single source of truth — identitas bitwise, bukan snapping).
  const subdivisionLines = cutPoints.map((p) => ({
    id: p.id,
    coordinates: [frame.inverse(p.bottom[0], p.bottom[1]), frame.inverse(p.top[0], p.top[1])],
  }));

  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    const id = `${overallId}-sub-${i + 1}`;
    const sharedIds: string[] = [];
    // Vertex ring: [kiri-bawah, kanan-bawah, kanan-atas, kiri-atas]; pada sisi
    // yang merupakan cut, pakai OBJEK koordinat cut (bukan nilai baru).
    const leftCut = i > 0 ? subdivisionLines[i - 1].coordinates : null;
    const rightCut = i < xs.length - 2 ? subdivisionLines[i].coordinates : null;
    const polygon: LatLng[] = [
      leftCut ? leftCut[0] : frame.inverse(x0, -halfW),
      rightCut ? rightCut[0] : frame.inverse(x1, -halfW),
      rightCut ? rightCut[1] : frame.inverse(x1, halfW),
      leftCut ? leftCut[1] : frame.inverse(x0, halfW),
    ];
    if (i > 0) {
      const cut = cutPoints[i - 1];
      const coordinates = subdivisionLines[i - 1].coordinates;
      const lengthNm = geodesicInverse(coordinates[0], coordinates[1]).distanceNm;
      const sb: SharedBoundary = {
        id: `sb-${cut.id}`,
        parentOverallId: overallId,
        subAreaAId: `${overallId}-sub-${i}`,
        subAreaBId: id,
        coordinates,
        boundaryLengthNm: lengthNm,
        creationMethod: 'canonical-subdivision',
        plannerConfirmed: false,
        confirmedBy: null,
        confirmedAt: null,
      };
      sharedBoundaries.push(sb);
      sharedIds.push(sb.id);
      subAreas[i - 1].sharedBoundaryIds.push(sb.id);
    }
    subAreas.push({
      id,
      polygon,
      sharedBoundaryIds: sharedIds,
    });
  }

  // Strip tidak teralokasi (antara dua cut berjarak > 0) → region eksplisit.
  const unassignedRegions: CanonicalSearchAreaGeometry['unassignedRegions'] = [];
  for (let i = 0; i < cutPoints.length - 1; i++) {
    const xa = cutPoints[i].bottom[0];
    const xb = cutPoints[i + 1].bottom[0];
    if (xb - xa > 1e-12) {
      unassignedRegions.push({
        id: `${overallId}-unassigned-${i + 1}`,
        polygon: [
          frame.inverse(xa, -halfW),
          frame.inverse(xb, -halfW),
          frame.inverse(xb, halfW),
          frame.inverse(xa, halfW),
        ],
      });
    }
  }

  return {
    overallId,
    overallPolygon: cornersNm.map(([x, y]) => frame.inverse(x, y)),
    subdivisionLines,
    subAreas,
    sharedBoundaries,
    unassignedRegions,
    model,
  };
}

/* ==========================================================================
 * PENGUKURAN TOPOLOGI (gap / overlap / outside) — frame lokal terdeklarasi
 * ======================================================================== */

export interface TopologyMeasurement {
  gapNm2: number;
  overlapNm2: number;
  outsideNm2: number;
  unionNm2: number;
  overallAreaNm2: number;
  /** Pemisahan round-off numerik dari gap/overlap nyata (§8.1). */
  numericalRoundOffNm2: number;
  classification:
    | 'EXACT_ADJACENCY'
    | 'UNASSIGNED_SEARCH_AREA_DETECTED'
    | 'OVERLAP_DETECTED'
    | 'INVALID_GEOMETRY';
  /** Catatan kategori per masalah; luas kategori ditampilkan terpisah. */
  notes: string[];
}

const PLANAR_EPSILON = 1e-9;
/** Ambang round-off deterministik luas (NM²) — numerik saja, bukan toleransi operasional. */
export const AREA_ROUND_OFF_GATE_NM2 = 1e-6;

function clipToPolygon(
  subject: Array<[number, number]>,
  clipper: Array<[number, number]>,
): Array<[number, number]> {
  let output = subject.slice();
  const orientation =
    Math.sign(
      clipper.reduce(
        (sum, p, i) =>
          sum + p[0] * clipper[(i + 1) % clipper.length][1] - clipper[(i + 1) % clipper.length][0] * p[1],
        0,
      ),
    ) || 1;
  for (let i = 0; i < clipper.length; i++) {
    const c = clipper[i];
    const d = clipper[(i + 1) % clipper.length];
    const input = output;
    output = [];
    if (!input.length) break;
    const side = (p: [number, number]) =>
      orientation * ((d[0] - c[0]) * (p[1] - c[1]) - (d[1] - c[1]) * (p[0] - c[0]));
    const intersect = (p: [number, number], q: [number, number]): [number, number] => {
      const r: [number, number] = [q[0] - p[0], q[1] - p[1]];
      const s: [number, number] = [d[0] - c[0], d[1] - c[1]];
      const den = r[0] * s[1] - r[1] * s[0];
      if (Math.abs(den) < 1e-14) return q;
      const t = ((c[0] - p[0]) * s[1] - (c[1] - p[1]) * s[0]) / den;
      return [p[0] + t * r[0], p[1] + t * r[1]];
    };
    let prev = input[input.length - 1];
    for (const cur of input) {
      const curInside = side(cur) >= -1e-10;
      const prevInside = side(prev) >= -1e-10;
      if (curInside) {
        if (!prevInside) output.push(intersect(prev, cur));
        output.push(cur);
      } else if (prevInside) {
        output.push(intersect(prev, cur));
      }
    prev = cur;
    }
  }
  return output;
}

function planarArea(poly: Array<[number, number]>): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a) / 2;
}

/**
 * Ukur gap/overlap/outside sekumpulkan polygon sub-area terhadap overall,
 * dalam frame metrik lokal yang dideklarasikan. TIDAK melakukan snapping.
 */
export function measureSubAreaTopology(
  overallCenter: LatLng,
  overallPolygon: ReadonlyArray<LatLng>,
  subAreaPolygons: ReadonlyArray<ReadonlyArray<LatLng>>,
): TopologyMeasurement {
  const frame = localMetricFrame(overallCenter);
  const toPlane = (ring: ReadonlyArray<LatLng>): Array<[number, number]> =>
    ring.map((p) => frame.forward(p));
  const overall = toPlane(overallPolygon);
  const overallAreaNm2 = planarArea(overall);
  const overallPolySigned = overall.reduce(
    (s, p, i) => s + p[0] * overall[(i + 1) % overall.length][1] - overall[(i + 1) % overall.length][0] * p[1],
    0,
  );
  const insideOverall = (ring: Array<[number, number]>) =>
    Math.sign(overallPolySigned) >= 0
      ? ring
      : ring.slice().reverse();
  const overallOriented =
    overallPolySigned >= 0 ? overall : overall.slice().reverse();

  const clipped: Array<Array<[number, number]>> = [];
  let outsideNm2 = 0;
  for (const poly of subAreaPolygons) {
    const plane = toPlane(poly);
    const inside = clipToPolygon(plane, overallOriented);
    clipped.push(inside);
    outsideNm2 += planarArea(plane) - planarArea(inside);
  }

  // Overlap pasangan (inklusi-eksklusi via pasangan).
  let overlapNm2 = 0;
  for (let i = 0; i < clipped.length; i++) {
    for (let j = i + 1; j < clipped.length; j++) {
      overlapNm2 += planarArea(clipToPolygon(clipped[i], insideOverall(clipped[j])));
    }
  }
  const assigned = clipped.reduce((s, c) => s + planarArea(c), 0);
  const rawGap = overallAreaNm2 - assigned + overlapNm2;
  const unionNm2 = assigned - overlapNm2;

  // Pemisahan round-off numerik dari gap/overlap geografis nyata (§8.1):
  // nilai di bawah gate deterministik 1e-6 NM² dianggap round-off (→ 0);
  // nilai di atasnya dilaporkan apa adanya, TIDAK pernah disembunyikan.
  const roundOff = (v: number): number =>
    Math.abs(v) <= AREA_ROUND_OFF_GATE_NM2 ? 0 : v;

  const gapNm2 = roundOff(rawGap);
  const overlapMeasured = roundOff(overlapNm2);
  const outsideMeasured = roundOff(outsideNm2);
  const numericalRoundOffNm2 =
    (Math.abs(rawGap) > AREA_ROUND_OFF_GATE_NM2 ? 0 : Math.abs(rawGap)) +
    (overlapNm2 > AREA_ROUND_OFF_GATE_NM2 ? 0 : overlapNm2) +
    (outsideNm2 > AREA_ROUND_OFF_GATE_NM2 ? 0 : outsideNm2);

  const notes: string[] = [];
  let classification: TopologyMeasurement['classification'] = 'EXACT_ADJACENCY';
  if (gapNm2 > AREA_ROUND_OFF_GATE_NM2) {
    classification = 'UNASSIGNED_SEARCH_AREA_DETECTED';
    notes.push(`Area Overall Search Area yang belum dialokasikan: ${gapNm2.toFixed(6)} NM².`);
  }
  if (overlapMeasured > AREA_ROUND_OFF_GATE_NM2) {
    if (classification === 'EXACT_ADJACENCY') classification = 'OVERLAP_DETECTED';
    notes.push(`Overlap antar sub-area: ${overlapMeasured.toFixed(6)} NM² — status INTENTIONAL OVERLAP hanya apabila disetujui planner.`);
  }
  if (outsideMeasured > AREA_ROUND_OFF_GATE_NM2) {
    classification = 'INVALID_GEOMETRY';
    notes.push(`Sebagian polygon berada di luar Overall Search Area: ${outsideMeasured.toFixed(6)} NM².`);
  }
  return {
    gapNm2,
    overlapNm2: overlapMeasured,
    outsideNm2: outsideMeasured,
    unionNm2,
    overallAreaNm2,
    numericalRoundOffNm2,
    classification,
    notes,
  };
}

/* ==========================================================================
 * POLYGON MANUAL (planner-drawn) — §7.2: TANPA auto-snap/auto-repair
 * ======================================================================== */

export interface ManualSharedBoundaryCandidate {
  /** Edge A yang berpasangan. */
  edgeA: [LatLng, LatLng];
  /** Edge B yang berpasangan. */
  edgeB: [LatLng, LatLng];
  /** Jarak maksimum antar endpoint edge (NM) — ukuran sebenarnya, tanpa snap. */
  endpointSeparationNm: number;
  /** Panjang overlap proyeksi edge (NM). */
  overlapLengthNm: number;
  /** True bila edge kolinear dan berdekatan di bawah ambang deteksi. */
  collinearWithinDetectionNm: boolean;
}

export const MANUAL_SHARED_BOUNDARY_DETECTION_NM = 0.5;

/**
 * Deteksi kandidat shared boundary antara DUA polygon manual. Tidak pernah
 * menganggap dua garis hampir sama sebagai shared boundary secara otomatis —
 * hasil hanya KANDIDAT yang memerlukan keputusan planner.
 */
export function findManualSharedBoundaryCandidates(
  polygonA: ReadonlyArray<LatLng>,
  polygonB: ReadonlyArray<LatLng>,
  detectionNm: number = MANUAL_SHARED_BOUNDARY_DETECTION_NM,
): ManualSharedBoundaryCandidate[] {
  const candidates: ManualSharedBoundaryCandidate[] = [];
  const origin = {
    lat: [...polygonA, ...polygonB].reduce((s, p) => s + p.lat, 0) / (polygonA.length + polygonB.length),
    lng: [...polygonA, ...polygonB].reduce((s, p) => s + p.lng, 0) / (polygonA.length + polygonB.length),
  };
  const frame = localMetricFrame(origin);
  const pa = polygonA.map((p) => frame.forward(p));
  const pb = polygonB.map((p) => frame.forward(p));
  const dist = (p: [number, number], q: [number, number]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  for (let i = 0; i < pa.length; i++) {
    const a1 = pa[i];
    const a2 = pa[(i + 1) % pa.length];
    for (let j = 0; j < pb.length; j++) {
      const b1 = pb[j];
      const b2 = pb[(j + 1) % pb.length];
      // Kolinear: silang ganda kecil + arah sama.
      const cross1 = (a2[0] - a1[0]) * (b1[1] - a1[1]) - (a2[1] - a1[1]) * (b1[0] - a1[0]);
      const cross2 = (a2[0] - a1[0]) * (b2[1] - a1[1]) - (a2[1] - a1[1]) * (b2[0] - a1[0]);
      const lenA = Math.hypot(a2[0] - a1[0], a2[1] - a1[1]) || 1e-12;
      const sep = Math.max(Math.abs(cross1), Math.abs(cross2)) / lenA;
      if (sep > detectionNm) continue;
      // Proyeksai overlap satu dimensi.
      const dirX = (a2[0] - a1[0]) / lenA;
      const dirY = (a2[1] - a1[1]) / lenA;
      const proj = (p: [number, number]) => (p[0] - a1[0]) * dirX + (p[1] - a1[1]) * dirY;
      const aRange = [0, lenA].sort((x, y) => x - y);
      const bRange = [proj(b1), proj(b2)].sort((x, y) => x - y);
      const overlap = Math.min(aRange[1], bRange[1]) - Math.max(aRange[0], bRange[0]);
      if (overlap <= 0) continue;
      const endpointSeparation = Math.max(
        Math.min(dist(a1, b1), dist(a1, b2)),
        Math.min(dist(a2, b1), dist(a2, b2)),
      );
      candidates.push({
        edgeA: [polygonA[i], polygonA[(i + 1) % polygonA.length]],
        edgeB: [polygonB[j], polygonB[(j + 1) % polygonB.length]],
        endpointSeparationNm: endpointSeparation,
        overlapLengthNm: overlap,
        collinearWithinDetectionNm: true,
      });
    }
  }
  // Kandidat shared boundary primer = pasangan edge dengan overlap terpanjang
  // (mis. edge vertikal penuh 40 NM), bukan pasangan top/bottom yang hanya
  // tumpang tindih sepanjang lebar overlap strip.
  candidates.sort((x, y) => y.overlapLengthNm - x.overlapLengthNm);
  return candidates;
}

export interface ManualSharedBoundaryDecision {
  boundary: SharedBoundary;
  /** Pilihan planner: edge polygon A atau B dipakai sebagai garis canonical. */
  canonicalSource: 'sub-area A edge' | 'sub-area B edge';
  recordedAt: string;
  confirmedBy: string;
}

/**
 * Rekam keputusan planner memakai satu canonical line dari kandidat manual.
 * Polygon TIDAK digeser — hanya identitas shared edge yang dicatat beserta
 * audit (siapa, kapan, sumber garis). Ini implementasi §7.2 tanpa auto-repair.
 */
export function confirmManualSharedBoundary(
  parentOverallId: string,
  subAreaAId: string,
  subAreaBId: string,
  candidate: ManualSharedBoundaryCandidate,
  canonicalSource: 'sub-area A edge' | 'sub-area B edge',
  confirmedBy: string,
  atIso: string,
): ManualSharedBoundaryDecision {
  const coordinates =
    canonicalSource === 'sub-area A edge'
      ? [candidate.edgeA[0], candidate.edgeA[1]]
      : [candidate.edgeB[0], candidate.edgeB[1]];
  const boundary: SharedBoundary = {
    id: `sb-manual-${subAreaAId}-${subAreaBId}`,
    parentOverallId,
    subAreaAId,
    subAreaBId,
    coordinates,
    boundaryLengthNm: geodesicInverse(coordinates[0], coordinates[1]).distanceNm,
    creationMethod: 'planner-confirmed-merge',
    plannerConfirmed: true,
    confirmedBy,
    confirmedAt: atIso,
  };
  return { boundary, canonicalSource, recordedAt: atIso, confirmedBy };
}

/* ==========================================================================
 * VALIDASI POLYGON (§8.1) — kategori terpisah, tanpa tolerance longgar
 * ======================================================================== */

export interface PolygonCategoryValidation {
  closureOk: boolean;
  selfIntersectionFree: boolean;
  noDuplicateVertices: boolean;
  validRing: boolean;
  nonZeroArea: boolean;
  holeFree: boolean;
  convexity: 'convex' | 'non-convex';
  areaNm2: number;
  errors: string[];
}

export function validatePolygonCategories(
  polygon: ReadonlyArray<LatLng>,
  overallCenter: LatLng,
): PolygonCategoryValidation {
  const frame = localMetricFrame(overallCenter);
  const pts = polygon.slice();
  // Ring boleh ditulis terbuka (closure implisit); vertex penutup yang
  // duplikat dilaporkan sebagai duplikat, bukan kegagalan closure.
  const closureOk = pts.length >= 3;
  const ring = closureOk &&
    Math.abs(pts[0].lat - pts[pts.length - 1].lat) < 1e-12 &&
    Math.abs(pts[0].lng - pts[pts.length - 1].lng) < 1e-12
    ? pts.slice(0, -1)
    : pts;
  const plane = ring.map((p) => frame.forward(p));
  const errors: string[] = [];
  const seen = new Set<string>();
  let noDuplicateVertices = true;
  for (const p of plane) {
    const key = `${p[0].toFixed(9)},${p[1].toFixed(9)}`;
    if (seen.has(key)) {
      noDuplicateVertices = false;
      errors.push('Vertex duplikat terdeteksi.');
    }
    seen.add(key);
  }
  const twiceArea = plane.reduce(
    (s, p, i) => s + p[0] * plane[(i + 1) % plane.length][1] - plane[(i + 1) % plane.length][0] * p[1],
    0,
  );
  const areaNm2 = Math.abs(twiceArea) / 2;
  const nonZeroArea = areaNm2 > PLANAR_EPSILON;
  if (!nonZeroArea) errors.push('Luas polygon nol (invalid ring / degenerate).');
  let selfIntersectionFree = true;
  const cross = (a: [number, number], b: [number, number], c: [number, number]) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < plane.length; i++) {
    for (let j = i + 1; j < plane.length; j++) {
      if (j === (i + 1) % plane.length || i === (j + 1) % plane.length) continue;
      const a1 = plane[i];
      const a2 = plane[(i + 1) % plane.length];
      const b1 = plane[j];
      const b2 = plane[(j + 1) % plane.length];
      if (cross(a1, a2, b1) * cross(a1, a2, b2) < -1e-9 && cross(b1, b2, a1) * cross(b1, b2, a2) < -1e-9) {
        selfIntersectionFree = false;
        errors.push('Polygon berpotongan dengan dirinya sendiri.');
      }
    }
  }
  const hasHole = false;
  void hasHole;
  // Convexity: semua cross product sama tanda.
  let sign = 0;
  let convex = true;
  for (let i = 0; i < plane.length; i++) {
    const c = cross(plane[i], plane[(i + 1) % plane.length], plane[(i + 2) % plane.length]);
    const s = Math.sign(c);
    if (s !== 0) {
      if (sign === 0) sign = s;
      else if (s !== sign) convex = false;
    }
  }
  return {
    closureOk,
    selfIntersectionFree,
    noDuplicateVertices,
    validRing: nonZeroArea && selfIntersectionFree && closureOk,
    nonZeroArea,
    holeFree: !hasHole,
    convexity: convex ? 'convex' : 'non-convex',
    areaNm2,
    errors: [...new Set(errors)],
  };
}

/**
 * 6-decimal WGS84 entry/display rounding (~0.00006 NM latitude); numeric QA
 * only, never an operational safety buffer. Definisi kanonik aplikasi —
 * dipindah ke modul leaf ini agar modul turunan (sharedBoundary, acoDecision)
 * dapat memakainya tanpa import melingkar dengan multiUnit.ts (yang lama
 * mendefinisikan konstanta ini dan kini me-re-export nilai yang sama).
 */
export const IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM = 0.0002;
