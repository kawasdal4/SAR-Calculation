# Appendix N Digitization Report — Q-6 / Q-7 Independent Validation

**IAMSAR Manual Volume II, 2022 Edition — Figures N-1, N-2 (selection note), N-3, N-10 and the Q-13 plot**
Independent validation harness: `tools/independent-iamsar-validation/appendix_n_q13/` (imports no production code)

---

## 1. Scope and source

| Item | Printed page | Physical PDF page |
|---|---|---:|
| Figure N-1 — local wind current graph and table | N-1 | 443 |
| Figure N-2 — leeway of liferafts / survival craft / PIWs | N-2 | 444 |
| Figure N-3 — leeway rates (power, sailing, person-powered craft) | N-3 | 445 |
| Figure N-10 — POD graph | N-17 | 459 |
| Wind current worksheet Q-6 | Q-6 | 490 |
| Leeway worksheet Q-7 | Q-7 | 491 |
| Monte Carlo result Q-13 | Q-13 | 497 |

Source: `upload/iamsar 2022 vol 2.pdf`, SHA-256
`5dae33ffbe22142e25cbe9d1c861fb7eabff0662ff3d6689a641559416e3bd4b`.
Every page reference in this report carries both page numbers.

Method: vector path extraction (PyMuPDF `get_drawings`) — **no OCR on curves**;
axis calibration from drawn tick marks / gridlines (least squares) cross-checked
against tick-label centres; per-figure uncertainty budgets; rendering used only
for visual cross-checks of label/leader geometry.

---

## 2. Figure N-1 (local wind current) — Q-6 validation

### 2.1 Calibration

| Axis | Method | RMS residual | Cross-check (labels) |
|---|---|---:|---|
| X — wind speed 0…35 kt (36 gridlines, 1 kt) | least squares | 0.030 pt | max residual 0.514 pt |
| Y — wind current 0.05…1.30 kt (26 gridlines, 0.05 kt) | least squares | 0.035 pt | max residual 0.573 pt |

### 2.2 Digitized curve

35 vector vertices, wind range 1.00–35.00 kt, essentially linear
(end-to-end line residuals < 6 milli-kt; plot: `plots/N1_calibration.png`).
Full vertex list in `data/N1_digitization.json`.

### 2.3 Q-6 reconstruction (F/V Sample)

| Quantity | Printed | Independent | Status |
|---|---:|---:|---|
| Downwind direction (ASW 194°T − 180) | 014°T | 014°T | PASS |
| Divergence (37°N → north of 10°N) | +30° | +30° (N-1 table) | PASS |
| Wind current set | 044°T | 044°T | PASS |
| Wind current drift @ ASW 31.72 kt | **1.13 kt** | **1.1328 ± 0.0184 kt** | PASS |
| Probable wind current error (WCe) | 0.3 kt | 0.3 kt (K-27 line 7 default) | PASS |

Uncertainty budget (kt): axis-calibration RMS 0.0001, gridline/label bias 0.0041,
curve line width (±0.5 pt) 0.0012, vertex interpolation half-step 0.0175 →
combined **±0.0184 kt**. Difference vs printed: **+0.0028 kt** — the printed
1.13 kt is confirmed by independent digitization. Status **PASS**.

Divergence latitude rule applied (Appendix K K-27 line 5): northern hemisphere
adds divergence to the downwind direction; equatorial zone 0°; southern
hemisphere subtracts. The same divergence is **not** applied at all latitudes.

---

## 3. Figure N-2 / N-3 selection for F/V Sample

**Figure N-2 is NOT applicable** to the F/V Sample: it covers liferafts,
survival craft and persons in the water. The search object is a 75-foot
(22.86 m) eastern-rigged **side trawler** — a power vessel — so Figure N-3 is
the applicable chart (Appendix K K-29, line 3/4/7).

### 3.1 Figure N-3 layout (as printed)

Orientation differs from N-1: wind speed on the **vertical** axis (0–34 kt,
ticks every 2 kt) and leeway speed on the **horizontal, reversed** axis
(0 kt at right, 3 kt at left, ticks every 0.5 kt). Category curves are straight
dashed lines converging at the bottom-right origin; labels connect to curve
tops via brace + leader + arrowhead. Coordinates of every leader/arrow used for
the mapping are recorded in `data/N3_digitization.json`.

### 3.2 Extracted lines (10 full curves + 6 low-wind stubs)

