/**
 * AIRCRAFT DECONFLICTION ENGINE — IAMSAR Vol II 2022, Chapter 7 §7.5.
 *
 * Pemisahan fungsi (master prompt §2): modul ini HANYA menangani Aircraft
 * Deconfliction — menjaga pemisahan antar-pesawat yang beroperasi pada waktu
 * dan lokasi berdekatan. Coordinated Search Pattern (penugasan pola antar
 * vessel + aircraft) tetap milik multiUnit.ts / worksheet Search Pattern.
 * Empat metode IAMSAR §7.5.3–7.5.9 dihitung sebagai EMPAT OPSI KONFIGURASI
 * (COMPUTE FIRST → SHOW OPTIONS → USER SELECTS → PREVIEW → CONFIRM):
 *
 *   1. Visual Methods        (§7.5.4)
 *   2. Flow Methods          (§7.5.5)
 *   3. Coordination Zones    (§7.5.7–7.5.8)
 *   4. No Fly Zones          (§7.5.9)
 *
 * ATURAN KEJUJURAN DATA (master prompt §1.4):
 *  - Tidak ada parameter, separation, cuaca, visibilitas, atau kemampuan SRU
 *    yang dikarang. Data kurang → status Needs Data dengan alasan spesifik.
 *  - Rekomendasi = penilaian algoritmik APLIKASI (bobot terdokumentasi di
 *    bawah), BUKAN formula IAMSAR. Aturan keselamatan wajib (vertical
 *    separation 150 m / 500 ft, §5.10.11) dievaluasi TERPISAH dan tidak
 *    pernah dilakukan lewat skor.
 *  - Tidak ada konfigurasi sumber yang diubah diam-diam; usulan perbaikan
 *    selalu ditampilkan sebagai before/after dan butuh persetujuan planner.
 *
 * GEOMETRI: polygon sub-area dibangun dari plan rectangle (assetSearchAreaPolygon,
 * Vincenty WGS-84). Deteksi adjacency memakai dua tingkat:
 *  - exact   : shared edge dengan koordinat identik (canonical subdivision);
 *  - candidate: edge kolinear dalam ambang deteksi APLIKASI 0.5 NM
 *    (MANUAL_SHARED_BOUNDARY_DETECTION_NM — konstanta yang sama dengan modul
 *    topology; hanya KANDIDAT, dicatat metode deteksinya).
 * Jarak/luas tidak pernah dihitung langsung dari derajat lat-lng (master
 * prompt §8.1) — offset zona memakai upsDirect (geodesik), operasi planar
 * memakai frame lokal AEQD per pasangan polygon.
 */

import type { LatLng } from '@/lib/sar/geo';
import { bearingDeg, distanceNm } from '@/lib/sar/geo';
import { upsDirect } from '@/lib/sar/upsGeodesic';
import { localMetricFrame } from '@/lib/sar/geodesic';
import type { IamsarAssetPatternPlan } from './assetPattern';
import { computeAssetPatternGeometry, resolveEffectiveTrackSpacing } from './assetPattern';
import {
  MANUAL_SHARED_BOUNDARY_DETECTION_NM,
  findManualSharedBoundaryCandidates,
} from './searchAreaTopology';
import {
  classifySharedBoundary,
  primarySharedBoundaryLine,
  significantOverlapAreaNm2,
  IAMSAR_BOUNDARY_RELATION_LABELS,
  type IamsarBoundaryRelation,
} from './sharedBoundary';
import {
  assetSearchAreaPolygon,
  convexOverlapAreaNm2,
  pointInIamsarPolygon,
  sharedBoundaryLengthNm,
  validateIamsarPolygon,
  type IamsarMultiUnit,
} from './multiUnit';
import { validateIamsarRoute } from './routeValidation';

// ---------------------------------------------------------------------------
// Konstanta panduan IAMSAR & konstanta aplikasi (dipisah eksplisit)
// ---------------------------------------------------------------------------

/** Panduan umum IAMSAR §7.5.7 — lebar Coordination Zone; BUKAN nilai wajib. */
export const IAMSAR_COORDINATION_ZONE_GUIDE_WIDTH_NM = 2;
/** IAMSAR §5.10.11 — vertical separation minimum antar aircraft adjacent. */
export const IAMSAR_VERTICAL_SEPARATION_MIN_M = 150;
/** IAMSAR §5.10.11 — padanan 150 m dalam feet. */
export const IAMSAR_VERTICAL_SEPARATION_MIN_FT = 500;
/** Konstanta APLIKASI: ambang deteksi edge kolinear (bukan aturan IAMSAR). */
export const APPLICATION_ADJACENCY_DETECTION_NM = MANUAL_SHARED_BOUNDARY_DETECTION_NM;

export type IamsarDeconflictionMethod = 'visual' | 'flow' | 'coordination-zones' | 'no-fly-zones';
export type IamsarDeconflictionStatus = 'recommended' | 'available' | 'needs-data' | 'not-suitable';

export const IAMSAR_DECONFLICTION_METHOD_LABELS: Record<IamsarDeconflictionMethod, string> = {
  visual: 'Visual Methods (IAMSAR §7.5.4)',
  flow: 'Flow Methods (IAMSAR §7.5.5)',
  'coordination-zones': 'Coordination Zones (IAMSAR §7.5.7–7.5.8)',
  'no-fly-zones': 'No Fly Zones (IAMSAR §7.5.9)',
};

export const IAMSAR_DECONFLICTION_STATUS_LABELS: Record<IamsarDeconflictionStatus, string> = {
  recommended: 'Recommended',
  available: 'Available',
  'needs-data': 'Needs Data',
  'not-suitable': 'Not Suitable',
};

/** Identitas aircraft yang dipakai engine — diturunkan dari unit worksheet. */
export interface IamsarDeconflictionAircraft {
  sruId: string;
  name: string;
  callSign: string;
  subAreaId: string;
  patternCode: string;
  /** Direction of Creep = orientasi pola (PS/CS); null bila pola belum memilikinya. */
  directionOfCreepDeg: number | null;
  csp: LatLng | null;
  altitudeM: number | null;
  eta: string;
  commenceTime: string;
  searchSequence: number;
  searchSpeedKts: number;
  polygon: LatLng[] | null;
  trackSpacingNm: number | null;
}

/** Input lengkap engine — semua nilai berasal dari data sumber; tanpa asumsi. */
export interface IamsarDeconflictionInput {
  aircraft: IamsarDeconflictionAircraft[];
  /** Referensi altitude bersama pilihan planner ('' bila belum dipilih). */
  altitudeReference: string;
  /** Kondisi visibilitas — Conditional Input planner; null = belum tersedia. */
  visibility: 'good' | 'moderate' | 'poor' | null;
  /** Apakah ACO sudah ditunjuk (master prompt §5.3 — memengaruhi catatan, bukan status). */
  acoAssigned: boolean;
}

// ---------------------------------------------------------------------------
// Adjacency & shared boundary
// ---------------------------------------------------------------------------

export interface IamsarAdjacentPair {
  sruAId: string;
  sruBId: string;
  subAreaAId: string;
  subAreaBId: string;
  detection: 'exact-edge' | 'computed-shared-segment' | 'connector-review';
  /**
   * Klasifikasi koreksi terarah (master prompt §3.2): hanya
   * 'true-shared-boundary' yang boleh menjadi dasar Coordination Zone.
   * 'near-adjacent' = Planner Review dengan jarak aktual.
   */
  relation: IamsarBoundaryRelation;
  /**
   * Untuk true-shared-boundary: garis batas bersama.
   * Untuk near-adjacent: GARIS PENGHUBUNG visual (bukan klaim shared boundary).
   */
  boundaryLine: [LatLng, LatLng];
  boundaryLengthNm: number;
  /** Jarak antarbatas aktual (NM) — hanya near-adjacent; 0 untuk true-shared. */
  gapNm: number | null;
  /** Hanya untuk collinear-candidate: ukuran keterpisahan endpoint (NM). */
  endpointSeparationNm: number | null;
  overlapLengthNm: number;
}

/** Pasangan polygon yang BUKAN kandidat adjacency (konflik/bukan berbatasan). */
export interface IamsarPairGeometryFinding {
  sruAId: string;
  sruBId: string;
  subAreaAId: string;
  subAreaBId: string;
  relation: IamsarBoundaryRelation;
  relationLabel: string;
  detail: string;
}

/** Exact shared edge: pasangan edge dengan endpoint identik (±toleransi pembulatan). */
function findExactSharedEdge(a: ReadonlyArray<LatLng>, b: ReadonlyArray<LatLng>): [LatLng, LatLng] | null {
  const tol = 1e-6;
  const same = (p: LatLng, q: LatLng) => distanceNm(p, q) <= tol;
  for (let i = 0; i < a.length; i++) {
    const a1 = a[i];
    const a2 = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j++) {
      const b1 = b[j];
      const b2 = b[(j + 1) % b.length];
      if ((same(a1, b1) && same(a2, b2)) || (same(a1, b2) && same(a2, b1))) return [a1, a2];
    }
  }
  return null;
}

/**
 * Boundary kandidat dari dua edge kolinear berbeda koordinat: garis tengah
 * antara kedua edge pada rentang overlap (tanpa snap — offset terhadap
 * separasi perpendikuler tercatat sebagai bagian dari kandidat).
 */
