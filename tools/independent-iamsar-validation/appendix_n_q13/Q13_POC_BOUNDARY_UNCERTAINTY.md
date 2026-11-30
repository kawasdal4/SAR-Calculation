# Q-13 POC BOUNDARY UNCERTAINTY & THREE-WAY CLASSIFICATION

**Audit type:** Corrective Phase 5 · **Date:** 2026-11-27
**Script:** `scripts/poc_boundary_uncertainty.py` · Results: `results/Q13_POC_BOUNDARY_UNCERTAINTY.json`
**Status: DIGITIZATION_UNCERTAINTY** — the printed 708/1000 (70.8 %) is neither confirmed
nor refuted at the figure's own uncertainty; the previous single-point claim is superseded.

---

## 1. Uncertainty budget (retires the arbitrary 0.05 NM epsilon)

| Component | σ (NM) | Basis |
|---|---:|---|
| U1 X-axis calibration residual | 0.2846 | max tick-fit residual 0.4214 pt (uniform → /√3) × scale 1.1697 NM/pt |
| U2 Y-axis calibration residual | 0.5096 | max tick-fit residual (y) × scale |
| U3 Marker-centre determination | 0.1688 | half marker stroke width (0.25 pt, uniform) × scale |
| U4 Rectangle-edge extraction | 0.1688 | half rectangle stroke width × scale |
| U5 PDF→NM transform | — | carried inside U1/U2 (linear tick fit) |
| **Combined point σ** | **0.6076** | √(U1²+U2²+U3²) |
| **Signed point-to-boundary σ_d** | **0.8757** | √(2·σ_point² + σ_edge²) |
| Classification threshold (k = 1) | 0.8757 NM | derived from the budget — no invented epsilon |

## 2. Extraction integrity (re-verified)

| Check | Result |
|---|---|
| Final markers counted | 500 left + 500 right = 1000 (denominator = final points only) |
| Initial markers | 500 (excluded from the denominator) |
| Datum symbols counted as samples | 0 (no final marker within 0.5 NM of either datum centre) |
| Identical-coordinate markers | left 7, right 4, initial 7 pairs share exact extracted coordinates — plausible for a 500-dot Monte Carlo cloud at plot resolution; all are distinct printed dots and all are retained. Recorded as an observation, not an error. |
| Rectangle vertices | the four extracted quad vertices (see `Q13_RECTANGLE_AREA_RECONCILIATION.md`) |

## 3. Three-way classification (k = 1σ = 0.876 NM)

| Class | Count |
|---|---:|
| DEFINITELY_INSIDE | **686** |
| BOUNDARY_INDETERMINATE | **32** |
| DEFINITELY_OUTSIDE | **282** |

## 4. POC result

| Quantity | Value |
|---|---:|
| Strict point-centre count | 686 → strict POC **68.6 %** |
| Indeterminate points | 32 |
| Lower bound (strict) | **68.6 %** |
| Upper bound (strict + indeterminate) | **71.8 %** |
| Printed Q-13 | 70.8 % (708/1000) |

**Interpretation:** 32 points lie within 1σ of the rectangle boundary, so the figure
supports POC anywhere in [68.6 %, 71.8 %]. The printed 70.8 % lies inside this interval;
the one-dot difference (707 vs 708) is **not resolvable from the printed figure** at this
uncertainty. The corrective prompt's conditional 707/708 reading (§9.2) is therefore NOT
invoked — it requires the uncertainty analysis to support exactly one indeterminate point,
which it does not. The strict count is not raised to 708.

## 5. Relation to the Monte Carlo reconstruction

The boundary policy above applies to the EXTRACTED figure dots. The Monte Carlo
reconstruction (Models A / B2) is a statistical re-generation and reports its own
binomial intervals separately (`Q13_SEED_SENSITIVITY.csv`,
`Q13_MONTE_CARLO_REPLICATION_V2.json`). Binomial confidence intervals, across-seed
variability, digitization uncertainty and the printed value remain four distinct
quantities and are never merged.
