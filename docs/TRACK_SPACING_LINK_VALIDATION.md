# Track Spacing Link Validation

- Existing consumers: Effort Allocation values `ea.c1.s`…`ea.c5.s` are read by asset allocation and search-area/pattern workflows.
- The decision center copied `ea.c1.s` into pattern state when opening/saving and also allowed pattern S to be entered independently.
- Blank S no longer increments the generic decision badge, so missing allocation is not presented as a user decision.
- The duplicate editable input and stale-value/link behavior remain outside this notification-only patch and require separate implementation.
- Validation status: source/consumer search; per-SRU link equivalence and freshness were not executed.
