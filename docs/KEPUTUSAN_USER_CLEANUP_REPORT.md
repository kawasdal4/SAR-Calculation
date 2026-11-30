# Keputusan User Cleanup Report (IAMSAR)

## Result

The badge in `IamsarDecisionCenter` is no longer a total of blank fields, source gaps, and validation warnings. It now counts only explicit panel-owned planner decisions: pattern type; conditional leeway area shape/confirmation; conditional line extension/end; and pattern-specific turn/sector parameters.

## Removed from generic decision notification

Hemisphere, current source, leeway object/subcase, datum kind, ideal/normal mode, S, area orientation, map domain, SRU selection, search speed, pattern S/orientation, Operation Group validation warnings, and CSC missing-input warnings.

These remain available through existing forms, consumers, validation messages and panel C. They are not silently deleted. No historical records or localStorage values were removed.

## Classification

- `SOURCE_DATA_MISSING`: stays with source worksheet/consumer validation, not the badge.
- `CALCULATION_PENDING`: stays with calculation/geometry status, not the badge.
- `PLANNER_DECISION_REQUIRED`: represented only by the retained conditional decisions above and pattern configuration.
- `PLANNER_OVERRIDE_REQUIRED`: not newly introduced by this change.

## Validation

Code inspection confirms `pendingCount` no longer reads source completeness or multi-unit warning counts. Build/typecheck result is recorded in the final validation report.
