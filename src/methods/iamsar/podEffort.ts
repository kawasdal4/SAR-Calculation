/**
 * POD, SEARCH EFFORT & ALOKASI IAMSAR (sub-tahap 6E).
 *
 * SUMBER RESMI (digitisasi 2026-11-21 dari PDF resmi milik pengguna,
 * docs/iamsar/…Vol II… — hal. 4-15…4-21, App. L-1…L-2, App. N-11…N-17,
 * App. Q-9…Q-12):
 *
 * VERIFIED (formula/contoh angka manual):
 *  - Table N-10 — vegetation & high terrain correction factors (hal. N-8/9).
 *  - Worksheet Zta (App. L-2): T = 85% × min(on-scene, daylight) (baris 6,
 *    kelonggaran 15%); W = Wu × fw/ft × fv × ff (baris 12; fv=1.0 untuk
 *    kapal/darat, ff=0.9 bila lelah signifikan); Z = V × T × W (baris 13,
 *    contoh caption Figure N-4: 8.5 h × 120 kts × 2 NM = 2040 NM²);
 *    Zta = Σ Zf (baris 14, §4.6.12).
 *  - Coverage factor (§4.6.13): C = Z/A; parallel sweep C = W/S.
 *  - Effort allocation (App. L-9, contoh Q-11): fZp = E², fZl = E × L;
 *    Zr = Za/fZ; Zrc = Zrc(lama) + Zr; Ro = fs × E; Ao titik = 4Ro²,
 *    leeway divergence = 4Ro² + 2Ro·DD, garis = 2Ro·L; Co = Za/Ao;
 *    So = W/Co. Golden App. Q: Zta 5193.5 → Zr 5.18 → fs 1.1 (normal) →
 *    Ro 34.83 → Ao 7464 (leeway: 4·34.83² + 2·34.83·37.5) → Co 0.70.
 *  - POD (§4.6.14–4.6.16): kurva NORMAL = kurva pencarian acak
 *    POD = 1 − e^(−C) — tiga validasi: footnote §4.6.14, contoh §4.6.15(b)
 *    (C=1 → 0.63), dan contoh App. Q (C=0.696 → POD 50.2% ≈ 1−e^(−0.696)).
 *    POS = POC × POD; POCnew = (1 − POD) × POCold.
 *
 * APPROX (terbaca dari graf — analisis piksel render 130 dpi, ±0.02;
 * BUKAN nilai cetak manual):
 *  - Kurva POD ideal Figure N-10 (hal. N-17): berbasis hukum kubik invers
 *    Koopman (footnote §4.6.14) tanpa rumus tertutup di manual — tabel
 *    terbaca dari graf; anchor §4.6.15(b): C=1 → 0.79 (terukur 0.789 ✓).
 *  - Kurva optimal search factor Figure N-5 (titik & leeway divergence,
 *    hal. N-12), N-6 (titik, skala besar Zrc 0-100, hal. N-13) dan N-7
 *    (garis, hal. N-14). CATATAN TAFSIR: kedua kurva bersilangan sekali
 *    (N-5 ≈ Zrc 4.7 / fs 1.10; N-7 ≈ Zrc 2.4 / fs 1.13); keempat panah
 *    label pada tiap gambar konsisten dengan pembacaan: IDEAL = kurva
 *    fs-kecil di bawah titik silang dan fs-besar di atasnya; NORMAL =
 *    kebalikannya. Anchor App. Q (Zrc 5.18, normal → fs 1.1) terpenuhi
 *    (terukur 1.11). Nilai di atas batas graf → null (tidak dikarang).
 *
 * Matrix ad-hoc AusSAR TIDAK disentuh — profil AusSAR dibekukan baseline.
 */

// ============================================================================
// Table N-10 — vegetation & high terrain correction factors (ft)
// ============================================================================

export type LandObjectN10 =
  | 'person'
  | 'vehicle'
  | 'aircraft-lt5700kg'
  | 'aircraft-gt5700kg';
export type TerrainBandN10 = 'light' | 'moderate' | 'heavy';

/** ft per objek & terrain — Table N-10, hal. N-9 (15–60% / 60–85% / >85%). */
const TABLE_N10_FT: Record<LandObjectN10, Record<TerrainBandN10, number>> = {
  'person': { light: 0.5, moderate: 0.3, heavy: 0.1 },
  'vehicle': { light: 0.7, moderate: 0.4, heavy: 0.1 },
  'aircraft-lt5700kg': { light: 0.7, moderate: 0.4, heavy: 0.1 },
  'aircraft-gt5700kg': { light: 0.8, moderate: 0.4, heavy: 0.1 },
};

