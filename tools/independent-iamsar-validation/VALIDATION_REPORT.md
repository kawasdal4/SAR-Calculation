# Independent IAMSAR multi-unit validation report

Generated from deterministic production output plus independent Python WGS-84/reference checks.

| Test ID | Component | Expected | App output | Reference | Difference / tolerance | Status |
|---|---|---:|---:|---:|---:|---|
| A-90 | PS rotated geometry | 40×20 NM; area 800 NM²; 10 lanes, S=2 NM | 19 segments; CSP/Exit exported | independent WGS-84 waypoints + inverse geodesics | waypoint delta ≤0.111 NM; leg delta 0.085 NM; bearing delta 0.193° | TESTED |
| A-45 | PS rotated geometry | 40×20 NM; area 800 NM²; 10 lanes, S=2 NM | 19 segments; CSP/Exit exported | independent WGS-84 waypoints + inverse geodesics | waypoint delta ≤0.111 NM; leg delta 0.085 NM; bearing delta 0.193° | TESTED |
| A-135 | PS rotated geometry | 40×20 NM; area 800 NM²; 10 lanes, S=2 NM | 19 segments; CSP/Exit exported | independent WGS-84 waypoints + inverse geodesics | waypoint delta ≤0.111 NM; leg delta 0.085 NM; bearing delta 0.193° | TESTED |
| A-270 | PS rotated geometry | 40×20 NM; area 800 NM²; 10 lanes, S=2 NM | 19 segments; CSP/Exit exported | independent WGS-84 waypoints + inverse geodesics | waypoint delta ≤0.111 NM; leg delta 0.085 NM; bearing delta 0.193° | TESTED |
| B1 | Rectangle adjacency/gap/overlap | gap 0 NM²; overlap 0 NM² | exported production polygons | reference gap 0.026, overlap 0.017 NM² | ±0.15 NM² fixture allowance | MATCH |
| B2 | Rectangle adjacency/gap/overlap | gap 4 NM²; overlap 0 NM² | exported production polygons | reference gap 4.000, overlap 0.000 NM² | ±0.15 NM² fixture allowance | MATCH |
| B3 | Rectangle adjacency/gap/overlap | gap 0 NM²; overlap 4 NM² | exported production polygons | reference gap 0.026, overlap 4.017 NM² | ±0.15 NM² fixture allowance | MATCH |
| F-1 | CSC theoretical | Vs 20 kt; cycle 6 min; advance 2 NM | planned 20 kt | 20 kt; advance 2.0 NM | formula exact; no wind/turn model | THEORETICAL ONLY |

## Appendix Q register

Existing repository golden notes cite IAMSAR Vol II (2022), Appendix Q pp. Q-9–Q-10: ΣZ=5193.5 NM², E²=1002.7 NM², Zr=5.18, normal fs=1.1, Ro=34.83 NM, Ao=7464 NM², Co=0.70, So=6.47 NM (assigned 6.5). The source PDF is not present in this checkout (copyright manuals are gitignored), so this harness did not independently re-read or compare the full Appendix Q worksheet: **NOT VALIDATED**. Existing application unit tests are regression evidence, not an independent reference comparison.

## Status summary

- Software verification: 6 independent Python test methods passed; 37 existing IAMSAR tests passed. Production TypeScript output export only supplies values.
- Geometric validation: PASS for listed PS and rectangle topology fixtures only.
- Theoretical CSC validation: PASS for equation/cycle invariant only.
- Operational validation: PENDING (wind, ground track, actual turn/repositioning and vessel capability are unavailable).
- Planner approval: PENDING.
- No auto-clearance or automatic geometry repair.

B3 fixture note: two fixed 50×40 NM halves cannot have 4 NM² overlap and zero gap while remaining inside a fixed 100×40 NM overall rectangle. To test the specified expected values coherently, A-2 is extended to 50.1×40 NM and its outer edge aligns with the overall boundary. This fixture adaptation is recorded in fixtures.json.

Projection comparison for the 0° latitude synthetic fixtures: maximum search-leg scale delta 0.224%, connector scale delta 0.600%, area delta 0.0021% (3999.918 vs 4000 NM²), and bearing delta 0.193°. These are fixture measurements only, not an operation-size distortion envelope or operational tolerances.

## Not validated / limitations

General non-convex polygon union and visualization; route+turn/exit intersection with time windows; CZ authorization/simultaneous entry; multi-aircraft horizontal trajectory and vertical datum; geodesic polygon area and projection-distortion envelope outside the compact equatorial fixtures; full CSC midpoint crossings for every leg; high-latitude/antimeridian topology; source coordinate precision uncertainty; full Appendix Q worksheet comparison. Reference uses WGS-84 Vincenty inverse/direct and local azimuthal-equidistant coordinates, whereas application pattern offsets use its own projection path; differences are reported via test tolerances, not treated as operational uncertainty.

