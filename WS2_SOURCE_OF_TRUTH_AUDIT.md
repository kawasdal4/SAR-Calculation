# WS2 Source-of-Truth Audit

| Field | Source | WS2 mode |
|---|---|---|
| Assignment, sub-area, facility | Existing Zta / Asset Allocation match | Read-only |
| Search environment | `zta.cN.searchEnvironment`, fallback `zta.searchEnvironment` | Read-only routing gate |
| Search object | Datum/case source (`id.searchObject`, `lw.entry`) | Read-only; unmappable values fail closed |
| Aircraft search altitude and speed | Matching Zta/Asset Allocation assignment | Read-only; required for N-5/N-6/N-8 |
| Visibility | Shared Search Conditions (`zta.visNm`) | Read-only; out-of-column values require documented planner selection |
| Search-time wind and sea state | Shared Search Conditions (`zta.windSpeedKts`, `zta.seaStateM`) | Read-only; no historical drift fallback |
| Weather category | N-7 candidate from search-time conditions; conflicting categories require review | Planner review only when needed |
| Fatigue | Per-SRU WS2 planner assessment | One planner input; not assessed blocks W |
| N-4 classification | Per-assignment planner confirmation | One confirmation with rationale for merchant-vessel N-4 |
| Land object/height/visibility/terrain | Existing Land worksheet plus shared AI values when explicitly supplied | Not read or calculated by WS2 |

WS2 calculation boundary: Wu lookup × N-7 fw × aircraft N-8 fv (or vessel fv=1) × ff. No OSE, T, S, Z or Zta calculation remains in the WS2 resolver. Land N-9/N-10 is calculated only by the Land panel. If no environment is selected or the applicable worksheet has not produced W, the profile assembler passes a blank authoritative W and Zta does not fall back to legacy factor multiplication.
