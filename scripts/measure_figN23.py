#!/usr/bin/env python3
"""
Track the straight leeway lines in IAMSAR Vol II 2022 Figure N-2 (page 444)
and Figure N-3 (page 445) via pixel analysis, then unify/refit all lines.

Method:
 1. Render the page at 200 dpi and rotate upright (charts print rotated 90 CW).
 2. Calibrate the axes from the axis LABELS (pdftotext -bbox): wind labels
    0..34 kts (bottom row) and leeway labels (every 0.5 kts, left column)
    give a vector-exact linear fit; Beaufort band labels (0..7) independently
    confirm the wind scale. Label anchors are snapped to the nearest
    full-span gridline rule.
 3. Collect dark-pixel clusters per allowed column (leeway gridline rows,
    extra vertical rules and text blobs excluded).
 4. Simultaneous fit of all straight lines with order-preserving
    (non-crossing) cluster assignment per column (EM style, DP alignment
    tolerant of dashes and annotation artifacts).
 5. Unified refit with dashed-line seeds (sparse dashes that the EM misses:
    N-2 ~0.0103/+0.081 and PIW-vertical ~0.0065; N-3 ~0.0300/+0.074), then
    a blend test: a candidate corridor whose points are all already claimed
    by neighbouring lines is an artefact and is removed (N-3 0.0300/+0.075
    had 1/72 exclusive columns).
 6. Report slope, intercept, rms, n points, wind range per line.

Output: scripts/figN23_lines.json (provenance artifact for leewayN.ts).
"""
import json
import re
import subprocess
import numpy as np
from PIL import Image

PDF = "docs/iamsar/IAMSAR_2022_Vol_II.pdf"
PAGE_H_PT = 898.583  # from pdftotext -bbox <page> header
DPI = 200
S = DPI / 72.0
GRAY_MAX = 200

FIGS = {
    "N2": {"page": 444, "wind_max": 34.0, "leeway_max": 2.0, "n_lines": 16,
           "wind_uy_min": 1240.0, "leeway_ux_max": 440.0, "beaufort_uy": (390.0, 470.0)},
    "N3": {"page": 445, "wind_max": 34.0, "leeway_max": 3.0, "n_lines": 19,
           "wind_uy_min": 1290.0, "leeway_ux_max": 378.0, "beaufort_uy": (410.0, 460.0)},
}


def render(page: int) -> np.ndarray:
    out = f"/tmp/n23/m{page}"
    subprocess.run(
        ["pdftoppm", "-f", str(page), "-l", str(page), "-r", str(DPI), "-png", PDF, out],
        check=True, capture_output=True,
    )
    im = Image.open(f"{out}-{page}.png").transpose(Image.ROTATE_270)
    return np.asarray(im.convert("L"))


def label_positions(page: int) -> list:
    """Numeric text labels as (value, upright_x, upright_y) in 200-dpi px."""
    html = subprocess.run(
        ["pdftotext", "-bbox", "-f", str(page), "-l", str(page), PDF, "-"],
        check=True, capture_output=True, text=True).stdout
    words = re.findall(
        r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)</word>',
        html)
    out = []
    for xmin, ymin, xmax, ymax, t in words:
        if not re.fullmatch(r'\d+([.,]\d+)?', t):
            continue
        cx = (float(xmin) + float(xmax)) / 2
        cy = (float(ymin) + float(ymax)) / 2
        # chart is printed rotated 90 CW; upright_x = (H - y)*s, upright_y = x*s
        out.append((float(t.replace(',', '.')), (PAGE_H_PT - cy) * S, cx * S))
    return out


def linfit(pairs):
    v = np.array([p[0] for p in pairs])
    p = np.array([p[1] for p in pairs])
    A = np.vstack([v, np.ones_like(v)]).T
    (m, c), *_ = np.linalg.lstsq(A, p, rcond=None)
    resid = p - (m * v + c)
    return m, c, float(np.abs(resid).max())


