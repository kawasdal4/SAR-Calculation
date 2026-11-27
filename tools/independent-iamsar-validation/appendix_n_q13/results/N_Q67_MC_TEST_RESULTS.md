# Test battery: N1-N7, Q6-1..Q6-4, Q7-1..Q7-8, MC-01..MC-15

## N1 - Figure N-1 axis calibration reproducible
Status: **PASS**

```json
{
 "x_rms_pt": 0.030110573668511213,
 "y_rms_pt": 0.035388685973794604,
 "max_tick_error_pt": 0.0763,
 "n_ticks": 63
}
```

## N2 - Figure N-1 wind-current curve (multiple wind speeds incl. 31.72 kt)
Status: **PASS_WITHIN_CHART_PRECISION**

```json
{
 "readings_kt": {
  "5": 0.1785,
  "10": 0.3574,
  "15": 0.5358,
  "20": 0.7144,
  "25": 0.8928,
  "31.72": 1.1327,
  "34": 1.2143
 },
 "monotonic": true,
 "at_31.72_printed_1.13": 1.1327,
 "uncertainty_kt": 0.0184
}
```

## N3 - Latitude-dependent divergence (N of 10N / 10N-10S / S of 10S)
Status: **PASS**

```json
{
 "cases": {
  "37N (F/V Sample)": {
   "latitude": 37,
   "expected_set_T": 44.0,
   "computed_set_T": 44.0
  },
  "5N (equatorial)": {
   "latitude": 5,
   "expected_set_T": 14.0,
   "computed_set_T": 14.0
  },
  "37S (south)": {
   "latitude": -37,
   "expected_set_T": 344.0,
   "computed_set_T": 344.0
  }
 },
 "rule": "K-27 line 5: add in northern hemisphere, subtract in southern, 0 in zone"
}
```

## N4 - Figure N-2 liferaft/PIW categories digitized
Status: **PASS**

```json
{
 "n_curve_lines": 9,
 "label_catalogue_entries": 22,
 "applicability_to_FV_Sample": "NOT APPLICABLE - power vessel; Figure N-3 is the applicable chart (Appendix K K-29 line 3).",
 "note": "labels lack leader arrows; catalogue is ordering-based (documented)"
}
```

## N5 - Figure N-3 power/sailing/person-powered categories
Status: **PASS**

```json
{
 "n_full_curves": 10,
 "slopes_pct_desc": [
  2.999,
  3.396,
  4.004,
  3.012,
  6.905,
  7.9,
  1.699,
  2.301,
  1.5,
  6.0
 ],
 "commercial_line": {
  "id": "C3",
  "n_dashes": 30,
  "residual_max_pt": 0.826,
  "wind_range_kt": [
   -0.02,
   35.0
  ],
  "leeway_range_kt": [
   0.008,
   1.411
  ],
  "slope_kt_per_kt": 0.04004,
  "slope_pct": 4.004,
  "intercept_kt": 0.0092,
  "leeway_at_31.72_kt": 1.2792,
  "label_via_leader": "BRACE spans 'Commercial fishing vessels (14-30 m): Trollers/sampans/longliners (+/-50)[0.25]; Gill-netters (+/-35)[0.1]; Unknown type (+/-50)[0.35]' AND 'Sailing vessels with fin keel, shoal draft (+/-50) [0.25]' - both label groups share this single leader"
 }
}
```

## N6 - F/V Sample category mapping is justified, not auto-matched
Status: **OBJECT_CATEGORY_AMBIGUOUS**

```json
{
 "selected": "Commercial fishing vessels (14-30 m) - 'Unknown type' as the only non-type-specific sub-category; side trawler is not listed as troller/sampan/longliner or gill-netter",
 "confidence": "LOW - mapping is ambiguous",
 "alternatives_rejected": [
  "Trollers/sampans/longliners (rejected: vessel is a trawler)",
  "Gill-netters (rejected: vessel is not a gill-netter)"
 ],
 "planner_decision": "PENDING - planner sign-off required before operational use",
 "note": "no curve was selected by matching printed Q-7 value 1.13 kt"
}
```

