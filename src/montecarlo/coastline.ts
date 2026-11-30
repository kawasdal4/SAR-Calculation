/**
 * MONTE CARLO — deteksi daratan (stranding) dari poligon garis pantai.
 *
 * SUMBER (keputusan final §8 no.6): salinan sendiri data garis pantai di
 * data/coastline_ne50m.json (Natural Earth land-50m via world-atlas, MIT;
~1 km). Dataset resmi BIG (geoservices.big.go.id) adalah sumber utama yang
 * disarankan saat produksi; poligon ini cadangan offline yang pasti tersedia.
 * Catatan wajib: garis pantai 50 m ≈ perkiraan — BUKAN untuk navigasi
 * atau pelayaran; profil Monte Carlo dipakai untuk PERENCANAAN pencarian.
 *
 * Implementasi: indeks kotak (grid bucket) atas segmen poligon + uji
 * titik-in-poligon ray casting per sel bucket agar cepat untuk 20.000
 * partikel per jam snapshot.
 */

import rawCoast from './data/coastline_ne50m.json';

interface RingLonLat {
  /** [lon, lat] sesuai GeoJSON. */
  pts: [number, number][];
  bbox: [number, number, number, number]; // minLon, minLat, maxLon, maxLat
}

interface MultiPoly {
  polygons: RingLonLat[][]; // tiap poligon = [luar, ...lubang]
}

const CELL_DEG = 2; // ukuran bucket indeks

class CoastIndex {
  private buckets = new Map<string, RingLonLat[]>();
  readonly multi: MultiPoly;

  constructor(multi: MultiPoly) {
    this.multi = multi;
    for (const poly of multi.polygons) {
      for (const ring of poly) {
        this.indexRing(ring);
      }
    }
  }

  private key(ix: number, iy: number): string {
    return `${ix},${iy}`;
  }

  private indexRing(ring: RingLonLat): void {
    const [minLon, minLat, maxLon, maxLat] = ring.bbox;
    const ix0 = Math.floor(minLon / CELL_DEG);
    const ix1 = Math.floor(maxLon / CELL_DEG);
    const iy0 = Math.floor(minLat / CELL_DEG);
    const iy1 = Math.floor(maxLat / CELL_DEG);
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iy = iy0; iy <= iy1; iy++) {
        const k = this.key(ix, iy);
        let arr = this.buckets.get(k);
        if (!arr) {
          arr = [];
          this.buckets.set(k, arr);
        }
        if (!arr.includes(ring)) arr.push(ring);
      }
    }
  }

  /** Uji titik (lon, lat) di dalam poligon gabungan (ray casting + lubang). */
  isLand(lon: number, lat: number): boolean {
    const k = this.key(Math.floor(lon / CELL_DEG), Math.floor(lat / CELL_DEG));
    const cands = this.buckets.get(k);
    if (!cands) return false;
    for (const ring of cands) {
      const [minLon, minLat, maxLon, maxLat] = ring.bbox;
      if (lon < minLon || lon > maxLon || lat < minLat || lat > maxLat) continue;
      if (pointInRing(lon, lat, ring.pts)) {
        // temuan pada ring: bisa luar (isi) atau lubang. Cari poligon asal.
        const poly = this.multi.polygons.find((p) => p.includes(ring));
        if (!poly) continue;
        // ring pertama = luar; berada di salah satu lubang → bukan darat
        if (poly.indexOf(ring) === 0) return true;
        let inHole = false;
        for (let i = 1; i < poly.length; i++) {
          if (poly[i] === ring) {
            inHole = pointInRing(lon, lat, poly[i].pts);
            break;
          }
        }
        if (inHole) return false;
        return true;
      }
    }
    return false;
  }
}

function pointInRing(lon: number, lat: number, pts: [number, number][]): boolean {
  let inside = false;
  const n = pts.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function buildRingLonLat(raw: unknown): MultiPoly {
  // raw: GeoJSON Feature dengan geometry MultiPolygon [lon, lat]
  const geom = (raw as { geometry: { type: string; coordinates: number[][][][] } }).geometry;
  const polygons: RingLonLat[][] = [];
  const src =
    geom.type === 'MultiPolygon'
      ? geom.coordinates
      : geom.type === 'Polygon'
        ? [geom.coordinates]
        : [];
  for (const poly of src) {
    const rings: RingLonLat[] = poly.map((ring) => {
      let minLon = Infinity;
      let minLat = Infinity;
      let maxLon = -Infinity;
      let maxLat = -Infinity;
      const pts: [number, number][] = ring.map((p) => {
        const lon = p[0];
        const lat = p[1];
        if (lon < minLon) minLon = lon;
        if (lat < minLat) minLat = lat;
        if (lon > maxLon) maxLon = lon;
        if (lat > maxLat) maxLat = lat;
        return [lon, lat] as [number, number];
      });
      return { pts, bbox: [minLon, minLat, maxLon, maxLat] as [number, number, number, number] };
    });
    polygons.push(rings);
  }
  return { polygons };
}

const INDEX = new CoastIndex(buildRingLonLat(rawCoast));

/** Apakah titik (lat, lon) daratan? (perkiraan 1:50m — bukan untuk navigasi) */
export function isLand(lat: number, lon: number): boolean {
  return INDEX.isLand(lon, lat);
}

/** Atribusi wajib untuk peta & laporan. */
export const COASTLINE_ATTRIBUTION =
  'Garis pantai: Natural Earth land-50m (world-atlas, MIT) — perkiraan, bukan untuk navigasi/pelayaran; sumber utama produksi: BIG (geoservices.big.go.id)';

/** Ring garis pantai (lat/lon) untuk gambar peta sederhana saat ekspor PNG. */
export function coastlineRingsForBbox(
  minLat: number,
  minLon: number,
  maxLat: number,
  maxLon: number,
): [number, number][][] {
  const out: [number, number][][] = [];
  for (const poly of INDEX.multi.polygons) {
    const [bMinLon, bMinLat, bMaxLon, bMaxLat] = poly[0].bbox;
    if (bMaxLon < minLon || bMinLon > maxLon || bMaxLat < minLat || bMinLat > maxLat) continue;
    for (const ring of poly) {
      out.push(ring.pts.map(([lon, lat]) => [lat, lon]));
    }
  }
  return out;
}