/** ft Table N-10 (koreksi vegetasi/terrain darat; dipakai sebagai fw di darat). */
export function lookupFtN10(object: LandObjectN10, terrain: TerrainBandN10): number {
  return TABLE_N10_FT[object][terrain];
}

// ============================================================================
// Worksheet Zta (App. L-2) — VERIFIED
// ============================================================================

/** Baris 6: T = 85% × min(on-scene endurance, daylight remaining), jam. */
export function computeSearchEnduranceH(onSceneH: number, daylightH: number): number {
  if (onSceneH < 0 || daylightH < 0) throw new Error('Endurance/daylight tidak boleh negatif.');
  return 0.85 * Math.min(onSceneH, daylightH);
}

export interface CorrectionFactors {
  /** fw (Tabel N-7, laut) atau ft (Tabel N-10, darat). */
  fw: number;
  /** fv — faktor kecepatan (Tabel N-8, pesawat di atas air); kapal/darat 1.0. */
  fv?: number;
  /** ff — faktor kelelahan (baris 11): 0.9 bila signifikan, else 1.0. */
  ff?: number;
}

/** Baris 12: W = Wu × fw × fv × ff (fv/ff default 1.0 sesuai instruksi). */
export function computeCorrectedSweepWidthZta(wuNm: number, f: CorrectionFactors): number {
  const fv = f.fv ?? 1.0;
  const ff = f.ff ?? 1.0;
  if (wuNm < 0 || f.fw <= 0 || fv <= 0 || ff <= 0) {
    throw new Error('Wu/fw/fv/ff tidak valid.');
  }
  return wuNm * f.fw * fv * ff;
}

/** Baris 13: Z = V × T × W (NM²) — juga identitas nomograf Figure N-4. */
export function computeSearchEffortNm2(speedKts: number, enduranceH: number, wNm: number): number {
  if (speedKts < 0 || enduranceH < 0 || wNm < 0) throw new Error('V/T/W tidak boleh negatif.');
  return speedKts * enduranceH * wNm;
}

/** Figure N-9 (identitas aritmetika): area = T × V × S (NM²). */
export function computeAreaSearchedNm2(speedKts: number, enduranceH: number, spacingNm: number): number {
  if (speedKts < 0 || enduranceH < 0 || spacingNm <= 0) throw new Error('V/T/S tidak valid.');
  return speedKts * enduranceH * spacingNm;
}

/** Baris 14 / §4.6.12: Zta = Zf-1 + Zf-2 + … */
export function computeTotalAvailableEffortNm2(effortsNm2: number[]): number {
  if (effortsNm2.length === 0) throw new Error('Butuh ≥ 1 effort fasilitas.');
  return effortsNm2.reduce((s, z) => {
    if (z < 0) throw new Error('Z tidak boleh negatif.');
    return s + z;
  }, 0);
}

// ============================================================================
// Coverage factor (§4.6.13) — VERIFIED
// ============================================================================

/** C = Z / A (definisi universal §4.6.13(a)). */
export function computeCoverageFactor(zNm2: number, aNm2: number): number {
  if (zNm2 < 0 || aNm2 <= 0) throw new Error('Z/A tidak valid.');
  return zNm2 / aNm2;
}

/** C = W / S untuk parallel sweep (§4.6.13(c)). */
export function computeCoverageFactorParallelSweep(wNm: number, sNm: number): number {
  if (wNm <= 0 || sNm <= 0) throw new Error('W/S tidak valid.');
  return wNm / sNm;
}

// ============================================================================
// Effort allocation (App. L-9; contoh App. Q-11) — VERIFIED
// ============================================================================

export type DatumKindEffort = 'point' | 'line';

/** Baris 2(c): faktor effort — titik/leeway divergence fZp = E²; garis fZl = E × L. */
export function computeEffortFactor(datumKind: DatumKindEffort, eNm: number, lineLengthNm?: number): number {
  if (eNm <= 0) throw new Error('E tidak valid.');
  if (datumKind === 'line') {
    if (lineLengthNm === undefined || lineLengthNm <= 0) throw new Error('L garis datum wajib (> 0).');
    return eNm * lineLengthNm;
  }
  return eNm * eNm;
}

