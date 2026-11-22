/**
 * LEEWAY IAMSAR — Figure N-2 & N-3 (Appendix N, hal. N-2…N-3) — sub-tahap 6F.
 *
 * SUMBER RESMI (digitisasi 2026-11-21 dari PDF resmi milik pengguna,
 * docs/iamsar/…Vol II…):
 *
 * VERIFIED (teks cetak legenda):
 *  - Sudut divergensi leeway (±X°) dan probable leeway error ([X kts]) setiap
 *    entri legenda — angka tercetak pada Figure N-2 (liferafts, survival
 *    craft & PIWs, 16 entri) dan Figure N-3 (power vessels, sailing vessels
 *    & person-powered craft, 19 entri).
 *  - Catatan legenda N-2: "ALL BALLASTED RAFTS ARE ASSUMED TO HAVE CANOPIES".
 *  - Sub-kasus error dalam satu entri (dipisah baris lanjutan pada graf):
 *    shallow ballast no drogue [0.1] / unknown drogue [0.35];
 *    PIW survival suit [0.1] / deceased [0.25];
 *    surfboard [0.25] / sea kayak [0.1];
 *    bait/wharf box full (365 kg) [0.1] / unknown loading [0.15].
 *
 * APPROX (terbaca dari graf — analisis piksel 200 dpi, scripts/measure_figN23.py
 * + scripts/figN23_lines.json):
 *  - Persamaan garis leeway (leeway kts = gradien × wind kts + intercept).
 *    Kalibrasi sumbu dari label (residu ≤ 2.4 px; cross-check band Beaufort
 *    ≤ 5.4 px). Graf hanya MENGGAMBAR lebih sedikit garis daripada entri
 *    legenda — beberapa entri berbagi satu garis (pengelompokan brace "{" +
 *    panah legenda dibaca dari render; lihat pemetaan lineId per entri).
 *  - Di luar rentang angin graf (0–34 kts) → null (tidak diekstrapolasi).
 *  - N2-L10 (PIW: Vertical) hanya ~5 dash terbaca (menumpuk gridline 0.2 kts):
 *    slope 0.0064 ± 0.0015 — ketidakpastian tinggi, dilabeli uncertain.
 *
 * CATATAN TAFSIR (graph-read, konsisten fisika): kapal ber-drogue lebih lambat
 * daripada tanpa drogue; ballast menahan leeway; kapal capsized paling lambat.
 *
 * Matrix ad-hoc AusSAR (LEEWAY_OBJECT_TYPES I-1/I-2) TIDAK disentuh —
 * profil AusSAR dibekukan baseline.
 */

// ============================================================================
// Garis leeway terukur (APPROX — analisis piksel; provenance
// scripts/figN23_lines.json)
// ============================================================================

export interface IamsarLeewayLine {
  id: string;
  figure: 'N-2' | 'N-3';
  /** Gradien: kts leeway per kts kecepatan angin. */
  slope: number;
  /** Intersep (kts) pada wind = 0. */
  interceptKts: number;
  windMinMeasured: number;
  windMaxMeasured: number;
  rmsPx: number | null;
  uncertain?: boolean;
  note?: string;
}

