# Search Configuration Field Audit (IAMSAR)

Scope: panels A–C in `IamsarDecisionCenter` and its “Keputusan IAMSAR” badge. The audit was based on current UI state, form consumers, and persisted stores before changing notification behavior.

| Panel field | State / consumer | Source and classification | Notification before / after |
|---|---|---|---|
| Leeway object/subcase | `lw.entry`, `lw.errSub`; IAMSAR form engine, land object detection | Case/Leeway worksheet classification; source data, not a second generic decision notification | Counted as pending / excluded |
| Wind hemisphere | `wc.hemi`; form engine wind-current calculation | Wind-current source coordinate should own it; derived | Counted / excluded |
| TWC path | `twc.path`; TWC calculation | Calculated vs observed is a genuine source choice only when both exist; remains stored in worksheet chain | Counted regardless of source availability / excluded from generic badge |
| Datum distribution | `ea.datumKind`; area-shape engine | Datum geometry/probability model; derived where the authoritative model exists | Counted / excluded |
| Ideal/normal | `ea.fsMode`; effort allocation results | Effort Allocation criteria; derived | Counted / excluded |
| Map domain | `map.domain`; map-domain resolver | LKP/domain and map settings; derived/display preference | Counted / excluded |
| Track spacing | `ea.c1.s`; effort allocation, area/pattern geometry | Effort Allocation (L-7); linked calculation value | Counted / excluded |
| Area orientation | `ea.orientation`; area geometry/map overlay | Datum movement geometry; derived or source-assessed | Counted / excluded |
| Leeway area shape/confirmation | `ea.areaShape`, `ea.areaShapeConfirmed`; area geometry | Genuine planner geometry choice/confirmation when leeway datum applies | Conditional / retained conditionally |
| Line extension/end | `ea.ext`, `ea.extEnd`; area geometry | Genuine geometry choice when line datum applies | Conditional / retained conditionally |
| Pattern type | pattern store `code`; pattern engine | Genuine planner choice unless Search Action Plan already owns it | Counted / retained |
| Pattern turn and sector dimensions | pattern store fields; pattern engine | Pattern-specific planner parameters | Counted conditionally / retained |
| SRU, speed, pattern S/orientation | `assetRef`, `speedKts`, `trackSpacingNm`, `orientationDeg`; pattern store, asset allocation, EA | SRU assignment and linked worksheet values; mixed source/calculation, not generic pending decisions | Counted / excluded |
| Operation mode, coordination and zone review | Operation Group local storage; validation utilities | Planner/SMC/OSC decisions and warnings | Counted as badge warnings / not counted as decisions; remains visible in panel C |

No separate persisted notification queue or pending-decision record store was found for this panel. Its badge was calculated directly from blank fields and validation warnings on render. Existing field values and Operation Group audit history were not deleted or migrated.

## Changes made

The badge now counts only explicit planner choices owned by this panel (pattern type, conditional area geometry choices, and pattern-specific turn/sector parameters). Missing linked sources and calculation inputs no longer inflate the user-decision count. Their existing worksheet validations remain in place. This change is scoped to the IAMSAR decision center; AusSAR was not changed.

## Limitations

This change corrects notification classification. It does not yet refactor all editable controls in panels A/B into read-only cross-worksheet links. Some input fields still write to the existing canonical IAMSAR form store or pattern store and require a separate source-link implementation.