/** Baris 3: relative effort Zr = Za / fZ. */
export function computeRelativeEffort(availableNm2: number, effortFactorNm2: number): number {
  if (availableNm2 < 0 || effortFactorNm2 <= 0) throw new Error('Za/fZ tidak valid.');
  return availableNm2 / effortFactorNm2;
}

/** Baris 4: cumulative relative effort Zrc = Zrc(lama) + Zr. */
export function computeCumulativeRelativeEffort(previousZrc: number, zr: number): number {
  if (previousZrc < 0 || zr < 0) throw new Error('Zrc/Zr tidak boleh negatif.');
  return previousZrc + zr;
}

/** Baris 5: optimal search radius Ro = fs × E. */
export function computeOptimalSearchRadiusNm(fsOptimal: number, eNm: number): number {
  if (fsOptimal <= 0 || eNm <= 0) throw new Error('fs/E tidak valid.');
  return fsOptimal * eNm;
}

/** Baris 6: optimal search area — titik 4Ro²; leeway divergence 4Ro²+2Ro·DD; garis 2Ro·L. */
export function computeOptimalSearchAreaNm2(
  kind: 'point' | 'leeway' | 'line',
  roNm: number,
  opts: { divergenceDistanceNm?: number; lineLengthNm?: number } = {},
): number {
  if (roNm <= 0) throw new Error('Ro tidak valid.');
  if (kind === 'point') return 4 * roNm * roNm;
  if (kind === 'leeway') {
    const dd = opts.divergenceDistanceNm;
    if (dd === undefined || dd <= 0) throw new Error('DD wajib untuk leeway divergence.');
    return 4 * roNm * roNm + 2 * roNm * dd;
  }
  const l = opts.lineLengthNm;
  if (l === undefined || l <= 0) throw new Error('L wajib untuk garis datum.');
  return 2 * roNm * l;
}

/** Baris 7: optimal coverage factor Co = Za / Ao. */
export function computeOptimalCoverageFactor(availableNm2: number, aoNm2: number): number {
  if (availableNm2 < 0 || aoNm2 <= 0) throw new Error('Za/Ao tidak valid.');
  return availableNm2 / aoNm2;
}

/** Baris 9: optimal track spacing So = W / Co (per fasilitas). */
export function computeOptimalTrackSpacingNm(wNm: number, co: number): number {
  if (wNm <= 0 || co <= 0) throw new Error('W/Co tidak valid.');
  return wNm / co;
}

// ============================================================================
// Optimal search factor — Figures N-5/N-6/N-7 — APPROX (baca graf)
// ============================================================================

type FsCurve = Array<[number, number]>; // [Zrc, fs] monotone

// Figure N-5 (point & leeway divergence) — gabungan cabang bawah & atas
// melalui titik silang (≈ Zrc 4.7, fs 1.10); lihat CATATAN TAFSIR header.
const FS_POINT_IDEAL: FsCurve = [
  [0, 0], [0.5, 0.51], [1, 0.643], [1.5, 0.736], [2, 0.814], [2.5, 0.849],
  [3, 0.927], [4, 1.02], [5.18, 1.1], [6, 1.168], [8, 1.287], [11, 1.431], [12.7, 1.5],
];
const FS_POINT_NORMAL: FsCurve = [
  [0, 0], [0.5, 0.606], [1, 0.725], [1.5, 0.84], [2, 0.861], [2.5, 0.913],
  [3, 0.955], [4, 1.03], [5.18, 1.1], [6, 1.139], [8, 1.226], [11, 1.329],
  [12.5, 1.373], [18, 1.5],
];
// Figure N-6 — kelanjutan point datums untuk Zrc besar (0.1 fs per grid;
// fs > 2.0 normal tertutup kotak label → tidak terukur).
const FS_POINT_IDEAL_EXT: FsCurve = [
  [12.7, 1.5], [15.4, 1.6], [22, 1.8], [30.2, 2.0], [52, 2.4], [66, 2.6], [83, 2.8],
];
const FS_POINT_NORMAL_EXT: FsCurve = [
  [18, 1.5], [22.7, 1.6], [36, 1.8], [54.2, 2.0],
];
// Figure N-7 (line datums) — silang ≈ Zrc 2.4 / fs 1.13; ideal keluar tepi
// kanan (fs 1.4 @ Zrc 3.67), normal keluar pojok kanan-atas (fs 1.4 @ Zrc 4.78).
const FS_LINE_IDEAL: FsCurve = [
  [0, 0], [0.5, 0.511], [1, 0.729], [1.5, 0.891], [2, 1.033], [2.4, 1.13],
  [3, 1.264], [3.17, 1.3], [3.43, 1.35], [3.67, 1.4],
];
const FS_LINE_NORMAL: FsCurve = [
  [0, 0], [0.5, 0.606], [1, 0.82], [1.5, 0.941], [2, 1.05], [2.4, 1.13],
  [3, 1.191], [3.05, 1.2], [3.44, 1.25], [3.87, 1.3], [4.33, 1.35], [4.78, 1.4],
];