## N7 - Interpolation between ticks + out-of-range handling
Status: **PASS**

```json
{
 "interpolated_at_15.5_kt": 0.5536653583208396,
 "out_of_range_36kt": "None (no extrapolation; eval() raises by design)",
 "read_vs_interpolated": "bracketing digitized vertices stored in N1_digitization.json; graph-read value = linear interpolation on the same curve"
}
```

## Q6-1 - Recalculate wind current from N-1
Status: **PASS_WITHIN_CHART_PRECISION**

```json
{
 "graph_read_kt": 1.1328,
 "printed_kt": 1.13,
 "difference_kt": 0.0028,
 "uncertainty_kt": 0.0184
}
```

## Q6-2 - Verify downwind direction
Status: **PASS**

```json
{
 "computed_T": 14.0,
 "printed_T": 14
}
```

## Q6-3 - Verify latitude divergence
Status: **PASS**

```json
{
 "applied_deg": 30,
 "printed_deg": "+30",
 "latitude_basis": "37 N -> north of 10 N -> 30 deg right"
}
```

## Q6-4 - Verify wind current set
Status: **PASS**

```json
{
 "computed_T": 44.0,
 "printed_T": 44
}
```

## Q7-1 - Digitize leeway category from N-3
Status: **OBJECT_CATEGORY_AMBIGUOUS**

```json
{
 "commercial_group_line_kt_at_31.72": 1.2792,
 "uncertainty_kt": 0.0303,
 "mapping_status": "OBJECT CATEGORY MAPPING REQUIRED (planner confirmation pending)"
}
```

## Q7-2 - Compare Line 3 vs Line 6 printed speeds
Status: **WORKSHEET_INSTRUCTION_DISCREPANCY**

```json
{
 "printed_line3_kt": 1.13,
 "printed_line6a_speed_kt": 1.3,
 "appendix_K_instruction": "K-29 line 6a: 'Enter the direction from line 5.a and the speed from line 3'; line 6b likewise.",
 "review_status": "SOURCE_DISCREPANCY",
 "resolution": "not reconcilable from source; both branches computed; printed Q-3 matches Branch A (1.3 kt), i.e. the printed worksheet chain used 1.3 kt downstream of line 6."
}
```

## Q7-3 - Left/right leeway directions
Status: **PASS**

```json
{
 "computed": {
  "left_T": 324,
  "right_T": 64
 },
 "printed": {
  "left_T": 324.0,
  "right_T": 64.0
 }
}
```

## Q7-4 - Probable leeway error vs Figure N-3 brackets
Status: **OBJECT_CATEGORY_AMBIGUOUS**

```json
{
 "printed_kt": 0.3,
 "brackets_kt": [
  0.25,
  0.1,
  0.35
 ],
 "finding": "0.3 kt matches no bracket value printed on Figure N-3 for the applicable group ([0.25] Trollers, [0.1] Gill-netters, [0.35] Unknown type); no documented rounding rule justifies 0.25/0.35 -> 0.3.",
 "rounding_rule": "none documented"
}
```

## Q7-5 - Branch A vector drift (printed 1.3 kt)
Status: **DOWNSTREAM_DRIFT_MATCH**

```json
{
 "left": {
  "drift_bearing_T": 21.08,
  "drift_speed_kt": 2.2128,
  "drift_distance_NM": 41.49,
  "printed_Q3": {
   "bearing_T": 21,
   "speed_kt": 2.21,
   "distance_NM": 41.49
  },
  "delta_bearing_deg": 0.08,
  "delta_speed_kt": 0.0028,
  "delta_distance_NM": 0.0,
  "matches_Q3": true
 },
 "right": {
  "drift_bearing_T": 59.88,
  "drift_speed_kt": 3.1543,
  "drift_distance_NM": 59.14,
  "printed_Q3": {
   "bearing_T": 60,
   "speed_kt": 3.15,
   "distance_NM": 59.14
  },
  "delta_bearing_deg": -0.12,
  "delta_speed_kt": 0.0043,
  "delta_distance_NM": 0.0,
  "matches_Q3": true
 }
}
```