| Curve | Slope | Intercept | Leeway @ 31.72 kt | Label (leader-derived) |
|---|---:|---:|---:|---|
| C6 | 7.900% | −0.170 kt | 2.336 kt | Raft (2 tubes, frame) with sail (±35°) [0.15] |
| C5 | 6.905% | −0.083 kt | 2.108 kt | Sport boats 4.5–8.5 m (±20°) [0.1] |
| C10 | 6.000% | −0.090 kt | 1.813 kt | Sport fisher (±20°) [0.1] **and** Raft no sail (±15°) [0.1] |
| C3 | **4.004%** | **+0.009 kt** | **1.279 kt** | **Commercial fishing vessels (14–30 m): Trollers / Gill-netters / Unknown type** **and** Sailing vessels fin keel, shoal draft (±50°) [0.25] |
| C2 | 3.396% | +0.042 kt | 1.119 kt | Skiff, flat-bottom (<6 m) (±20°) [0.1] |
| C4 | 3.012% | +0.078 kt | 1.033 kt | Skiff, V-hull (<6 m) (±15°) [0.1] |
| C1 | 2.999% | 0.000 kt | 0.952 kt | Coastal fishing vessel 12.5 m, western Pacific (±50°) [0.1] |
| C8 | 2.301% | +0.100 kt | 0.830 kt | Windsurfer (±10°) [0.1] |
| C9 | 1.500% | +0.170 kt | 0.646 kt | Bait/wharf box full 365 kg (±35°) [0.1]/[0.15] |
| C7 | 1.699% | 0.000 kt | 0.539 kt | Skiff, V-hull, swamped (±15°) [0.1] |

Key structural finding (visually verified on rendered crops, and by absence of
any other curve between C10 and C2 over wind 17–34 kt): **the three
"Commercial fishing vessels (14–30 m)" sub-categories share ONE drawn speed
line (C3)**; they differ only in divergence angle (±50° / ±35° / ±50°) and
bracket error ([0.25] / [0.1] / [0.35]).

### 3.3 Category mapping (planner decision required)

| Field | Value |
|---|---|
| Source description | 75-ft (22.86 m) eastern-rigged side trawler (Q-1 §4) |
| Worksheet label (Q-2/Q-7) | "Medium displacement fishing vessel" |
| Candidate group | Commercial fishing vessels (14–30 m) — length fits |
| Sub-candidates | Trollers/sampans/longliners (±50°)[0.25] · Gill-netters (±35°)[0.1] · Unknown type (±50°)[0.35] |
| Selected | **"Unknown type"** — the only category that does not assert a gear type the vessel does not have (a side trawler is neither a troller/sampan/longliner nor a gill-netter) |
| Alternatives | Trollers (rejected: wrong gear), Gill-netters (rejected: wrong gear) |
| Confidence | **LOW — mapping ambiguous** |
| Status | **OBJECT CATEGORY MAPPING REQUIRED** — planner confirmation pending |

### 3.4 Q-7 validation findings

| Q-7 line | Printed | Independent (digitized / instruction) | Status |
|---|---:|---|---|
| Line 3 — leeway speed | 1.13 kt | **1.279 kt** from the applicable Commercial-group line (±0.03) | **SOURCE_DISCREPANCY** |
| Line 4 — divergence | ±50° | consistent with Trollers / Unknown type (±50°) | PASS |
| Lines 5a/5b — directions | 324°T / 064°T | 014 − 50 + 360 = 324; 014 + 50 = 064 | PASS |
| Line 6a/6b — speeds | 1.3 kt | **conflicts with K-29 line 6 instruction** ("speed from line 3" = 1.13 kt) | **SOURCE_DISCREPANCY** |
| Line 7 — LWe | 0.3 kt | matches **no** bracket on the applicable group ([0.25]/[0.1]/[0.35]); no documented rounding rule | **SOURCE_DISCREPANCY** |

The digitized 1.119 kt value that **does** match printed 1.13 belongs to the
"Skiff, flat-bottom (<6 m)" line — inapplicable to a 22.86 m trawler. Note also
that Q-6 wind current speed is exactly 1.13 kt, so a worksheet copy-through is
the most probable origin of Q-7 line 3. Printed values are preserved unchanged;
no chart value was tuned to reproduce them.

### 3.5 Three-branch recalculation vs Q-3 (TWC 057°T / 1.86 kt, drift 18.75 h)

| Branch | Speed used | Left drift | Right drift | Matches printed Q-3? |
|---|---:|---|---|---|
| **A — printed Q-7 downstream (1.3 kt)** | 1.3 | 021.08°T / 2.213 kt / 41.49 NM | 059.88°T / 3.154 kt / 59.14 NM | **YES** (021/2.21/41.49 · 060/3.15/59.14) |
| **B — Appendix K instruction (1.13 kt)** | 1.13 | 024.93°T / 2.125 kt / 39.85 NM | 059.64°T / 2.985 kt / 55.96 NM | no |
| **C — digitized N-3 Commercial line (1.279 kt)** | 1.2792 | 021.53°T / 2.202 kt / 41.28 NM | 059.85°T / 3.134 kt / 58.75 NM | no (≈0.2 NM off) |

