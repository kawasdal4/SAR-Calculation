# WS2 Implementation Audit

**Scope:** IAMSAR profile, Worksheet 2 / Sweep Width & Search Effort, checked against the attached implementation prompt and the source present in this repository. This is a software audit, not independent validation of the IAMSAR Manual transcription.

## Baseline and related engines

- `src/components/sar/IamsarSweepWidthWorksheet.tsx` owns the standalone WS2 card, per-SRU presentation, and localStorage sync.
- `src/lib/sar/iamsarWs2State.ts` owns WS2 state, search-object mapping, and a second compact calculation path.
- `src/methods/iamsar/sweepWidthN.ts` owns N-4…N-9 lookup tables and visibility band selection.
- `src/methods/iamsar/engine/ztaL1.ts` already models Appendix L-1, including SRU columns, OSE, ETA/sunset/daylight, T, W, Z and Zta aggregation.
- `src/methods/iamsar/engine/eaL7.ts` already models Effort Allocation L-7/L-8, including per-column So/S and adjusted areas.
- `src/components/sar/IamsarLandSearchPanel.tsx` exposes N-9/N-10 land-search functionality separately.
- AI case ingestion flows through `page.tsx` / `iamsarAiBridge.ts`, then events/state consumed by WS2.

## Findings

| ID | Finding | Evidence / impact | Required disposition |
|---|---|---|---|
| WS2-01 | WS2 roster is derived from asset allocation records, with AI case-only fallback entries. It identifies rows by Asset ID, not SRU Assignment ID or Search Sub-area ID. | `readWs2SruSheets()` in `IamsarSweepWidthWorksheet.tsx`; same physical asset cannot be safely represented as two distinct assignments. | Add assignment identity and sub-area relationship before claiming full dynamic-assignment support. |
| WS2-02 | Current card has no Search Environment selector and maps only marine/helicopter/fixed-wing; N-9 land is outside this card. | `platformForSheet()` and `computeWs2Results()`. | Add explicit environment/facility classification and candidate/confirmation workflow; do not infer rescue vessel as merchant vessel. |
| WS2-03 | Rescue and other surface assets default to `marine` and N-4. | `platformForSheet()` falls through to marine; N-4 is titled merchant vessels. | Mark classification as planner review required until explicitly confirmed. |
| WS2-04 | Visibility selection silently floors actual visibility to a discrete band; no adjacent columns or review status are exposed. | `selectMarineVisibilityBandNm()` / `selectAirVisibilityBandNm()`; component accepts NM only. | Preserve exact input and show selected column/policy; interpolation remains disabled unless an approved policy is selected. |
| WS2-05 | N-7 weather is a single categorical input. AI case wind/wave is converted to one band using the more severe threshold, without preserving observation time/location, both source categories, or a conflict review. | `weatherFromAiCase()` and `lookupFwN7()`. | Store source observations and show candidate bands; require review for wind/sea disagreement. |
| WS2-06 | N-8 velocity correction is currently applied to aircraft, but speed bracket selection silently chooses the next upper limit and out-of-range inputs simply suppress results. Vessel factor 1.0 is implicit. | `speedCorrection()` and `computeWs2Results()`. | Expose bracket and review state; make facility-specific factor provenance visible. |
| WS2-07 | Fatigue boolean defaults to no-fatigue/ff=1 and AI `No` maps to 1, but unknown crew condition also remains 1. There is no assessment note or audit history. | clean inputs and `applyAiCaseToSheet()`. | Distinguish unknown from planner-confirmed no-fatigue; keep 0.9/1.0 as the only choices. |
| WS2-08 | Current panel duplicates L-1 and L-7 fields/calculation and accepts manual spacing, daylight, endurance, datum/E, fs mode, and effort override. | UI and `computeWs2Results()` in standalone WS2; separate source engines already exist. | Prefer linked read-only values from L-1/L-7; preserve planner decisions only where the source worksheet requires them. |
| WS2-09 | Current T and Z path can calculate from seeded numeric zeros and estimates entered in the card, while L-1 engine already supports unresolved inputs and per-SRU daylight derivation. | UI defaults and `computeWs2Results()` versus `ztaL1.ts`. | Never treat zero/default as confirmed source data; use L-1 result and its warnings as the authoritative effort chain. |
| WS2-10 | Search speed is populated from asset registry search speed or AI case; the UI does not identify speed type or distinguish planned search speed from transit/cruise/max speed. | `loadPersisted()`, `applyAiCaseToSheet()`. | Carry speed provenance/type and require confirmation if search speed is not explicitly designated. |
| WS2-11 | AI object wiring updates the selected WS2 sheet and maps categories by platform, but unsupported mappings can leave a prior value in place; there is no visible “category unavailable” state. | `applyAiCaseToSheet()` only assigns on successful mapping. | Clear stale object values and display unavailable/review status on failed mapping. |
| WS2-12 | WS1 E/DD snapshot link is partial; WS2 reads E/DD from snapshot but also permits overrides. The complete L-7 app already links datum-specific inputs through its own form state. | `readWs1CarryContext()` and `eaL7.ts`. | Link datum identity and source values through the existing EA workflow rather than maintaining a parallel allocation result. |
| WS2-13 | UI badges mark table groups `VERIFIED` even where inputs/selection policy or classification are unverified. | `ProvenanceBadge status="VERIFIED"` in WS2 component. | Replace with per-value provenance/status, reserving VERIFIED for independently evidenced data. |
| WS2-14 | No assignment-level lineage/staleness identity; storage is keyed by asset/case name. | `.sru.<assetId>` and `.case.<label>` localStorage keys. | Persist Case/Datum/Search Plan/Operation Group/SRU/Assignment/Sub-area/Calculation IDs and source revisions. |
| WS2-15 | L-7 component/engine already calculates fs, Ro, Ao, Co, So per facility column, S and adjusted areas; duplicating this in WS2 creates competing results. | `src/methods/iamsar/engine/eaL7.ts`, `IamsarFormsWorksheet.tsx`. | WS2 should feed/reflect the canonical L-1/L-7 sheets, not replace their calculation authorities. |

## Immediate scope implemented from the earlier active request

The in-progress code wires AI Search Object to WS2; creates one view per available SRU asset plus AI-only SRUs; selects N-4/N-5/N-6 options based on the platform; carries fatigue default ff=1; and reads asset allocation/Zta values into WS2. These changes do not satisfy the full assignment identity, land search, review-state, or full provenance requirements above.

## Known gaps against the attached prompt

The requested 24 acceptance scenarios have not been run. No claim is made that lookup tables, graph digitization, formulas, or final Search Pattern propagation have been independently validated against the 2022 manual in this task. Full L-1/L-7 calculations exist in their dedicated engines, but standalone WS2 currently repeats a subset. Search Environment and N-9 are not wired into the standalone card. Assignment-level uniqueness, archive/audit trail for removed assignments, visibility policy confirmation, comprehensive provenance detail, and planner confirmations are not implemented.

## Safe implementation order

1. Keep the existing L-1 and L-7 engines as calculation authorities.
2. Establish stable SRU Assignment IDs and active assignment/sub-area inputs.
3. Add facility/environment classification with explicit planner confirmation for ambiguous surface craft.
4. Make WS2 a per-assignment lookup and source summary; do not recalculate Zta/EA independently.
5. Add lookup review statuses for discrete visibility, out-of-range values, N-7 conflicts, N-8 brackets, and unknown fatigue.
6. Add lineage/staleness and persistent assignment audit history.
7. Produce calculation/e2e reports only after fixtures are executed with source evidence.
