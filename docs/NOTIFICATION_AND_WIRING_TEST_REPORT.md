# Notification and Wiring Test Report

## Static checks performed

- Inspected Search Object confirmation and shared form update path.
- Inspected IAMSAR Air/Sea Asset Allocation import/persistence model and per-SRU plans.
- Inspected Zta asset-allocation snapshot refresh and form engine sources.
- Confirmed new notifications are computed from current source state with stable requirement keys and do not append duplicate records.
- ESLint on changed React components: passed.
- TypeScript `--noEmit`: passed.
- `git diff --check` and JSON parse of notification mapping: passed.

## Not run / not proven

- UI behavior, click-through routes, persistence/reload and active-case isolation.
- Required notification lifecycle tests and duplicate import tests.
- PK-TAL case initialization.
- Existing Bun test runner is unavailable in the environment (`bun` command not recognized).
- Full W/OSE/T/85%/Z/Zta calculation lineage and per-SRU inclusion checks.
- End-to-end downstream propagation after resolving each notification.

Statuses: `SOFTWARE_VERIFICATION_PASSED` (static lint/typecheck only); `NOTIFICATION_WORKFLOW_VALIDATED=PARTIAL`; `WORKSHEET_WIRING_VALIDATED=NOT_VALIDATED`; `CALCULATION_LINEAGE_VALIDATED=NOT_VALIDATED`; `PERSISTENCE_VALIDATED=NOT_VALIDATED`.
