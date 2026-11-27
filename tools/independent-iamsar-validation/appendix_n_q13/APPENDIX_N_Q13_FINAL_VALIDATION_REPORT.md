# APPENDIX N Q-13 FINAL VALIDATION REPORT

**Project:** SAR Calculator — Independent IAMSAR Source Validation
**Manual:** IAMSAR Manual Volume II, 2022 Edition
**Source PDF:** `upload/iamsar 2022 vol 2.pdf` · SHA-256
`5dae33ffbe22142e25cbe9d1c861fb7eabff0662ff3d6689a641559416e3bd4b` · 548 pages ·
Adobe PDF Library 16.0.5 producer · validated as Volume II 2022 via page headers
("IAMSAR MANUAL VOLUME II (2022 EDITION)") and Appendix N/Q page numbering.
**Harness:** `tools/independent-iamsar-validation/appendix_n_q13/` — imports **no
production code**. Production values were measured separately by executing
`src/methods/iamsar/*` read-only via bun (`scripts/production_compare*.ts`).
**Run date:** 2026-11 · **Production formula changes:** NONE (awaiting approval).

---

## 1. Value-class separation (mandatory distinction)

This report always distinguishes:

| Class | Meaning | Example (Q-7 leeway speed @31.72 kt) |
|---|---|---|
| 1. IAMSAR printed value | exactly as printed in the manual | **1.13 kt** (Q-7 line 3, p. Q-7/PDF 491) |
| 2. Digitized chart value | read from the figure by vector digitization | **1.2792 ± 0.03 kt** (N-3 Commercial line, p. N-3/PDF 445) |
| 3. Appendix K instruction value | what the worksheet instructions require | line 6a/6b must equal line 3 → **1.13 kt** (K-29, p. K-29/PDF 371) |
| 4. Independent calculated value | arithmetic from printed inputs, no chart | Branch A drift 021.08°T/2.213 kt/41.49 NM (matches Q-3) |
| 5. Production application value | what the app computes today | **1.8034 kt** (leewayN.ts line N3-M3) |
| 6. Statistical reconstruction | simulated under declared assumptions | POC(Model A, seed 42) = **69.5%**; 40-seed mean **71.84%** |

These classes are never silently merged. `iamsarPrintedValue` fields in
`APPENDIX_Q_REGISTRY.json` are byte-for-byte unchanged.

---

## 2. Part A — Source audit results

| Requirement | Result |
|---|---|
| File verified as Vol II 2022 | PASS (headers + Appendix N/Q pagination) |
| Filename / size | `iamsar 2022 vol 2.pdf` / 11,161,997 bytes |
| SHA-256 | `5dae33ff…e3bd4b` (recorded in every artifact) |
| Page map | N-1→443, N-2→444, N-3→445, N-10→459 (printed N-17), Q-1→485, Q-2→486, Q-3→487, Q-6→490, Q-7→491, Q-13→497 — all verified by text extraction |
| Appendix K instructions read | K-27 (WC, p. K-27/PDF 369), K-28 form (p. 370), K-29 (LW instructions, p. 371), K-30 note (p. 372) |
| Chapter references | Ch 4.3.4/4.3.5/4.4/4.6.14/4.6.15 referenced in reports; the only printed quotation used for POD curve selection is the Ch 4.6.14 ideal/normal rule |

Every digitization is from PDF vector paths (PyMuPDF `get_drawings`); **no OCR
was used on any curve**, and no resized screenshot was used as a source.

---

## 3. Part B — Figure N-1 and Q-6 (Wind Current)

* Calibration: 36 vertical gridlines (1 kt, RMS 0.030 pt) + 26 horizontal
  gridlines (0.05 kt, RMS 0.035 pt); **per-tick calibration-error tables**
  stored in `data/N1_digitization.json` (fields `pdf_coordinate`,
  `data_value`, `calibration_error_pt`).
* Curve: 35 vector vertices, 1.00–35.00 kt, essentially linear.
* Latitude divergence: applied per Figure N-1 table + K-27 rule; test N3
  verifies 37°N → +30° right, equatorial → 0°, 37°S → −30° left.
* Q-6 reconstruction: downwind 014°T; set 044°T; drift @31.72 kt =
  **1.1328 ± 0.0184 kt** vs printed 1.13 kt.
