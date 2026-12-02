/**
 * DETEKSI OTOMATIS LAUT/DARAT dari koordinat search pattern — permintaan
 * operator AusSAR: apabila SRU hanya mencari di area laut, Worksheet 3
 * (darat) tidak perlu diisi. Deteksi "di cek di peta" memakai polygon
 * darat Natural Earth 50m (public/data/land-polys.json — 1.358 ring yang
 * sudah disederhanakan ±2 desimal; outer+hole diratakan jadi satu daftar
 * ring, tes titik pakai parity GENAP-GANJIL global sehingga hole otomatis
 * benar). MURNI — tanpa dependensi peta eksternal; data di-fetch sekali
 * lalu di-cache modul.
 */

export type SeaLandVerdict = 'water' | 'land';

export interface SeaLandPoint {
  lat: number;
  lng: number;
}

interface LandPolysFile {
  rings: number[][][];
}

let landRings: number[][][] | null = null;
let landLoad: Promise<number[][][] | null> | null = null;

/** Muat (sekali, cache modul) dataset ring darat dari /data/land-polys.json. */
export function preloadSeaLandData(): Promise<number[][][] | null> {
  if (landLoad) return landLoad;
  landLoad = (async () => {
    try {
      const res = await fetch('/data/land-polys.json');
      if (!res.ok) return null;
      const data = (await res.json()) as LandPolysFile;
      landRings = Array.isArray(data?.rings) && data.rings.length > 0 ? data.rings : null;
      return landRings;
    } catch {
      return null;
    }
  })();
  return landLoad;
}

/** Titik di darat? — parity genap-ganjil atas seluruh ring (ray casting). */
export function pointIsOnLand(lat: number, lng: number, rings: number[][][]): boolean {
  let inside = false;
  for (const ring of rings) {
    const n = ring.length;
    if (n < 3) continue;
    let i = 0;
    let j = n - 1;
    while (i < n) {
      const xi = ring[i][0];
      const yi = ring[i][1];
      const xj = ring[j][0];
      const yj = ring[j][1];
      if ((yi > lat) !== (yj > lat)) {
        const xint = ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
        if (lng < xint) inside = !inside;
      }
      j = i;
      i += 1;
    }
  }
  return inside;
}

/**
 * Deteksi lingkungan search dari sampel koordinat search pattern:
 * - 'land'  → ADA titik pola yang jatuh di darat (Worksheet 3 perlu diisi),
 * - 'water' → SEMUA titik pola di laut (Worksheet 3 tidak perlu diisi),
 * - null    → titik kosong / dataset gagal dimuat (tidak dapat menyimpulkan).
 */
export async function detectSeaLand(points: SeaLandPoint[]): Promise<SeaLandVerdict | null> {
  const pts = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  if (pts.length === 0) return null;
  const rings = landRings ?? (await preloadSeaLandData());
  if (!rings) return null;
  for (const p of pts) {
    if (pointIsOnLand(p.lat, p.lng, rings)) return 'land';
  }
  return 'water';
}