## Q7-6 - Branch B vector drift (Appendix K 1.13 kt)
Status: **DOWNSTREAM_DRIFT_MISMATCH**

```json
{
 "left": {
  "drift_bearing_T": 24.93,
  "drift_speed_kt": 2.1252,
  "drift_distance_NM": 39.85,
  "printed_Q3": {
   "bearing_T": 21,
   "speed_kt": 2.21,
   "distance_NM": 41.49
  },
  "delta_bearing_deg": 3.93,
  "delta_speed_kt": -0.0848,
  "delta_distance_NM": -1.64,
  "matches_Q3": false
 },
 "right": {
  "drift_bearing_T": 59.64,
  "drift_speed_kt": 2.9848,
  "drift_distance_NM": 55.96,
  "printed_Q3": {
   "bearing_T": 60,
   "speed_kt": 3.15,
   "distance_NM": 59.14
  },
  "delta_bearing_deg": -0.36,
  "delta_speed_kt": -0.1652,
  "delta_distance_NM": -3.18,
  "matches_Q3": false
 },
 "note": "does not reproduce printed Q-3 -> instruction vs worksheet conflict confirmed"
}
```

## Q7-7 - Branch C vector drift (digitized N-3)
Status: **DOWNSTREAM_DRIFT_MISMATCH**

```json
{
 "left": {
  "drift_bearing_T": 21.53,
  "drift_speed_kt": 2.2016,
  "drift_distance_NM": 41.28,
  "printed_Q3": {
   "bearing_T": 21,
   "speed_kt": 2.21,
   "distance_NM": 41.49
  },
  "delta_bearing_deg": 0.53,
  "delta_speed_kt": -0.0084,
  "delta_distance_NM": -0.21,
  "matches_Q3": false
 },
 "right": {
  "drift_bearing_T": 59.85,
  "drift_speed_kt": 3.1335,
  "drift_distance_NM": 58.75,
  "printed_Q3": {
   "bearing_T": 60,
   "speed_kt": 3.15,
   "distance_NM": 59.14
  },
  "delta_bearing_deg": -0.15,
  "delta_speed_kt": -0.0165,
  "delta_distance_NM": -0.39,
  "matches_Q3": false
 },
 "note": "closest to Branch A; small residuals beyond print rounding"
}
```

## Q7-8 - All branches vs printed Q-3 + divergence distance
Status: **SOURCE_DISCREPANCY**

```json
{
 "divergence_distance_independent_NM": 37.51,
 "printed_NM": 37.5,
 "branchA_matches": true,
 "branchB_matches": false,
 "branchC_matches": false,
 "conclusion": {
  "branch_matching_Q3": "A",
  "note": "Branch A reproduces printed Q-3 drift bearings/speeds/distances within rounding; Branch B (Appendix K instruction) does NOT match the printed Q-3 values; Branch C (digitized N-3 commercial line) is closest in speed to Branch A but still differs from printed Q-3 by ~0.07-0.08 kt.",
  "source_values_unchanged": true
 }
}
```

## MC-01 - Source transcription Q-1..Q-12
Status: **PASS**

```json
{
 "inputs": {
  "IP": "37-10N 065-45W (252145Z JAN 00)",
  "left_datum": "37-48.7N 065-26.3W",
  "right_datum": "37-39.6N 064-40.5W",
  "drift_interval_h": 18.75,
  "left_drift_printed": "021T / 2.21 kt / 41.49 NM",
  "right_drift_printed": "060T / 3.15 kt / 59.14 NM",
  "X_NM": 29.6,
  "De_NM": 11.25,
  "Y_NM": 0.1,
  "E2_NM2": 1002.7325,
  "E_NM": 31.66595,
  "sigma_X_NM": 25.1399,
  "sigma_De_NM": 9.5549,
  "sigma_E_NM": 26.8946
 },
 "note": "printed E 31.67 (Q-3) / 31.66 (Q-11) preserved; full-precision E = 31.66595 used"
}
```

## MC-02 - Generate 500 initial samples
Status: **PASS**

```json
{
 "A": {
  "initial": 500,
  "left": 500,
  "right": 500
 },
 "B": {
  "initial": 500,
  "left": 500,
  "right": 500
 }
}
```