function collinearMidline(edgeA: [LatLng, LatLng], edgeB: [LatLng, LatLng]): { line: [LatLng, LatLng]; separationNm: number; overlapNm: number } | null {
  const origin = {
    lat: (edgeA[0].lat + edgeA[1].lat + edgeB[0].lat + edgeB[1].lat) / 4,
    lng: (edgeA[0].lng + edgeA[1].lng + edgeB[0].lng + edgeB[1].lng) / 4,
  };
  const frame = localMetricFrame(origin);
  const a1 = frame.forward(edgeA[0]);
  const a2 = frame.forward(edgeA[1]);
  const b1 = frame.forward(edgeB[0]);
  const b2 = frame.forward(edgeB[1]);
  const lenA = Math.hypot(a2[0] - a1[0], a2[1] - a1[1]);
  if (lenA <= 0) return null;
  const dir = [(a2[0] - a1[0]) / lenA, (a2[1] - a1[1]) / lenA];
  const nor = [-dir[1], dir[0]];
  const proj = (p: [number, number]) => (p[0] - a1[0]) * dir[0] + (p[1] - a1[1]) * dir[1];
  const perp = (p: [number, number]) => (p[0] - a1[0]) * nor[0] + (p[1] - a1[1]) * nor[1];
  const aR = [0, lenA].sort((x, y) => x - y);
  const bR = [proj(b1), proj(b2)].sort((x, y) => x - y);
  const lo = Math.max(aR[0], bR[0]);
  const hi = Math.min(aR[1], bR[1]);
  if (hi - lo <= 0) return null;
  const separation = (perp(b1) + perp(b2)) / 2;
  const mid = (t: number): [number, number] => [a1[0] + dir[0] * t + nor[0] * separation / 2, a1[1] + dir[1] * t + nor[1] * separation / 2];
  return {
    line: [frame.inverse(...mid(lo)), frame.inverse(...mid(hi))],
    separationNm: Math.abs(separation),
    overlapNm: hi - lo,
  };
}

/**
 * Klasifikasi SEMUA pasangan polygon sub-area aircraft (koreksi terarah §3.2):
 * adjacency kandidat (true-shared-boundary / near-adjacent) menjadi pasangan;
 * overlapping / point-touch / separate / invalid dilaporkan sebagai temuan
 * geometri terpisah — tanpa membuat adjacency palsu.
 */
export function classifyAircraftPairGeometries(aircraft: ReadonlyArray<IamsarDeconflictionAircraft>): {
  pairs: IamsarAdjacentPair[];
  findings: IamsarPairGeometryFinding[];
} {
  const pairs: IamsarAdjacentPair[] = [];
  const findings: IamsarPairGeometryFinding[] = [];
  for (let i = 0; i < aircraft.length; i++) {
    for (let j = i + 1; j < aircraft.length; j++) {
      const a = aircraft[i];
      const b = aircraft[j];
      if (!a.polygon || !b.polygon) continue;
      const classification = classifySharedBoundary(a.polygon, b.polygon);
      if (classification.relation === 'true-shared-boundary') {
        const exact = findExactSharedEdge(a.polygon, b.polygon);
        const line = primarySharedBoundaryLine(classification) ?? exact;
        if (line) {
          pairs.push({
            sruAId: a.sruId, sruBId: b.sruId, subAreaAId: a.subAreaId, subAreaBId: b.subAreaId,
            detection: exact ? 'exact-edge' : 'computed-shared-segment', relation: 'true-shared-boundary',
            boundaryLine: line,
            boundaryLengthNm: classification.sharedBoundaryLengthNm,
            gapNm: 0, endpointSeparationNm: null,
            overlapLengthNm: classification.sharedBoundaryLengthNm,
          });
        }
        continue;
      }
      if (classification.relation === 'near-adjacent') {
        // Garis penghubung untuk REVIEW — bukan klaim shared boundary. Sumber
        // garis: kandidat kolinear terpanjang bila ada, jika tidak: titik
        // terdekat antarbatas (closest points).
        const candidates = findManualSharedBoundaryCandidates(a.polygon, b.polygon, APPLICATION_ADJACENCY_DETECTION_NM);
        const best = candidates[0];
        const mid = best ? collinearMidline(best.edgeA, best.edgeB) : null;
        const connector = mid ? mid.line : classification.closestPoints;
        if (connector) {
          pairs.push({
            sruAId: a.sruId, sruBId: b.sruId, subAreaAId: a.subAreaId, subAreaBId: b.subAreaId,
            detection: 'connector-review', relation: 'near-adjacent',
            boundaryLine: connector,
            boundaryLengthNm: distanceNm(connector[0], connector[1]),
            gapNm: classification.minGapNm,
            endpointSeparationNm: best?.endpointSeparationNm ?? null,
            overlapLengthNm: mid?.overlapNm ?? 0,
          });
        }
        continue;
      }
      findings.push({
        sruAId: a.sruId, sruBId: b.sruId, subAreaAId: a.subAreaId, subAreaBId: b.subAreaId,
        relation: classification.relation,
        relationLabel: IAMSAR_BOUNDARY_RELATION_LABELS[classification.relation],
        detail: classification.interpretation,
      });
    }
  }
  return { pairs, findings };
}

/** Deteksi pasangan sub-area aircraft yang adjacent (koreksi §3: relation eksplisit). */
export function detectAdjacentAircraftPairs(aircraft: ReadonlyArray<IamsarDeconflictionAircraft>): IamsarAdjacentPair[] {
  return classifyAircraftPairGeometries(aircraft).pairs;
}

// ---------------------------------------------------------------------------
// Geometri zona dari shared boundary (master prompt §6.1 OPTION 3/4, §8.2)
// ---------------------------------------------------------------------------

export interface IamsarZoneCandidateGeometry {
  id: string;
  sruAId: string;
  sruBId: string;
  subAreaAId: string;
  subAreaBId: string;
  boundaryLine: [LatLng, LatLng];
  boundaryLengthNm: number;
  detection: IamsarAdjacentPair['detection'];
  /** Untuk kandidat kolinear: separasi endpoint hasil deteksi (NM). */
  endpointSeparationNm: number | null;
  widthNm: number;
  /** Interpretasi geometri lebar — terdokumentasi (master prompt §6.1). */
  widthInterpretation: string;
  polygon: LatLng[];
  polygonValid: boolean;
  polygonErrors: string[];
  areaNm2: number;
}

/**
 * Bangun polygon zona dari garis shared boundary: strip persegi panjang
 * simetris terhadap boundary. Interpretasi lebar (terdokumentasi): widthNm =
 * LEBAR TOTAL zona, boundary berada di tengah strip (±width/2 ke tiap
 * sub-area). Offset geodesik memakai upsDirect WGS-84 (bukan derajat).
 *
 * KOREKSI TERARAH §3.3: zona hanya dihasilkan dari pasangan
 * true-shared-boundary. Near Adjacent (jarak ≤ 0,5 NM, toleransi aplikasi)
 * TIDAK menghasilkan polygon zona otomatis — batas yang tidak berimpit tidak
 * menjadi dasar zona, dan offset garis tengah tidak diterapkan diam-diam.
 */
export function buildZonePolygonFromBoundary(pair: IamsarAdjacentPair, widthNm: number): IamsarZoneCandidateGeometry | null {
  if (pair.relation !== 'true-shared-boundary') return null;
  if (!(widthNm > 0)) return null;
  const [start, end] = pair.boundaryLine;
  const brg = bearingDeg(start, end);
  if (!Number.isFinite(brg)) return null;
  const half = widthNm / 2;
  const polygon = [
    upsDirect(start, brg + 90, half),
    upsDirect(end, brg + 90, half),
    upsDirect(end, brg - 90, half),
    upsDirect(start, brg - 90, half),
  ];
  const check = validateIamsarPolygon(polygon);
  return {
    id: `ZONE-${pair.subAreaAId}-${pair.subAreaBId}`,
    sruAId: pair.sruAId, sruBId: pair.sruBId,
    subAreaAId: pair.subAreaAId, subAreaBId: pair.subAreaBId,
    boundaryLine: pair.boundaryLine,
    boundaryLengthNm: pair.boundaryLengthNm,
    detection: pair.detection,
    endpointSeparationNm: pair.endpointSeparationNm,
    widthNm,
    widthInterpretation: `widthNm = lebar TOTAL strip zona; boundary shared berada di tengah strip (±${half} NM ke tiap sub-area). Panduan IAMSAR 2 NM bukan ukuran wajib.`,
    polygon,
    polygonValid: check.valid,
    polygonErrors: check.errors,
    areaNm2: check.areaNm2,
  };
}

/** Titik potong segmen lurus dengan tepi polygon (frame lokal AEQD). */
function segmentPolygonCrossings(from: LatLng, to: LatLng, polygon: ReadonlyArray<LatLng>): LatLng[] {
  if (polygon.length < 3) return [];
  const origin = {
    lat: polygon.reduce((s, p) => s + p.lat, 0) / polygon.length,
    lng: polygon.reduce((s, p) => s + p.lng, 0) / polygon.length,
  };
  const frame = localMetricFrame(origin);
  const a = frame.forward(from);
  const b = frame.forward(to);
  const pts = polygon.map((p) => frame.forward(p));
  const crossings: LatLng[] = [];
  for (let i = 0; i < pts.length; i++) {
    const c = pts[i];
    const d = pts[(i + 1) % pts.length];
    const r: [number, number] = [b[0] - a[0], b[1] - a[1]];
    const s: [number, number] = [d[0] - c[0], d[1] - c[1]];
    const den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-12) continue;
    const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
    const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
    if (t > 1e-9 && t < 1 - 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) {
      crossings.push(frame.inverse(a[0] + t * r[0], a[1] + t * r[1]));
    }
  }
  return crossings;
}

export interface IamsarZoneCrossing {
  sruId: string;
  legKind: string;
  point: LatLng;
  /** Urutan sepanjang lintasan SRU (0 = paling awal). */
  order: number;
}

