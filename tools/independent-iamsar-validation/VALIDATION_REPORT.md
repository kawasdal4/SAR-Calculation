# Independent IAMSAR validation - corrective review

Source pages Q-1 to Q-13 were read from the user-provided IAMSAR Manual Vol II 2022 PDF (physical PDF pp. 485-497); key source pages were visually rendered. Application values are exported from production code; Python calculations use a separate standard-library WGS-84 implementation.

## Executive status

- Software regression: see exact run totals below; no status below represents operational clearance.
- Appendix Q: full page source transcription completed. The independent formula chain on Q-8 to Q-12 is corrected and machine-readable. Several printed entries remain `REVIEW_REQUIRED`; this report does not assert that the manual contains an error.
- PS geometry: all seven fixtures are compared waypoint-by-waypoint, leg-by-leg, and connector-by-connector. Any difference over the strict numeric comparison gate is `REVIEW_REQUIRED`, not a pass.
- Area topology: B1/B2/B3 production polygons expose containment slivers and/or shared-edge mismatch; all are `REVIEW_REQUIRED`. The fixture-level analytical rectangles separately prove the requested ideal gap/overlap arithmetic.
- CSC theoretical equation: `THEORETICAL_ONLY`. Both no-turn and 1-minute schedules have midpoint mismatch in the tested fixture; operational validation is `OPERATIONAL_VALIDATION_PENDING`.
- End-to-end persistent worksheet wiring and planner approval: `NOT_VALIDATED` / `OPERATIONAL_VALIDATION_PENDING`.

## Appendix Q - independent formula chain

Inputs used as stated in Q-8/Q-10/Q-11: X=29.60 NM, De=11.25 NM, Y=0.10 NM, DD=37.50 NM, Zta=5,193.5 NM2, fs=1.10, W=[4.50,4.60] NM, V=[180,200] kt, T=[2.55,3.40] h. No input was tuned to reproduce a printed result.

| Quantity | IAMSAR printed value | Independent full precision | Rounded display | Difference (independent - printed) | Page | Status |
|---|---:|---:|---:|---:|---|---|
| facilityEffortsNm2 [1] (NM2) | 2065.5 | 2065.5 | 2065.5 | -4.54747350886e-13 | Q-10 | `PASS` |
| facilityEffortsNm2 [2] (NM2) | 3128 | 3128 | 3128.0 | -4.54747350886e-13 | Q-10 | `PASS` |
| totalEffortNm2 (NM2) | 5193.5 | 5193.5 | 5193.5 | -9.09494701773e-13 | Q-10 | `PASS` |
| e2Nm2 (NM2) | 1002.7 | 1002.7325 | 1002.7 | +0.0325 | Q-9 | `PASS` |
| eNm [1] (NM) | 31.67 | 31.6659517463 | 31.67 | -0.00404825368421 | Q-9 | `PASS` |
| eNm [2] (NM) | 31.66 | 31.6659517463 | 31.67 | +0.00595174631579 | Q-11 | `REVIEW_REQUIRED` |
| zr (dimensionless) | 5.18 | 5.17934743314 | 5.18 | -0.000652566861053 | Q-11 | `PASS` |
| zrc (dimensionless) | 5.18 | 5.17934743314 | 5.18 | -0.000652566861053 | Q-11 | `PASS` |
| fs (dimensionless) | 1.1 | 1.1 | 1.1 | +0 | Q-11 | `PASS` |
| roNm (NM) | 34.83 | 34.8325469209 | 34.83 | +0.00254692094737 | Q-11 | `PASS` |
| aoNm2 (NM2) | 7464 | 7465.66631907 | 7466.0 | +1.66631907105 | Q-11 | `REVIEW_REQUIRED` |
| co (dimensionless) | 0.7 | 0.695651235675 | 0.7 | -0.00434876432487 | Q-11 | `PASS` |
| soNm [1] (NM) | 6.45 | 6.46875872452 | 6.47 | +0.0187587245248 | Q-11 | `REVIEW_REQUIRED` |
| soNm [2] (NM) | 6.45 | 6.6125089184 | 6.61 | +0.162508918403 | Q-11 | `REVIEW_REQUIRED` |
| assignedSNm [1] (NM) | 6.5 | 6.5 | 6.5 | +0 | Q-11 | `PASS` |
| assignedSNm [2] (NM) | 6.5 | 6.5 | 6.5 | +0 | Q-11 | `PASS` |
| facilityAreasNm2 [1] (NM2) | 2983.5 | 2983.5 | 2983.5 | -4.54747350886e-13 | Q-11 | `PASS` |
| facilityAreasNm2 [2] (NM2) | 4420 | 4420 | 4420.0 | +0 | Q-11 | `PASS` |
| totalAdjustedAreaNm2 (NM2) | 7403.5 | 7403.5 | 7403.5 | +0 | Q-11 | `PASS` |
| adjustedRadiusNm (NM) | 34.7 | 34.6564163411 | 34.7 | -0.0435836589373 | Q-11 | `PASS` |
| adjustedLengthNm (NM) | 107 | 106.812832682 | 107.0 | -0.187167317875 | Q-12 | `PASS` |
| adjustedWidthNm (NM) | 69 | 69.3128326821 | 69.0 | +0.312832682125 | Q-12 | `PASS` |

