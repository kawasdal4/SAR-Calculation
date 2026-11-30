/**
 * VALIDASI ROUTE KAPAL PENDUKUNG EVAKUASI — LineString penuh, bukan midpoint.
 *
 * Koreksi terarah (master prompt §4): validasi lama menilai containment dari
 * TITIK TENGAH rute (karena ujung rute memang berada di tepi area). Titik
 * tengah di dalam polygon TIDAK menjamin seluruh jalur berada di area yang
 * diizinkan. Modul ini memvalidasi SELURUH polyline:
 *   - setiap segmen (dipotong pada persilangan batas polygon),
 *   - titik awal, titik akhir, titik belok,
 *   - panjang segmen yang berada di luar area + lokasi potongan masuk/keluar,
 *   - area referensi yang dilanggar.
 *
 * GEOMETRI: frame lokal Azimuthal Equidistant (geodesic-polar, satuan NM) per
 * area referensi — jarak tidak pernah dihitung langsung dari derajat lat/lng.
 *
 * JENIS RUTE (master prompt §4.3) — tidak semua rute wajib di dalam Search Area:
 *   - transit          : pangkalan ⇄ lokasi operasi. TIDAK wajib di dalam
 *     Search Area; divalidasi geometrinya (koordinat valid, segmen lengkap);
 *     persilangan area dilaporkan sebagai informasi.
 *   - on-scene-support : tugas pendukung di lokasi pencarian. WAJIB diperiksa
 *     terhadap Overall Search Area / area operasi / corridor planner.
 *   - evacuation       : menuju/meninggalkan titik pickup survivor. Divalidasi
 *     terhadap area referensi; endpoint di luar area dilaporkan EKSPLISIT
 *     sebagai endpoint-exception (bagian evakuasi/transit yang direncanakan) —
 *     bukan alasan seluruh rute lolos diam-diam.
 *
 * STATUS (master prompt §4.4): valid | needs-planner-review |
 * invalid-geometry | not-evaluated.
 *
 * BATASAN KESSELAMATAN (master prompt §4.5): validasi geometri HANYA membuktikan
 * hubungan rute dengan batas area yang dimasukkan ke sistem — BUKAN keselamatan
 * navigasi (kedalaman, karang, alur, rintangan, cuaca). Rute dari major axis
 * tetap Suggested Route.
 */

import type { LatLng } from '@/lib/sar/geo';
import { localMetricFrame } from '@/lib/sar/geodesic';
import { IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM } from './searchAreaTopology';

export type IamsarRouteKind = 'transit' | 'on-scene-support' | 'evacuation';

export const IAMSAR_ROUTE_KIND_LABELS: Record<IamsarRouteKind, string> = {
  transit: 'Transit Route (pangkalan ⇄ lokasi operasi)',
  'on-scene-support': 'On-Scene Support Route (dukungan di lokasi pencarian)',
  evacuation: 'Evacuation Route (menuju/dari titik pickup)',
};

export type IamsarRouteValidationStatus =
  | 'valid'
  | 'needs-planner-review'
  | 'invalid-geometry'
  | 'not-evaluated';

export const IAMSAR_ROUTE_STATUS_LABELS: Record<IamsarRouteValidationStatus, string> = {
  valid: 'Valid',
  'needs-planner-review': 'Needs Planner Review',
  'invalid-geometry': 'Invalid Geometry',
  'not-evaluated': 'Not Evaluated',
};

export interface IamsarRouteReferenceArea {
  id: string;
  label: string;
  /** Polygon area referensi; null = sumber belum tersedia. */
  polygon: ReadonlyArray<LatLng> | null;
}

/** Potongan rute yang berada di luar area referensi. */
export interface IamsarRouteOutsidePortion {
  areaId: string;
  areaLabel: string;
  /** Potongan keluar (dalam koordinat WGS-84). */
  from: LatLng;
  to: LatLng;
  /** Panjang potongan keluar (NM, frame AEQD). */
  lengthNm: number;
  /** Lokasi keluar/masuk batas (titik persilangan). */
  exitBoundary: LatLng | null;
  entryBoundary: LatLng | null;
  /**
   * interior-violation = jalur aktif keluar area; endpoint-exception = potongan
   * di ujung rute (evacuation direncanakan keluar menuju pickup) — dinyatakan
   * eksplisit, tetap dilaporkan, tidak membuat seluruh rute lolos diam-diam.
   */
  classification: 'interior-violation' | 'endpoint-exception' | 'fully-outside';
}

