# N3 CURVE MAPPING AUDIT — Figure N-3 (Printed page N-3 / PDF page 445)

**Audit type:** Corrective independent re-audit (Phase 1)
**Date:** 2026-11-27 · **Script:** `scripts/audit_n3_curve_mapping.py` (+ `scripts/audit_n3_visual_evidence.py`)
**Source:** `upload/iamsar 2022 vol 2.pdf` · SHA-256 `5dae33ffbe22142e25cbe9d1c861fb7eabff0662ff3d6689a641559416e3bd4b`
**Method:** PDF vector extraction (PyMuPDF 1.26.7): per-dash de-contamination (RANSAC + global
reassignment), rotated-text block/line matching (ligature-normalised), leader-chain reconstruction
from actual stroke endpoints, arrowhead apex→curve assignment by clamped point-to-extent distance.
**Status: RESOLVED** for the C3/C4 conflict; one prior assignment corrected (raft no sail);
zero unassigned dash segments remain. No production code was changed.

---

## 1. The reported conflict and its resolution

The previous registry recorded contradictory assignments:

| Previous field | Value | Meaning |
|---|---|---|
| `leader_assignments[3].assigned_curve` | **C3** | brace leader → curve C3 |
| `shared_line_labels[0].shares` | **C4** | Commercial fishing vessels → curve C4 |
| `shared_line_labels[1].shares` | **C4** | Sailing vessels fin keel → curve C4 |

**Root cause (two independent defects in the previous audit):**

1. **Dash cross-contamination.** The previous greedy clustering swapped dashes between the
   two nearly-parallel converging lines at low wind (residuals C2 = 5.75 pt, C4 = 5.20 pt,
   C5 = 8.11 pt — a straight line cannot have a 5–8 pt residual). C4-as-extracted was a
   chimera. After RANSAC de-contamination every line fits with residual ≤ 0.60 pt.
2. **A phantom leader.** The previous "long shallow leader L34b from (469.4, 328.1) to
   (263.1, 345.1)" does not exist as a drawn object. PDF path 34 contains **two unrelated
   strokes**: the Sport fisher leader (243.5, 330.5)→(263.1, 345.1) and a 3.5 pt vertical
   connector (469.4, 328.1)→(469.3, 331.6) that physically joins the "Skiff, V-hull,
   swamped" label to leader dr[28]. The old registry concatenated them into one imaginary
   leader and used it to assign "Raft no sail" to the 6 % line.

**Resolution — the mapping is anchored to curve C3 (canonical `L02`), proven from the PDF:**

* Label text blocks (rotated 90°, `dir=(0,-1)`):
  * Block 8 = `Commercial fishing vessels (14–30 m):` + `Trollers/sampans/longliners (±50°)[0.25]` +
    `Gill-netters (±35°)[0.1]` + `Unknown type (±50°)[0.35]` — one block, x = 255.4–296.1.
  * Block 4 = `Sailing vessels with fin keel, shoal draft (<9 m, sails down) (±50°)[0.25]` —
    x = 293.3–317.2.
* Brace 7 (30-segment path) spans x = 258.7–310.2 — **it covers BOTH blocks simultaneously**
  (visual: `plots/N3_audit_brace7_region.png`).
* Brace 7 tip (284.5, 332.0) touches leader dr[21] start (285.4, 331.7) at **1.0 pt**.
* Leader dr[21] ends at arrowhead-22 base (379.05-style base, 2-pt triangle); apex
  (322.6, 342.6) lies **4.64 pt** from `L02`'s drawn extent and ≥ 21.7 pt from every other
  line (margin 17.0 pt). Visual: the arrowhead touches the top of one curve at the plot edge.
* Therefore: CFV (all three sub-categories) **and** Sailing fin keel share speed curve
  `L02` = previous **C3** (slope 4.026 % of wind, intercept +0.004 kt).
* The old `shared_line_labels` value "C4" is an identification error: C4 (canonical `L04`,
  slope 3.000 %, intercept +0.08) is the **Skiff V-hull / bait-box-lightly-loaded** line,
  whose own arrowhead-12 apex is 0.24 pt from its top. C4's top-x (354.1) is 30.8 pt from
  the arrow-22 apex — no physical contact.

Per §3.2 of the corrective prompt, the three CFV sub-categories share the one speed line
while keeping their own printed divergence angles (±50°/±35°/±50°) and probable leeway
errors (0.25/0.10/0.35 kt). Different divergence/error never implies a different speed curve.

## 2. Canonical curve registry (de-contaminated)

Axis calibration residuals: wind 0.000 kt, leeway 0.000 kt (18 + 7 tick pairs, linear fit).
Leeway axis is reversed (0 kt right, 3 kt left). Reference: leeway at wind 31.72 kt (Q-7).

