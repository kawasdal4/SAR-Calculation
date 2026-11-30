import { emptyAssetPatternPlan, computeAssetPatternGeometry, resolveEffectiveTrackSpacing } from '../../src/methods/iamsar/assetPattern';
import { bearingDeg, type LatLng } from '../../src/lib/sar/geo';
import { GEOSPATIAL_MODEL, evaluateLocalGeometryModel, geodesicRectangleCorners, localMetricFrame } from '../../src/lib/sar/geodesic';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildCanonicalOverallSearchArea,
  confirmManualSharedBoundary,
  findManualSharedBoundaryCandidates,
  measureSubAreaTopology,
} from '../../src/methods/iamsar/searchAreaTopology';
import { validateIamsarCsc } from '../../src/methods/iamsar/multiUnit';
import { simulateIamsarCscMidpoints } from '../../src/methods/iamsar/cscSimulation';
import { computeSearchEffortNm2, computeTotalAvailableEffortNm2, computeEffortFactor, computeRelativeEffort, computeOptimalSearchRadiusNm, computeOptimalSearchAreaNm2, computeOptimalCoverageFactor, computeOptimalTrackSpacingNm, lookupOptimalSearchFactorPoint } from '../../src/methods/iamsar/podEffort';

const spec = JSON.parse(readFileSync(resolve('tools/independent-iamsar-validation/fixtures.json'),'utf8'));
const nmLng = (nm:number) => nm / 60.107716411; // WGS-84 equatorial scale (independently derived)

const makePsFixture = (id:string,center:{lat:number;lng:number},lengthNm:number,widthNm:number,spacingNm:number,orientationDeg:number) => {
  const plan = { ...emptyAssetPatternPlan(id), code: 'PS' as const, center, lengthNm, widthNm, orientationDeg, prelimSnm: spacingNm };
  const s = resolveEffectiveTrackSpacing(plan, null).sNm!;
  const result = computeAssetPatternGeometry(plan, s).result;
  return { id, input: { center: plan.center, lengthNm: plan.lengthNm, widthNm: plan.widthNm, spacingNm: s, orientationDeg, creepDirection: 'forward' },
    localGeometryModel: evaluateLocalGeometryModel(center, Math.hypot(lengthNm, widthNm)),
    rectangleCorners: geodesicRectangleCorners(center, lengthNm, widthNm, orientationDeg),
    output: result ? {
      csp: result.csp, exitPoint: result.exitPoint, waypoints: result.waypoints,
      segments: result.segments.map(x => ({from:x.from,to:x.to,distanceNm:x.distanceNm,bearingDegT:bearingDeg(x.from,x.to)})),
    } : null };
};
const fixtures = [
  ...spec.rectangle.orientationsDegT.map((orientationDeg:number) => makePsFixture(`PS-${orientationDeg}`,spec.rectangle.center,spec.rectangle.lengthNm,spec.rectangle.widthNm,spec.rectangle.spacingNm,orientationDeg)),
  ...spec.rectangle.regionalCases.map((x:{id:string;center:{lat:number;lng:number};lengthNm:number;widthNm:number;spacingNm:number;orientationDeg:number})=>makePsFixture(x.id,x.center,x.lengthNm,x.widthNm,x.spacingNm,x.orientationDeg)),
];

/* ====== TOPOLOGI SEARCH AREA — canonical subdivision + manual polygons ====== */
const overallInput = { center:{lat:0,lng:0}, lengthNm:spec.areaAllocation.overall.lengthNm, widthNm:spec.areaAllocation.overall.widthNm, orientationDeg:90 };
const center = overallInput.center;
const frame = localMetricFrame(center);
const manualRect = (x0:number, x1:number, halfW:number): LatLng[] => [
  frame.inverse(x0,-halfW), frame.inverse(x1,-halfW), frame.inverse(x1,halfW), frame.inverse(x0,halfW),
];
const halfW = overallInput.widthNm/2;

// B1 — exact adjacency: canonical subdivision (shared boundary satu sumber koordinat).
const b1 = buildCanonicalOverallSearchArea('overall-B1', overallInput, [{ fractionAlongLength: 0.5 }]);
const b1Measure = measureSubAreaTopology(center, b1.overallPolygon, b1.subAreas.map((s)=>s.polygon));