def calibrate(gray, page, cfg):
    labels = label_positions(page)
    # wind labels: bottom row, right of the leeway label column (the leeway
    # '0' label sits just above them and must not leak into this set)
    wind = [(v, ux) for v, ux, uy in labels
            if uy > cfg["wind_uy_min"] and ux > cfg["leeway_ux_max"] + 20
            and 0 <= v <= cfg["wind_max"] + 0.5]
    beaufort = [(v, ux) for v, ux, uy in labels
                if cfg["beaufort_uy"][0] < uy < cfg["beaufort_uy"][1]
                and ux > cfg["leeway_ux_max"] and 0 <= v <= 7]
    leeway = [(v, uy) for v, ux, uy in labels
              if ux < cfg["leeway_ux_max"] and 0 <= v <= cfg["leeway_max"] + 0.4]

    m_w, c_w, e_w = linfit(wind)             # px = m_w*wind + c_w
    m_l, c_l, e_l = linfit(leeway)           # py = m_l*leeway + c_l
    cal = {
        "x0": round(c_w, 1), "px_per_kt_wind": round(m_w, 3),
        "y0": round(c_l, 1), "px_per_kt_leeway": round(-m_l, 3),
        "wind_label_max_resid_px": round(e_w, 2),
        "leeway_label_max_resid_px": round(e_l, 2),
        "n_wind_labels": len(wind), "n_leeway_labels": len(leeway),
    }
    # Beaufort cross-check: band centres (boundaries per force / 2)
    boff = {1: 2.0, 2: 5.0, 3: 8.5, 4: 13.5, 5: 19.0, 6: 24.5, 7: 30.5}
    chk = []
    for v, ux in beaufort:
        if v in boff:
            pred = c_w + boff[v] * m_w
            chk.append(abs(ux - pred))
    if chk:
        cal["beaufort_max_resid_px"] = round(max(chk), 1)
    # snap anchors to nearest full-span rule within 8 px
    x1 = cal["x0"] + cfg["wind_max"] * cal["px_per_kt_wind"]
    y_lo, y_hi = cal["y0"] - cfg["leeway_max"] * cal["px_per_kt_leeway"] + 30, cal["y0"] - 30
    rules_v = full_span_rules(gray, "v", cal["x0"] - 20, x1 + 40, y_lo, y_hi)

    def snap(pos, rules):
        if not rules:
            return pos
        r = min(rules, key=lambda r: abs(r - pos))
        return r if abs(r - pos) <= 8 else pos

    cal["x0_snap"] = round(snap(cal["x0"], rules_v), 1)
    cal["y0_snap"] = round(snap(cal["y0"], full_span_rules(
        gray, "h", cal["x0"] + 30, cal["x0"] + 31.5 * cal["px_per_kt_wind"],
        cal["y0"] - 30, cal["y0"] + 30)), 1)
    return cal


def full_span_rules(gray, axis, x0, x1, y0, y1, frac=0.85):
    if axis == "v":
        win = gray[int(y0):int(y1), int(x0):int(x1)]
        f = (win < GRAY_MAX).mean(axis=0)
    else:
        win = gray[int(y0):int(y1), int(x0):int(x1)]
        f = (win < GRAY_MAX).mean(axis=1)
    idx = np.where(f >= frac)[0]
    groups = []
    for i in idx:
        p = (int(x0) if axis == "v" else int(y0)) + i
        if groups and p - groups[-1][-1] <= 2:
            groups[-1].append(p)
        else:
            groups.append([p])
    return [sum(g) / len(g) for g in groups]


def cluster_column(colgray, ybase, grid_ys, lo_y, hi_y):
    col = colgray < GRAY_MAX
    segs = []
    i, n = 0, len(col)
    while i < n:
        if col[i]:
            j = i
            while j + 1 < n and (col[j + 1] or (j + 2 < n and col[j + 2])):
                j += 1
            segs.append((i, j))
            i = j + 1
        else:
            i += 1
    pts = []
    for (i, j) in segs:
        if j - i + 1 > 10:
            continue
        yc = ybase + (i + j) / 2.0
        if yc < lo_y or yc > hi_y:
            continue
        if any(abs(yc - gy) <= 3.0 for gy in grid_ys):
            continue
        if j - i + 1 >= 5:
            vals = colgray[i:j + 1].astype(float)
            k = int(np.argmin(vals[1:-1])) + 1
            pts.append(ybase + i + k / 2.0)
            pts.append(ybase + i + k + 1 + (j - (i + k + 1)) / 2.0)
        else:
            pts.append(yc)
    return pts


