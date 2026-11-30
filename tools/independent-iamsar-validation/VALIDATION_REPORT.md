# Independent IAMSAR validation - corrective review (WGS-84 corrected)

Source pages Q-1 to Q-13 were read from the user-provided IAMSAR Manual Vol II 2022 PDF (physical PDF pp. 485-497). Application values are exported from production code; Python calculations use a separate standard-library WGS-84 implementation. No tolerance was broadened to pass a test; where production geometry was corrected, the cause was fixed and the fixture re-measured.

## Declared geospatial model (production)

- Geodetic datum: WGS-84 (EPSG:4326) - used because the operational sources/chart datum are WGS-84, not because IAMSAR mandates a datum.
- Ellipsoid: a=6378137 m, 1/f=298.257223563; calculation model: Vincenty (1975) direct/inverse on the WGS-84 ellipsoid; 1 NM = 1852 m.
- Local geometry: geodesic-direct construction for pattern/area geometry; local Azimuthal Equidistant frame (per-operation center) for topology measurement. Tidak ada satu proyeksi lokal tunggal untuk seluruh dunia — frame lokal dibuat per pusat operasi.
- Rendering separation: Authoritative geometry = geographic coordinates; map display projection and screen pixels are presentation-only; zoom/pan never mutates stored geometry; track spacing is never derived from pixel distance.
- Known declared deviations: Modul Monte Carlo (src/montecarlo/geo.ts) dan generator skenario (caseGenerator) masih memakai model bola R=3440.065 NM untuk simulasi drift internal; model tersebut dideklarasikan terpisah dan bukan bagian rantai geometri search pattern/area/CSP/Exit. Perubahan menyeluruh modul tersebut di luar lingkup koreksi ini dan tercatat sebagai migration impact.

## Executive status

- Software regression: see exact run totals below; no status below represents operational clearance.
- Appendix Q: transcription and independent chain unchanged; Q-9/Q-11 discrepancies remain `REVIEW_REQUIRED`; Q-6/Q-7 chart lookups and Q-13 Monte Carlo remain `NOT_VALIDATED`.
- Geospatial validation: PASS at the software comparison gates - production pattern geometry now matches the independent WGS-84 reference on all seven PS fixtures (previously 0.05-0.38 NM residuals from the spherical/ellipsoid model mismatch). Rotation and multi-location invariants hold.
- Polygon topology validation: PASS - B1 canonical shared boundary gives gap/overlap/outside = 0 with 40 NM shared edge; B2 intentional gap measures 4 NM2 (`UNASSIGNED SEARCH AREA DETECTED`); B3 intentional overlap measures 4 NM2 with planner-confirmed canonical shared boundary recorded without moving polygons.
- Theoretical CSC validation: `THEORETICAL_BASELINE_PASS` - ideal no-turn baseline meets the reference schedule on all 10 midpoint crossings with aligned initial phase; cycle 6.000000 min and 2.000000 NM advance reproduced.
- Operational CSC validation: mismatch appears when turn time / turn-arc trajectory is modeled (`CSC MIDPOINT CROSSING MISMATCH`); operational validation remains `OPERATIONAL_VALIDATION_PENDING` (no wind/ground-track/vessel-maneuver data).
- End-to-end wiring: PASS at the software level (persisted multi-SRU scenario through the real API/storage mechanisms; identifiers stable; per-SRU isolation; audit history). Planner approval: `NOT_VALIDATED`.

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
Printed Q-9 E2=1002.7 and E=31.67 are consistent with rounding the independent values; Q-11 E=31.66 does not round from the same full-precision E. Q-11 Ao=7464 differs from the explicit fs=1.10 formula result Ao=7465.666319; Q-11 So=[6.45,6.45] differ from [6.468759,6.612509]. These are review findings about source precision/entries, not confirmed manual errors. Final S, adjusted efforts, radius and Q-12 dimensions agree at their printed precision. The printed manual values were not altered anywhere in this work.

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

## Geospatial validation - Parallel Sweep geometry

Production now builds pattern waypoints with the declared WGS-84 ellipsoidal engine (src/lib/sar/geodesic.ts, Vincenty direct/inverse) - the same model family as the independent reference. The independent construction starts from the declared rectangle center, rotates the major axis by bearing, insets the first/last search endpoints by S/2, offsets the first lane by half spacing plus the equalizing edge margin, and advances lanes by S in forward creep order. Each waypoint, segment length/bearing, connector spacing, CSP and Exit Point is compared individually; connectors remain distinct from search legs.
Engineering comparison gates for this software audit: 0.0002 NM on coordinates/distances (strict numeric comparison, informed by 6-decimal coordinate rounding); 0.000001 deg on bearings (numeric engine comparison). They are not IAMSAR limits or operational navigation tolerances. There is no universal IAMSAR software waypoint tolerance.

