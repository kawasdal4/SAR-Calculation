# MC-01..MC-12 test results

Reconstruction status: **STATISTICAL_RECONSTRUCTION** (original RNG/seed not published).

## MC-01 - Source transcription (Q-1..Q-12 inputs)
Status: **PASS**

```json
{
 "transcribed": {
  "IP": "37-10N 065-45W",
  "commence_search": "261630Z JAN 00",
  "drift_interval_h": 18.75,
  "ASW": "194T/31.72 kt",
  "TWC": "057T/1.86 kt",
  "TWCe_kt": 0.42,
  "ASWDVe_kt": 0.3,
  "LWe_kt": 0.3,
  "X_NM": 29.6,
  "De_NM": 11.25,
  "Y_NM": 0.1,
  "E2_NM2": 1002.7,
  "E_NM": 31.67,
  "left_datum": "37-48.7N 065-26.3W",
  "right_datum": "37-39.6N 064-40.5W",
  "divergence_distance_NM": 37.5
 },
 "cross_checks": {
  "DVe_independent_kt": 0.59699,
  "DVe_printed_kt": 0.6,
  "DVe_status": "PASS",
  "E2_independent_NM2": 1002.7325,
  "E2_printed_NM2": 1002.7,
  "E_independent_NM": 31.66595,
  "E_printed_Q3_NM": 31.67,
  "E_printed_Q11_NM": 31.66,
  "E_status": "PASS vs Q-3 (rounding); Q-11 prints 31.66 (one-count rounding difference vs Q-3 31.67) - recorded as minor printed-value inconsistency, both left untouched",
  "SR_check": {
   "DD_NM": 37.5,
   "SR_independent": 1.1842,
   "SR_printed": 1.18
  }
 }
}
```

## MC-02 - Initial sample generation
Status: **PASS**

```json
{
 "counts_per_model": {
  "A": 500,
  "B": 500
 },
 "required": 500
}
```

## MC-03 - Left-drift sample generation
Status: **PASS**

```json
{
 "counts_per_model": {
  "A": 500,
  "B": 500
 },
 "required": 500
}
```

## MC-04 - Right-drift sample generation
Status: **PASS**

```json
{
 "counts_per_model": {
  "A": 500,
  "B": 500
 },
 "required": 500
}
```

## MC-05 - Search rectangle vs Appendix Q
Status: **REVIEW_REQUIRED**

```json
{
 "plotted_polygon_NM": [
  [
   75.559,
   -12.385
  ],
  [
   92.449,
   54.71
  ],
  [
   -10.044,
   80.71
  ],
  [
   -26.936,
   13.614
  ]
 ],
 "plotted_area_NM2": 7316.04,
 "printed_Q13_area_NM2": 7343,
 "Q12_107x69_NM2": 7383,
 "nominal_2R+DD_x_2R_NM2": 7418.9,
 "Q11_At_NM2": 7403.5,
 "finding": "plotted polygon area (7316 NM2) differs from every printed area value (7343 / 7383 / 7403.5); no value overwritten; containment uses the plotted polygon (source geometry) with nominal rectangle as sensitivity"
}
```

## MC-06 - Point containment - independent recount
Status: **PASS**

```json
{
 "recount_inside": 707,
 "extraction_inside": 707,
 "printed_interpretation_708": 708,
 "boundary_points": [
  {
   "group": "final_B",
   "x": 91.38,
   "y": 50.339
  }
 ]
}
```

## MC-07 - POC vs printed 70.8%
Status: **REVIEW_REQUIRED**

```json
{
 "extraction_POC_pct": 70.7,
 "extraction_points_inside": 707,
 "printed_POC_pct": 70.8,
 "difference_percentage_points": -0.1,
 "finding": "707/1000 = 70.7% vs printed 70.8% (708/1000); one plotted dot lies within 0.05 NM of the rectangle edge; the printed count cannot be confirmed or refuted at one-dot level from vector data alone"
}
```

## MC-08 - POD digitized from Figure N-10 at C=0.70 vs printed 50.2%
Status: **PASS**

```json
{
 "digitized_normal_pct": 50.46,
 "digitized_ideal_pct": 62.04,
 "printed_pct": 50.2,
 "difference_normal_pct": 0.26,
 "curve_selected": "normal",
 "rationale": "F/V Sample on-scene conditions (visibility 5 NM, ceiling 1500 ft, winds 210T/35 kt, seas 3-5 ft, fixed-wing aircraft) are degraded relative to ideal (ideal typically: visibility >=10 NM, ceiling >=3000 ft, calm seas). The NORMAL conditions curve is therefore the applicable curve; the IDEAL curve value is reported for comparison only."
}
```