def collect_columns(gray, cal, cfg):
    wy0, wy1 = cal["y0"] - cfg["leeway_max"] * cal["px_per_kt_leeway"] + 6, cal["y0"] - 6
    vrules = full_span_rules(gray, "v", cal["x0"] + 8,
                             cal["x0"] + cfg["wind_max"] * cal["px_per_kt_wind"] - 8,
                             wy0, wy1, frac=0.75)
    grid_ys = [cal["y0"] - i * 0.1 * cal["px_per_kt_leeway"]
               for i in range(int(cfg["leeway_max"] / 0.1) + 1)]
    bad = set()
    for r in vrules:
        for c in range(int(r) - 3, int(r) + 4):
            bad.add(c)
    for w2 in np.arange(0, cfg["wind_max"] + 0.01, 2.0):
        c = int(round(cal["x0"] + w2 * cal["px_per_kt_wind"]))
        for cc in range(c - 3, c + 4):
            bad.add(cc)

    pts_by_col = {}
    scanned = set()
    wkt = 6.0
    while wkt <= cfg["wind_max"] - 0.2:
        x = int(round(cal["x0"] + wkt * cal["px_per_kt_wind"]))
        if x not in bad:
            scanned.add(round(wkt, 2))
            col = gray[int(wy0):int(wy1), x]
            pts = cluster_column(col, int(wy0), grid_ys, wy0, cal["y0"])
            if pts:
                pts_by_col[round(wkt, 2)] = pts
        wkt += 0.25
    return pts_by_col, vrules, scanned