export interface IamsarRouteValidationResult {
  status: IamsarRouteValidationStatus;
  kind: IamsarRouteKind;
  geometryErrors: string[];
  reasons: string[];
  totalLengthNm: number;
  insideLengthNm: number;
  outsideLengthNm: number;
  outsidePortions: IamsarRouteOutsidePortion[];
  /** Ringkasan per area referensi yang dievaluasi. */
  perArea: Array<{ areaId: string; areaLabel: string; status: 'inside' | 'partial-outside' | 'fully-outside' | 'not-evaluated'; outsideLengthNm: number; evaluated: boolean }>;
  /** Info lintasan untuk transit (bukan pelanggaran). */
  infoNotes: string[];
  navigationDisclaimer: string;
}

const IAMSAR_ROUTE_NAVIGATION_DISCLAIMER =
  'Validasi geometri HANYA membuktikan hubungan rute dengan batas area yang dimasukkan ke sistem — bukan keselamatan navigasi (kedalaman, karang, alur pelayaran, rintangan bawah air, instalasi laut, cuaca/gelombang). Rute yang dibuat dari major axis tetap berstatus Suggested Route dan wajib diperiksa planner.';

interface Piece { from: [number, number]; to: [number, number]; lengthNm: number; inside: boolean; crossStart: boolean; crossEnd: boolean }

/**
 * Validasi satu polyline terhadap sekumpulan area referensi (master prompt §4.2).
 * `declaredEndpointException`: planner menyatakan potongan ujung rute memang
 * direncanakan di luar area (bagian transit/evakuasi) — potongan ujung tetap
 * dilaporkan, namun tidak lagi memaksa Needs Planner Review.
 */
