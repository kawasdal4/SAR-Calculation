/**
 * TAHAP 2 — Skenario baseline perilaku AusSAR SAAT INI.
 * Berisi definisi input + pemanggilan implementasi asli. Nilai hasil
 * dibekukan (golden) oleh scripts/baselineCapture.ts, lalu dibandingkan
 * persis oleh tests/baseline/*.test.ts setelah refactor Tahap 3.
 * PENTING: golden menangkap perilaku, BUKAN kebenaran menurut manual.
 */
import {
  normalizeAngle, vectorToUV, uvToVector, addVectors,
  distanceNm, bearingDeg, project, rectangleCorners,
  computeAWA, computeASW, computeWC, computeLW, computeTWC, computeE,
  computeWs1SearchArea, computeDatum, computeSweepWidth,
  computeSearchEffort, computeTotalSearchEffort, computeEffortAllocation,
  getLeewayObjectById, formatNumber, formatLatLng, dirToCompass,
} from '../../src/lib/sar/sarCalculations';
import { computeDatumWs1, ws1Destination, ws1DistanceNm, ws1BearingDeg, ws1Midpoint } from '../../src/lib/sar/datumWs1';
import {
  lookupW2Wu, fwFactor, lookupFw, lookupFs, computeW2Row,
  lookupW8Wu, computeW8Row, w8TargetGroup, computePOD, readFigureI12,
} from '../../src/lib/sar/wscPodTables';
import {
  calculateHeadOnIntercept, calculateOvertakingIntercept, calculateBeamOnIntercept,
} from '../../src/lib/sar/interceptCalculations';
import { calculateAeroDrift, convertHeadingToTrue } from '../../src/lib/sar/aeroDriftCalculations';
import { generateSearchPattern, clipSearchPatternToSquare } from '../../src/lib/sar/searchPatterns';
import { upsDirect, upsInverse } from '../../src/lib/sar/upsGeodesic';
import { latLonToUPS, upsToLatLon } from '../../src/lib/sar/upsGrid';
import { computeAdwChain, selectUpsScale, withGridAnchors, buildAdwUpsPlot, scaleTickInfo } from '../../src/lib/sar/upsAdw.mjs';
import { buildScanTransform, geoToLocalMeters, metersPerDegLat, metersPerDegLng } from '../../src/lib/sar/scanCalib';
import {
  deepEqualValue, hasFilledValue, firstFilledSnapshot, mergeAswSnapshot,
  type AswSnapshotFields,
} from '../../src/lib/sar/stateSync';
import {
  WORKSHEET_EXECUTION_ORDER, dependencyRespectingOrder, WORKSHEET_DATA_EDGES,
  WORKSHEET_OUTPUT_FIELDS, producerWorksheetOfField,
} from '../../src/lib/sar/worksheetDependency';
import { stateToCase } from '../../src/lib/sar/stateToCase';
import { n13RateOfDescent } from '../../src/lib/sar/tableN13.mjs';

// ── Skenario dasar: perairan selatan Jawa, angin 060°/15 kt, 6 jam drift ──
export const LKP = { lat: -5.0, lng: 110.5 };

export function computeVectors() {
  return {
    normalizeAngle: {
      neg: normalizeAngle(-20), wrap: normalizeAngle(390), ok: normalizeAngle(215),
    },
    vectorToUV_uvToVector: {
      in: { dir: 75, mag: 12.5 },
      uv: vectorToUV({ dir: 75, mag: 12.5 }),
      round: uvToVector(
        vectorToUV({ dir: 75, mag: 12.5 }).u,
        vectorToUV({ dir: 75, mag: 12.5 }).v,
      ),
    },
    addVectors: addVectors(
      { dir: 60, mag: 15 }, { dir: 30, mag: 0.8 }, { dir: 45, mag: 0.5 },
    ),
    distanceNm: distanceNm(LKP, { lat: -5.2, lng: 110.8 }),
    bearingDeg: bearingDeg(LKP, { lat: -5.2, lng: 110.8 }),
    project: project(LKP, 75, 45),
    rectangleCorners: rectangleCorners({ lat: -5.0, lng: 110.5 }, 120, 60, 45),
    formatNumber: formatNumber(12.3456, 2),
    formatLatLng: formatLatLng(LKP),
    dirToCompass: dirToCompass(75),
  };
}