* Production: WC drift is an operator *input* to the K-26 engine (production
  does not digitize N-1); production echoes the entered 1.13 kt.

**Status: `PASS_WITHIN_CHART_PRECISION`** (test Q6-1; also `Q6-2..Q6-4` PASS).
The alternative status `Q6_WIND_CURRENT_SPEED_REVIEW` was **not** triggered.

---

## 4. Part C — Figure N-2 / N-3 and Q-7 (Leeway)

### 4.1 Figure selection

F/V Sample = "75-foot eastern-rigged side trawler" (Q-1 §4) — a **power
vessel**. Figure N-2 (liferafts/survival craft/PIWs) is **NOT applicable**
(test N4 records the digitization + label catalogue, 9 curve lines, 22 label
columns; ordering-based catalogue flagged in `data/N2_digitization.json` —
N-2 labels carry no leader arrows). Figure N-3 is the applicable chart.

### 4.2 Figure N-3 digitization (test N5: PASS)

10 distinct dashed lines extracted (wind 6–35 kt) + 6 low-wind stubs; axes:
wind 0–34 kt vertical, leeway 0–3 kt **reversed** horizontal; per-tick
calibration tables included. Label→curve mapping derived from leader-line
start/end coordinates + arrowheads (all coordinates recorded), visually
verified on rendered crops.

Key structural finding: the three **"Commercial fishing vessels (14–30 m)"**
sub-categories share ONE drawn speed line (4.004%/kt + 0.009 kt → 1.2792 kt @
31.72), verified by curve-gap analysis (no other curve exists between the
Sport-fisher and Skiff-flat-bottom lines over wind 17–34 kt).

### 4.3 Object classification mapping (test N6: `OBJECT_CATEGORY_AMBIGUOUS`)

| Field | Value |
|---|---|
| F/V Sample description | 75-foot eastern-rigged side trawler (≈22.86 m) |
| Q-7 description | Medium displacement fishing vessel |
| Candidate category | Commercial fishing vessels (14–30 m) — length compatible |
| Sub-candidates | Trollers/sampans/longliners (±50°)[0.25] · Gill-netters (±35°)[0.1] · Unknown type (±50°)[0.35] |
| Vessel-type compatibility | side trawler ≠ troller/longliner ≠ gill-netter → only "Unknown type" defensible |
| Divergence compatibility | printed ±50° consistent with Trollers/Unknown |
| Error compatibility | printed LWe 0.3 kt matches NO bracket ([0.25]/[0.1]/[0.35]) |
| Planner decision | **Pending** — `OBJECT CATEGORY MAPPING REQUIRED` |

### 4.4 Q-7 discrepancy audit and three branches (tests Q7-1..Q7-8)

| Test | Status |
|---|---|
| Q7-1 category digitization | `OBJECT_CATEGORY_AMBIGUOUS` |
| Q7-2 Line 3 (1.13) vs Line 6 (1.3) | **`WORKSHEET_INSTRUCTION_DISCREPANCY`** (K-29 line 6 = "speed from line 3") |
| Q7-3 directions 324°T/064°T | PASS |
| Q7-4 probable error 0.3 vs brackets | **`OBJECT_CATEGORY_AMBIGUOUS`** (no documented rounding rule) |
| Q7-5 Branch A (printed 1.3 kt) | **`DOWNSTREAM_DRIFT_MATCH`** — 021.08°T/2.213 kt/41.49 NM and 059.88°T/3.154 kt/59.14 NM reproduce printed Q-3 exactly |
| Q7-6 Branch B (K-29 1.13 kt) | **`DOWNSTREAM_DRIFT_MISMATCH`** — 024.93°T/2.125 kt/39.85 NM and 059.64°T/2.985 kt/55.96 NM |
| Q7-7 Branch C (digitized 1.2792 kt) | **`DOWNSTREAM_DRIFT_MISMATCH`** — 021.53°T/2.202 kt/41.28 NM and 059.85°T/3.134 kt/58.75 NM |
| Q7-8 overall + DD 37.5 NM | `SOURCE_DISCREPANCY` (independent DD = 37.51 NM) |

