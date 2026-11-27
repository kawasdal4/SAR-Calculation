import { describe, expect, it } from 'bun:test';
import { computeAssetPatternGeometry, emptyAssetPatternPlan } from '../src/methods/iamsar/assetPattern';
import { upsDirect } from '../src/lib/sar/upsGeodesic';
import { bearingDeg, distanceNm } from '../src/lib/sar/geo';
import { EMPTY_IAMSAR_OPERATION_GROUP, assetSearchAreaPolygon, convexOverlapAreaNm2, proposeCoordinationZone, validateIamsarCsc, validateIamsarMultiUnit, validateIamsarPolygon, validateIamsarSubAreas, validateZoneIntersections, type IamsarMultiUnit } from '../src/methods/iamsar/multiUnit';

const group = (method: 'flow' | 'independent-sector' | 'visual') => ({ ...EMPTY_IAMSAR_OPERATION_GROUP, mode: 'multi' as const, method, operationId: 'OP-1' });
const unit = (id: string, type: string, patch: Partial<IamsarMultiUnit['plan']> = {}): IamsarMultiUnit => ({
  id, name: id, type, plan: { ...emptyAssetPatternPlan(id), callSign: id, code: 'PS', subAreaId: id, orientationDeg: 45, searchAltitudeM: 600, commenceTime: '10:00', searchSequence: 1, ...patch },
});

function rectangle(id: string, type: string, center: {lat:number;lng:number}, patch: Partial<IamsarMultiUnit['plan']> = {}): IamsarMultiUnit {
  return unit(id,type,{center,lengthNm:10,widthNm:4,orientationDeg:90,prelimSnm:1, ...patch});
}

describe('IAMSAR multi-unit coordination checks', () => {
  it('accepts coordinated adjacent PS assignments with 150 m altitude separation and ACO', () => {
    const center={lat:0,lng:0};const next=upsDirect(center,180,4);
    const units = [rectangle('a1', 'fixed-wing-aircraft', center), rectangle('a2', 'helicopter', next, { searchAltitudeM: 750, commenceTime: '10:10', searchSequence:2 })];
    expect(validateIamsarMultiUnit({ ...group('flow'), aco: 'ACO-1' }, units)).toEqual([
      'Periksa pada peta bahwa sub-area benar-benar adjacent tanpa gap/overlap, CSP terpisah, arah creep sama, dan urutan aircraft pertama sesuai IAMSAR 7.5.5. Pemeriksaan otomatis belum menyertifikasi topologi area.',
    ]);
  });

  it('warns when Flow aircraft have uncoordinated bearings or insufficient vertical separation', () => {
    const units = [unit('a1', 'fixed-wing-aircraft'), unit('a2', 'fixed-wing-aircraft', { orientationDeg: 90, searchAltitudeM: 650 })];
    const warnings = validateIamsarMultiUnit(group('flow'), units);
    expect(warnings.some((item) => item.includes('alignment'))).toBe(true);
    expect(warnings.some((item) => item.includes('150 m'))).toBe(true);
    expect(warnings.some((item) => item.includes('ACO'))).toBe(true);
  });

  it('limits Independent Sector Search to one aircraft and one vessel', () => {
    const units = [unit('a1', 'fixed-wing-aircraft', { code: 'VS' }), unit('a2', 'helicopter', { code: 'VS' }), unit('v1', 'rescue-vessel', { code: 'VS' })];
    expect(validateIamsarMultiUnit(group('independent-sector'), units).some((item) => item.includes('satu aircraft dan satu vessel'))).toBe(true);
  });

  it('keeps OS fail-closed unless both planner overrides exist', () => {
    const warnings = validateIamsarMultiUnit(group('visual'), [unit('a1', 'fixed-wing-aircraft', { code: 'OS' }), unit('v1', 'rescue-vessel')]);
    expect(warnings.some((item) => item.includes('fail-closed'))).toBe(true);
  });
});

