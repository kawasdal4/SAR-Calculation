/**
 * MONTE CARLO — grid POC, ambang X%, kontur marching squares (pulau +
 * lubang), dan envelope horizon (spesifikasi §3.6, §3.7).
 *
 * POC per sel = jumlah (bobot) partikel di sel ÷ total.
 * Area X% = kumpulan sel terkecil (POC tertinggi dulu) yang memuat X%
 * massa partikel; kontur = marching squares pada ambang sel batas, lalu
 * dihaluskan ringan (Chaikin 1 iterasi) TANPA memperluas area — uji luas
 * poligon terhadap luas sel grid ada di tests/montecarlo/contours.test.ts.
 */

import { offsetToLatLon, ringAreaNm2 } from './geo';
import type { LatLonRing, PocGrid } from './types';

// ---------------------------------------------------------------------------
// Grid POC dari posisi partikel (offset NM) pada satu waktu
// ---------------------------------------------------------------------------

export interface FixedGrid {
  minLat: number;
  minLon: number;
  nx: number;
  ny: number;
  cosLat: number;
}

export function computePocGrid(
  xs: Float32Array,
  ys: Float32Array,
  weights: Float32Array | null,
  datumLat: number,
  datumLon: number,
  cellDeg: number,
  fixed?: FixedGrid,
): PocGrid {
  // 1. dimensi grid: dari bbox partikel, atau paksa (fixed) agar union antar
  //    snapshot valid (dimensi sama).
  let minLat: number;
  let minLon: number;
  let nx: number;
  let ny: number;
  let cosLat: number;
  if (fixed) {
    minLat = fixed.minLat;
    minLon = fixed.minLon;
    nx = fixed.nx;
    ny = fixed.ny;
    cosLat = fixed.cosLat;
  } else {
    minLat = Infinity;
    let maxLat = -Infinity;
    minLon = Infinity;
    let maxLon = -Infinity;
    for (let i = 0; i < xs.length; i++) {
      const [la, lo] = offsetToLatLon(datumLat, datumLon, xs[i], ys[i]);
      if (la < minLat) minLat = la;
      if (la > maxLat) maxLat = la;
      if (lo < minLon) minLon = lo;
      if (lo > maxLon) maxLon = lo;
    }
    const latMid = (minLat + maxLat) / 2;
    cosLat = Math.max(0.05, Math.cos((latMid * Math.PI) / 180));
    const cellDegLon = cellDeg / cosLat;
    minLat = Math.floor(minLat / cellDeg) * cellDeg;
    minLon = Math.floor(minLon / (cellDegLon)) * cellDegLon;
    nx = Math.max(1, Math.ceil((maxLon - minLon) / cellDegLon) + 1);
    ny = Math.max(1, Math.ceil((maxLat - minLat) / cellDeg) + 1);
  }
  const cellDegLon = cellDeg / cosLat;
  // 2. akumulasi partikel per sel
  const counts = new Float64Array(nx * ny);
  let total = 0;
  for (let i = 0; i < xs.length; i++) {
    const [la, lo] = offsetToLatLon(datumLat, datumLon, xs[i], ys[i]);
    const ix = Math.floor((lo - minLon) / cellDegLon);
    const iy = Math.floor((la - minLat) / cellDeg);
    if (ix < 0 || iy < 0 || ix >= nx || iy >= ny) continue;
    const w = weights ? weights[i] : 1;
    counts[iy * nx + ix] += w;
    total += w;
  }
  const poc = new Float32Array(nx * ny);
  for (let i = 0; i < counts.length; i++) poc[i] = total > 0 ? counts[i] / total : 0;
  return { cellDeg, minLat, minLon, nx, ny, poc };
}

/**
 * Grid BERSAMA untuk banyak snapshot (union envelope wajib dimensi sama):
 * bbox global dari semua snapshot + konversi offset NM → lat/lon deterministik.
 * Konversi dipakai bersama lewat helper offsetToLatLon (datum tetap).
 */