Cross-checks: DVe = 0.59699 → printed 0.60 PASS; E² = 1002.7325 → printed
1002.7 PASS; E = 31.666 (Q-3 prints 31.67, Q-11 prints 31.66 — both preserved);
SR = 1.1842 → printed 1.18 PASS.

### 4.5 Production application comparison (Phase 6)

| Quantity | Independent | Production (`src/methods/iamsar`) | Δ |
|---|---:|---:|---:|
| Q-6 WC set/drift | 044°T / 1.1328 kt (digitized) | 044°T / 1.13 kt (echo of operator input; no N-1 digitization) | input-level only |
| Q-7 CFV leeway @31.72 | **1.2792 kt** (line 4.004%+0.009) | **1.8034 kt** (all three CFV entries on N3-M3 = 6.002%/kt − 0.1004) | **+0.524 kt — material mapping difference** |
| Q-7 Sailing fin keel | 1.2792 kt (shares CFV line via brace) | 1.2725 kt (N3-M4 = 4.001%+0.0034) | ≈ agreement (same drawn line) |
| Q-7 Skiff flat-bottom | 1.1190 kt (line 3.396%+0.042) | 1.2725 kt (N3-M4) | +0.154 kt |
| Q-7 Sport fisher | 1.8130 kt (line 6.000%−0.089) | 2.0973 kt (N3-M2 = 6.904%−0.0926) | +0.284 kt |
| Q-3 Branch A drift | 021.08/2.213/41.49 · 059.88/3.154/59.14 | identical (`computeSurfaceDrift`) | 0 |
| Q-3 Branch B inputs | 024.93/2.125/39.85 · 059.64/2.985/55.96 | identical | 0 |
| DVe / De | 0.59699 / 11.1936 | identical | 0 |
| Q-13 Monte Carlo / rectangle | reconstructed + extracted | **not implemented** in production | n/a |

**Production finding (requires review, not yet actioned):** the production
leeway table `leewayN.ts` maps the three Commercial-fishing-vessel entries to
line N3-M3 (6.0%/kt), whereas the leader-verified vector mapping assigns them
to the 4.004%/kt line; production also merges Sport fisher onto the Sport-boats
line and Skiff-flat-bottom onto the 4.0% line. The production table was built
from a 200-dpi pixel analysis of a coarser line set (4 N-3 lines) — the vector
extraction in this validation resolves 10 lines. Production code was NOT
modified; a mapping correction awaits approval.

---

## 5. Parts D–G — Q-13 geometry, POC, POD, POS

### 5.1 Rectangle audit (tests MC-06: `REVIEW_REQUIRED`)

| Source | Area (NM²) |
|---|---:|
| Plotted polygon (vector quad, extracted) | **7316** |
| Q-13 printed | 7,343 |
| Q-12 rounded dims 107 × 69 | 7,383 |
| Nominal (2R+DD)×2R = 106.9 × 69.4 | 7,418.9 |
| Q-11 total adjusted area | 7,403.5 |

All five values preserved; none reconciled automatically. Datum circles
extracted from the figure reproduce the printed Q-3 drift vectors to <0.8 NM.

### 5.2 Point extraction and POC (tests MC-07/MC-08: PASS; MC-09: `REVIEW_REQUIRED`)

* Exactly **500 + 500 + 500** markers (three fill colours) + 2 datum marks;
  group identity by centroid proximity to datum circles (left/mid/dark grey →
  initial/left-branch/right-branch).
* POC denominator = 1,000 final points only (green initial points excluded).
* Point-centre containment: **707 inside** (left 360, right 347, one right
  dot within 0.05 NM of an edge) → **70.7%** vs printed **70.8%** (708/1000).
  Boundary policy tested separately; marker-overlap counting explicitly not
  used. The 0.1 percentage-point difference is reported, not forced.
* Binomial 95% CI (statistical only): Clopper–Pearson **[67.77%, 73.51%]**,
  normal approx [67.88%, 73.52%] — contains the printed 708/1000.
* Re-examination checklist performed: rectangle boundary (quad path re-extracted),
  marker groups (colour↔datum clusters), marker centres (fill-rect centre),
  axis transformation (tick-mark least squares, residuals ≤0.43/0.75 pt),
  boundary inclusion rule (0.05 NM epsilon, boundary counted separately).

