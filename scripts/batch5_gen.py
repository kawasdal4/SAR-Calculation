"""Batch 5 generator: registry peta standar A-J (App. M-11..M-20) + analisis kalibrasi.

1. Ekstrak grid sel + POC tercetak per sel dari hlm 429-438 Vol II (PyMuPDF).
2. Emit src/methods/iamsar/forms/probMap.ts.
3. Dump teks K-34..K-37 (hlm 376-379) untuk inventaris §11.
4. Analisis ruang kosong di kanan 3 kotak kalibrasi (AWA intTo, Zta facility,
   L-18 datum-time) untuk keputusan perlebaran.
Run with python3 -I (data untrusted → interpreter isolated).
"""
import fitz
import re
from collections import defaultdict

DOC = "upload/iamsar 2022 vol 2.pdf"
doc = fitz.open(DOC)

GRIDS = [
    ("A", 429, "M-11", "M-3"), ("B", 430, "M-12", "M-4"), ("C", 431, "M-13", "M-5"),
    ("D", 432, "M-14", "M-6"), ("E", 433, "M-15", "M-7"), ("F", 434, "M-16", "M-8"),
    ("G", 435, "M-17", "M-9"), ("H", 436, "M-18", "M-10"), ("I", 437, "M-19", "M-11"),
    ("J", 438, "M-20", "M-12"),
]

PAGE_H = 898.583  # konvensi registry repo: y-NAIK (0 di bawah); fitz = y-TURUN.


def lines_in(page, x0=80.0, y0=80.0, x1=580.0, y1=780.0):
    v, h = defaultdict(float), defaultdict(float)
    for d in page.get_drawings():
        for item in d["items"]:
            if item[0] == "l":
                p1, p2 = item[1], item[2]
                if x0 <= p1.x <= x1 and y0 <= p1.y <= y1 and x0 <= p2.x <= x1 and y0 <= p2.y <= y1:
                    if abs(p1.x - p2.x) < 0.6 and abs(p1.y - p2.y) > 15:
                        v[round(p1.x, 2)] += abs(p1.y - p2.y)
                    elif abs(p1.y - p2.y) < 0.6 and abs(p1.x - p2.x) > 15:
                        h[round(p1.y, 2)] += abs(p1.x - p2.x)
            elif item[0] == "re":
                r = item[1]
                if x0 <= r.x0 and r.x1 <= x1 and y0 <= r.y0 and r.y1 <= y1 and r.width > 15 and r.height > 15:
                    v[round(r.x0, 2)] += r.height
                    v[round(r.x1, 2)] += r.height
                    h[round(r.y0, 2)] += r.width
                    h[round(r.y1, 2)] += r.width
    return v, h


def cluster(coords):
    out = []
    for c in sorted(coords):
        if out and c - out[-1][-1] < 2.0:
            out[-1].append(c)
        else:
            out.append([c])
    return [max(g, key=lambda c: coords[c]) for g in out]


def uniform_run(lines):
    """Longest prefix run with uniform step (tol 0.6 pt); returns (run, step)."""
    if len(lines) < 2:
        return lines, 0.0
    step = lines[1] - lines[0]
    run = [lines[0], lines[1]]
    for c in lines[2:]:
        if abs((c - run[-1]) - step) < 0.6:
            run.append(c)
        else:
            break
    return run, step


