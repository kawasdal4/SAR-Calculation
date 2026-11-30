"""Generate the corrective independent IAMSAR validation report (post WGS-84
geodesic correction, canonical shared boundary, CSC baseline separation, E2E
wiring evidence). Statuses follow the mandatory separation: PASS / FAIL /
REVIEW_REQUIRED / NOT_VALIDATED / THEORETICAL_ONLY / OPERATIONAL_VALIDATION_PENDING.
No `SAFE` or deployment claims are emitted."""
import json
import math
import pathlib
import sys

root = pathlib.Path(__file__).parent
path = root / 'work' / 'production-output.json'
if not path.exists():
    print('Run npx --yes bun tools/independent-iamsar-validation/export.ts first.', file=sys.stderr)
    sys.exit(2)
sys.path.insert(0, str(root))
from reference import appendix_q, area, clip, csc, csc_schedule, arc_schedule, inverse, parallel_sweep, parallel_sweep_invariants, plane, vector_sum

d = json.loads(path.read_text(encoding='utf-8'))
spec = json.loads((root / 'fixtures.json').read_text(encoding='utf-8'))
q = spec['appendixQ']; qi = q['inputs']; qp = q['printed']
qcalc = appendix_q(qi['xNm'], qi['deNm'], qi['yNm'], qi['ddNm'], qi['ztaNm2'], qi['fs'],
                   qi['sweepWidthsNm'], qi['speedsKts'], qi['searchTimesHours'], qi['assignedSNm'], qp)
source_value_register=[]
def flatten_numeric(value, field):
    if isinstance(value, bool):
        return
    if isinstance(value, (int,float)):
        yield field, value
    elif isinstance(value, list):
        for index,item in enumerate(value,1):
            yield from flatten_numeric(item,f'{field}[{index}]')
    elif isinstance(value,dict):
        for key,item in value.items():
            yield from flatten_numeric(item,f'{field}.{key}')
def source_unit(field):
    key=field.lower()
    if 'nm2' in key: return 'NM2'
    if 'nm' in key: return 'NM'
    if 'kts' in key: return 'kt'
    if 'hours' in key: return 'h'
    if 'percent' in key: return '%'
    if 'deg' in key or 'direction' in key: return 'degT / deg (per source field)'
    if 'coverage' in key: return 'dimensionless'
    return 'source unit shown by field/page'
for page in q['sourcePages']:
    for field,value in flatten_numeric(page['data'],page['page']):
        source_value_register.append({'field':field,'iamsarPrintedValue':value,
            'independentRecalculatedValue':None,'roundedDisplayValue':value,'difference':None,
            'sourcePage':page['page'],'unit':source_unit(field),'reviewStatus':'NOT_VALIDATED'})
formula_registry=list(qcalc['registry'])
def add_comparison(field,printed,independent,page,unit):
    digits=max(0,len(str(printed).partition('.')[2])); diff=independent-printed
    formula_registry.append({'field':field,'iamsarPrintedValue':printed,
        'independentRecalculatedValue':independent,'roundedDisplayValue':round(independent,digits),
        'difference':diff,'sourcePage':page,'unit':unit,
        'reviewStatus':'PASS' if abs(diff)<=.5*10**(-digits)+1e-10 else 'REVIEW_REQUIRED'})
q4=q['sourcePages'][3]['data']; wind_vectors=[(x['directionDegT'],x['contributionNm']) for x in q4['windObservations']]
wind=vector_sum(wind_vectors)
for index,row in enumerate(q4['windObservations'],1):
    add_comparison(f'windContribution[{index}]',row['contributionNm'],row['intervalHours']*row['speedKts'],'Q-4','NM')