export function computeDrift() {
  const asw = computeASW([
    { timeStart: '06:00', timeEnd: '12:00', hours: 6, windDirFrom: 60, windSpeed: 15 },
    { timeStart: '12:00', timeEnd: '15:00', hours: 3, windDirFrom: 70, windSpeed: 20 },
  ]);
  const awa = computeAWA([
    { altitudeFt: 1000, windDirFrom: 70, windSpeed: 12 },
    { altitudeFt: 5000, windDirFrom: 80, windSpeed: 18 },
    { altitudeFt: 10000, windDirFrom: 90, windSpeed: 25 },
  ], 10000);
  const wcSouth = computeWC(75, 15, -5.2, 0.3);
  const wcNorth = computeWC(75, 15, 8.0, 0.3);
  const objRaft = getLeewayObjectById('raft-46-person');
  const objFisher = getLeewayObjectById('small-fishing-vessel');
  const lwRaft = computeLW(75, 15, objRaft);
  const lwFisher = computeLW(75, 15, objFisher);
  const twc = computeTWC({
    seaCurrent: { dir: 30, mag: 0.8 }, seaCurrentErr: 0.3,
    tidalCurrent: { dir: 45, mag: 0.5 }, tidalCurrentErr: 0.3,
    windCurrent: { dir: 105, mag: 0.54 }, windCurrentErr: 0.2,
  });
  const e = computeE({ X: 0.1, De: 2.5, Y: 0.5 });
  const ws1Area = computeWs1SearchArea({ De: 2.5, X: 0.1, Y: 0.5, fs: 1.6 });
  const datum = computeDatum({
    start: LKP, driftInterval: 6,
    aswDirFrom: 75, aswSpeed: 15, aswdve: 1.2,
    twc: twc.twc, twcErr: twc.twcErr,
    lwLeftDir: lwRaft.lwLeftDir, lwRightDir: lwRaft.lwRightDir,
    lwSpeed: lwRaft.leewaySpeed, lwErr: lwRaft.lwError,
  });
  const ws1 = computeDatumWs1({
    lkp: LKP, hours: 6,
    seaCurrentDir: 30, seaCurrentSpeed: 0.8,
    windFrom: 60, windSpeed: 15,
    leewayRate: 0.035, leewayModifier: 0, leewayDivergenceDeg: 25,
    x: 0.1, y: 0.5, dePercent: 12.5, searchNumber: 1,
  });
  const ws1NoWc = computeDatumWs1({
    lkp: LKP, hours: 6,
    seaCurrentDir: 30, seaCurrentSpeed: 0.8,
    windFrom: 60, windSpeed: 15,
    leewayRate: 0.035, leewayModifier: 0, leewayDivergenceDeg: 25,
    x: 0.1, y: 0.5, dePercent: 20, fs: 2.0, useWindCurrent: false,
  });
  return {
    asw, awa, wcSouth, wcNorth,
    leewayRaft: { objectType: { id: objRaft.id, leewayRate: objRaft.leewayRate, divergenceAngle: objRaft.divergenceAngle, probableError: objRaft.probableError }, result: lwRaft },
    leewayFisher: { id: objFisher.id, result: lwFisher },
    twc, e, ws1Area, datum, ws1, ws1NoWc,
    ws1Helpers: {
      dest: ws1Destination(-5.0, 110.5, 45, 30),
      dist: ws1DistanceNm(LKP, { lat: -5.2, lng: 110.8 }),
      bear: ws1BearingDeg(LKP, { lat: -5.2, lng: 110.8 }),
      mid: ws1Midpoint(LKP, { lat: -5.2, lng: 110.8 }),
    },
  };
}

