"""Batch 6 golden — nilai ekspektasi untuk tests/methods/iamsarBatch6.test.ts.
Run with python3 -I. Print nilai persis (repr float) untuk dikunci di test.
Sumber: instruksi IAMSAR Vol II App. M (M-1..M-10, M-21) — tanpa input karangan.
"""
from fractions import Fraction

# ---- Table M-1 (M-9) verbatim hlm 427 ----
M1 = [
    (0.27, ["I"], [11]), (0.33, ["G"], [9]), (0.43, ["E"], [7]), (0.50, ["J"], [12]),
    (0.60, ["H", "C"], [10, 5]), (0.75, ["F"], [8]), (0.82, ["I"], [11]),
    (1.00, ["J", "G", "D", "A"], [12, 9, 6, 3]), (1.20, ["H"], [10]), (1.29, ["E"], [7]),
    (1.36, ["I"], [11]), (1.50, ["J", "F", "B"], [12, 8, 4]), (1.67, ["G"], [9]),
    (1.80, ["H", "C"], [10, 5]), (1.91, ["I"], [11]), (2.00, ["J", "D"], [12, 6]),
    (2.14, ["E"], [7]), (2.25, ["F"], [8]), (2.33, ["G"], [9]), (2.40, ["H"], [10]),
    (2.45, ["I"], [11]), (2.50, ["J"], [12]),
    (3.00, list("ABCDEFGHIJ"), [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
]

# ---- Table M-2 (M-10) verbatim hlm 428 ----
M2 = {"A": 2.00, "B": 1.50, "C": 1.20, "D": 1.00, "E": 0.86, "F": 0.75,
      "G": 0.67, "H": 0.60, "I": 0.55, "J": 0.50}

# ---- Figure M-13 (M-21) verbatim hlm 439 ----
XSEC = {
    "A": [11.9, 76.1, 11.9], "B": [3.9, 46.1, 46.1, 3.9],
    "C": [1.7, 22.3, 52.0, 22.3, 1.7],
    "D": [0.9, 11.0, 38.1, 38.1, 11.0, 0.9],
    "E": [0.6, 5.9, 24.2, 38.6, 24.2, 5.9, 0.6],
    "F": [0.4, 3.5, 15.0, 31.1, 31.1, 15.0, 3.5, 0.4],
    "G": [0.3, 2.2, 9.5, 22.8, 30.5, 22.8, 9.5, 2.2, 0.3],
    "H": [0.2, 1.5, 6.2, 16.1, 26.0, 26.0, 16.1, 6.2, 1.5, 0.2],
    "I": [0.2, 1.0, 4.2, 11.4, 20.6, 25.2, 20.6, 11.4, 4.2, 1.0, 0.2],
    "J": [0.1, 0.8, 2.9, 8.1, 15.9, 22.2, 22.2, 15.9, 8.1, 2.9, 0.8, 0.1],
}


def nearest(fsa):
    # Epsilon 1e-9 (paritas engine TS): seri presisi-desimal → baris lebih awal.
    best_i, best_d = None, None
    for i, (f, _, _) in enumerate(M1):
        d = abs(fsa - f)
        if best_d is None or d < best_d - 1e-9:
            best_i, best_d = i, d
    return M1[best_i], best_i, best_d


print("== 1. Lookup Table M-1 nearest ==")
for fsa in (0.56, 0.55, 1.0, 3.5, 2.0, 0.27, 0.1):
    (f, letters, widths), i, d = nearest(fsa)
    print(f"fsa={fsa!r} -> row {f} idx {i} dist {d!r} letters={letters} widths={widths} default={letters[0]}")

print("\n== 2. computeIamsarMapPrep golden ==")
cases = [
    ("point", 2.5, 15, None, None, None),
    ("point+choice D", 2.0, 4, None, None, "D"),
    ("point H", 1.0, 2.4, None, None, None),
    ("line", 2.5, 15, 30, 8, None),
]
for name, e, w, ln, dv, choice in cases:
    ra = w / 2
    fsa = ra / e
    (f, letters, widths), i, _ = nearest(fsa)
    letter = choice if choice in letters else letters[0]
    cw = M2[letter] * e
    size = widths[letters.index(letter)]
    cellL = ln / dv if ln and dv else None
    print(f"{name}: E={e} W={w} -> Ra={ra!r} fsa={fsa!r} row={f} letter={letter} "
          f"factor={M2[letter]!r} cellW={cw!r} size={size} div={dv} cellL={cellL!r}")

print("\n== 3. Cross-sections M-21 ==")
for k, v in XSEC.items():
    s = round(sum(v), 10)
    pal = v == v[::-1]
    print(f"{k}({len(v)}): sum={s!r} palindrome={pal} first={v[0]} last={v[-1]}")
print("C == Figure M-1 [1.7,22.3,52.0,22.3,1.7]:", XSEC["C"] == [1.7, 22.3, 52.0, 22.3, 1.7])
print("F[0] (visual verify):", XSEC["F"][0], "F sum:", round(sum(XSEC["F"]), 10))

print("\n== 4. buildLineDatumMap C div 8 ==")
div = 8
cells = [Fraction(str(p)) / div for p in XSEC["C"]]
r0 = [float(c) for c in cells]
print("row0 repr:", [repr(x) for x in r0])
print("row0 toFixed2:", [f"{x:.2f}" for x in r0])
print("sum cells %:", float(sum(cells)), "-> fixed2:", f"{float(sum(cells)):.2f}")
print("n cells:", div * len(XSEC["C"]))

print("\n== 5. M-7 area uniform ==")
for n in (8, 3, 5, 12):
    print(f"cells={n}: POC={100/n!r} -> {100/n:.2f}%")

print("\n== 6. Konsistensi Table M-2 vs 6/size (pembulatan cetak) ==")
size_of = {l: len(v) for l, v in XSEC.items()}
for l, f in M2.items():
    exact = 6 / size_of[l]
    print(f"{l}: printed={f} exact={exact!r} diff={abs(f-exact)!r} ok<=0.005: {abs(f-exact) <= 0.005}")