export function validateIamsarRoute(
  points: ReadonlyArray<LatLng>,
  kind: IamsarRouteKind,
  references: ReadonlyArray<IamsarRouteReferenceArea>,
  options: { declaredEndpointException?: boolean } = {},
): IamsarRouteValidationResult {
  const reasons: string[] = [];
  const geometryErrors: string[] = [];
  const infoNotes: string[] = [];

  // --- Validitas geometri LineString ---
  if (!Array.isArray(points) || points.length < 2) {
    geometryErrors.push('LineString memerlukan sedikitnya dua titik.');
  }
  const finite = (points ?? []).every((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng)
    && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180);
  if (!finite) geometryErrors.push('Ada koordinat invalid (NaN/Infinity atau di luar rentang lat/lng).');
  for (let i = 1; i < points.length; i++) {
    if (points[i].lat === points[i - 1].lat && points[i].lng === points[i - 1].lng) {
      geometryErrors.push(`Titik ${i + 1} duplikat titik ${i} — segmen nol panjang (segmen hilang/rute belum lengkap).`);
    }
  }
  if (geometryErrors.length) {
    return {
      status: 'invalid-geometry', kind, geometryErrors, reasons: ['Geometri rute tidak valid — perbaiki titik rute sebelum divalidasi terhadap area.'],
      totalLengthNm: 0, insideLengthNm: 0, outsideLengthNm: 0, outsidePortions: [], perArea: [], infoNotes,
      navigationDisclaimer: IAMSAR_ROUTE_NAVIGATION_DISCLAIMER,
    };
  }

  // Panjang total pada frame AEQD lokal (geodesic-polar, satuan NM).
  const routeFrame = localMetricFrame(points[0]);
  const fp = points.map((p) => routeFrame.forward(p));
  let totalLengthNm = 0;
  for (let i = 1; i < fp.length; i++) totalLengthNm += Math.hypot(fp[i][0] - fp[i - 1][0], fp[i][1] - fp[i - 1][1]);

  // --- Evaluasi per area referensi ---
  const outsidePortions: IamsarRouteOutsidePortion[] = [];
  const perArea: IamsarRouteValidationResult['perArea'] = [];
  let anyNotEvaluated = false;
  let anyInteriorViolation = false;
  let anyEndpointException = false;

  for (const reference of references) {
    if (!reference.polygon || reference.polygon.length < 3) {
      anyNotEvaluated = true;
      perArea.push({ areaId: reference.id, areaLabel: reference.label, status: 'not-evaluated', outsideLengthNm: 0, evaluated: false });
      reasons.push(`Area referensi "${reference.label}" belum tersedia — rute belum dapat dievaluasi terhadap area tersebut (Not Evaluated).`);
      continue;
    }
    const pieces = splitRouteByPolygon(points, reference.polygon);
    const outsidePieces = pieces.filter((piece) => !piece.inside);
    const outsideLengthNm = outsidePieces.reduce((sum, piece) => sum + piece.lengthNm, 0);
    let areaStatus: IamsarRouteValidationResult['perArea'][number]['status'];
    if (outsideLengthNm <= 1e-9) areaStatus = 'inside';
    else if (outsideLengthNm >= totalLengthNm - 1e-9) areaStatus = 'fully-outside';
    else areaStatus = 'partial-outside';
    perArea.push({ areaId: reference.id, areaLabel: reference.label, status: areaStatus, outsideLengthNm, evaluated: true });

    if (outsideLengthNm <= 1e-9) continue;

    // Rekonstruksi potongan keluar dalam koordinat asli + klasifikasi posisi:
    //   - potongan pertama/terakhir rute evacuation = endpoint-exception
    //     (bagian evakuasi/transit yang DIRENCANAKAN — dinyatakan eksplisit);
    //   - rute yang sepenuhnya di luar = fully-outside;
    //   - selebihnya = interior-violation (jalur aktif keluar area).
    for (const piece of outsidePieces) {
      const from = routeFrame.inverse(piece.from[0], piece.from[1]);
      const to = routeFrame.inverse(piece.to[0], piece.to[1]);
      const isRouteStart = piece === pieces[0];
      const isRouteEnd = piece === pieces[pieces.length - 1];
      let classification: IamsarRouteOutsidePortion['classification'];
      if (kind === 'evacuation' && (isRouteStart || isRouteEnd) && areaStatus !== 'fully-outside') {
        classification = 'endpoint-exception';
        anyEndpointException = true;
      } else if (areaStatus === 'fully-outside') {
        classification = 'fully-outside';
        if (kind === 'evacuation') anyEndpointException = true;
      } else {
        classification = 'interior-violation';
        anyInteriorViolation = true;
      }
      outsidePortions.push({
        areaId: reference.id, areaLabel: reference.label, from, to, lengthNm: piece.lengthNm,
        exitBoundary: piece.crossStart ? routeFrame.inverse(piece.from[0], piece.from[1]) : null,
        entryBoundary: piece.crossEnd ? routeFrame.inverse(piece.to[0], piece.to[1]) : null,
        classification,
      });
    }
    if (kind !== 'transit') {
      reasons.push(`Sebagian rute berada di luar area "${reference.label}": ${outsideLengthNm.toFixed(3)} NM dari total ${totalLengthNm.toFixed(3)} NM (${outsidePieces.length} potongan) — lihat daftar segmen keluar.`);
    } else {
      infoNotes.push(`Rute transit melintasi/menyentuh area "${reference.label}" (${outsideLengthNm.toFixed(3)} NM di luar) — informasi lintasan, bukan pelanggaran: transit route tidak wajib berada di dalam Search Area.`);
    }
  }

  // --- Status akhir (master prompt §4.4) ---
  const evaluatedAreas = perArea.filter((area) => area.evaluated);
  let status: IamsarRouteValidationStatus;
  if (kind === 'transit') {
    status = 'valid';
    reasons.push('Rute transit tidak wajib berada di dalam Search Area — geometri LineString valid (koordinat lengkap, tidak ada segmen hilang). Pemeriksaan navigasi tetap diperlukan sesuai sumber data yang tersedia.');
  } else if (anyInteriorViolation) {
    status = 'needs-planner-review';
    reasons.push('Ada segmen AKTIF yang keluar dari area referensi (bukan hanya endpoint) — perbaiki rute pada peta atau nyatakan pembatasan area dengan planner.');
  } else if (anyEndpointException && !options.declaredEndpointException) {
    status = 'needs-planner-review';
    reasons.push('Endpoint rute berada di luar area referensi — dicatat sebagai endpoint-exception (bagian evakuasi/transit yang direncanakan). Konfirmasi planner diperlukan agar pengecualian ini resmi; interior rute tetap wajib di dalam area.');
  } else if (evaluatedAreas.length === 0) {
    status = 'not-evaluated';
    reasons.push('Sumber area referensi belum tersedia — hubungan rute dengan batas area belum dapat dinilai.');
  } else if (anyEndpointException) {
    status = 'valid';
    reasons.push('Seluruh interior rute berada di dalam area referensi; potongan ujung di luar area adalah endpoint-exception yang DINYATAKAN planner (bagian evakuasi/transit direncanakan) — tercatat eksplisit pada laporan.');
  } else {
    status = 'valid';
    reasons.push('Seluruh segmen rute berada di dalam area referensi yang ditetapkan (validasi LineString penuh: titik awal, titik akhir, titik belok, dan setiap potongan segmen).');
  }
  if (anyNotEvaluated && status !== 'not-evaluated') {
    reasons.push('Sebagian area referensi belum tersedia — evaluasi belum mencakup area tersebut (Not Evaluated per area).');
  }

  return {
    status, kind, geometryErrors, reasons,
    totalLengthNm,
    insideLengthNm: Math.max(0, totalLengthNm - outsidePortions.reduce((s, p) => s + p.lengthNm, 0)),
    outsideLengthNm: outsidePortions.reduce((s, p) => s + p.lengthNm, 0),
    outsidePortions, perArea, infoNotes,
    navigationDisclaimer: IAMSAR_ROUTE_NAVIGATION_DISCLAIMER,
  };
}

