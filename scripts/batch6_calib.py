"""Batch 6 calibration: fill-line vectors for M-1/M-4/M-7/M-8 worksheets +
word positions for Table M-1 (M-9), Table M-2 (M-10), Figure M-13 (M-21).
Run with python3 -I. Reads upload/iamsar 2022 vol 2.pdf only.
Output coordinate note: PyMuPDF rects are y-DOWN (top-left origin);
registry uses y-UP (bottom-left origin) → y_up = pageH - y_down.
"""
import fitz

DOC = "upload/iamsar 2022 vol 2.pdf"
doc = fitz.open(DOC)


def fill_lines(pno: int, min_w=15, max_w=260):
    page = doc[pno - 1]
    H = page.rect.height
    out = []
    for d in page.get_drawings():
        for item in d["items"]:
            if item[0] != "l":
                continue
            p1, p2 = item[1], item[2]
            if abs(p1.y - p2.y) > 0.7:  # not horizontal
                continue
            x0, x1 = sorted((p1.x, p2.x))
            w = x1 - x0
            if w < min_w or w > max_w:
                continue
            y_up = round(H - p1.y, 2)
            out.append((y_up, round(x0, 2), round(x1, 2), round(w, 1)))
    out.sort(key=lambda t: (-t[0], t[1]))
    return out


def words(pno: int):
    page = doc[pno - 1]
    H = page.rect.height
    res = []
    for x0, y0, x1, y1, w, *_ in page.get_text("words"):
        res.append((round(H - y1, 1), round(H - y0, 1), round(x0, 1), round(x1, 1), w))
    res.sort(key=lambda t: (-t[0], t[2]))
    return res


print("==== M-1 hlm 419 fill lines (y_up, x0, x1, w) ====")
for ln in fill_lines(419):
    print(ln)

print("\n==== M-4 hlm 422 fill lines ====")
for ln in fill_lines(422):
    print(ln)

print("\n==== M-7 hlm 425 fill lines ====")
for ln in fill_lines(425):
    print(ln)

print("\n==== M-8 hlm 426 fill lines ====")
for ln in fill_lines(426):
    print(ln)
