/**
 * GEOSPATIAL MODEL DECLARATION — ENGINE GEODESI OPERASIONAL (satu sumber).
 *
 * Deklarasi model (wajib dituruti seluruh rantai geometri operasional):
 *  - Geodetic datum  : WGS-84 (dipakai KARENA sumber koordinat aplikasi dan
 *    chart operasional memakai WGS-84/EPSG:4326 — BUKAN karena IAMSAR
 *    mewajibkannya; IAMSAR tidak menetapkan datum tertentu).
 *  - CRS             : EPSG:4326 (geografis, derajat).
 *  - Ellipsoid       : WGS-84, a = 6 378 137 m, 1/f = 298.257223563.
 *  - Model hitung    : Vincenty (1975) direct & inverse pada ellipsoid
 *    WGS-84 (series lengkap e^4/e^6; akurasi ~0.5 mm untuk garis non-antipodal
 *    — diverifikasi silang terhadap engine referensi independen Python dan
 *    terhadap fixture validasi tools/independent-iamsar-validation).
 *  - Satuan          : NM internasional = 1852 m; bearing derajat True.
 *
 * KETENTUAN PEMISAHAN GEOMETRI vs RENDER (prompt koreksi §3.4):
 *  - Geometri otoritatif disimpan sebagai koordinat geografis hasil engine ini.
 *  - Proyeksi peta (Web Mercator/Leaflet/MapLibre) HANYA presentasi.
 *  - Zoom, pan, resize layar TIDAK BOLEH mengubah geometri tersimpan.
 *  - Track Spacing TIDAK PERNAH dihitung dari jarak piksel layar.
 *
 * GEOMETRI LOKAL (prompt koreksi §3.3): konstruksi rectangle/pattern memakai
 * langkah geodesik langsung (direct) — konsisten di seluruh dunia. Untuk
 * pengukuran topologi (luas gap/overlap) dipakai local metric frame
 * per-operasi (Azimuthal Equidistant dalam koordinat polar geodesik WGS-84,
 * pusat = pusat operasi), BUKAN satu proyeksi global. Lihat
 * localMetricFrame() dan evaluateLocalGeometryModel().
 */

const A = 6378137; // semi-major axis (m)
const F = 1 / 298.257223563; // flattening WGS-84
const B = (1 - F) * A; // semi-minor axis (m)
const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const NM = 1852; // nautical mile (m)

/** Deklarasi model geospasial (ikut diekspor ke laporan validasi). */
export const GEOSPATIAL_MODEL = {
  declaration: 'production-operational-geometry/v1',
  geodeticDatum: 'WGS-84',
  crs: 'EPSG:4326',
  ellipsoid: { semiMajorAxisM: A, inverseFlattening: 1 / F, semiMinorAxisM: B },
  calculationModel:
    'Vincenty (1975) direct/inverse on the WGS-84 ellipsoid; 1 NM = 1852 m',
  datumRationale:
    'WGS-84 dipakai karena sesuai datum operasional dan sumber koordinat aplikasi/chart; IAMSAR tidak mewajibkan datum tertentu.',
  localGeometryModel: {
    method: 'geodesic-direct construction for pattern/area geometry; local Azimuthal Equidistant frame (per-operation center) for topology measurement',
    note: 'Tidak ada satu proyeksi lokal tunggal untuk seluruh dunia — frame lokal dibuat per pusat operasi.',
  },
  renderSeparation:
    'Authoritative geometry = geographic coordinates; map display projection and screen pixels are presentation-only; zoom/pan never mutates stored geometry; track spacing is never derived from pixel distance.',
  knownDeviations: [
    'Modul Monte Carlo (src/montecarlo/geo.ts) dan generator skenario (caseGenerator) masih memakai model bola R=3440.065 NM untuk simulasi drift internal; model tersebut dideklarasikan terpisah dan bukan bagian rantai geometri search pattern/area/CSP/Exit. Perubahan menyeluruh modul tersebut di luar lingkup koreksi ini dan tercatat sebagai migration impact.',
  ],
} as const;

export interface LatLng {
  lat: number;
  lng: number;
}

export interface GeodesicInverseResult {
  distanceNm: number;
  initialBearingDegT: number;
  finalBearingDegT: number;
}

/**
 * Vincenty direct pada WGS-84: titik tujuan dari titik awal, bearing awal
 * (derajat True), dan jarak (NM). Identik secara numerik dengan engine
 * referensi independen (tools/independent-iamsar-validation/reference.py).
 */