grids_data = []
print("=== 1. GRID EXTRACTION ===")
for letter, pno, plabel, fig in GRIDS:
    page = doc[pno - 1]
    v, h = lines_in(page)
    xs, ys = cluster(v), cluster(h)
    vrun, vstep = uniform_run(xs)
    hrun, hstep = uniform_run(ys)
    assert abs(vstep - hstep) < 1.0, f"{letter}: step v={vstep} h={hstep}"
    n = len(vrun) - 1
    assert len(hrun) - 1 == n, f"{letter}: v n={n} h n={len(hrun)-1}"
    # map pct words to cells
    words = [w for w in page.get_text("words") if re.fullmatch(r"\d+\.\d+%", w[4])]
    assert len(words) == n * n, f"{letter}: words={len(words)} != n*n={n*n}"
    cells = []
    total = 0.0
    for r in range(n):
        row = []
        for c in range(n):
            bx0, bx1 = vrun[c], vrun[c + 1]
            by0, by1 = hrun[r], hrun[r + 1]  # fitz y-turun
            hits = [w for w in words
                    if bx0 - 1 <= (w[0] + w[2]) / 2 <= bx1 + 1 and by0 - 1 <= (w[1] + w[3]) / 2 <= by1 + 1]
            assert len(hits) == 1, f"{letter} r{r}c{c}: {len(hits)} hits"
            pct = float(hits[0][4][:-1])
            total += pct
            # konversi ke y-NAIK: y0 = H - by1 (bawah), y1 = H - by0 (atas)
            row.append((r, c, round(bx0, 2), round(PAGE_H - by1, 2), round(bx1, 2), round(PAGE_H - by0, 2), pct))
        cells.append(row)
    gx0, gy0, gx1, gy1 = vrun[0], hrun[0], vrun[-1], hrun[-1]  # fitz
    grids_data.append({
        "letter": letter, "page": pno, "plabel": plabel, "figure": fig,
        "size": n, "step": round(vstep, 2),
        "gridBox": (round(gx0, 2), round(PAGE_H - gy1, 2), round(gx1, 2), round(PAGE_H - gy0, 2)),
        "cells": cells, "totalPct": round(total, 2),
    })
    print(f"{letter} hlm {pno} {plabel} Fig {fig}: {n}x{n} step={vstep:.1f} box={grids_data[-1]['gridBox']} Σ={total:.2f}%")

print("\n=== 2. EMIT probMap.ts ===")
out = []
out.append("""/**
 * REGISTRY PETA PROBABILITAS STANDAR A–J (App. M, Vol II 2022) — BATCH 5.
 *
 * Sumber: point datum grids Figure M-3..M-12 (hlm fisik 429–438 = M-11..M-20),
 * diekstrak dari path vektor halaman asli (scripts/batch5_gen.py, PyMuPDF) —
 * geometri sel dari garis grid seragam; POC awal per sel = nilai TER CETAK
 * (VERIFIED print, pembulatan cetak — Σ bisa ≠ 100.00%, TERCATAT per grid,
 * keputusan B5: TANPA penormalan, konsisten pola kejujuran Batch 4).
 *
 * Pemakaian: L-28 baris 3 "Standard probability map (A–J), if used" — huruf
 * desig peta (L-29 line 3: untuk datum titik/garis, dari baris 5 worksheet
 * Appendix M "Preparing initial probability maps"; datum area = kosong).
 * Baris 13 L-28: POCnew = MPOC × POCold per sel; sel yang tidak dicari → POC
 * tetap; sel parsial (fraksi f dicari) → POCnew = POCold × (1 − f × POD)
 * (catatan akhir instruksi L-30: probabilitas diasumsikan merata dalam sel).
 *
 * Worksheet M-1/M-4/M-7/M-8 (menyiapkan peta awal) BELUM diikat — hanya
 * grid standar yang menjadi registry peta (keputusan tercatat Batch 5;
 * halaman asli M tidak diubah, grid hidup di panel evaluasi).
 */

export interface IamsarProbMapCell {
  /** Baris grid (0 = atas). */
  r: number;
  /** Kolom grid (0 = kiri). */
  c: number;
  /** Kotak sel pada halaman asli (pt, sistem koordinat y-naik — layar = ekspor). */
  box: { x0: number; y0: number; x1: number; y1: number };
  /** POC awal standar tercetak (%) — VERIFIED print Figure M-n. */
  pct: number;
}

export interface IamsarProbMapGrid {
  /** Huruf desig peta standar (A–J). */
  letter: string;
  /** Halaman fisik Vol II. */
  page: number;
  /** Label halaman tercetak (M-11..M-20). */
  printedLabel: string;
  /** Label figure tercetak (M-3..M-12). */
  figure: string;
  /** Ukuran grid (N × N; 3..12). */
  size: number;
  /** Bingkai grid pada halaman asli (pt). */
  gridBox: { x0: number; y0: number; x1: number; y1: number };
  /** Langkah sel seragam (pt). */
  cellStep: number;
  /** Sel baris-major (N² entri). */
  cells: IamsarProbMapCell[];
  /** Σ % tercetak (pembulatan cetak — TERCATAT, tanpa penormalan). */
  printedTotalPct: number;
}

const cell = (
  r: number, c: number, x0: number, y0: number, x1: number, y1: number, pct: number,
): IamsarProbMapCell => ({ r, c, box: { x0, y0, x1, y1 }, pct });

export const IAMSAR_PROB_MAP_GRIDS: readonly IamsarProbMapGrid[] = [
""")
for g in grids_data:
    x0, y0, x1, y1 = g["gridBox"]
    out.append(f"  {{\n    letter: '{g['letter']}', page: {g['page']}, printedLabel: '{g['plabel']}', figure: '{g['figure']}',\n    size: {g['size']}, cellStep: {g['step']},\n    gridBox: {{ x0: {x0}, y0: {y0}, x1: {x1}, y1: {y1} }},\n    printedTotalPct: {g['totalPct']},\n    cells: [\n")
    for row in g["cells"]:
        for (r, c, cx0, cy0, cx1, cy1, pct) in row:
            out.append(f"      cell({r}, {c}, {cx0}, {cy0}, {cx1}, {cy1}, {pct}),\n")
    out.append("    ],\n  },\n")