## MC-09 - POS recalculation vs printed 35.6%
Status: **REVIEW_REQUIRED**

```json
{
 "printed_displayed_product_pct": 35.5416,
 "ordinary_rounding_pct": 35.5,
 "printed_POS_pct": 35.6,
 "reconstructed_A_POS_pct": 35.07,
 "reconstructed_B_POS_pct": 36.079,
 "finding": "printed values (70.8% x 50.2%) multiply to 35.5416% which rounds to 35.5%, not the printed 35.6%; consistent with the manual using unrounded intermediates; printed values left unchanged"
}
```

## MC-10 - Seed sensitivity (no tuning)
Status: **STATISTICAL_RECONSTRUCTION**

```json
{
 "A": {
  "n_seeds": 40,
  "mean_POC_pct": 71.838,
  "std_POC_pct": 1.471,
  "pct95_interval_pct": [
   69.09,
   74.7
  ],
  "min_POC_pct": 68.8,
  "max_POC_pct": 74.7,
  "mean_distance_from_printed_70.8_pct_pts": 1.038
 },
 "B": {
  "n_seeds": 40,
  "mean_POC_pct": 71.758,
  "std_POC_pct": 1.262,
  "pct95_interval_pct": [
   69.48,
   73.72
  ],
  "min_POC_pct": 68.9,
  "max_POC_pct": 74.3,
  "mean_distance_from_printed_70.8_pct_pts": 0.958
 }
}
```

## MC-11 - Repeatability (same seed + software version => identical output)
Status: **PASS**

```json
{
 "primary_seed": 42,
 "rng": "numpy.random.default_rng (PCG64)",
 "model_A_inside_total": 695,
 "note": "numpy PCG64 default_rng(seed) is deterministic for a fixed numpy version; rerunning scripts/monte_carlo_q13.py reproduces identical points/counts"
}
```

## MC-12 - Distribution checks
Status: **PASS**

```json
{
 "initial_fraction_within_1sigma": 0.406,
 "expected_fraction_1sigma": 0.3935,
 "left_fraction_within_1sigma": 0.396,
 "duplicated_initial_samples": false,
 "left_right_branches_both_represented_and_distinct": true,
 "no_double_counting_note": "Model A uses combined E once and does not re-add X/De/Y; Model B uses X and De once each; Y not sampled",
 "initial_std_nm": [
  24.91,
  24.8
 ],
 "left_std_nm": [
  26.58,
  27.9
 ]
}
```

## MC-A/Q6 - Q-6 wind current reconstruction (supporting)
Status: **PASS**

```json
{
 "graph_read_kt": 1.1328,
 "printed_kt": 1.13,
 "uncertainty_kt": 0.0184
}
```

## MC-A/Q7 - Q-7 line 3 provenance vs Figure N-3 (supporting)
Status: **SOURCE_DISCREPANCY**

```json
{
 "commercial_group_line_leeway_at_31.72_kt": 1.2792,
 "printed_Q7_line3_kt": 1.13,
 "difference_kt": 0.1492,
 "digitization_uncertainty_kt": 0.03,
 "finding": "Printed Q-7 line 3 (1.13 kt) cannot be reproduced from the applicable Commercial fishing vessels line at ASW 31.72 kt. The value matches instead the 'Skiff, flat-bottom (<6 m)' line (1.119 kt), a category inapplicable to a 22.86 m side trawler. Note Q-6 wind current (1.13 kt) equals Q-7 line 3 exactly, indicating a probable worksheet copy-through.",
 "review_status": "SOURCE_DISCREPANCY"
}
```

## MC-A/Q7b - Q-7 line 6 vs Appendix K instruction (supporting)
Status: **SOURCE_DISCREPANCY**

```json
{
 "printed_line3_kt": 1.13,
 "printed_line6a_speed_kt": 1.3,
 "appendix_K_instruction": "K-29 line 6a: 'Enter the direction from line 5.a and the speed from line 3'; line 6b likewise.",
 "review_status": "SOURCE_DISCREPANCY",
 "resolution": "not reconcilable from source; both branches computed; printed Q-3 matches Branch A (1.3 kt), i.e. the printed worksheet chain used 1.3 kt downstream of line 6."
}
```
