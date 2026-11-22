/**
 * REGISTRY TEMPLATE FORM ASLI AusSAR — Aeronautical drift worksheet
 * (App. K-6 bagian A & B, file "Aeronautical Drift Ws.pdf" hlm fisik 1,
 * 653.622×900.236 pt, rot 0). Kalibrasi dari path vektor file sendiri
 * (scripts/aussar_extract.py) — dua kolom kotak per baris (dir | nilai).
 *
 * Template K-6 adalah SATU lembar yang diisi dua kali (aircraft & parachute);
 * overlay menampilkan PASS AKTIF: aircraft bila aktif, selain itu parachute
 * (mengikuti konfigurasi klasik). B.13 (date/time end of glide) dihitung
 * klasik dengan format DTG Basarnas internal → 'unbound' (aturan §5.3).
 * Label N/S dan W/E tercetak gabungan (bukan opsi tunggal) → tidak ada
 * lingkaran belahan (aturan C.1 — huruf tidak diketik, tidak ada opsi tunggal).
 */
import type { AusSarFormDef, AusSarFormField } from './types';

const L = { x0: 341.69, x1: 411.69 };
const R = { x0: 451.69, x1: 521.69 };

function row(
  id: string,
  y: number,
  kind: 'input' | 'computed' | 'unbound',
  storeKey: string | undefined,
  note: string,
  both = false,
): AusSarFormField[] {
  const fields: AusSarFormField[] = [];
  if (both) {
    fields.push({ id: `${id}-dir`, page: 1, kind, storeKey: both ? `${id}-dir` : storeKey, line: { ...L, y }, noUnit: true, note: `${note} (kolom arah/kiri)` });
  }
  fields.push({ id: `${id}-val`, page: 1, kind, storeKey: `${id}-val`, line: { ...R, y }, noUnit: true, note: `${note} (kolom nilai/kanan)` });
  return fields;
}

export const AUSSAR_ADW_FORM: AusSarFormDef = {
  id: 'aussar-adw-k6',
  title: 'Aeronautical drift worksheet',
  docId: 'aussar-worksheet',
  file: 'Aeronautical Drift Ws.pdf',
  pages: [1],
  pageSize: { w: 653.622, h: 900.236 },
  rotation: 0,
  printedPageLabels: { 1: 'K-6' },
  fields: [
    { id: 'header-case-title', page: 1, kind: 'computed', storeKey: 'caseTitle', line: { x0: 115.63, x1: 323.69, y: 742.21 }, note: 'Header — Case title (mirror formData.caseTitle)' },
    { id: 'header-case-number', page: 1, kind: 'computed', storeKey: 'caseNumber', line: { x0: 388.7, x1: 467.69, y: 742.21 }, note: 'Header — Case number (mirror)' },
    { id: 'header-date', page: 1, kind: 'computed', storeKey: 'date', line: { x0: 494.59, x1: 553.58, y: 742.21 }, note: 'Header — Date (mirror)' },
    { id: 'header-planner', page: 1, kind: 'computed', storeKey: 'plannerName', line: { x0: 142.06, x1: 323.69, y: 721.71 }, note: "Header — Planner's name (mirror)" },
    { id: 'header-datum-number', page: 1, kind: 'computed', storeKey: 'datumNumber', line: { x0: 397.35, x1: 431.69, y: 721.71 }, note: 'Header — Datum number (mirror)' },
    { id: 'header-search-plan', page: 1, kind: 'computed', storeKey: 'searchPlan', line: { x0: 518.69, x1: 553.58, y: 721.71 }, note: 'Header — Search plan A/B/C (mirror searchPlanCase)' },
    { id: 'header-search-object', page: 1, kind: 'computed', storeKey: 'searchObject', line: { x0: 135.16, x1: 323.69, y: 688.71 }, note: 'Search object (mirror, teks)' },
    // ---- A — Estimated incident/bailout position ----
    ...row('A.1', 637.21, 'computed', undefined, 'A.1 — Date/time insiden (Z) + tanggal', true),
    ...row('A.2', 614.71, 'computed', undefined, 'A.2 — Latitude/longitude (N/S | W/E, format dm tanpa huruf)', true),
    // ---- B — Aircraft/parachute glide displacement ----
    { id: 'B.1-val', page: 1, kind: 'input', storeKey: 'B.1', line: { ...R, y: 530.21 }, note: 'B.1 — Alt_max (ft, input)' },
    { id: 'B.2-val', page: 1, kind: 'input', storeKey: 'B.2', line: { ...R, y: 507.71 }, note: 'B.2 — Alt_min / terrain (ft, input)' },
    { id: 'B.3-val', page: 1, kind: 'computed', storeKey: 'B.3', line: { ...R, y: 485.21 }, note: 'B.3 — Alt loss = Alt_max − Alt_min (ft)' },
    { id: 'B.4-val', page: 1, kind: 'input', storeKey: 'B.4', line: { ...R, y: 450.21 }, note: 'B.4 — Glide ratio gr (input; N-13 untuk parasut)' },
    { id: 'B.5-val', page: 1, kind: 'input', storeKey: 'B.5', line: { ...R, y: 427.71 }, note: 'B.5 — Glide TAS (kts, input)' },
    { id: 'B.6-val', page: 1, kind: 'computed', storeKey: 'B.6', line: { ...R, y: 392.71 }, note: 'B.6 — Rate of descent (ft/min; aircraft = TASg×101/g, parasut = input/N-13)' },
    { id: 'B.7-val', page: 1, kind: 'computed', storeKey: 'B.7', line: { ...R, y: 370.21 }, note: 'B.7 — Time of descent (min)' },
    { id: 'B.8-val', page: 1, kind: 'computed', storeKey: 'B.8', line: { ...R, y: 347.71 }, note: 'B.8 — Glide distance d_g (NM)' },
    { id: 'B.9-val', page: 1, kind: 'input', storeKey: 'B.9', line: { ...R, y: 325.21 }, note: 'B.9 — Descent heading (input; overlay menampilkan °T efektif klasik)' },
    ...row('B.10', 290.21, 'computed', undefined, 'B.10 — AWA selama glide (°T | kts)', true),
    ...row('B.11', 255.21, 'computed', undefined, 'B.11 — Downwind displacement d_d (°T | NM)', true),
    ...row('B.12', 220.21, 'computed', undefined, 'B.12 — Glide displacement d_a (°T | NM)', true),
    ...row('B.13', 185.21, 'unbound', undefined, 'B.13 — Date/time end of glide (format DTG internal klasik — menunggu keputusan)', true),
    ...row('B.14', 112.71, 'computed', undefined, 'B.14 — Lat/long end of glide (format dm tanpa huruf)', true),
  ],
};
