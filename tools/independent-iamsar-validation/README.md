# Independent IAMSAR validation

Separate, dependency-free Python reference checks. `fixtures.json` records deterministic inputs and expected values. `export.ts` imports production code only to export application outputs; `reference.py` and its tests use their own WGS-84 Vincenty, local azimuthal-equidistant conversion, polygon clipping, and CSC calculations. The reference engine imports no production calculations.

Run from repo root:

```powershell
npx --yes bun tools/independent-iamsar-validation/export.ts
python -m unittest discover -s tools/independent-iamsar-validation -p 'test_*.py' -v
python tools/independent-iamsar-validation/report.py
```

Numerical tolerances are software comparison tolerances, separate from operational navigation/source uncertainty. See `VALIDATION_REPORT.md` for validated and not-validated scope. Nothing in this harness grants clearance or silently changes planner inputs.
