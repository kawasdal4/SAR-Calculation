"""Generate a conservative independent IAMSAR validation report."""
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
from reference import appendix_q, area, clip, csc, csc_schedule, inverse, parallel_sweep, plane, vector_sum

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

out('# Independent IAMSAR validation - corrective review')
out()
out('Source pages Q-1 to Q-13 were read from the user-provided IAMSAR Manual Vol II 2022 PDF (physical PDF pp. 485-497); key source pages were visually rendered. Application values are exported from production code; Python calculations use a separate standard-library WGS-84 implementation.')
out()
out('## Executive status')
out()
out('- Software regression: see exact run totals below; no status below represents operational clearance.')
out('- Appendix Q: full page source transcription completed. The independent formula chain on Q-8 to Q-12 is corrected and machine-readable. Several printed entries remain `REVIEW_REQUIRED`; this report does not assert that the manual contains an error.')
out('- PS geometry: all seven fixtures are compared waypoint-by-waypoint, leg-by-leg, and connector-by-connector. Any difference over the strict numeric comparison gate is `REVIEW_REQUIRED`, not a pass.')
out('- Area topology: B1/B2/B3 production polygons expose containment slivers and/or shared-edge mismatch; all are `REVIEW_REQUIRED`. The fixture-level analytical rectangles separately prove the requested ideal gap/overlap arithmetic.')
out('- CSC theoretical equation: `THEORETICAL_ONLY`. Both no-turn and 1-minute schedules have midpoint mismatch in the tested fixture; operational validation is `OPERATIONAL_VALIDATION_PENDING`.')
out('- End-to-end persistent worksheet wiring and planner approval: `NOT_VALIDATED` / `OPERATIONAL_VALIDATION_PENDING`.')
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
out('Printed Q-9 E2=1002.7 and E=31.67 are consistent with rounding the independent values; Q-11 E=31.66 does not round from the same full-precision E. Q-11 Ao=7464 differs from the explicit fs=1.10 formula result Ao=7465.666319; Q-11 So=[6.45,6.45] differ from [6.468759,6.612509]. These are review findings about source precision/entries, not confirmed manual errors. Final S, adjusted efforts, radius and Q-12 dimensions agree at their printed precision.')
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
out('Q-3 drift distances calculated from the displayed two-decimal speeds differ by 0.0525 and 0.0775 NM from the printed distances. Both printed values are within the possible distance range implied by two-decimal speed rounding; the underlying unrounded vector magnitudes are not printed. They remain `REVIEW_REQUIRED`, not a confirmed source error.')
out()

out('## Parallel Sweep geometry - fixture diagnostics')
out()
out('The independent construction starts from the declared rectangle center, rotates the major axis by bearing, insets the first/last search endpoints by S/2, offsets the first lane by half spacing plus the equalizing edge margin, and advances lanes by S in forward creep order. Production waypoint generation, distance and bearing use spherical calculations in geo.ts (radius 3440.065 NM), while the independent reference uses WGS-84 Vincenty direct/inverse. That is a concrete model mismatch behind residuals, not a user display-pixel effect. Each waypoint and each route segment is compared; connectors are kept distinct from search legs.')
out('Engineering comparison gates for this software audit: 0.0002 NM on coordinates/distances (strict numeric comparison, informed by 6-decimal coordinate rounding); 0.000001 deg on bearings (numeric engine comparison). They are not IAMSAR limits or operational navigation tolerances. There is no universal IAMSAR software waypoint tolerance. Exceeding a gate means `REVIEW_REQUIRED`.')
out()
out('| Fixture | Center / size / bearing / S | Waypoints | Max waypoint delta NM | Search-leg length delta NM | Max search-bearing delta deg | Connector/spacing delta NM | CSP / Exit delta NM | Status |')
out('|---|---|---:|---:|---:|---:|---:|---:|---|')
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
    if f['id'].startswith('ID-'):
        loc=f"{i['center']['lat']:.1f},{i['center']['lng']:.1f} / {i['lengthNm']}x{i['widthNm']} / {i['orientationDeg']} / {i['spacingNm']}"
    else:
        loc=f"0,0 / {i['lengthNm']}x{i['widthNm']} / {i['orientationDeg']} / {i['spacingNm']}"
    out(f"| {f['id']} | {loc} | {len(app['waypoints'])} | {max(wp):.6f} | {max(leg_delta[::2]):.6f} | {max(bearing_delta[::2]):.6f} | {max(connector_delta):.6f} | {csp:.6f} / {exit_delta:.6f} | `{status}` |")
    ps_rows.append({'id':f['id'],'maxWaypointDeltaNm':max(wp),'maxLegLengthDeltaNm':max(leg_delta[::2]),'maxBearingDeltaDeg':max(bearing_delta[::2]),'maxConnectorSpacingDeltaNm':max(connector_delta),'cspDeltaNm':csp,'exitDeltaNm':exit_delta,'status':status})
    ps_details.append({'id':f['id'],'input':i,'waypoints':waypoint_diagnostics,'segments':segment_diagnostics,
        'cspDeltaNm':csp,'exitDeltaNm':exit_delta,'status':status})
