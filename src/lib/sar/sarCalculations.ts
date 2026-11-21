/**
 * Search and Rescue calculation engine
 * Implements worksheets from Appendix K (Determining Datum) and Appendix L (Search planning)
 *
 * Calculations follow the referenced SAR planning formulas.
 * Wind directions use meteorological convention (direction FROM which wind blows, in °T).
 * Current/leeway directions use the oceanographic convention (direction TOWARD which current flows).
 */

/**
 * TAHAP 3: bagian spesifik AusSAR dipindah ke src/methods/aussar/ (leeway
 * I-1/I-2, WC Figure I-1, WS1+Table J, sweep width ad-hoc) dan utilitas
 * generik ke ./geo.ts. Re-export di bawah menjaga seluruh impor lama agar
 * perilaku mode AusSAR IDENTIK (dibekukan tests/baseline).
 */
export * from './geo';
export * from '../../methods/aussar/calculations';
import { normalizeAngle, addVectors, distanceNm, project } from './geo';
import type { Vector, LatLng } from './geo';

// ============================================================================
// AVERAGE WIND ALOFT (AWA) WORKSHEET - Appendix K-10
// ============================================================================

export interface AWAObservation {
  /** Observation altitude in feet. `altObs` is kept for older saved worksheets. */
  altitudeFt?: number;
  altObs?: string;
  /** Legacy saved fields; when altitudeFt/altObs are missing, altLow is used as the observation level. */
  altLow?: number;
  altHigh?: number;
  windDirFrom: number;
  windSpeed: number;
}

export interface AWAResult {
  totalAltLossKft: number;
  totalWindVector: Vector;
  awaDirFrom: number;
  awaSpeed: number;
  vectorSumKts: number;
  directionDefined: boolean;
  isValid: boolean;
  errors: string[];
  rows: Array<{
    inputIndex: number;
    altitudeFt: number;
    intervalLowFt: number | null;
    intervalHighFt: number | null;
    altitudeKft: number;
    windDirFrom: number;
    windSpeed: number;
    contribution: Vector;
    contributionKts: number;
    eastComponent: number;
    northComponent: number;
  }>;
}

/**
 * Parse ketinggian (feet) dari angka atau teks bebas — AI kadang mengirim
 * altObs "Surface" (bukan "0") atau distressAltFt sebagai string "10000";
 * sebelumnya Number("Surface") → NaN membuat computeAWA menolak SELURUH
 * perhitungan (semua kolom worksheet jadi "—"). Bentuk yang dikenali:
 * 0/"Surface"/"permukaan" → 0, "FL090" → 9000, "3.000 ft"/"3,000 feet" → 3000,
 * "3000" → 3000. Selain itu NaN.
 */
export function parseAltitudeFt(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : Number.NaN;
  if (typeof value !== 'string') return Number.NaN;
  const text = value.trim().toLowerCase();
  if (!text) return Number.NaN;
  if (/^(surface|permukaan|sea level|mds)(\s|$)/.test(text)) return 0;
  const flMatch = text.match(/^fl\s*0*(\d{1,3})$/);
  if (flMatch) return Number(flMatch[1]) * 100;
  // Buang satuan lalu pemisah ribuan ("3.000 ft" → 3000); ketinggian pengamatan
  // selalu bilangan bulat feet, jadi pemisah desimal tidak dipakai di sini.
  const cleaned = text.replace(/ft|feet|kaki/g, '').replace(/[.\s,]/g, '');
  return /^\d+$/.test(cleaned) ? Number(cleaned) : Number.NaN;
}

/**
 * Normalisasi baris angin AWA hasil AI/ekstraksi ke bentuk worksheet yang aman:
 * altObs diparse (parseAltitudeFt — "Surface"/"3000 FT"/FL → angka), baris tak
 * valid dibuang, duplikat altitude didedup, hasil urut naik. Tanpa ini SATU
 * baris rusak membuat computeAWA menolak seluruh perhitungan sehingga kolom
 * "Altitude interval (A)", "Thousands of feet", dan hasil AWA kosong semua
 * (bug soal kasus FULL EXERCISE SRX48: isian altitude interval tidak masuk
 * worksheet AWA meski tabel angin ada di soal).
 */
