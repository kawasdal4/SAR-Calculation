"""Batch 5 kalibrasi analisis — konvensi koordinat BENAR:
registry repo = y-NAIK (0 di bawah, tinggi halaman 898.583); PyMuPDF = y-TURUN.
Konversi: y_naik = H - y_down.
Run with python3 -I.
"""
import fitz

DOC = "upload/iamsar 2022 vol 2.pdf"
H = 898.583
doc = fitz.open(DOC)


def down2up(y):  # fitz y-down -> registry y-naik
    return H - y


def words_band(page, x0, x1, yu0, yu1):
    """Words in x window and y-NAIK band."""
    out = []
    for w in page.get_text("words"):
        wyu0, wyu1 = down2up(w[3]), down2up(w[1])  # bottom/top in y-naik
        if wyu1 > yu0 and wyu0 < yu1 and w[0] >= x0 and w[2] <= x1:
            out.append((round(w[0], 1), round(w[2], 1), round(wyu0, 1), round(wyu1, 1), w[4]))
    return out


def vlines_band(page, x0, x1, yu0, yu1):
    """Vertical stroke x-positions crossing the y-NAIK band."""
    ys = set()
    for d in page.get_drawings():
        for it in d["items"]:
            if it[0] == "l" and abs(it[1].x - it[2].x) < 0.6:
                y1u, y2u = down2up(it[1].y), down2up(it[2].y)
                lo, hi = min(y1u, y2u), max(y1u, y2u)
                if hi > yu0 and lo < yu1 and x0 < it[1].x < x1:
                    ys.add(round(it[1].x, 1))
            elif it[0] == "re":
                r = it[1]
                ry0, ry1 = down2up(r.y1), down2up(r.y0)
                if ry1 > yu0 and ry0 < yu1:
                    if x0 < r.x0 < x1:
                        ys.add(round(r.x0, 1))
                    if x0 < r.x1 < x1:
                        ys.add(round(r.x1, 1))
    return sorted(ys)


print("=== AWA intTo (hlm 352): kolom A.1, y-naik 472.68..603.56 ===")
p = doc[351]
print("words x205..240:", words_band(p, 205, 240, 466, 610))
print("vlines x205..235:", vlines_band(p, 205, 235, 466, 610))
print("header band y615..640 words x180..330:", words_band(p, 180, 330, 615, 640))

print("\n=== L-18 datum-time (hlm 404): box 316.87..347.12 @ y715.53 ===")
p = doc[403]
print("words x300..430 y700..730:", words_band(p, 300, 430, 700, 730))
print("words x300..430 y708..723:", words_band(p, 300, 430, 708, 723))
print("vlines x300..430 y705..725:", vlines_band(p, 300, 430, 705, 725))

print("\n=== Zta facility r2 (hlm 393): kolom c2 454.10..477.10 @ y520.11 ===")
p = doc[392]
print("words x477..515 y512..528:", words_band(p, 477, 515, 512, 528))
print("vlines x477..515 y510..530:", vlines_band(p, 477, 515, 510, 530))
print("words x444..454 (kiri) y512..528:", words_band(p, 444, 454, 512, 528))
print("words x477..500 r1 y529..545:", words_band(p, 477, 500, 529, 545))
