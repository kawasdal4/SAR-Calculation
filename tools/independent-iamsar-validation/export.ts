import { emptyAssetPatternPlan, computeAssetPatternGeometry, resolveEffectiveTrackSpacing } from '../../src/methods/iamsar/assetPattern';
import { bearingDeg } from '../../src/lib/sar/geo';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assetSearchAreaPolygon, validateIamsarCsc } from '../../src/methods/iamsar/multiUnit';
import { computeSearchEffortNm2, computeTotalAvailableEffortNm2, computeEffortFactor, computeRelativeEffort, computeOptimalSearchRadiusNm, computeOptimalSearchAreaNm2, computeOptimalCoverageFactor, computeOptimalTrackSpacingNm, lookupOptimalSearchFactorPoint } from '../../src/methods/iamsar/podEffort';

const spec = JSON.parse(readFileSync(resolve('tools/independent-iamsar-validation/fixtures.json'),'utf8'));
const fixtures = spec.rectangle.orientationsDegT.map((orientationDeg:number) => {
  const plan = { ...emptyAssetPatternPlan(`PS-${orientationDeg}`), code: 'PS' as const, center: spec.rectangle.center, lengthNm: spec.rectangle.lengthNm, widthNm: spec.rectangle.widthNm, orientationDeg, prelimSnm: spec.rectangle.spacingNm };
  const s = resolveEffectiveTrackSpacing(plan, null).sNm!;
  const result = computeAssetPatternGeometry(plan, s).result;
  return { id: `PS-${orientationDeg}`, input: { center: plan.center, lengthNm: plan.lengthNm, widthNm: plan.widthNm, spacingNm: s, orientationDeg, creepDirection: 'forward' }, output: result ? {
    csp: result.csp, exitPoint: result.exitPoint, waypoints: result.waypoints,
    segments: result.segments.map(x => ({from:x.from,to:x.to,distanceNm:x.distanceNm,bearingDegT:bearingDeg(x.from,x.to)})),
  } : null };
});
const box = (id:string,lengthNm:number,widthNm:number,lng:number) => ({...emptyAssetPatternPlan(id),code:'PS' as const,center:{lat:0,lng},lengthNm,widthNm,orientationDeg:90,prelimSnm:2});
// Synthetic centers use independently precomputed WGS-84 equatorial scale (60.107716411 NM/degree).
const nmLng = (nm:number) => nm / 60.107716411;
const areaFixtures = spec.areaAllocation.cases.map((x:{id:string,aCenterEastNm:number,aLengthNm:number,bCenterEastNm:number,bLengthNm:number})=>({id:x.id,
  overall:assetSearchAreaPolygon(box('overall',spec.areaAllocation.overall.lengthNm,spec.areaAllocation.overall.widthNm,0)),
  a:assetSearchAreaPolygon(box(`${x.id}-A`,x.aLengthNm,spec.areaAllocation.overall.widthNm,nmLng(x.aCenterEastNm))),
  b:assetSearchAreaPolygon(box(`${x.id}-B`,x.bLengthNm,spec.areaAllocation.overall.widthNm,nmLng(x.bCenterEastNm)))}));
const q=spec.appendixQ, e=Math.sqrt(q.inputs.xNm**2+q.inputs.deNm**2+q.inputs.yNm**2);
const effortValues=[computeSearchEffortNm2(180,2.55,4.5),computeSearchEffortNm2(200,3.4,4.6)];
const zta=computeTotalAvailableEffortNm2(effortValues), fz=computeEffortFactor('point',e), zr=computeRelativeEffort(zta,fz), fs=lookupOptimalSearchFactorPoint(zr,'normal')!;
const ro=computeOptimalSearchRadiusNm(fs,e), ao=computeOptimalSearchAreaNm2('leeway',ro,{divergenceDistanceNm:q.inputs.ddNm}), co=computeOptimalCoverageFactor(zta,ao);
const appQ={effortsNm2:effortValues,totalEffortNm2:zta,e2Nm2:fz,eNm:e,zr,zrc:zr,fsNormal:fs,roNm:ro,aoNm2:ao,co,soNm:q.inputs.sweepWidthsNm.map((w:number)=>computeOptimalTrackSpacingNm(w,co))};
const csPlan={...emptyAssetPatternPlan('CS-AIR'),code:'CS' as const,center:spec.csc.center,lengthNm:spec.csc.areaLengthNm,widthNm:spec.csc.areaWidthNm,orientationDeg:spec.csc.orientationDegT,prelimSnm:spec.csc.spacingNm,callSign:'CS-AIR'};
const csGeometry=computeAssetPatternGeometry(csPlan,spec.csc.spacingNm).result;
const vesselTrackStart={lat:0,lng:nmLng(spec.csc.vesselStartEastNm)},vesselTrackEnd={lat:0,lng:nmLng(spec.csc.vesselEndEastNm)};
const cscCheck=validateIamsarCsc({aircraft:{id:'CS-AIR',name:'Aircraft',type:'fixed-wing-aircraft',plan:csPlan},vessel:{id:'CS-SEA',name:'Vessel',type:'rescue-vessel',plan:{...emptyAssetPatternPlan('CS-SEA'),center:spec.csc.center}},finalSnm:spec.csc.spacingNm,aircraftTasKts:spec.csc.aircraftTasKts,plannedVesselSpeedKts:spec.csc.expectedVesselSpeedKts,aircraftStartTime:'00:00',vesselStartTime:'00:00',turnTimeMinutes:spec.csc.turnTimeMinutes,vesselTrackStart,vesselTrackEnd});
const data = { schema:'independent-iamsar-validation/v1', fixtures, areaFixtures, appendixQ:{source:q.source,printed:q.printed,application:appQ},
  csc:{...spec.csc,plannedVesselSpeedKts:spec.csc.expectedVesselSpeedKts,aircraftStartMinute:0,vesselStartMinute:0,vesselTrackStart,vesselTrackEnd,segments:csGeometry?.segments??[],productionMidpoints:cscCheck.midpointCrossings,productionStatus:cscCheck.status,productionWarnings:cscCheck.warnings} };
writeFileSync(resolve('tools/independent-iamsar-validation/work/production-output.json'), JSON.stringify(data,null,2), 'utf8');
console.log(`Exported ${fixtures.length} PS fixtures`);
