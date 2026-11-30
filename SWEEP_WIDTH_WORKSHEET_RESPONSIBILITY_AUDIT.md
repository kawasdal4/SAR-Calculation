# Sweep Width Worksheet Responsibility Audit

## Scope

Audited WS2, Land Search, Zta, Air/Sea Asset Allocation, assignment matching, Search Conditions and Effort Allocation in the IAMSAR profile.

## Responsibility and source of truth

| Value/calculation | Authoritative owner | Consumer |
|---|---|---|
| Maritime Wu | WS2, N-4 merchant vessel / N-5 helicopter / N-6 fixed wing | Zta |
| Maritime fw | WS2, N-7 | Zta |
| Maritime fv | WS2, N-8 aircraft; vessel 1.0 | Zta |
| Land Wu | Land worksheet, N-9 | Zta |
| Land ft | Land worksheet, N-10, keyed by object and terrain | Zta |
| Fatigue ff | Per-assignment planner assessment in the responsible sweep-width worksheet | Zta consumes final W |
| OSE / V | Existing applicable Air/Sea Asset Allocation and Zta assignment linkage | Zta |
| Daylight / T / Z / Zta | Existing Zta workflow | Effort Allocation |
| Datum inputs, fs and area allocation | Existing Datum / Effort Allocation worksheets | No WS2 calculation |

Search object, visibility, weather and altitude are read from shared IAMSAR store/assignment values where available. Land table choices and terrain remain in the existing Land worksheet. Assignment-scoped environment (`zta.cN.searchEnvironment`) takes precedence over the legacy global environment.

## Wiring defects found and corrected

- Land panel previously held its selections only in React local state and did not publish W to Zta.
- Zta previously only read the maritime WS2 W key for asset-matched columns; Land results had no corresponding key.
- AI `set_fields` had no dedicated Land worksheet target.
- WS2 calculation resolver contained N-9/N-10 logic, duplicating the dedicated Land worksheet.
- Zta could fall back to legacy row 8/9/10 factors while a selected environment had no valid external W.

Land now writes per-Zta-column W and calculation provenance. Zta chooses one source by assignment environment and suppresses legacy factor recomputation when an environment is selected but its external W is missing. AI can apply `land` fields and routes by SRU name or an explicit Zta column. WS2 is maritime-only.

## Remaining scope limits

The current allocation model has no first-class land SRU Assignment ID. Land identity is mapped to a Zta facility column (with a stable `zta.cN` key) and SRU name matching. A schema-level assignment ID migration is outside these changes. Mixed environments are supported through per-column environment, but require that facility identity and environment are set in Zta.