export function geodesicDirect(
  start: LatLng,
  bearingDegT: number,
  distanceNm: number,
): LatLng {
  const alpha1 = bearingDegT * RAD;
  const phi1 = start.lat * RAD;
  const lambda1 = start.lng * RAD;
  const tanU1 = (1 - F) * Math.tan(phi1);
  const cosU1 = 1 / Math.sqrt(1 + tanU1 * tanU1);
  const sinU1 = tanU1 * cosU1;
  const sigma1 = Math.atan2(tanU1, Math.cos(alpha1));
  const sinAlpha = cosU1 * Math.sin(alpha1);
  const cosSqAlpha = 1 - sinAlpha * sinAlpha;
  const uSq = (cosSqAlpha * (A * A - B * B)) / (B * B);
  const coeffA =
    1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const coeffB = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
  const distance = distanceNm * NM;
  const baseSigma = distance / (B * coeffA);
  let sigma = baseSigma;
  let deltaSigma = 0;
  for (let i = 0; i < 100; i++) {
    const twoSigmaM = 2 * sigma1 + sigma;
    const sinSigma = Math.sin(sigma);
    const cosSigma = Math.cos(sigma);
    const cosTwoSigmaM = Math.cos(twoSigmaM);
    deltaSigma =
      coeffB *
      sinSigma *
      (cosTwoSigmaM +
        (coeffB / 4) *
          (cosSigma * (-1 + 2 * cosTwoSigmaM ** 2) -
            (coeffB / 6) *
              cosTwoSigmaM *
              (-3 + 4 * sinSigma ** 2) *
              (-3 + 4 * cosTwoSigmaM ** 2)));
    const next = baseSigma + deltaSigma;
    if (Math.abs(next - sigma) < 1e-12) {
      sigma = next;
      break;
    }
    sigma = next;
  }
  const sinSigma = Math.sin(sigma);
  const cosSigma = Math.cos(sigma);
  const twoSigmaM = 2 * sigma1 + sigma;
  const tmp = sinU1 * sinSigma - cosU1 * cosSigma * Math.cos(alpha1);
  const phi2 = Math.atan2(
    sinU1 * cosSigma + cosU1 * sinSigma * Math.cos(alpha1),
    (1 - F) * Math.sqrt(sinAlpha ** 2 + tmp ** 2),
  );
  const lambda = Math.atan2(
    sinSigma * Math.sin(alpha1),
    cosU1 * cosSigma - sinU1 * sinSigma * Math.cos(alpha1),
  );
  const C = ((F / 16) * cosSqAlpha) * (4 + F * (4 - 3 * cosSqAlpha));
  const L =
    lambda -
    (1 - C) *
      F *
      sinAlpha *
      (sigma +
        C *
          sinSigma *
          (Math.cos(twoSigmaM) +
            C * cosSigma * (-1 + 2 * Math.cos(twoSigmaM) ** 2)));
  return {
    lat: phi2 * DEG,
    lng: (((lambda1 + L + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) * DEG,
  };
}

/**
 * Vincenty inverse pada WGS-84: jarak ellipsoid (NM), bearing awal & akhir
 * (derajat True). Melempar error untuk pasangan titik hampir antipodal
 * (Vincenty tidak konvergen) — penelepon wajib menangani (fail-closed).
 */
export function geodesicInverse(from: LatLng, to: LatLng): GeodesicInverseResult {
  const phi1 = from.lat * RAD;
  const phi2 = to.lat * RAD;
  const L = (to.lng - from.lng) * RAD;
  const U1 = Math.atan((1 - F) * Math.tan(phi1));
  const U2 = Math.atan((1 - F) * Math.tan(phi2));
  const sinU1 = Math.sin(U1);
  const cosU1 = Math.cos(U1);
  const sinU2 = Math.sin(U2);
  const cosU2 = Math.cos(U2);
  let lambda = L;
  let sinSigma = 0;
  let cosSigma = 1;
  let sigma = 0;
  let sinAlpha = 0;
  let cosSqAlpha = 1;
  let cos2SigmaM = 0;
  let converged = false;
  for (let i = 0; i < 200; i++) {
    const sinLambda = Math.sin(lambda);
    const cosLambda = Math.cos(lambda);
    sinSigma = Math.sqrt(
      (cosU2 * sinLambda) ** 2 +
        (cosU1 * sinU2 - sinU1 * cosU2 * cosLambda) ** 2,
    );
    if (sinSigma === 0) {
      return { distanceNm: 0, initialBearingDegT: 0, finalBearingDegT: 0 };
    }
    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
    sigma = Math.atan2(sinSigma, cosSigma);
    sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma;
    cosSqAlpha = 1 - sinAlpha ** 2;
    cos2SigmaM = cosSqAlpha === 0 ? 0 : cosSigma - (2 * sinU1 * sinU2) / cosSqAlpha;
    const C = ((F / 16) * cosSqAlpha) * (4 + F * (4 - 3 * cosSqAlpha));
    const next =
      L +
      (1 - C) *
        F *
        sinAlpha *
        (sigma +
          C *
            sinSigma *
            (cos2SigmaM +
              C * cosSigma * (-1 + 2 * cos2SigmaM ** 2)));
    if (Math.abs(next - lambda) < 1e-12) {
      lambda = next;
      converged = true;
      break;
    }
    lambda = next;
  }
  if (!converged) {
    throw new Error(
      'Perhitungan inverse WGS-84 tidak konvergen untuk pasangan titik ini (hampir antipodal).',
    );
  }
  const uSq = (cosSqAlpha * (A * A - B * B)) / (B * B);
  const coeffA =
    1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const coeffB = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
  const deltaSigma =
    coeffB *
    sinSigma *
    (cos2SigmaM +
      (coeffB / 4) *
        (cosSigma * (-1 + 2 * cos2SigmaM ** 2) -
          (coeffB / 6) *
            cos2SigmaM *
            (-3 + 4 * sinSigma ** 2) *
            (-3 + 4 * cos2SigmaM ** 2)));
  const distanceNm = ((B * coeffA * (sigma - deltaSigma)) / NM);
  const initialBearingDegT =
    (Math.atan2(
      cosU2 * Math.sin(lambda),
      cosU1 * sinU2 - sinU1 * cosU2 * Math.cos(lambda),
    ) *
      DEG +
      360) %
    360;
  const finalBearingDegT =
    (Math.atan2(
      cosU1 * Math.sin(lambda),
      -sinU1 * cosU2 + cosU1 * sinU2 * Math.cos(lambda),
    ) *
      DEG +
      360) %
    360;
  return { distanceNm, initialBearingDegT, finalBearingDegT };
}

/** Jarak ellipsoid WGS-84 (NM) dua titik. */
export function ellipsoidalDistanceNm(a: LatLng, b: LatLng): number {
  return geodesicInverse(a, b).distanceNm;
}

/** Bearing awal (derajat True) dari titik a ke titik b, model WGS-84. */
export function ellipsoidalBearingDegT(a: LatLng, b: LatLng): number {
  return geodesicInverse(a, b).initialBearingDegT;
}

/** Alias semantik project() lama — direct geodesic WGS-84. */
export function projectGeodesic(
  from: LatLng,
  bearingDegT: number,
  distanceNm: number,
): LatLng {
  return geodesicDirect(from, bearingDegT, distanceNm);
}

/**
 * Empat sudut rectangle search area, konstruksi geodesik konsisten
 * (semua sisi = geodesik direct dari sudut sebelumnya mengikuti urutan
 * perimeter, sehingga sudut yang bertetangga antar-sub-area identik bila
 * dibangun dari ring yang sama — lihat searchAreaTopology.ts).
 */
export function geodesicRectangleCorners(
  center: LatLng,
  lengthNm: number,
  widthNm: number,
  orientationDeg: number,
): LatLng[] {
  const b = ((orientationDeg % 360) + 360) % 360;
  const halfL = lengthNm / 2;
  const halfW = widthNm / 2;
  const fwd = b;
  const right = (b + 90) % 360;
  const left = (b + 270) % 360;
  const back = (b + 180) % 360;
  // Urutan perimeter: mulai dari titik tengah sisi belakang → dua arah sisi.
  const startCenter = geodesicDirect(center, back, halfL);
  const c1 = geodesicDirect(startCenter, left, halfW);
  const c2 = geodesicDirect(startCenter, right, halfW);
  const c3 = geodesicDirect(c2, fwd, lengthNm);
  const c4 = geodesicDirect(c1, fwd, lengthNm);
  return [c1, c2, c3, c4];
}

/* ==========================================================================
 * LOCAL METRIC FRAME — Azimuthal Equidistant per pusat operasi (§3.3)
 * ======================================================================== */

export interface LocalGeometryModelInfo {
  model: 'local-azimuthal-equidistant';
  projectionDefinition: string;
  centralLat: number;
  centralLng: number;
  /** Distorsi skala terhadap jarak geodesik pada radius maksimum area (%). */
  scaleDistortionPercentAtMaxExtent: number;
  maxExtentNm: number;
  geometryAccuracyNote: string;
  reviewRequired: boolean;
  reviewReason: string | null;
}

/** Batas representasi frame lokal sebelum wajib review model. */
export const LOCAL_GEOMETRY_MAX_EXTENT_NM = 300;

/**
 * Evaluasi kelayakan frame lokal untuk satu area operasi. Extent besar atau
 * lintas ekstrem → `GEOSPATIAL MODEL REVIEW REQUIRED` (fail-visible, bukan
 * geometri yang tampak benar tetapi salah jarak/bearing).
 */
export function evaluateLocalGeometryModel(
  center: LatLng,
  maxExtentNm: number,
): LocalGeometryModelInfo {
  const def =
    `+proj=aeqd +lat_0=${center.lat} +lon_0=${center.lng} +x_0=0 +y_0=0 +datum=WGS84 +units=m`;
  // Distorsi skala AEQD polar geodesik terhadap jarak geodesik pada radius
  // r dari pusat ≈ r^2/(4R^2) (R ≈ radius rata-rata bumi ~3440 NM) — dihitung
  // untuk dokumentasi transparansi model.
  const rNm = maxExtentNm;
  const distortion = (rNm / 3440) ** 2 * 0.25 * 100;
  const reviewRequired = rNm > LOCAL_GEOMETRY_MAX_EXTENT_NM || Math.abs(center.lat) > 80;
  return {
    model: 'local-azimuthal-equidistant',
    projectionDefinition: def,
    centralLat: center.lat,
    centralLng: center.lng,
    scaleDistortionPercentAtMaxExtent: Number(distortion.toFixed(6)),
    maxExtentNm: rNm,
    geometryAccuracyNote:
      'Jarak dan azimuth dari pusat = geodesik WGS-84; distorsi tumbuh dengan jarak dari pusat dan diukur untuk transparansi.',
    reviewRequired,
    reviewReason: reviewRequired
      ? 'GEOSPATIAL MODEL REVIEW REQUIRED — extent area atau lintasan operasi di luar rentang representasi frame lokal yang dideklarasikan.'
      : null,
  };
}

/** Frame lokal AEQD (NM, koordinat polar geodesik): forward/inverse per pusat operasi. */
export function localMetricFrame(center: LatLng) {
  const def =
    `+proj=aeqd +lat_0=${center.lat} +lon_0=${center.lng} +x_0=0 +y_0=0 +datum=WGS84 +units=m`;
  // Implementasi: Azimuthal Equidistant dalam koordinat POLAR GEODESIK
  // (jarak geodesik WGS-84 + bearing awal dari pusat operasi) — identik
  // secara definisi dengan frame pengukuran engine referensi independen
  // (reference.py: plane() = (d·sin az, d·cos az)). Dengan ini polygon yang
  // dibangun production dan diukur ulang referensi menghasilkan nilai
  // deterministik yang sama (tanpa sliver proyeksi).
  return {
    definition: def,
    modelNote:
      'Local Azimuthal Equidistant implemented as geodesic-polar coordinates: d = geodesic distance (NM), az = initial bearing (degT) from the operation center; x = d·sin az, y = d·cos az.',
    /** LatLng → [xNm, yNm] pada frame lokal pusat operasi. */
    forward(point: LatLng): [number, number] {
      const { distanceNm: d, initialBearingDegT: az } = geodesicInverse(center, point);
      const rad = (az * Math.PI) / 180;
      return [d * Math.sin(rad), d * Math.cos(rad)];
    },
    /** [xNm, yNm] frame lokal → LatLng. */
    inverse(xNm: number, yNm: number): LatLng {
      const d = Math.hypot(xNm, yNm);
      if (d === 0) return { lat: center.lat, lng: center.lng };
      const az = (Math.atan2(xNm, yNm) * 180) / Math.PI;
      return geodesicDirect(center, az, d);
    },
  };
}
