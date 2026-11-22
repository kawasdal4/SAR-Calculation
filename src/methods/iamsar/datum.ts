/**
 * ENGINE DATUM MARINE IAMSAR — sub-tahap 6C.
 *
 * Implementasi worksheet "Datum worksheet (marine environment)"
 * (IAMSAR Vol II 2022, Appendix K, hal. K-13–K-15) dan worksheet
 * "Total probable error of position (E) for land and marine environments"
 * (hal. K-31–K-32), geodesi WGS-84 (Vincenty, src/lib/sar/upsGeodesic.ts).
 *
 * Struktur mengikuti worksheet asli (rujukan baris di komentar):
 *  - A: posisi awal interval drift (LKP/EIP/PD) — input state.
 *  - B: datum time → drift interval (jam) — input state.
 *  - C/D/E: ASW (+ASWDVe), TWC (+TWCe), LW kiri/kanan (+LWe) — hasil
 *    worksheet ASW/WC/TWC/LW (sub-tahap berikutnya) dituang sebagai input,
 *    persis seperti worksheet IAMSAR yang menuangkan nilai antar lembar.
 *  - F: total surface drift = TWC ⊕ LW (vektor) + DVe = √(ASWDVe²+TWCe²+LWe²).
 *  - G: posisi datum kiri/kanan (WGS-84 direct) + DD (inverse).
 *  - E worksheet: X = A.1+A.4+A.5, De = B.1×B.2 (DVe × interval),
 *    Y = C.1+C.4 → E = √(X²+De²+Y²) — memakai fungsi generik computeE
 *    (src/lib/sar/geo.ts, sudah terverifikasi identik App. K-31).
 *  - H: SR = DD/E.
 *
 * GOLDEN: contoh masalah resmi Appendix Q (F/V SAMPLE, hal. Q-1…Q-10):
 * LKP 37-10N 065-45W @ 252145Z → datum kiri 37-48.7N 065-26.3W, kanan
 * 37-39.6N 064-40.5W; DD 37.5 NM; E = 31.67 NM; SR = 1.18. Uji:
 * tests/methods/iamsarDatum.test.ts.
 *
 * ATURAN: engine menghitung tanpa pembulatan antara (worksheet kertas
 * membulatkan DVe 0.597 → 0.6 sebelum dikali — hasil kertas dapat beda
 * ~0.5%); tidak ada nilai yang dikarang di luar tabel/worksheet.
 */
import type { LatLng } from '../../lib/sar/geo';
import { addVectors, computeE, normalizeAngle, type EResult, type Vector } from '../../lib/sar/geo';
import { upsDirect, upsInverse } from '../../lib/sar/upsGeodesic';

// ============================================================================
// F.4 — Total probable drift velocity error (DVe)
// ============================================================================

export interface DveInput {
  /** Probable error drift velocity akibat ASW — kts (line C.2). */
  aswdVeKts: number;
  /** Probable total water current error TWCe — kts (line D.2). */
  twcErrorKts: number;
  /** Probable leeway error LWe — kts (line E.2). */
  lwErrorKts: number;
}

/** DVe = √(ASWDVe² + TWCe² + LWe²) — kts (Datum worksheet line F.4). */
export function computeDVe(input: DveInput): number {
  const { aswdVeKts, twcErrorKts, lwErrorKts } = input;
  return Math.sqrt(aswdVeKts ** 2 + twcErrorKts ** 2 + lwErrorKts ** 2);
}

// ============================================================================
// E worksheet B — Total probable drift error (De)
// ============================================================================

/** De = drift interval (jam) × DVe (kts) — NM (E worksheet line B.1–B.3). */
export function computeDe(driftIntervalHours: number, dveKts: number): number {
  if (driftIntervalHours < 0 || dveKts < 0) {
    throw new Error('De: drift interval & DVe tidak boleh negatif.');
  }
  return driftIntervalHours * dveKts;
}

// ============================================================================
// E worksheet A — Probable initial position error (X)
// ============================================================================