| ID | Old IDs folded | n dash | resid (pt) | slope %/kt | intercept | wind range | L@31.72 | Label(s) via leader evidence |
|---|---|---:|---:|---:|---:|---|---:|---|
| L01 | C1 | 35 | 0.07 | 2.999 | 0.000 | 0.0–35.0 | 0.9520 | Coastal FV 12.5 m · Coastal freighter · Sailing full keel (brace 9) |
| **L02** | **C3** | 35 | 0.60 | **4.026** | +0.004 | 0.0–35.0 | **1.2810** | **CFV: trollers / gill-netters / unknown · Sailing fin keel (brace 7)** |
| L03 | C7, C12, C15 | 35 | 0.11 | 1.699 | 0.000 | 0.0–35.0 | 0.5390 | Skiff V-hull, swamped |
| L04 | C4 | 29 | 0.09 | 3.000 | +0.080 | 6.0–35.0 | 1.0320 | Skiff V-hull (<6 m) · Bait/wharf box lightly loaded (brace 8) |
| L05 | C2 | 29 | 0.11 | 3.400 | +0.040 | 6.0–35.0 | 1.1190 | Skiff, flat-bottom |
| L06 | C6 | 29 | 0.13 | 7.901 | −0.170 | 6.0–35.0 | 2.3360 | Raft (2 tubes, frame) **with sail** |
| L07 | C5, C14 | 29 | 0.10 | 6.900 | −0.080 | 6.0–35.0 | 2.1090 | Sport boats cuddy/side console |
| L08 | C8, C16 | 29 | 0.12 | 2.301 | +0.100 | 6.0–35.0 | 0.8300 | Windsurfer |
| L09 | C10, C13 | 29 | 0.07 | 6.000 | −0.090 | 6.0–35.0 | 1.8130 | Sport fisher center console/walk-around |
| L10 | C9, C11 | 29 | 0.10 | 1.500 | +0.170 | 6.0–35.0 | 0.6460 | Surfboard · Sea kayak · F/V debris · Bait box full · **Raft no sail** (brace 10) |

Low-wind continuations (drawn bent below 6 kt, meeting the straight line at wind 6):

| ID | n | slope %/kt | wind range | Continues into | Evidence |
|---|---:|---:|---|---|---|
| L11 | 6 | 5.059 | 0.0–6.0 | **L06** | endpoint gap 0.022 pt; leeway at junction 0.304 both |
| L12 | 6 | 4.322 | 0.0–6.0 | **INDETERMINATE (L04 or L10)** | junction is exactly the L04×L10 crossing (442.6, 747.0); slope 4.322 % matches neither 3.000 % nor 1.500 % → recorded `UNASSIGNED_CURVE_SEGMENT_LOW_WIND`, candidates documented, not forced |
| L13 | 6 | 5.587 | 0.0–6.0 | **L07** | endpoint gap 0.085 pt; leeway at junction 0.334 both |

Note: figure curves are drawn to wind 35.0 (plot top edge y = 346.2) although the printed
axis labels stop at 34 — production's 34 kt lookup cap remains conservative and unchanged.

## 3. Label → Brace → Leader → Arrowhead → Curve table

Leader chains are reconstructed per stroke (two strokes sharing an endpoint join; the
"long leader" L34b therefore no longer exists). All 20 label rows resolve to exactly one
curve — status `MAPPED` (20/20, zero AMBIGUOUS, zero UNMATCHED).