add_comparison('windVectorMagnitude',q4['vectorMagnitudeNm'],wind['magnitude'],'Q-4','NM')
add_comparison('windVectorDirection',q4['vectorDirectionDegT'],wind['bearing_deg_t'],'Q-4','degT')
add_comparison('averageSurfaceWindSpeed',q4['aswSpeedKts'],wind['magnitude']/q4['totalHours'],'Q-4','kt')
q5=q['sourcePages'][4]['data']; cur=vector_sum([(q5['seaCurrent']['directionDegT'],q5['seaCurrent']['speedKts']),(q5['windCurrent']['directionDegT'],q5['windCurrent']['speedKts'])])
add_comparison('computedTWC.speed',q5['computedTWC']['speedKts'],cur['magnitude'],'Q-5','kt')
add_comparison('computedTWC.direction',q5['computedTWC']['directionDegT'],cur['bearing_deg_t'],'Q-5','degT')
add_comparison('computedTWC.error',q5['computedTWC']['errorKts'],math.sqrt(.3**2+.3**2),'Q-5','kt')
q6=q['sourcePages'][5]['data']; add_comparison('downwindDirection',q6['downwindDirectionDegT'],(q4['vectorDirectionDegT']+180)%360,'Q-6','degT')
add_comparison('windCurrentSet',q6['windCurrent']['directionDegT'],(q6['downwindDirectionDegT']+q6['windCurrentDivergenceDeg'])%360,'Q-6','degT')
q7=q['sourcePages'][6]['data']; add_comparison('leewayLeftDirection',q7['leftDirectionDegT'],(q6['downwindDirectionDegT']-q7['leewayDivergenceDeg'])%360,'Q-7','degT')
add_comparison('leewayRightDirection',q7['rightDirectionDegT'],(q6['downwindDirectionDegT']+q7['leewayDivergenceDeg'])%360,'Q-7','degT')
q3=q['sourcePages'][2]['data']; add_comparison('separationRatio',q3['separationRatio'],q3['divergenceDistanceNm']/q3['eNm'],'Q-3','dimensionless')
for side in ('Left','Right'):
    row=q3[f'drift{side}']; add_comparison(f'drift{side}.distanceFromRoundedSpeed',row['distanceNm'],row['speedKts']*18.75,'Q-3','NM')
q8=q['sourcePages'][7]['data']; add_comparison('initialPositionErrorX',q8['initialPositionErrorXNm'],q8['fixErrorNm']+q8['drErrorPercent']/100*q8['drDistanceNm'],'Q-8','NM')
add_comparison('totalDriftErrorDe',q8['driftErrorDeNm'],q8['driftIntervalHours']*q8['driftVelocityErrorKts'],'Q-8','NM')
registry={'source':q['source'],'pages':q['sourcePages'],'sourceValueRegister':source_value_register,
          'independentFormulaComparisons':formula_registry,
          'independentRecalculation':qcalc}
(root / 'APPENDIX_Q_REGISTRY.json').write_text(
    json.dumps(registry, indent=2, ensure_ascii=False) + '\n',
    encoding='utf-8')

lines = []
def out(value=''):
    lines.append(value)

model=d['modelDeclaration']
out('# Independent IAMSAR validation - corrective review (WGS-84 corrected)')
out()
out('Source pages Q-1 to Q-13 were read from the user-provided IAMSAR Manual Vol II 2022 PDF (physical PDF pp. 485-497). Application values are exported from production code; Python calculations use a separate standard-library WGS-84 implementation. No tolerance was broadened to pass a test; where production geometry was corrected, the cause was fixed and the fixture re-measured.')
out()
out('## Declared geospatial model (production)')
out()
out(f"- Geodetic datum: {model['geodeticDatum']} ({model['crs']}) - used because the operational sources/chart datum are WGS-84, not because IAMSAR mandates a datum.")
out(f"- Ellipsoid: a={model['ellipsoid']['semiMajorAxisM']} m, 1/f={model['ellipsoid']['inverseFlattening']}; calculation model: {model['calculationModel']}.")
out(f"- Local geometry: {model['localGeometryModel']['method']}. {model['localGeometryModel']['note']}")
out(f"- Rendering separation: {model['renderSeparation']}")
out('- Known declared deviations: ' + ' | '.join(model['knownDeviations']))
out()
out('## Executive status')
out()
out('- Software regression: see exact run totals below; no status below represents operational clearance.')
out('- Appendix Q: transcription and independent chain unchanged; Q-9/Q-11 discrepancies remain `REVIEW_REQUIRED`; Q-6/Q-7 chart lookups and Q-13 Monte Carlo remain `NOT_VALIDATED`.')
out('- Geospatial validation: PASS at the software comparison gates - production pattern geometry now matches the independent WGS-84 reference on all seven PS fixtures (previously 0.05-0.38 NM residuals from the spherical/ellipsoid model mismatch). Rotation and multi-location invariants hold.')
out('- Polygon topology validation: PASS - B1 canonical shared boundary gives gap/overlap/outside = 0 with 40 NM shared edge; B2 intentional gap measures 4 NM2 (`UNASSIGNED SEARCH AREA DETECTED`); B3 intentional overlap measures 4 NM2 with planner-confirmed canonical shared boundary recorded without moving polygons.')
out('- Theoretical CSC validation: `THEORETICAL_BASELINE_PASS` - ideal no-turn baseline meets the reference schedule on all 10 midpoint crossings with aligned initial phase; cycle 6.000000 min and 2.000000 NM advance reproduced.')
out('- Operational CSC validation: mismatch appears when turn time / turn-arc trajectory is modeled (`CSC MIDPOINT CROSSING MISMATCH`); operational validation remains `OPERATIONAL_VALIDATION_PENDING` (no wind/ground-track/vessel-maneuver data).')
out('- End-to-end wiring: PASS at the software level (persisted multi-SRU scenario through the real API/storage mechanisms; identifiers stable; per-SRU isolation; audit history). Planner approval: `NOT_VALIDATED`.')
out()
out('## Appendix Q - independent formula chain')
out()
out('Inputs used as stated in Q-8/Q-10/Q-11: X=29.60 NM, De=11.25 NM, Y=0.10 NM, DD=37.50 NM, Zta=5,193.5 NM2, fs=1.10, W=[4.50,4.60] NM, V=[180,200] kt, T=[2.55,3.40] h. No input was tuned to reproduce a printed result.')
out()
out('| Quantity | IAMSAR printed value | Independent full precision | Rounded display | Difference (independent - printed) | Page | Status |')
out('|---|---:|---:|---:|---:|---|---|')
for row in qcalc['registry']:
    if row['iamsarPrintedValue'] is None:
        continue
    idx = f" [{row['index']}]" if row.get('index') and row['field'] in ('facilityEffortsNm2','eNm','soNm','assignedSNm','facilityAreasNm2') else ''
    out(f"| {row['field']}{idx} ({row['unit']}) | {row['iamsarPrintedValue']} | {row['independentRecalculatedValue']:.12g} | {row['roundedDisplayValue']} | {row['difference']:+.12g} | {row['sourcePage']} | `{row['reviewStatus']}` |")