Only Branch A reproduces the printed Q-3 chain, i.e. the manual's own arithmetic
used 1.3 kt downstream of line 6 while its own Appendix K instruction requires
1.13 kt. This is recorded as a source discrepancy; nothing was overwritten.
Cross-checks: DVe = √(0.3² + 0.42² + 0.3²) = 0.59699 → printed 0.60 PASS;
E² = 29.6² + 11.25² + 0.1² = 1002.7325 → printed 1002.7 PASS; E = 31.666 →
printed 31.67 (Q-3) / 31.66 (Q-11, one-count difference recorded); SR = 1.1842 →
printed 1.18 PASS.

---

## 4. Figure N-10 (POD graph) — supporting Q-13 POD

Calibration: x = coverage factor (21 labels, RMS 0.317 pt), y = POD % (11 labels,
RMS 0.185 pt). Both curves digitized as dashed vector polylines
(`plots/N10_pod.png`).

| Curve | POD @ C = 0.70 | Note |
|---|---:|---|
| Ideal search conditions | 62.04% | upper curve |
| **Normal search conditions** | **50.46%** | **selected** — Ch 4.6.14 lower curve |
| Printed (Q-13) | 50.2% | — |

Curve selection rationale: F/V Sample on-scene conditions (visibility 5 NM,
ceiling 1500 ft, wind 210°T/35 kt, seas 3–5 ft, fixed-wing aircraft) are
degraded relative to ideal; Chapter 4.6.14 directs use of the lower (normal)
curve in normal conditions. Difference vs printed: **+0.26%**, inside the
±1.5% chart-reading precision → **PASS**. The curve choice was made from the
environment, not from the printed 50.2%.

---

## 5. Q-13 plotted-figure vector extraction (evidence for the MC report)

* Axis calibration from tick marks: x = NM east of IP (−100…150, RMS 0.285 pt),
  y = NM north of IP (−80…120, RMS 0.377 pt).
* Markers: exactly **500 + 500 + 500** dot markers (three fill colours) plus
  2 datum position marks and datum circles whose centres reproduce the printed
  Q-3 drift vectors (left 41.49 NM @ 021°T → (14.87, 38.74); right 59.14 NM @
  060°T → (51.22, 29.58)).
* Search rectangle (plotted quad): area **7316 NM²** — differs from printed
  Q-13 area 7,343 NM², from Q-12 rounded dimensions 107 × 69 = 7383 NM², from
  nominal (2R+DD)×2R = 7418.9 NM², and from Q-11 At = 7403.5 NM². All values
  preserved; the discrepancy is registered.
* Point-centre containment of the 1,000 final dots: **707 inside** (left group
  360 + right group 347, one right-branch dot within 0.05 NM of an edge), 1 dot within 0.05 NM of an edge → **70.7%** vs
  printed **70.8%** (708/1000). The one-dot difference cannot be resolved from
  the published figure alone; it is registered as a source-figure/interpretation
  discrepancy requiring review. The preliminary 707/1000 result is therefore
  confirmed and NOT forced to 708.

---

## 6. Uncertainty and limitations

* Digitization uncertainty: N-1 ±0.018 kt; N-3 ±0.03 kt; N-10 ±1.5% POD
  (chart-reading precision). All budgets are in `data/*.json`.
* N-3 label→curve mapping rests on leader/arrowhead geometry plus visual
  verification; the "Raft no sail" vs "Skiff, V-hull, swamped" pair of leaders
  starts at the same x-coordinate (adjacent label columns) — the assignment is
  documented as plausibility-based and does not affect the F/V Sample result.
* No chart value was tuned to match Q-6/Q-7; printed IAMSAR values remain
  intact everywhere.
* Status vocabulary used: `PASS`, `REVIEW_REQUIRED`, `SOURCE_DISCREPANCY`,
  `OBJECT CATEGORY MAPPING REQUIRED`, `DIGITIZATION_UNCERTAINTY` (see JSON).

## 7. Artifacts

| File | Content |
|---|---|
| `APPENDIX_N_DIGITIZATION.json` | full digitization registry (this run) |
| `data/N1_digitization.json` | N-1 calibration, curve, Q-6 reconstruction |
| `data/N3_digitization.json` | N-3 curves, leader mapping, category mapping |
| `data/N10_digitization.json` | N-10 curves, POD evaluation |
| `data/Q13_vector_extraction.json` | Q-13 rectangle, dots, containment |
| `plots/N1_calibration.png`, `plots/N3_curves.png`, `plots/N10_pod.png`, `plots/Q13_extraction.png` | calibration/digitization evidence |
| `results/Q6_Q7_BRANCH_RESULTS.json` | three-branch recalculation |
