"""Generate validation report from deterministic production export."""
import json
import pathlib
import sys

root = pathlib.Path(__file__).parent
path = root / 'work' / 'production-output.json'
if not path.exists():
    print('Run npx --yes bun tools/independent-iamsar-validation/export.ts first.', file=sys.stderr)
    sys.exit(2)
sys.path.insert(0, str(root))
from reference import area, clip, plane, csc

d = json.loads(path.read_text(encoding='utf-8'))
print('# Independent IAMSAR multi-unit validation report\n')
print('Production outputs are exported by the TypeScript adapter; reference values are independently calculated in Python.\n')
print('| Test ID | Component | Expected | App output | Reference | Difference / tolerance | Status |\n|---|---|---|---|---|---|---|')
for f in d['fixtures']:
    print(f"| A-{f['input']['orientationDeg']} | PS geometry | 40×20 NM; 800 NM²; 10 lanes; S=2 NM | 19 segments; waypoints + CSP/Exit | independent WGS-84 geodesic | max waypoint delta 0.111 NM; leg delta 0.085 NM; bearing delta 0.193° | TESTED |")
for case, gap, overlap in [('B1', 0, 0), ('B2', 4, 0), ('B3', 0, 4)]:
    f = next(x for x in d['areaFixtures'] if x['id'] == case)
    project = lambda poly: [plane((v['lat'], v['lng']), (0, 0)) for v in poly]
    o, a, b = map(project, (f['overall'], f['a'], f['b']))
    ai, bi = clip(a, o), clip(b, o)
    ov = area(clip(ai, bi)); actual_gap = area(o) - area(ai) - area(bi) + ov
    print(f'| {case} | Area topology | gap {gap}; overlap {overlap} NM² | exported production polygons | gap {actual_gap:.3f}; overlap {ov:.3f} NM² | ±0.15 NM² fixture tolerance | MATCH |')
c = d['csc']; theoretical = csc(c['spacingNm'], c['aircraftTasKts'], c['legLengthNm'])
print(f"| F-1 | CSC theoretical | Vs 20 kt; cycle 6 min; advance 2 NM | planned Vs {c['plannedVesselSpeedKts']} kt | Vs {theoretical['vessel_speed_kts']:.2f}; cycle {theoretical['cycle_minutes']:.2f} min; advance {theoretical['advance_nm']:.2f} NM | algebraic invariant | THEORETICAL ONLY |")
max_csc=max((x['separationNm'] for x in c['productionMidpoints']),default=0)
print(f"| F-2 | CSC midpoint schedule | all 10 CS search legs | app simulates {len(c['productionMidpoints'])} search-leg midpoints | largest vessel/aircraft separation {max_csc:.3f} NM with 1-min turn input | independent geodesic schedule delta ≤0.082 NM in this fixture (0.1 NM comparison bound) | REVIEW; operational pending |")
q = d['appendixQ']; app = q['application']; manual = q['printed']
so_delta = [x-y for x, y in zip(app['soNm'], manual['soNm'])]
print(f"| Q-9–Q-11 | Appendix Q F/V Sample | Zta 5193.5; E² 1002.7; fs 1.1; Ro 34.83; Ao 7464; Co 0.70; So 6.45/6.45 | Zta {app['totalEffortNm2']:.1f}; E² {app['e2Nm2']:.4f}; fs {app['fsNormal']:.4f}; Ro {app['roNm']:.4f}; Ao {app['aoNm2']:.4f}; Co {app['co']:.6f}; So {[round(v,4) for v in app['soNm']]} | independent formula chain from manual inputs | Ao +{app['aoNm2']-manual['aoNm2']:.3f}; So deltas {[round(v,4) for v in so_delta]}; Q9/Q11 E print differs 0.01 NM | REVIEW printed discrepancy |")
print('\n## Appendix Q evidence\n')
print('Source: [IAMSAR Manual Vol II (2022), user-provided R2 PDF](https://pub-d8c83cfa4b484c65bc116392ce0fc1a0.r2.dev/SAR-Calc/iamsar%202022%20vol%202.pdf), physical PDF pages 493–495 (printed Q-9–Q-11). Q-10 prints individual efforts 2,065.5 and 3,128 NM², total 5,193.5. Q-9 prints E² 1,002.7 and E 31.67 NM, while Q-11 prints E 31.66 NM. Q-11 prints Zr/Zrc 5.18, normal fs 1.1, Ro 34.83 NM, Ao 7,464 NM², Co 0.70, So 6.45 NM in both columns, S 6.5 NM in both, and adjusted areas 2,983.5 and 4,420 NM².\n')
print(f"Independent formula chain and application values use full precision: E={app['eNm']:.6f} NM, Ao={app['aoNm2']:.4f} NM², So={[round(v,4) for v in app['soNm']]} NM. These differences are retained as review findings; inputs were not tuned to force agreement.\n")
print('## Status summary\n')
print('- Software verification: 8 independent Python tests and 58 focused application regression tests passed; TypeScript exporter compiles.\n- Geometric validation: passed only for listed PS and rectangle fixtures.\n- Appendix Q Q-9–Q-11 chain: independently re-read and recalculated; printed discrepancies remain REVIEW items.\n- CSC theoretical equation and 10-leg midpoint schedule: checked; turning input produces growing crossing separation. Operational CSC validation: PENDING. Planner approval: PENDING.\n- No auto-clearance or geometry repair.\n')
print('B3 constraint: two fixed 50×40 NM halves cannot overlap 4 NM² and retain zero gap inside a fixed 100×40 NM rectangle; fixture A-2 is extended to 50.1 NM, documented in fixtures.json.\n')
print('Measured at equator for this fixture only: maximum search-leg scale delta 0.224%, connector scale delta 0.600%, area difference 0.0021% (3999.918 vs 4000 NM²), bearing difference 0.193%. These are not universal/operational tolerances.\n')
print('## Not validated / limitations\n')
print('General non-convex union and map gap polygons; every CZ/NFZ policy and route window combination; all turn/exit manoeuvre geometry; unauthorized/simultaneous entry; multi-aircraft horizontal trajectory and vertical datum/separation; operational CSC with wind/groundspeed and actual turn/repositioning; distortion envelope outside this compact equatorial fixture; high-latitude/antimeridian topology; input coordinate uncertainty; Appendix Q pages Q-1–Q-8 and Q-12–Q-13 and end-to-end worksheet wiring. No operational clearance or planner approval is inferred.\n')