### 5.3 POD from Figure N-10 (tests MC-10/MC-11)

| Curve | POD @ C=0.70 |
|---|---:|
| Ideal | 62.04% |
| **Normal (selected)** | **50.46%** |
| Printed Q-13 | 50.2% |

Selection rationale (documented before comparison): Q-1 conditions —
visibility 5 NM, ceiling 1,500 ft, wind 210°T/35 kt, seas 3–5 ft — are degraded;
Ch 4.6.14 lower curve applies. Difference +0.26% < ±1.5% chart precision →
`PASS_WITHIN_CHART_PRECISION`.

### 5.4 POS (test MC-12: `SOURCE_PRECISION_DISCREPANCY`)

Displayed values: 70.8% × 50.2% = **35.5416%** → rounds to **35.5%**, manual
prints **35.6%**. The underlying unrounded intermediates are not published, so
the difference cannot be resolved from the source; printed values preserved.
Reconstructed POS: Model A 69.50% × 50.46% = 35.07%; Model B 71.50% × 50.46% =
36.08% (statistical, not comparable to printed at 0.1-pt level).

### 5.5 Monte Carlo reconstruction (tests MC-01..MC-15)

* Status: **`STATISTICAL_RECONSTRUCTION`** — original seed/PRNG/algorithm not
  published; no exact-reproduction claim.
* PRNG: `numpy.random.default_rng` (PCG64), numpy 2.1.3, scipy 1.14.1,
  Python 3.12.16, model version 1.1.0 — all recorded in the replication JSON.
* Two independent models: A (independent isotropic, combined E = 31.66595 NM
  used once) and B (paired drift chain, σ_X and σ_De used once each; Y not
  sampled). σ = PE/√(2 ln 2) recorded as a mathematical interpretation, not an
  IAMSAR formula.
* Primary seed 42: A = 695/1000 (69.50%), B = 715/1000 (71.50%); nominal-rect
  sensitivity 70.5%/71.7%.
* 40-seed sensitivity: A mean 71.84% (std 1.47, 95% interval [69.09, 74.70]);
  B mean 71.76% (std 1.26, [69.48, 73.72]). Printed 70.8% lies inside both
  intervals — **no seed tuning** (seed 42 fixed a priori; seeds 1–40 generic).
* Branch B datums as sensitivity scenario only (POC 71.5%); Branch C datums
  equal printed datums within 0.2 NM (covered by primary run).
* 1,500 per-sample records per model (`sample_records`): sample_id, branch,
  initial coordinate, drift displacement (null for Model A finals by
  construction), final coordinate, error components, distribution model, seed,
  inside/outside status.
* Comparison plot: `plots/Q13_comparison_original_vs_reconstruction.png`
  (original extraction vs reconstruction side by side, 7-item legend, distinct
  colours per group).

---

## 6. Test summary (34 tests)

`results/N_Q67_MC_TEST_RESULTS.json` / `.md`:

| Group | Tests | Result |
|---|---|---|
| N1–N7 (Appendix N digitization) | 7 | N1 PASS, N2 `PASS_WITHIN_CHART_PRECISION`, N3 PASS, N4 PASS, N5 PASS, N6 `OBJECT_CATEGORY_AMBIGUOUS`, N7 PASS |
| Q6-1..Q6-4 | 4 | Q6-1 `PASS_WITHIN_CHART_PRECISION`; Q6-2/3/4 PASS |
| Q7-1..Q7-8 | 8 | Q7-2 `WORKSHEET_INSTRUCTION_DISCREPANCY`; Q7-1/Q7-4 `OBJECT_CATEGORY_AMBIGUOUS`; Q7-5 `DOWNSTREAM_DRIFT_MATCH`; Q7-6/Q7-7 `DOWNSTREAM_DRIFT_MISMATCH`; Q7-8 `SOURCE_DISCREPANCY`; Q7-3 PASS |
| MC-01..MC-15 | 15 | MC-01..05 PASS; MC-06 `REVIEW_REQUIRED`; MC-07/08 PASS; MC-09 `REVIEW_REQUIRED`; MC-10/11 PASS; MC-12 `SOURCE_PRECISION_DISCREPANCY`; MC-13 `STATISTICAL_RECONSTRUCTION`; MC-14 PASS; MC-15 `REVIEW_REQUIRED` |

