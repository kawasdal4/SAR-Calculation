# Q-13 Monte Carlo Validation Report

**IAMSAR Manual Volume II, 2022 Edition — Appendix Q-13 (F/V Sample, alpha search)**
Independent reconstruction status: **STATISTICAL_RECONSTRUCTION** — the original
simulation's random seed, pseudorandom generator and sampling algorithm are not
published in the manual, therefore this is *not* an exact reproduction and no
such claim is made.

Harness: `tools/independent-iamsar-validation/appendix_n_q13/scripts/`
(standalone Python; imports no production application code).
Source PDF: `upload/iamsar 2022 vol 2.pdf`
(SHA-256 `5dae33ffbe22142e25cbe9d1c861fb7eabff0662ff3d6689a641559416e3bd4b`).

---

## 1. Source data (all printed values preserved)

| Input | Value | Source page (printed / PDF) |
|---|---|---|
| Initial position | 37°10′N 065°45′W, 252145Z JAN 00 | Q-1 / 485 |
| Commence search | 261630Z JAN 00 | Q-1 / 485 |
| Drift interval | 18.75 h | Q-2 / 486 |
| ASW | 194°T / 31.72 kt | Q-2 / 486 |
| TWC | 057°T / 1.86 kt, TWCe 0.42 kt | Q-2 / 486 |
| Leeway branches (printed) | left 324°T / 1.3 kt · right 064°T / 1.3 kt · LWe 0.3 kt | Q-2, Q-7 / 486, 491 |
| Initial position error X | 29.6 NM | Q-8 / 492 |
| Total drift error De | 11.25 NM | Q-8 / 492 |
| Search facility error Y | 0.1 NM | Q-8 / 492 |
| E² / E (printed) | 1002.7 NM² / 31.67 NM (Q-11 prints 31.66) | Q-3, Q-11 |
| Left datum | 37°48.7′N 065°26.3′W | Q-3 / 487 |
| Right datum | 37°39.6′N 064°40.5′W | Q-3 / 487 |
| Divergence distance DD | 37.5 NM | Q-3 / 487 |

The Q-7 leeway discrepancy (line 3 = 1.13 kt vs line 6a/6b = 1.3 kt vs K-29
instruction) remains registered; for this reconstruction the **printed
downstream values (1.3 kt)** define the datum positions already printed in Q-3,
so no branch mixing occurs — the datums are taken from Q-3 exactly as printed.

## 2. Probability model

* Point-datum positions: isotropic (circular) 2-D normal distributions,
  consistent with IAMSAR Ch 4.3.4 ("circular normal" around a point datum).
* σ conversion: `σ = PE / √(2 ln 2)` — a mathematical interpretation of a 50%
  radial containment radius. **This formula is not printed in IAMSAR**; it is
  recorded as a declared assumption.
* σ_X = 29.6/1.17741 = **25.140 NM**; σ_De = 11.25/1.17741 = **9.555 NM**;
  combined E = √(29.6² + 11.25² + 0.1²) = **31.666 NM**, σ_E = **26.895 NM**.
* Left/right branches carry equal probability (K-29: divergence direction is
  equally likely left or right).
* Y (0.1 NM) is a search-facility error — it affects the search facility, not
  the object distribution; documented, not sampled.
* No double counting: Model A uses the combined E once (X/De/Y not re-added);
  Model B uses X and De once each in a correlated chain.

## 3. Two independent model implementations

| | Model A — independent, combined E | Model B — paired drift chain |
|---|---|---|
| Initials (500) | CN(IP, σ_X) | CN(IP, σ_X) |
| Left finals (500) | CN(LeftDatum, σ_E) | initial_i + (LeftDatum − IP) + CN(0, σ_De) |
| Right finals (500) | CN(RightDatum, σ_E) | initial_i + (RightDatum − IP) + CN(0, σ_De) |
| Initial↔final correlation | none | paired (same initial sample drives both branches) |
| Branch↔branch correlation | none | shared initial sample |

Geometry frame: x = NM east of IP, y = NM north of IP — identical to the Q-13
figure axes (verified: plotted datum circles reproduce the printed Q-3 drift
vectors to <0.8 NM).

## 4. Search rectangle (independently digitized)

The plotted rectangle is a single vector quad on PDF page 497. Extracted
corners (NM from IP): (75.56, −12.39), (92.45, 54.71), (−10.04, 80.71),
(−26.94, 13.61) → area **7316 NM²**.

Area audit — four mutually different source values, all preserved:

| Source | Area (NM²) |
|---|---:|
| Plotted polygon (extracted) | **7316** |
| Q-13 printed | 7,343 |
| Q-12 rounded dimensions 107 × 69 | 7,383 |
| Nominal (2R + DD) × 2R = 106.9 × 69.4 | 7,418.9 |
| Q-11 total adjusted area At | 7,403.5 |

Status: `REVIEW_REQUIRED`. Containment tests use the plotted polygon (source
geometry) as primary; the nominal Q-12 rectangle is reported as sensitivity.

## 5. Results (primary seed 42, `numpy.random.default_rng` PCG64)

| Model | Inside left | Inside right | Total /1000 | POC | POC (nominal Q-12 rect) |
|---|---:|---:|---:|---:|---:|
| A | 347 | 348 | 695 | **69.50%** | 70.50% |
| B | 356 | 359 | 715 | **71.50%** | 71.70% |
| Printed | — | — | 708 | 70.8% | — |
| Figure extraction (vector point-centres) | 360 | 347 (+1 on edge) | **707** | **70.7%** | — |

