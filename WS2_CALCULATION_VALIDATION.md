# WS2 Calculation Validation

**Status: NOT_VALIDATED** — no claim is made that the full acceptance set or independent IAMSAR reference checks passed.

The repository contains reusable calculation engines:

- Appendix L-1: `src/methods/iamsar/engine/ztaL1.ts` (T = 0.85 × min(OSE, daylight), W and Z per column, Zta aggregation, ETA/sunset/daylight derivation).
- Appendix L-7/L-8: `src/methods/iamsar/engine/eaL7.ts` (fZ, Zr/Zrc, fs, Ro/Ao/Co, So per facility, S and adjusted search areas).
- Appendix N lookup: `src/methods/iamsar/sweepWidthN.ts` and `src/methods/iamsar/ztaLookup.ts`.

The standalone WS2 currently recomputes subsets of L-1/L-7 in `src/lib/sar/iamsarWs2State.ts`. This creates two calculation paths and its manual fields can diverge from the canonical worksheet engines. The canonical engines should be the single source for reported Zta, fs and final S.

| Formula / relationship | Repository implementation | Validation status |
|---|---|---|
| W = Wu × fw × fv × ff | `computeCorrectedSweepWidthZta` / N lookup | NOT_VALIDATED against manual source in this change |
| T = 0.85 × min(OSE, daylight remaining) | `computeSearchEnduranceH` used by L-1 | Existing implementation; acceptance cases not run |
| Z = V × T × W | L-1 Zta engine | Existing implementation; acceptance cases not run |
| Zta = sum of active facility Z values | L-1 aggregation | Existing implementation; assignment deduplication not verified |
| L-7 effort/allocation formulas | `computeIamsarEa` | Existing implementation; graph sources not rechecked |
| Final S to Search Pattern | existing asset-pattern wiring references L-7 line 10 | End-to-end propagation not verified here |

The input fixture in the prompt intentionally leaves altitude, OSE interpretation, ETA/sunset/daylight, visibility policy, and vessel classification unresolved. These must stay unresolved in any deterministic run; the system must not manufacture PASS values from defaults.
