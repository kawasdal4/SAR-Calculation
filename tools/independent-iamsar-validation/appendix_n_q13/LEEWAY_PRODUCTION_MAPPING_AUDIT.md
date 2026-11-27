# LEEWAY PRODUCTION MAPPING AUDIT — `src/methods/iamsar/leewayN.ts`

**Audit type:** Corrective Phase 2 — read-only production audit (NO production code changed)
**Date:** 2026-11-27 · **Script:** `scripts/audit_production_leeway.py` · Results: `results/LEEWAY_PRODUCTION_MAPPING_AUDIT.json`
**Reference truth:** `N3_CURVE_MAPPING_AUDIT.md` (Phase 1 vector re-audit of PDF page 445)
**Entry selection path:** `IAMSAR_LEEWAY_ENTRIES` is exposed to the operator as `lw.entry`
(IamsarDecisionCenter / IamsarFormChainTab); `lwK28.ts` consumes `entryId` and returns
`line.slope × wind + intercept`. There is **no hardcoded F/V Sample → entry decision** in
production; the worksheet label "Medium displacement fishing vessel" (Q-2/Q-7) has no
one-to-one N-3 entry — candidate selection remains `OBJECT_CATEGORY_AMBIGUOUS` pending
planner confirmation.

---

## 1. Headline result

| | Count |
|---|---:|
| Figure N-3 production entries audited | 19 |
| Entry→line mapping consistent with canonical figure geometry | **5** |
| Entry→line mapping inconsistent with figure geometry | **14** |
| Production line equations that exist in the canonical set (parameter identity) | 9/9 |

**Key insight:** every production line equation (N3-M1…M9) corresponds to a real Figure N-3
speed line (parameter identity all TRUE). The defect is not the fitted lines — it is the
**entry→line assignment table**, which is mis-wired for 14 of 19 N-3 entries, in a pattern
consistent with adjacent-line off-by-one/cross wiring (coastal FV ↔ windsurfer ↔
small-craft group).

## 2. Full N-3 comparison (independent values at reference winds)

Independent values = canonical Phase-1 lines (vector extraction, residuals ≤ 0.60 pt).
Production = current `leewayN.ts` line applied to the entry. Δ at 31.72 kt = Q-7 ASW wind.

| Object Category (entry) | Figure N-3 label evidence | Canonical line | Prod line | Prod @10/@20/@31.72 | Independent @10/@20/@31.72 | Δ @31.72 (kt) | Status |
|---|---|---|---|---|---|---:|---|
| Raft (2 tubes, frame) with sail | own leader dr[23]→a24 | L06 7.901% | N3-M1 7.895% | 0.607 / 1.407 / 2.3220 | 0.620 / 1.410 / 2.3362 | −0.0142 | PASS_WITHIN_CHART_PRECISION |
| Sport boats cuddy/side console | own leader dr[19]→a20 | L07 6.900% | N3-M2 6.904% | 0.598 / 1.288 / 2.0973 | 0.610 / 1.300 / 2.1087 | −0.0114 | PASS_WITHIN_CHART_PRECISION |
| Sport fisher center console | brace 30 → a35 | L09 6.000% | N3-M2 6.904% | 0.598 / 1.288 / 2.0973 | 0.510 / 1.110 / 1.8132 | +0.2841 | MAPPING_FIX_REQUIRED |
| CFV trollers/sampans/longliners ±50°[0.25] | brace 7 → a22 | L02 4.026% | N3-M3 6.002% | 0.500 / 1.100 / 1.8034 | 0.407 / 0.809 / 1.2810 | +0.5224 | MAPPING_FIX_REQUIRED |
| CFV gill-netters ±35°[0.1] | brace 7 → a22 | L02 4.026% | N3-M3 6.002% | same | same | +0.5224 | MAPPING_FIX_REQUIRED |
| CFV unknown type ±50°[0.35] | brace 7 → a22 | L02 4.026% | N3-M3 6.002% | same | same | +0.5224 | MAPPING_FIX_REQUIRED |
| Sailing fin keel shoal, sails down ±50°[0.25] | brace 7 (shared leader with CFV) → a22 | L02 4.026% | N3-M4 4.001% | 0.403 / 0.804 / 1.2725 | 0.407 / 0.809 / 1.2810 | −0.0085 | PASS_WITHIN_CHART_PRECISION |
| Skiff flat-bottom (<6 m) ±20°[0.1] | own leader dr[15]→a16 | L05 3.400% | N3-M4 4.001% | 0.403 / 0.804 / 1.2725 | 0.380 / 0.720 / 1.1185 | +0.1540 | MAPPING_FIX_REQUIRED |
| Skiff V-hull (<6 m) ±15°[0.1] | own leader dr[11]→a12 | L04 3.000% | N3-M5 3.440% | 0.368 / 0.711 / 1.1146 | 0.380 / 0.680 / 1.0316 | +0.0830 | MAPPING_FIX_REQUIRED |
| Bait/wharf box lightly loaded (90 kg) ±15°[0.1] | brace 8 group with Skiff V-hull → a12 | L04 3.000% | N3-M5 3.440% | same | same | +0.0830 | MAPPING_FIX_REQUIRED |
| Coastal freighter (≤30 m) ±50°[0.25] | brace 9 group → a26 | L01 2.999% | N3-M6 3.017% | 0.292 / 0.593 / 0.9477 | 0.300 / 0.600 / 0.9513 | −0.0039 | PASS_WITHIN_CHART_PRECISION |
| Coastal fishing vessel (12.5 m) ±50°[0.1] | brace 9 → a26 | L01 2.999% | N3-M7 2.298% | 0.327 / 0.557 / 0.8264 | 0.300 / 0.600 / 0.9513 | −0.1249 | MAPPING_FIX_REQUIRED |
| Sailing full keel deep draft ±50°[0.25] | brace 9 group → a26 | L01 2.999% | N3-M7 2.298% | same | same | −0.1249 | MAPPING_FIX_REQUIRED |
| Windsurfer ±10°[0.1] | own column dr[36]+dr[13]→a14 | L08 2.301% | N3-M8 1.521% | 0.315 / 0.467 / 0.6452 | 0.330 / 0.560 / 0.8299 | −0.1847 | MAPPING_FIX_REQUIRED |
| Surfboard ±15°[0.25] / sea kayak ±15°[0.1] | brace 10 group → a33 | L10 1.500% | N3-M9 1.697% | 0.322 / 0.491 / 0.5374 | 0.320 / 0.470 / 0.6458 | −0.1084 | MAPPING_FIX_REQUIRED |
| F/V debris ±10°[0.25] | brace 10 group → a33 | L10 1.500% | N3-M9 1.697% | same | same | −0.1084 | MAPPING_FIX_REQUIRED |
| Bait/wharf box full (365 kg) ±35°[0.1] or unknown loading [0.15] | own leader dr[32]→a33 | L10 1.500% | N3-M9 1.697% | same | same | −0.1084 | MAPPING_FIX_REQUIRED |
| Raft (2 tubes, frame) no sail ±15°[0.1] | brace 10 group (prior "long leader L34b" debunked) → a33 | L10 1.500% | N3-M9 1.697% | same | same | −0.1084 | MAPPING_FIX_REQUIRED (also corrects the prior harness C10 claim) |
| Skiff V-hull swamped ±15°[0.1] | own connector+dr[28]→a29 | L03 1.699% | N3-M9 1.697% | same | 0.170 / 0.340 / 0.5389 | −0.0015 | PASS_WITHIN_CHART_PRECISION |

