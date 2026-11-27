# PROPOSED LEEWAY MAPPING PATCH — `src/methods/iamsar/leewayN.ts` (NOT APPLIED)

**Status:** PROPOSAL ONLY — awaiting planner approval. **No production file has been modified.**
**Basis:** Phase 1 vector re-audit of Figure N-3 (`N3_CURVE_MAPPING_AUDIT.md`, PDF page 445,
SHA-256 `5dae33ff…e3bd4b`) and Phase 2 production audit
(`LEEWAY_PRODUCTION_MAPPING_AUDIT.md`). Printed manual values are untouched; this patch
changes only the production **entry→lineId assignment** and adds two guards.

---

## 1. Proposed changes — entry → lineId (Figure N-3)

Each row: exact source figure evidence (Phase 1) → proposed canonical line → the
production line whose equation already matches that canonical curve (so only the
`lineId` string changes; no slope/intercept edits are required for 10 of 10 rows).

| # | Entry id (production) | Old lineId | Proposed canonical | Proposed lineId (existing equation) | Evidence (brace/leader/arrow) | Δ leeway @31.72 kt |
|---|---|---|---|---|---|---:|
| 1 | n3-sport-fisher-center-console | N3-M2 | L09 6.000 %/−0.090 | **N3-M3** (6.002/−0.1004) | brace 30 → dr[34a] → arrow35 apex 3.7 pt from L09, margin 26 pt | −0.2841 |
| 2 | n3-cfv-trollers-sampans-longliners | N3-M3 | L02 4.026 %/+0.004 | **N3-M4** (4.001/+0.0034) | brace 7 (spans CFV block + sailing label) → dr[21] → arrow22 apex 4.6 pt from L02, margin 17 pt | −0.5224 |
| 3 | n3-cfv-gill-netters | N3-M3 | L02 | **N3-M4** | same shared speed line; divergence ±35°/[0.1] unchanged | −0.5224 |
| 4 | n3-cfv-unknown-type | N3-M3 | L02 | **N3-M4** | same shared speed line; divergence ±50°/[0.35] unchanged | −0.5224 |
| 5 | n3-skiff-flat-bottom | N3-M4 | L05 3.400 %/+0.040 | **N3-M5** (3.440/+0.0234) | own-column leader dr[15] → arrow16 apex 1.1 pt from L05 | −0.1540 |
| 6 | n3-skiff-v-hull | N3-M5 | L04 3.000 %/+0.080 | **N3-M6** (3.017/−0.0093) | own-column leader dr[11] → arrow12 apex 0.24 pt from L04 | −0.0830 |
| 7 | n3-bait-wharf-box-lightly-loaded | N3-M5 | L04 | **N3-M6** | brace 8 groups it with Skiff V-hull → same arrow12 | −0.0830 |
| 8 | n3-coastal-fishing-vessel-12-5m | N3-M7 | L01 2.999 %/0.000 | **N3-M6** (3.017/−0.0093) | brace 9 → dr[25] → arrow26 apex 4.2 pt from L01 | +0.1249 |
| 9 | n3-sailing-full-keel-deep-draft | N3-M7 | L01 | **N3-M6** | brace 9 group (with coastal FV + freighter) → arrow26 | +0.1249 |
| 10 | n3-windsurfer | N3-M8 | L08 2.301 %/+0.100 | **N3-M7** (2.298/+0.0975) | own column dr[36]+dr[13] → arrow14 apex 4.1 pt from L08, margin 13.6 pt | +0.1847 |
| 11 | n3-surfboard-or-sea-kayak | N3-M9 | L10 1.500 %/+0.170 | **N3-M8** (1.521/+0.1627) | brace 10 group → dr[32] → arrow33 (margin 3.3 pt, corroborated by 5-label group) | +0.1084 |
| 12 | n3-fv-debris | N3-M9 | L10 | **N3-M8** | brace 10 group → arrow33 | +0.1084 |
| 13 | n3-bait-wharf-box-full | N3-M9 | L10 | **N3-M8** | own leader dr[32] → arrow33 | +0.1084 |
| 14 | n3-raft-no-sail | N3-M9 | L10 | **N3-M8** | brace 10 group; prior "long leader L34b → C10" proven phantom (two unrelated strokes in PDF path 34) | +0.1084 |

Unchanged (already correct): n3-raft-with-sail (N3-M1≈L06), n3-sport-boats-cuddy
(N3-M2≈L07), n3-sailing-fin-keel-shoal-sails-down (N3-M4≈L02 — production already agrees
with the shared-line geometry), n3-coastal-freighter (N3-M6≈L01), n3-skiff-v-hull-swamped
(N3-M9≈L03).

Optional parameter refresh (identities within chart precision; NOT required for the fix):
N3-M1 7.901/−0.170, N3-M2 6.900/−0.080, N3-M3 6.000/−0.090, N3-M4 4.026/+0.004,
N3-M5 3.400/+0.040, N3-M6 2.999/0.000, N3-M7 2.301/+0.100, N3-M8 1.500/+0.170,
N3-M9 1.699/0.000 — provenance `data/N3_digitization.json#curve_mapping_audit.lines`.

## 2. Guards to add (behavioural)