No test uses the generic status `MATCH`.

---

## 7. Unresolved issues (explicit list)

1. **Q-7 line 3 provenance** (`SOURCE_DISCREPANCY`): printed 1.13 kt is not
   reproducible from any applicable N-3 category (CFV line 1.2792 kt; 1.13
   matches the inapplicable Skiff-flat-bottom line and equals Q-6 wind current
   exactly → suspected copy-through). Cannot be resolved from the manual alone.
2. **Q-7 line 6 vs K-29** (`WORKSHEET_INSTRUCTION_DISCREPANCY`): printed 1.3 kt
   conflicts with the instruction; printed Q-3 follows the 1.3 kt branch.
3. **Q-7 LWe 0.3 kt** (`OBJECT_CATEGORY_AMBIGUOUS`): no matching bracket; no
   documented rounding rule.
4. **Category mapping** (`OBJECT_CATEGORY_AMBIGUOUS`): planner confirmation
   pending for "Unknown type" as the F/V Sample sub-category.
5. **Production CFV mapping** (review recommended, not actioned): leewayN.ts
   maps CFV to the 6.0%/kt line (1.8034 kt) vs leader-verified 4.0%/kt line
   (1.2792 kt); production line set (4 lines) is coarser than the extracted
   line set (10 lines).
6. **Q-13 area** (`REVIEW_REQUIRED`): 7316 (plotted) vs 7343 / 7383 / 7418.9 /
   7403.5 — five mutually inconsistent source values preserved.
7. **Q-13 POC** (`REVIEW_REQUIRED`): 707/1000 extracted vs printed 708/1000
   (one boundary dot; binomial CI covers both).
8. **Q-13 POS** (`SOURCE_PRECISION_DISCREPANCY`): 35.5416% → 35.5% vs printed
   35.6%; underlying precision unpublished.
9. **N-2 label catalogue** is ordering-based (no leader arrows in the figure);
   adequate for applicability testing, not for per-label curve assignment.

## 8. Compliance statement

* Printed IAMSAR values: unchanged everywhere (`iamsarPrintedValue` verified
  programmatically after the update).
* Production Datum Worksheet formulas: **unchanged** (git diff touches only
  `tools/independent-iamsar-validation/`); AusSAR profile untouched; no
  unrelated worksheets modified.
* POC denominator: 1,000 final points only; initial green points never counted.
* Seed: fixed a priori (42) + generic sensitivity seeds (1–40); no search for a
  seed reproducing 70.8%/35.6%.
* Every number in this report carries a source page reference (printed + PDF)
  through `APPENDIX_N_DIGITIZATION.json` and `APPENDIX_Q_REGISTRY.json`.

**Next step (per Phase 7):** await approval before any production Datum
Worksheet / leewayN.ts change.

---

# CORRECTIVE VALIDATION ROUND — 2026-11-27 (Phases 1–8)

Second-round corrective audit executed per the corrective validation prompt. Every
original v1 record above is preserved; the findings below supersede the specifics they
reference, never the printed manual values. **No production code was changed.**

## C1. Figure N-3 C3/C4 mapping — RESOLVED (Phase 1)

* Root causes found: (a) dash cross-contamination between the two converging parallel
  lines (old residuals 5.2–8.1 pt; now ≤ 0.60 pt after RANSAC de-contamination);
  (b) a **phantom leader**: old "long leader L34b" concatenated two unrelated strokes of
  PDF path 34 (the Sport-fisher leader and a 3.5 pt vertical connector serving
  "Skiff, V-hull, swamped").
* Resolution: **Commercial Fishing Vessels (all 3 sub-categories) AND Sailing vessels
  fin keel share speed line L02 (= old C3; slope 4.026 %/kt, leeway @31.72 kt = 1.2810 kt)**,
  proven by brace 7 spanning both label blocks + leader dr[21] + arrow-22 apex
  (4.64 pt from L02, margin 17.0 pt). The old `shared_line_labels` C4 entry was an
  identification error (C4/L04 is the Skiff V-hull / bait-box-lightly line).
