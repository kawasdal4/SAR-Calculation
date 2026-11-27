# Independent IAMSAR multi-unit validation report

Production outputs are exported by the TypeScript adapter; reference values are independently calculated in Python.

| Test ID | Component | Expected | App output | Reference | Difference / tolerance | Status |
|---|---|---|---|---|---|---|
| A-90 | PS geometry | 40×20 NM; 800 NM²; 10 lanes; S=2 NM | 19 segments; waypoints + CSP/Exit | independent WGS-84 geodesic | max waypoint delta 0.111 NM; leg delta 0.085 NM; bearing delta 0.193° | TESTED |
| A-45 | PS geometry | 40×20 NM; 800 NM²; 10 lanes; S=2 NM | 19 segments; waypoints + CSP/Exit | independent WGS-84 geodesic | max waypoint delta 0.111 NM; leg delta 0.085 NM; bearing delta 0.193° | TESTED |
| A-135 | PS geometry | 40×20 NM; 800 NM²; 10 lanes; S=2 NM | 19 segments; waypoints + CSP/Exit | independent WGS-84 geodesic | max waypoint delta 0.111 NM; leg delta 0.085 NM; bearing delta 0.193° | TESTED |
| A-270 | PS geometry | 40×20 NM; 800 NM²; 10 lanes; S=2 NM | 19 segments; waypoints + CSP/Exit | independent WGS-84 geodesic | max waypoint delta 0.111 NM; leg delta 0.085 NM; bearing delta 0.193° | TESTED |
| B1 | Area topology | gap 0; overlap 0 NM² | exported production polygons | gap 0.026; overlap 0.017 NM² | ±0.15 NM² fixture tolerance | MATCH |
| B2 | Area topology | gap 4; overlap 0 NM² | exported production polygons | gap 4.000; overlap 0.000 NM² | ±0.15 NM² fixture tolerance | MATCH |
| B3 | Area topology | gap 0; overlap 4 NM² | exported production polygons | gap 0.026; overlap 4.017 NM² | ±0.15 NM² fixture tolerance | MATCH |
| F-1 | CSC theoretical | Vs 20 kt; cycle 6 min; advance 2 NM | planned Vs 20 kt | Vs 20.00; cycle 6.00 min; advance 2.00 NM | algebraic invariant | THEORETICAL ONLY |
| F-2 | CSC midpoint schedule | all 10 CS search legs | app simulates 10 search-leg midpoints | largest vessel/aircraft separation 2.987 NM with 1-min turn input | independent geodesic schedule delta ≤0.082 NM in this fixture (0.1 NM comparison bound) | REVIEW; operational pending |
| Q-9–Q-11 | Appendix Q F/V Sample | Zta 5193.5; E² 1002.7; fs 1.1; Ro 34.83; Ao 7464; Co 0.70; So 6.45/6.45 | Zta 5193.5; E² 1002.7325; fs 1.1000; Ro 34.8313; Ao 7465.2328; Co 0.695692; So [6.4684, 6.6121] | independent formula chain from manual inputs | Ao +1.233; So deltas [0.0184, 0.1621]; Q9/Q11 E print differs 0.01 NM | REVIEW printed discrepancy |

## Appendix Q evidence

Source: [IAMSAR Manual Vol II (2022), user-provided R2 PDF](https://pub-d8c83cfa4b484c65bc116392ce0fc1a0.r2.dev/SAR-Calc/iamsar%202022%20vol%202.pdf), physical PDF pages 493–495 (printed Q-9–Q-11). Q-10 prints individual efforts 2,065.5 and 3,128 NM², total 5,193.5. Q-9 prints E² 1,002.7 and E 31.67 NM, while Q-11 prints E 31.66 NM. Q-11 prints Zr/Zrc 5.18, normal fs 1.1, Ro 34.83 NM, Ao 7,464 NM², Co 0.70, So 6.45 NM in both columns, S 6.5 NM in both, and adjusted areas 2,983.5 and 4,420 NM².

Independent formula chain and application values use full precision: E=31.665952 NM, Ao=7465.2328 NM², So=[6.4684, 6.6121] NM. These differences are retained as review findings; inputs were not tuned to force agreement.

## Status summary

- Software verification: 8 independent Python tests and 58 focused application regression tests passed; TypeScript exporter compiles.
- Geometric validation: passed only for listed PS and rectangle fixtures.
- Appendix Q Q-9–Q-11 chain: independently re-read and recalculated; printed discrepancies remain REVIEW items.
- CSC theoretical equation and 10-leg midpoint schedule: checked; turning input produces growing crossing separation. Operational CSC validation: PENDING. Planner approval: PENDING.
- No auto-clearance or geometry repair.

B3 constraint: two fixed 50×40 NM halves cannot overlap 4 NM² and retain zero gap inside a fixed 100×40 NM rectangle; fixture A-2 is extended to 50.1 NM, documented in fixtures.json.

Measured at equator for this fixture only: maximum search-leg scale delta 0.224%, connector scale delta 0.600%, area difference 0.0021% (3999.918 vs 4000 NM²), bearing difference 0.193%. These are not universal/operational tolerances.

## Not validated / limitations

General non-convex union and map gap polygons; every CZ/NFZ policy and route window combination; all turn/exit manoeuvre geometry; unauthorized/simultaneous entry; multi-aircraft horizontal trajectory and vertical datum/separation; operational CSC with wind/groundspeed and actual turn/repositioning; distortion envelope outside this compact equatorial fixture; high-latitude/antimeridian topology; input coordinate uncertainty; Appendix Q pages Q-1–Q-8 and Q-12–Q-13 and end-to-end worksheet wiring. No operational clearance or planner approval is inferred.