Additional independent arithmetic checks from Q-3 to Q-8:

| Field | Printed | Recalculated | Difference | Unit | Page | Status |
|---|---:|---:|---:|---|---|---|
| windContribution[1] | 168 | 168 | +0 | NM | Q-4 | `PASS` |
| windContribution[2] | 180 | 180 | +0 | NM | Q-4 | `PASS` |
| windContribution[3] | 210 | 210 | +0 | NM | Q-4 | `PASS` |
| windContribution[4] | 55.5 | 55.5 | +0 | NM | Q-4 | `PASS` |
| windVectorMagnitude | 594.76 | 594.755170219 | -0.0048297812325 | NM | Q-4 | `PASS` |
| windVectorDirection | 194 | 194.117733938 | +0.117733937819 | degT | Q-4 | `PASS` |
| averageSurfaceWindSpeed | 31.72 | 31.720275745 | +0.000275745000934 | kt | Q-4 | `PASS` |
| computedTWC.speed | 1.86 | 1.86189647394 | +0.00189647393979 | kt | Q-5 | `PASS` |
| computedTWC.direction | 57 | 56.7851715846 | -0.214828415404 | degT | Q-5 | `PASS` |
| computedTWC.error | 0.42 | 0.424264068712 | +0.00426406871193 | kt | Q-5 | `PASS` |
| downwindDirection | 14 | 14 | +0 | degT | Q-6 | `PASS` |
| windCurrentSet | 44 | 44 | +0 | degT | Q-6 | `PASS` |
| leewayLeftDirection | 324 | 324 | +0 | degT | Q-7 | `PASS` |
| leewayRightDirection | 64 | 64 | +0 | degT | Q-7 | `PASS` |
| separationRatio | 1.18 | 1.1840858857 | +0.00408588569624 | dimensionless | Q-3 | `PASS` |
| driftLeft.distanceFromRoundedSpeed | 41.49 | 41.4375 | -0.0525 | NM | Q-3 | `REVIEW_REQUIRED` |
| driftRight.distanceFromRoundedSpeed | 59.14 | 59.0625 | -0.0775 | NM | Q-3 | `REVIEW_REQUIRED` |
| initialPositionErrorX | 29.6 | 29.6 | -3.5527136788e-15 | NM | Q-8 | `PASS` |
| totalDriftErrorDe | 11.25 | 11.25 | +0 | NM | Q-8 | `PASS` |

