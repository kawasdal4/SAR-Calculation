"""Batch 5 golden — verifikasi independen registry + chain peta standar.

Ekstrak ulang grid A & C dari PDF Vol II (jalur terpisah dari generator),
jalankan matematika chain per sel (baris 13 L-28 + catatan parsial L-30),
cetak nilai golden 8-10 desimal untuk tests/methods/iamsarBatch5.test.ts.
Run with python3 -I.
"""
import fitz
import json
from collections import defaultdict

DOC = "upload/iamsar 2022 vol 2.pdf"
H = 898.583
doc = fitz.open(DOC)

GRIDS = [
    ("A", 429, "M-11", "M-3"), ("B", 430, "M-12", "M-4"), ("C", 431, "M-13", "M-5"),
    ("D", 432, "M-14", "M-6"), ("E", 433, "M-15", "M-7"), ("F", 434, "M-16", "M-8"),
    ("G", 435, "M-17", "M-9"), ("H", 436, "M-18", "M-10"), ("I", 437, "M-19", "M-11"),
    ("J", 438, "M-20", "M-12"),
]


def extract(letter, pno):
    page = doc[pno - 1]
    v, h = defaultdict(float), defaultdict(float)
    for d in page.get_drawings():
        for item in d["items"]:
            if item[0] == "l":
                p1, p2 = item[1], item[2]
                if 80 <= p1.x <= 580 and 80 <= p1.y <= 780 and 80 <= p2.x <= 580 and 80 <= p2.y <= 780:
                    if abs(p1.x - p2.x) < 0.6 and abs(p1.y - p2.y) > 15:
                        v[round(p1.x, 2)] += abs(p1.y - p2.y)
                    elif abs(p1.y - p2.y) < 0.6 and abs(p1.x - p2.x) > 15:
                        h[round(p1.y, 2)] += abs(p1.x - p2.x)
            elif item[0] == "re":
                r = item[1]
                if 80 <= r.x0 and r.x1 <= 580 and 80 <= r.y0 and r.y1 <= 780 and r.width > 15 and r.height > 15:
                    v[round(r.x0, 2)] += r.height; v[round(r.x1, 2)] += r.height
                    h[round(r.y0, 2)] += r.width; h[round(r.y1, 2)] += r.width

    def cluster(coords):
        out = []
        for c in sorted(coords):
            if out and c - out[-1][-1] < 2.0:
                out[-1].append(c)
            else:
                out.append([c])
        return [max(g, key=lambda c: coords[c]) for g in out]

    def run(lines):
        step = lines[1] - lines[0]
        res = [lines[0], lines[1]]
        for c in lines[2:]:
            if abs((c - res[-1]) - step) < 0.6:
                res.append(c)
            else:
                break
        return res

    xs, ys = run(cluster(v)), run(cluster(h))
    n = len(xs) - 1
    words = [w for w in page.get_text("words") if w[4].endswith("%")]
    mat = [[None] * n for _ in range(n)]
    total = 0.0
    for r in range(n):
        for c in range(n):
            bx0, bx1 = xs[c], xs[c + 1]
            by0, by1 = ys[r], ys[r + 1]
            hit = [w for w in words
                   if bx0 - 1 <= (w[0] + w[2]) / 2 <= bx1 + 1 and by0 - 1 <= (w[1] + w[3]) / 2 <= by1 + 1]
            assert len(hit) == 1, f"{letter} r{r}c{c}: {len(hit)}"
            mat[r][c] = float(hit[0][4][:-1])
            total += mat[r][c]
    return n, mat, round(total, 2)


print("=== FAKTA REGISTRY (kunci kontrak uji) ===")
facts = {}
for letter, pno, plabel, fig in GRIDS:
    n, mat, tot = extract(letter, pno)
    assert len(mat) == n and all(len(r) == n for r in mat)
    facts[letter] = {"n": n, "total": tot, "label": plabel, "fig": fig, "page": pno}
    print(f"{letter}: {n}x{n} Σ={tot}%")
    if letter in ("A", "C"):
        print("  matriks:")
        for row in mat:
            print("   ", row)

# ---- Skenario golden: grid C 5×5, 3 hari ----
nC, matC, totC = extract("C", 431)
assert nC == 5
assert matC[2][2] == 27.05 and matC[1][2] == 11.59 and matC[2][1] == 11.59
assert matC[0][0] == 0.03 and matC[1][1] == 4.97 and matC[2][0] == 0.88