export function normalizeAwaWindRows(
  rows: unknown,
): Array<{ altObs: string; windDirFrom: number; windSpeed: number }> {
  if (!Array.isArray(rows)) return [];
  const seenAltitudes = new Set<number>();
  const normalized: Array<{ altObs: string; windDirFrom: number; windSpeed: number }> = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as Record<string, unknown>;
    const altitude = parseAltitudeFt(row['altObs'] ?? row['altitudeFt'] ?? row['altLow']);
    const dir = Number(row['windDirFrom']);
    const speed = Number(row['windSpeed'] ?? row['windSpeedKts']);
    if (!Number.isFinite(altitude) || altitude < 0 || altitude > 80000) continue;
    if (!Number.isFinite(dir) || dir < 0 || dir > 360) continue;
    if (!Number.isFinite(speed) || speed < 0 || speed > 250) continue;
    if (seenAltitudes.has(altitude)) continue;
    seenAltitudes.add(altitude);
    normalized.push({ altObs: String(altitude), windDirFrom: dir, windSpeed: speed });
  }
  return normalized.sort((a, b) => Number(a.altObs) - Number(b.altObs));
}

export function computeAWA(observations: AWAObservation[], targetAltitudeFt: number): AWAResult {
  const emptyResult = (errors: string[]): AWAResult => ({
    totalAltLossKft: 0,
    totalWindVector: { dir: 0, mag: 0 },
    awaDirFrom: 0,
    awaSpeed: 0,
    vectorSumKts: 0,
    directionDefined: false,
    isValid: false,
    errors,
    rows: [],
  });
  const errors: string[] = [];

  // Target bisa datang sebagai string dari state tersimpan/argumen AI — koerce
  // di sini agar satu titik masuk menoleransi bentuk apa pun.
  const targetAltitude = parseAltitudeFt(targetAltitudeFt);
  if (!Number.isFinite(targetAltitude) || targetAltitude <= 0) {
    errors.push('Ketinggian target harus lebih besar dari 0 ft.');
  }
  if (!Array.isArray(observations) || observations.length === 0) {
    errors.push('Tambahkan data pengamatan angin terlebih dahulu.');
    return emptyResult(errors);
  }

  const parsed = observations.map((obs, inputIndex) => {
    const hasAltitudeText = typeof obs.altObs === 'string';
    const altitudeValue = hasAltitudeText
      ? parseAltitudeFt(obs.altObs)
      : Number.isFinite(obs.altitudeFt) ? obs.altitudeFt as number : obs.altLow ?? Number.NaN;
    const altitudeValid = Number.isFinite(altitudeValue) && altitudeValue >= 0;
    const directionValid = Number.isFinite(obs.windDirFrom) && obs.windDirFrom >= 0 && obs.windDirFrom <= 360;
    const speedValid = Number.isFinite(obs.windSpeed) && obs.windSpeed >= 0;

    if (!altitudeValid) errors.push(`Baris ${inputIndex + 1}: altitude harus angka >= 0 ft.`);
    if (!directionValid) errors.push(`Baris ${inputIndex + 1}: arah angin harus 000–360°T.`);
    if (!speedValid) errors.push(`Baris ${inputIndex + 1}: kecepatan angin harus angka >= 0 kts.`);

    return {
      inputIndex,
      altitudeFt: altitudeValid ? altitudeValue : Number.NaN,
      windDirFrom: directionValid ? normalizeAngle(obs.windDirFrom) : Number.NaN,
      windSpeed: speedValid ? obs.windSpeed : Number.NaN,
    };
  });

  const validLevels = parsed.filter((row) => Number.isFinite(row.altitudeFt)).sort((a, b) => a.altitudeFt - b.altitudeFt);
  for (let i = 1; i < validLevels.length; i += 1) {
    if (validLevels[i].altitudeFt === validLevels[i - 1].altitudeFt) {
      errors.push(`Altitude ${validLevels[i].altitudeFt} ft terduplikasi; setiap level harus unik.`);
    }
  }
  if (!validLevels.some((row) => row.altitudeFt === 0)) {
    errors.push('Data harus mencakup pengamatan Surface / 0 ft.');
  }
  if (
    Number.isFinite(targetAltitude) &&
    targetAltitude > 0 &&
    validLevels.length > 0 &&
    validLevels[validLevels.length - 1].altitudeFt < targetAltitude
  ) {
    errors.push(`Data angin tertinggi (${validLevels[validLevels.length - 1].altitudeFt} ft) belum mencapai target ${targetAltitude} ft; tambahkan level di atau di atas target.`);
  }
  if (errors.length > 0) return emptyResult(errors);

  let totalAltKft = 0;
  let eastTotal = 0;
  let northTotal = 0;
  const rows: AWAResult['rows'] = validLevels.map((observation, index) => {
    const previous = validLevels[index - 1];
    const next = validLevels[index + 1];
    const layerLow = index === 0 ? 0 : (previous.altitudeFt + observation.altitudeFt) / 2;
    const layerHigh = Math.min(
      targetAltitude,
      next ? (observation.altitudeFt + next.altitudeFt) / 2 : targetAltitude,
    );
    const hasLayer = layerHigh > layerLow && layerLow < targetAltitude;
    const intervalLowFt = hasLayer ? layerLow : null;
    const intervalHighFt = hasLayer ? layerHigh : null;
    const altitudeKft = hasLayer ? (layerHigh - layerLow) / 1000 : 0;
    const contributionKts = altitudeKft * observation.windSpeed;
    const directionRad = (observation.windDirFrom * Math.PI) / 180;
    const eastComponent = contributionKts * Math.sin(directionRad);
    const northComponent = contributionKts * Math.cos(directionRad);
    totalAltKft += altitudeKft;
    eastTotal += eastComponent;
    northTotal += northComponent;

    return {
      inputIndex: observation.inputIndex,
      altitudeFt: observation.altitudeFt,
      intervalLowFt,
      intervalHighFt,
      altitudeKft,
      windDirFrom: observation.windDirFrom,
      windSpeed: observation.windSpeed,
      contribution: { dir: observation.windDirFrom, mag: contributionKts },
      contributionKts,
      eastComponent,
      northComponent,
    };
  });

  const vectorSumKts = Math.hypot(eastTotal, northTotal);
  const directionDefined = vectorSumKts > 1e-9;
  const awaDirFrom = directionDefined
    ? normalizeAngle((Math.atan2(eastTotal, northTotal) * 180) / Math.PI)
    : 0;
  const awaSpeed = totalAltKft > 0 ? vectorSumKts / totalAltKft : 0;
  if (totalAltKft <= 0) errors.push('Tidak ada lapisan angin dengan ketebalan positif di bawah target.');
  if (!directionDefined) errors.push('Resultan vektor mendekati nol; arah AWA tidak terdefinisi.');

  return {
    totalAltLossKft: totalAltKft,
    totalWindVector: { dir: awaDirFrom, mag: vectorSumKts },
    awaDirFrom,
    awaSpeed,
    vectorSumKts,
    directionDefined,
    isValid: errors.length === 0,
    errors,
    rows,
  };
}

