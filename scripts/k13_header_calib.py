"""Kalibrasi header worksheet terlampir IAMSAR — cari LABEL + GARIS ISIAN.

Tujuan (permintaan operator: isi header worksheet terlampir yang belum terisi):
 1. hlm 355 (K-13/K-14 Datum worksheet) — seluruh garis header belum
    terpetakan di registry (Case title/number, Date, Planner's name,
    Datum number, Search plan A/B/C, Search object);
 2. hlm lain ber-header (352 AWA, 361 ASW, 364 TWC, 368 WC, 370 LW,
    373 totalE, 348 ADW, 387 L-1, 390 L-4, 393 L-7, 404 L-18, 419/422 MPM)
    — posisi kata "Search" / "object" + garis isian di header.

Konvensi koordinat (sama batch5_calib.py): registry = y-NAIK (0 di bawah,
H 898.583); PyMuPDF = y-TURUN. Konversi: y_naik = H - y_down.
Run with python3 -I.
"""
import fitz

DOC = "upload/iamsar 2022 vol 2.pdf"
H = 898.583
doc = fitz.open(DOC)


def down2up(y):
    return H - y


def words_band(page, x0, x1, yu0, yu1):
    out = []
    for w in page.get_text("words"):
        wyu0, wyu1 = down2up(w[3]), down2up(w[1])
        if wyu1 > yu0 and wyu0 < yu1 and w[0] >= x0 and w[2] <= x1:
            out.append((round(w[0], 1), round(w[2], 1), round(wyu0, 1), round(wyu1, 1), w[4]))
    return sorted(out)


def hlines_band(page, x0, x1, yu0, yu1):
    """Garis isian horizontal (stroke 'l' mendatar / 're' pipih) pada band."""
    out = []
    for d in page.get_drawings():
        for it in d["items"]:
            if it[0] == "l":
                p1, p2 = it[1], it[2]
                if abs(p1.y - p2.y) < 0.6:
                    yu = down2up(p1.y)
                    if yu0 <= yu <= yu1:
                        lo, hi = sorted((p1.x, p2.x))
                        if hi >= x0 and lo <= x1:
                            out.append((round(lo, 1), round(hi, 1), round(yu, 1)))
            elif it[0] == "re":
                r = it[1]
                if (r.y1 - r.y0) < 2.5:  # garis pipih, bukan kotak
                    yu = down2up(r.y1)
                    if yu0 <= yu <= yu1 and r.x1 >= x0 and r.x0 <= x1:
                        out.append((round(r.x0, 1), round(r.x1, 1), round(yu, 1)))
    return sorted(out)


PAGES = [348, 352, 355, 356, 361, 364, 368, 370, 373, 387, 390, 393, 404, 419, 422]
for pno in PAGES:
    p = doc[pno - 1]
    print(f"\n===== hlm {pno} — kata 'Search|object|Object|plan|Plan|Circle|circle' band y 640..790 =====")
    for w in words_band(p, 0, 9999, 640, 790):
        if w[4].lower() in ("search", "object", "plan", "circle", "a", "b", "c", "(circle", "one)"):
            print("  word", w)
    print(f"----- garis isian horizontal band y 640..790 (x<600) -----")
    for ln in hlines_band(p, 0, 620, 640, 790):
        print("  hline", ln)