export function computeCommonGrid(
  snapX: Float32Array[],
  snapY: Float32Array[],
  datumLat: number,
  datumLon: number,
  cellDeg: number,
  indices?: number[],
): FixedGrid {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  const visit = (xs: Float32Array, ys: Float32Array): void => {
    for (let i = 0; i < xs.length; i++) {
      const [la, lo] = offsetToLatLon(datumLat, datumLon, xs[i], ys[i]);
      if (la < minLat) minLat = la;
      if (la > maxLat) maxLat = la;
      if (lo < minLon) minLon = lo;
      if (lo > maxLon) maxLon = lo;
    }
  };
  if (indices && indices.length > 0) {
    for (const i of indices) visit(snapX[i], snapY[i]);
  } else {
    for (let s = 0; s < snapX.length; s++) visit(snapX[s], snapY[s]);
  }
  const latMid = (minLat + maxLat) / 2;
  const cosLat = Math.max(0.05, Math.cos((latMid * Math.PI) / 180));
  const cellDegLon = cellDeg / cosLat;
  const gMinLat = Math.floor(minLat / cellDeg) * cellDeg;
  const gMinLon = Math.floor(minLon / cellDegLon) * cellDegLon;
  const nx = Math.max(1, Math.ceil((maxLon - gMinLon) / cellDegLon) + 1);
  const ny = Math.max(1, Math.ceil((maxLat - gMinLat) / cellDeg) + 1);
  return { minLat: gMinLat, minLon: gMinLon, nx, ny, cosLat };
}

/** Sel "di dalam" area X%: urut POC turun, akumulasi sampai X% massa. */
export function selectInsideCells(grid: PocGrid, confidencePct: number): Uint8Array {
  const { poc, nx, ny } = grid;
  const inside = new Uint8Array(nx * ny);
  const idx: number[] = [];
  for (let i = 0; i < poc.length; i++) if (poc[i] > 0) idx.push(i);
  idx.sort((a, b) => poc[b] - poc[a]);
  const target = confidencePct / 100;
  let acc = 0;
  for (const i of idx) {
    inside[i] = 1;
    acc += poc[i];
    if (acc >= target) break;
  }
  return inside;
}

/** Grid gabungan (envelope): gabungan OR sel inside dari banyak snapshot. */
export function unionInsideSets(sets: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(sets[0].length);
  for (const s of sets) for (let i = 0; i < s.length; i++) if (s[i]) out[i] = 1;
  return out;
}

/**
 * Kontur marching squares pada grid nilai + level. Mengembalikan ring
 * tertutup dalam lat/lon. Pulau & lubang ditangani oleh assemblePolygons.
 */
