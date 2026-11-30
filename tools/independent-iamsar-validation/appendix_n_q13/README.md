# appendix_n_q13 — Independent Validation of Appendix N Digitization & Appendix Q-13 Monte Carlo

Independent validation harness for IAMSAR Vol II (2022) Appendix Q-6, Q-7,
Q-13 and supporting Appendix N figures (N-1, N-2 selection, N-3, N-10).
**Imports no production code.** Sources are read directly from
`upload/iamsar 2022 vol 2.pdf`.

## Status vocabulary

`PASS` · `REVIEW_REQUIRED` · `NOT_VALIDATED` · `STATISTICAL_RECONSTRUCTION` ·
`SOURCE_DISCREPANCY` · `DIGITIZATION_UNCERTAINTY` ·
`OBJECT CATEGORY MAPPING REQUIRED`

## Run order

```
python3 scripts/digitize_n1.py        # Figure N-1 -> Q-6 wind current
python3 scripts/digitize_n2.py        # Figure N-2 -> liferaft/PIW catalogue
python3 scripts/digitize_n3.py        # Figure N-3 -> Q-7 mapping + discrepancy
python3 scripts/digitize_n10.py       # Figure N-10 -> POD @ C=0.70
python3 scripts/extract_q13.py        # Q-13 plotted dots/rectangle -> POC
python3 scripts/q6_q7_branches.py     # Q-7 three-branch recalculation vs Q-3
python3 scripts/monte_carlo_q13.py    # statistical reconstruction + seeds + records
python3 scripts/test_mc_validation.py # MC-01..MC-12 (first-generation battery)
python3 scripts/test_n_q67_mc.py      # master battery: N1-N7, Q6-1..4, Q7-1..8, MC-01..15
python3 scripts/build_registries.py   # registries (preserves printed values)
```

Corrective round (2026-11-27, Phase 1-8):

```
python3 scripts/audit_n3_curve_mapping.py     # Phase 1: N-3 C3/C4 + leader/brace audit
python3 scripts/audit_n3_visual_evidence.py   # Phase 1: brace tips + evidence crops
python3 scripts/audit_production_leeway.py    # Phase 2: leewayN.ts audit (read-only)
python3 scripts/audit_q13_rectangles.py       # Phase 3: six-area reconciliation
python3 scripts/monte_carlo_q13_v2.py         # Phase 4+7: Model B2 + 100 seeds + CSV
python3 scripts/poc_boundary_uncertainty.py   # Phase 5: budget + three-way classification
python3 scripts/n10_pod_uncertainty.py        # Phase 6: N-10 POD budget
python3 scripts/update_core_deliverables.py   # Phase 8: refresh core JSON deliverables
```

Production comparison (Phase 6) is executed OUTSIDE the independent harness by
`scripts/production_compare*.ts` (bun, read-only imports from
`src/methods/iamsar/`); its outputs are recorded in the registry
(`productionValue` fields) and in APPENDIX_N_Q13_FINAL_VALIDATION_REPORT.md.

Final deliverable: `APPENDIX_N_Q13_FINAL_VALIDATION_REPORT.md`.

Dependencies: `pymupdf`, `numpy`, `matplotlib` (system Python 3).

## Headline findings

* **Q-6 PASS** — wind current digitized 1.1328 ± 0.0184 kt vs printed 1.13 kt;
  set 044°T = 014°T + 30° divergence (northern hemisphere rule).
* **Q-7 SOURCE_DISCREPANCY (3 findings)** —
  1) printed line 3 (1.13 kt) is not reproducible from any applicable fishing
     vessel curve on N-3 (Commercial group line reads 1.279 kt; 1.13 matches the
     inapplicable "Skiff, flat-bottom" line and equals Q-6's wind current),
  2) printed line 6a/6b (1.3 kt) conflicts with the K-29 instruction
     ("speed from line 3"),
  3) printed LWe 0.3 kt matches no bracket ([0.25]/[0.1]/[0.35]).
  Category mapping for the side trawler: OBJECT CATEGORY MAPPING REQUIRED.
  Three-branch recalculation: only the printed 1.3 kt branch reproduces Q-3.
* **Q-13 REVIEW_REQUIRED + STATISTICAL_RECONSTRUCTION** — plotted-figure
  containment gives 707/1000 = 70.7% vs printed 70.8% (one dot on the
  rectangle edge); POD digitized 50.46% (normal curve) vs printed 50.2% = PASS;
  POS 70.8×50.2 = 35.5416% → 35.5% vs printed 35.6%; plotted rectangle area
  7316 NM² disagrees with 7343 / 7383 / 7418.9 / 7403.5. Reconstruction
  (2 models, seed 42, 40-seed sensitivity) brackets the printed POC without
  tuning. Printed IAMSAR values are never modified.

## Deliverables (in this directory)

| File | Content |
|---|---|
| `APPENDIX_N_DIGITIZATION.json` | combined digitization registry |
| `APPENDIX_N_DIGITIZATION_REPORT.md` | digitization report (Q-6/Q-7 focus) |
| `Q13_MONTE_CARLO_VALIDATION.md` | Q-13 Monte Carlo validation report |
| `data/` | per-figure JSON evidence (calibration, curves, containment) |
| `plots/` | calibration/digitization/reconstruction plots |
| `results/` | branch results, master test battery (N/Q6/Q7/MC-01..15), replication JSON (1,500 sample records per model) |
| `APPENDIX_N_Q13_FINAL_VALIDATION_REPORT.md` | final validation report (6 value classes, full status vocabulary, unresolved issues) |

The upstream `../APPENDIX_Q_REGISTRY.json` is updated additively
(`independentRecalculatedValue`, `reviewStatus`, `independentNote`); the
`iamsarPrintedValue` fields are never changed.