Calculated values: E2=1002.7325000000 NM2; E=31.665951746316 NM; Ro=34.832546920947 NM; Ao=7465.666319071053 NM2; Co=0.695651235675; So1=6.468758724525 NM; So2=6.612508918403 NM.
With final assigned S=[6.5,6.5] NM: A1=2983.500000 NM2; A2=4420.000000 NM2; At=7403.500000 NM2; R=34.656416341063 NM; Length=106.812832682125 NM; Width=69.312832682125 NM.
Production curve calculation is reported separately: interpolated fs=1.099961288407, Ro=34.831321081497 NM, Ao=7465.232794241656 NM2, Co=0.695691633891, So=[6.468383, 6.612125] NM. The curve lookup is not replaced by the sample's one-decimal fs input.
Printed Q-9 E2=1002.7 and E=31.67 are consistent with rounding the independent values; Q-11 E=31.66 does not round from the same full-precision E. Q-11 Ao=7464 differs from the explicit fs=1.10 formula result Ao=7465.666319; Q-11 So=[6.45,6.45] differ from [6.468759,6.612509]. These are review findings about source precision/entries, not confirmed manual errors. Final S, adjusted efforts, radius and Q-12 dimensions agree at their printed precision.

## Appendix Q - page coverage

| Printed page | Source facts reviewed | Independent check | Status |
|---|---|---|---|
| Q-1 (PDF p.485) | Scenario, LKP, search time, facilities | Scenario transcription only; not an arithmetic validation | `NOT_VALIDATED` |
| Q-2 (PDF p.486) | Datum inputs and outputs | Source fields captured; location/drift construction not independently reconstructed | `NOT_VALIDATED` |
| Q-3 (PDF p.487) | Drift vectors/distances, datums, DD, E, SR | E and SR inputs flow into independent Q chain; drift-position plotting not reconstructed | `NOT_VALIDATED` |
| Q-4 (PDF p.488) | Four wind intervals, total, vector, ASW | Independent vector sum=594.755170 NM at 194.117734 degT; ASW=31.720276 kt (printed rounding reproduced) | `PASS` |
| Q-5 (PDF p.489) | SC, WC, resultant TWC and error | SC+WC vector=1.861896 kt at 56.785172 degT; sqrt(.3^2+.3^2)=.424264 kt (printed rounding reproduced); no independent tidal/source lookup | `PASS` |
| Q-6 (PDF p.490) | Downwind, divergence and WC | Direction arithmetic 194+180=014; 014+30=044. Figure N-1 lookup values not independently re-digitized | `NOT_VALIDATED` |
| Q-7 (PDF p.491) | Leeway speed, divergence and bearings | Direction arithmetic 014-50=324 and 014+50=064. Figure N-2/N-3 lookups not independently re-digitized | `NOT_VALIDATED` |
| Q-8 (PDF p.492) | X, De and Y components | X=2+.15*184=29.6 NM; De=18.75*.6=11.25 NM; Y=.1 NM | `PASS` |
| Q-9 (PDF p.493) | Printed E2 and E | Independent E2/E round to the printed Q-9 values | `PASS` |
| Q-10 (PDF p.494) | A-1/A-2 facility inputs, Z1/Z2/Zta | 180*2.55*4.5=2065.5; 200*3.4*4.6=3128; sum=5193.5 NM2 | `PASS` |
| Q-11 (PDF p.495) | Effort allocation and adjusted search area | Independent fs=1.10 chain; source/recalculation differences retained in registry | `REVIEW_REQUIRED` |
| Q-12 (PDF p.496) | Printed Length=107 NM, Width=69 NM | Independent 106.812833 and 69.312833 NM round to printed values | `PASS` |
| Q-13 (PDF p.497) | Printed Monte Carlo: area 7343 NM2, POC 70.8%, coverage .70, POD 50.2%, POS 35.6% | Source read only. Simulation not reproduced: random seed/distributions and executable model not established | `NOT_VALIDATED` |
All 13 source pages were transcribed into fixtures.json; the complete machine-readable source/recalculation registry is APPENDIX_Q_REGISTRY.json. Source transcription alone does not mean independent validation.
Q-3 drift distances calculated from the displayed two-decimal speeds differ by 0.0525 and 0.0775 NM from the printed distances. Both printed values are within the possible distance range implied by two-decimal speed rounding; the underlying unrounded vector magnitudes are not printed. They remain `REVIEW_REQUIRED`, not a confirmed source error.

