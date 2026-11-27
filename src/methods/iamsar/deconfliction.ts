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
  assetSearchAreaPolygon,
  convexOverlapAreaNm2,
  pointInIamsarPolygon,
  sharedBoundaryLengthNm,
  validateIamsarPolygon,
  type IamsarMultiUnit,
} from './multiUnit';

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
  detection: 'exact-edge' | 'collinear-candidate';
  /** Garis boundary yang dipakai [start, end] — hasil deteksi, tanpa snap. */
  boundaryLine: [LatLng, LatLng];
  boundaryLengthNm: number;
  /** Hanya untuk collinear-candidate: ukuran keterpisahan endpoint (NM). */
  endpointSeparationNm: number | null;
  overlapLengthNm: number;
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

/** Deteksi pasangan sub-area aircraft yang adjacent (exact atau kandidat kolinear). */
export function detectAdjacentAircraftPairs(aircraft: ReadonlyArray<IamsarDeconflictionAircraft>): IamsarAdjacentPair[] {
  const pairs: IamsarAdjacentPair[] = [];
  for (let i = 0; i < aircraft.length; i++) {
    for (let j = i + 1; j < aircraft.length; j++) {
      const a = aircraft[i];
      const b = aircraft[j];
      if (!a.polygon || !b.polygon) continue;
      const exactEdge = findExactSharedEdge(a.polygon, b.polygon);
      if (exactEdge && sharedBoundaryLengthNm(a.polygon, b.polygon) > 0) {
        pairs.push({
          sruAId: a.sruId, sruBId: b.sruId, subAreaAId: a.subAreaId, subAreaBId: b.subAreaId,
          detection: 'exact-edge',
          boundaryLine: exactEdge,
          boundaryLengthNm: distanceNm(exactEdge[0], exactEdge[1]),
          endpointSeparationNm: null,
          overlapLengthNm: distanceNm(exactEdge[0], exactEdge[1]),
        });
        continue;
      }
      const candidates = findManualSharedBoundaryCandidates(a.polygon, b.polygon, APPLICATION_ADJACENCY_DETECTION_NM);
      const best = candidates[0];
      if (best && best.collinearWithinDetectionNm) {
        const mid = collinearMidline(best.edgeA, best.edgeB);
        if (mid) {
          pairs.push({
            sruAId: a.sruId, sruBId: b.sruId, subAreaAId: a.subAreaId, subAreaBId: b.subAreaId,
            detection: 'collinear-candidate',
            boundaryLine: mid.line,
            boundaryLengthNm: distanceNm(mid.line[0], mid.line[1]),
            endpointSeparationNm: best.endpointSeparationNm,
            overlapLengthNm: mid.overlapNm,
          });
        }
      }
    }
  }
  return pairs;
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
 */
export function buildZonePolygonFromBoundary(pair: IamsarAdjacentPair, widthNm: number): IamsarZoneCandidateGeometry | null {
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
  status: IamsarDeconflictionStatus;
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
 * Prioritas rekomendasi algoritmik APLIKASI (terdokumentasi, bukan formula
 * IAMSAR; aturan keselamatan wajib tidak pernah lewat skor):
 *   1. Flow Methods Recommended bila aircraft adjacent selaras + waktu lengkap
 *      + tanpa konflik (pemisahan paling sederhana saat data lengkap).
 *   2. Coordination Zones Recommended bila Flow tidak memenuhi syarat namun
 *      shared boundary terdeteksi dan polygon zona valid.
 *   3. Visual Methods Recommended hanya bila visibilitas diketahui baik
 *      (data visibilitas HANYA dari input planner — tidak pernah diasumsikan).
 *   4. No Fly Zones direkomendasikan hanya sebagai pilihan terakhir bila
 *      metode lain tidak memenuhi syarat (metode paling restriktif).
 * Data kurang → Needs Data; syarat struktural tidak terpenuhi → Not Suitable.
 */
export function computeDeconflictionOptions(
  units: ReadonlyArray<IamsarMultiUnit>,
  input: Pick<IamsarDeconflictionInput, 'altitudeReference' | 'visibility' | 'acoAssigned'>,
  zoneWidthNm: number = IAMSAR_COORDINATION_ZONE_GUIDE_WIDTH_NM,
): IamsarDeconflictionResult {
  const aircraft = toAircraft(units);
  const plansById = new Map(units.filter((u) => u.type === 'fixed-wing-aircraft' || u.type === 'helicopter').map((u) => [u.id, u.plan] as const));
  const finalSnmById = new Map(units.filter((u) => u.type === 'fixed-wing-aircraft' || u.type === 'helicopter').map((u) => [u.id, u.finalSnm ?? null] as const));
  const adjacentPairs = detectAdjacentAircraftPairs(aircraft);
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
  const zoneCandidates = required && geometryReady && adjacentPairs.length > 0
    ? adjacentPairs.map((pair) => buildZonePolygonFromBoundary(pair, zoneWidthNm)).filter((z): z is IamsarZoneCandidateGeometry => z !== null)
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
    let status: IamsarDeconflictionStatus;
    if (!required) {
      status = 'not-suitable';
      reasons.push('Deconfliction tidak diperlukan — hanya satu aircraft atau tidak ada aircraft.');
    } else if (input.visibility === null) {
      status = 'needs-data';
      reasons.push('Kondisi visibilitas/cuaca belum tersedia — masukkan sebagai Conditional Input planner; sistem tidak mengasumsikan kondisi visual baik.');
    } else if (input.visibility === 'poor') {
      status = 'not-suitable';
      reasons.push('Visibilitas dilaporkan buruk oleh planner — penghindaran visual tidak layak sebagai metode utama.');
    } else if (missingReference || missingAltitude) {
      status = 'needs-data';
      reasons.push('Altitude/Common Altitude Reference belum lengkap — pemeriksaan §5.10.11 belum dapat dilakukan.');
    } else {
      status = 'available';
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
      const overlap = convexOverlapAreaNm2(a.polygon, b.polygon);
      if (overlap > 1e-8) overlapChecks.push(`Overlap ${overlap.toFixed(2)} NM² antara ${a.subAreaId} (${a.callSign || a.sruId}) dan ${b.subAreaId} (${b.callSign || b.sruId}) — konfirmasi kesengajaan/waktu pada planner review.`);
    }
    options.push({
      method: 'visual', status, reasons, strengths, limitations,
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
    let status: IamsarDeconflictionStatus;
    if (!required) {
      status = 'not-suitable';
      reasons.push('Deconfliction tidak diperlukan — hanya satu aircraft atau tidak ada aircraft.');
    } else {
      const missingCreep = aircraft.filter((a) => a.directionOfCreepDeg === null);
      const missingTime = aircraft.filter((a) => !a.commenceTime);
      if (adjacentPairs.length === 0) {
        status = 'not-suitable';
        reasons.push('Tidak ada sub-area aircraft yang adjacent — Flow Methods memerlukan area bersebelahan (IAMSAR §7.5.5).');
      } else if (missingCreep.length || missingTime.length) {
        status = 'needs-data';
        if (missingCreep.length) reasons.push(`Direction of Creep belum tersedia untuk ${missingCreep.map((a) => a.callSign || a.sruId).join(', ')} — pola PS/CS wajib dipilih pada worksheet Search Pattern.`);
        if (missingTime.length) reasons.push(`Waktu mulai pencarian belum lengkap untuk ${missingTime.map((a) => a.callSign || a.sruId).join(', ')}.`);
      } else if (missingReference || missingAltitude) {
        status = 'needs-data';
        reasons.push('Altitude/Common Altitude Reference belum lengkap — pemeriksaan §5.10.11 belum dapat dilakukan.');
      } else {
        const flow = buildFlowConfig(aircraft, plansById, finalSnmById, adjacentPairs);
        if (flow.aligned && !flow.conflicts.length) {
          status = 'available';
          reasons.push('Pola aircraft adjacent selaras dan waktu lengkap — Flow Methods layak dipilih.');
        } else if (flow.aligned) {
          status = 'available';
          reasons.push('Pola selaras namun ada catatan konflik — tinjau daftar konflik sebelum memilih.');
        } else {
          status = 'available';
          reasons.push('Pola aircraft adjacent belum selaras — usulan perbaikan disiapkan (before/after); tanpa persetujuan planner tidak ada data sumber yang diubah.');
        }
        if (insufficientSeparation) limitations.push('Flow Methods tidak menyelesaikan vertical separation < 150 m — altitude tetap harus disesuaikan planner.');
        if (!input.acoAssigned) limitations.push('ACO belum ditunjuk — Flow Methods dengan beberapa aircraft biasanya memerlukan ACO (IAMSAR §1.2.5).');
      }
    }
    const flowConfig = required && status !== 'not-suitable'
      ? buildFlowConfig(aircraft, plansById, finalSnmById, adjacentPairs)
      : undefined;
    options.push({
      method: 'flow', status, reasons, strengths, limitations,
      affectedAircraftIds: affectedIds,
      config: { flow: flowConfig },
      audit: baseAudit(['CSP', 'Direction of Creep', 'ETA/waktu mulai', 'keselarasan orientasi', 'shared boundary', 'Track Spacing', 'konflik lintasan', 'status ACO']),
    });
  }

  // ---- OPTION 3 — COORDINATION ZONES (§7.5.7–7.5.8) ----
  {
    const reasons: string[] = [];
    const strengths: string[] = ['Boundary pemisahan eksplisit dengan prosedur komunikasi masuk/keluar (IAMSAR §7.5.7–7.5.8).', 'Polygon di-generate otomatis dari shared boundary — planner tidak mengetik koordinat.'];
    const limitations: string[] = ['Menambah kewajiban koordinasi komunikasi saat melintasi zona.'];
    let status: IamsarDeconflictionStatus;
    if (!required) {
      status = 'not-suitable';
      reasons.push('Deconfliction tidak diperlukan — hanya satu aircraft atau tidak ada aircraft.');
    } else if (!geometryReady) {
      status = 'needs-data';
      reasons.push('Geometri Search Sub-area belum tersedia — lengkapi pusat/dimensi pada worksheet Search Pattern.');
    } else if (adjacentPairs.length === 0) {
      status = 'not-suitable';
      reasons.push('Shared boundary tidak ditemukan antar sub-area aircraft — zona tidak dibuat palsu; periksa topologi area atau gunakan metode lain.');
    } else if (!validZoneCandidates.length) {
      status = 'needs-data';
      reasons.push('Kandidat zona dihasilkan namun polygon belum valid: ' + zoneCandidates.flatMap((z) => z.polygonErrors).join('; '));
    } else {
      status = 'available';
      reasons.push(`${validZoneCandidates.length} kandidat zona dihasilkan dari shared boundary (lebar awal panduan ${zoneWidthNm} NM, dapat diubah planner).`);
      if (crossings.length) strengths.push('Titik/segmen masuk dan keluar zona dapat ditentukan dari lintasan pola yang tersedia.');
      else limitations.push('Titik masuk/keluar zona belum dapat ditentukan dari lintasan saat ini.');
      if (insufficientSeparation) strengths.push('Coordination Zones dapat dikombinasikan dengan pengaturan altitude oleh planner untuk memenuhi §5.10.11.');
      if (!input.acoAssigned) limitations.push('ACO belum ditunjuk — koordinasi zona perlu peninjauan ACO (IAMSAR §1.2.5).');
    }
    options.push({
      method: 'coordination-zones', status, reasons, strengths, limitations,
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
      audit: baseAudit(['shared boundary (exact/collinear-candidate)', 'lebar zona pilihan planner', 'validitas polygon', 'lintasan pola', 'status ACO']),
    });
  }

  // ---- OPTION 4 — NO FLY ZONES (§7.5.9) ----
  {
    const reasons: string[] = [];
    const strengths: string[] = ['Pembatasan paling ketat — aircraft dilarang melintasi zona selama pencarian adjacent berlangsung (IAMSAR §7.5.9).'];
    const limitations: string[] = ['Zona aktif menghasilkan area Restricted/Unsearched — wajib ditangani dalam Search Action Plan.', 'Perlu koordinasi SMC, OSC, dan ACO serta tercatat pada Search Action Plan.'];
    let status: IamsarDeconflictionStatus;
    if (!required) {
      status = 'not-suitable';
      reasons.push('Deconfliction tidak diperlukan — hanya satu aircraft atau tidak ada aircraft.');
    } else if (!geometryReady) {
      status = 'needs-data';
      reasons.push('Geometri Search Sub-area belum tersedia — kandidat zona tidak dikarang tanpa geometri.');
    } else if (adjacentPairs.length === 0) {
      status = 'not-suitable';
      reasons.push('Shared boundary tidak ditemukan — No Fly Zone pada boundary antar area tidak dapat dibentuk dari geometri saat ini.');
    } else if (!validZoneCandidates.length) {
      status = 'needs-data';
      reasons.push('Kandidat zona belum valid: ' + zoneCandidates.flatMap((z) => z.polygonErrors).join('; '));
    } else {
      status = 'available';
      reasons.push(`${validZoneCandidates.length} kandidat No Fly Zone disiapkan dari geometri boundary (dimensi serupa Coordination Zones; ukuran bukan angka wajib).`);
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
    options.push({
      method: 'no-fly-zones', status, reasons, strengths, limitations,
      affectedAircraftIds: affectedIds,
      config: {
        noFlyZones: {
          candidates: validZoneCandidates,
          crossingWarnings,
          unhandledArea,
          reminder: 'No Fly Zone aktif = area Restricted/Unsearched: koordinasikan dengan SMC, OSC, dan ACO; tandai Search Disposition dan pastikan area tetap ditangani dalam Search Action Plan.',
          statuses: ['Active / No Flight Allowed', 'Released for Search', 'Search Completed'],
        },
      },
      audit: baseAudit(['shared boundary', 'geometri sub-area', 'potongan lintasan pola', 'area belum ditangani']),
    });
  }

  // ---- Pemilihan rekomendasi (algoritmik aplikasi, terdokumentasi) ----
  const byMethod = Object.fromEntries(options.map((o) => [o.method, o])) as Record<IamsarDeconflictionMethod, IamsarDeconflictionOption>;
  const flow = byMethod['flow'];
  const zones = byMethod['coordination-zones'];
  const visual = byMethod['visual'];
  const noFly = byMethod['no-fly-zones'];
  const demote = (option: IamsarDeconflictionOption | undefined) => {
    if (option?.status === 'recommended') option.status = 'available';
  };
  if (required) {
    let recommended: IamsarDeconflictionMethod | null = null;
    if (flow.status === 'available' && flow.config.flow?.aligned && !flow.config.flow.conflicts.length) recommended = 'flow';
    else if (zones.status === 'available') recommended = 'coordination-zones';
    else if (visual.status === 'available') recommended = 'visual';
    else if (noFly.status === 'available') recommended = 'no-fly-zones';
  if (recommended) {
    byMethod[recommended].status = 'recommended';
    byMethod[recommended].reasons.unshift('DIREKOMENDASIKAN aplikasi: ' + (recommended === 'flow'
      ? 'pola adjacent selaras dengan waktu lengkap dan tanpa konflik — separation paling sederhana tanpa zona tambahan.'
      : recommended === 'coordination-zones'
        ? insufficientSeparation || (flow.config.flow && flow.config.flow.aligned === false)
          ? 'shared boundary tersedia untuk zona eksplisit sementara Flow/altitude belum memenuhi syarat.'
          : 'shared boundary tersedia dan polygon zona valid.'
        : recommended === 'visual'
          ? 'visibilitas baik (input planner) dan altitude tervalidasi.'
          : 'metode lain belum memenuhi syarat; No Fly Zone tetap wajib review planner.'));
    // Satu metode utama saja — opsi lain tetap Available (tidak digabung diam-diam).
    for (const option of options) {
      if (option.method === recommended) continue;
      demote(option);
    }
  }
  }

  return {
    required, requiredReason,
    aircraftCount: aircraft.length,
    adjacentPairs, altitudeChecks, options,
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
  // Containment dinilai dari titik TENGAH rute — ujung rute memang berada di
  // tepi area (ray-casting titik tepi tidak reliable).
  const inside = pointInIamsarPolygon(plan.center, polygon);
  return {
    points: [start, end],
    basis: inside
      ? 'Usulan aplikasi: rute tengah sepanjang major axis assigned area. Bukan formula IAMSAR — keselamatan navigasi, posisi SRU lain, batas area, dan rencana evakuasi tetap ditinjau planner.'
      : 'Usulan rute keluar dari area referensi — planner wajib meninjau dan mengedit pada peta sebelum dikonfirmasi.',
  };
}