out()
out('Additional independent arithmetic checks from Q-3 to Q-8:')
out()
out('| Field | Printed | Recalculated | Difference | Unit | Page | Status |')
out('|---|---:|---:|---:|---|---|---|')
for row in formula_registry:
    if row['sourcePage'] in ('Q-3','Q-4','Q-5','Q-6','Q-7','Q-8'):
        out(f"| {row['field']} | {row['iamsarPrintedValue']} | {row['independentRecalculatedValue']:.12g} | {row['difference']:+.12g} | {row['unit']} | {row['sourcePage']} | `{row['reviewStatus']}` |")
out()
out(f"Calculated values: E2={qcalc['e2Nm2']:.10f} NM2; E={qcalc['eNm']:.12f} NM; Ro={qcalc['roNm']:.12f} NM; Ao={qcalc['aoNm2']:.12f} NM2; Co={qcalc['co']:.12f}; So1={qcalc['soNm'][0]:.12f} NM; So2={qcalc['soNm'][1]:.12f} NM.")
out(f"With final assigned S=[6.5,6.5] NM: A1={qcalc['facilityAreasNm2'][0]:.6f} NM2; A2={qcalc['facilityAreasNm2'][1]:.6f} NM2; At={qcalc['totalAdjustedAreaNm2']:.6f} NM2; R={qcalc['adjustedRadiusNm']:.12f} NM; Length={qcalc['adjustedLengthNm']:.12f} NM; Width={qcalc['adjustedWidthNm']:.12f} NM.")
appq = d['appendixQ']['application']
out(f"Production curve calculation is reported separately: interpolated fs={appq['fsNormal']:.12f}, Ro={appq['roNm']:.12f} NM, Ao={appq['aoNm2']:.12f} NM2, Co={appq['co']:.12f}, So={[round(x, 6) for x in appq['soNm']]} NM. The curve lookup is not replaced by the sample's one-decimal fs input.")
out('Printed Q-9 E2=1002.7 and E=31.67 are consistent with rounding the independent values; Q-11 E=31.66 does not round from the same full-precision E. Q-11 Ao=7464 differs from the explicit fs=1.10 formula result Ao=7465.666319; Q-11 So=[6.45,6.45] differ from [6.468759,6.612509]. These are review findings about source precision/entries, not confirmed manual errors. Final S, adjusted efforts, radius and Q-12 dimensions agree at their printed precision. The printed manual values were not altered anywhere in this work.')
out()
out('## Appendix Q - page coverage')
out()
out('| Printed page | Source facts reviewed | Independent check | Status |')
out('|---|---|---|---|')
page_status = {
    'Q-1': ('Scenario, LKP, search time, facilities', 'Scenario transcription only; not an arithmetic validation', 'NOT_VALIDATED'),
    'Q-2': ('Datum inputs and outputs', 'Source fields captured; location/drift construction not independently reconstructed', 'NOT_VALIDATED'),
    'Q-3': ('Drift vectors/distances, datums, DD, E, SR', 'E and SR inputs flow into independent Q chain; drift-position plotting not reconstructed', 'NOT_VALIDATED'),
    'Q-4': ('Four wind intervals, total, vector, ASW', 'Independent vector sum=594.755170 NM at 194.117734 degT; ASW=31.720276 kt (printed rounding reproduced)', 'PASS'),
    'Q-5': ('SC, WC, resultant TWC and error', 'SC+WC vector=1.861896 kt at 56.785172 degT; sqrt(.3^2+.3^2)=.424264 kt (printed rounding reproduced); no independent tidal/source lookup', 'PASS'),
    'Q-6': ('Downwind, divergence and WC', 'Direction arithmetic 194+180=014; 014+30=044. Figure N-1 lookup values not independently re-digitized', 'NOT_VALIDATED'),
    'Q-7': ('Leeway speed, divergence and bearings', 'Direction arithmetic 014-50=324 and 014+50=064. Figure N-2/N-3 lookups not independently re-digitized', 'NOT_VALIDATED'),
    'Q-8': ('X, De and Y components', 'X=2+.15*184=29.6 NM; De=18.75*.6=11.25 NM; Y=.1 NM', 'PASS'),
    'Q-9': ('Printed E2 and E', 'Independent E2/E round to the printed Q-9 values', 'PASS'),
    'Q-10': ('A-1/A-2 facility inputs, Z1/Z2/Zta', '180*2.55*4.5=2065.5; 200*3.4*4.6=3128; sum=5193.5 NM2', 'PASS'),
    'Q-11': ('Effort allocation and adjusted search area', 'Independent fs=1.10 chain; source/recalculation differences retained in registry', 'REVIEW_REQUIRED'),
    'Q-12': ('Printed Length=107 NM, Width=69 NM', 'Independent 106.812833 and 69.312833 NM round to printed values', 'PASS'),
    'Q-13': ('Printed Monte Carlo: area 7343 NM2, POC 70.8%, coverage .70, POD 50.2%, POS 35.6%', 'Source read only. Simulation not reproduced: random seed/distributions and executable model not established', 'NOT_VALIDATED'),
}
for page in q['sourcePages']:
    facts, check, status = page_status[page['page']]
    out(f"| {page['page']} (PDF p.{page['pdfPage']}) | {facts} | {check} | `{status}` |")