* Full relational evidence (Label → Brace → Leader → Arrowhead → Curve, all coordinates)
  and the canonical registry of 13 lines: `N3_CURVE_MAPPING_AUDIT.md`.
* All 40 previously unassigned dash segments resolved (0 remain); one genuinely bent
  low-wind stub (L12) kept as `UNASSIGNED_CURVE_SEGMENT_LOW_WIND` with candidates
  documented (junction is the exact L04×L10 crossing).
* Automated validation: V1–V4, V6 OK; V5 WARN (arrow-33 margin 3.3 pt, resolved with
  corroborating evidence, not silently promoted).

## C2. Production leeway audit (`leewayN.ts`) — Phase 2 (read-only)

* 19 N-3 production entries audited against the canonical mapping: **5 consistent,
  14 mis-wired** — while all 9 production line equations themselves match real figure
  lines (parameter identity 9/9). Largest gap: the CFV family on the 6 % line instead of
  the 4 % line (+0.5224 kt @ 31.72 kt, +41 % relative).
* Full table incl. per-wind values: `LEEWAY_PRODUCTION_MAPPING_AUDIT.md`.
* Behavioural findings: low-wind straight-line extrapolation unguarded for the three
  curves that are drawn bent below 6 kt; 34 kt cap conservative and kept.
* N-2 scope: 5 of 10 production line equations matched parametrically; the rest and the
  N-2 entry→line table remain `NOT_VALIDATED`/`REVIEW_REQUIRED` (N-2 has no leader
  extraction in this round).

## C3. Q-13 rectangle — six values reconciled from coordinates (Phase 3)

| ID | Value (NM²) | Class |
|---|---:|---|
| A-1 plotted polygon (drawn 105.74 × 69.19 NM, axis 104.23°T) | 7,316.04 ± 108 (SD; 95 % [7105, 7528]) | digitized |
| A-2 Q-13 printed "Area" | 7,343 | printed |
| A-3 Q-12 rounded dims 107 × 69 | 7,383 | printed-derived |
| A-4 formula (2R+DD)×2R, R = 34.7 | 7,417.7 (DD 37.483 from printed drift vectors); 7,408.2 (DD 37.346 from 0.1′ datums); 7,418.9 (DD 37.5) | calculated |
| A-5 Q-11 Total adjusted area | 7,403.5 | printed |
| A-6 nominal polygon | 7,424.14 (= formula × (37.513/37.5)²; axis scale uses full-precision datum separation) | model-derived |

Printed 7,343 lies inside A-1's digitization interval (+0.25 SD). The drawn rectangle is
genuinely smaller than the Q-12 planning dimensions — an internal difference of the
printed manual, preserved. Containment policy: A-1 only. Details:
`Q13_RECTANGLE_AREA_RECONCILIATION.md`.

## C4. Monte Carlo Model B corrected (Phase 4)

* Legacy Model B omitted the search-facility error Y. Corrected model **B2** implements
  the relative-position model of IAMSAR 4.5.1–4.5.3:
  `relative = initial_error + drift_error − search_reference_error`, with X, De, Y each
  sampled exactly once (Y = independent isotropic CN(0, σ_Y), sign convention declared;
  zero-mean isotropic independence makes the sign immaterial to the distribution).
* σ-consistency: √(σ_X²+σ_De²+σ_Y²) = 26.8946 NM = σ_E (combined-PE conversion) exactly.
* Independence assumptions are labelled MODEL ASSUMPTIONS (not IAMSAR-printed); Model A
  retained as the alternative sensitivity model (`MODEL_ASSUMPTION_SENSITIVITY`).
* POC differences between models are NOT forced to agree (finite-sample Monte Carlo).

## C5. POC boundary classification (Phase 5)

Budget-derived threshold 0.876 NM (axis residuals, stroke widths; the 0.05 NM epsilon is
retired). Result: DEFINITELY_INSIDE 686, BOUNDARY_INDETERMINATE 32, DEFINITELY_OUTSIDE 282
→ strict POC 68.6 %, bounds **[68.6 %, 71.8 %]**; printed 70.8 % inside the interval.
The one-dot claim (707/708) is superseded — the analysis does NOT support exactly one
indeterminate point. Extraction integrity re-verified (500+500+500; datum symbols
excluded; 7+4 identical-coordinate printed dots retained as distinct dots).
`Q13_POC_BOUNDARY_UNCERTAINTY.md`.