describe('IAMSAR zones, area geometry and CSC', () => {
  it('validates polygons and detects rectangular sub-area overlap', () => {
    const a=rectangle('a','fixed-wing-aircraft',{lat:0,lng:0});
    const b=rectangle('b','helicopter',{lat:0,lng:0.04});
    const pa=assetSearchAreaPolygon(a.plan)!;const pb=assetSearchAreaPolygon(b.plan)!;
    expect(validateIamsarPolygon(pa).valid).toBe(true);
    expect(convexOverlapAreaNm2(pa,pb)).toBeGreaterThan(0);
    expect(validateIamsarPolygon([{lat:0,lng:0},{lat:1,lng:1},{lat:0,lng:1},{lat:1,lng:0}]).valid).toBe(false);
  });

  it('proposes a Coordination Zone only from an actual shared edge', () => {
    const center={lat:0,lng:0};const next=upsDirect(center,180,4);
    const a=rectangle('a','fixed-wing-aircraft',center);const b=rectangle('b','helicopter',next);
    expect(proposeCoordinationZone(a.plan,b.plan,2)?.length).toBe(4);
    expect(proposeCoordinationZone(a.plan,rectangle('c','helicopter',{lat:1,lng:1}).plan,2)).toBeNull();
  });

  it('raises No Fly conflict when a planned CS leg crosses an active zone', () => {
    const aircraft=unit('a1','fixed-wing-aircraft',{code:'CS',center:{lat:0,lng:0},lengthNm:40,widthNm:20,prelimSnm:2,commenceTime:'10:00'});
    const group={...EMPTY_IAMSAR_OPERATION_GROUP,mode:'multi' as const,zones:[{id:'NFZ-1',type:'no-fly' as const,polygon:[{lat:-0.05,lng:-0.05},{lat:-0.05,lng:0.05},{lat:0.05,lng:0.05},{lat:0.05,lng:-0.05}],widthNm:null,adjacentSubAreas:[],participatingSruIds:['a1'],activeFrom:'09:00',activeUntil:'11:00',reason:'hazard',entryConditions:'',communicationProcedure:'',exitReporting:'',disposition:'reassessment' as const,confirmed:true}]};
    expect(validateZoneIntersections(group,[aircraft]).some((warning)=>warning.includes('NO FLY ZONE CONFLICT'))).toBe(true);
  });

  it('does not call an inactive No Fly crossing an active conflict', () => {
    const aircraft=unit('a1','fixed-wing-aircraft',{code:'CS',center:{lat:0,lng:0},lengthNm:40,widthNm:20,prelimSnm:2,commenceTime:'10:00'});
    const zone={id:'NFZ-1',type:'no-fly' as const,polygon:[{lat:-0.05,lng:-0.05},{lat:-0.05,lng:0.05},{lat:0.05,lng:0.05},{lat:0.05,lng:-0.05}],widthNm:null,adjacentSubAreas:[],participatingSruIds:['a1'],activeFrom:'11:00',activeUntil:'12:00',reason:'hazard',entryConditions:'',communicationProcedure:'',exitReporting:'',disposition:'reassessment' as const,confirmed:true};
    expect(validateZoneIntersections({...EMPTY_IAMSAR_OPERATION_GROUP,zones:[zone]},[aircraft]).some((warning)=>warning.includes('NO FLY ZONE CONFLICT'))).toBe(false);
  });

  it('checks transit routes against a No Fly Zone and reports restricted unsearched area', () => {
    const aircraft=unit('a1','fixed-wing-aircraft',{code:'PS',center:{lat:0,lng:0},lengthNm:10,widthNm:4,prelimSnm:2,departurePos:{lat:0,lng:-0.3},commenceTime:'10:00'});
    const departure=aircraft.plan.departurePos!;const csp=computeAssetPatternGeometry(aircraft.plan,2).csp!;
    const transitMid=upsDirect(departure,bearingDeg(departure,csp),distanceNm(departure,csp)/2);
    const zone={id:'NFZ-TRANSIT',type:'no-fly' as const,polygon:[upsDirect(transitMid,0,.5),upsDirect(transitMid,90,.5),upsDirect(transitMid,180,.5),upsDirect(transitMid,270,.5)],widthNm:null,adjacentSubAreas:[],participatingSruIds:['a1'],activeFrom:'09:00',activeUntil:'11:00',reason:'hazard',entryConditions:'',communicationProcedure:'',exitReporting:'',disposition:'reassessment' as const,confirmed:true};
    const conflict=validateZoneIntersections({...EMPTY_IAMSAR_OPERATION_GROUP,zones:[zone]},[aircraft]);
    expect(conflict.some((warning)=>warning.includes('Transit Go'))).toBe(true);
    const polygon=assetSearchAreaPolygon(aircraft.plan)!;
    const restrictedZone={...zone,id:'NFZ-AREA',polygon:[upsDirect({lat:0,lng:0},0,.5),upsDirect({lat:0,lng:0},90,.5),upsDirect({lat:0,lng:0},180,.5),upsDirect({lat:0,lng:0},270,.5)]};
    const restricted=validateIamsarSubAreas([{...aircraft,finalSnm:2}],polygon,[restrictedZone]);
    expect(restricted.some((check)=>check.id==='restricted-NFZ-AREA'&&check.message.includes('tidak dihitung sebagai searched'))).toBe(true);
  });

  it('uses explicit TAS, final S and CS leg length in CSC speed and midpoint calculations', () => {
    const center={lat:0,lng:0};
    const aircraft=rectangle('a','fixed-wing-aircraft',center,{code:'CS',lengthNm:40,widthNm:20,eaColumn:1,orientationDeg:90,commenceTime:'10:00'});
    const vessel=rectangle('v','rescue-vessel',center,{code:'',commenceTime:'10:00'});
    const result=validateIamsarCsc({aircraft,vessel,finalSnm:2,aircraftTasKts:100,plannedVesselSpeedKts:10,aircraftStartTime:'10:00',vesselStartTime:'10:00',turnTimeMinutes:1,vesselTrackStart:upsDirect(center,270,20),vesselTrackEnd:upsDirect(center,90,20)});
    expect(result.requiredSpeedKts).toBeCloseTo(10,3);
    expect(result.midpointCrossings.length).toBe(20);
    expect(result.warnings.some((warning)=>warning.includes('search leg aircraft yang tidak tegak lurus'))).toBe(false);
    expect(result.missing).toEqual([]);
  });

  it('accepts zero turn time only as an explicitly theoretical CSC baseline', () => {
    const center={lat:0,lng:0};
    const aircraft=rectangle('a','fixed-wing-aircraft',center,{code:'CS',lengthNm:40,widthNm:20,eaColumn:1,orientationDeg:90,commenceTime:'10:00'});
    const vessel=rectangle('v','rescue-vessel',center,{code:'',commenceTime:'10:00'});
    const result=validateIamsarCsc({aircraft,vessel,finalSnm:2,aircraftTasKts:100,plannedVesselSpeedKts:10,aircraftStartTime:'10:00',vesselStartTime:'10:00',turnTimeMinutes:0,vesselTrackStart:upsDirect(center,270,20),vesselTrackEnd:upsDirect(center,90,20)});
    expect(result.missing).toEqual([]);
    expect(result.midpointCrossings).toHaveLength(20);
    expect(result.warnings.some((warning)=>warning.includes('baseline teoritis'))).toBe(true);
  });
});