export function computeSweepEffort() {
  const wVessel = computeSweepWidth({
    facility: 'merchant-vessel', object: 'raft-1-4-person',
    visibility: 5, windSpeed: 20,
  });
  const wAircraft = computeSweepWidth({
    facility: 'fixed-wing-aircraft', object: 'person-in-water',
    visibility: 15, windSpeed: 10, altitudeFt: 500,
  });
  const w2 = computeW2Row({
    platform: 'fixed-wing', target: 'raft4', heightFt: 1000,
    visibilityIndex: 2, windKts: 20, caseWindKts: 22, caseWaveHeightM: 1.5,
    tasKts: 180, fatigue: 'No', searchNumber: 1,
    piwFlotationKnown: false, areaAoNm2: 300,
  });
  const w2Piw = computeW2Row({
    platform: 'helicopter', target: 'piw', heightFt: 500,
    visibilityIndex: 1, windKts: 15, tasKts: 90, fatigue: 'Yes',
    searchNumber: 2, piwFlotationKnown: true, areaAoNm2: 150,
  });
  const w8 = computeW8Row({
    target: 'raft4', eyeHeight: '8', visibilityKm: '5', windKts: 20,
    caseWindKts: 22, caseWaveHeightM: 1.5, fatigue: 'No', searchNumber: 1,
    vesselSpeedKts: 12, areaAoNm2: 300,
  });
  const facility1 = { id: 'f1', name: 'KN Alugoro', speed: 12, endurance: 10, daylightHours: 11, W: 3.2 };
  const facility2 = { id: 'f2', name: 'BASARNAS PA-2', speed: 140, endurance: 3.5, daylightHours: 4, W: 8.5 };
  const effort1 = computeSearchEffort(facility1);
  const total = computeTotalSearchEffort([facility1, facility2]);
  const allocPoint = computeEffortAllocation({ type: 'point', E: 2.6, Zta: 120 });
  const allocDiv = computeEffortAllocation({ type: 'leeway-divergence', E: 2.6, Zta: 120, DD: 5.2 });
  const allocLine = computeEffortAllocation({ type: 'line', E: 2.6, Zta: 120, L: 30, previousZr: 0.8 });
  return {
    wVessel, wAircraft, w2, w2Piw, w8,
    lookups: {
      w2Wu: lookupW2Wu('fixed-wing', 'raft4', 1000, 2),
      fwFactor: fwFactor(20, 'small'),
      fwRow: lookupFw(20, 'other'),
      fs: lookupFs('raft4', 'fixed-wing', 180),
      w8Wu: lookupW8Wu('raft4', '8', '5'),
      w8Group: w8TargetGroup('raft4'),
    },
    effort1, total, allocPoint, allocDiv, allocLine,
    pod: {
      c08s1: computePOD(0.8, 1),
      c15s3: computePOD(1.5, 3),
      clampAbove2: readFigureI12(2.5, 1),
    },
  };
}