export const IAMSAR_LEEWAY_LINES: IamsarLeewayLine[] = [
  // ---- Figure N-2 (liferafts, survival craft & PIWs) ----
  { id: 'N2-L1', figure: 'N-2', slope: 0.05718, interceptKts: 0.2016, windMinMeasured: 6.2, windMaxMeasured: 31.0, rmsPx: 0.30,
    note: 'Garis tercuram; keluar tepi atas plot (leeway 2.0) pada wind ≈ 31 kts' },
  { id: 'N2-L2', figure: 'N-2', slope: 0.0421, interceptKts: 0.023, windMinMeasured: 6.2, windMaxMeasured: 33.8, rmsPx: 0.28 },
  { id: 'N2-L3', figure: 'N-2', slope: 0.03806, interceptKts: -0.0866, windMinMeasured: 6.2, windMaxMeasured: 33.5, rmsPx: 0.45 },
  { id: 'N2-L4', figure: 'N-2', slope: 0.03005, interceptKts: 0.0143, windMinMeasured: 6.5, windMaxMeasured: 33.8, rmsPx: 0.38 },
  { id: 'N2-L5', figure: 'N-2', slope: 0.02507, interceptKts: -0.0466, windMinMeasured: 6.2, windMaxMeasured: 33.2, rmsPx: 0.33 },
  { id: 'N2-L7', figure: 'N-2', slope: 0.01447, interceptKts: 0.0839, windMinMeasured: 6.8, windMaxMeasured: 33.0, rmsPx: 1.91,
    note: 'Garis putus-putus (dash sparse); korelasi slope–intercept tinggi, nilai pada wind 20–34 stabil' },
  { id: 'N2-L6', figure: 'N-2', slope: 0.01698, interceptKts: -0.1038, windMinMeasured: 10.5, windMaxMeasured: 33.8, rmsPx: 1.09,
    note: 'Garis putus-putus (dash sparse)' },
  { id: 'N2-L9', figure: 'N-2', slope: 0.01128, interceptKts: 0.0558, windMinMeasured: 6.5, windMaxMeasured: 31.5, rmsPx: 2.8,
    note: 'Garis putus-putus (dash sparse)' },
  { id: 'N2-L8', figure: 'N-2', slope: 0.00908, interceptKts: -0.0065, windMinMeasured: 6.2, windMaxMeasured: 32.5, rmsPx: 0.44 },
  { id: 'N2-L10', figure: 'N-2', slope: 0.0064, interceptKts: 0.0, windMinMeasured: 28.9, windMaxMeasured: 31.6, rmsPx: null,
    uncertain: true,
    note: 'Hanya ~5 dash terbaca (menumpuk gridline 0.2 kts); slope ±0.0015 — ketidakpastian tinggi' },
  // ---- Figure N-3 (power vessels, sailing vessels & person-powered craft) ----
  { id: 'N3-M1', figure: 'N-3', slope: 0.07895, interceptKts: -0.1823, windMinMeasured: 6.5, windMaxMeasured: 33.8, rmsPx: 0.78 },
  { id: 'N3-M2', figure: 'N-3', slope: 0.06904, interceptKts: -0.0926, windMinMeasured: 6.5, windMaxMeasured: 33.8, rmsPx: 0.87 },
  { id: 'N3-M3', figure: 'N-3', slope: 0.06002, interceptKts: -0.1004, windMinMeasured: 6.5, windMaxMeasured: 33.8, rmsPx: 0.81 },
  { id: 'N3-M4', figure: 'N-3', slope: 0.04001, interceptKts: 0.0034, windMinMeasured: 6.8, windMaxMeasured: 33.8, rmsPx: 0.46 },
  { id: 'N3-M5', figure: 'N-3', slope: 0.0344, interceptKts: 0.0234, windMinMeasured: 7.2, windMaxMeasured: 33.8, rmsPx: 1.68 },
  { id: 'N3-M6', figure: 'N-3', slope: 0.03017, interceptKts: -0.0093, windMinMeasured: 7.2, windMaxMeasured: 32.8, rmsPx: 1.44 },
  { id: 'N3-M7', figure: 'N-3', slope: 0.02298, interceptKts: 0.0975, windMinMeasured: 9.8, windMaxMeasured: 33.8, rmsPx: 0.31,
    note: 'Garis putus-putus' },
  { id: 'N3-M8', figure: 'N-3', slope: 0.01521, interceptKts: 0.1627, windMinMeasured: 6.8, windMaxMeasured: 33.8, rmsPx: 0.96 },
  { id: 'N3-M9', figure: 'N-3', slope: 0.01697, interceptKts: -0.0009, windMinMeasured: 6.8, windMaxMeasured: 33.8, rmsPx: 0.28 },
];

// ============================================================================
// Entri legenda (VERIFIED: sudut divergensi & leeway error tercetak;
// pemetaan lineId = graph-read dari brace "{" + panah legenda)
// ============================================================================

export interface LeewayErrorSubCase {
  /** Label sub-kasus sesuai baris lanjutan legenda (mis. "deceased"). */
  label: string;
  leewayErrorKts: number;
}

export interface IamsarLeewayEntry {
  id: string;
  figure: 'N-2' | 'N-3';
  /** Teks legenda apa adanya (istilah teknis Inggris dari graf). */
  label: string;
  /** Divergensi leeway ±X derajat (tercetak). */
  divergenceDeg: number;
  /** Probable leeway error [X kts] (tercetak); sub-kasus bila legenda memisah. */
  leewayErrorKts: number | LeewayErrorSubCase[];
  /** Garis terukur yang ditunjuk panah legenda (graph-read). */
  lineId: string;
}