export interface InitialPositionErrorInput {
  /** A.1 — fix error (Table N-1 atau N-2) — NM. */
  fixErrorNm: number;
  /** A.2 — laju kesalahan DR (Table N-3) — persen (0 bila bukan DR). */
  drRatePct?: number;
  /** A.3 — jarak DR sejak fix terakhir — NM. */
  drDistanceNm?: number;
  /** A.5 — glide distance (pesawat/parasut, arah turun tak diketahui) — NM. */
  glideDistanceNm?: number;
}

/**
 * X = A.1 + A.4 + A.5 (A.4 = laju DR% × jarak DR) — NM (line A.6).
 * Bila posisi awal interval = datum sebelumnya, pakai E lembar sebelumnya
 * sebagai X (aturan line A.6 alt.) — di state aplikasi, bukan di sini.
 */
export function computeInitialPositionError(input: InitialPositionErrorInput): number {
  const { fixErrorNm, drRatePct = 0, drDistanceNm = 0, glideDistanceNm = 0 } = input;
  if (fixErrorNm < 0 || drRatePct < 0 || drDistanceNm < 0 || glideDistanceNm < 0) {
    throw new Error('X: komponen error tidak boleh negatif.');
  }
  const drErrorNm = (drRatePct / 100) * drDistanceNm; // A.4 = A.2 × A.3
  return fixErrorNm + drErrorNm + glideDistanceNm;
}

// ============================================================================
// E worksheet C — Probable search facility position error (Y)
// ============================================================================

export interface SearchFacilityErrorInput {
  /** C.1 — fix error unit pencari (Table N-1 atau N-2) — NM. */
  fixErrorNm: number;
  /** C.2 — laju kesalahan DR (Table N-3) — persen. */
  drRatePct?: number;
  /** C.3 — jarak DR sejak fix terakhir — NM. */
  drDistanceNm?: number;
}

/** Y = C.1 + C.4 (C.4 = laju DR% × jarak DR) — NM (line C.5). */
export function computeSearchFacilityError(input: SearchFacilityErrorInput): number {
  const { fixErrorNm, drRatePct = 0, drDistanceNm = 0 } = input;
  if (fixErrorNm < 0 || drRatePct < 0 || drDistanceNm < 0) {
    throw new Error('Y: komponen error tidak boleh negatif.');
  }
  const drErrorNm = (drRatePct / 100) * drDistanceNm; // C.4 = C.2 × C.3
  return fixErrorNm + drErrorNm;
}

// ============================================================================
// F — Total surface drift (TWC ⊕ LW) & jarak drift
// ============================================================================

export interface SurfaceDriftInput {
  /** Total water current — line D.1. */
  twc: Vector;
  /** Leeway kiri downwind — line E.1. */
  lwLeft: Vector;
  /** Leeway kanan downwind — line E.2. */
  lwRight: Vector;
}

export interface DriftBranch {
  /** Arah drift — °T (line F.1). */
  dirDegT: number;
  /** Kecepatan drift — kts (line F.2). */
  speedKts: number;
  /** Jarak drift = kecepatan × interval — NM (line F.3). */
  distNm: number;
}

export interface SurfaceDriftResult {
  left: DriftBranch;
  right: DriftBranch;
}

/**
 * Total surface drift = TWC ⊕ LW (line F: "add Total water current and
 * Leeway vectors") — kiri & kanan downwind. Jarak = kecepatan × drift
 * interval (line F.3).
 */
export function computeSurfaceDrift(input: SurfaceDriftInput, driftIntervalHours: number): SurfaceDriftResult {
  if (driftIntervalHours < 0) {
    throw new Error('Drift interval tidak boleh negatif.');
  }
  const left = addVectors(input.twc, input.lwLeft);
  const right = addVectors(input.twc, input.lwRight);
  return {
    left: { dirDegT: normalizeAngle(left.dir), speedKts: left.mag, distNm: left.mag * driftIntervalHours },
    right: { dirDegT: normalizeAngle(right.dir), speedKts: right.mag, distNm: right.mag * driftIntervalHours },
  };
}

// ============================================================================
// G — Posisi datum (WGS-84) & divergence distance
// ============================================================================