// ============================================================================
// AVERAGE SURFACE WIND (ASW) WORKSHEET - Appendix K-19
// ============================================================================

export interface ASWObservation {
  timeObs?: string;
  timeStart: string;
  timeEnd: string;
  hours: number;
  windDirFrom: number;
  windSpeed: number;
}

export interface ASWResult {
  totalHours: number;
  totalWindVector: Vector;
  aswDirFrom: number;
  aswSpeed: number;
  rows: Array<{
    hours: number;
    windDirFrom: number;
    windSpeed: number;
    contribution: Vector;
  }>;
}

export function computeASW(observations: ASWObservation[]): ASWResult {
  const rows: ASWResult['rows'] = [];
  let totalHours = 0;
  const contributions: Vector[] = [];

  for (const obs of observations) {
    if (obs.hours <= 0) continue;
    const downwindDir = normalizeAngle(obs.windDirFrom + 180);
    const contribution: Vector = { dir: downwindDir, mag: obs.hours * obs.windSpeed };
    rows.push({
      hours: obs.hours,
      windDirFrom: obs.windDirFrom,
      windSpeed: obs.windSpeed,
      contribution,
    });
    totalHours += obs.hours;
    contributions.push(contribution);
  }

  const totalVector = addVectors(...contributions);
  const aswSpeed = totalHours > 0 ? totalVector.mag / totalHours : 0;
  const aswDirFrom = normalizeAngle(totalVector.dir - 180);

  return {
    totalHours,
    totalWindVector: totalVector,
    aswDirFrom,
    aswSpeed,
    rows,
  };
}
// ============================================================================
// TOTAL WATER CURRENT (TWC) WORKSHEET
// ============================================================================

