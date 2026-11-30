# WS2 Maritime Lookup Validation

WS2 now accepts only the maritime environment. An assignment explicitly marked Land returns `land-route-required` before any N-4/N-5/N-6 lookup. Facility type selects N-4 (merchant vessel), N-5 (helicopter) or N-6 (fixed wing); N-7 applies to maritime weather; N-8 applies to aircraft speed; vessel fv is 1.0.

The resolver rejects missing object, visibility, altitude, weather, fatigue, unconfirmed N-4 classification, missing aircraft speed, and out-of-range speed. Actual visibility outside printed columns requires planner choice and rationale; no extrapolation occurs. Wind/sea disagreement requires planner review. The dedicated Land component exclusively performs N-9/N-10 lookup.

Validation: TypeScript check passed. Focused Bun tests could not run because `bun` is not installed/on PATH in this environment. See `WS2_FINAL_VALIDATION_REPORT.md` for test status and limitations.
