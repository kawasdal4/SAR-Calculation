# Search Area Orientation Validation

- Existing consumer: `buildIamsarMapOverlay` reads `ea.orientation` and passes it to the IAMSAR area geometry engine.
- The decision center previously counted a blank orientation as a pending user decision.
- The badge now excludes orientation because it is a datum/geometry source or derived value, rather than an owned notification decision.
- The underlying orientation input, persistence and geometry calculation are unchanged in this patch; automatic derivation from predicted movement is not implemented here.
- Validation status: static consumer inspection only; no independent geometric computation was run.
