/**
 * DETEKSI PERKIRAAN LAUT/DARAT DARI KOORDINAT LKP — profil IAMSAR.
 *
 * Permintaan operator: "penentuan LKP berada di laut atau di darat, plot dulu
 * di peta — kalau sudah ketahuan LKP berada di mana, munculkan peta yang
 * sesuai ketentuan". Modul ini klasifikasi perkiraan dari data garis pantai
 * dunia (Natural Earth land-50m via world-atlas, disederhanakan Douglas-
 * Peucker ~1.3 km) memakai point-in-polygon (ray casting, murni sinkron).
 *
 * ATURAN PROVENANCE: deteksi BUKAN pengganti keputusan perencana. Nilai
 * keputusan operator `map.domain` (kunci store — 'laut' | 'darat') SELALU
 * menang; deteksi dipakai hanya untuk (a) saran urutan media + banner
 * "LKP terdeteksi di LAUT/DARAT (perkiraan garis pantai)" bila keputusan
 * belum diambil, dan (b) peringatan ketika deteksi bertentangan dengan
 * keputusan (bila operator ingin dikoreksi). Klasifikasi dekat pantai bisa
 * meleset (presisi 1:50m) — tampil sebagai PERKIRAAN, bukan fakta.
 */
import landFeature from '@/data/worldLand50.json';

type Ring = [number, number][];

const POLYGONS = (landFeature as unknown as {
  geometry: { coordinates: Ring[][] };
}).geometry.coordinates;

/** Ray casting satu ring (koordinat [lng, lat] — urutan GeoJSON). */
function pointInRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  const n = ring.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** true bila titik (lat, lng) jatuh pada darat (di luar lubang poligon). */
export function isPointOnLand(lat: number, lng: number): boolean {
  for (const rings of POLYGONS) {
    if (!rings.length) continue;
    if (pointInRing(lng, lat, rings[0])) {
      const inHole = rings.slice(1).some((h) => pointInRing(lng, lat, h));
      return !inHole;
    }
  }
  return false;
}

export type IamsarLkpEnvironment = 'laut' | 'darat' | null;

/**
 * Perkiraan letak LKP: 'darat' bila titik pada poligon darat; 'laut' bila di
 * luar (perairan); null bila koordinat tidak valid.
 */
export function detectLkpEnvironment(lat: number, lng: number): IamsarLkpEnvironment {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return isPointOnLand(lat, lng) ? 'darat' : 'laut';
}