/** G.1/G.2 — proyeksikan posisi awal sepanjang drift (Vincenty direct). */
export function computeDatumPositions(
  startPos: LatLng,
  left: DriftBranch,
  right: DriftBranch,
): { datumLeft: LatLng; datumRight: LatLng } {
  return {
    datumLeft: upsDirect(startPos, left.dirDegT, left.distNm),
    datumRight: upsDirect(startPos, right.dirDegT, right.distNm),
  };
}

/** G.3 — Divergence distance DD antara datum kiri & kanan (NM, WGS-84). */
export function computeDivergenceDistanceNm(datumLeft: LatLng, datumRight: LatLng): number {
  return upsInverse(datumLeft, datumRight).distanceNm;
}

// ============================================================================
// Worksheet penuh A → H
// ============================================================================

export interface MarineDatumInput {
  /** A.3 — posisi awal interval drift (LKP/EIP/PD). */
  startPos: LatLng;
  /** B.2 — drift interval — jam (dari A.2 vs B.1; dari state). */
  driftIntervalHours: number;
  /** C.2 — ASWDVe — kts (hasil worksheet ASW). */
  aswdVeKts: number;
  /** D — TWC set/drift + TWCe (hasil worksheet TWC). */
  twc: { dirDegT: number; speedKts: number; errorKts: number };
  /** E — LW kiri/kanan + LWe (hasil worksheet LW). */
  lw: {
    left: { dirDegT: number; speedKts: number };
    right: { dirDegT: number; speedKts: number };
    errorKts: number;
  };
  /** E worksheet A — komponen X (fix error dsb.). */
  initial: InitialPositionErrorInput;
  /** E worksheet C — komponen Y (unit pencari). */
  searchFacility: SearchFacilityErrorInput;
}

export interface MarineDatumResult {
  driftIntervalHours: number;
  /** F.4 — kts. */
  dveKts: number;
  /** E worksheet B.3 — NM. */
  deNm: number;
  /** E worksheet A.6 — NM. */
  xNm: number;
  /** E worksheet C.5 — NM. */
  yNm: number;
  /** E worksheet D — hasil computeE (X, De, Y). */
  e: EResult;
  /** F.1–F.3 — drift kiri & kanan. */
  drift: SurfaceDriftResult;
  /** G.1/G.2 — posisi datum (WGS-84). */
  datumLeft: LatLng;
  datumRight: LatLng;
  /** G.3 — NM. */
  ddNm: number;
  /** H.3 — SR = DD/E (null bila E = 0). */
  sr: number | null;
}

/**
 * Worksheet Datum (marine) A→H + worksheet E terlampir — satu panggilan
 * dari posisi awal sampai SR. Posisi datum & DD memakai WGS-84 Vincenty
 * (upsGeodesic) sesuai aturan geodesi profil IAMSAR.
 */
export function computeMarineDatum(input: MarineDatumInput): MarineDatumResult {
  const dveKts = computeDVe({
    aswdVeKts: input.aswdVeKts,
    twcErrorKts: input.twc.errorKts,
    lwErrorKts: input.lw.errorKts,
  });
  const deNm = computeDe(input.driftIntervalHours, dveKts);
  const xNm = computeInitialPositionError(input.initial);
  const yNm = computeSearchFacilityError(input.searchFacility);
  const e = computeE({ X: xNm, De: deNm, Y: yNm });

  const drift = computeSurfaceDrift(
    {
      twc: { dir: input.twc.dirDegT, mag: input.twc.speedKts },
      lwLeft: { dir: input.lw.left.dirDegT, mag: input.lw.left.speedKts },
      lwRight: { dir: input.lw.right.dirDegT, mag: input.lw.right.speedKts },
    },
    input.driftIntervalHours,
  );
  const { datumLeft, datumRight } = computeDatumPositions(input.startPos, drift.left, drift.right);
  const ddNm = computeDivergenceDistanceNm(datumLeft, datumRight);
  const sr = e.E > 0 ? ddNm / e.E : null;

  return {
    driftIntervalHours: input.driftIntervalHours,
    dveKts,
    deNm,
    xNm,
    yNm,
    e,
    drift,
    datumLeft,
    datumRight,
    ddNm,
    sr,
  };
}
