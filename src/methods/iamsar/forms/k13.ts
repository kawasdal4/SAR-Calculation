/**
 * REGISTRY TEMPLATE FORM ASLI — Datum worksheet (App. K-13/K-14, Vol II 2022).
 *
 * Sumber koordinat: path vektor GARIS ISIAN halaman PDF asli itu sendiri
 * (diekstrak dari content stream halaman 355/356 — form asli menggambar
 * garis isian sebagai path stroke, bukan kotak sel). Setiap field berisi
 * segmen garis isian aslinya; nilai overlay ditulis DI ATAS garis tersebut,
 * layar dan ekspor memakai SISTEM KOORDINAT TUNGGAL (poin PDF, origin
 * kiri-bawah, y ke atas; rotasi halaman 0 — terverifikasi).
 *
 * ATURAN: label/judul/nomor baris/instruksi TIDAK diketik ulang di UI —
 * semuanya tampil dari halaman asli. Registry hanya memetakan NILAI ke
 * garis isian. Nomor field = penomoran asli halaman (A.3, B.2, …, H.3).
 *
 * Field yang TIDAK ada di registry (tidak memiliki kunci store/engine atau
 * kotaknya berada di worksheet lain, bukan di K-13/K-14):
 *  - identitas kasus (Case title/number/Date/Planner/Datum number/Search
 *    plan/Search object) dan A.1 (Type of position), A.2 (Position
 *    date/time), B.1 (Commence search date/time), C.1 (ASW dir/laju —
 *    dari worksheet ASW) — disusul pada batch App. K lanjutan;
 *  - X (E-A.6), Y (E-C.5), De (E-B.3) dihitung engine tetapi kotaknya ada
 *    di worksheet "Total probable error of position (E)" terpisah —
 *    ditampilkan read-only di panel samping hingga form itu dipetakan.
 */
import type { IamsarWs1Inputs } from '@/lib/sar/iamsarWs1State';
import type { MarineDatumResult } from '@/methods/iamsar/datum';

/** Segmen garis isian asli (pt, y-up) — dipakai identik di layar & ekspor. */
export interface IamsarFormLine {
  x0: number;
  x1: number;
  /** posisi garis isian (baseline tulisan duduk ~2pt di atasnya). */
  y: number;
}

export interface IamsarFormField {
  /** Nomor baris ASLI + belahan (mis. "A.3-lat"). Juga id kalibrasi. */
  id: string;
  /** Halaman PDF fisik Vol II 2022. */
  page: 355 | 356;
  kind: 'input' | 'computed';
  /** kind=input → kunci IamsarWs1Inputs (dua arah). */
  storeKey?: keyof IamsarWs1Inputs;
  line: IamsarFormLine;
  /** Asal nilai (dokumentasi registry). */
  note: string;
}

