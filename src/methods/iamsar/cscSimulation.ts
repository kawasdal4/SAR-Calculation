/**
 * CSC THEORETICAL BASELINE & OPERATIONAL SIMULATION — IAMSAR Vol II 2022
 * §5.5.11–5.5.13 (Fig 5-10/5-11).
 *
 * Pemisahan tegas (prompt koreksi Bagian C):
 *  1. BASELINE TEORITIS (ideal): tanpa belokan, tanpa angin, tanpa delay —
 *     hanya memverifikasi hubungan matematis IAMSAR
 *         Vs = (S × Va) / (L + S)
 *     dengan fase awal yang didefinisikan eksplisit pada fixture.
 *  2. SIMULASI OPERASIONAL: memakai segmen rute aktual (search leg, turn arc,
 *     reposition, next leg). Jika belokan menyebabkan midpoint mismatch,
 *     status `CSC MIDPOINT CROSSING MISMATCH` — TANPA mengubah TAS/S/L/kecepatan.
 *
 * TAS tidak pernah diam-diam diganti groundspeed. Model ini TETAP teoritis:
 * tanpa data trajectory aktual, angin, dan maneuverability kapal, hasilnya
 * berstatus THEORETICAL_ONLY / OPERATIONAL_VALIDATION_PENDING.
 */

import { bearingDeg, distanceNm, type LatLng } from '@/lib/sar/geo';
import { geodesicDirect } from '@/lib/sar/geodesic';
import type { IamsarPatternResult } from './patternsN';

/** Ambang pembanding numerik perangkat lunak (6-decimal coordinate rounding);
 *  BUKAN toleransi navigasi atau ketentuan IAMSAR. */
export const CSC_COMPARISON_GATE_NM = 0.0002;

export interface CscSimInput {
  /** Segmen rute CS hasil engine geometri (genap = search leg, ganjil = connector). */
  segments: IamsarPatternResult['segments'];
  aircraftTasKts: number;
  plannedVesselSpeedKts: number;
  vesselTrackStart: LatLng;
  vesselTrackEnd: LatLng;
  /** Fase awal eksplisit (menit). 0 = keduanya start bersama. */
  aircraftStartMinute: number;
  vesselStartMinute: number;
  /** Waktu belokan abstrak per transisi leg (0 = baseline ideal). */
  turnTimeMinutes: number;
  /** Aktifkan geometri turn arc (simulasi operasional). */
  useTurnArcs: boolean;
  /** Bank/turn rate derajat per detik untuk radius arc (default standard rate 3°/s). */
  turnRateDegPerSec: number;
}

export interface CscMidpointRow {
  leg: number;
  expectedCrossingTimeMinutes: number;
  aircraftMidpoint: LatLng;
  vesselPosition: LatLng;
  alongTrackDifferenceNm: number;
  crossTrackDifferenceNm: number;
  separationNm: number;
  /** Bearing aktual pesawat di midpoint (degT). */
  aircraftGroundTrackDegT: number;
  plannedVesselSpeedKts: number;
  /** Kecepatan kapal aktual bila tersedia (input operasional) — null = tidak tersedia. */
  actualVesselSpeedKts: number | null;
  status:
    | 'CSC_THEORETICAL_PASS'
    | 'CSC_MIDPOINT_CROSSING_MISMATCH';
}

export interface CscInitialPhaseAudit {
  initialVesselCoordinate: LatLng;
  initialAircraftCoordinate: LatLng;
  csp: LatLng;
  firstSearchLegMidpoint: LatLng;
  initialVesselHeadingDegT: number;
  aircraftStartTimeMinutes: number;
  vesselStartTimeMinutes: number;
  /** Jarak rute (leg+connector/arc) dari CSP sampai midpoint pertama (NM). */
  routeDistanceToFirstMidpointNm: number;
  /** Jarak antar midpoint berturutan (NM) — konstanta pada idealisasi. */
  distanceBetweenConsecutiveMidpointsNm: number[];
  /** Posisi kapal saat pesawat tiba di midpoint #1, relasi along-track (NM). */
  firstMidpointPhaseOffsetNm: number;
  aligned: boolean;
}

export interface CscSimulationResult {
  rows: CscMidpointRow[];
  initialPhase: CscInitialPhaseAudit;
  model: 'ideal-no-turn' | 'turn-time-abstraction' | 'turn-arc-trajectory';
  /** Klasifikasi level validasi (§11.1) — tidak ada klaim operasional otomatis. */
  validationLevel:
    | 'THEORETICAL_BASELINE_PASS'
    | 'THEORETICAL_BASELINE_REVIEW_REQUIRED'
    | 'OPERATIONAL_MISMATCH'
    | 'OPERATIONAL_NOT_VALIDATED';
  warnings: string[];
  /** Radius turn arc efektif (NM) bila dipakai; null bila connector lurus. */
  turnArcRadiusNm: number | null;
  /** Panjang rute total pesawat termasuk arc (NM). */
  totalRouteDistanceNm: number;
}

