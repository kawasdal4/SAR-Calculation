# N-10 POD UNCERTAINTY BUDGET

**Audit type:** Corrective Phase 6 · **Date:** 2026-11-27
**Script:** `scripts/n10_pod_uncertainty.py`
**Results:** `results/N10_POD_UNCERTAINTY.json`; budget appended to
`data/N10_digitization.json` and mirrored in `APPENDIX_N_DIGITIZATION.json`.
**Source:** Figure N-10, printed page N-10 / physical PDF page 459,
SHA-256 `5dae33ff…e3bd4b`.

---

## 1. Why the ±1.5 pct is retired

The previous round reported "chart reading precision ±1.5 percentage points" without a
budget. The corrective budget below derives the uncertainty from the actual chart
geometry (axis tick residuals + line thickness + interpolation), then propagates it by
vertex-perturbation Monte Carlo. The printed POD is NOT used to tune anything.

## 2. Budget components (value space)

| Component | Normal | Ideal | Basis |
|---|---:|---:|---|
| B1 coverage-axis tick calibration (σ_C) | 0.00309 C | same | max residual 0.753 pt /√3, scale 221.63 pt per C |
| B2 POD-axis tick calibration (σ_POD) | 0.119 pct | same | max residual 0.544 pt /√3, scale 2.6385 pt per pct |
| B3 stroke half-width | 0.0948 pct / 0.00113 C | same | 0.5 pt stroke, half-width uniform |
| B4 linear-interpolation curvature error at C = 0.70 | computed locally from vertex spacing and second difference | same | (|f″|·h²/8) |
| B5 tick-fit residual | recorded raw (x 0.753 pt, y 0.544 pt) | same | — |

## 3. Propagation and result at C = 0.70

Method: 4,000-draw vertex-perturbation Monte Carlo (seed 20261127, vertices independent,
piecewise-linear re-evaluation) + analytic sensitivity dPOD/dC.

| Curve | Central digitized POD | MC SD | MC 95 % interval | dPOD/dC |
|---|---:|---:|---|---:|
| **Normal (selected)** | **50.46 %** | 0.16 pct | [50.15, 50.78] | 51.55 pct per C |
| Ideal | 62.04 % | 0.18 pct | [61.68, 62.40] | 70.44 pct per C |

Coverage-uncertainty contribution through the local slope: 51.55 × 0.0031 ≈ 0.16 pct —
the coverage-axis calibration dominates the budget, as expected for a steep POD curve.

## 4. Curve selection (IAMSAR Ch 4.6.14) — printed rule, planner-facing

Rule (printed): the upper (ideal) curve may be used in ideal conditions; the lower
(normal) curve should be used in normal conditions; intermediate values only when
conditions genuinely lie between.

Q-1 on-scene environment for the F/V Sample alpha search: visibility 5 NM, ceiling
1,500 ft, wind 210°T / 35 kt, seas 3–5 ft, fixed-wing aircraft — degraded relative to
ideal ⇒ **Normal curve selected**. The selection is made from the printed rule and the
environment only; it is NOT chosen to match the printed 50.2 %.

## 5. Comparison with the printed value

| | Value |
|---|---:|
| Printed Q-13 POD | 50.2 % |
| Digitized Normal POD (C = 0.70) | 50.46 % |
| Difference | +0.26 pct |
| Digitized 95 % interval | [50.15, 50.78] |
| Verdict | printed value inside interval → **PASS_WITHIN_CHART_PRECISION** |

The historical POS tension (70.8 % × 50.2 % = 35.54 % → rounds to 35.5 %, printed 35.6 %)
remains open as `SOURCE_PRECISION_DISCREPANCY`; with the digitized POD (50.46 %) it would
give 35.73 % — all three values are kept distinct; nothing is reconciled by force.

## 6. Assumptions

* Calibration max residuals treated as uniform bounds (σ = bound/√3); conservative.
* Digitized vertices independent; curve piecewise-linear between vertices.
* Marker/line stroke 0.5 pt (from the PDF drawing dictionary).
* No use of the printed 50.2 % anywhere in the budget or the propagation.