function interpCurve(curve: FsCurve, x: number): number | null {
  if (x < curve[0][0] || x > curve[curve.length - 1][0]) return null;
  for (let i = 1; i < curve.length; i++) {
    const [x0, y0] = curve[i - 1];
    const [x1, y1] = curve[i];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return null;
}

export type SearchConditionsFs = 'ideal' | 'normal';

/**
 * fs optimal untuk datum TITIK / LEEWAY DIVERGENCE (Figure N-5, lanjutan
 * N-6). APPROX (baca graf); mengembalikan null bila Zrc di luar graf.
 * Anchor manual: Zrc 5.18 normal → fs 1.1 (App. Q-11).
 */
export function lookupOptimalSearchFactorPoint(
  zrc: number,
  conditions: SearchConditionsFs,
): number | null {
  if (zrc < 0) throw new Error('Zrc tidak boleh negatif.');
  const base = conditions === 'ideal' ? FS_POINT_IDEAL : FS_POINT_NORMAL;
  const v = interpCurve(base, zrc);
  if (v !== null) return v;
  const ext = conditions === 'ideal' ? FS_POINT_IDEAL_EXT : FS_POINT_NORMAL_EXT;
  return interpCurve(ext, zrc);
}

/** fs optimal untuk datum GARIS (Figure N-7). APPROX; null di luar graf. */
export function lookupOptimalSearchFactorLine(
  zrc: number,
  conditions: SearchConditionsFs,
): number | null {
  if (zrc < 0) throw new Error('Zrc tidak boleh negatif.');
  return interpCurve(conditions === 'ideal' ? FS_LINE_IDEAL : FS_LINE_NORMAL, zrc);
}

// ============================================================================
// POD & POS (§4.6.14–4.6.16) — normal VERIFIED; ideal APPROX
// ============================================================================

/**
 * POD kondisi NORMAL (kurva pencarian acak, footnote §4.6.14):
 * POD = 1 − e^(−C). Tervalidasi: §4.6.15(b) (C=1 → 0.63) dan App. Q
 * (C=0.696 → 50.2%).
 */
export function computePodNormal(coverageFactor: number): number {
  if (coverageFactor < 0) throw new Error('C tidak boleh negatif.');
  return 1 - Math.exp(-coverageFactor);
}

// Kurva POD ideal Figure N-10 (hal. N-17) — terbaca dari graf (APPROX,
// ±0.02); anchor §4.6.15(b): C=1 → 0.79 (terukur 0.789).
const POD_IDEAL_CURVE: FsCurve = [
  [0, 0], [0.1, 0.103], [0.2, 0.198], [0.3, 0.288], [0.4, 0.383], [0.5, 0.465],
  [0.6, 0.545], [0.7, 0.616], [0.8, 0.681], [0.9, 0.739], [1.0, 0.789],
  [1.1, 0.83], [1.2, 0.866], [1.3, 0.891], [1.4, 0.918], [1.5, 0.939],
  [1.6, 0.953], [1.7, 0.966], [1.8, 0.975], [1.9, 0.981], [2.0, 0.986],
];

/** POD kondisi IDEAL (Figure N-10, kurva hukum kubik invers Koopman). APPROX. */
export function lookupPodIdeal(coverageFactor: number): number | null {
  if (coverageFactor < 0) throw new Error('C tidak boleh negatif.');
  return interpCurve(POD_IDEAL_CURVE, coverageFactor);
}

/** §4.6.15(a): POS = POC × POD (semua nilai 0..1). */
export function computePos(poc: number, pod: number): number {
  if (poc < 0 || poc > 1 || pod < 0 || pod > 1) throw new Error('POC/POD harus 0..1.');
  return poc * pod;
}

/** §4.6.16: pembaruan POC setelah pencarian gagal: POCnew = (1 − POD) × POCold. */
export function updatePocAfterUnsuccessfulSearch(pocOld: number, pod: number): number {
  if (pocOld < 0 || pocOld > 1 || pod < 0 || pod > 1) throw new Error('POC/POD harus 0..1.');
  return (1 - pod) * pocOld;
}