export const IAMSAR_LEEWAY_ENTRIES: IamsarLeewayEntry[] = [
  // ---- Figure N-2: Liferafts, survival craft and persons in the water (PIWs) ----
  { id: 'n2-no-ballast-no-canopy-no-drogue', figure: 'N-2', label: 'No ballast, no canopy, no drogue',
    divergenceDeg: 25, leewayErrorKts: 0.25, lineId: 'N2-L1' },
  { id: 'n2-no-ballast-canopy-unknown', figure: 'N-2', label: 'No ballast; canopy unknown, drogue unknown',
    divergenceDeg: 30, leewayErrorKts: 0.35, lineId: 'N2-L2' },
  { id: 'n2-aviation-4-6-person-no-drogue', figure: 'N-2', label: 'Aviation (4–6 person) w/o drogue',
    divergenceDeg: 25, leewayErrorKts: 0.1, lineId: 'N2-L2' },
  { id: 'n2-life-capsule-enclosed', figure: 'N-2', label: 'Life capsule – fully enclosed',
    divergenceDeg: 20, leewayErrorKts: 0.1, lineId: 'N2-L3' },
  { id: 'n2-deep-ballast', figure: 'N-2', label: 'Deep ballast',
    divergenceDeg: 15, leewayErrorKts: 0.2, lineId: 'N2-L4' },
  { id: 'n2-shallow-ballast-no-or-unknown-drogue', figure: 'N-2', label: 'Shallow ballast with no drogue or unknown drogue',
    divergenceDeg: 20, leewayErrorKts: [{ label: 'no drogue', leewayErrorKts: 0.1 }, { label: 'unknown drogue', leewayErrorKts: 0.35 }],
    lineId: 'N2-L4' },
  { id: 'n2-no-ballast-with-canopy-and-drogue', figure: 'N-2', label: 'No ballast, with canopy and drogue',
    divergenceDeg: 30, leewayErrorKts: 0.35, lineId: 'N2-L5' },
  { id: 'n2-aviation-46-person-evac-slide', figure: 'N-2', label: 'Aviation (46-person) Evac/slide',
    divergenceDeg: 15, leewayErrorKts: 0.1, lineId: 'N2-L5' },
  { id: 'n2-sea-rescue-kit', figure: 'N-2', label: 'Sea rescue kit',
    divergenceDeg: 5, leewayErrorKts: 0.1, lineId: 'N2-L5' },
  { id: 'n2-shallow-ballast-with-drogue', figure: 'N-2', label: 'Shallow ballast with drogue',
    divergenceDeg: 20, leewayErrorKts: 0.1, lineId: 'N2-L5' },
  { id: 'n2-shallow-ballast-capsized', figure: 'N-2', label: 'Shallow ballast, capsized',
    divergenceDeg: 10, leewayErrorKts: 0.1, lineId: 'N2-L6' },
  { id: 'n2-piw-survival-suit-or-deceased', figure: 'N-2', label: 'PIW: Survival suit or deceased',
    divergenceDeg: 30, leewayErrorKts: [{ label: 'survival suit', leewayErrorKts: 0.1 }, { label: 'deceased', leewayErrorKts: 0.25 }],
    lineId: 'N2-L7' },
  { id: 'n2-piw-position-gear-unknown', figure: 'N-2', label: 'PIW: Position/survival gear unknown',
    divergenceDeg: 30, leewayErrorKts: 0.35, lineId: 'N2-L9' },
  { id: 'n2-deep-ballast-capsized-swamped', figure: 'N-2', label: 'Deep ballast, capsized/swamped',
    divergenceDeg: 10, leewayErrorKts: 0.1, lineId: 'N2-L8' },
  { id: 'n2-piw-scuba-suit', figure: 'N-2', label: 'PIW: Scuba suit',
    divergenceDeg: 30, leewayErrorKts: 0.15, lineId: 'N2-L8' },
  { id: 'n2-piw-vertical', figure: 'N-2', label: 'PIW: Vertical',
    divergenceDeg: 20, leewayErrorKts: 0.25, lineId: 'N2-L10' },

  // ---- Figure N-3: Power vessels, sailing vessels and person-powered craft ----
  { id: 'n3-raft-with-sail', figure: 'N-3', label: 'Raft (2 inner tubes with frame) with sail',
    divergenceDeg: 35, leewayErrorKts: 0.15, lineId: 'N3-M1' },
  { id: 'n3-sport-boats-cuddy', figure: 'N-3', label: 'Sport boats (4.5–8.5 m, 2–3 m beam) with cuddy cabin or side console, modified V-hull',
    divergenceDeg: 20, leewayErrorKts: 0.1, lineId: 'N3-M2' },
  { id: 'n3-sport-fisher-center-console', figure: 'N-3', label: 'Sport fisher (5–30 m, beam width up to 7.3 m) with center console or walk-around cabin',
    divergenceDeg: 20, leewayErrorKts: 0.1, lineId: 'N3-M2' },
  { id: 'n3-cfv-trollers-sampans-longliners', figure: 'N-3', label: 'Commercial fishing vessels (14–30 m): Trollers/sampans/longliners',
    divergenceDeg: 50, leewayErrorKts: 0.25, lineId: 'N3-M3' },
  { id: 'n3-cfv-gill-netters', figure: 'N-3', label: 'Commercial fishing vessels (14–30 m): Gill-netters',
    divergenceDeg: 35, leewayErrorKts: 0.1, lineId: 'N3-M3' },
  { id: 'n3-cfv-unknown-type', figure: 'N-3', label: 'Commercial fishing vessels (14–30 m): Unknown type',
    divergenceDeg: 50, leewayErrorKts: 0.35, lineId: 'N3-M3' },
  { id: 'n3-sailing-fin-keel-shoal-sails-down', figure: 'N-3', label: 'Sailing vessels with fin keel, shoal draft (< 9 m, sails down)',
    divergenceDeg: 50, leewayErrorKts: 0.25, lineId: 'N3-M4' },
  { id: 'n3-skiff-flat-bottom', figure: 'N-3', label: 'Skiff, flat-bottom (<6 m)',
    divergenceDeg: 20, leewayErrorKts: 0.1, lineId: 'N3-M4' },
  { id: 'n3-skiff-v-hull', figure: 'N-3', label: 'Skiff, V-hull (<6 m)',
    divergenceDeg: 15, leewayErrorKts: 0.1, lineId: 'N3-M5' },
  { id: 'n3-bait-wharf-box-lightly-loaded', figure: 'N-3', label: 'Bait/wharf box lightly loaded (90 kg) (< 6 m)',
    divergenceDeg: 15, leewayErrorKts: 0.1, lineId: 'N3-M5' },
  { id: 'n3-coastal-freighter', figure: 'N-3', label: 'Coastal freighter (≤30 m)',
    divergenceDeg: 50, leewayErrorKts: 0.25, lineId: 'N3-M6' },
  { id: 'n3-coastal-fishing-vessel-12-5m', figure: 'N-3', label: 'Coastal fishing vessel (12.5 m, typical in the western Pacific Ocean)',
    divergenceDeg: 50, leewayErrorKts: 0.1, lineId: 'N3-M7' },
  { id: 'n3-sailing-full-keel-deep-draft', figure: 'N-3', label: 'Sailing vessel, full keel, deep draft (< 9 m)',
    divergenceDeg: 50, leewayErrorKts: 0.25, lineId: 'N3-M7' },
  { id: 'n3-windsurfer', figure: 'N-3', label: 'Windsurfer',
    divergenceDeg: 10, leewayErrorKts: 0.1, lineId: 'N3-M8' },
  { id: 'n3-surfboard-or-sea-kayak', figure: 'N-3', label: 'Surfboard or sea kayak',
    divergenceDeg: 15, leewayErrorKts: [{ label: 'surfboard', leewayErrorKts: 0.25 }, { label: 'sea kayak', leewayErrorKts: 0.1 }],
    lineId: 'N3-M9' },
  { id: 'n3-fv-debris', figure: 'N-3', label: 'F/V debris',
    divergenceDeg: 10, leewayErrorKts: 0.25, lineId: 'N3-M9' },
  { id: 'n3-bait-wharf-box-full', figure: 'N-3', label: 'Bait/wharf box, full (365 kg) or unknown loading',
    divergenceDeg: 35, leewayErrorKts: [{ label: 'full (365 kg)', leewayErrorKts: 0.1 }, { label: 'unknown loading', leewayErrorKts: 0.15 }],
    lineId: 'N3-M9' },
  { id: 'n3-raft-no-sail', figure: 'N-3', label: 'Raft (2 inner tubes with frame) no sail',
    divergenceDeg: 15, leewayErrorKts: 0.1, lineId: 'N3-M9' },
  { id: 'n3-skiff-v-hull-swamped', figure: 'N-3', label: 'Skiff, V-hull, swamped',
    divergenceDeg: 15, leewayErrorKts: 0.1, lineId: 'N3-M9' },
];