export const IAMSAR_K13_FORM = {
  id: 'iamsar-k13-datum',
  /** Judul ASLI halaman (verbatim, hanya untuk identitas panel/error). */
  title: 'Datum worksheet for computing drift in the marine environment',
  docId: 'iamsar-vol-ii',
  /** Halaman PDF fisik (terverifikasi visual & teks cetak K-13/K-14). */
  pages: [355, 356] as const,
  /** MediaBox pt (terverifikasi dari PDF), rotasi 0. */
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 355: 'K-13', 356: 'K-14' },
  fields: [
    // ---- halaman 355 (K-13): bagian A–E (input) ----
    { id: 'A.3-lat', page: 355, kind: 'input', storeKey: 'lat', line: { x0: 369.21, x1: 439.21, y: 565.89 }, note: 'A.3 — Latitude of position (input pengguna)' },
    { id: 'A.3-lng', page: 355, kind: 'input', storeKey: 'lng', line: { x0: 479.21, x1: 549.21, y: 565.89 }, note: 'A.3 — Longitude of position (input pengguna)' },
    { id: 'B.2', page: 355, kind: 'input', storeKey: 'intervalHours', line: { x0: 479.21, x1: 549.21, y: 486.89 }, note: 'B.2 — Drift interval (jam, input pengguna)' },
    { id: 'C.2', page: 355, kind: 'input', storeKey: 'aswdVeKts', line: { x0: 479.21, x1: 549.21, y: 382.89 }, note: 'C.2 — ASWDVe (kts, input dari worksheet ASW)' },
    { id: 'D.1-dir', page: 355, kind: 'input', storeKey: 'twcDir', line: { x0: 369.21, x1: 439.21, y: 313.89 }, note: 'D.1 — TWC arah (°T, input pengguna)' },
    { id: 'D.1-spd', page: 355, kind: 'input', storeKey: 'twcSpeed', line: { x0: 479.21, x1: 549.21, y: 313.89 }, note: 'D.1 — TWC laju (kts, input pengguna)' },
    { id: 'D.2', page: 355, kind: 'input', storeKey: 'twcError', line: { x0: 479.21, x1: 549.21, y: 291.39 }, note: 'D.2 — TWCe (kts, input pengguna)' },
    { id: 'E.1-dir', page: 355, kind: 'input', storeKey: 'lwLeftDir', line: { x0: 369.21, x1: 439.21, y: 222.39 }, note: 'E.1 — LW kiri arah (°T, input pengguna)' },
    { id: 'E.1-spd', page: 355, kind: 'input', storeKey: 'lwLeftSpeed', line: { x0: 479.21, x1: 549.21, y: 222.39 }, note: 'E.1 — LW kiri laju (kts, input pengguna)' },
    { id: 'E.2-dir', page: 355, kind: 'input', storeKey: 'lwRightDir', line: { x0: 369.21, x1: 439.21, y: 199.89 }, note: 'E.2 — LW kanan arah (°T, input pengguna)' },
    { id: 'E.2-spd', page: 355, kind: 'input', storeKey: 'lwRightSpeed', line: { x0: 479.21, x1: 549.21, y: 199.89 }, note: 'E.2 — LW kanan laju (kts, input pengguna)' },
    { id: 'E.3', page: 355, kind: 'input', storeKey: 'lwError', line: { x0: 479.21, x1: 549.21, y: 177.39 }, note: 'E.3 — LWe (kts, input pengguna)' },
    // ---- halaman 356 (K-14): bagian F–H (hasil engine) ----
    { id: 'F.1-kiri', page: 356, kind: 'computed', line: { x0: 340.87, x1: 410.87, y: 694.98 }, note: 'F.1 — Drift direction kiri (°T, engine)' },
    { id: 'F.1-kanan', page: 356, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 694.98 }, note: 'F.1 — Drift direction kanan (°T, engine)' },
    { id: 'F.2-kiri', page: 356, kind: 'computed', line: { x0: 340.87, x1: 410.87, y: 672.48 }, note: 'F.2 — Drift speed kiri (kts, engine)' },
    { id: 'F.2-kanan', page: 356, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 672.48 }, note: 'F.2 — Drift speed kanan (kts, engine)' },
    { id: 'F.3-kiri', page: 356, kind: 'computed', line: { x0: 340.87, x1: 410.87, y: 649.98 }, note: 'F.3 — Drift distance kiri = F.2 × B.2 (NM, engine)' },
    { id: 'F.3-kanan', page: 356, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 649.98 }, note: 'F.3 — Drift distance kanan = F.2 × B.2 (NM, engine)' },
    { id: 'F.4', page: 356, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 609.98 }, note: 'F.4 — DVe (kts, engine)' },
    { id: 'G.1-lat', page: 356, kind: 'computed', line: { x0: 340.87, x1: 410.87, y: 533.48 }, note: 'G.1 — Datum kiri latitude (engine, WGS-84)' },
    { id: 'G.1-lng', page: 356, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 533.48 }, note: 'G.1 — Datum kiri longitude (engine, WGS-84)' },
    { id: 'G.2-lat', page: 356, kind: 'computed', line: { x0: 340.87, x1: 410.87, y: 510.98 }, note: 'G.2 — Datum kanan latitude (engine, WGS-84)' },
    { id: 'G.2-lng', page: 356, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 510.98 }, note: 'G.2 — Datum kanan longitude (engine, WGS-84)' },
    { id: 'G.3', page: 356, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 488.48 }, note: 'G.3 — DD (NM, engine)' },
    { id: 'H.1', page: 356, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 424.48 }, note: 'H.1 — E² (NM², engine)' },
    { id: 'H.2', page: 356, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 401.98 }, note: 'H.2 — E (NM, engine)' },
    { id: 'H.3', page: 356, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 379.48 }, note: 'H.3 — SR = DD/E (engine; unit tidak tercetak di form asli)' },
  ],
} as const satisfies {
  id: string;
  title: string;
  docId: string;
  pages: readonly [355, 356];
  pageSize: { w: number; h: number };
  printedPageLabels: Record<number, string>;
  fields: readonly IamsarFormField[];
};