// B2 — intentional gap: polygon manual (planner), diukur apa adanya (tanpa snap).
const manualB2A = manualRect(-50, -0.05, halfW);
const manualB2B = manualRect(0.05, 50, halfW);
const b2Measure = measureSubAreaTopology(center, b1.overallPolygon, [manualB2A, manualB2B]);

// B3 — intentional overlap: polygon manual; konfirmasi planner mencatat canonical
// shared boundary TANPA menggeser polygon (§7.2).
const manualB3A = manualRect(-50, 0, halfW);
const manualB3B = manualRect(-0.1, 50, halfW);
const b3Measure = measureSubAreaTopology(center, b1.overallPolygon, [manualB3A, manualB3B]);
const b3Candidates = findManualSharedBoundaryCandidates(manualB3A, manualB3B);
const b3Decision = b3Candidates.length
  ? confirmManualSharedBoundary('overall-B3', 'A-1', 'A-2', b3Candidates[0], 'sub-area A edge', 'planner-e2e', '2026-01-01T00:00:00Z')
  : null;

const areaFixtures = [
  { id:'B1', kind:'canonical-subdivision',
    overall:b1.overallPolygon,
    a:b1.subAreas[0].polygon, b:b1.subAreas[1].polygon,
    sharedBoundary:b1.sharedBoundaries[0] ?? null,
    productionSharedBoundaryNm:b1.sharedBoundaries[0]?.boundaryLengthNm ?? 0,
    productionMeasurement:{ gapNm2:b1Measure.gapNm2, overlapNm2:b1Measure.overlapNm2, outsideNm2:b1Measure.outsideNm2, unionNm2:b1Measure.unionNm2, overallAreaNm2:b1Measure.overallAreaNm2, classification:b1Measure.classification, notes:b1Measure.notes },
    expected:{ gapNm2:0, overlapNm2:0, outsideNm2:0, sharedBoundaryNm:40, unionNm2:4000 } },
  { id:'B2', kind:'manual-polygons',
    overall:b1.overallPolygon,
    a:manualB2A, b:manualB2B,
    sharedBoundary:null,
    productionSharedBoundaryNm:0,
    productionMeasurement:{ gapNm2:b2Measure.gapNm2, overlapNm2:b2Measure.overlapNm2, outsideNm2:b2Measure.outsideNm2, unionNm2:b2Measure.unionNm2, overallAreaNm2:b2Measure.overallAreaNm2, classification:b2Measure.classification, notes:b2Measure.notes },
    expected:{ gapNm2:4, overlapNm2:0, outsideNm2:0, sharedBoundaryNm:0, unionNm2:3996, classification:'UNASSIGNED SEARCH AREA DETECTED' } },
  { id:'B3', kind:'manual-polygons-planner-confirmed-shared-boundary',
    overall:b1.overallPolygon,
    a:manualB3A, b:manualB3B,
    sharedBoundary:b3Decision?.boundary ?? null,
    productionSharedBoundaryNm:b3Decision?.boundary.boundaryLengthNm ?? 0,
    productionMeasurement:{ gapNm2:b3Measure.gapNm2, overlapNm2:b3Measure.overlapNm2, outsideNm2:b3Measure.outsideNm2, unionNm2:b3Measure.unionNm2, overallAreaNm2:b3Measure.overallAreaNm2, classification:b3Measure.classification, notes:b3Measure.notes },
    expected:{ gapNm2:0, overlapNm2:4, outsideNm2:0, sharedBoundaryNm:40, unionNm2:4000, classification:'INTENTIONAL OVERLAP (planner approved)' } },
];