1. **Low-wind guard:** for entries resolving to L06, L07, L10 (drawn bent below 6 kt,
   stubs L11/L13; L12 parent indeterminate), return value with
   `lowWindExtrapolated: true` flag below 6 kt (or clamp at chart origin), instead of the
   silent straight-line extrapolation. L04/L10 junction parentage documented as
   `UNASSIGNED_CURVE_SEGMENT_LOW_WIND`.
2. **Wind cap:** keep existing `null` above 34 kt (unchanged).

## 3. Impact quantification — F/V Sample (worst case, candidate `n3-cfv-unknown-type`)

Scenario frame identical to Q-7 Case 1: IP 37°10′N 065°45′W (25 JAN 2000 2145Z),
TWC 057°T/1.86 kt, downwind 014°T, leeway divergence ±50° (324°T / 064°T), drift
duration 18.75 h, flat-earth worksheet conversion (verified: reproduces printed Q-3
datums to ≤0.3′).

| Scenario | Leeway kt | Left drift | Left DD | Right drift | Right DD | Datum L | Datum R | L–R divergence |
|---|---:|---|---:|---|---:|---|---|---:|
| S1 production current (entry on N3-M3) | 1.8034 | 011.4°T / 2.522 kt | 47.288 NM | 060.5°T / 3.657 kt | 68.561 NM | 37°56.4′N 065°33.2′W | 37°43.8′N 064°30.2′W | 51.37 NM |
| S2 proposed (entry on N3-M4 = L02) | 1.2810 | 021.5°T / 2.203 kt | 41.298 NM | 059.9°T / 3.135 kt | 58.788 NM | 37°48.4′N 065°26.0′W | 37°39.5′N 064°41.2′W | 36.54 NM |
| S3 printed Branch A (Q-7 line 6 = 1.3 kt) | 1.30 | 021.1°T / 2.213 kt | 41.490 NM | 059.9°T / 3.154 kt | 59.143 NM | 37°48.7′N 065°26.3′W | 37°39.7′N 064°40.8′W | 37.08 NM |
| S4 printed Branch B (Appendix K line 3 = 1.13 kt) | 1.13 | 024.9°T / 2.125 kt | 39.848 NM | 059.6°T / 2.985 kt | 55.964 NM | 37°46.1′N 065°23.9′W | 37°38.3′N 064°44.4′W | 32.24 NM |
| *Printed Q-3 reference* | *1.30* | *021°T / 2.21 / 41.49* | | *060°T / 3.15 / 59.14* | | *37°48.7′N 065°26.3′W* | *37°39.6′N 064°40.5′W* | *37.5 NM* |

Delta S1→S2 (the actual production correction impact for F/V Sample): datum L moves
−7.97 NM (south-west), datum R moves −9.66 NM, divergence 51.37→36.54 NM (−14.83 NM),
left DD −5.99 NM, right DD −9.77 NM. S2 lies within 0.3 NM of the printed S3 datums —
i.e. the proposed mapping moves the production output essentially onto the manual's own
downstream worksheet values.

Other-category impacts (Δ @31.72 kt from §1): sport fisher −0.284 kt, skiff flat-bottom
−0.154 kt, skiff V-hull & bait-light −0.083 kt, coastal FV & full keel +0.125 kt,
windsurfer +0.185 kt, surf/kayak/debris/bait-full/raft-no-sail +0.108 kt. These alter
Q-7 lines 6a/6b, Q-3 drift outputs and datums by the same vector arithmetic per scenario
(recompute at operation time; table above is the F/V Sample reference case).

## 4. Risks and limitations

1. Arrow-33 (bait-full group) margin is 3.3 pt — smallest of the set; corroborated by
   brace-10 membership of all five grouped labels. Risk LOW but recorded.
2. L12 low-wind parent indeterminate (L04×L10 crossing) — affects only winds < 6 kt.
3. Chart digitization uncertainty ±0.03 %/kt slope (dash-fit residuals ≤ 0.60 pt) —
   values carry ±0.01–0.05 kt at 31.72 kt.
4. The printed Q-7 line 3 (1.13) vs line 6 (1.3) worksheet discrepancy is INDEPENDENT of
   this mapping patch and stays open (`WORKSHEET_INSTRUCTION_DISCREPANCY`); branches A/B/C
   remain preserved in `APPENDIX_Q_REGISTRY.json`.
5. F/V Sample sub-category selection (trollers / gill-netters / unknown) remains a
   planner decision — the patch does NOT pick one; all three share the same proposed speed
   line L02, but divergence (±50/±35/±50) and probable error (0.25/0.10/0.35 kt) differ by
   sub-category and must be chosen by the SMC/planner.
6. Any Q-6/Q-7/production regression tests that assert the OLD line assignments will fail
   after the patch — they must be updated in the SAME approval package (list in §5).

## 5. Approval gate

- [ ] Planner review of this document + `N3_CURVE_MAPPING_AUDIT.md`
- [ ] Planner confirmation of F/V Sample object category (kept AMBIGUOUS until then)
- [ ] Update regression tests referencing old lineIds
- [ ] Apply patch in a dedicated branch with review
- [ ] Re-run master battery (N1–N7, Q6-1..4, Q7-1..8, MC-01..15) before merge

**Nothing in `src/` is changed by this corrective validation round.**