## Parallel Sweep geometry - fixture diagnostics

The independent construction starts from the declared rectangle center, rotates the major axis by bearing, insets the first/last search endpoints by S/2, offsets the first lane by half spacing plus the equalizing edge margin, and advances lanes by S in forward creep order. Production waypoint generation, distance and bearing use spherical calculations in geo.ts (radius 3440.065 NM), while the independent reference uses WGS-84 Vincenty direct/inverse. That is a concrete model mismatch behind residuals, not a user display-pixel effect. Each waypoint and each route segment is compared; connectors are kept distinct from search legs.
Engineering comparison gates for this software audit: 0.0002 NM on coordinates/distances (strict numeric comparison, informed by 6-decimal coordinate rounding); 0.000001 deg on bearings (numeric engine comparison). They are not IAMSAR limits or operational navigation tolerances. There is no universal IAMSAR software waypoint tolerance. Exceeding a gate means `REVIEW_REQUIRED`.

| Fixture | Center / size / bearing / S | Waypoints | Max waypoint delta NM | Search-leg length delta NM | Max search-bearing delta deg | Connector/spacing delta NM | CSP / Exit delta NM | Status |
|---|---|---:|---:|---:|---:|---:|---:|---|
| PS-90 | 0,0 / 40x20 / 90 / 2 | 20 | 0.054564 | 0.042567 | 0.000006 | 0.011163 | 0.054556 / 0.054559 | `REVIEW_REQUIRED` |
| PS-45 | 0,0 / 40x20 / 45 / 2 | 20 | 0.110794 | 0.084556 | 0.192422 | 0.004450 | 0.045273 / 0.110794 | `REVIEW_REQUIRED` |
| PS-135 | 0,0 / 40x20 / 135 / 2 | 20 | 0.110798 | 0.084556 | 0.192422 | 0.004450 | 0.110793 / 0.045272 | `REVIEW_REQUIRED` |
| PS-270 | 0,0 / 40x20 / 270 / 2 | 20 | 0.054564 | 0.042567 | 0.000006 | 0.011163 | 0.054556 / 0.054559 | `REVIEW_REQUIRED` |
| ID-S8-80x40 | -8.0,115.0 / 80x40 / 90 / 2 | 40 | 0.112984 | 0.092788 | 0.000620 | 0.010805 | 0.112549 / 0.102748 | `REVIEW_REQUIRED` |
| ID-S2-120x80 | -2.0,130.0 / 120x80 / 45 / 4 | 40 | 0.378936 | 0.257801 | 0.192274 | 0.008894 | 0.109618 / 0.374873 | `REVIEW_REQUIRED` |
| ID-N3-30x18 | 3.0,125.0 / 30x18 / 135 / 2 | 18 | 0.086695 | 0.061852 | 0.191930 | 0.004419 | 0.086496 / 0.086695 | `REVIEW_REQUIRED` |

Every waypoint, segment length/bearing, connector spacing, CSP and Exit delta is recorded in GEOMETRY_DIAGNOSTICS.json. Search legs are even route segments and connectors are odd route segments in the exported PS path. Fixture discrepancies remain under review; no tolerance was broadened to pass. The additional cases sample 8S, 2S and 3N at 80x40, 120x80 and 30x18 NM. Wind, terrain, coordinate survey accuracy, turning radii, chart datum, and actual navigation capability remain outside this geometric software fixture.

## Search-area gap and overlap diagnostics

The standalone analytical rectangle fixtures verify exact expected arithmetic. Production polygons are separately clipped in an independent local WGS-84 plane. The production API constructs each assigned rectangle independently; the tested API output contains no shared-boundary object, and no canonical shared edge is inferred or snapped.