// ============================================================================
// Lookup API
// ============================================================================

/** Rentang angin graf N-2/N-3 (sumbu tercetak 0–34 kts). */
export const IAMSAR_LEEWAY_WIND_MIN_KTS = 0;
export const IAMSAR_LEEWAY_WIND_MAX_KTS = 34;

export function getIamsarLeewayEntry(id: string): IamsarLeewayEntry | undefined {
  return IAMSAR_LEEWAY_ENTRIES.find((e) => e.id === id);
}

export function getIamsarLeewayLine(id: string): IamsarLeewayLine | undefined {
  return IAMSAR_LEEWAY_LINES.find((l) => l.id === id);
}

export interface IamsarLeewaySpeedResult {
  entryId: string;
  figure: 'N-2' | 'N-3';
  windKts: number;
  /** Kecepatan leeway dari garis graf (APPROX, baca graf). */
  leewaySpeedKts: number;
  divergenceDeg: number;
  leewayErrorKts: number | LeewayErrorSubCase[];
  lineId: string;
  /** true bila garis sumber berlabel uncertain (dash sparse). */
  uncertain: boolean;
}

/**
 * Kecepatan leeway (kts) untuk satu entri Figure N-2/N-3 pada kecepatan angin
 * tertentu (kts). Di luar rentang graf (0–34 kts) → null (tidak
 * diekstrapolasi); angin negatif → error.
 */