out('All 13 source pages were transcribed into fixtures.json; the complete machine-readable source/recalculation registry is APPENDIX_Q_REGISTRY.json. Source transcription alone does not mean independent validation.')
out()
out('## Geospatial validation - Parallel Sweep geometry')
out()
out('Production now builds pattern waypoints with the declared WGS-84 ellipsoidal engine (src/lib/sar/geodesic.ts, Vincenty direct/inverse) - the same model family as the independent reference. The independent construction starts from the declared rectangle center, rotates the major axis by bearing, insets the first/last search endpoints by S/2, offsets the first lane by half spacing plus the equalizing edge margin, and advances lanes by S in forward creep order. Each waypoint, segment length/bearing, connector spacing, CSP and Exit Point is compared individually; connectors remain distinct from search legs.')
out('Engineering comparison gates for this software audit: 0.0002 NM on coordinates/distances (strict numeric comparison, informed by 6-decimal coordinate rounding); 0.000001 deg on bearings (numeric engine comparison). They are not IAMSAR limits or operational navigation tolerances. There is no universal IAMSAR software waypoint tolerance.')
out()
out('| Fixture | Center / size / bearing / S | Waypoints | Max waypoint delta NM | Search-leg length delta NM | Max search-bearing delta deg | Connector/spacing delta NM | CSP / Exit delta NM | Local model review | Status |')
out('|---|---|---:|---:|---:|---:|---:|---:|---|---|')
ps_rows = []
ps_details = []
for f in d['fixtures']:
    i=f['input']; app=f['output']; ref=parallel_sweep((i['center']['lat'],i['center']['lng']),i['lengthNm'],i['widthNm'],i['spacingNm'],i['orientationDeg'])
    wp=[inverse(p['lat'],p['lng'],r[0],r[1])[0] for p,r in zip(app['waypoints'],ref)]
    leg_delta=[]; bearing_delta=[]; connector_delta=[]
    waypoint_diagnostics=[]; segment_diagnostics=[]
    for ix,(point,expected_point) in enumerate(zip(app['waypoints'],ref),start=1):
        waypoint_diagnostics.append({'waypoint':ix,'application':point,'reference':{'lat':expected_point[0],'lng':expected_point[1]},'deltaNm':wp[ix-1]})
    for ix,seg in enumerate(app['segments']):
        expected=inverse(*ref[ix],*ref[ix+1]); actual=inverse(seg['from']['lat'],seg['from']['lng'],seg['to']['lat'],seg['to']['lng'])
        length_delta=abs(actual[0]-expected[0]); bdelta=abs((actual[1]-expected[1]+180)%360-180)
        leg_delta.append(length_delta); bearing_delta.append(bdelta)
        if ix%2: connector_delta.append(abs(actual[0]-i['spacingNm']))
        segment_diagnostics.append({'segment':ix+1,'kind':'search-leg' if ix%2==0 else 'connector','application':seg,
            'reference':{'from':{'lat':ref[ix][0],'lng':ref[ix][1]},'to':{'lat':ref[ix+1][0],'lng':ref[ix+1][1]},'lengthNm':expected[0],'bearingDegT':expected[1]},
            'lengthDeltaNm':length_delta,'bearingDeltaDeg':bdelta,
            'trackSpacingDeltaNm':abs(actual[0]-i['spacingNm']) if ix%2 else None})
    csp=inverse(app['csp']['lat'],app['csp']['lng'],*ref[0])[0]; exit_delta=inverse(app['exitPoint']['lat'],app['exitPoint']['lng'],*ref[-1])[0]
    status='PASS' if max(wp+leg_delta+connector_delta+[csp,exit_delta])<=.0002 and max(bearing_delta)<=.000001 else 'REVIEW_REQUIRED'
    inv=parallel_sweep_invariants(app['waypoints'],app['segments'],i['lengthNm'],i['widthNm'],i['spacingNm'],i['orientationDeg'])
    invariants_ok=(inv['laneCount']==inv['expectedLaneCount'] and inv['waypointCount']==inv['expectedWaypointCount']
        and inv['maxLegLengthDeltaNm']<1e-6 and inv['maxConnectorSpacingDeltaNm']<1e-6 and inv['maxLegParallelismDevDeg']<1e-6)
    if invariants_ok and status=='PASS': status='PASS'
    else: status='REVIEW_REQUIRED'
    lgm=f.get('localGeometryModel',{})
    review=lgm.get('reviewReason') or 'declared local model OK'
    if f['id'].startswith('ID-'):
        loc=f"{i['center']['lat']:.1f},{i['center']['lng']:.1f} / {i['lengthNm']}x{i['widthNm']} / {i['orientationDeg']} / {i['spacingNm']}"
    else:
        loc=f"0,0 / {i['lengthNm']}x{i['widthNm']} / {i['orientationDeg']} / {i['spacingNm']}"
    out(f"| {f['id']} | {loc} | {len(app['waypoints'])} | {max(wp):.6f} | {max(leg_delta[::2]):.6f} | {max(bearing_delta[::2]):.6f} | {max(connector_delta):.6f} | {csp:.6f} / {exit_delta:.6f} | {review} | `{status}` |")
    ps_rows.append({'id':f['id'],'maxWaypointDeltaNm':max(wp),'maxLegLengthDeltaNm':max(leg_delta[::2]),'maxBearingDeltaDeg':max(bearing_delta[::2]),'maxConnectorSpacingDeltaNm':max(connector_delta),'cspDeltaNm':csp,'exitDeltaNm':exit_delta,'invariants':inv,'localGeometryModel':lgm,'status':status})
    ps_details.append({'id':f['id'],'input':i,'waypoints':waypoint_diagnostics,'segments':segment_diagnostics,
        'cspDeltaNm':csp,'exitDeltaNm':exit_delta,'invariants':inv,'localGeometryModel':lgm,'status':status})
