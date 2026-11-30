# WS2 and Land Sweep Width Final Validation

## Implemented

- WS2 is maritime-only; the duplicate N-9/N-10 branch was removed from its resolver and Land assignments are routed to the dedicated worksheet.
- Land N-9/N-10 result now flows to the selected Zta facility column, includes per-assignment ff and provenance/calculation ID, and is not recalculated in Zta.
- AI `set_fields` can target the IAMSAR Land worksheet and persist its inputs. Matching by SRU name or explicit Zta column routes the output; an unmatched SRU prompts the planner and does not publish W.
- Zta source selection is environment-aware per column, with global fallback for single-environment cases. Missing environment or W fails closed instead of using stale or legacy factor recomputation.
- Land visibility outside printed N-9 columns is held pending explicit planner column selection and rationale. Unsupported N-9 height cells are removed from available choices.
- Added a calculation-lineage test for Wu/ft/fv/ff, unchanged external W, calculation ID, T, Z, Zta and stale-W blocking.

## Validation

| Check | Result |
|---|---|
| `tsc --noEmit --pretty false` | Passed |
| `git diff --check` | Passed; Git only reports line-ending normalization notices |
| Focused Bun tests (`iamsarSweepWidth`, lineage, Zta integration/lookup, `setFields`) | Not run: `bun` executable unavailable |
| Browser end-to-end mixed-case/save-reload workflow | Not run |
| Land N-9/N-10 regression fixtures | Tables unchanged; automated regression not run |

## Limitations

- The shared asset allocation model has no first-class Land SRU Assignment ID. Land is keyed by Zta column and AI SRU-name match; ambiguous names require explicit Zta column selection.
- Mixed operations require per-column environment values. The global environment cannot represent a mixed operation by itself.
- AI-derived actual visibility between N-9 columns requires the explicit planner popup decision; no interpolation or silent rounding occurs.
- UI/browser behavior and save/reload still require an end-to-end run.

## Modified implementation files

`src/app/page.tsx`, `src/components/sar/IamsarLandSearchPanel.tsx`, `src/components/sar/IamsarSweepWidthWorksheet.tsx`, `src/components/sar/worksheets/Worksheet2.tsx`, `src/lib/ai/changeLog.ts`, `src/lib/ai/tools/setFields.ts`, `src/lib/sar/iamsarFormState.ts`, `src/lib/sar/iamsarWs2State.ts`, `src/methods/iamsar/engine/ztaL1.ts`, `tests/methods/iamsarSweepWidthLineage.test.ts`, `tests/setFields.test.ts`.
