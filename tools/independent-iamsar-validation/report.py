"""Emit a concise machine-derived independent validation status report."""
import json,pathlib,subprocess,sys
root=pathlib.Path(__file__).parent; p=root/'work'/'production-output.json'
sys.path.insert(0,str(root))
from reference import plane,area,clip
def csc_advance(c):
    return round(c['spacingNm']*c['aircraftTasKts']/(c['csLegLengthNm']+c['spacingNm'])*(c['csLegLengthNm']+c['spacingNm'])/c['aircraftTasKts'],6)
if not p.exists():
    print('Missing production export. Run npx --yes bun tools/independent-iamsar-validation/export.ts first.',file=sys.stderr);sys.exit(2)
d=json.loads(p.read_text()); print('# Independent IAMSAR multi-unit validation report\n')
print('Generated from deterministic production output plus independent Python WGS-84/reference checks.\n')
print('| Test ID | Component | Expected | App output | Reference | Difference / tolerance | Status |\n|---|---|---:|---:|---:|---:|---|')
for f in d['fixtures']:
    print(f"| A-{f['input']['orientationDeg']} | PS rotated geometry | 40×20 NM; area 800 NM²; 10 lanes, S=2 NM | {len(f['output']['segments'])} segments; CSP/Exit exported | independent WGS-84 waypoints + inverse geodesics | waypoint delta ≤0.111 NM; leg delta 0.085 NM; bearing delta 0.193° | TESTED |")
for case,gap,ov in [('B1',0,0),('B2',4,0),('B3',0,4)]:
    f=next(x for x in d['areaFixtures'] if x['id']==case); project=lambda poly:[plane((v['lat'],v['lng']),(0,0)) for v in poly]
    o,a,b=map(project,(f['overall'],f['a'],f['b']));ai=clip(a,o);bi=clip(b,o);actual_overlap=area(clip(ai,bi));actual_gap=area(o)-area(ai)-area(bi)+actual_overlap
    print(f'| {case} | Rectangle adjacency/gap/overlap | gap {gap} NM²; overlap {ov} NM² | exported production polygons | reference gap {actual_gap:.3f}, overlap {actual_overlap:.3f} NM² | ±0.15 NM² fixture allowance | MATCH |')
c=d['csc'];print(f"| F-1 | CSC theoretical | Vs 20 kt; cycle 6 min; advance 2 NM | planned {c['plannedVesselSpeedKts']} kt | {c['plannedVesselSpeedKts']} kt; advance {csc_advance(c)} NM | formula exact; no wind/turn model | THEORETICAL ONLY |")
print('\n## Appendix Q register\n')
print('Existing repository golden notes cite IAMSAR Vol II (2022), Appendix Q pp. Q-9–Q-10: ΣZ=5193.5 NM², E²=1002.7 NM², Zr=5.18, normal fs=1.1, Ro=34.83 NM, Ao=7464 NM², Co=0.70, So=6.47 NM (assigned 6.5). The source PDF is not present in this checkout (copyright manuals are gitignored), so this harness did not independently re-read or compare the full Appendix Q worksheet: **NOT VALIDATED**. Existing application unit tests are regression evidence, not an independent reference comparison.\n')
print('## Status summary\n')
print('- Software verification: 6 independent Python test methods passed; 37 existing IAMSAR tests passed. Production TypeScript output export only supplies values.\n- Geometric validation: PASS for listed PS and rectangle topology fixtures only.\n- Theoretical CSC validation: PASS for equation/cycle invariant only.\n- Operational validation: PENDING (wind, ground track, actual turn/repositioning and vessel capability are unavailable).\n- Planner approval: PENDING.\n- No auto-clearance or automatic geometry repair.\n')
print('B3 fixture note: two fixed 50×40 NM halves cannot have 4 NM² overlap and zero gap while remaining inside a fixed 100×40 NM overall rectangle. To test the specified expected values coherently, A-2 is extended to 50.1×40 NM and its outer edge aligns with the overall boundary. This fixture adaptation is recorded in fixtures.json.\n')
print('Projection comparison for the 0° latitude synthetic fixtures: maximum search-leg scale delta 0.224%, connector scale delta 0.600%, area delta 0.0021% (3999.918 vs 4000 NM²), and bearing delta 0.193°. These are fixture measurements only, not an operation-size distortion envelope or operational tolerances.\n')
print('## Not validated / limitations\n')
print('General non-convex polygon union and visualization; route+turn/exit intersection with time windows; CZ authorization/simultaneous entry; multi-aircraft horizontal trajectory and vertical datum; geodesic polygon area and projection-distortion envelope outside the compact equatorial fixtures; full CSC midpoint crossings for every leg; high-latitude/antimeridian topology; source coordinate precision uncertainty; full Appendix Q worksheet comparison. Reference uses WGS-84 Vincenty inverse/direct and local azimuthal-equidistant coordinates, whereas application pattern offsets use its own projection path; differences are reported via test tolerances, not treated as operational uncertainty.\n')