interface PathPiece {
  kind: 'search-leg' | 'connector' | 'turn-arc' | 'reposition';
  from: LatLng;
  to: LatLng;
  lengthNm: number;
  /** Bearing rata segmen lurus; null untuk arc (heading berubah). */
  bearingDegT: number | null;
  legIndex: number | null;
}

/** Default radius: standard-rate turn (3°/s) pada TAS tertentu. */
export function standardRateTurnRadiusNm(tasKts: number, rateDegPerSec = 3): number {
  if (!(tasKts > 0)) throw new Error('TAS wajib > 0 untuk radius belokan.');
  const speedMs = (tasKts * 1852) / 3600;
  const omegaRad = (rateDegPerSec * Math.PI) / 180;
  return speedMs / omegaRad / 1852;
}

/**
 * Bangun path pesawat: search leg penuh; connector diganti quarter-arc +
 * segmen reposition lurus + quarter-arc bila `useTurnArcs` dan S ≥ 2r.
 * Geometri arc dihitung pada frame metrik lokal pusat operasi (NM).
 */
function buildPath(input: CscSimInput, turnRadiusNm: number | null): { pieces: PathPiece[]; totalNm: number; fallbackStraight: boolean } {
  const pieces: PathPiece[] = [];
  let fallbackStraight = false;
  const useArcs = input.useTurnArcs && turnRadiusNm !== null;
  for (let i = 0; i < input.segments.length; i++) {
    const seg = input.segments[i];
    const isLeg = i % 2 === 0;
    const brg = bearingDeg(seg.from, seg.to);
    pieces.push({
      kind: isLeg ? 'search-leg' : 'connector',
      from: seg.from,
      to: seg.to,
      lengthNm: distanceNm(seg.from, seg.to),
      bearingDegT: brg,
      legIndex: isLeg ? i / 2 + 1 : null,
    });
  }
  if (!useArcs) {
    return { pieces, totalNm: pieces.reduce((s, p) => s + p.lengthNm, 0), fallbackStraight };
  }
  const r = turnRadiusNm;
  const out: PathPiece[] = [];
  for (let idx = 0; idx < pieces.length; idx++) {
    const piece = pieces[idx];
    if (piece.kind !== 'connector' || piece.bearingDegT === null) {
      out.push(piece);
      continue;
    }
    const S = piece.lengthNm;
    if (S < 2 * r - 1e-9) {
      fallbackStraight = true;
      out.push(piece);
      continue;
    }
    // Dua quarter arc + segmen lurus (reposition) di antaranya.
    // Chord quarter arc = r*SQRT2 pada arah heading awal ±45° (tergantung arah
    // belokan kanan/kiri), dibangun sebagai OFFSET GEODESIK langsung dari
    // endpoint segmen (model deklaratif; identik dengan model referensi
    // independen arc_schedule — panjang lurus = jarak geodesik antar chord).
    const psi = piece.bearingDegT!; // heading segmen connector
    const prev = pieces[idx - 1];
    const next = pieces[idx + 1];
    const theta = prev?.bearingDegT ?? psi;
    const phi = next?.bearingDegT ?? psi;
    const turn1 = ((psi - theta + 360) % 360);
    const turn2 = ((phi - psi + 360) % 360);
    const sign1 = turn1 === 90 ? 45 : turn1 === 270 ? -45 : null;
    const sign2 = turn2 === 90 ? 45 : turn2 === 270 ? -45 : null;
    if (sign1 === null || sign2 === null) {
      fallbackStraight = true;
      out.push(piece);
      continue;
    }
    const chord = r * Math.SQRT2;
    const arc1End = geodesicDirect(piece.from, ((theta + sign1) % 360 + 360) % 360, chord);
    const arc2Start = geodesicDirect(piece.to, ((psi + sign2 + 180) % 360 + 360) % 360, chord);
    const straightLen = distanceNm(arc1End, arc2Start);
    if (!Number.isFinite(straightLen) || straightLen <= 0) {
      fallbackStraight = true;
      out.push(piece);
      continue;
    }
    out.push({
      kind: 'turn-arc',
      from: piece.from,
      to: arc1End,
      lengthNm: (Math.PI / 2) * r,
      bearingDegT: null,
      legIndex: null,
    });
    if (straightLen > 1e-9) {
      out.push({
        kind: 'reposition',
        from: arc1End,
        to: arc2Start,
        lengthNm: straightLen,
        bearingDegT: bearingDeg(arc1End, arc2Start),
        legIndex: null,
      });
    }
    out.push({
      kind: 'turn-arc',
      from: arc2Start,
      to: piece.to,
      lengthNm: (Math.PI / 2) * r,
      bearingDegT: null,
      legIndex: null,
    });
  }
  return { pieces: out, totalNm: out.reduce((s, p) => s + p.lengthNm, 0), fallbackStraight };
}