| Fixture | Center / size / bearing / S | Waypoints | Max waypoint delta NM | Search-leg length delta NM | Max search-bearing delta deg | Connector/spacing delta NM | CSP / Exit delta NM | Local model review | Status |
|---|---|---:|---:|---:|---:|---:|---:|---|---|
| PS-90 | 0,0 / 40x20 / 90 / 2 | 20 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 / 0.000000 | declared local model OK | `PASS` |
| PS-45 | 0,0 / 40x20 / 45 / 2 | 20 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 / 0.000000 | declared local model OK | `PASS` |
| PS-135 | 0,0 / 40x20 / 135 / 2 | 20 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 / 0.000000 | declared local model OK | `PASS` |
| PS-270 | 0,0 / 40x20 / 270 / 2 | 20 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 / 0.000000 | declared local model OK | `PASS` |
| ID-S8-80x40 | -8.0,115.0 / 80x40 / 90 / 2 | 40 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 / 0.000000 | declared local model OK | `PASS` |
| ID-S2-120x80 | -2.0,130.0 / 120x80 / 45 / 4 | 40 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 / 0.000000 | declared local model OK | `PASS` |
| ID-N3-30x18 | 3.0,125.0 / 30x18 / 135 / 2 | 18 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 / 0.000000 | declared local model OK | `PASS` |

Every waypoint, segment length/bearing, connector spacing, CSP and Exit delta is recorded in GEOMETRY_DIAGNOSTICS.json. Search legs are even route segments and connectors are odd route segments in the exported PS path. Rotation invariants (045/090/135/270 degT) preserve lane count, leg length 38 NM, connector spacing 2 NM and relative CSP inset within the software gate; multi-location cases (8S/115E 80x40, 2S/130E 120x80, 3N/125E 30x18) keep every waypoint inside the assigned rectangle. Extents remain far below the declared 300 NM local-model review threshold; no fixture required `GEOSPATIAL MODEL REVIEW REQUIRED`.

## Polygon topology validation - canonical shared boundary (B1/B2/B3)

B1 is built with the canonical overall search area (one Overall Search Area geometry, subdivision lines derived from the same ring, sub-area polygons referencing the identical shared-edge coordinate objects - single source of truth, no silent snapping). B2 and B3 are planner-drawn manual polygons measured honestly: the system never moves them automatically; B3 records a planner-confirmed canonical shared boundary decision without shifting either polygon.

| Case | Kind | Intended | Independent production measurement: gap / overlap / outside NM2 | Union NM2 | Shared boundary NM | Classification | Status |
|---|---|---|---:|---:|---:|---|---|
| B1 | canonical-subdivision | gap 0; overlap 0; union 4000 NM2 | 0.000000 / 0.000000 / 0.000000 | 4000.000000 | 40.000000 | EXACT_ADJACENCY | `PASS` |
| B2 | manual-polygons | gap 4; overlap 0; union 3996 NM2 | 4.000000 / 0.000000 / 0.000000 | 3996.000000 | 0.000000 | UNASSIGNED_SEARCH_AREA_DETECTED | `PASS` |
| B3 | manual-polygons-planner-confirmed-shared-boundary | gap 0; overlap 4; union 4000 NM2 | 0.000000 / 4.000000 / 0.000000 | 4000.000000 | 40.000000 | OVERLAP_DETECTED | `PASS` |

The 1e-6 NM2 gate covers deterministic round-off only, not projection or geometry error. Round-off is reported separately from any real gap/overlap in the production measurement (`numericalRoundOffNm2` field). Manual polygons remain inspectable without auto-repair; no polygon was moved silently.

## CSC - theoretical baseline vs operational simulation

The IAMSAR formula is unchanged: Vs=(S x Va)/(L+S). For S=2 NM, Va=120 kt TAS, L=10 NM: Vs=20.000000 kt, cycle=6.000000 min, advance=2.000000 NM. TAS is never silently replaced by groundspeed.
Ideal no-turn baseline status: `THEORETICAL_BASELINE_PASS` (THEORETICAL_BASELINE_PASS). Initial phase audit: vessel start 0.00000000,-0.16359519; aircraft CSP 0.08374461,-0.14973119; first midpoint 0.00000000,-0.14973119; route distance to first midpoint 5.000000 NM; first-midpoint phase offset -0.000000000 NM; aligned: True.
Independent schedule model: aircraft time at midpoint = elapsed route distance / TAS x 60 (straight-segment timing for the no-turn baseline; turn-arc variant models quarter-arc + reposition geometry). This remains a theoretical model: no turn radius survey, roll-out, wind/groundspeed, or vessel maneuver data is used.