export function lookupIamsarLeewaySpeedKts(
  entryId: string,
  windKts: number,
): IamsarLeewaySpeedResult | null {
  if (!Number.isFinite(windKts) || windKts < 0) {
    throw new Error('Kecepatan angin tidak valid (harus ≥ 0).');
  }
  if (windKts > IAMSAR_LEEWAY_WIND_MAX_KTS) return null;
  const entry = getIamsarLeewayEntry(entryId);
  if (!entry) throw new Error(`Entri leeway tidak dikenal: ${entryId}`);
  const line = getIamsarLeewayLine(entry.lineId);
  if (!line) throw new Error(`Garis leeway tidak dikenal: ${entry.lineId}`);
  return {
    entryId,
    figure: entry.figure,
    windKts,
    leewaySpeedKts: line.slope * windKts + line.interceptKts,
    divergenceDeg: entry.divergenceDeg,
    leewayErrorKts: entry.leewayErrorKts,
    lineId: line.id,
    uncertain: line.uncertain === true,
  };
}

export interface IamsarLeewayVectorResult extends IamsarLeewaySpeedResult {
  /** Arah vektor leeway (derajat true). */
  directionDeg: number;
}

/**
 * Vektor leeway: arah = arah turun-angin (downwind) ± sudut divergensi
 * (sisi dipilih SMC/operator — tidak ada default diam-diam; wajib disuplai).
 * @param downwindDirDeg arah turun-angin (derajat, 0–360).
 * @param side sisi divergensi terhadap turun-angin: 'starboard' (+) atau 'port' (−).
 */
export function computeIamsarLeewayVector(
  entryId: string,
  windKts: number,
  downwindDirDeg: number,
  side: 'port' | 'starboard',
): IamsarLeewayVectorResult | null {
  if (side !== 'port' && side !== 'starboard') {
    throw new Error("Sisi divergensi wajib 'port' atau 'starboard' (keputusan operator).");
  }
  if (!Number.isFinite(downwindDirDeg)) throw new Error('Arah turun-angin tidak valid.');
  const speed = lookupIamsarLeewaySpeedKts(entryId, windKts);
  if (!speed) return null;
  const sign = side === 'starboard' ? 1 : -1;
  let dir = (downwindDirDeg + sign * speed.divergenceDeg) % 360;
  if (dir < 0) dir += 360;
  return { ...speed, directionDeg: dir };
}