c1 = [(2, 2), (1, 2), (3, 2)]
c2 = [(2, 1), (2, 3)]
c3 = [(0, 0), (0, 4), (4, 0), (4, 4)]
FRAC_C3 = 0.5
pod_days = [{1: 0.55}, {1: 0.73, 2: 0.35}, {3: 0.80}]
assign = {}
for cell in c1: assign[cell] = (1, 1.0)
for cell in c2: assign[cell] = (2, 1.0)
for cell in c3: assign[cell] = (3, FRAC_C3)

vals = {}
for (r, row) in enumerate(matC):
    for (c, pct) in enumerate(row):
        vals[(r, c)] = []

for k, pods in enumerate(pod_days, start=1):
    for cell in vals:
        prev = matC[cell[0]][cell[1]] / 100 if k == 1 else vals[cell][-1]
        sub, frac = assign.get(cell, (None, 1.0))
        pod = pods.get(sub) if sub else None
        if pod is None:
            vals[cell].append(prev)
        else:
            vals[cell].append(prev * (1 - frac * pod))

day_tot = [sum(vals[(r, c)][k] for r in range(5) for c in range(5)) for k in range(3)]

print("\n=== GOLDEN CHAIN GRID C (3 hari) ===")
print(f"Σ init (pocOld hari 1, 3 desimal form): {totC/100:.10f} → planner isi {round(totC/100,4)}")
for k in range(3):
    print(f"Σ hari {k+1} (totalOut): {day_tot[k]:.10f}  → pocNew planner 4 des = {round(day_tot[k],4)}")
print(f"pusat (2,2): d1 {vals[(2,2)][0]:.10f} d2 {vals[(2,2)][1]:.10f} d3 {vals[(2,2)][2]:.10f}")
print(f"(1,2) c1: d1 {vals[(1,2)][0]:.10f} d2 {vals[(1,2)][1]:.10f} d3 {vals[(1,2)][2]:.10f}")
print(f"(2,1) c2: d1 {vals[(2,1)][0]:.10f} d2 {vals[(2,1)][1]:.10f} d3 {vals[(2,1)][2]:.10f}")
print(f"sudut (0,0) f=0.5: d1 {vals[(0,0)][0]:.10f} d2 {vals[(0,0)][1]:.10f} d3 {vals[(0,0)][2]:.10f}")
print(f"tetap (0,1): d1 {vals[(0,1)][0]:.10f} d3 {vals[(0,1)][2]:.10f}")

# mismatch: planner salah catat pocNew hari 1 = 0.7
print(f"\nmismatch: Σ d1 {day_tot[0]:.6f} vs pocNew 0.700 → |diff| {abs(day_tot[0]-0.7):.6f} > 5e-3 → mapMismatch TRUE")

# bukti JSON
bukti = {
    "skenario": "grid C (5x5, Figure M-5, hlm 431) — 3 hari; c1=(2,2),(1,2),(3,2) POD 0.55/0.73; c2=(2,1),(2,3) POD 0.35 (hari 2); c3=sudut f=0.5 POD 0.80 (hari 3)",
    "gridC": {"size": nC, "printedTotalPct": totC, "matrix": matC},
    "sumInitialFraction": round(totC / 100, 10),
    "dayTotals": [round(t, 10) for t in day_tot],
    "pocNewPlanner": [round(t, 4) for t in day_tot],
    "cells": {
        "pusat_2_2": [round(v, 10) for v in vals[(2, 2)]],
        "c1_1_2": [round(v, 10) for v in vals[(1, 2)]],
        "c2_2_1": [round(v, 10) for v in vals[(2, 1)]],
        "sudut_0_0_frac05": [round(v, 10) for v in vals[(0, 0)]],
        "tetap_0_1": [round(v, 10) for v in vals[(0, 1)]],
    },
    "mismatchDemo": {"pocNewDay1": 0.7, "sumDay1": round(day_tot[0], 10), "expectedMapMismatch": True},
    "registryFacts": facts,
    "aturan": "POCnew = POCold × (1 − f × POD); sel tanpa POD hari itu → POC tetap; carry absolut antar hari; Σ vs POCt-new toleransi 5e-3 (pembulatan cetak + 3 desimal form)",
}
import os
os.makedirs("/home/z/my-project/download/bukti-batch5", exist_ok=True)
with open("/home/z/my-project/download/bukti-batch5/demo-probmap.json", "w") as f:
    json.dump(bukti, f, indent=2, ensure_ascii=False)
print("\nbukti → /home/z/my-project/download/bukti-batch5/demo-probmap.json")