| Scenario | Leg | Crossing time min | Along NM | Cross NM | Separation NM | App/reference max delta NM | Status |
|---|---:|---:|---:|---:|---:|---:|---|
| Ideal no-turn (THEORETICAL BASELINE) | 1 | 2.500000 | -0.000000 | +0.000000 | 0.000000 | 0.000000000 | `CSC_THEORETICAL_PASS` |
| Ideal no-turn (THEORETICAL BASELINE) | 2 | 8.500000 | -0.000002 | +0.000001 | 0.000002 | 0.000000000 | `CSC_THEORETICAL_PASS` |
| Ideal no-turn (THEORETICAL BASELINE) | 3 | 14.500000 | -0.000004 | -0.000000 | 0.000004 | 0.000000000 | `CSC_THEORETICAL_PASS` |
| Ideal no-turn (THEORETICAL BASELINE) | 4 | 20.500000 | -0.000006 | +0.000001 | 0.000006 | 0.000000000 | `CSC_THEORETICAL_PASS` |
| Ideal no-turn (THEORETICAL BASELINE) | 5 | 26.500000 | -0.000008 | -0.000000 | 0.000008 | 0.000000000 | `CSC_THEORETICAL_PASS` |
| Ideal no-turn (THEORETICAL BASELINE) | 6 | 32.500000 | -0.000011 | +0.000001 | 0.000011 | 0.000000000 | `CSC_THEORETICAL_PASS` |
| Ideal no-turn (THEORETICAL BASELINE) | 7 | 38.500000 | -0.000013 | -0.000000 | 0.000013 | 0.000000000 | `CSC_THEORETICAL_PASS` |
| Ideal no-turn (THEORETICAL BASELINE) | 8 | 44.500000 | -0.000015 | +0.000001 | 0.000015 | 0.000000000 | `CSC_THEORETICAL_PASS` |
| Ideal no-turn (THEORETICAL BASELINE) | 9 | 50.500000 | -0.000017 | -0.000000 | 0.000017 | 0.000000000 | `CSC_THEORETICAL_PASS` |
| Ideal no-turn (THEORETICAL BASELINE) | 10 | 56.500000 | -0.000019 | +0.000001 | 0.000019 | 0.000000000 | `CSC_THEORETICAL_PASS` |
| Turn input 1 min (OPERATIONAL SCENARIO) | 1 | 2.500000 | -0.000000 | +0.000000 | 0.000000 | 0.000000000 | `CSC_THEORETICAL_PASS` |
| Turn input 1 min (OPERATIONAL SCENARIO) | 2 | 9.500000 | +0.333331 | +0.000001 | 0.333331 | 0.000000000 | `CSC_MIDPOINT_CROSSING_MISMATCH` |
| Turn input 1 min (OPERATIONAL SCENARIO) | 3 | 16.500000 | +0.666662 | -0.000000 | 0.666662 | 0.000000000 | `CSC_MIDPOINT_CROSSING_MISMATCH` |
| Turn input 1 min (OPERATIONAL SCENARIO) | 4 | 23.500000 | +0.999994 | +0.000001 | 0.999994 | 0.000000000 | `CSC_MIDPOINT_CROSSING_MISMATCH` |
| Turn input 1 min (OPERATIONAL SCENARIO) | 5 | 30.500000 | +1.333325 | -0.000000 | 1.333325 | 0.000000000 | `CSC_MIDPOINT_CROSSING_MISMATCH` |
| Turn input 1 min (OPERATIONAL SCENARIO) | 6 | 37.500000 | +1.666656 | +0.000001 | 1.666656 | 0.000000000 | `CSC_MIDPOINT_CROSSING_MISMATCH` |
| Turn input 1 min (OPERATIONAL SCENARIO) | 7 | 44.500000 | +1.999987 | -0.000000 | 1.999987 | 0.000000000 | `CSC_MIDPOINT_CROSSING_MISMATCH` |
| Turn input 1 min (OPERATIONAL SCENARIO) | 8 | 51.500000 | +2.333318 | +0.000001 | 2.333318 | 0.000000000 | `CSC_MIDPOINT_CROSSING_MISMATCH` |
| Turn input 1 min (OPERATIONAL SCENARIO) | 9 | 58.500000 | +2.666650 | -0.000000 | 2.666650 | 0.000000000 | `CSC_MIDPOINT_CROSSING_MISMATCH` |
| Turn input 1 min (OPERATIONAL SCENARIO) | 10 | 65.500000 | +2.999981 | +0.000001 | 2.999981 | 0.000000000 | `CSC_MIDPOINT_CROSSING_MISMATCH` |

Turn-arc trajectory simulation (operational): radius 0.636620 NM (standard-rate 3 deg/s at TAS), model `turn-arc-trajectory`, classification `OPERATIONAL_MISMATCH`; independent arc schedule reproduces every crossing time/position within the software gate (max delta 0.000000000 NM). Mismatch appears and is reported as `CSC MIDPOINT CROSSING MISMATCH`; no TAS/S/L/vessel-speed parameter was corrected automatically. Operational validation stays `OPERATIONAL_VALIDATION_PENDING`.