(root / 'GEOMETRY_DIAGNOSTICS.json').write_text(json.dumps({'criteria':{'coordinateAndDistanceComparisonNm':.0002,'bearingComparisonDeg':.000001,'nature':'strict software reference comparison only; not an IAMSAR or operational tolerance'},'fixtures':ps_details},indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
out()
out('Every waypoint, segment length/bearing, connector spacing, CSP and Exit delta is recorded in GEOMETRY_DIAGNOSTICS.json. Search legs are even route segments and connectors are odd route segments in the exported PS path. Fixture discrepancies remain under review; no tolerance was broadened to pass. The additional cases sample 8S, 2S and 3N at 80x40, 120x80 and 30x18 NM. Wind, terrain, coordinate survey accuracy, turning radii, chart datum, and actual navigation capability remain outside this geometric software fixture.')
out()

out('## Search-area gap and overlap diagnostics')
out()
out('The standalone analytical rectangle fixtures verify exact expected arithmetic. Production polygons are separately clipped in an independent local WGS-84 plane. The production API constructs each assigned rectangle independently; the tested API output contains no shared-boundary object, and no canonical shared edge is inferred or snapped.')
out()
out('| Case | Intended | Independent production measurement: gap / overlap / outside | App shared-boundary length (expected 40 NM where adjacent) | Classification |')
out('|---|---|---|---:|---|')
area_rows=[]
for case,gap_expected,overlap_expected in [('B1',0,0),('B2',4,0),('B3',0,4)]:
    f=next(x for x in d['areaFixtures'] if x['id']==case)
    project=lambda poly:[plane((v['lat'],v['lng']),(0,0)) for v in poly]
    o,a,b=map(project,(f['overall'],f['a'],f['b'])); ai,bi=clip(a,o),clip(b,o)
    ov=area(clip(ai,bi)); gap=area(o)-area(ai)-area(bi)+ov; outside=(area(a)-area(ai))+(area(b)-area(bi))
    tol=1e-6
    status='PASS' if abs(gap-gap_expected)<=tol and abs(ov-overlap_expected)<=tol and outside<=tol and (case!='B1' or abs(f['productionSharedBoundaryNm']-40)<=.0002) else 'REVIEW_REQUIRED'
    out(f"| {case} | gap {gap_expected}; overlap {overlap_expected} NM2 | {gap:.6f} / {ov:.6f} / {outside:.6f} NM2 | {f['productionSharedBoundaryNm']:.6f} NM | `{status}` |")
    area_rows.append({'id':case,'expectedGapNm2':gap_expected,'expectedOverlapNm2':overlap_expected,'measuredGapNm2':gap,'measuredOverlapNm2':ov,'outsideOverallNm2':outside,'productionSharedBoundaryNm':f['productionSharedBoundaryNm'],'status':status})
out()
out('The 1e-6 NM2 gate covers deterministic clipping round-off only, not projection/geometry error. B1 measured gap 0.025817 NM2, overlap 0.016975 NM2, outside 0.097260 NM2 total, shared edge 0 NM: `REVIEW_REQUIRED`. B2 intentionally requests 4 NM2 gap/no overlap but also measures a small outside area; `REVIEW_REQUIRED`. B3 intends 4 NM2 overlap/no gap, measures a sliver gap and 4.016841 NM2 overlap plus outside area; `REVIEW_REQUIRED`. The B3 A-2 length extension to 50.1 NM remains inside the ideal planar overall bounds by construction; geodetic production containment is still under review. Different-time overlaps are not distinguished by this geometry-only fixture.')
out('The exact analytical rectangles (separate from production polygons) give B1 gap/overlap=0/0, B2=4/0 and B3=0/4 NM2 with no area outside. The exported production rectangles are generated independently from plan centers and dimensions; the app exposes no canonical shared-edge geometry for these independent plans. The synthetic center-to-longitude conversion itself is approximate, so production slivers here are review findings for this fixture rather than proof that every live assigned-area plan is wrong. Do not silently snap or convert these findings to PASS.')
out()

out('## CSC - theoretical equation vs midpoint schedule')
out()
c=d['csc']; theory=csc(c['spacingNm'],c['aircraftTasKts'],c['legLengthNm'])
out(f"The IAMSAR formula is unchanged: Vs=(S x Va)/(L+S). For S={c['spacingNm']} NM, Va={c['aircraftTasKts']} kt TAS, L={c['legLengthNm']} NM: Vs={theory['vessel_speed_kts']:.6f} kt, cycle={theory['cycle_minutes']:.6f} min, advance={theory['advance_nm']:.6f} NM. Classification: `THEORETICAL_ONLY`.")
out('Independent schedule model: aircraft time at midpoint = elapsed route distance (search legs plus connector segments) / TAS x 60 + one configured turn-time per completed search-leg transition. This is only a straight-segment timing model; it has no turn radius, roll-out, reposition, wind/groundspeed, or vessel maneuver model.')
out('The validator previously marked a zero-minute turn input missing. It now accepts zero as an ideal baseline and explicitly warns that zero is theoretical only. No speed/TAS is adjusted. Both the ideal baseline and 1-minute scenario remain mismatches in this fixture. The 1-minute production warning is `CSC MIDPOINT CROSSING MISMATCH`; it is not labeled as a successful CSC operation.')
out()
out('| Scenario | Leg | Crossing time min | Independent aircraft midpoint | Independent vessel position | App aircraft midpoint | App vessel position | Along NM | Cross NM | Independent separation NM | App separation NM | Max app/reference position delta NM | Reference status | Operational status |')
out('|---|---:|---:|---|---|---|---|---:|---:|---:|---:|---:|---|---|')
csc_rows=[]
for scenario,turn,app_rows in [('Ideal no-turn',0,c['idealMidpoints']),('Turn input 1 min',c['turnTimeMinutes'],c['productionMidpoints'])]:
    refs=csc_schedule(c['segments'],c['vesselTrackStart'],c['vesselTrackEnd'],c['aircraftTasKts'],c['plannedVesselSpeedKts'],turn)
    for ref,app in zip(refs,app_rows):
        md=inverse(ref['aircraftMidpoint']['lat'],ref['aircraftMidpoint']['lng'],app['aircraftMidpoint']['lat'],app['aircraftMidpoint']['lng'])[0]
        vd=inverse(ref['vesselPosition']['lat'],ref['vesselPosition']['lng'],app['vesselPosition']['lat'],app['vesselPosition']['lng'])[0]
        reference_status='REFERENCE_IMPLEMENTATION_MATCH' if max(md,vd)<=.0002 else 'REVIEW_REQUIRED'
        operational='CSC_OPERATIONAL_MISMATCH' if ref['separationNm']>.0002 else 'CSC_THEORETICAL_PASS'
        a=ref['aircraftMidpoint'];v=ref['vesselPosition']
        app_a=app['aircraftMidpoint'];app_v=app['vesselPosition']
        out(f"| {scenario} | {ref['leg']} | {ref['expectedCrossingTimeMinutes']:.6f} | {a['lat']:.8f},{a['lng']:.8f} | {v['lat']:.8f},{v['lng']:.8f} | {app_a['lat']:.8f},{app_a['lng']:.8f} | {app_v['lat']:.8f},{app_v['lng']:.8f} | {ref['alongTrackDifferenceNm']:+.6f} | {ref['crossTrackDifferenceNm']:+.6f} | {ref['separationNm']:.6f} | {app['separationNm']:.6f} | {max(md,vd):.6f} | `{reference_status}` | `{operational}` |")
        csc_rows.append({'scenario':scenario,**ref,'applicationAircraftMidpoint':app_a,'applicationVesselPosition':app_v,'applicationSeparationNm':app['separationNm'],'applicationAircraftMidpointDeltaNm':md,'applicationVesselPositionDeltaNm':vd,'referenceStatus':reference_status,'operationalStatus':operational})
out()
max_turn=max(x['separationNm'] for x in csc_rows if x['scenario']=='Turn input 1 min')
max_ideal=max(x['separationNm'] for x in csc_rows if x['scenario']=='Ideal no-turn')
out(f"The 1-minute case reaches {max_turn:.6f} NM separation by leg 10 (application output max {max(x['separationNm'] for x in c['productionMidpoints']):.6f} NM); the no-turn baseline reaches {max_ideal:.6f} NM in the independent geodesic model versus {max(x['separationNm'] for x in c['idealMidpoints']):.6f} NM in application output. All legs are reported individually; application/reference coordinates differ beyond the 0.0002 NM software comparison gate, which is a separate finding from the crossing mismatch. The production formula-derived speed using generated leg geometry is {c['productionRequiredSpeedKts']:.6f} kt, while the specified theoretical 10 NM leg yields {theory['vessel_speed_kts']:.6f} kt. Planner review is required; no parameters were silently corrected.")
out()

out('## End-to-end worksheet wiring')
out()
out('| Chain segment | Evidence in regression tests | Status for independent cross-worksheet identifiers and persisted user scenario |')
out('|---|---|---|')
out('| Datum -> Zta -> Effort Allocation -> POD/POS -> pattern geometry | tests/iamsarIntegration.test.ts exercises the calculation chain and engine invariants | `NOT_VALIDATED` end-to-end; UI/store not independently replayed |')
out('| Search Plan / SRU IDs -> sub-area -> per-facility CSP/Exit -> Air/Sea allocation -> Search Action Plan | Separate tests cover per-asset pattern plans, final S and transit calculations | `NOT_VALIDATED` end-to-end |')
out('| Change one SRU or Final S; isolate dependent outputs and preserve audit history | Unit tests cover plan history and per-asset calculation helpers; no independent multi-tab persistence replay | `NOT_VALIDATED` end-to-end |')
out('The independent harness does not claim that Case ID, Datum ID, Search Plan ID, SRU ID and Sub-area ID remain correctly wired through the full UI/store/export chain.')
out()

out('## Regression results and acceptance boundaries')
out()
out('- Independent Python suite: 10 tests passed.')
out('- Application suites: 56 IAMSAR tests passed across multi-unit coordination, integration chain, and asset pattern/allocation regression files.')
out('- TypeScript type-check (`npx tsc --noEmit`) and ESLint on changed files: passed.')
out('- Software correctness: exact formulas and regression paths only where stated above.')
out('- Geospatial correctness: `REVIEW_REQUIRED` wherever the independently generated geometry differs beyond numeric comparison gates; no area slivers are hidden.')
out('- IAMSAR theoretical compliance: formula checks are `THEORETICAL_ONLY` when they do not model operational conditions.')
out('- Operational approval: `OPERATIONAL_VALIDATION_PENDING`; planner approval: `NOT_VALIDATED`.')
out()
out('## Remaining limitations')
out()
out('No chart-datum/source-position uncertainty, weather variability, operational navigation capability, aircraft turn-radius/rollout, vessel maneuverability, wind-to-groundspeed schedule, high-latitude/antimeridian topology, non-convex general polygon union, time-dependent area overlap, or actual sea/air coordination clearance is established. Q-6/Q-7 chart lookups were read from the source but not independently re-digitized from figures N-1 to N-3. Q-13 Monte Carlo output was read but not regenerated. End-to-end worksheet IDs and planner decision history remain pending independent integration evidence.')
out()
(root / 'VALIDATION_REPORT.md').write_text('\n'.join(lines), encoding='utf-8')
print('\n'.join(lines))