| Case | Intended | Independent production measurement: gap / overlap / outside | App shared-boundary length (expected 40 NM where adjacent) | Classification |
|---|---|---|---:|---|
| B1 | gap 0; overlap 0 NM2 | 0.025817 / 0.016975 / 0.097260 NM2 | 0.000000 NM | `REVIEW_REQUIRED` |
| B2 | gap 4; overlap 0 NM2 | 4.008751 / 0.000000 / 0.097269 NM2 | 0.000000 NM | `REVIEW_REQUIRED` |
| B3 | gap 0; overlap 4 NM2 | 0.025774 / 4.016841 / 0.097251 NM2 | 0.000000 NM | `REVIEW_REQUIRED` |

The 1e-6 NM2 gate covers deterministic clipping round-off only, not projection/geometry error. B1 measured gap 0.025817 NM2, overlap 0.016975 NM2, outside 0.097260 NM2 total, shared edge 0 NM: `REVIEW_REQUIRED`. B2 intentionally requests 4 NM2 gap/no overlap but also measures a small outside area; `REVIEW_REQUIRED`. B3 intends 4 NM2 overlap/no gap, measures a sliver gap and 4.016841 NM2 overlap plus outside area; `REVIEW_REQUIRED`. The B3 A-2 length extension to 50.1 NM remains inside the ideal planar overall bounds by construction; geodetic production containment is still under review. Different-time overlaps are not distinguished by this geometry-only fixture.
The exact analytical rectangles (separate from production polygons) give B1 gap/overlap=0/0, B2=4/0 and B3=0/4 NM2 with no area outside. The exported production rectangles are generated independently from plan centers and dimensions; the app exposes no canonical shared-edge geometry for these independent plans. The synthetic center-to-longitude conversion itself is approximate, so production slivers here are review findings for this fixture rather than proof that every live assigned-area plan is wrong. Do not silently snap or convert these findings to PASS.

## CSC - theoretical equation vs midpoint schedule

The IAMSAR formula is unchanged: Vs=(S x Va)/(L+S). For S=2 NM, Va=120 kt TAS, L=10 NM: Vs=20.000000 kt, cycle=6.000000 min, advance=2.000000 NM. Classification: `THEORETICAL_ONLY`.
Independent schedule model: aircraft time at midpoint = elapsed route distance (search legs plus connector segments) / TAS x 60 + one configured turn-time per completed search-leg transition. This is only a straight-segment timing model; it has no turn radius, roll-out, reposition, wind/groundspeed, or vessel maneuver model.
The validator previously marked a zero-minute turn input missing. It now accepts zero as an ideal baseline and explicitly warns that zero is theoretical only. No speed/TAS is adjusted. Both the ideal baseline and 1-minute scenario remain mismatches in this fixture. The 1-minute production warning is `CSC MIDPOINT CROSSING MISMATCH`; it is not labeled as a successful CSC operation.