/* ============================== CSC (§9-§11) ============================== */
const csPlan={...emptyAssetPatternPlan('CS-AIR'),code:'CS' as const,center:spec.csc.center,lengthNm:spec.csc.areaLengthNm,widthNm:spec.csc.areaWidthNm,orientationDeg:spec.csc.orientationDegT,prelimSnm:spec.csc.spacingNm,callSign:'CS-AIR'};
const csGeometry=computeAssetPatternGeometry(csPlan,spec.csc.spacingNm).result;
const vesselTrackStart={lat:0,lng:nmLng(spec.csc.vesselStartEastNm)},vesselTrackEnd={lat:0,lng:nmLng(spec.csc.vesselEndEastNm)};
const cscInput={aircraft:{id:'CS-AIR',name:'Aircraft',type:'fixed-wing-aircraft' as const,plan:csPlan},vessel:{id:'CS-SEA',name:'Vessel',type:'rescue-vessel' as const,plan:{...emptyAssetPatternPlan('CS-SEA'),center:spec.csc.center}},finalSnm:spec.csc.spacingNm,aircraftTasKts:spec.csc.aircraftTasKts,plannedVesselSpeedKts:spec.csc.expectedVesselSpeedKts,aircraftStartTime:'00:00',vesselStartTime:'00:00',turnTimeMinutes:spec.csc.turnTimeMinutes,vesselTrackStart,vesselTrackEnd};
const cscCheck=validateIamsarCsc(cscInput);
const cscIdealCheck=validateIamsarCsc({...cscInput,turnTimeMinutes:0});
const simBase={segments:csGeometry?.segments??[],aircraftTasKts:spec.csc.aircraftTasKts,plannedVesselSpeedKts:spec.csc.expectedVesselSpeedKts,vesselTrackStart,vesselTrackEnd,aircraftStartMinute:0,vesselStartMinute:0,turnTimeMinutes:0,useTurnArcs:false,turnRateDegPerSec:3};
const arcSimulation=simulateIamsarCscMidpoints({...simBase,useTurnArcs:true});

const data = {
  schema:'independent-iamsar-validation/v2',
  modelDeclaration: GEOSPATIAL_MODEL,
  fixtures,
  areaFixtures,
  appendixQ:((): unknown => {
    const q=spec.appendixQ, e=Math.sqrt(q.inputs.xNm**2+q.inputs.deNm**2+q.inputs.yNm**2);
    const effortValues=[computeSearchEffortNm2(180,2.55,4.5),computeSearchEffortNm2(200,3.4,4.6)];
    const zta=computeTotalAvailableEffortNm2(effortValues), fz=computeEffortFactor('point',e), zr=computeRelativeEffort(zta,fz), fs=lookupOptimalSearchFactorPoint(zr,'normal')!;
    const ro=computeOptimalSearchRadiusNm(fs,e), ao=computeOptimalSearchAreaNm2('leeway',ro,{divergenceDistanceNm:q.inputs.ddNm}), co=computeOptimalCoverageFactor(zta,ao);
    const appQ={effortsNm2:effortValues,totalEffortNm2:zta,e2Nm2:fz,eNm:e,zr,zrc:zr,fsNormal:fs,roNm:ro,aoNm2:ao,co,soNm:q.inputs.sweepWidthsNm.map((w:number)=>computeOptimalTrackSpacingNm(w,co))};
    return {source:q.source,printed:q.printed,application:appQ,sourcePages:q.sourcePages};
  })(),
  csc:{...spec.csc,plannedVesselSpeedKts:spec.csc.expectedVesselSpeedKts,aircraftStartMinute:0,vesselStartMinute:0,vesselTrackStart,vesselTrackEnd,
    segments:csGeometry?.segments??[],
    productionMidpoints:cscCheck.midpointCrossings,productionStatus:cscCheck.status,productionMissing:cscCheck.missing,productionWarnings:cscCheck.warnings,productionRequiredSpeedKts:cscCheck.requiredSpeedKts,
    productionRows:cscCheck.rows,productionInitialPhase:cscCheck.initialPhase,productionValidationLevel:cscCheck.validationLevel,productionBaselineStatus:cscCheck.baselineStatus,
    idealMidpoints:cscIdealCheck.midpointCrossings,idealStatus:cscIdealCheck.status,idealMissing:cscIdealCheck.missing,idealWarnings:cscIdealCheck.warnings,
    idealRows:cscIdealCheck.rows,idealInitialPhase:cscIdealCheck.initialPhase,idealValidationLevel:cscIdealCheck.validationLevel,idealBaselineStatus:cscIdealCheck.baselineStatus,
    arcSimulation:{model:arcSimulation.model,validationLevel:arcSimulation.validationLevel,turnArcRadiusNm:arcSimulation.turnArcRadiusNm,totalRouteDistanceNm:arcSimulation.totalRouteDistanceNm,rows:arcSimulation.rows}},
};
writeFileSync(resolve('tools/independent-iamsar-validation/work/production-output.json'), JSON.stringify(data,null,2), 'utf8');
console.log(`Exported ${fixtures.length} PS fixtures, ${areaFixtures.length} area fixtures`);