## MC-03 - Generate 500 left-branch final samples
Status: **PASS**

```json
{
 "A": {
  "initial": 500,
  "left": 500,
  "right": 500
 },
 "B": {
  "initial": 500,
  "left": 500,
  "right": 500
 }
}
```

## MC-04 - Generate 500 right-branch final samples
Status: **PASS**

```json
{
 "A": {
  "initial": 500,
  "left": 500,
  "right": 500
 },
 "B": {
  "initial": 500,
  "left": 500,
  "right": 500
 }
}
```

## MC-05 - Distribution properties (Rayleigh 1-sigma fraction, no duplicates)
Status: **PASS**

```json
{
 "initial_frac_within_1sigma": 0.406,
 "expected": 0.3935,
 "unique_initial_samples": true,
 "std_nm": [
  24.91,
  24.8
 ],
 "sigma_X_NM": 25.1399
}
```

## MC-06 - Rectangle geometry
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
 "nominal_area_NM2": 7424.1,
 "audit": {
  "plotted_polygon": 7316.04,
  "printed_Q13": 7343,
  "Q12_rounded_dims_107x69": 7383,
  "nominal_2R+DD_x_2R": 7418.9,
  "Q11_At": 7403.5,
  "finding": "four mutually different printed/derived area values; all preserved, none overwritten; plotted polygon used for containment tests"
 }
}
```

## MC-07 - Extract Q-13 vector points (500+500+500)
Status: **PASS**

```json
{
 "groups": {
  "left_drift_group": "final_A",
  "right_drift_group": "final_B",
  "colour_left": [
   0.4271915853023529,
   0.43282216787338257,
   0.4422979950904846
  ],
  "colour_right": [
   0.26208895444869995,
   0.26056304574012756,
   0.2673228085041046
  ],
  "note": "groups identified by centroid proximity to the plotted datum circles"
 },
 "cloud_statistics": {
  "initial": {
   "n": 500,
   "centroid_nm": [
    0.62,
    -1.19
   ],
   "std_nm": [
    25.9,
    25.95
   ],
   "min": [
    -92.06,
    -96.01
   ],
   "max": [
    79.68,
    75.67
   ]
  },
  "final_A": {
   "n": 500,
   "centroid_nm": [
    15.3,
    37.68
   ],
   "std_nm": [
    27.57,
    27.58
   ],
   "min": [
    -83.34,
    -56.97
   ],
   "max": [
    109.44,
    123.05
   ]
  },
  "final_B": {
   "n": 500,
   "centroid_nm": [
    51.64,
    28.27
   ],
   "std_nm": [
    27.67,
    27.97
   ],
   "min": [
    -49.28,
    -71.13
   ],
   "max": [
    148.32,
    112.85
   ]
  }
 },
 "datum_evidence": {
  "datum_circle_centers_NM": [
   [
    50.48,
    29.61
   ],
   [
    15.09,
    38.82
   ]
  ],
  "datum_dot_marks_NM": [
   [
    13.73,
    36.74
   ],
   [
    48.39,
    27.83
   ]
  ],
  "ip_marker_NM": [
   0.9,
   -0.34
  ],
  "expected_from_Q3_left_drift_021T_41.49NM": [
   14.87,
   38.73
  ],
  "expected_from_Q3_right_drift_060T_59.14NM": [
   51.22,
   29.57
  ]
 }
}
```

## MC-08 - Point-in-polygon count (denominator 1000, final only)
Status: **PASS**

```json
{
 "inside": 707,
 "boundary": [
  {
   "group": "final_B",
   "x": 91.38,
   "y": 50.339
  }
 ],
 "green_initial_excluded": true
}
```

## MC-09 - POC with binomial 95% CI
Status: **REVIEW_REQUIRED**

```json
{
 "extraction_POC_pct": 70.7,
 "printed_pct": 70.8,
 "difference_percentage_points": -0.1,
 "binomial_CI_95": {
  "k": 707,
  "n": 1000,
  "poc_pct": 70.7,
  "clopper_pearson_95_pct": [
   67.77,
   73.51
  ],
  "normal_approx_95_pct": [
   67.88,
   73.52
  ],
  "note": "statistical sampling confidence only - distinct from digitization uncertainty of the plotted rectangle/axes"
 },
 "note": "printed 70.8% (708/1000) lies inside the extraction CI; one-dot ambiguity documented, not forced"
}
```

## MC-10 - Digitize Figure N-10 (both curves)
Status: **PASS**

```json
{
 "ideal_vertices": 37,
 "normal_vertices": 47,
 "calibration": "coverage factor / POD (%)"
}
```

## MC-11 - Calculate POD at C=0.70
Status: **PASS**

```json
{
 "digitized_normal_pct": 50.46,
 "digitized_ideal_pct": 62.04,
 "printed_pct": 50.2,
 "selected_curve": "normal",
 "rationale": "F/V Sample on-scene conditions (visibility 5 NM, ceiling 1500 ft, winds 210T/35 kt, seas 3-5 ft, fixed-wing aircraft) are degraded relative to ideal (ideal typically: visibility >=10 NM, ceiling >=3000 ft, calm seas). The NORMAL conditions curve is therefore the applicable curve; the IDEAL curve value is reported for comparison only."
}
```

## MC-12 - Calculate POS = POC x POD
Status: **SOURCE_PRECISION_DISCREPANCY**

```json
{
 "printed_displayed": {
  "POC_pct": 70.8,
  "POD_pct": 50.2,
  "POS_product_pct": 35.5416,
  "note": "70.8 x 50.2 = 35.5416% -> ordinary rounding gives 35.5%, printed POS is 35.6%"
 },
 "reconstructed_model_A": {
  "POC_pct": 69.5,
  "POD_pct": 50.46,
  "POS_pct": 35.07
 },
 "reconstructed_model_B": {
  "POC_pct": 71.5,
  "POD_pct": 50.46,
  "POS_pct": 36.079
 },
 "printed_POS_pct": 35.6
}
```

## MC-13 - Multi-seed sensitivity (40 seeds, no tuning)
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

## MC-14 - Repeatability with fixed seed
Status: **PASS**

```json
{
 "prng": {
  "model_version": "1.1.0",
  "prng": "numpy.random.default_rng (PCG64)",
  "numpy_version": "2.1.3",
  "scipy_version": "1.14.1",
  "python_version": "3.12.16",
  "platform": "Linux-5.10.134-013.15.kangaroo.al8.x86_64-x86_64-with-glibc2.41",
  "reproducibility": "same seed + same model version + same library versions => identical output"
 },
 "primary_seed": 42,
 "note": "PCG64 + fixed seed + pinned library versions => identical output"
}
```

## MC-15 - Comparison with source graph
Status: **REVIEW_REQUIRED**

```json
{
 "original_extraction_poc": 70.7,
 "model_A_poc": 69.5,
 "model_B_poc": 71.5,
 "printed_poc": 70.8,
 "comparison_plot": "plots/Q13_comparison_original_vs_reconstruction.png",
 "branch_sensitivity": {
  "note": "primary reconstruction uses printed Q-3 datums (Branch A downstream). Branch B (Appendix K instruction) datums are recomputed from their own drift vectors and reported as a sensitivity scenario only - not mixed into the primary result. Branch C datums equal the printed datums to within 0.2 NM (see Q6_Q7_BRANCH_RESULTS.json) and are therefore covered by the primary run.",
  "scenarios": {
   "A_printed_1.3kt": {
    "leeway_speed_kt": 1.3,
    "left_datum_NM": [
     14.921,
     38.714
    ],
    "right_datum_NM": [
     51.157,
     29.68
    ],
    "inside_total_seed42": 697,
    "poc_pct": 69.7
   },
   "B_instruction_1.13kt": {
    "leeway_speed_kt": 1.13,
    "left_datum_NM": [
     16.795,
     36.135
    ],
    "right_datum_NM": [
     48.292,
     28.282
    ],
    "inside_total_seed42": 715,
    "poc_pct": 71.5
   }
  }
 }
}
```