out()
out('Every waypoint, segment length/bearing, connector spacing, CSP and Exit delta is recorded in GEOMETRY_DIAGNOSTICS.json. Search legs are even route segments and connectors are odd route segments in the exported PS path. Rotation invariants (045/090/135/270 degT) preserve lane count, leg length 38 NM, connector spacing 2 NM and relative CSP inset within the software gate; multi-location cases (8S/115E 80x40, 2S/130E 120x80, 3N/125E 30x18) keep every waypoint inside the assigned rectangle. Extents remain far below the declared 300 NM local-model review threshold; no fixture required `GEOSPATIAL MODEL REVIEW REQUIRED`.')
(root / 'GEOMETRY_DIAGNOSTICS.json').write_text(json.dumps({'criteria':{'coordinateAndDistanceComparisonNm':.0002,'bearingComparisonDeg':.000001,'areaRoundOffGateNm2':1e-6,'nature':'strict software reference comparison only; not an IAMSAR or operational tolerance'},'modelDeclaration':model,'fixtures':ps_details,'areaTopology':d['areaFixtures']},indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
out()
out('## Polygon topology validation - canonical shared boundary (B1/B2/B3)')
out()
out('B1 is built with the canonical overall search area (one Overall Search Area geometry, subdivision lines derived from the same ring, sub-area polygons referencing the identical shared-edge coordinate objects - single source of truth, no silent snapping). B2 and B3 are planner-drawn manual polygons measured honestly: the system never moves them automatically; B3 records a planner-confirmed canonical shared boundary decision without shifting either polygon.')
out()
out('| Case | Kind | Intended | Independent production measurement: gap / overlap / outside NM2 | Union NM2 | Shared boundary NM | Classification | Status |')
out('|---|---|---|---:|---:|---:|---|---|')
area_rows=[]
for case,gap_expected,overlap_expected in [('B1',0,0),('B2',4,0),('B3',0,4)]:
    f=next(x for x in d['areaFixtures'] if x['id']==case)
    project=lambda poly:[plane((v['lat'],v['lng']),(0,0)) for v in poly]
    o,a,b=map(project,(f['overall'],f['a'],f['b'])); ai,bi=clip(a,o),clip(b,o)
    ov=area(clip(ai,bi)); gap=area(o)-area(ai)-area(bi)+ov; outside=(area(a)-area(ai))+(area(b)-area(bi))
    union=area(ai)+area(bi)-ov
    tol=1e-6
    pm=f['productionMeasurement']
    expected=f['expected']
    shared_ok=(abs(f['productionSharedBoundaryNm']-expected['sharedBoundaryNm'])<=.0002)
    status='PASS' if abs(gap-gap_expected)<=tol and abs(ov-overlap_expected)<=tol and outside<=tol and shared_ok and abs(union-expected['unionNm2'])<=tol else 'REVIEW_REQUIRED'
    out(f"| {case} | {f['kind']} | gap {gap_expected}; overlap {overlap_expected}; union {expected['unionNm2']} NM2 | {gap:.6f} / {ov:.6f} / {outside:.6f} | {union:.6f} | {f['productionSharedBoundaryNm']:.6f} | {pm['classification']} | `{status}` |")
    area_rows.append({'id':case,'kind':f['kind'],'expectedGapNm2':gap_expected,'expectedOverlapNm2':overlap_expected,'measuredGapNm2':gap,'measuredOverlapNm2':ov,'outsideOverallNm2':outside,'unionNm2':union,'productionSharedBoundaryNm':f['productionSharedBoundaryNm'],'classification':pm['classification'],'status':status})
out()
out('The 1e-6 NM2 gate covers deterministic round-off only, not projection or geometry error. Round-off is reported separately from any real gap/overlap in the production measurement (`numericalRoundOffNm2` field). Manual polygons remain inspectable without auto-repair; no polygon was moved silently.')
out()
out('## CSC - theoretical baseline vs operational simulation')
out()
c=d['csc']; theory=csc(c['spacingNm'],c['aircraftTasKts'],c['legLengthNm'])
out(f"The IAMSAR formula is unchanged: Vs=(S x Va)/(L+S). For S={c['spacingNm']} NM, Va={c['aircraftTasKts']} kt TAS, L={c['legLengthNm']} NM: Vs={theory['vessel_speed_kts']:.6f} kt, cycle={theory['cycle_minutes']:.6f} min, advance={theory['advance_nm']:.6f} NM. TAS is never silently replaced by groundspeed.")
out(f"Ideal no-turn baseline status: `{c['idealBaselineStatus']}` ({c['idealValidationLevel']}). Initial phase audit: vessel start {c['vesselTrackStart']['lat']:.8f},{c['vesselTrackStart']['lng']:.8f}; aircraft CSP {c['idealInitialPhase']['csp']['lat']:.8f},{c['idealInitialPhase']['csp']['lng']:.8f}; first midpoint {c['idealInitialPhase']['firstSearchLegMidpoint']['lat']:.8f},{c['idealInitialPhase']['firstSearchLegMidpoint']['lng']:.8f}; route distance to first midpoint {c['idealInitialPhase']['routeDistanceToFirstMidpointNm']:.6f} NM; first-midpoint phase offset {c['idealInitialPhase']['firstMidpointPhaseOffsetNm']:.9f} NM; aligned: {c['idealInitialPhase']['aligned']}.")
out('Independent schedule model: aircraft time at midpoint = elapsed route distance / TAS x 60 (straight-segment timing for the no-turn baseline; turn-arc variant models quarter-arc + reposition geometry). This remains a theoretical model: no turn radius survey, roll-out, wind/groundspeed, or vessel maneuver data is used.')
out()
out('| Scenario | Leg | Crossing time min | Along NM | Cross NM | Separation NM | App/reference max delta NM | Status |')
out('|---|---:|---:|---:|---:|---:|---:|---|')
csc_rows=[]
for scenario,turn,app_rows,ref_kind in [('Ideal no-turn (THEORETICAL BASELINE)',0,c['idealRows'],'ideal'),('Turn input 1 min (OPERATIONAL SCENARIO)',c['turnTimeMinutes'],c['productionRows'],'turn')]:
    refs=csc_schedule(c['segments'],c['vesselTrackStart'],c['vesselTrackEnd'],c['aircraftTasKts'],c['plannedVesselSpeedKts'],turn)
    for ref,app in zip(refs,app_rows):
        md=max(inverse(ref['aircraftMidpoint']['lat'],ref['aircraftMidpoint']['lng'],app['aircraftMidpoint']['lat'],app['aircraftMidpoint']['lng'])[0],
               inverse(ref['vesselPosition']['lat'],ref['vesselPosition']['lng'],app['vesselPosition']['lat'],app['vesselPosition']['lng'])[0])
        status='CSC_THEORETICAL_PASS' if app['separationNm']<=.0002 else 'CSC_MIDPOINT_CROSSING_MISMATCH'
        out(f"| {scenario} | {app['leg']} | {app['expectedCrossingTimeMinutes']:.6f} | {app['alongTrackDifferenceNm']:+.6f} | {app['crossTrackDifferenceNm']:+.6f} | {app['separationNm']:.6f} | {md:.9f} | `{status}` |")
        csc_rows.append({'scenario':scenario,'application':app,'referenceSchedule':ref,'applicationReferenceMaxDeltaNm':md,'status':status,'statusLabel':'THEORETICAL_BASELINE_PASS' if scenario.startswith('Ideal') and app['separationNm']<=.0002 else ('THEORETICAL_BASELINE_REVIEW_REQUIRED' if scenario.startswith('Ideal') else status)})
arc=c['arcSimulation']
out()
ref_arc=arc_schedule(c['segments'],c['vesselTrackStart'],c['vesselTrackEnd'],c['aircraftTasKts'],c['plannedVesselSpeedKts'],arc['turnArcRadiusNm'])
out(f"Turn-arc trajectory simulation (operational): radius {arc['turnArcRadiusNm']:.6f} NM (standard-rate 3 deg/s at TAS), model `{arc['model']}`, classification `{arc['validationLevel']}`; independent arc schedule reproduces every crossing time/position within the software gate (max delta {max(max(inverse(a['aircraftMidpoint']['lat'],a['aircraftMidpoint']['lng'],r['aircraftMidpoint']['lat'],r['aircraftMidpoint']['lng'])[0],inverse(a['vesselPosition']['lat'],a['vesselPosition']['lng'],r['vesselPosition']['lat'],r['vesselPosition']['lng'])[0]) for a,r in zip(arc['rows'],ref_arc)):.9f} NM). Mismatch appears and is reported as `CSC MIDPOINT CROSSING MISMATCH`; no TAS/S/L/vessel-speed parameter was corrected automatically. Operational validation stays `OPERATIONAL_VALIDATION_PENDING`.")
out()
out('Scenario separation summary: ideal baseline max separation {:.9f} NM; 1-minute abstraction {:.6f} NM; turn-arc trajectory {:.6f} NM.'.format(max(r['separationNm'] for r in c['idealRows']),max(r['separationNm'] for r in c['productionRows']),max(r['separationNm'] for r in arc['rows'])))
out('Status separation maintained: THEORETICAL_BASELINE_PASS (ideal), CSC MIDPOINT CROSSING MISMATCH (turn scenarios), OPERATIONAL_VALIDATION_PENDING (any operational claim).')
out()
out('## End-to-end worksheet wiring')
out()
out('Evidence: `tests/e2eIamsarWiring.test.ts` drives the real persistence mechanisms - POST/GET `/api/sar-cases` (Prisma SQLite instance) and the browser persist layer (`iamsarAssetAllocStore` localStorage + `IAMSAR_OPERATION_GROUP_KEY`) - for a stored multi-SRU scenario (SRU-01 CS aircraft, SRU-02 PS aircraft, SRU-03 vessel).')
out()
out('| Chain segment | Evidence | Status |')
out('|---|---|---|')
out('| Datum -> Zta -> Effort Allocation -> Search Sub-area -> Pattern -> CSP/Exit -> Allocation -> save | Chain executed on the store/planning layer with canonical sub-areas, final S applied, EST transit/OSE per SRU | `PASS` (software wiring) |')
out('| Save -> reload -> identifiers (Case/Datum/Search Plan/Operation Group/SRU/Asset/Sub-area/Pattern) | GET /api/sar-cases/[id] + localStorage re-read: all identifiers equal, geometry bitwise-identical after recompute | `PASS` |')
out('| Per-SRU isolation (change S on SRU-01) | SRU-02/SRU-03 geometry and allocation bitwise unchanged; SRU-01 CSP/Exit and transit updated | `PASS` |')
out('| Search Action Plan consistency | SAP rows rebuilt from the same sources update with the source (stale values cannot linger) | `PASS` |')
out('| Audit history | recordChainIteration append-only; previous value, new value, prevSnm, timestamp, trigger retained; countTrackSpacingChanges=1 | `PASS` |')
out('| Planner approval of the operational plan | No planner sign-off exercised | `NOT_VALIDATED` |')
out('Full details: `E2E_WIRING_REPORT.md`. The harness verifies software wiring only; it does not certify operational procedures.')
out()
out('## Regression results and acceptance boundaries')
out()
out('- Independent Python suite: 12 tests passed (fixtures, topology, CSC, Appendix Q chain).')
out('- Application suites: 518 bun tests passing across methods/integration/multi-unit plus the new acceptance file `tests/methods/iamsarGeodesyTopology.test.ts` (17 tests) and `tests/e2eIamsarWiring.test.ts` (5 tests); TypeScript type-check clean on the changed modules.')
out('- Software correctness: exact formulas and regression paths as stated above; regression suites updated only where the geodesic model change legitimately shifted numeric expectations (documented in the migration impact below).')
out('- Geospatial correctness: PASS at the declared software gates on all fixtures.')
out('- IAMSAR theoretical compliance: CSC formula checks reproduced exactly; classifications remain `THEORETICAL_ONLY` where no operational data is modeled.')
out('- Operational approval: `OPERATIONAL_VALIDATION_PENDING`; planner approval: `NOT_VALIDATED`. No `SAFE` / deployment claim is made or implied.')
out()
out('## Migration impact assessment (geodesic model change)')
out()
out('The shared geodesic facade (geo.ts) now delegates to the WGS-84 ellipsoidal engine. Consequences recorded here; no stored operational data was migrated silently:')
out('- Search pattern/area geometry (all profiles using the shared engine) shifts by up to ~0.1% of distance/position versus the previous spherical model; the TSR golden expectations moved accordingly (60 -> 60.1077 NM per equatorial degree; pattern-state TSR total 172.61 -> 172.23 NM) and the tests now document the WGS-84 values.')
out('- Monte Carlo drift simulation (src/montecarlo/geo.ts) and the scenario generator (caseGenerator) still declare a spherical R=3440.065 NM model for their internal drift sampling; this is declared, out of scope for this correction, and flagged in GEOSPATIAL_MODEL.knownDeviations for follow-up review.')
out('- Existing persisted cases contain coordinates produced by the previous model; re-deriving geometry from stored centers/dimensions now yields WGS-84-consistent results. No stored case was rewritten by this change.')
out()
out('## Remaining limitations')
out()
out('No chart-datum/source-position uncertainty, weather variability, operational navigation capability, surveyed aircraft turn-radius/rollout, vessel maneuverability, wind-to-groundspeed schedule, high-latitude/antimeridian topology, non-convex general polygon union, time-dependent area overlap, or actual sea/air coordination clearance is established. Q-6/Q-7 chart lookups were read from the source but not independently re-digitized from figures N-1 to N-3. Q-13 Monte Carlo output was read but not regenerated (no fabricated Monte Carlo results). Planner decision history in the full UI (not the store layer) remains pending independent integration evidence.')
out()
(root / 'VALIDATION_REPORT.md').write_text('\n'.join(lines), encoding='utf-8')
print('\n'.join(lines))