export function computeAeroPatternsIntercept() {
  const aero = calculateAeroDrift({
    caseTitle: 'Latihan SAR Selat Sunda', caseNumber: 'SAR-2026-001',
    date: '2026-11-21', plannerName: 'SMC Latihan',
    searchObject: 'Pesawat ditching — 4 POB pada rakit',
    incidentPos: LKP, incidentTime: '06:30',
    useAircraftGlide: true, aircraftAltMaxFt: 8000, aircraftAltMinFt: 1000,
    aircraftGlideRatio: 9, aircraftTASgKts: 110, aircraftDescentHeadingDeg: 270,
    aircraftHeadingReference: 'true',
    useParachute: true, parachuteType: 'round-zero-glide',
    parachuteAltMaxFt: 5000, parachuteTerrainAltFt: 0,
    parachuteRateOfDescentFtMin: 18,
    parachuteN13Column: 'manual', parachuteDescentHeadingDeg: 280,
    parachuteHeadingReference: 'magnetic',
    magneticVariationDeg: 1.5, magneticVariationDirection: 'E',
    aircraftDeviationDeg: 0, aircraftDeviationDirection: 'E',
    parachuteDeviationDeg: 0.5, parachuteDeviationDirection: 'W',
    awaIsValid: true, awaGlideDirFrom: 85, awaGlideSpeedKts: 22,
    fixErrorXNm: 0.1, safetyFactorFs: 1.6,
  });
  const headingMagnetic = convertHeadingToTrue(270, 'magnetic', 1.5, 'E');
  const headingCompass = convertHeadingToTrue(280, 'compass', 1.5, 'E', 0.5, 'W');
  const rodC9 = n13RateOfDescent('c9-escape', 5000);
  const patterns = {
    PS: generateSearchPattern({ type: 'PS', center: LKP, lengthNm: 20, widthNm: 10, orientationDeg: 45, trackSpacingNm: 2 }, 12),
    CS: generateSearchPattern({ type: 'CS', center: LKP, lengthNm: 20, widthNm: 10, orientationDeg: 45, trackSpacingNm: 2 }, 12),
    SS: generateSearchPattern({ type: 'SS', center: LKP, lengthNm: 20, widthNm: 10, orientationDeg: 45, trackSpacingNm: 2, turnDirection: 'right' }, 12),
    VS: generateSearchPattern({ type: 'VS', center: LKP, lengthNm: 20, widthNm: 10, orientationDeg: 45, trackSpacingNm: 2, turnDirection: 'left' }, 12),
    TS: generateSearchPattern({ type: 'TS', center: LKP, lengthNm: 20, widthNm: 10, orientationDeg: 45, trackSpacingNm: 2, tsReturn: true, tsReturnOffsetNm: 2 }, 12),
  };
  const clipped = clipSearchPatternToSquare(patterns.PS, LKP, 22.4, 45);
  const headOn = calculateHeadOnIntercept({
    type: 'head-on',
    referenceTime: '2026-11-21T03:00:00Z',
    target: { name: 'T-01', pos: LKP, speedKts: 10, courseDeg: 90, departureTime: '03:00' },
    sru: { name: 'KN-01', pos: { lat: -5.0, lng: 109.0 }, speedKts: 18, departureTime: '03:00' },
  });
  const overtaking = calculateOvertakingIntercept({
    type: 'overtaking',
    referenceTime: '2026-11-21T03:00:00Z',
    target: { name: 'T-02', pos: LKP, speedKts: 8, courseDeg: 45, departureTime: '03:00' },
    sru: { name: 'KN-02', pos: LKP, speedKts: 20, departureTime: '03:00' },
  });
  const beamOn = calculateBeamOnIntercept({
    type: 'beam-on',
    referenceTime: '2026-11-21T03:00:00Z',
    target: { name: 'T-03', pos: LKP, speedKts: 10, courseDeg: 180, departureTime: '03:00' },
    sru: { name: 'KN-03', pos: { lat: -4.0, lng: 110.5 }, speedKts: 18, departureTime: '03:00' },
  });
  return { aero, headingMagnetic, headingCompass, rodC9, patterns, clipped, headOn, overtaking, beamOn };
}