/**
 * Titik masuk/keluar zona per SRU — hanya bila dapat ditentukan dari segmen
 * lintasan yang tersedia (master prompt §6.1: "jika dapat ditentukan").
 */
export function zoneCrossingPoints(candidates: ReadonlyArray<IamsarZoneCandidateGeometry>, units: ReadonlyArray<IamsarMultiUnit>): IamsarZoneCrossing[] {
  const out: IamsarZoneCrossing[] = [];
  for (const zone of candidates) {
    if (!zone.polygonValid) continue;
    for (const unit of units) {
      if (unit.id !== zone.sruAId && unit.id !== zone.sruBId) continue;
      const spacing = resolveEffectiveTrackSpacing(unit.plan, unit.finalSnm ?? null);
      const geometry = computeAssetPatternGeometry(unit.plan, spacing.sNm);
      const segments: Array<{ from: LatLng; to: LatLng; kind: string }> = (geometry.result?.segments ?? []).map((s) => ({ from: s.from, to: s.to, kind: `search leg ${s.legIndex}` }));
      const seen = new Set<string>();
      const points: Array<{ point: LatLng; kind: string; index: number }> = [];
      segments.forEach((seg, index) => {
        for (const point of segmentPolygonCrossings(seg.from, seg.to, zone.polygon)) {
          const key = `${point.lat.toFixed(6)},${point.lng.toFixed(6)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          points.push({ point, kind: seg.kind, index });
        }
      });
      points.sort((x, y) => x.index - y.index);
      points.forEach((p, order) => out.push({ sruId: unit.id, legKind: p.kind, point: p.point, order }));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Vertical separation — IAMSAR §5.10.11 (aturan keselamatan WAJIB, tanpa skor)
// ---------------------------------------------------------------------------

export type IamsarAltitudeCheckStatus =
  | 'pass' | 'insufficient-separation' | 'missing-altitude'
  | 'missing-reference' | 'mixed-reference' | 'not-adjacent';

export interface IamsarAltitudePairCheck {
  sruAId: string;
  sruBId: string;
  adjacent: boolean;
  altitudeAM: number | null;
  altitudeBM: number | null;
  referenceA: string;
  referenceB: string;
  separationM: number | null;
  status: IamsarAltitudeCheckStatus;
  message: string;
}

/**
 * Validasi vertical separation antar aircraft. Pasangan dinilai HANYA bila
 * sub-areanya adjacent/berpotensi konflik (master prompt §5.3 — aturan
 * separation yang sama tidak dipaksakan ke semua aircraft). Tidak ada
 * koreksi otomatis altitude; hasil selalu berupa temuan untuk planner.
 */
export function validateAircraftAltitudeSeparation(
  aircraft: ReadonlyArray<IamsarDeconflictionAircraft>,
  altitudeReference: string,
  pairs: ReadonlyArray<IamsarAdjacentPair>,
): IamsarAltitudePairCheck[] {
  const checks: IamsarAltitudePairCheck[] = [];
  const pairKeys = new Set(pairs.map((p) => `${p.sruAId}|${p.sruBId}`));
  for (let i = 0; i < aircraft.length; i++) {
    for (let j = i + 1; j < aircraft.length; j++) {
      const a = aircraft[i];
      const b = aircraft[j];
      const adjacent = pairKeys.has(`${a.sruId}|${b.sruId}`) || pairKeys.has(`${b.sruId}|${a.sruId}`);
      const base = {
        sruAId: a.sruId, sruBId: b.sruId, adjacent,
        altitudeAM: a.altitudeM, altitudeBM: b.altitudeM,
        referenceA: altitudeReference, referenceB: altitudeReference,
        separationM: a.altitudeM !== null && b.altitudeM !== null ? Math.abs(a.altitudeM - b.altitudeM) : null,
      };
      if (!adjacent) {
        checks.push({ ...base, status: 'not-adjacent', message: `${a.callSign || a.sruId} / ${b.callSign || b.sruId}: sub-area tidak berbatasan — pemeriksaan 150 m tidak diterapkan pada pasangan ini.` });
        continue;
      }
      if (!altitudeReference.trim()) {
        checks.push({ ...base, status: 'missing-reference', message: `Common Altitude Reference belum dipilih planner — separation antar ${a.callSign || a.sruId} / ${b.callSign || b.sruId} belum dapat divalidasi.` });
        continue;
      }
      if (a.altitudeM === null || b.altitudeM === null) {
        checks.push({ ...base, status: 'missing-altitude', message: `Altitude belum lengkap: ${a.callSign || a.sruId} = ${a.altitudeM ?? '—'} m, ${b.callSign || b.sruId} = ${b.altitudeM ?? '—'} m. Tetapkan pada worksheet sumber (tanpa default otomatis).` });
        continue;
      }
      if (base.separationM !== null && base.separationM + 1e-9 < IAMSAR_VERTICAL_SEPARATION_MIN_M) {
        checks.push({ ...base, status: 'insufficient-separation', message: `VERTICAL SEPARATION INSUFFICIENT · ${a.callSign || a.sruId} (${a.altitudeM} m) / ${b.callSign || b.sruId} (${b.altitudeM} m) adjacent — selisih ${base.separationM} m < 150 m (500 ft), IAMSAR §5.10.11. Keputusan perubahan altitude oleh planner/ACO.` });
      } else {
        checks.push({ ...base, status: 'pass', message: `Vertical separation ${a.callSign || a.sruId} / ${b.callSign || b.sruId} = ${base.separationM} m ≥ 150 m (500 ft) — memenuhi panduan §5.10.11.` });
      }
    }
  }
  return checks;
}

// ---------------------------------------------------------------------------
// Flow Methods — alignment, urutan, usulan window (tanpa mengubah sumber)
// ---------------------------------------------------------------------------

export interface IamsarFlowAlignmentRow {
  sruId: string;
  callSign: string;
  subAreaId: string;
  patternCode: string;
  orientationDeg: number | null;
  cspText: string;
}

export interface IamsarFlowEntryOrderRow {
  order: number;
  sruId: string;
  callSign: string;
  subAreaId: string;
  eta: string;
  commenceTime: string;
  searchSequence: number;
  allocationNote: string;
}

export interface IamsarFlowWindowRow {
  sruId: string;
  callSign: string;
  enter: string;
  exit: string | null;
  exitBasis: string;
}

export interface IamsarFlowConfig {
  alignmentRows: IamsarFlowAlignmentRow[];
  aligned: boolean | null;
  alignmentNote: string;
  entryOrder: IamsarFlowEntryOrderRow[];
  proposedWindows: IamsarFlowWindowRow[];
  conflicts: string[];
  /** Usulan perbaikan pola tidak selaras — before/after, tanpa ubah sumber. */
  proposal: { before: string[]; after: string[]; note: string } | null;
}

/** Estimasi durasi sapuan aplikasi (panjang total leg / kecepatan cari) — bukan formula IAMSAR. */
function estimateSearchDurationMinutes(plan: IamsarAssetPatternPlan, finalSnm: number | null, searchSpeedKts: number): number | null {
  if (!(searchSpeedKts > 0)) return null;
  const spacing = resolveEffectiveTrackSpacing(plan, finalSnm);
  const geometry = computeAssetPatternGeometry(plan, spacing.sNm);
  const legs = geometry.result?.segments ?? [];
  if (!legs.length) return null;
  const totalNm = legs.reduce((sum, s) => sum + s.distanceNm, 0);
  return (totalNm / searchSpeedKts) * 60;
}

function addMinutes(time: string, minutes: number): string | null {
  const [h, m] = time.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  const total = (h * 60 + m + Math.round(minutes)) % (24 * 60);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function buildFlowConfig(aircraft: ReadonlyArray<IamsarDeconflictionAircraft>, plansById: ReadonlyMap<string, IamsarAssetPatternPlan>, finalSnmById: ReadonlyMap<string, number | null>, adjacentPairs: ReadonlyArray<IamsarAdjacentPair>): IamsarFlowConfig {
  const rows: IamsarFlowAlignmentRow[] = aircraft.map((a) => ({
    sruId: a.sruId, callSign: a.callSign || a.sruId, subAreaId: a.subAreaId, patternCode: a.patternCode || '—',
    orientationDeg: a.directionOfCreepDeg,
    cspText: a.csp ? `${a.csp.lat.toFixed(5)}, ${a.csp.lng.toFixed(5)}` : 'Belum tersedia',
  }));
  const orientations = aircraft.map((a) => a.directionOfCreepDeg).filter((v): v is number => v !== null);
  const adjacentSruIds = new Set(adjacentPairs.flatMap((p) => [p.sruAId, p.sruBId]));
  const adjacentAircraft = aircraft.filter((a) => adjacentSruIds.has(a.sruId));
  const adjacentOrientations = adjacentAircraft.map((a) => a.directionOfCreepDeg).filter((v): v is number => v !== null);
  const aligned = adjacentAircraft.length >= 2 && adjacentOrientations.length === adjacentAircraft.length
    ? new Set(adjacentOrientations.map((v) => Math.round(v * 10) / 10)).size === 1
    : null;
  const conflicts: string[] = [];
  if (adjacentPairs.length === 0 && aircraft.length >= 2) conflicts.push('Tidak ada pasangan sub-area aircraft yang terdeteksi adjacent — Flow Methods bekerja pada area bersebelahan (IAMSAR §7.5.5).');
  if (aligned === false) conflicts.push('Direction of Creep aircraft adjacent tidak selaras (orientasi berbeda); usulan perbaikan disiapkan tanpa mengubah Search Pattern sumber.');
  // Urutan masuk: ETA → commenceTime → searchSequence (data sumber, tanpa asumsi).
  const orderable = [...aircraft].sort((a, b) => {
    const etaA = a.eta || a.commenceTime || '';
    const etaB = b.eta || b.commenceTime || '';
    if (etaA !== etaB) return etaA.localeCompare(etaB);
    return a.searchSequence - b.searchSequence;
  });
  const firstArrival = orderable[0];
  const creepDeg = firstArrival?.directionOfCreepDeg ?? null;
  const entryOrder: IamsarFlowEntryOrderRow[] = orderable.map((a, index) => ({
    order: index + 1, sruId: a.sruId, callSign: a.callSign || a.sruId, subAreaId: a.subAreaId,
    eta: a.eta || 'Belum tersedia', commenceTime: a.commenceTime || 'Belum tersedia', searchSequence: a.searchSequence,
    allocationNote: index === 0 && creepDeg !== null
      ? 'Usulan aplikasi (IAMSAR §7.5.5): aircraft pertama tiba dialokasikan ke area yang lebih jauh searah creep — konfirmasi planner pada peta, tidak diterapkan otomatis.'
      : 'Urutan masuk mengikuti ETA/waktu mulai dari data sumber.',
  }));
  const proposedWindows: IamsarFlowWindowRow[] = aircraft.map((a) => {
    const plan = plansById.get(a.sruId);
    const finalSnm = finalSnmById.get(a.sruId) ?? null;
    const duration = plan ? estimateSearchDurationMinutes(plan, finalSnm, a.searchSpeedKts) : null;
    const enter = a.commenceTime || null;
    return {
      sruId: a.sruId, callSign: a.callSign || a.sruId,
      enter: enter ?? 'Belum tersedia',
      exit: enter && duration !== null ? addMinutes(enter, duration) : null,
      exitBasis: enter && duration !== null
        ? 'Estimasi aplikasi: panjang total search leg ÷ kecepatan cari worksheet (bukan formula IAMSAR).'
        : 'Exit belum dapat dihitung — waktu mulai/kecepatan/geometri pola belum lengkap.',
    };
  });
  let proposal: IamsarFlowConfig['proposal'] = null;
  if (aligned === false && adjacentAircraft.length >= 2) {
    const reference = adjacentOrientations[0];
    proposal = {
      before: adjacentAircraft.map((a) => `${a.callSign || a.sruId} (${a.subAreaId}): Direction of Creep ${a.directionOfCreepDeg ?? '—'}°T`),
      after: adjacentAircraft.map((a) => `${a.callSign || a.sruId} (${a.subAreaId}): Direction of Creep diselaraskan ke ${reference}°T — hanya USULAN; perubahan tetap dilakukan pada worksheet Search Pattern oleh planner.`),
      note: 'Sistem tidak mengubah CSP, Direction of Creep, atau pola sumber tanpa persetujuan planner (master prompt §6.1).',
    };
  }
  return { alignmentRows: rows, aligned, alignmentNote: aligned === null ? 'Keselarasan belum dapat dinilai — orientasi pola aircraft adjacent belum lengkap.' : aligned ? 'Direction of Creep aircraft adjacent selaras (pemeriksaan numerik 0.1°).' : 'Direction of Creep aircraft adjacent tidak selaras.', entryOrder, proposedWindows, conflicts, proposal };
}

// ---------------------------------------------------------------------------
// Decision engine — 4 opsi + status + alasan (penilaian algoritmik aplikasi)
// ---------------------------------------------------------------------------

export interface IamsarVisualAssignmentRow {
  sruId: string;
  callSign: string;
  subAreaId: string;
  polygonAvailable: boolean;
  cspText: string;
  altitudeM: number | null;
}

export interface IamsarVisualConfig {
  assignments: IamsarVisualAssignmentRow[];
  overlapChecks: string[];
  altitudeChecks: IamsarAltitudePairCheck[];
}

export interface IamsarCoordinationZoneConfig {
  widthNm: number;
  widthInterpretation: string;
  candidates: IamsarZoneCandidateGeometry[];
  crossings: IamsarZoneCrossing[];
  communicationTemplate: { entry: string; inZone: string; exit: string };
}

export interface IamsarNoFlyConfig {
  candidates: IamsarZoneCandidateGeometry[];
  crossingWarnings: string[];
  unhandledArea: Array<{ zoneId: string; subAreaId: string; overlapNm2: number; sruIds: string[] }>;
  reminder: string;
  statuses: Array<'Active / No Flight Allowed' | 'Released for Search' | 'Search Completed'>;
}

export interface IamsarDeconflictionOption {
  method: IamsarDeconflictionMethod;
  /**
   * Status kompatibilitas (turunan): 'recommended' bila recommendation =
   * recommended; selain itu mengikuti feasibility. Dipertahankan agar UI/test
   * lama tetap berfungsi — nilai operasional yang sebenarnya ada di tiga
   * kategori terpisah di bawah (master prompt §5.5).
   */
  status: IamsarDeconflictionStatus;
  /** A. Kelayakan metode — terpisah dari rekomendasi dan keselamatan. */
  feasibility: IamsarDeconflictionStatus;
  /** B. Rekomendasi — keputusan aplikasi berbasis kondisi on-scene aktual. */
  recommendation: 'recommended' | 'alternative' | 'not-recommended';
  recommendationReasons: string[];
  /** C. Safety Findings — aturan keselamatan wajib, bukan skor. */
  safety: 'clear' | 'warning' | 'critical-review';
  safetyFindings: string[];
  reasons: string[];
  strengths: string[];
  limitations: string[];
  affectedAircraftIds: string[];
  config: {
    visual?: IamsarVisualConfig;
    flow?: IamsarFlowConfig;
    coordinationZones?: IamsarCoordinationZoneConfig;
    noFlyZones?: IamsarNoFlyConfig;
  };
  /** Audit: input keputusan + label penilaian (bukan formula IAMSAR). */
  audit: { decisionInputs: string[]; scoringLabel: string };
}

export interface IamsarDeconflictionResult {
  /** Deconfliction diperlukan hanya bila ≥2 aircraft (master prompt §2.2). */
  required: boolean;
  requiredReason: string;
  aircraftCount: number;
  adjacentPairs: IamsarAdjacentPair[];
  /** Pasangan yang BUKAN adjacency (overlap/point-touch/separate/invalid). */
  geometryFindings: IamsarPairGeometryFinding[];
  altitudeChecks: IamsarAltitudePairCheck[];
  options: IamsarDeconflictionOption[];
  computedAt: string;
  sourceFingerprint: string;
}

/** Fingerprint sumber deterministik (FNV-1a 32-bit atas JSON kunci-terurut). */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Fingerprint seluruh data sumber yang memengaruhi konfigurasi deconfliction.
 * Perubahan ETA, CSP, Direction of Creep, geometri area, altitude, atau
 * reference menghasilkan fingerprint berbeda → Configuration Outdated.
 */
export function computeDeconflictionSourceFingerprint(
  aircraft: ReadonlyArray<IamsarDeconflictionAircraft>,
  input: Pick<IamsarDeconflictionInput, 'altitudeReference' | 'visibility' | 'acoAssigned'>,
  overallPolygon: ReadonlyArray<LatLng> | null,
): string {
  const payload = {
    aircraft: aircraft.map((a) => ({
      id: a.sruId, subAreaId: a.subAreaId, code: a.patternCode,
      creep: a.directionOfCreepDeg, csp: a.csp, altitudeM: a.altitudeM,
      eta: a.eta, commence: a.commenceTime, sequence: a.searchSequence,
      speed: a.searchSpeedKts, polygon: a.polygon,
    })),
    altitudeReference: input.altitudeReference,
    visibility: input.visibility,
    acoAssigned: input.acoAssigned,
    overallPolygon: overallPolygon ?? null,
  };
  return fnv1a(stableStringify(payload));
}

/** Status "Configuration Outdated — Recalculation Required" (master prompt §9). */
export function isDeconflictionConfigurationStale(selection: { sourceFingerprint?: string } | null | undefined, currentFingerprint: string): boolean {
  if (!selection?.sourceFingerprint) return false;
  return selection.sourceFingerprint !== currentFingerprint;
}

/**
 * Rectangle assigned sub-area untuk pola ber-geometri. PS/CS/CSC memakai
 * assetSearchAreaPolygon (fungsi modul multiUnit, tidak diubah); SS (expanding
 * square) juga memiliki rectangle center+L+W pada worksheet sehingga engine
 * membentuk rectangle yang sama — pola tanpa geometri (VS/OS, tanpa input)
 * tetap null tanpa dikarang.
 */
function planAreaPolygon(plan: IamsarAssetPatternPlan): LatLng[] | null {
  if (['PS', 'CS', 'CSC'].includes(plan.code)) return assetSearchAreaPolygon(plan);
  if (!plan.center || plan.lengthNm <= 0 || plan.widthNm <= 0) return null;
  const b = plan.orientationDeg;
  const l = plan.lengthNm / 2;
  const w = plan.widthNm / 2;
  return [
    upsDirect(upsDirect(plan.center, b, l), b + 90, w), upsDirect(upsDirect(plan.center, b + 90, w), b + 180, l),
    upsDirect(upsDirect(plan.center, b + 180, l), b + 270, w), upsDirect(upsDirect(plan.center, b + 270, w), b, l),
  ];
}

function toAircraft(units: ReadonlyArray<IamsarMultiUnit>): IamsarDeconflictionAircraft[] {
  return units
    .filter((u) => u.type === 'fixed-wing-aircraft' || u.type === 'helicopter')
    .map((u) => {
      const polygon = planAreaPolygon(u.plan);
      const spacing = resolveEffectiveTrackSpacing(u.plan, u.finalSnm ?? null);
      return {
        sruId: u.id,
        name: u.name,
        callSign: u.plan.callSign,
        subAreaId: u.plan.subAreaId,
        patternCode: u.plan.code,
        directionOfCreepDeg: ['PS', 'CS'].includes(u.plan.code) ? u.plan.orientationDeg : null,
        csp: u.plan.cspOverride?.pos ?? null,
        altitudeM: u.plan.searchAltitudeM > 0 ? u.plan.searchAltitudeM : null,
        eta: u.plan.arrivalTime,
        commenceTime: u.plan.commenceTime,
        searchSequence: u.plan.searchSequence,
        searchSpeedKts: u.searchSpeedKts ?? 0,
        polygon,
        trackSpacingNm: spacing.sNm,
      } satisfies IamsarDeconflictionAircraft;
    });
}

/**
 * DECISION ENGINE — hitung 4 opsi dari data sumber.
 *
 * KOREKSI TERARAH (master prompt §5): kelayakan (Feasibility), rekomendasi
 * (Recommendation), dan temuan keselamatan (Safety Findings) dipisah eksplisit
 * per opsi — TIDAK digabung menjadi satu skor. Rekomendasi berbasis KONDISI
 * ON-SCENE AKTUAL mengikuti panduan kondisi IAMSAR §7.5.3 (urutan: Visual
 * saat cuaca baik → Flow saat sedikit lebih buruk → Coordination Zones saat
 * perlu zona → No Fly Zones saat perlu pembatasan ketat) — BUKAN ranking
 * metode yang tetap meskipun kondisi berubah, dan BUKAN formula scoring
 * numerik IAMSAR. Aturan keselamatan wajib (vertical separation 150 m / 500
 * ft, §5.10.11) dievaluasi TERPISAH dan tidak pernah lewat skor.
 *
 *   - Visual Methods direkomendasikan bila visibilitas baik (input planner)
 *     dan tidak ada temuan keselamatan yang menghalangi.
 *   - Flow Methods direkomendasikan bila kondisi visual tidak mendukung
 *     pemisahan (moderate/belum diketahui dengan catatan) NAMUN pola adjacent
 *     selaras, waktu lengkap, dan tanpa konflik — pemisahan via alur.
 *   - Coordination Zones direkomendasikan bila pola/tidak ada pemisahan alur
 *     yang memenuhi syarat NAMUN ada True Shared Boundary dengan polygon zona
 *     valid (fleksibilitas operasi area berdekatan dengan syarat masuk).
 *   - No Fly Zones DAPAT direkomendasikan bila kondisi on-scene memang
 *     membutuhkan pembatasan ketat (visibilitas buruk / separation tidak
 *     dapat dipenuhi / konflik lintasan dengan pola tidak selaras) — tidak
 *     lagi otomatis pilihan terakhir; tetap membawa kewajiban penanganan
 *     area terpengaruh (Restricted/Unsearched + Search Disposition).
 *
 * Saat data tidak cukup untuk menentukan metode terbaik, TIDAK ada opsi yang
 * dipaksakan Recommended (semua Needs Data / Alternative). Satu rekomendasi
 * utama dipilih hanya bila bukti memadai; preferensi antar-kualifikasi
 * mengikuti kondisi di atas (terdokumentasi di kode, bukan angka IAMSAR).
 */
export function computeDeconflictionOptions(
  units: ReadonlyArray<IamsarMultiUnit>,
  input: Pick<IamsarDeconflictionInput, 'altitudeReference' | 'visibility' | 'acoAssigned'>,
  zoneWidthNm: number = IAMSAR_COORDINATION_ZONE_GUIDE_WIDTH_NM,
): IamsarDeconflictionResult {
  const aircraft = toAircraft(units);
  const plansById = new Map(units.filter((u) => u.type === 'fixed-wing-aircraft' || u.type === 'helicopter').map((u) => [u.id, u.plan] as const));
  const finalSnmById = new Map(units.filter((u) => u.type === 'fixed-wing-aircraft' || u.type === 'helicopter').map((u) => [u.id, u.finalSnm ?? null] as const));
  // Klasifikasi geometri penuh per pasangan (koreksi §3): adjacency kandidat
  // (true-shared / near-adjacent) + temuan non-adjacency (overlap dll).
  const pairGeometries = classifyAircraftPairGeometries(aircraft);
  const adjacentPairs = pairGeometries.pairs;
  const geometryFindings = pairGeometries.findings;
  const trueSharedPairs = adjacentPairs.filter((p) => p.relation === 'true-shared-boundary');
  const nearAdjacentPairs = adjacentPairs.filter((p) => p.relation === 'near-adjacent');
  const altitudeChecks = validateAircraftAltitudeSeparation(aircraft, input.altitudeReference, adjacentPairs);
  const required = aircraft.length >= 2;
  const requiredReason = required
    ? `${aircraft.length} aircraft beroperasi — deconfliction perlu ditinjau (IAMSAR §7.5.3).`
    : aircraft.length === 1
      ? 'Hanya satu aircraft — keberadaan vessel pendamping tidak otomatis mengaktifkan Aircraft Deconfliction (master prompt §2.2).'
      : 'Belum ada aircraft pada rencana.';
  const insufficientSeparation = altitudeChecks.some((c) => c.status === 'insufficient-separation');
  const missingAltitude = altitudeChecks.some((c) => c.status === 'missing-altitude');
  const missingReference = altitudeChecks.some((c) => c.status === 'missing-reference');
  const computedAt = new Date().toISOString();
  const sourceFingerprint = computeDeconflictionSourceFingerprint(aircraft, input, null);
  const geometryReady = aircraft.length > 0 && aircraft.every((a) => a.polygon !== null);
  // KOREKSI §3.3: kandidat zona HANYA dari True Shared Boundary. Near Adjacent
  // (jarak ≤ 0,5 NM, toleransi aplikasi) tidak menghasilkan polygon zona.
  const zoneCandidates = required && geometryReady && trueSharedPairs.length > 0
    ? trueSharedPairs.map((pair) => buildZonePolygonFromBoundary(pair, zoneWidthNm)).filter((z): z is IamsarZoneCandidateGeometry => z !== null)
    : [];
  const validZoneCandidates = zoneCandidates.filter((z) => z.polygonValid);
  const crossings = validZoneCandidates.length ? zoneCrossingPoints(validZoneCandidates, units) : [];
  const affectedIds = aircraft.map((a) => a.sruId);

  const baseAudit = (inputs: string[]): IamsarDeconflictionOption['audit'] => ({
    decisionInputs: inputs,
    scoringLabel: 'Rekomendasi algoritmik APLIKASI (bobot terdokumentasi di kode) — bukan formula IAMSAR; aturan keselamatan wajib dievaluasi terpisah.',
  });

  const options: IamsarDeconflictionOption[] = [];

  // ---- OPTION 1 — VISUAL METHODS (§7.5.4) ----
  {
    const reasons: string[] = [];
    const strengths: string[] = ['Tidak menambah struktur koordinasi tambahan — separation via alokasi area dan penglihatan langsung (IAMSAR §7.5.4).'];
    const limitations: string[] = ['Bergantung kondisi visual on-scene dan disiplin cockpit crew.'];
    const safetyFindings: string[] = [];
    let feasibility: IamsarDeconflictionStatus;
    if (!required) {
      feasibility = 'not-suitable';
      reasons.push('Deconfliction tidak diperlukan — hanya satu aircraft atau tidak ada aircraft.');
    } else if (input.visibility === null) {
      feasibility = 'needs-data';
      reasons.push('Kondisi visibilitas/cuaca belum tersedia — masukkan sebagai Conditional Input planner; sistem tidak mengasumsikan kondisi visual baik.');
    } else if (input.visibility === 'poor') {
      feasibility = 'not-suitable';
      reasons.push('Visibilitas dilaporkan buruk oleh planner — penghindaran visual tidak layak sebagai metode utama.');
    } else if (missingReference || missingAltitude) {
      feasibility = 'needs-data';
      reasons.push('Altitude/Common Altitude Reference belum lengkap — pemeriksaan §5.10.11 belum dapat dilakukan.');
    } else {
      feasibility = 'available';
      reasons.push(input.visibility === 'good' ? 'Visibilitas baik (input planner) — penghindaran visual layak dipertimbangkan.' : 'Visibilitas moderat (input planner) — penghindaran visual mungkin; pertimbangkan metode pendukung.');
      if (input.acoAssigned) strengths.push('ACO sudah ditunjuk — pengawasan visual antar-aircraft terkoordinasi.');
      else limitations.push('ACO belum ditunjuk — beberapa aircraft berdekatan perlu peninjauan penunjukan ACO.');
      if (insufficientSeparation) limitations.push('Vertical separation < 150 m pada aircraft adjacent tetap harus diperbaiki planner meskipun metode visual dipilih.');
    }
    const assignments: IamsarVisualAssignmentRow[] = aircraft.map((a) => ({
      sruId: a.sruId, callSign: a.callSign || a.sruId, subAreaId: a.subAreaId || 'Unassigned',
      polygonAvailable: a.polygon !== null, cspText: a.csp ? `${a.csp.lat.toFixed(5)}, ${a.csp.lng.toFixed(5)}` : 'Belum tersedia', altitudeM: a.altitudeM,
    }));
    const overlapChecks: string[] = [];
    for (let i = 0; i < aircraft.length; i++) for (let j = i + 1; j < aircraft.length; j++) {
      const a = aircraft[i], b = aircraft[j];
      if (!a.polygon || !b.polygon) continue;
      // KOREKSI §3: hanya overlap SIGNIFIKAN (sliver konstruksi geodesik bukan konflik).
      const overlap = significantOverlapAreaNm2(a.polygon, b.polygon);
      if (overlap > 0) overlapChecks.push(`Overlap ${overlap.toFixed(2)} NM² antara ${a.subAreaId} (${a.callSign || a.sruId}) dan ${b.subAreaId} (${b.callSign || b.sruId}) — konfirmasi kesengajaan/waktu pada planner review.`);
    }
    // B. Rekomendasi (kondisi aktual — IAMSAR §7.5.3: cuaca baik → visual).
    let recommendation: IamsarDeconflictionOption['recommendation'];
    const recommendationReasons: string[] = [];
    if (feasibility !== 'available') {
      recommendation = 'not-recommended';
      recommendationReasons.push(feasibility === 'needs-data'
        ? 'Kelayakan belum dapat dinilai (Needs Data) — tidak ada metode yang dipaksakan Recommended saat bukti tidak cukup.'
        : 'Kelayakan tidak terpenuhi (Not Suitable) untuk kondisi on-scene saat ini.');
    } else if (input.visibility === 'good' && !insufficientSeparation && overlapChecks.length === 0) {
      recommendation = 'recommended';
      recommendationReasons.push('DIREKOMENDASIKAN: visibilitas baik (input planner), vertical separation tervalidasi, dan tanpa konflik geometri — kondisi on-scene sesuai pemakaian Visual Methods pada IAMSAR §7.5.3.');
    } else {
      recommendation = 'alternative';
      recommendationReasons.push(overlapChecks.length > 0
        ? 'Ada konflik geometri sub-area (overlap) — selesaikan pembagian area sebelum metode ini menjadi pilihan utama.'
        : insufficientSeparation
          ? 'Vertical separation belum memenuhi §5.10.11 — metode visual tetap dapat mendukung namun bukan pilihan utama sebelum altitude disesuaikan.'
          : 'Visibilitas moderat — Visual Methods dapat mendukung; metode lain layak menjadi pilihan utama.');
    }
    // C. Safety findings.
    let safety: IamsarDeconflictionOption['safety'] = 'clear';
    if (insufficientSeparation) {
      safety = 'warning';
      safetyFindings.push('SAFETY §5.10.11: vertical separation < 150 m pada aircraft adjacent — wajib disesuaikan planner/ACO terlepas dari metode yang dipilih.');
    }
    for (const finding of overlapChecks) {
      safety = 'warning';
      safetyFindings.push(`GEOMETRY: ${finding}`);
    }
    options.push({
      method: 'visual', status: feasibility, feasibility, recommendation, recommendationReasons, safety, safetyFindings,
      reasons, strengths, limitations,
      affectedAircraftIds: affectedIds,
      config: { visual: { assignments, overlapChecks, altitudeChecks } },
      audit: baseAudit(['jumlah aircraft', 'visibilitas (input planner)', 'altitude assignment', 'Common Altitude Reference', 'overlap area', 'status ACO']),
    });
  }

  // ---- OPTION 2 — FLOW METHODS (§7.5.5) ----
  {
    const reasons: string[] = [];
    const strengths: string[] = ['Pemisahan via alur pergerakan: keselarasan pola, CSP, Direction of Creep, dan waktu (IAMSAR §7.5.5).', 'Tidak menambah zona pembatasan ruang udara.'];
    const limitations: string[] = ['Memerlukan keselarasan pola dan kedisiplinan waktu antar aircraft.'];
    const safetyFindings: string[] = [];
    let feasibility: IamsarDeconflictionStatus;
    if (!required) {
      feasibility = 'not-suitable';
      reasons.push('Deconfliction tidak diperlukan — hanya satu aircraft atau tidak ada aircraft.');
    } else {
      const missingCreep = aircraft.filter((a) => a.directionOfCreepDeg === null);
      const missingTime = aircraft.filter((a) => !a.commenceTime);
      if (adjacentPairs.length === 0) {
        feasibility = 'not-suitable';
        reasons.push('Tidak ada sub-area aircraft yang adjacent (true shared boundary maupun near-adjacent) — Flow Methods memerlukan area bersebelahan (IAMSAR §7.5.5).');
      } else if (missingCreep.length || missingTime.length) {
        feasibility = 'needs-data';
        if (missingCreep.length) reasons.push(`Direction of Creep belum tersedia untuk ${missingCreep.map((a) => a.callSign || a.sruId).join(', ')} — pola PS/CS wajib dipilih pada worksheet Search Pattern.`);
        if (missingTime.length) reasons.push(`Waktu mulai pencarian belum lengkap untuk ${missingTime.map((a) => a.callSign || a.sruId).join(', ')}.`);
      } else if (missingReference || missingAltitude) {
        feasibility = 'needs-data';
        reasons.push('Altitude/Common Altitude Reference belum lengkap — pemeriksaan §5.10.11 belum dapat dilakukan.');
      } else {
        const flow = buildFlowConfig(aircraft, plansById, finalSnmById, adjacentPairs);
        const adjacencyNotes = nearAdjacentPairs.length
          ? ` Adjacency mencakup ${nearAdjacentPairs.length} pasangan Near Adjacent (jarak ${nearAdjacentPairs.map((p) => p.gapNm?.toFixed(3) ?? '?').join(', ')} NM — toleransi kandidat aplikasi; periksa topologi area).`
          : '';
        if (flow.aligned && !flow.conflicts.length) {
          feasibility = 'available';
          reasons.push('Pola aircraft adjacent selaras dan waktu lengkap — Flow Methods layak dipilih.' + adjacencyNotes);
        } else if (flow.aligned) {
          feasibility = 'available';
          reasons.push('Pola selaras namun ada catatan konflik — tinjau daftar konflik sebelum memilih.' + adjacencyNotes);
        } else {
          feasibility = 'available';
          reasons.push('Pola aircraft adjacent belum selaras — usulan perbaikan disiapkan (before/after); tanpa persetujuan planner tidak ada data sumber yang diubah.' + adjacencyNotes);
        }
        if (insufficientSeparation) limitations.push('Flow Methods tidak menyelesaikan vertical separation < 150 m — altitude tetap harus disesuaikan planner.');
        if (!input.acoAssigned) limitations.push('ACO belum ditunjuk — Flow Methods dengan beberapa aircraft biasanya memerlukan ACO (IAMSAR §1.2.5).');
      }
    }
    const flowConfig = required && feasibility !== 'not-suitable'
      ? buildFlowConfig(aircraft, plansById, finalSnmById, adjacentPairs)
      : undefined;
    // B. Rekomendasi: Flow menjadi pilihan utama bila kondisi visual tidak
    // menjadi dasar pemisahan (moderate) NAMUN alur selarat tanpa konflik —
    // IAMSAR §7.5.3: Flow membantu pemisahan dalam kondisi sedikit lebih buruk.
    const flow = flowConfig;
    let recommendation: IamsarDeconflictionOption['recommendation'];
    const recommendationReasons: string[] = [];
    if (feasibility !== 'available') {
      recommendation = 'not-recommended';
      recommendationReasons.push(feasibility === 'needs-data'
        ? 'Kelayakan belum dapat dinilai (Needs Data) — tidak ada metode yang dipaksakan Recommended saat bukti tidak cukup.'
        : 'Kelayakan tidak terpenuhi (Not Suitable) untuk kondisi on-scene saat ini.');
    } else if (flow?.aligned && !flow.conflicts.length && !insufficientSeparation) {
      recommendation = 'recommended';
      recommendationReasons.push(input.visibility === 'good'
        ? 'DIREKOMENDASIKAN sebagai ALTERNATIF UTAMA bila pengawasan visual dinilai tidak memadai: pola adjacent selaras, waktu lengkap, tanpa konflik (IAMSAR §7.5.3 — Flow membantu pemisahan saat kondisi sedikit lebih buruk).'
        : 'DIREKOMENDASIKAN: pola adjacent selaras, waktu lengkap, tanpa konflik — pemisahan via alur sesuai kondisi on-scene (IAMSAR §7.5.5).');
    } else {
      recommendation = 'alternative';
      recommendationReasons.push(flow?.aligned
        ? flow.conflicts.length
          ? 'Ada catatan konflik lintasan/waktu — selesaikan sebelum Flow menjadi pilihan utama.'
          : 'Vertical separation belum memenuhi §5.10.11 — selesaikan altitude terlebih dahulu.'
        : 'CSP/Direction of Creep belum selaras — lihat usulan before/after; Flow belum menjadi pilihan utama.');
    }
    // C. Safety findings.
    let safety: IamsarDeconflictionOption['safety'] = 'clear';
    if (insufficientSeparation) {
      safety = 'warning';
      safetyFindings.push('SAFETY §5.10.11: vertical separation < 150 m pada aircraft adjacent — Flow tidak menyediakan vertical separation; altitude wajib disesuaikan planner/ACO.');
    }
    for (const conflict of flow?.conflicts ?? []) {
      safety = 'warning';
      safetyFindings.push(`CONFLICT: ${conflict}`);
    }
    options.push({
      method: 'flow', status: feasibility, feasibility, recommendation, recommendationReasons, safety, safetyFindings,
      reasons, strengths, limitations,
      affectedAircraftIds: affectedIds,
      config: { flow: flowConfig },
      audit: baseAudit(['CSP', 'Direction of Creep', 'ETA/waktu mulai', 'keselarasan orientasi', 'shared boundary', 'Track Spacing', 'konflik lintasan', 'status ACO']),
    });
  }

  // Hasil Flow Methods (opsi 2) — dipakai oleh penilaian rekomendasi zona & no-fly.
  const flowResult = options.find((o) => o.method === 'flow')?.config.flow ?? undefined;
  // ---- OPTION 3 — COORDINATION ZONES (§7.5.7–7.5.8) ----
  {
    const reasons: string[] = [];
    const strengths: string[] = ['Boundary pemisahan eksplisit dengan prosedur komunikasi masuk/keluar (IAMSAR §7.5.7–7.5.8).', 'Polygon di-generate otomatis dari shared boundary — planner tidak mengetik koordinat.'];
    const limitations: string[] = ['Menambah kewajiban koordinasi komunikasi saat melintasi zona.'];
    const safetyFindings: string[] = [];
    let feasibility: IamsarDeconflictionStatus;
    if (!required) {
      feasibility = 'not-suitable';
      reasons.push('Deconfliction tidak diperlukan — hanya satu aircraft atau tidak ada aircraft.');
    } else if (!geometryReady) {
      feasibility = 'needs-data';
      reasons.push('Geometri Search Sub-area belum tersedia — lengkapi pusat/dimensi pada worksheet Search Pattern.');
    } else if (adjacentPairs.length === 0) {
      feasibility = 'not-suitable';
      reasons.push('Tidak ada pasangan area yang adjacent — zona tidak dibuat palsu; periksa topologi area atau gunakan metode lain.');
    } else if (trueSharedPairs.length === 0) {
      // KOREKSI §3: hanya Near Adjacent — bukan shared boundary yang berimpit.
      feasibility = 'not-suitable';
      reasons.push(`Hanya ada pasangan Near Adjacent (jarak antarbatas ${nearAdjacentPairs.map((p) => p.gapNm?.toFixed(3) ?? '?').join(', ')} NM ≤ toleransi KANDIDAT APLIKASI 0,5 NM) — bukan True Shared Boundary. Coordination Zone TIDAK dihasilkan dari asumsi batas yang tidak berimpit; perbaiki pembagian sub-area pada worksheet sumber bila kedua area memang seharusnya berbatasan, atau gunakan metode lain.`);
    } else if (!validZoneCandidates.length) {
      feasibility = 'needs-data';
      reasons.push('Kandidat zona dihasilkan dari True Shared Boundary namun polygon belum valid: ' + zoneCandidates.flatMap((z) => z.polygonErrors).join('; '));
    } else {
      feasibility = 'available';
      reasons.push(`${validZoneCandidates.length} kandidat zona dihasilkan dari True Shared Boundary (lebar awal panduan ${zoneWidthNm} NM — zona memanjang ±${(zoneWidthNm / 2).toFixed(1)} NM ke tiap sisi; dapat diubah planner).`);
      if (crossings.length) strengths.push('Titik/segmen masuk dan keluar zona dapat ditentukan dari lintasan pola yang tersedia.');
      else limitations.push('Titik masuk/keluar zona belum dapat ditentukan dari lintasan saat ini.');
      if (insufficientSeparation) strengths.push('Coordination Zones dapat dikombinasikan dengan pengaturan altitude oleh planner untuk memenuhi §5.10.11.');
      if (!input.acoAssigned) limitations.push('ACO belum ditunjuk — koordinasi zona perlu peninjauan ACO (IAMSAR §1.2.5).');
    }
    // B. Rekomendasi: zona menjadi pilihan utama bila pemisahan alur/visual
    // tidak memenuhi syarat NAMUN geometri zona valid tersedia.
    let recommendation: IamsarDeconflictionOption['recommendation'];
    const recommendationReasons: string[] = [];
    if (feasibility !== 'available') {
      recommendation = 'not-recommended';
      recommendationReasons.push(feasibility === 'needs-data'
        ? 'Kelayakan belum dapat dinilai (Needs Data) — tidak ada metode yang dipaksakan Recommended saat bukti tidak cukup.'
        : 'Tidak ada geometri yang memungkinkan pembentukan zona yang valid (Not Suitable) — lihat alasan kelayakan.');
    } else if (insufficientSeparation || !flowResult?.aligned || (flowResult.conflicts.length ?? 0) > 0) {
      recommendation = 'recommended';
      recommendationReasons.push('DIREKOMENDASIKAN: True Shared Boundary tersedia untuk zona eksplisit sementara pemisahan via alur/visual belum memenuhi syarat — Coordination Zones memberi fleksibilitas operasi area berdekatan dengan syarat masuk (IAMSAR §7.5.3).');
    } else {
      recommendation = 'alternative';
      recommendationReasons.push('Flow/visual sudah menyediakan pemisahan yang memenuhi syarat — zona tetap tersedia sebagai alternatif dengan kewajiban koordinasi tambahan.');
    }
    // C. Safety findings.
    let safety: IamsarDeconflictionOption['safety'] = 'clear';
    if (insufficientSeparation) {
      safety = 'warning';
      safetyFindings.push('SAFETY §5.10.11: vertical separation < 150 m — zona tidak menggantikan pengaturan altitude oleh planner/ACO.');
    }
    for (const finding of geometryFindings) {
      if (finding.relation === 'overlapping-areas' || finding.relation === 'invalid-geometry') {
        safety = 'warning';
        safetyFindings.push(`GEOMETRY (${finding.relationLabel}): ${finding.detail}`);
      }
    }
    options.push({
      method: 'coordination-zones', status: feasibility, feasibility, recommendation, recommendationReasons, safety, safetyFindings,
      reasons, strengths, limitations,
      affectedAircraftIds: affectedIds,
      config: {
        coordinationZones: {
          widthNm: zoneWidthNm,
          widthInterpretation: `widthNm = lebar TOTAL strip zona; boundary shared di tengah strip (±${(zoneWidthNm / 2).toFixed(1)} NM ke tiap sub-area). Panduan IAMSAR 2 NM — bukan ukuran wajib.`,
          candidates: zoneCandidates,
          crossings,
          communicationTemplate: {
            entry: 'SRU melapor ke OSC/ACO sebelum memasuki zona: identitas, posisi, waktu masuk, dan konfirmasi zona bebas dari SRU lain.',
            inZone: 'Selama di dalam zona: jaga pemantauan radio dan kecepatan sesuai instruksi OSC/ACO.',
            exit: 'SRU melapor saat keluar zona: waktu keluar dan konfirmasi jalur bebas.',
          },
        },
      },
      audit: baseAudit(['True Shared Boundary (segmen berimpit)', 'lebar zona pilihan planner', 'validitas polygon', 'lintasan pola', 'status ACO']),
    });
  }

  // ---- OPTION 4 — NO FLY ZONES (§7.5.9) ----
  {
    const reasons: string[] = [];
    const strengths: string[] = ['Pembatasan paling ketat — aircraft dilarang melintasi zona selama pencarian adjacent berlangsung (IAMSAR §7.5.9).'];
    const limitations: string[] = ['Zona aktif menghasilkan area Restricted/Unsearched — wajib ditangani dalam Search Action Plan.', 'Perlu koordinasi SMC, OSC, dan ACO serta tercatat pada Search Action Plan.'];
    const safetyFindings: string[] = [];
    let feasibility: IamsarDeconflictionStatus;
    if (!required) {
      feasibility = 'not-suitable';
      reasons.push('Deconfliction tidak diperlukan — hanya satu aircraft atau tidak ada aircraft.');
    } else if (!geometryReady) {
      feasibility = 'needs-data';
      reasons.push('Geometri Search Sub-area belum tersedia — kandidat zona tidak dikarang tanpa geometri.');
    } else if (adjacentPairs.length === 0) {
      feasibility = 'not-suitable';
      reasons.push('Tidak ada pasangan area yang adjacent — No Fly Zone pada boundary antar area tidak dapat dibentuk dari geometri saat ini.');
    } else if (trueSharedPairs.length === 0) {
      // KOREKSI §3: hanya Near Adjacent — zona tidak dibentuk dari batas palsu.
      feasibility = 'not-suitable';
      reasons.push(`Hanya ada pasangan Near Adjacent (jarak ${nearAdjacentPairs.map((p) => p.gapNm?.toFixed(3) ?? '?').join(', ')} NM — toleransi kandidat aplikasi, bukan IAMSAR) — No Fly Zone pada boundary tidak dibentuk dari geometri yang tidak berimpit.`);
    } else if (!validZoneCandidates.length) {
      feasibility = 'needs-data';
      reasons.push('Kandidat zona belum valid: ' + zoneCandidates.flatMap((z) => z.polygonErrors).join('; '));
    } else {
      feasibility = 'available';
      reasons.push(`${validZoneCandidates.length} kandidat No Fly Zone disiapkan dari True Shared Boundary (dimensi serupa Coordination Zones; ukuran bukan angka wajib).`);
      limitations.push('Planner wajib meninjau lokasi dan ukuran zona sebelum dikonfirmasi.');
    }
    const crossingWarnings: string[] = [];
    const unhandledArea: IamsarNoFlyConfig['unhandledArea'] = [];
    for (const zone of validZoneCandidates) {
      for (const unit of units) {
        if (unit.id !== zone.sruAId && unit.id !== zone.sruBId) continue;
        const polygon = planAreaPolygon(unit.plan);
        if (!polygon) continue;
        const overlap = convexOverlapAreaNm2(polygon, zone.polygon);
        if (overlap > 1e-8) {
          const spacing = resolveEffectiveTrackSpacing(unit.plan, unit.finalSnm ?? null);
          const geometry = computeAssetPatternGeometry(unit.plan, spacing.sNm);
          const legs = geometry.result?.segments ?? [];
          const crosses = legs.some((s) => segmentPolygonCrossings(s.from, s.to, zone.polygon).length > 0 || pointInIamsarPolygon(s.from, zone.polygon));
          if (crosses) crossingWarnings.push(`Search Pattern SRU ${unit.id} (${unit.plan.callSign || unit.name}) melintasi kandidat zona ${zone.id} — zona Active/No Flight Allowed akan memotong pola; sesuaikan pola atau waktu dengan planner.`);
          unhandledArea.push({ zoneId: zone.id, subAreaId: unit.plan.subAreaId, overlapNm2: overlap, sruIds: [unit.id] });
        }
      }
    }
    // B. Rekomendasi (koreksi §5.4): No Fly Zones TIDAK lagi otomatis pilihan
    // terakhir. Direkomendasikan bila kondisi on-scene membutuhkan pembatasan
    // ketat: visibilitas buruk, vertical separation tidak dapat dipenuhi dan
    // alur tidak selarat, atau konflik lintasan dengan pola tidak selarat.
    const strictRestrictionNeeded = input.visibility === 'poor'
      || (insufficientSeparation && !(flowResult?.aligned ?? false))
      || (crossingWarnings.length > 0 && !(flowResult?.aligned ?? false));
    let recommendation: IamsarDeconflictionOption['recommendation'];
    const recommendationReasons: string[] = [];
    if (feasibility !== 'available') {
      recommendation = 'not-recommended';
      recommendationReasons.push(feasibility === 'needs-data'
        ? 'Kelayakan belum dapat dinilai (Needs Data) — tidak ada metode yang dipaksakan Recommended saat bukti tidak cukup.'
        : 'Tidak ada geometri yang memungkinkan pembentukan zona yang valid (Not Suitable) — lihat alasan kelayakan.');
    } else if (strictRestrictionNeeded) {
      recommendation = 'recommended';
      recommendationReasons.push('DIREKOMENDASIKAN: kondisi on-scene membutuhkan pembatasan ketat — ' + (input.visibility === 'poor'
        ? 'visibilitas buruk (input planner); '
        : '') + (insufficientSeparation && !(flowResult?.aligned ?? false) ? 'vertical separation belum memenuhi §5.10.11 dan alur tidak selarat; ' : '') + (crossingWarnings.length > 0 ? 'ada konflik lintasan pola dengan zona; ' : '') + 'No Fly Zones menyediakan pembatasan akses eksplisit (IAMSAR §7.5.3).');
    } else {
      // Koreksi §5.4: bukan 'Not Recommended' hanya karena restriktif.
      recommendation = 'alternative';
      recommendationReasons.push('Kondisi on-scene saat ini belum menuntut pembatasan ketat — No Fly Zones bukan Not Recommended hanya karena sifatnya restriktif: metode ini tetap tersedia sebagai alternatif yang lebih restriktif, dan pilihan akhir tetap pada planner.');
    }
    // C. Safety findings — kewajiban penanganan area terpengaruh.
    let safety: IamsarDeconflictionOption['safety'];
    if (crossingWarnings.length > 0) {
      safety = 'critical-review';
      crossingWarnings.forEach((w) => safetyFindings.push(`REQUIRES REVIEW: ${w}`));
      safetyFindings.push('Area No Fly Zone tetap harus punya rencana penanganan: status zona dipantau (Active / Released for Search / Search Completed), area terpengaruh ditandai Restricted/Unsearched, dan planner menentukan kapan zona dilepaskan untuk pencarian.');
    } else if (unhandledArea.length > 0) {
      safety = 'warning';
      safetyFindings.push('WARNING: zona menutup sebagian assigned area — area terpengaruh tetap memerlukan Search Disposition dan tidak dihitung sebagai searched sampai ditangani.');
    } else {
      safety = 'clear';
      safetyFindings.push('Kandidat zona tidak memotong assigned area — tetap kelola jendela aktif dan prosedur pelepasan zona.');
    }
    options.push({
      method: 'no-fly-zones', status: feasibility, feasibility, recommendation, recommendationReasons, safety, safetyFindings,
      reasons, strengths, limitations,
      affectedAircraftIds: affectedIds,
      config: {
        noFlyZones: {
          candidates: validZoneCandidates,
          crossingWarnings,
          unhandledArea,
          reminder: 'No Fly Zone aktif = area Restricted/Unsearched: koordinasikan dengan SMC, OSC, dan ACO; tandai Search Disposition dan pastikan area tetap ditangani dalam Search Action Plan. Status zona dipantau sampai penanganan selesai (Active / Released for Search / Search Completed).',
          statuses: ['Active / No Flight Allowed', 'Released for Search', 'Search Completed'],
        },
      },
      audit: baseAudit(['True Shared Boundary', 'geometri sub-area', 'potongan lintasan pola', 'area belum ditangani', 'kebutuhan pembatasan ketat (visibilitas/separation/konflik)']),
    });
  }

  // ---- Rekomendasi utama (koreksi §5.2–§5.4) ----
  // Rekomendasi per opsi SUDAH dihitung berbasis kondisi aktual di atas.
  // Bila lebih dari satu opsi berkualifikasi Recommended, pilih SATU metode
  // utama mengikuti kondisi on-scene (urutan panduan IAMSAR §7.5.3,
  // terdokumentasi sebagai preferensi aplikasi — bukan formula):
  // pembatasan ketat dibutuhkan → No Fly Zones; cuaca baik → Visual;
  // kondisi sedikit lebih buruk → Flow; sisanya → Coordination Zones.
  // Bila TIDAK ada yang berkualifikasi (data kurang), tidak ada yang
  // dipaksakan Recommended.
  const byMethod = Object.fromEntries(options.map((o) => [o.method, o])) as Record<IamsarDeconflictionMethod, IamsarDeconflictionOption>;
  const pickOrder: IamsarDeconflictionMethod[] = ['no-fly-zones', 'visual', 'flow', 'coordination-zones'];
  const primary = pickOrder.find((method) => byMethod[method].recommendation === 'recommended');
  if (primary) {
    for (const option of options) {
      if (option.method === primary || option.recommendation !== 'recommended') continue;
      option.recommendation = 'alternative';
      option.recommendationReasons.unshift('Kualifikasi terpenuhi namun bukan rekomendasi utama: kondisi on-scene saat ini lebih sesuai metode lain (pilihan akhir tetap pada planner).');
    }
    byMethod[primary].recommendationReasons.unshift('REKOMENDASI UTAMA aplikasi berdasarkan kondisi on-scene (IAMSAR §7.5.3 panduan kondisi, bukan formula).');
  }
  // Status kompatibilitas = turunan: 'recommended' bila rekomendasi utama,
  // selain itu mengikuti feasibility (UI/test lama tetap berfungsi).
  for (const option of options) {
    option.status = option.recommendation === 'recommended' ? 'recommended' : option.feasibility;
  }

  return {
    required, requiredReason,
    aircraftCount: aircraft.length,
    adjacentPairs, geometryFindings, altitudeChecks, options,
    computedAt, sourceFingerprint,
  };
}

/** Teks ringkas satu opsi untuk kartu UI (nama + status + alasan utama). */
export function summarizeDeconflictionOption(option: IamsarDeconflictionOption): string {
  const label = IAMSAR_DECONFLICTION_METHOD_LABELS[option.method];
  return `${label} — ${IAMSAR_DECONFLICTION_STATUS_LABELS[option.status]}: ${option.reasons[0] ?? ''}`;
}

/** Bangun usulan rute tengah Surface Support / Evacuation (desain aplikasi, bukan formula IAMSAR). */
export function proposeSurfaceSupportCenterlineRoute(
  unit: IamsarMultiUnit,
  overallPolygon: ReadonlyArray<LatLng> | null,
): { points: LatLng[]; basis: string } | null {
  const plan = unit.plan;
  if (!plan.center || !(plan.lengthNm > 0) || !(plan.widthNm > 0)) return null;
  const polygon = overallPolygon ?? planAreaPolygon(plan);
  if (!polygon || polygon.length < 3) return null;
  // Usulan aplikasi: jalur tengah area pencarian sepanjang major axis plan.
  const half = plan.lengthNm / 2;
  const start = upsDirect(plan.center, (plan.orientationDeg + 180) % 360, half);
  const end = upsDirect(plan.center, plan.orientationDeg, half);
  // KOREKSI TERARAH §4.2: containment dinilai dari VALIDASI LINESTRING PENUH
  // (seluruh segmen + titik ujung diuji terhadap polygon pada frame AEQD) —
  // BUKAN dari titik tengah rute. Rute on-scene-support wajib berada di dalam
  // area referensi; potongan keluar dilaporkan eksplisit.
  const validation = validateIamsarRoute([start, end], 'on-scene-support', [
    { id: 'reference', label: 'area referensi', polygon },
  ]);
  const basis = validation.status === 'valid'
    ? 'Usulan aplikasi: rute tengah sepanjang major axis assigned area — seluruh segmen tervalidasi di dalam area referensi (LineString penuh, bukan midpoint). Bukan formula IAMSAR — keselamatan navigasi, posisi SRU lain, batas area, dan rencana evakuasi tetap ditinjau planner.'
    : validation.status === 'not-evaluated'
      ? 'Usulan rute tengah major axis — area referensi belum tersedia sehingga containment belum dapat dievaluasi (Not Evaluated). Planner wajib meninjau pada peta sebelum dikonfirmasi.'
      : `Usulan rute tengah major axis — validasi LineString penuh menemukan ${validation.outsidePortions.length} potongan keluar area (total ${validation.outsideLengthNm.toFixed(3)} NM): ${validation.outsidePortions.map((p) => `${p.from.lat.toFixed(4)},${p.from.lng.toFixed(4)} → ${p.to.lat.toFixed(4)},${p.to.lng.toFixed(4)} (${p.lengthNm.toFixed(3)} NM)`).join('; ')}. Planner wajib meninjau dan mengedit pada peta sebelum dikonfirmasi.`;
  return { points: [start, end], basis };
}