## C6. Figure N-10 POD uncertainty budget (Phase 6)

Budget from axis-tick residuals + stroke half-width + interpolation curvature; 4,000-draw
vertex-perturbation MC: Normal POD @ C = 0.70 = **50.46 % ± 0.16 (95 % [50.15, 50.78])**;
Ideal = 62.04 ± 0.18. Printed 50.2 % inside the Normal interval →
`PASS_WITHIN_CHART_PRECISION`. Curve selection per printed IAMSAR 4.6.14 from the Q-1
environment (Normal — degraded conditions), not to match the printed value. The
unbudgeted ±1.5 pct assumption is retired. `N10_POD_UNCERTAINTY_BUDGET.md`.

## C7. 100-seed sensitivity with per-seed records (Phase 7)

* 100 predeclared seeds (1–100) + primary seed 42, Models A and B2, one CSV row per seed
  (`Q13_SEED_SENSITIVITY.csv`, 200 rows: seed, model version, PRNG, left/right/total
  inside, POC, POD, POS, rectangle version, distribution model, source branch).
* Model A: seed-42 POC 69.5 %; across-seed mean 71.756 %, SD 1.358, [69.147, 74.457].
* Model B2: seed-42 POC 72.9 %; across-seed mean 71.912 %, SD 1.609, [69.243, 75.062].
* Printed 70.8 % lies inside both across-seed intervals — **no seed tuning** (seeds were
  declared before execution).
* Three statistics kept strictly separate: within-run binomial (Clopper–Pearson), across-
  seed variability (range), CI of the across-seed mean (Student-t, df 99): A [71.487,
  72.025], B2 [71.593, 72.231].
* Repeatability: same seed twice → identical outputs (PCG64, versioned environment).

## C8. Regression and production control (Phase 8)

* Master battery re-run end-to-end: 34 checks complete; statuses unchanged in kind
  (PASS / explicit discrepancy / REVIEW_REQUIRED as listed in §6); no regression.
* Production tree untouched by this round (`git diff` limited to
  `tools/independent-iamsar-validation/`). `PROPOSED_LEEWAY_MAPPING_PATCH.md` lists the
  14 proposed entry→lineId corrections, the two guards, the F/V Sample impact table
  (datum shifts −7.97 NM left / −9.66 NM right; divergence 51.37→36.54 NM) and the
  approval checklist. F/V Sample remains `OBJECT_CATEGORY_AMBIGUOUS` pending planner
  confirmation; the Q-7 line 3 vs line 6 discrepancy stays open
  (`WORKSHEET_INSTRUCTION_DISCREPANCY`, branches A/B/C preserved).

## C9. Corrective-round status table (prompt §16.2 vocabulary)

| Item | Status |
|---|---|
| N-3 C3/C4 mapping + label/leader/brace chain | `PASS_WITHIN_CHART_PRECISION` |
| N-3 canonical registry & unassigned segments | `PASS` |
| Production leeway mapping audit | `REVIEW_REQUIRED` (14 mis-wirings documented) |
| Proposed leeway patch | `REVIEW_REQUIRED` (not applied) |
| Q-13 six-area reconciliation | `SOURCE_DISCREPANCY` preserved (A-1 vs A-2 within digitization interval) |
| Model B correction (Y relative reference) | `PASS` (σ-consistency exact; assumptions documented) |
| POC boundary classification | `DIGITIZATION_UNCERTAINTY` ([68.6, 71.8] %, printed 70.8 inside) |
| N-10 POD budget | `PASS_WITHIN_CHART_PRECISION` |
| 100-seed sensitivity | `STATISTICAL_RECONSTRUCTION` (no tuning) |
| POS 35.5 vs printed 35.6 | `SOURCE_PRECISION_DISCREPANCY` (unchanged, open) |
| Q-7 line 3 vs line 6 | `WORKSHEET_INSTRUCTION_DISCREPANCY` (unchanged, open) |
| F/V Sample sub-category | `OBJECT_CATEGORY_AMBIGUOUS` (planner decision pending) |