export function computeGeometryUps() {
  const direct = upsDirect(LKP, 75, 45);
  const inverse = upsInverse(LKP, direct);
  const ups = latLonToUPS({ lat: -5.2, lng: 110.8 }, -5.0, 110.5);
  const upsBack = upsToLatLon(ups.xNm, ups.yNm, -5.0, 110.5);
  const adwChain = computeAdwChain({ datumLat: -5.0, datumLng: 110.5, dgDir: 250, dgNm: 12.3, ddDir: 95, ddNm: 8.7 });
  const adwPoints = [
    { xNm: 0, yNm: 0 },
    { xNm: 12.3 * Math.sin(250 * Math.PI / 180), yNm: 12.3 * Math.cos(250 * Math.PI / 180) },
    { xNm: adwChain.eastNm, yNm: adwChain.northNm },
  ];
  const scale = selectUpsScale({ points: adwPoints, midLat: adwChain.midLat });
  const anchors = withGridAnchors(scale, { datumLat: -5.0, datumLng: 110.5 });
  const plot = buildAdwUpsPlot({
    datumLat: -5.0, datumLng: 110.5,
    dg: { dir: 250, nm: 12.3 }, dd: { dir: 95, nm: 8.7 },
    pg: { dir: 255, nm: 6.2 }, pw: { dir: 95, nm: 3.1 },
  });
  const ticks = scaleTickInfo(scale.scaleMin);
  const calib2 = buildScanTransform([
    { id: 'p1', px: { x: 0, y: 0 }, pos: { lat: -5.0, lng: 110.0 } },
    { id: 'p2', px: { x: 2000, y: 1000 }, pos: { lat: -4.8, lng: 110.8 } },
  ]);
  const calib3 = buildScanTransform([
    { id: 'p1', px: { x: 100, y: 100 }, pos: { lat: -5.0, lng: 110.0 } },
    { id: 'p2', px: { x: 2100, y: 150 }, pos: { lat: -4.98, lng: 110.9 } },
    { id: 'p3', px: { x: 500, y: 1800 }, pos: { lat: -4.4, lng: 110.2 } },
  ]);
  const origin = {
    lat: -5.0, lng: 110.0,
    mPerDegLat: metersPerDegLat(-5.0),
    mPerDegLng: metersPerDegLng(-5.0),
  };
  const localM = geoToLocalMeters({ lat: -5.1, lng: 110.3 }, origin);
  return { direct, inverse, ups, upsBack, adwChain, scale, anchors, plot, ticks, calib2, calib3, localM };
}

export function computeSync() {
  const mirror: AswSnapshotFields = {
    observations: [{ timeStart: '06:00', timeEnd: '12:00', hours: 6, windDirFrom: 60, windSpeed: 15 }],
    aswErr: 0.2,
    distressTime: '06:30',
    caseTitle: 'Latihan SAR Selat Sunda',
  };
  const fallback: AswSnapshotFields = {
    observations: [],
    aswErr: 0,
    distressTime: '',
    datumTime: '12:30',
    obsIntervalMode: '3h' as '6h' | '3h',
  };
  const snapshot: Record<string, unknown> = {
    asw: { caseTitle: 'Latihan SAR Selat Sunda', distressTime: '06:30', datumTime: '12:30' },
    awa: { distressAltFt: 8000 },
    aero: {
      useAircraftGlide: true, aircraftGlideRatio: 9, aircraftTASgKts: 110,
      aircraftDescentHeadingDeg: 270, aircraftHeadingReference: 'true',
    },
    lkp: { lat: -5.0, lng: 110.5 },
    adwSyncLkp: true,
    ws2Sheets: [], ws3Sheets: [],
    ws8Sheets: [{ id: 's1', target: 'raft4' }],
    ws1: { fs: 1.6, X: 0.1, Y: 0.5 },
    datum: { De: 2.5, driftInterval: 6 },
  };
  return {
    deepEqualValue: {
      same: deepEqualValue({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] }),
      diff: deepEqualValue({ a: 1 }, { a: 2 }),
    },
    hasFilledValue: {
      empty: hasFilledValue(''), zero: hasFilledValue(0), filled: hasFilledValue(15), obj: hasFilledValue({ a: 1 }),
    },
    firstFilledSnapshot: firstFilledSnapshot(mirror, fallback),
    mergeAswSnapshot: mergeAswSnapshot(mirror, fallback),
    executionOrder: { list: WORKSHEET_EXECUTION_ORDER, resolved: dependencyRespectingOrder() },
    outputFields: WORKSHEET_OUTPUT_FIELDS,
    edges: WORKSHEET_DATA_EDGES,
    producerOf: {
      aswDirFrom: producerWorksheetOfField('aswDirFrom'),
      worksheet1Ao: producerWorksheetOfField('worksheet1Ao'),
      unknown: producerWorksheetOfField('tidakAdaField'),
    },
    stateToCase: stateToCase(snapshot),
  };
}