| Label | Mode | Brace | Chain strokes | Arrow | Apex→curve (pt) | Margin (pt) | Curve |
|---|---|---|---|---|---:|---:|---|
| Raft with sail | own_column | — | dr[23] | a24 | 0.204 | 25.6 | L06 |
| Sport boats cuddy | own_column | — | dr[19] | a20 | 0.492 | 21.7 | L07 |
| Sport fisher | brace_line | 30 | dr[34] stroke A | a35 | 3.706 | 26.0 | L09 |
| CFV trollers/sampans/longliners | brace_line / own | 7 | dr[21] | a22 | 4.638 | 17.0 | **L02** |
| CFV gill-netters | brace_line / own | 7 | dr[21] | a22 | 4.638 | 17.0 | **L02** |
| CFV unknown type | brace_line / own | 7 | dr[21] | a22 | 4.638 | 17.0 | **L02** |
| Sailing fin keel shoal draft | brace_line | 7 | dr[21] | a22 | 4.638 | 17.0 | **L02** |
| Skiff flat-bottom | own_column | — | dr[15] | a16 | 1.134 | 10.1 | L05 |
| Skiff V-hull (<6 m) | own_column | — | dr[11] | a12 | 0.239 | 7.6 | L04 |
| Coastal FV 12.5 m | brace_line | 9 | dr[25] | a26 | 4.188 | 6.3 | L01 |
| Windsurfer | own_column | — | dr[36]+dr[13] | a14 | 4.130 | 13.6 | L08 |
| Bait/wharf box full | own_column | — | dr[32] | a33 | 4.815 | 3.3 | L10 |
| Skiff V-hull swamped | own_column | — | (469.4 connector)+dr[28] | a29 | 5.581 | 9.9 | L03 |
| Raft no sail | brace_line | 10 | dr[32] (grouped) | a33 | 4.815 | 3.3 | **L10** |
| Bait/wharf box lightly loaded | own_column | — | dr[11] (grouped brace 8) | a12 | 0.239 | 7.6 | L04 |
| Coastal freighter | brace_line | 9 | dr[25] (grouped) | a26 | 4.188 | 6.3 | L01 |
| Surfboard | brace_line | 10 | dr[32] (grouped) | a33 | 4.815 | 3.3 | L10 |
| Sea kayak | brace_line | 10 | dr[32] (grouped) | a33 | 4.815 | 3.3 | L10 |
| F/V debris | own_column | — | dr[32] (grouped) | a33 | 4.815 | 3.3 | L10 |
| Sailing full keel deep draft | brace_line | 9 | dr[25] (grouped) | a26 | 4.188 | 6.3 | L01 |

Arrowhead-33 note: apex (401.4, 342.5) sits between the tops of L10 (x 398.4) and L03
(x 408.6); margin 3.26 pt favours L10 and is corroborated by brace-10 group membership of
all five of its labels (surfboard/kayak/debris/bait-full/raft-no-sail) plus dr[32]'s own
column (bait-full). Recorded with resolution evidence, not silently promoted.

## 4. Unassigned dash audit (previous: 40 segments)

All 326 extracted dash segments (2 stroke paths, ≥5 pt length) are now classified:

| Classification | Count |
|---|---:|
| Absorbed into canonical lines L01–L13 (de-contamination + collinear merge) | 322 |
| Duplicate/short segments dropped at extraction (len < 5 pt) | 4 |
| `UNASSIGNED_CURVE_SEGMENT` remaining | **0** |
| `UNASSIGNED_CURVE_SEGMENT_LOW_WIND` (L12, candidates L04/L10 documented) | 1 line record |

Old stubs resolved: C11→L10, C12→L03, C13→L09, C14→L07, C15→L03, C16→L08 (collinear
fragments), plus the three genuinely bent low-wind continuations L11/L12/L13 above.

## 5. Automated validation

| Check | Result |
|---|---|
| V1 every label → existing curve ID | OK |
| V2 no conflicting dual IDs without ambiguity status | OK |
| V3 no duplicate curve identity (slope/offset) | OK |
| V4 CFV sub-categories share exactly one curve | OK (L02) |
| V5 arrowhead margins | WARN (a33 margin 3.26 pt, resolved with evidence) |
| V6 every leader chain reaches its arrowhead base ≤ 3 pt | OK |

## 6. Changes versus the previous registry (traceability)

| Item | Previous | Corrected | Basis |
|---|---|---|---|
| CFV (3 sub-cat) speed curve | C4 (shared_line_labels) / C3 (leader) | **L02 (=C3)** | brace 7 + apex geometry |
| Sailing fin keel | C4 | **L02 (=C3)** | same brace-7 leader chain |
| Raft no sail | C10 (phantom leader L34b) | **L10** | phantom path debunked; brace 10 + dr[32] |
| Coastal freighter | "C7 adjacent" | **L01** | brace 9 group (with Coastal FV + full keel) |
| Sailing full keel | (unmapped) | **L01** | brace 9 |
| F/V debris | "C8 (divergence match)" | **L10** | brace 10 group |
| Surfboard / sea kayak | "C8/C9 region" | **L10** | brace 10 |
| Bait box lightly loaded | "C6 adjacent" | **L04** | brace 8 group with Skiff V-hull |
| Sport fisher | C10 ✓ | L09 (=C10) — consistent | a35 |
| Slope/intercept of all lines | contaminated fits | residuals ≤ 0.60 pt | RANSAC de-contamination |

The previous raw evidence (old `curves`, `leader_assignments`, `shared_line_labels`,
`low_wind_stubs`) is preserved unchanged inside `data/N3_digitization.json`; the new audit
lives in the `curve_mapping_audit` section of the same file. Printed manual values are
never modified.

**Review status: PASS_WITHIN_CHART_PRECISION** (slope estimates carry digitization
uncertainty ≈ ±0.03 %/kt from dash-fit residuals; documented in the final report).