export interface TWCInput {
  seaCurrent?: Vector;
  seaCurrentErr?: number;
  tidalCurrent?: Vector;
  tidalCurrentErr?: number;
  windCurrent: Vector;
  windCurrentErr: number;
}

export interface TWCResult {
  twc: Vector;
  twcErr: number;
}

export function computeTWC(input: TWCInput): TWCResult {
  const vectors: Vector[] = [];
  const errors: number[] = [];

  if (input.seaCurrent) {
    vectors.push(input.seaCurrent);
    errors.push(input.seaCurrentErr ?? 0.3);
  }
  if (input.tidalCurrent) {
    vectors.push(input.tidalCurrent);
    errors.push(input.tidalCurrentErr ?? 0.3);
  }
  vectors.push(input.windCurrent);
  errors.push(input.windCurrentErr);

  const twc = addVectors(...vectors);
  const twcErr = Math.sqrt(errors.reduce((sum, e) => sum + e * e, 0));
  return { twc, twcErr };
}

// ============================================================================
// DATUM WORKSHEET (MARINE) - Appendix K-13
// ============================================================================

export interface DatumInput {
  start: LatLng;
  driftInterval: number;
  aswDirFrom: number;
  aswSpeed: number;
  aswdve: number;
  twc: Vector;
  twcErr: number;
  lwLeftDir: number;
  lwRightDir: number;
  lwSpeed: number;
  lwErr: number;
}

export interface DatumResult {
  driftInterval: number;
  driftLeftDir: number;
  driftRightDir: number;
  driftSpeed: number;
  driftDistance: number;
  dve: number;
  datumLeft: LatLng;
  datumRight: LatLng;
  divergenceDistance: number;
  De: number;
}

export function computeDatum(input: DatumInput): DatumResult {
  const driftLeftVec = addVectors(
    input.twc,
    { dir: input.lwLeftDir, mag: input.lwSpeed },
  );
  const driftRightVec = addVectors(
    input.twc,
    { dir: input.lwRightDir, mag: input.lwSpeed },
  );
  const driftDistance = driftLeftVec.mag * input.driftInterval;

  const datumLeft = project(input.start, driftLeftVec.dir, driftDistance);
  const datumRight = project(input.start, driftRightVec.dir, driftDistance);

  const dve = Math.sqrt(
    input.aswdve ** 2 + input.twcErr ** 2 + input.lwErr ** 2,
  );
  const De = dve * input.driftInterval;
  const divergenceDistance = distanceNm(datumLeft, datumRight);

  return {
    driftInterval: input.driftInterval,
    driftLeftDir: driftLeftVec.dir,
    driftRightDir: driftRightVec.dir,
    driftSpeed: driftLeftVec.mag,
    driftDistance,
    dve,
    datumLeft,
    datumRight,
    divergenceDistance,
    De,
  };
}

// ============================================================================
// SEARCH EFFORT (Z)
// ============================================================================