export function marchingSquaresRings(grid: PocGrid, field: Float32Array, level: number): LatLonRing[] {
  const { nx, ny } = grid;
  const cellLon = gridCellLonDeg(grid);
  const segs: [number, number, number, number][] = []; // x1,y1,x2,y2 (indeks grid)

  const f = (i: number, j: number): number => {
    if (i < 0 || j < 0 || i >= nx || j >= ny) return -Infinity;
    return field[j * nx + i];
  };

  for (let j = -1; j < ny; j++) {
    for (let i = -1; i < nx; i++) {
      // sudut sel unit antara titik grid: BL=(i,j) BR=(i+1,j) TR=(i+1,j+1) TL=(i,j+1)
      const bl = f(i, j);
      const br = f(i + 1, j);
      const tr = f(i + 1, j + 1);
      const tl = f(i, j + 1);
      let code = 0;
      if (bl > level) code |= 1;
      if (br > level) code |= 2;
      if (tr > level) code |= 4;
      if (tl > level) code |= 8;
      if (code === 0 || code === 15) continue;
      // titik potong tiap tepi
      const pb: [number, number] = [i + interpT(bl, br, level), j]; // bawah
      const pt: [number, number] = [i + interpT(tl, tr, level), j + 1]; // atas
      const pl: [number, number] = [i, j + interpT(bl, tl, level)]; // kiri
      const pr: [number, number] = [i + 1, j + interpT(br, tr, level)]; // kanan
      const seg = (a: [number, number], b: [number, number]): void => {
        segs.push([a[0], a[1], b[0], b[1]]);
      };
      switch (code) {
        case 1: case 14: seg(pb, pl); break;
        case 2: case 13: seg(pb, pr); break;
        case 3: case 12: seg(pl, pr); break;
        case 4: case 11: seg(pr, pt); break;
        case 5: seg(pb, pr); seg(pl, pt); break;
        case 6: case 9: seg(pb, pt); break;
        case 7: case 8: seg(pl, pt); break;
        case 10: seg(pb, pl); seg(pt, pr); break;
      }
    }
  }

  // gabungkan segmen → ring tertutup
  const key = (x: number, y: number): string =>
    `${Math.round(x * 1e6)}:${Math.round(y * 1e6)}`;
  const next = new Map<string, [number, number][]>();
  for (const [ax, ay, bx, by] of segs) {
    const ka = key(ax, ay);
    const kb = key(bx, by);
    (next.get(ka) ?? next.set(ka, []).get(ka)!).push([bx, by]);
    (next.get(kb) ?? next.set(kb, []).get(kb)!).push([ax, ay]);
  }
  const visited = new Set<string>();
  const rings: LatLonRing[] = [];
  for (const [startKey, targets] of next.entries()) {
    if (visited.has(startKey) || targets.length === 0) continue;
    const [sx, sy] = startKey.split(':').map(Number);
    const ringPts: [number, number][] = [];
    let cx = sx / 1e6;
    let cy = sy / 1e6;
    let ck = startKey;
    let guard = segs.length * 2 + 10;
    while (guard-- > 0) {
      visited.add(ck);
      ringPts.push([cx, cy]);
      const cand = next.get(ck);
      if (!cand || cand.length === 0) break;
      let nxt = cand.pop()!;
      let nk = key(nxt[0], nxt[1]);
      while (visited.has(nk) && cand.length > 0) {
        nxt = cand.pop()!;
        nk = key(nxt[0], nxt[1]);
      }
      if (visited.has(nk)) break;
      cx = nxt[0];
      cy = nxt[1];
      ck = nk;
      if (ck === startKey) break;
    }
    if (ringPts.length >= 4) {
      // konversi indeks grid → lat/lon (pusat titik grid)
      const pts: [number, number][] = ringPts.map(([gx, gy]) => [
        grid.minLat + gy * grid.cellDeg,
        grid.minLon + gx * cellLon,
      ]);
      rings.push({ pts });
    }
  }
  void segs;
  return rings;
}

function interpT(v0: number, v1: number, level: number): number {
  const d = v1 - v0;
  if (!Number.isFinite(d) || Math.abs(d) < 1e-12) return 0.5;
  const t = (level - v0) / d;
  return Math.min(1, Math.max(0, t));
}

/** Lebar sel grid (derajat lon) dengan koreksi cos(lat rata-rata). */
export function gridCellLonDeg(grid: PocGrid): number {
  const midLat = grid.minLat + (grid.ny * grid.cellDeg) / 2;
  const cosLat = Math.max(0.05, Math.cos((midLat * Math.PI) / 180));
  return grid.cellDeg / cosLat;
}

// ---------------------------------------------------------------------------
// Perakitan poligon: luar CCW + lubang CW, mendukung pulau di dalam lubang
// ---------------------------------------------------------------------------

function shoelace(pts: [number, number][]): number {
  let s = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
}