Production line equations themselves (identity check against canonical lines):

| Prod line | slope % | intercept | = canonical | verdict |
|---|---:|---:|---|---|
| N3-M1 | 7.895 | −0.1823 | L06 (7.901, −0.170) | identity (Δ within chart precision) |
| N3-M2 | 6.904 | −0.0926 | L07 (6.900, −0.080) | identity |
| N3-M3 | 6.002 | −0.1004 | L09 (6.000, −0.090) | identity |
| N3-M4 | 4.001 | +0.0034 | L02 (4.026, +0.004) | identity |
| N3-M5 | 3.440 | +0.0234 | L05 (3.400, +0.040) | identity |
| N3-M6 | 3.017 | −0.0093 | L01 (2.999, 0.000) | identity |
| N3-M7 | 2.298 | +0.0975 | L08 (2.301, +0.100) | identity |
| N3-M8 | 1.521 | +0.1627 | L10 (1.500, +0.170) | identity |
| N3-M9 | 1.697 | −0.0009 | L03 (1.699, 0.000) | identity |

## 3. Behavioural audit items (per corrective prompt §4.1)

| Item | Production behaviour | Canonical figure behaviour | Finding |
|---|---|---|---|
| Wind range | global cap 0–34 kt; returns `null` above 34 | curves drawn 0–35 kt (axis labels to 34) | conservative, keep |
| Low-wind interpolation | straight line extrapolated down to wind 0 (`windMinMeasured` stored but unused) | L06/L07/L10 are **bent below 6 kt** (stub L11/L13; L12 indeterminate) | LOW_WIND_EXTRAPOLATION_UNGUARDED — recommend clamp/warning below 6 kt for the three bent lines |
| Normal-wind interpolation | linear equation (fine; figure lines are straight ≥ 6 kt) | same | OK |
| Extrapolation handling | none beyond 34 (null) | figure stops at 35 | OK |
| Divergence angle | printed value per entry (VERIFIED) | re-verified in Phase 1 label audit | OK — divergence/error differences correctly do NOT change the speed line |
| Probable leeway error | printed value incl. sub-cases | same | OK |
| Category mapping | operator decision via `lw.entry` | — | F/V Sample stays `OBJECT_CATEGORY_AMBIGUOUS`; no sub-category forced |

## 4. Figure N-2 entries (parametric scope)

Production N-2 lines N2-L2 (4.21 %), N2-L4 (3.005 %), N2-L5 (2.507 %), N2-L6 (1.698 %),
N2-L8 (0.908 %) match the harness N-2 vector digitisation (4.208 / 3.003 / 2.505 / 1.702 /
0.907 %). N2-L1, L3, L7, L9, L10 have **no harness counterpart** (the harness extracted 9
curves; N-2's leader structure was not re-audited in this corrective phase) → status
`NOT_VALIDATED` for those five line equations, `REVIEW_REQUIRED` for the N-2 entry→line
mapping table. N-2 applicability guard (liferafts/survival craft/PIW only — never the
75-ft powered trawler F/V Sample) is already implemented and unchanged.

## 5. Verdict

- **Production formula change required? YES — but NOT APPLIED.** See
  `PROPOSED_LEEWAY_MAPPING_PATCH.md` for the old→proposed table, impact on Q-7/Q-3/datum,
  risks, and the required planner-approval gate. Nothing in `src/` was modified.
- Largest single discrepancy: CFV family (all three sub-categories) on the wrong speed
  line: +0.5224 kt at 31.72 kt wind (+41 % relative) — this dominates the previously
  reported F/V Sample production gap (1.8034 vs 1.2810 kt).
- The Q-7 printed-value discrepancy (Line 3 = 1.13 kt vs Line 6 = 1.3 kt, Appendix K
  instruction) remains open as `WORKSHEET_INSTRUCTION_DISCREPANCY` with branches A/B/C —
  unchanged by this audit.