| Scenario | Leg | Crossing time min | Independent aircraft midpoint | Independent vessel position | App aircraft midpoint | App vessel position | Along NM | Cross NM | Independent separation NM | App separation NM | Max app/reference position delta NM | Reference status | Operational status |
|---|---:|---:|---|---|---|---|---:|---:|---:|---:|---:|---|---|
| Ideal no-turn | 1 | 2.486046 | 0.00000000,-0.14989892 | 0.00000000,-0.14980858 | -0.00046744,-0.14989892 | 0.00000000,-0.14973119 | +0.005430 | +0.000000 | 0.005430 | 0.029817 | 0.027908 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Ideal no-turn | 2 | 8.459257 | 0.00000001,-0.11658801 | 0.00000000,-0.11668354 | 0.00046745,-0.11658801 | 0.00000000,-0.11645759 | -0.005742 | +0.000001 | 0.005742 | 0.029138 | 0.027908 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Ideal no-turn | 3 | 14.432469 | -0.00000000,-0.08327711 | 0.00000000,-0.08355849 | -0.00046744,-0.08327711 | 0.00000000,-0.08318400 | -0.016914 | -0.000000 | 0.016914 | 0.028617 | 0.027908 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Ideal no-turn | 4 | 20.405681 | 0.00000001,-0.04996620 | 0.00000000,-0.05043345 | 0.00046745,-0.04996620 | 0.00000000,-0.04991040 | -0.028086 | +0.000001 | 0.028086 | 0.028265 | 0.031440 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Ideal no-turn | 5 | 26.378892 | -0.00000000,-0.01665529 | 0.00000000,-0.01730841 | -0.00046744,-0.01665529 | 0.00000000,-0.01663680 | -0.039257 | -0.000000 | 0.039257 | 0.028087 | 0.040369 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Ideal no-turn | 6 | 32.352104 | 0.00000001,0.01665561 | 0.00000000,0.01581663 | 0.00046745,0.01665561 | 0.00000000,0.01663680 | -0.050429 | +0.000001 | 0.050429 | 0.028089 | 0.049299 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Ideal no-turn | 7 | 38.325316 | -0.00000000,0.04996652 | 0.00000000,0.04894167 | -0.00046744,0.04996652 | 0.00000000,0.04991040 | -0.061601 | -0.000000 | 0.061601 | 0.028267 | 0.058228 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Ideal no-turn | 8 | 44.298528 | 0.00000001,0.08327742 | 0.00000000,0.08206671 | 0.00046745,0.08327742 | 0.00000000,0.08318400 | -0.072773 | +0.000001 | 0.072773 | 0.028621 | 0.067157 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Ideal no-turn | 9 | 50.271739 | -0.00000000,0.11658833 | 0.00000000,0.11519175 | -0.00046744,0.11658833 | 0.00000000,0.11645759 | -0.083945 | -0.000000 | 0.083945 | 0.029142 | 0.076087 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Ideal no-turn | 10 | 56.244951 | 0.00000001,0.14989923 | 0.00000000,0.14831679 | 0.00046745,0.14989923 | 0.00000000,0.14973119 | -0.095117 | +0.000001 | 0.095117 | 0.029824 | 0.085016 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Turn input 1 min | 1 | 2.486046 | 0.00000000,-0.14989892 | 0.00000000,-0.14980858 | -0.00046744,-0.14989892 | 0.00000000,-0.14973119 | +0.005430 | +0.000000 | 0.005430 | 0.029817 | 0.027908 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Turn input 1 min | 2 | 9.459257 | 0.00000001,-0.11658801 | 0.00000000,-0.11113794 | 0.00046745,-0.11658801 | 0.00000000,-0.11091199 | +0.327592 | +0.000001 | 0.327592 | 0.341944 | 0.027908 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Turn input 1 min | 3 | 16.432469 | -0.00000000,-0.08327711 | 0.00000000,-0.07246730 | -0.00046744,-0.08327711 | 0.00000000,-0.07209280 | +0.649753 | -0.000000 | 0.649753 | 0.672097 | 0.027908 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Turn input 1 min | 4 | 23.405681 | 0.00000001,-0.04996620 | 0.00000000,-0.03379665 | 0.00046745,-0.04996620 | 0.00000000,-0.03327360 | +0.971914 | +0.000001 | 0.971914 | 1.002624 | 0.031440 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Turn input 1 min | 5 | 30.378892 | -0.00000000,-0.01665529 | 0.00000000,0.00487399 | -0.00046744,-0.01665529 | 0.00000000,0.00554560 | +1.294076 | -0.000000 | 1.294076 | 1.333247 | 0.040369 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Turn input 1 min | 6 | 37.352104 | 0.00000001,0.01665561 | 0.00000000,0.04354463 | 0.00046745,0.01665561 | 0.00000000,0.04436480 | +1.616237 | +0.000001 | 1.616237 | 1.663909 | 0.049299 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Turn input 1 min | 7 | 44.325316 | -0.00000000,0.04996652 | 0.00000000,0.08221527 | -0.00046744,0.04996652 | 0.00000000,0.08318400 | +1.938399 | -0.000000 | 1.938399 | 1.994590 | 0.058228 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Turn input 1 min | 8 | 51.298528 | 0.00000001,0.08327742 | 0.00000000,0.12088591 | 0.00046745,0.08327742 | 0.00000000,0.12200319 | +2.260560 | +0.000001 | 2.260560 | 2.325283 | 0.067157 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Turn input 1 min | 9 | 58.271739 | -0.00000000,0.11658833 | 0.00000000,0.15955655 | -0.00046744,0.11658833 | 0.00000000,0.16082239 | +2.582722 | -0.000000 | 2.582722 | 2.655982 | 0.076087 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |
| Turn input 1 min | 10 | 65.244951 | 0.00000001,0.14989923 | 0.00000000,0.19822719 | 0.00046745,0.14989923 | 0.00000000,0.19964159 | +2.904883 | +0.000001 | 2.904883 | 2.986686 | 0.085016 | `REVIEW_REQUIRED` | `CSC_OPERATIONAL_MISMATCH` |

