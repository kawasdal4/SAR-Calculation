# Independent IAMSAR validation

Separate, dependency-free Python reference checks. `fixtures.json` records deterministic inputs and expected values. `export.ts` imports production code only to export application outputs; `reference.py` and its tests use their own WGS-84 Vincenty, local azimuthal-equidistant conversion, polygon clipping, and CSC calculations. The reference engine imports no production calculations.

The report generator also writes `APPENDIX_Q_REGISTRY.json` (printed-source values kept apart from full-precision recalculations) and `GEOMETRY_DIAGNOSTICS.json` (every PS waypoint and segment comparison). Review statuses are deliberately conservative; software fixture matches are not operational clearance. Appendix Q source facts Q-1 through Q-13 were transcribed from the 2022 Vol II PDF, but chart lookups Q-6/Q-7 and Q-13 Monte Carlo results remain marked as not independently reproduced.

Run from repo root:

```powershell
npx --yes bun tools/independent-iamsar-validation/export.ts
python -m unittest discover -s tools/independent-iamsar-validation -p 'test_*.py' -v
python tools/independent-iamsar-validation/report.py
```

Numerical tolerances are software comparison tolerances, separate from operational navigation/source uncertainty. See `VALIDATION_REPORT.md` for validated and not-validated scope. Nothing in this harness grants clearance or silently changes planner inputs.
