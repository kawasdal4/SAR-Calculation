# Q-13 RECTANGLE AREA RECONCILIATION — six values, coordinate-based audit

**Audit type:** Corrective Phase 3 · **Date:** 2026-11-27
**Script:** `scripts/audit_q13_rectangles.py` · Results: `results/Q13_RECTANGLE_RECONCILIATION.json`
**Coordinate frame:** X = NM east of IP, Y = NM north of IP (same as Figure Q-13)
**Sources re-read from print:** Q-11 page (printed `7,403.5`, `R = 34.7`, partial sums
`2983.5 + 4420`), Q-12 page (printed dimensions `107` and `69`), Q-13 legend
(`Area 7,343 NM2`, `POC 70.8%`, `Coverage 0.70`, `POD 50.2%`, `POS 35.6%`, 500 dots per
colour). Printed pages: Q-11/PDF 495, Q-12/PDF 496, Q-13/PDF 497.

---

## 1. The six values (all preserved, none overwritten)

| ID | Value (NM²) | Class | Source / derivation | Status |
|---|---:|---|---|---|
| A-1 | **7,316.04** | DIGITIZED_VALUE | shoelace area of the vector-extracted plotted quad (Q-13 figure, PDF 497); drawn sides **105.739 × 69.188 NM**, long-axis bearing 104.23°T, rotation −14.23° from east | used for Monte Carlo containment (see policy) |
| A-2 | **7,343** | PRINTED_VALUE | Q-13 legend "Area 7,343 NM2" | source of record for Q-13 |
| A-3 | **7,383** | DERIVED_PRINTED | Q-12 printed rounded dimensions 107 × 69 | planning value |
| A-4 | **7,417.7** (DD 37.483 from printed drift vectors) / 7,408.2 (DD 37.346 from rounded 0.1′ datums) / 7,418.9 (DD 37.5 MC value) | INDEPENDENT_CALCULATED | (2R+DD)×2R with printed R = 34.7; three DD variants kept — the worksheet's DD itself carries the line-3/line-6 discrepancy (§3) | formula reference |
| A-5 | **7,403.5** | PRINTED_VALUE | Q-11 Total adjusted search area (printed sum 2983.5 + 4420) | planning value |
| A-6 | **7,424.14** | DERIVED_MODEL | polygon `rectangle_nominal_Q12` transformed in `monte_carlo_q13.py` | sensitivity rectangle only |

## 2. Coordinate-based geometry (recomputed from vertices, no expected values)

### rectangle_plotted_from_figure
| Property | Value |
|---|---|
| Side lengths (NM) | 69.1882, 105.7394, 69.1897, 105.7411 |
| Side bearings | 014.130°T, 284.234°T, 194.131°T, 104.234°T |
| Opposite-side parallelism | 179.999° / 180.000° (0.001° and 0.000° deviation) — the drawn figure IS a true rectangle |
| Adjacent perpendicularity deviation | 0.103–0.104° on all four corners |
| Polygon area (shoelace) | 7,316.044 NM² |
| Closure | closed by construction (wraparound side included above) |
| Centre | (32.757, 34.162) NM |
| Length / width axis | 105.739 / 69.188 NM |
| Rotation | −14.23° from east (long axis 104.23°T — aligned with the L→R datum bearing) |
| Area uncertainty | vertex perturbation 4,000 draws, σ_vertex = 0.883 NM (= max axis-calibration residual 0.421 pt × scale 1.1697 NM/pt, both axes): **SD 108 NM², 95 % interval [7,105 – 7,528] NM²** |

**Reconciliation statement:** printed A-2 (7,343) lies INSIDE A-1's digitization interval
(+0.25 SD from the plotted value). The drawn rectangle (105.74 × 69.19) is slightly
smaller than the Q-12 planning dimensions (106.9 × 69.4 full precision; 107 × 69
rounded) — a worksheet-vs-figure internal difference of the printed manual itself. All
values stay separate; nothing is forced.

### rectangle_nominal_Q12 (model-derivative)
| Property | Value |
|---|---|
| Side lengths (NM) | 106.9381 × 69.4246 (all four) |
| Side bearings | 104.039°T / 014.039°T / 284.039°T / 194.039°T |
| Parallelism / perpendicularity | exactly 180° / 0.000° (constructed quad) |
| Polygon area | 7,424.135 NM² |
| Centre | (33.035, 34.150) NM — 0.28 NM from the plotted-quad centre |
| Rotation | −14.04° from east |

**Why A-6 ≠ A-4 (7,424.14 vs 7,418.86):** the transformed polygon scales its axes by the
ACTUAL datum separation used by the model (37.513 NM, from the full-precision Q-3 drift
vectors) while the formula variant uses the rounded DD = 37.5: scale factor
37.513/37.5 = 1.000356 → area factor 1.000712 → 7,418.86 × 1.000712 = 7,424.14
(difference +5.28 NM², fully explained). Not an error in the shoelace computation.

## 3. DD provenance note (feeds A-4)

| DD variant | Value | Derivation |
|---|---:|---|
| Rounded worksheet value | 37.5 NM | printed L/R datum separation as carried in the MC script |
| From printed 0.1′ datums | 37.346 NM | Δφ 9.1′, Δλ 45.8′ × cos φ̄ |
| From printed drift vectors | 37.483 NM | 021°T/2.213 kt and 060°T/3.154 kt × 18.75 h |

The spread (37.35–37.50 NM) is the datum-position rounding of the printed worksheet and
is preserved as-is (ties into the open `WORKSHEET_INSTRUCTION_DISCREPANCY` on Q-7 lines
3/6, not force-reconciled).

## 4. Policy for the Monte Carlo reconstruction

The POC containment tests use **A-1 (rectangle_plotted_from_figure)** because the Q-13
figure itself defines its Monte Carlo result (708/1,000 dots inside the DRAWN rectangle,
printed POC 70.8 %). The planning values A-2/A-3/A-4/A-5 are never substituted for it,
and the nominal rectangle A-6 is a sensitivity scenario only (reported separately in
`Q13_MONTE_CARLO_REPLICATION.json` as `POC_pct_nominal_rect`).

## 5. Statuses

`A-1 DIGITIZATION_UNCERTAINTY` · `A-2 SOURCE` · `A-3 SOURCE` · `A-4 SOURCE_DISCREPANCY
vs A-5 — preserved` · `A-5 SOURCE` · `A-6 MODEL_DERIVED (sensitivity only)`.
No `MATCH` is claimed between A-1 and A-2; the agreement statement is bounded by the
digitization interval above.