The 1-minute case reaches 2.904883 NM separation by leg 10 (application output max 2.986686 NM); the no-turn baseline reaches 0.095117 NM in the independent geodesic model versus 0.029824 NM in application output. All legs are reported individually; application/reference coordinates differ beyond the 0.0002 NM software comparison gate, which is a separate finding from the crossing mismatch. The production formula-derived speed using generated leg geometry is 20.000000 kt, while the specified theoretical 10 NM leg yields 20.000000 kt. Planner review is required; no parameters were silently corrected.

## End-to-end worksheet wiring

| Chain segment | Evidence in regression tests | Status for independent cross-worksheet identifiers and persisted user scenario |
|---|---|---|
| Datum -> Zta -> Effort Allocation -> POD/POS -> pattern geometry | tests/iamsarIntegration.test.ts exercises the calculation chain and engine invariants | `NOT_VALIDATED` end-to-end; UI/store not independently replayed |
| Search Plan / SRU IDs -> sub-area -> per-facility CSP/Exit -> Air/Sea allocation -> Search Action Plan | Separate tests cover per-asset pattern plans, final S and transit calculations | `NOT_VALIDATED` end-to-end |
| Change one SRU or Final S; isolate dependent outputs and preserve audit history | Unit tests cover plan history and per-asset calculation helpers; no independent multi-tab persistence replay | `NOT_VALIDATED` end-to-end |
The independent harness does not claim that Case ID, Datum ID, Search Plan ID, SRU ID and Sub-area ID remain correctly wired through the full UI/store/export chain.

## Regression results and acceptance boundaries

- Independent Python suite: 10 tests passed.
- Application suites: 56 IAMSAR tests passed across multi-unit coordination, integration chain, and asset pattern/allocation regression files.
- TypeScript type-check (`npx tsc --noEmit`) and ESLint on changed files: passed.
- Software correctness: exact formulas and regression paths only where stated above.
- Geospatial correctness: `REVIEW_REQUIRED` wherever the independently generated geometry differs beyond numeric comparison gates; no area slivers are hidden.
- IAMSAR theoretical compliance: formula checks are `THEORETICAL_ONLY` when they do not model operational conditions.
- Operational approval: `OPERATIONAL_VALIDATION_PENDING`; planner approval: `NOT_VALIDATED`.

## Remaining limitations

No chart-datum/source-position uncertainty, weather variability, operational navigation capability, aircraft turn-radius/rollout, vessel maneuverability, wind-to-groundspeed schedule, high-latitude/antimeridian topology, non-convex general polygon union, time-dependent area overlap, or actual sea/air coordination clearance is established. Q-6/Q-7 chart lookups were read from the source but not independently re-digitized from figures N-1 to N-3. Q-13 Monte Carlo output was read but not regenerated. End-to-end worksheet IDs and planner decision history remain pending independent integration evidence.