export type IamsarK13FieldId = (typeof IAMSAR_K13_FORM.fields)[number]['id'];

/**
 * Nilai overlay per field: input pengguna tampil apa adanya (teks mentah
 * store), hasil engine diformat tetap. Fungsi MURNI — dipakai identik di
 * layar dan ekspor PDF (satu sumber kebenaran nilai).
 */
export function resolveK13FieldValue(
  field: IamsarFormField,
  inputs: IamsarWs1Inputs,
  result: MarineDatumResult | null,
): string {
  if (field.kind === 'input') {
    return field.storeKey ? inputs[field.storeKey] : '';
  }
  if (!result) return '';
  switch (field.id) {
    case 'F.1-kiri':
      return result.drift.left.dirDegT.toFixed(1);
    case 'F.1-kanan':
      return result.drift.right.dirDegT.toFixed(1);
    case 'F.2-kiri':
      return result.drift.left.speedKts.toFixed(2);
    case 'F.2-kanan':
      return result.drift.right.speedKts.toFixed(2);
    case 'F.3-kiri':
      return result.drift.left.distNm.toFixed(2);
    case 'F.3-kanan':
      return result.drift.right.distNm.toFixed(2);
    case 'F.4':
      return result.dveKts.toFixed(2);
    case 'G.1-lat':
      return formatDmForForm(result.datumLeft.lat, 'lat');
    case 'G.1-lng':
      return formatDmForForm(result.datumLeft.lng, 'lng');
    case 'G.2-lat':
      return formatDmForForm(result.datumRight.lat, 'lat');
    case 'G.2-lng':
      return formatDmForForm(result.datumRight.lng, 'lng');
    case 'G.3':
      return result.ddNm.toFixed(2);
    case 'H.1':
      return (result.e.E * result.e.E).toFixed(2);
    case 'H.2':
      return result.e.E.toFixed(2);
    case 'H.3':
      return result.sr === null ? '' : result.sr.toFixed(2);
    default:
      return '';
  }
}

/** Derajat desimal → teks derajat-menit pada form (gaya K-13: 37-48.7N, 065-26.3W). */
function formatDmForForm(deg: number, axis: 'lat' | 'lng'): string {
  const hemi = axis === 'lat' ? (deg < 0 ? 'S' : 'N') : deg < 0 ? 'W' : 'E';
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const m = (abs - d) * 60;
  const degTxt = axis === 'lng' ? String(d).padStart(3, '0') : String(d);
  return `${degTxt}-${m.toFixed(1).padStart(4, '0')}${hemi}`;
}

/**
 * Pemetaan pt → px layar (satu-satunya transformasi; ekspor memakai pt
 * langsung, sehingga keduanya konsisten dari registry yang sama).
 * scale = lebar lembar px / lebar halaman pt.
 */
export function formLineToScreenBox(
  line: IamsarFormLine,
  pageH: number,
  scale: number,
): { left: number; top: number; width: number; height: number } {
  return {
    left: line.x0 * scale,
    top: (pageH - (line.y + 12)) * scale,
    width: (line.x1 - line.x0) * scale,
    height: 14 * scale,
  };
}
