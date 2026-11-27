import { emptyAssetPatternPlan, computeAssetPatternGeometry, resolveEffectiveTrackSpacing } from '../../src/methods/iamsar/assetPattern';
import { bearingDeg } from '../../src/lib/sar/geo';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assetSearchAreaPolygon } from '../../src/methods/iamsar/multiUnit';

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
const data = { schema:'independent-iamsar-validation/v1', fixtures, areaFixtures,
  csc:{spacingNm:spec.csc.spacingNm,aircraftTasKts:spec.csc.aircraftTasKts,csLegLengthNm:spec.csc.legLengthNm,plannedVesselSpeedKts:spec.csc.expectedVesselSpeedKts,aircraftStartMinute:0,vesselStartMinute:0} };
writeFileSync(resolve('tools/independent-iamsar-validation/work/production-output.json'), JSON.stringify(data,null,2), 'utf8');
console.log(`Exported ${fixtures.length} PS fixtures`);
