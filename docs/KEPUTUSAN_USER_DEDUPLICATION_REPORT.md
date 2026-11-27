# Keputusan User Deduplication Report

- Duplicate popup badge counts for auto-linked values were removed in the prior patch.
- New action items use stable keys: one global unresolved Search Object requirement, and one requirement per asset ID or asset ID + Search Sub-area.
- Notifications are derived, not appended during render/recalculation/re-import. Re-rendering cannot create duplicate stored notification rows because no rows are written.
- Resolution is reflected from the authoritative source state on next render.
- Historical notification lifecycle records, case/scenario/search-plan scoping, and superseded/cancelled states are not yet implemented. Deduplication is UI-level and active-state only.