export interface SearchFacilityInput {
  id: string;
  name: string;
  speed: number;
  endurance: number;
  daylightHours: number;
  W: number;
}

export interface SearchEffortResult {
  T: number;
  Z: number;
  facility: SearchFacilityInput;
}

export function computeSearchEffort(facility: SearchFacilityInput): SearchEffortResult {
  const T = 0.85 * Math.min(facility.endurance, facility.daylightHours);
  const Z = facility.speed * T * facility.W;
  return { T, Z, facility };
}

export function computeTotalSearchEffort(
  facilities: SearchFacilityInput[],
): {
  perFacility: SearchEffortResult[];
  Zta: number;
} {
  const perFacility = facilities.map(computeSearchEffort);
  const Zta = perFacility.reduce((sum, r) => sum + r.Z, 0);
  return { perFacility, Zta };
}

// ============================================================================
// EFFORT ALLOCATION
// ============================================================================

export type DatumType = 'point' | 'leeway-divergence' | 'line';

export interface EffortAllocationInput {
  type: DatumType;
  E: number;
  Zta: number;
  L?: number;
  DD?: number;
  previousZr?: number;
}

export interface EffortAllocationResult {
  type: DatumType;
  fZ: number;
  Zr: number;
  Zrc: number;
  fs: number;
  Ro: number;
  Ao: number;
  C: number;
  SR: number | null;
}

function lookupFsPoint(Zrc: number): number {
  if (Zrc < 0.5) return 0.55;
  if (Zrc < 1) return 0.7;
  if (Zrc < 2) return 0.85;
  if (Zrc < 3) return 0.95;
  if (Zrc < 5) return 1.05;
  if (Zrc < 8) return 1.2;
  if (Zrc < 12) return 1.35;
  if (Zrc < 18) return 1.5;
  if (Zrc < 25) return 1.65;
  if (Zrc < 35) return 1.8;
  if (Zrc < 50) return 1.95;
  return 2.1;
}

function lookupFsLine(Zrc: number): number {
  if (Zrc < 0.5) return 0.4;
  if (Zrc < 1) return 0.55;
  if (Zrc < 2) return 0.75;
  if (Zrc < 3) return 0.85;
  if (Zrc < 5) return 1.0;
  if (Zrc < 8) return 1.15;
  if (Zrc < 12) return 1.3;
  if (Zrc < 18) return 1.45;
  if (Zrc < 25) return 1.6;
  if (Zrc < 35) return 1.75;
  return 1.9;
}

export function computeEffortAllocation(
  input: EffortAllocationInput,
): EffortAllocationResult {
  const fZ =
    input.type === 'point' || input.type === 'leeway-divergence'
      ? input.E * input.E
      : input.E * (input.L ?? 1);
  const Zr = input.Zta / Math.max(0.0001, fZ);
  const Zrc = Zr + (input.previousZr ?? 0);

  const fs =
    input.type === 'line' ? lookupFsLine(Zrc) : lookupFsPoint(Zrc);
  const Ro = fs * input.E;
  let Ao: number;
  if (input.type === 'point') {
    Ao = 4 * Ro * Ro;
  } else if (input.type === 'leeway-divergence') {
    Ao = (2 * Ro + (input.DD ?? 0)) * 2 * Ro;
  } else {
    Ao = 2 * Ro * (input.L ?? 1);
  }
  const C = input.Zta / Math.max(0.0001, Ao);
  const SR =
    input.type === 'leeway-divergence'
      ? (input.DD ?? 0) / Math.max(0.0001, input.E)
      : null;

  return {
    type: input.type,
    fZ,
    Zr,
    Zrc,
    fs,
    Ro,
    Ao,
    C,
    SR,
  };
}

// ============================================================================
// POD
// ============================================================================

// computePOD pindah ke wscPodTables.ts (berdampingan dengan readFigureI12,
// rumus polinomial Excel POD.xls) agar berkas ini tetap bebas dependensi
// internal dan aman diimpor langsung oleh node --test tests/*.test.mjs.