Scenario separation summary: ideal baseline max separation 0.000019117 NM; 1-minute abstraction 2.999981 NM; turn-arc trajectory 1.090121 NM.
Status separation maintained: THEORETICAL_BASELINE_PASS (ideal), CSC MIDPOINT CROSSING MISMATCH (turn scenarios), OPERATIONAL_VALIDATION_PENDING (any operational claim).

## End-to-end worksheet wiring

Evidence: `tests/e2eIamsarWiring.test.ts` drives the real persistence mechanisms - POST/GET `/api/sar-cases` (Prisma SQLite instance) and the browser persist layer (`iamsarAssetAllocStore` localStorage + `IAMSAR_OPERATION_GROUP_KEY`) - for a stored multi-SRU scenario (SRU-01 CS aircraft, SRU-02 PS aircraft, SRU-03 vessel).

| Chain segment | Evidence | Status |
|---|---|---|
| Datum -> Zta -> Effort Allocation -> Search Sub-area -> Pattern -> CSP/Exit -> Allocation -> save | Chain executed on the store/planning layer with canonical sub-areas, final S applied, EST transit/OSE per SRU | `PASS` (software wiring) |
| Save -> reload -> identifiers (Case/Datum/Search Plan/Operation Group/SRU/Asset/Sub-area/Pattern) | GET /api/sar-cases/[id] + localStorage re-read: all identifiers equal, geometry bitwise-identical after recompute | `PASS` |
| Per-SRU isolation (change S on SRU-01) | SRU-02/SRU-03 geometry and allocation bitwise unchanged; SRU-01 CSP/Exit and transit updated | `PASS` |
| Search Action Plan consistency | SAP rows rebuilt from the same sources update with the source (stale values cannot linger) | `PASS` |
| Audit history | recordChainIteration append-only; previous value, new value, prevSnm, timestamp, trigger retained; countTrackSpacingChanges=1 | `PASS` |
| Planner approval of the operational plan | No planner sign-off exercised | `NOT_VALIDATED` |
Full details: `E2E_WIRING_REPORT.md`. The harness verifies software wiring only; it does not certify operational procedures.

## Regression results and acceptance boundaries

- Independent Python suite: 12 tests passed (fixtures, topology, CSC, Appendix Q chain).
- Application suites: 518 bun tests passing across methods/integration/multi-unit plus the new acceptance file `tests/methods/iamsarGeodesyTopology.test.ts` (17 tests) and `tests/e2eIamsarWiring.test.ts` (5 tests); TypeScript type-check clean on the changed modules.
- Software correctness: exact formulas and regression paths as stated above; regression suites updated only where the geodesic model change legitimately shifted numeric expectations (documented in the migration impact below).
- Geospatial correctness: PASS at the declared software gates on all fixtures.
- IAMSAR theoretical compliance: CSC formula checks reproduced exactly; classifications remain `THEORETICAL_ONLY` where no operational data is modeled.
- Operational approval: `OPERATIONAL_VALIDATION_PENDING`; planner approval: `NOT_VALIDATED`. No `SAFE` / deployment claim is made or implied.

## Migration impact assessment (geodesic model change)

The shared geodesic facade (geo.ts) now delegates to the WGS-84 ellipsoidal engine. Consequences recorded here; no stored operational data was migrated silently:
- Search pattern/area geometry (all profiles using the shared engine) shifts by up to ~0.1% of distance/position versus the previous spherical model; the TSR golden expectations moved accordingly (60 -> 60.1077 NM per equatorial degree; pattern-state TSR total 172.61 -> 172.23 NM) and the tests now document the WGS-84 values.
- Monte Carlo drift simulation (src/montecarlo/geo.ts) and the scenario generator (caseGenerator) still declare a spherical R=3440.065 NM model for their internal drift sampling; this is declared, out of scope for this correction, and flagged in GEOSPATIAL_MODEL.knownDeviations for follow-up review.
- Existing persisted cases contain coordinates produced by the previous model; re-deriving geometry from stored centers/dimensions now yields WGS-84-consistent results. No stored case was rewritten by this change.

## Remaining limitations

No chart-datum/source-position uncertainty, weather variability, operational navigation capability, surveyed aircraft turn-radius/rollout, vessel maneuverability, wind-to-groundspeed schedule, high-latitude/antimeridian topology, non-convex general polygon union, time-dependent area overlap, or actual sea/air coordination clearance is established. Q-6/Q-7 chart lookups were read from the source but not independently re-digitized from figures N-1 to N-3. Q-13 Monte Carlo output was read but not regenerated (no fabricated Monte Carlo results). Planner decision history in the full UI (not the store layer) remains pending independent integration evidence.
