# Centralized Decision System Audit — IAMSAR

## Existing architecture

- The header button opens `IamsarDecisionCenter`, the only IAMSAR user-facing decision hub.
- The AI Assistant already owns Search Object proposal/selection via `IamsarSearchObjectCard`; confirmation writes the shared IAMSAR form field `id.searchObject`.
- AI case-analysis tools already import SRUs into the profile-separated Air/Sea Asset Allocation stores. Re-import matches an existing SRU by name.
- Asset Allocation stores per-SRU `assignedSubArea` and `plansByAsset`; Effort Allocation and Zta read linked values through the form engine.
- Previous badge logic treated many blank source fields and validation conditions as user decisions. That was corrected in `IamsarDecisionCenter`.

## Implemented in this change

The decision hub now derives actionable items for unresolved Search Object, each unassigned SRU, missing aircraft Search Altitude, and missing pattern per active SRU assignment. Each notification is keyed by a stable requirement/SRU/assignment tuple and links to the AI card, relevant Air/Sea Asset Allocation tab, operation decision popup, or Search Pattern tab. Items are derived from current authoritative state, so reopening/recalculation does not append duplicate records. Automatically linked values remain outside the decision count.

## Remaining gaps

Notifications currently have pending state only while their underlying requirement remains unresolved. The app does not yet persist a full lifecycle record with case/scenario/search-plan IDs, resolver identity, or statuses such as APPROVED/SUPERSEDED. The Operation Group popup still edits its own authoritative values. Search Pattern source ownership differs between the global pattern worksheet and per-SRU allocation plan and needs consolidation before removing either UI. Full source-of-truth acceptance remains `NOT_VALIDATED`.

AusSAR was not modified.