/**
 * Potong polyline oleh polygon pada frame AEQD area; klasifikasi tiap potongan
 * via point-in-polygon titik tengah POTONGAN (bukan titik tengah rute) —
 * potongan hasil pemotongan boundary selalu sepenuhnya di satu sisi garis.
 */
function splitRouteByPolygon(points: ReadonlyArray<LatLng>, polygon: ReadonlyArray<LatLng>): Piece[] {
  const frame = localMetricFrame(centroid(polygon));
  const poly = polygon.map((p) => frame.forward(p));
  const pts = points.map((p) => frame.forward(p));
  const crossings: Array<{ index: number; point: [number, number] }> = [];
  for (let i = 0; i < pts.length - 1; i++) {
    for (const point of segmentPolygonCrossings(pts[i], pts[i + 1], poly)) {
      crossings.push({ index: i, point });
    }
  }
  // Bangun daftar vertex perluasan: titik rute + titik potong (terurut per segmen).
  const pieces: Piece[] = [];
  const cursor: [number, number] = [...pts[0]];
  const pushPiece = (to: [number, number], crossStart: boolean, crossEnd: boolean) => {
    const lengthNm = Math.hypot(to[0] - cursor[0], to[1] - cursor[1]);
    if (lengthNm <= 1e-12) { cursor[0] = to[0]; cursor[1] = to[1]; return; }
    const mid: [number, number] = [(cursor[0] + to[0]) / 2, (cursor[1] + to[1]) / 2];
    // Potongan lebih pendek dari toleransi pembulatan koordinat aplikasi
    // (0,0002 NM ≈ 0,37 m) adalah ARTIFAK endpoint yang menyentuh tepi polygon
    // (ray-casting titik di boundary ambigu) — bukan jalur keluar riil.
    const boundaryGrazing = lengthNm <= IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM;
    pieces.push({ from: [...cursor] as [number, number], to: [...to] as [number, number], lengthNm, inside: boundaryGrazing || pointInPlanarPolygon(mid, poly), crossStart, crossEnd });
    cursor[0] = to[0]; cursor[1] = to[1];
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const segCrossings = crossings.filter((c) => c.index === i);
    let prev = pts[i];
    for (const crossing of segCrossings) {
      pushPiece(crossing.point, prev === pts[i] ? false : true, true);
      prev = crossing.point;
    }
    pushPiece(pts[i + 1], prev !== pts[i], false);
  }
  return pieces;
}

function centroid(points: ReadonlyArray<LatLng>): LatLng {
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
  };
}

/** Titik potong segmen planar dengan tepi polygon (subset kecil dari engine zona). */
function segmentPolygonCrossings(a: [number, number], b: [number, number], polygon: ReadonlyArray<[number, number]>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < polygon.length; i++) {
    const c = polygon[i];
    const d = polygon[(i + 1) % polygon.length];
    const r: [number, number] = [b[0] - a[0], b[1] - a[1]];
    const s: [number, number] = [d[0] - c[0], d[1] - c[1]];
    const den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-12) continue;
    const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
    const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
    if (t > 1e-9 && t < 1 - 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) {
      out.push([a[0] + t * r[0], a[1] + t * r[1]]);
    }
  }
  return out.sort((p, q) => Math.hypot(p[0] - a[0], p[1] - a[1]) - Math.hypot(q[0] - a[0], q[1] - a[1]));
}

/** Ray casting planar (konsisten pointInIamsarPolygon). */
function pointInPlanarPolygon(p: [number, number], polygon: ReadonlyArray<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