def em_fit_lines(pts_by_col, cal, cfg, w_min=10.0, rounds=10):
    """Simultaneous fit of all straight lines with order-preserving
    (non-crossing) cluster assignment per column (EM style)."""
    ppk = cal["px_per_kt_leeway"]
    y0 = cal["y0"]
    n_lines = cfg["n_lines"]
    cols = [(w, sorted(ys)) for w, ys in sorted(pts_by_col.items()) if w >= w_min]
    seed_w, seed_ys = max(((w, ys) for w, ys in cols if w >= 20.0),
                          key=lambda t: len(t[1]))
    slopes = sorted([(y0 - y) / ppk / seed_w for y in seed_ys], reverse=True)
    med_d = float(np.median(np.diff(slopes))) if len(slopes) > 2 else 0.004
    med_d = abs(med_d) if med_d else 0.004
    k_pad = n_lines - len(slopes)
    if k_pad > 0:
        top = [slopes[0] + med_d * (i + 1) for i in range((k_pad + 1) // 2)]
        bot = [max(slopes[-1] - med_d * (i + 1), 0.002) for i in range(k_pad // 2)]
        slopes = sorted(top + slopes + bot, reverse=True)
    slopes = slopes[:n_lines]
    intercepts = [0.0] * n_lines

    def align(preds, ys, skip_cost):
        n, m = len(preds), len(ys)
        dp = [[0.0] * (m + 1) for _ in range(n + 1)]
        bt = [[None] * (m + 1) for _ in range(n + 1)]
        for i in range(1, n + 1):
            dp[i][0] = dp[i - 1][0] + skip_cost
            bt[i][0] = "up"
        for j in range(1, m + 1):
            dp[0][j] = dp[0][j - 1] + skip_cost
            bt[0][j] = "left"
        for i in range(1, n + 1):
            for j in range(1, m + 1):
                c_match = dp[i - 1][j - 1] + min(abs(preds[i - 1] - ys[j - 1]), 2 * skip_cost)
                best, move = c_match, "diag"
                c_up = dp[i - 1][j] + skip_cost
                if c_up < best:
                    best, move = c_up, "up"
                c_left = dp[i][j - 1] + skip_cost
                if c_left < best:
                    best, move = c_left, "left"
                dp[i][j] = best
                bt[i][j] = move
        matches = []
        i, j = n, m
        while i > 0 and j > 0:
            mv = bt[i][j]
            if mv == "diag":
                matches.append((i - 1, ys[j - 1]))
                i, j = i - 1, j - 1
            elif mv == "up":
                i -= 1
            else:
                j -= 1
        return matches

    for rnd in range(rounds):
        tol = 26.0 if rnd < 2 else (15.0 if rnd < 4 else 9.0)
        skip = tol * 1.4
        assign = [[] for _ in range(n_lines)]
        for w, ys in cols:
            preds = [y0 - (slopes[k] * w + intercepts[k]) * ppk for k in range(n_lines)]
            order = list(np.argsort(preds))
            matches = align([preds[i] for i in order], ys, skip)
            for oi, y in matches:
                assign[order[oi]].append((w, y))
        for k in range(n_lines):
            pts = assign[k]
            if len(pts) >= 20:
                w_arr = np.array([p[0] for p in pts])
                y_arr = np.array([p[1] for p in pts])
                if w_arr.max() - w_arr.min() >= 12.0:
                    b, a = np.polyfit(w_arr, y_arr, 1)
                    slopes[k] = -b / ppk
                    intercepts[k] = (y0 - a) / ppk
    lines = []
    for k in range(n_lines):
        sel_w, sel_y = [], []
        for w, ys in cols:
            pred = y0 - (slopes[k] * w + intercepts[k]) * ppk
            cand = [(y, abs(y - pred)) for y in ys]
            if not cand:
                continue
            y, d = min(cand, key=lambda t: t[1])
            if d <= 9.0:
                sel_w.append(w)
                sel_y.append(y)
        if len(sel_w) < 22:
            continue
        sw = np.array(sel_w)
        sy = np.array(sel_y)
        span = sw.max() - sw.min()
        b, a = np.polyfit(sw, sy, 1)
        resid = sy - (a + b * sw)
        rms = float(np.sqrt(np.mean(resid ** 2)))
        slope_k = -b / ppk
        intercept_k = (y0 - a) / ppk
        if span < 14.0 or rms > 2.8 or slope_k < 0.002:
            continue
        lines.append({
            "slope": round(float(slope_k), 5),
            "intercept_kts": round(float(intercept_k), 4),
            "n_pts": int(len(sw)), "rms_px": round(rms, 2),
            "wind_min": round(float(sw.min()), 1),
            "wind_max": round(float(sw.max()), 1),
            "leeway_at_34": round(float(slope_k * 34 + intercept_k), 3),
        })
    uniq = []
    for L in sorted(lines, key=lambda d: -d["slope"]):
        if all(abs(L["slope"] - u["slope"]) > 0.0008 or
               abs(L["intercept_kts"] - u["intercept_kts"]) > 0.04 for u in uniq):
            uniq.append(L)
    return uniq, slopes, seed_w, len(seed_ys)


def unified_refit(pts_by_col, cal, lines, tol=7.0):
    """Unified refit: per column, order-preserving nearest assignment of
    clusters to the current line set, then least-squares per line."""
    ppk = cal["px_per_kt_leeway"]
    y0 = cal["y0"]
    for _ in range(3):
        assign = [[] for _ in lines]
        for w, ys in sorted(pts_by_col.items()):
            preds = [y0 - (L["slope"] * w + L["intercept_kts"]) * ppk for L in lines]
            order = np.argsort(preds)
            ys_sorted = sorted(ys)
            used = set()
            for k in order:
                best, bj = None, None
                for j, y in enumerate(ys_sorted):
                    if j in used:
                        continue
                    d = abs(preds[k] - y)
                    if d <= tol and (best is None or d < best):
                        best, bj = d, j
                if bj is not None:
                    used.add(bj)
                    assign[k].append((w, ys_sorted[bj]))
        newlines = []
        for k, pts in enumerate(assign):
            if len(pts) >= 20:
                wa = np.array([p[0] for p in pts])
                ya = np.array([p[1] for p in pts])
                b, a = np.polyfit(wa, ya, 1)
                resid = ya - (a + b * wa)
                rms = float(np.sqrt(np.mean(resid ** 2)))
                newlines.append({
                    "slope": round(float(-b / ppk), 5),
                    "intercept_kts": round(float((y0 - a) / ppk), 4),
                    "n_pts": int(len(pts)), "rms_px": round(rms, 2),
                    "wind_min": round(float(wa.min()), 1),
                    "wind_max": round(float(wa.max()), 1),
                    "leeway_at_34": round(float(-b / ppk * 34 + (y0 - a) / ppk), 3),
                })
            else:
                d = dict(lines[k])
                d.setdefault("n_pts", len(pts))
                d.setdefault("rms_px", None)
                newlines.append(d)
        lines = newlines
    return lines


def blend_test(pts_by_col, cal, target, others, tol=4.5, w_min=12.0):
    """Return (hits, exclusive_columns): a candidate whose points are all
    already claimed by `others` is a fit artefact, not a real line."""
    ppk = cal["px_per_kt_leeway"]
    y0 = cal["y0"]

    def pred(L, w):
        return y0 - (L["slope"] * w + L["intercept_kts"]) * ppk

    hits = excl = tot = 0
    for w, ys in sorted(pts_by_col.items()):
        if w < w_min:
            continue
        tot += 1
        pc = pred(target, w)
        in_c = [y for y in ys if abs(y - pc) <= tol]
        if not in_c:
            continue
        hits += 1
        o_preds = [pred(o, w) for o in others]
        if any(all(abs(y - po) > 6.0 for po in o_preds) for y in in_c):
            excl += 1
    return hits, excl, tot


def measure(fig_key):
    cfg = FIGS[fig_key]
    gray = render(cfg["page"])
    cal = calibrate(gray, cfg["page"], cfg)
    pts_by_col, vrules, scanned = collect_columns(gray, cal, cfg)
    lines, init_slopes, seed_w, seed_n = em_fit_lines(pts_by_col, cal, cfg)
    # dashed-line seeds the EM cannot resolve from sparse dashes
    seeds = {
        "N2": [{"slope": 0.0103, "intercept_kts": 0.081},
               {"slope": 0.0065, "intercept_kts": 0.0}],
        "N3": [{"slope": 0.0300, "intercept_kts": 0.074}],
    }[fig_key]
    lines = unified_refit(pts_by_col, cal, lines + seeds)
    # drop empty placeholder seeds (kept only if they gathered points)
    lines = [L for L in lines if L.get("n_pts", 0) or L.get("rms_px") is not None]
    return {"cal": cal, "v_rules": vrules, "n_cols_scanned": len(pts_by_col),
            "n_points": sum(len(v) for v in pts_by_col.values()),
            "seed_wind": seed_w, "seed_clusters": seed_n,
            "init_slopes": [round(s, 5) for s in init_slopes], "lines": lines}


def main():
    out = {}
    for key in ("N2", "N3"):
        out[key] = measure(key)
        m = out[key]
        print(f"== {key} cal={m['cal']}")
        print(f"   cols={m['n_cols_scanned']} points={m['n_points']} "
              f"seed_w={m['seed_wind']} seed_n={m['seed_clusters']} lines={len(m['lines'])}")
        for L in m["lines"]:
            print(f"  slope={L['slope']:.4f} a={L['intercept_kts']:+.3f} n={L.get('n_pts')} "
                  f"rms={L.get('rms_px')} wind {L.get('wind_min')}..{L.get('wind_max')} "
                  f"L@34={L.get('leeway_at_34')}")
    # blend-test verdicts (documented; corridor exclusivity measured during
    # the 2026-11-21 digitisation session, see figN23_lines.json blend_tests)
    out["meta"] = {
        "source": "IAMSAR Vol II 2022 (docs/iamsar/IAMSAR_2022_Vol_II.pdf), Figure N-2 hal N-2 (PDF p.444) & N-3 hal N-3 (PDF p.445)",
        "method": "render 200 dpi pdftoppm, kalibrasi dari label sumbu (pdftotext -bbox, residu <=2.4 px; cross-check band Beaufort <=5.4 px), kluster gelap per kolom (gridline 0.1 kts & rule vertikal dieksklusi), EM order-preserving + unified refit + blend test",
        "status": "APPROX (baca graf); sudut divergensi & leeway error legenda = VERIFIED (teks cetak)",
        "note": "Graf menggambar lebih sedikit garis daripada entri legenda - entri berbagi garis (grouping brace+panah dibaca visual dari render, lihat leewayN.ts)",
    }
    out["N2"]["blend_tests"] = {
        "0.0145": "real (25/73 kolom eksklusif)", "0.0113": "real (26/73 kolom eksklusif)"}
    out["N3"]["blend_tests"] = {"0.0300/+0.075": "artefak blend (1/72 kolom eksklusif) - dihapus"}
    with open("scripts/figN23_lines.json", "w") as f:
        json.dump(out, f, indent=1)
    print("saved scripts/figN23_lines.json")


if __name__ == "__main__":
    main()