out.append("""];

/** Ambil grid standar per huruf (null bila bukan A–J). */
export function iamsarProbMapGrid(letter: string): IamsarProbMapGrid | null {
  return IAMSAR_PROB_MAP_GRIDS.find((g) => g.letter === letter) ?? null;
}
""")
with open("src/methods/iamsar/forms/probMap.ts", "w") as f:
    f.write("".join(out))
print("written probMap.ts,", len("".join(out)), "chars")

print("\n=== 3. K-34..K-37 TEXT (inventaris §11) ===")
for pno in (376, 377, 378, 379):
    text = doc[pno - 1].get_text().strip()
    body = [l.strip() for l in text.split("\n") if l.strip()]
    body = [l for l in body if "IAMSAR MANUAL" not in l and not l.startswith("Appendix")]
    print(f"---- hlm {pno} ----")
    print(" | ".join(body[:14])[:600])
    print()

print("=== 4. KALIBRASI: ruang kanan kotak ===")
# (label, page, x0, x1, yband) — box definitions from registries
BOXES = [
    ("AWA intTo", 352, 187.18, 207.50, (472.68, 603.56)),
    ("Zta facility r2", 393, None, None, None),  # coords parsed below
    ("L18 datum-time", 404, 316.87, 347.12, (715.53, 715.53)),
]

def content_right(page, x_from, x_to, y0, y1):
    """List content edges (vlines + words) in x window, y band."""
    edges = set()
    for d in page.get_drawings():
        for item in d["items"]:
            if item[0] == "l":
                p1, p2 = item[1], item[2]
                if abs(p1.x - p2.x) < 0.6:
                    x = p1.x
                    ylo, yhi = min(p1.y, p2.y), max(p1.y, p2.y)
                    if yhi > y0 - 2 and ylo < y1 + 2 and x_from < x <= x_to:
                        edges.add(round(x, 1))
            elif item[0] == "re":
                r = item[1]
                if r.y0 < y1 and r.y1 > y0:
                    if x_from < r.x0 <= x_to:
                        edges.add(round(r.x0, 1))
                    if x_from < r.x1 <= x_to:
                        edges.add(round(r.x1, 1))
    words = [(round(w[0], 1), round(w[2], 1), w[4]) for w in page.get_text("words")
             if w[1] < y1 and w[3] > y0 and x_from < w[0] <= x_to]
    return sorted(edges), words

# parse Zta facility coords from l1.ts
l1 = open("src/methods/iamsar/forms/l1.ts").read()
m = re.findall(r"\{ id: 'r2', page: 393[^}]+\}", l1)
print("l1 r2 field:", m[:2])
for line in l1.split("\n"):
    if "r2" in line and "line:" in line:
        print("  ", line.strip()[:150])
        mm = re.search(r"x0: ([\d.]+), x1: ([\d.]+), y: ([\d.]+)", line)
        if mm:
            BOXES[1] = ("Zta facility r2", 393, float(mm.group(1)), float(mm.group(2)), (float(mm.group(3)),) * 2)
        break

for label, pno, bx0, bx1, yband in BOXES:
    if bx0 is None:
        continue
    page = doc[pno - 1]
    y0, y1 = min(yband) - 6, max(yband) + 6
    edges, words = content_right(page, bx1, bx1 + 90, y0, y1)
    print(f"{label} (hlm {pno}) box x {bx0}..{bx1}:")
    print(f"   edges kanan (x): {edges[:12]}")
    print(f"   kata kanan: {words[:8]}")