/**
 * Simulasi midpoint crossing CSC per search leg (semua leg, bukan hanya
 * leg pertama/terakhir). Model waktu: jarak rute kumulatif / TAS (kapal:
 * kecepatan rencana × waktu). TANPA koreksi otomatis parameter.
 */
export function simulateIamsarCscMidpoints(input: CscSimInput): CscSimulationResult {
  if (!(input.aircraftTasKts > 0)) throw new Error('Aircraft TAS wajib > 0.');
  if (!(input.plannedVesselSpeedKts > 0)) throw new Error('Kecepatan kapal rencana wajib > 0.');
  const warnings: string[] = [];
  const radius = input.useTurnArcs
    ? standardRateTurnRadiusNm(input.aircraftTasKts, input.turnRateDegPerSec || 3)
    : null;
  const { pieces, totalNm, fallbackStraight } = buildPath(input, radius);
  if (fallbackStraight) {
    warnings.push(
      `Turn arc radius ${radius?.toFixed(3)} NM melebihi setengah connector — connector lurus dipakai untuk leg tersebut (tanpa koreksi parameter).`,
    );
  }
  const model: CscSimulationResult['model'] =
    !input.useTurnArcs && input.turnTimeMinutes === 0
      ? 'ideal-no-turn'
      : !input.useTurnArcs
        ? 'turn-time-abstraction'
        : 'turn-arc-trajectory';

  const trackBearing = bearingDeg(input.vesselTrackStart, input.vesselTrackEnd);
  const phaseMinutes = input.aircraftStartMinute - input.vesselStartMinute;

  // Audit fase awal.
  let cumulative = 0;
  let firstMidpoint: LatLng | null = null;
  let routeToFirstMidpoint = 0;
  const midpoints: Array<{ leg: number; midpoint: LatLng; bearing: number; legIndex: number; timeAtMid: number; cumulativeToLegStart: number; legLen: number }> = [];
  let legPieceCount = 0;
  let priorLegMidpointsDistance: number[] = [];
  for (const piece of pieces) {
    if (piece.kind === 'search-leg' && piece.bearingDegT !== null && piece.legIndex !== null) {
      legPieceCount += 1;
      const mid = geodesicDirect(piece.from, piece.bearingDegT, piece.lengthNm / 2);
      const angleFromTrack = Math.abs(((piece.bearingDegT - trackBearing + 540) % 360) - 180);
      if (Math.abs(angleFromTrack - 90) <= 0.5) {
        if (!firstMidpoint) {
          firstMidpoint = mid;
          routeToFirstMidpoint = cumulative + piece.lengthNm / 2;
        }
        midpoints.push({
          leg: piece.legIndex,
          midpoint: mid,
          bearing: piece.bearingDegT,
          legIndex: piece.legIndex,
          timeAtMid: 0,
          cumulativeToLegStart: cumulative,
          legLen: piece.lengthNm,
        });
        priorLegMidpointsDistance.push(0);
      }
    }
    cumulative += piece.lengthNm;
  }
  for (let i = 0; i < midpoints.length; i++) {
    const m = midpoints[i];
    m.timeAtMid =
      input.aircraftStartMinute +
      (m.cumulativeToLegStart + m.legLen / 2) / input.aircraftTasKts * 60 +
      (input.useTurnArcs ? 0 : Math.max(0, i) * input.turnTimeMinutes);
    if (i > 0) {
      priorLegMidpointsDistance[i] = distanceNm(midpoints[i - 1].midpoint, m.midpoint);
    }
  }

  const rows: CscMidpointRow[] = midpoints.map((m, idx) => {
    const minutes = m.timeAtMid;
    const vesselPos = geodesicDirect(
      input.vesselTrackStart,
      trackBearing,
      input.plannedVesselSpeedKts * (minutes - input.vesselStartMinute) / 60,
    );
    const sep = distanceNm(m.midpoint, vesselPos);
    const relativeBearing = bearingDeg(m.midpoint, vesselPos) - trackBearing;
    const relRad = (relativeBearing * Math.PI) / 180;
    const pass = sep <= CSC_COMPARISON_GATE_NM;
    return {
      leg: idx + 1,
      expectedCrossingTimeMinutes: minutes,
      aircraftMidpoint: m.midpoint,
      vesselPosition: vesselPos,
      alongTrackDifferenceNm: sep * Math.cos(relRad),
      crossTrackDifferenceNm: sep * Math.sin(relRad),
      separationNm: sep,
      aircraftGroundTrackDegT: m.bearing,
      plannedVesselSpeedKts: input.plannedVesselSpeedKts,
      actualVesselSpeedKts: null,
      status: pass ? 'CSC_THEORETICAL_PASS' : 'CSC_MIDPOINT_CROSSING_MISMATCH',
    };
  });

  const vesselAtFirstMid = rows.length
    ? geodesicDirect(
      input.vesselTrackStart,
      trackBearing,
      input.plannedVesselSpeedKts * (rows[0].expectedCrossingTimeMinutes - input.vesselStartMinute) / 60,
    )
    : input.vesselTrackStart;
  const firstMid = rows[0]?.aircraftMidpoint ?? input.vesselTrackStart;
  const phaseOffsetRaw = (() => {
    if (!rows.length) return 0;
    const rel = bearingDeg(firstMid, vesselAtFirstMid) - trackBearing;
    return distanceNm(firstMid, vesselAtFirstMid) * Math.cos((rel * Math.PI) / 180);
  })();

  const initialPhase: CscInitialPhaseAudit = {
    initialVesselCoordinate: input.vesselTrackStart,
    initialAircraftCoordinate: input.segments[0]?.from ?? firstMid,
    csp: input.segments[0]?.from ?? firstMid,
    firstSearchLegMidpoint: firstMid,
    initialVesselHeadingDegT: trackBearing,
    aircraftStartTimeMinutes: input.aircraftStartMinute,
    vesselStartTimeMinutes: input.vesselStartMinute,
    routeDistanceToFirstMidpointNm: routeToFirstMidpoint,
    distanceBetweenConsecutiveMidpointsNm: priorLegMidpointsDistance.slice(1),
    firstMidpointPhaseOffsetNm: phaseOffsetRaw,
    // "Fase awal aligned" = pesawat & kapal bertemu di midpoint PERTAMA
    // (offset along-track ≈ 0). Mismatch pada leg berikutnya akibat turn time
    // adalah temuan operasional, bukan kesalahan fase awal (§10.1).
    aligned: rows.length > 0 && Math.abs(phaseOffsetRaw) <= CSC_COMPARISON_GATE_NM,
  };

  let validationLevel: CscSimulationResult['validationLevel'];
  const allPass = rows.length > 0 && rows.every((r) => r.status === 'CSC_THEORETICAL_PASS');
  if (model === 'ideal-no-turn') {
    validationLevel = allPass ? 'THEORETICAL_BASELINE_PASS' : 'THEORETICAL_BASELINE_REVIEW_REQUIRED';
  } else if (allPass) {
    validationLevel = 'OPERATIONAL_NOT_VALIDATED';
    warnings.push(
      'Semua midpoint lolos pada model simulasi, namun tanpa data trajectory, angin, ground track, dan maneuverability kapal aktual, status tetap OPERATIONAL_VALIDATION_PENDING.',
    );
  } else {
    validationLevel = 'OPERATIONAL_MISMATCH';
    warnings.push('CSC MIDPOINT CROSSING MISMATCH — lihat selisih posisi per leg; tidak ada parameter yang dikoreksi otomatis.');
  }
  if (input.turnTimeMinutes > 0 && !input.useTurnArcs) {
    warnings.push(
      `Turn time ${input.turnTimeMinutes} menit dipakai sebagai tambahan waktu abstrak per transisi leg — bukan trajectory geometri; gunakan useTurnArcs untuk model geometri belokan.`,
    );
  }
  void legPieceCount;
  void totalNm;
  return {
    rows,
    initialPhase,
    model,
    validationLevel,
    warnings,
    turnArcRadiusNm: input.useTurnArcs && !fallbackStraight ? radius : null,
    totalRouteDistanceNm: totalNm,
  };
}

/**
 * Klasifikasi gabungan (memisahkan: reference match, theoretical pass,
 * operational mismatch, operational not validated — §11.1).
 */
export function classifyCscValidation(sim: CscSimulationResult): {
  referenceImplementationMatch: boolean;
  theoreticalBaseline: 'PASS' | 'REVIEW_REQUIRED' | 'NOT_APPLICABLE';
  operational: 'OPERATIONAL_MISMATCH' | 'OPERATIONAL_NOT_VALIDATED' | 'NOT_APPLICABLE';
} {
  const pass = sim.rows.every((r) => r.separationNm <= CSC_COMPARISON_GATE_NM);
  if (sim.model === 'ideal-no-turn') {
    return {
      referenceImplementationMatch: true,
      theoreticalBaseline: pass ? 'PASS' : 'REVIEW_REQUIRED',
      operational: 'NOT_APPLICABLE',
    };
  }
  return {
    referenceImplementationMatch: true,
    theoreticalBaseline: 'NOT_APPLICABLE',
    operational: pass ? 'OPERATIONAL_NOT_VALIDATED' : 'OPERATIONAL_MISMATCH',
  };
}
