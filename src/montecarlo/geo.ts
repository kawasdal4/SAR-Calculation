/**
 * MONTE CARLO — utilitas geodesi ringan (bidang lokal, area, format).
 *
 * Perhitungan drift dilakukan di bidang lokal (offset NM dari datum) dengan
 * skala konvergensi meridian cos(lat) per langkah — akurat untuk skala
 * regional dan stabil dekat ekuator (spesifikasi §3.3).
 */

import type { LatLonRing, PocGrid } from './types';

export const KT_TO_NM_PER_H = 1.0; // 1 knot = 1 NM/jam (unit internal)
export const NM_TO_KM = 1.852;

/** Offset NM (x timur, y utara) → lat/lon derajat, relatif datum. */
export function offsetToLatLon(
  lat0: number,
  lon0: number,
  xNm: number,
  yNm: number,
): [number, number] {
  const lat = lat0 + yNm / 60;
  // skala lintang saat ini (bukan datum) — jaga akurasi lintang tinggi
  const latMid = lat0 + (yNm / 60) * 0.5;
  const cosLat = Math.max(0.05, Math.cos((latMid * Math.PI) / 180));
  const lon = lon0 + xNm / (60 * cosLat);
  return [lat, lon];
}

/** lat/lon → offset NM relatif datum. */
export function latLonToOffset(
  lat0: number,
  lon0: number,
  lat: number,
  lon: number,
): [number, number] {
  const y = (lat - lat0) * 60;
  const latMid = (lat0 + lat) * 0.5;
  const cosLat = Math.max(0.05, Math.cos((latMid * Math.PI) / 180));
  const x = (lon - lon0) * 60 * cosLat;
  return [x, y];
}

/** Jarak great-circle (NM) antara dua titik (haversine). */
export function haversineNm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3440.065; // radius bumi NM
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Luas ring (planar, koreksi cos(lat rata-rata)) dalam NM². Rumus sepatu. */
export function ringAreaNm2(ring: LatLonRing, refLat: number): number {
  const pts = ring.pts;
  const n = pts.length;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const [lat1, lon1] = pts[i];
    const [lat2, lon2] = pts[(i + 1) % n];
    sum += lon1 * lat2 - lon2 * lat1; // derajat²
  }
  const cosLat = Math.max(0.05, Math.cos((refLat * Math.PI) / 180));
  // derajat → NM: 1° lat = 60 NM; 1° lon = 60·cos(lat) NM
  return Math.abs(sum / 2) * 60 * 60 * cosLat;
}

/** Luas poligon berlubang = ring luar − jumlah lubang. */
export function polygonAreaNm2(poly: LatLonRing[], refLat: number): number {
  if (poly.length === 0) return 0;
  let area = ringAreaNm2(poly[0], refLat);
  for (let i = 1; i < poly.length; i++) area -= ringAreaNm2(poly[i], refLat);
  return area;
}

/** Luas total kumpulan poligon. */
export function polygonsAreaNm2(polys: LatLonRing[][], refLat: number): number {
  let a = 0;
  for (const p of polys) a += polygonAreaNm2(p, refLat);
  return a;
}

/** Luas sel-sel POC (jumlah sel × luas sel) dalam NM² — pembanding poligon. */
export function gridCellsAreaNm2(grid: PocGrid, refLat: number): number {
  const cosLat = Math.max(0.05, Math.cos((refLat * Math.PI) / 180));
  const cellNmLat = grid.cellDeg * 60;
  const cellNmLon = grid.cellDeg * 60 * cosLat;
  let count = 0;
  for (let i = 0; i < grid.poc.length; i++) if (grid.poc[i] > 0) count++;
  return count * cellNmLat * cellNmLon;
}

/** Format derajat desimal → DMS ringkas (untuk label peta & laporan). */
export function fmtDms(value: number, isLat: boolean): string {
  const hemi = isLat ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  const abs = Math.abs(value);
  const d = Math.floor(abs);
  const mFloat = (abs - d) * 60;
  const m = Math.floor(mFloat);
  const s = ((mFloat - m) * 60).toFixed(1);
  return `${d}°${String(m).padStart(2, '0')}'${s}"${hemi}`;
}

/** Format waktu UTC/WIB "YYYY-MM-DD HH:mm". */
export function fmtUtc(t: number): string {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}Z`;
}

export function fmtWib(t: number): string {
  const d = new Date(t + 7 * 3600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} WIB`;
}

// ---------------------------------------------------------------------------
// Format tanggal-waktu BASARNAS (TW — konvensi repo src/lib/sar/dtg.mjs):
//   TW MMDD HHMM X  →  bulan-tanggal, jam-menit, huruf zona NATO
//   (G = WIB, H = WITA, I = WIT, Z = UTC). Varian "Full" menambahkan
//   keterangan tanggal lengkap agar tahun terbaca di tabel/laporan.
// ---------------------------------------------------------------------------

const MONTH_SHORT_TW = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function twStamp(t: number, offsetMinutes: number): string {
  const d = new Date(t + offsetMinutes * 60_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `TW ${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())} ${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
}

function fullSuffix(t: number, offsetMinutes: number, zona: string): string {
  const d = new Date(t + offsetMinutes * 60_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCDate()} ${MONTH_SHORT_TW[d.getUTCMonth()]} ${d.getUTCFullYear()} ${p(d.getUTCHours())}.${p(d.getUTCMinutes())} ${zona}`;
}

/** TW Basarnas zona WIB — "TW 1125 1430 G". */
export function fmtTw(t: number): string {
  return `${twStamp(t, 420)} G`;
}

/** TW Basarnas zona UTC — "TW 1125 0730 Z". */
export function fmtTwZ(t: number): string {
  return `${twStamp(t, 0)} Z`;
}

/** TW Basarnas + keterangan lengkap WIB — "TW 1125 1430 G · 25 Nov 2026 14.30 WIB". */
export function fmtBasarnas(t: number): string {
  return `${twStamp(t, 420)} G · ${fullSuffix(t, 420, 'WIB')}`;
}

/** TW Basarnas + keterangan lengkap UTC — "TW 1125 0730 Z · 25 Nov 2026 07.30 UTC". */
export function fmtBasarnasZ(t: number): string {
  return `${twStamp(t, 0)} Z · ${fullSuffix(t, 0, 'UTC')}`;
}
