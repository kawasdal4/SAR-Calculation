# Worksheet Change Propagation Report

- Form values are already shared through the IAMSAR form store and live update bridge.
- Asset Allocation persistence dispatches change events; `useIamsarAssetAllocSnapshot` refreshes Zta results when allocations change.
- Search Object confirmation writes `id.searchObject` through the AI bridge; sweep-width lookups consume that shared key.
- New notifications read those existing sources rather than storing operational copies.
- Pattern/SRU assignment ownership still spans Search Pattern and Asset Allocation plan storage. Full stale marking, case/scenario isolation, and end-to-end propagation after every decision were not verified. Status: `NOT_VALIDATED`.