function pointInRingPts(x: number, y: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Polihaluskan ring dengan Chaikin 1 iterasi (memotong sudut, tidak melebar). */
function chaikin(pts: [number, number][], iterations: number): [number, number][] {
  let cur = pts;
  for (let it = 0; it < iterations; it++) {
    if (cur.length < 4) return cur;
    const out: [number, number][] = [];
    for (let i = 0; i < cur.length; i++) {
      const a = cur[i];
      const b = cur[(i + 1) % cur.length];
      out.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
      out.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    cur = out;
  }
  return cur;
}

/**
 * Rakit ring menjadi poligon [luar, ...lubang]; pulau di dalam lubang
 * menjadi poligon tersendiri. Luar = CCW (shoelace positif), lubang = CW.
 */
export function assemblePolygons(rings: LatLonRing[]): LatLonRing[][] {
  if (rings.length === 0) return [];
  // normalisasi orientasi: semua CCW dulu
  const ccw = rings.map((r) => ({
    pts: shoelace(r.pts) < 0 ? [...r.pts].reverse() : r.pts,
  }));
  // relasi kandung: parent = ring terkecil yang memuat titik ring ini
  const areas = ccw.map((r) => Math.abs(shoelace(r.pts)));
  const order = ccw
    .map((r, i) => ({ r, i }))
    .sort((a, b) => areas[a.i] - areas[b.i]);
  const parent = new Map<number, number>();
  for (let oi = 0; oi < order.length; oi++) {
    const { r, i } = order[oi];
    const [x0, y0] = r.pts[0];
    let best = -1;
    let bestArea = Infinity;
    for (let oj = oi + 1; oj < order.length; oj++) {
      const { r: rp, i: ip } = order[oj];
      if (pointInRingPts(x0, y0, rp.pts) && areas[ip] < bestArea) {
        best = ip;
        bestArea = areas[ip];
      }
    }
    parent.set(i, best);
  }
  // kedalaman: genap = luar, ganjil = lubang; pulau (di dalam lubang) = luar baru
  const exteriors: number[] = [];
  const childrenOf = new Map<number, number[]>();
  for (const [i, p] of parent.entries()) {
    if (p === -1) exteriors.push(i);
    else {
      const arr = childrenOf.get(p) ?? [];
      arr.push(i);
      childrenOf.set(p, arr);
    }
  }
  const polys: LatLonRing[][] = [];
  const emit = (rootIdx: number): void => {
    const outer = ccw[rootIdx];
    const holes = (childrenOf.get(rootIdx) ?? []).map((h) => ({
      pts: [...ccw[h].pts].reverse(), // lubang = CW
    }));
    polys.push([{ pts: outer.pts }, ...holes]);
    for (const h of childrenOf.get(rootIdx) ?? []) {
      // pulau di dalam lubang → poligon sendiri (beserta turunannya)
      const islandChildren = (childrenOf.get(h) ?? []).map((c) => ({
        pts: [...ccw[c].pts].reverse(),
      }));
      if (islandChildren.length > 0) {
        polys.push([{ pts: ccw[h].pts }, ...islandChildren]);
        for (const c of childrenOf.get(h) ?? []) emit(c);
      }
    }
  };
  for (const e of exteriors) emit(e);
  return polys;
}

// ---------------------------------------------------------------------------
// API utama: kontur area X% (snapshot & envelope) + kontur multi-level
// ---------------------------------------------------------------------------

export interface ContourResult {
  polygons: LatLonRing[][];
  areaNm2: number;
  insideCells: Uint8Array;
}

/** Kontur area X% dari grid POC (threshold dari massa, marching squares).
 * Kontur dihitung pada field BINER sel inside (level 0,5) — konvensi geometri
 * yang sama dengan envelope (contourFromBinary) supaya luas keduanya
 * sebanding dan envelope ≥ snapshot selalu berlaku pada tingkat sel. */
export function contourConfidenceArea(
  grid: PocGrid,
  confidencePct: number,
  refLat: number,
): ContourResult {
  const inside = selectInsideCells(grid, confidencePct);
  const { polygons, areaNm2 } = contourFromBinary(grid, inside, refLat);
  return { polygons, areaNm2, insideCells: inside };
}

/** Kontur level persentase tetap (50/90/95) untuk tampilan peta. */
export function contourLevelRings(
  grid: PocGrid,
  levelPct: number,
): LatLonRing[] {
  const field = grid.poc;
  const level = levelPct / 100;
  const rings = marchingSquaresRings(grid, field, level);
  return rings;
}

/**
 * Kontur dari set biner (envelope: gabungan OR sel inside antar snapshot).
 * Field biner → marching squares level 0.5 → poligon (pulau + lubang).
 * Bunga ringan dihilangkan: Chaikin 1 iterasi juga di sini.
 */
export function contourFromBinary(
  grid: PocGrid,
  inside: Uint8Array,
  refLat: number,
): { polygons: LatLonRing[][]; areaNm2: number } {
  const field = new Float32Array(inside.length);
  for (let i = 0; i < inside.length; i++) field[i] = inside[i] ? 1 : 0;
  const rings = marchingSquaresRings(grid, field, 0.5);
  const smoothed = rings.map((r) => ({ pts: chaikin(r.pts, 1) }));
  const polygons = assemblePolygons(smoothed);
  let area = 0;
  for (const poly of polygons) {
    area += ringAreaNm2(poly[0], refLat);
    for (let i = 1; i < poly.length; i++) area -= ringAreaNm2(poly[i], refLat);
  }
  return { polygons, areaNm2: area };
}
