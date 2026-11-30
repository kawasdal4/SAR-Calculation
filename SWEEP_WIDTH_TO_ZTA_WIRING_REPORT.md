# Sweep Width to Zta Wiring Report

## One authoritative source per assignment

- Assignment environment is resolved from `zta.cN.searchEnvironment`, then the common environment fallback.
- Land: `IamsarLandSearchPanel` owns N-9 Wu, N-10 ft, fv=1.0, ff and final W. It writes `land.w.zta.cN` plus `land.meta.zta.cN` only for a named facility in Land environment.
- Maritime: WS2 owns its applicable N-4/N-5/N-6, N-7, N-8, ff and W. It writes the assignment-keyed `ws2.w.*` and `ws2.meta.*` values.
- Zta chooses the key matching the assignment environment. When environment or matching W is missing, it sends an explicit blank authoritative source to the engine, blocking stale or legacy factor recomputation.
- The Zta engine consumes external W without multiplying ft/fw, fv or ff again. It retains the existing L-1 one-decimal display/area convention before calculating Z.
- OSE, daylight, T, Z and total Zta remain in their existing Zta/Asset Allocation workflow.

## AI Assistant

`set_fields` now has a dedicated `land` target for object, height, actual visibility, terrain category, fatigue, and Zta column/SRU. Applying these values writes the shared IAMSAR form store; matching by SRU name is attempted against Zta designation/facility. If unmatched, a popup reports that W has not been assigned. The `ws2` target accepts `searchEnvironment`; the environment is applied per Zta column when SRU name matches, otherwise to the common fallback. AI weather observations require planner confirmation before writing shared search-time conditions.

## Lineage check

`tests/methods/iamsarSweepWidthLineage.test.ts` compares N-9 Wu, N-10 ft, fv, ff, pre-round W, W calculation ID, T, Z and Zta count. It also checks that an empty external W blocks the old factor route. The test was authored but not executed because Bun is unavailable. TypeScript check passed.