### 5.1 Seed sensitivity (40 seeds, no tuning)

| Model | Mean POC | Std | 95% interval | Min | Max | Mean − 70.8% (pts) |
|---|---:|---:|---|---:|---:|---:|
| A | 71.838% | 1.471 | [69.09, 74.70] | 68.8 | 74.7 | +1.038 |
| B | 71.758% | 1.262 | [69.48, 73.72] | 68.9 | 74.3 | +0.958 |

The printed 70.8% lies **inside both models' 95% intervals**; the reconstruction
is consistent with the printed result without any tuning. The 40-seed spread
(≈±3 pts between min and max) also shows that single-seed agreement with 70.8%
cannot be better than ~±1.5 pts by construction.

### 5.2 POC discrepancy (printed 70.8% vs extracted 707/1000)

Independent vector extraction of the plotted figure gives **707/1000 = 70.7%**,
not 708. Exactly one plotted dot lies within 0.05 NM of the rectangle edge, so
the printed count cannot be confirmed or refuted at the one-dot level from the
published vector data (marker radius ≈1.8 NM dwarfs the gap). Recorded as
`REVIEW_REQUIRED`; the count was **not** forced to 708.

## 6. POD and POS

| Quantity | Value | Status |
|---|---:|---|
| POD, digitized Figure N-10 **normal** curve @ C=0.70 | **50.46%** | PASS (printed 50.2%, diff +0.26 < ±1.5% chart precision) |
| POD, digitized Figure N-10 ideal curve @ C=0.70 | 62.04% | reported for comparison; not selected |
| Curve selection | normal (lower) curve | Ch 4.6.14: F/V Sample conditions (vis 5 NM, ceiling 1500 ft, wind 210°T/35 kt, seas 3–5 ft) are degraded — rationale documented before comparison with the printed value |
| POS from printed displayed values | 70.8% × 50.2% = **35.5416%** → rounds to **35.5%** | `REVIEW_REQUIRED`: manual prints **35.6%** |
| POS, Model A reconstruction | 69.50% × 50.46% = 35.07% | statistical |
| POS, Model B reconstruction | 71.50% × 50.46% = 36.08% | statistical |

The printed 35.6% (vs 35.5% from the displayed rounded values) is consistent
with the manual having used higher-precision intermediates; printed values are
left untouched and the difference is registered, not reconciled.

## 7. Test battery MC-01 … MC-12

Full evidence in `results/MC_TEST_RESULTS.json` / `.md`:

| Test | Result |
|---|---|
| MC-01 source transcription | PASS |
| MC-02 initial sample = 500 | PASS |
| MC-03 left-drift sample = 500 | PASS |
| MC-04 right-drift sample = 500 | PASS |
| MC-05 search rectangle vs Appendix Q | REVIEW_REQUIRED (area values disagree — preserved) |
| MC-06 point containment, independent recount | PASS (707) |
| MC-07 POC vs 70.8% | REVIEW_REQUIRED (707/1000 = 70.7%) |
| MC-08 POD vs 50.2% | PASS (50.46% digitized, normal curve, rationale documented) |
| MC-09 POS vs 35.6% | REVIEW_REQUIRED (35.5416% → 35.5%) |
| MC-10 seed sensitivity | STATISTICAL_RECONSTRUCTION (40 seeds, both models) |
| MC-11 repeatability | PASS (fixed seed + PCG64 → identical output) |
| MC-12 distribution checks | PASS (1σ fractions 39.6%/39.2% vs 39.35% expected; no duplicates; branches distinct; no X/De/Y double counting) |

## 8. Reproduction

```
python3 scripts/digitize_n1.py        # N-1 -> Q-6
python3 scripts/digitize_n3.py        # N-3 -> Q-7 mapping + branches inputs
python3 scripts/digitize_n10.py       # N-10 -> POD
python3 scripts/extract_q13.py        # Q-13 plotted dots/rectangle -> POC
python3 scripts/q6_q7_branches.py     # three-branch vector arithmetic
python3 scripts/monte_carlo_q13.py    # reconstruction + seed sensitivity
python3 scripts/test_mc_validation.py # MC-01..MC-12
python3 scripts/build_registries.py   # registries
```

Outputs: `results/Q13_MONTE_CARLO_REPLICATION.json` (model version, seeds,
distribution parameters, all generated coordinates, group membership,
rectangle, inside/outside status, summary statistics),
`plots/Q13_mc_reconstruction.png` (500 initial + 500 left + 500 right points,
datums, IP, search rectangle with legend).

## 9. Known limitations

1. Original RNG/seed/algorithm unpublished → statistical reconstruction only.
2. One boundary-lying plotted dot leaves the printed 708 vs extracted 707
   ambiguous at the one-dot level.
3. Isotropic-normal sampling is a declared assumption (IAMSAR does not publish
   the sampling distribution shape or covariance).
4. POD chart digitization precision ±1.5%; coverage 0.70 taken from Q-11/Q-13.
5. Leeway divergence ambiguity of Q-7 (line 3 vs line 6) is carried, not
   silently reconciled; this reconstruction uses printed Q-3 datums.

## 10. Compliance notes

* Printed IAMSAR values are preserved everywhere (registry keeps
  `iamsarPrintedValue` untouched).
* No random seed was searched/tuned to hit 70.8%; the primary seed is 42 and
  sensitivity uses seeds 1–40.
* No production formula was modified by this validation run; `AusSAR` profile
  and unrelated worksheets were not touched.
