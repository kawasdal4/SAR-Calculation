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
 *  - A.1 (Type of position LKP/EIP/PD) — sementara keputusan operator
 *    (identitas) yang belum punya kunci store.
 *  - X (E-A.6), Y (E-C.5), De (E-B.3) dihitung engine tetapi kotaknya ada
 *    di worksheet "Total probable error of position (E)" terpisah —
 *    ditampilkan read-only di panel samping hingga form itu dipetakan.
 *
 * IDENTITAS HEADER K-13 (permintaan operator — worksheet terlampir): 7 kotak
 * header hlm 355 terikat kunci `id.*` (input dua arah + derivasi bersama
 * ./identityHeader) YANG SAMA dengan worksheet AWA/ADW/ASW/EA — satu store,
 * worksheet terlampir otomatis mengikuti:
 *  - id.caseTitle  — judul kasus ringkas hasil analisis AI asisten dari soal
 *    (mis. "PK-TAL Lost Contact"); isian operator/AI selalu menang;
 *  - id.caseNumber / id.datumNumber — default "01" (editable);
 *  - id.date — TANGGAL SAAT INPUT (hari ini) format Basarnas MMDD
 *    (instruksi operator "tanggal di-input nilainya"); ketikan operator/AI
 *    menang (aturan b.2);
 *  - id.planner — nama perencana mengikuti akun login (seed chain tab);
 *  - id.searchPlan — huruf search plan (default "A"); lingkaran A/B/C
 *    tergambar mengikuti nilai (source decision, aturan C.2);
 *  - id.searchObject — objek pencarian dari analisis AI asisten; diterapkan
 *    SETELAH operator mengonfirmasi pilihan di kartu konfirmasi kolom chat
 *    (IamsarSearchObjectCard — pola kartu konfirmasi profil AusSAR).
 * Koordinat garis isian header diekstrak dari path vektor hlm 355
 * (scripts/k13_header_calib.py — PyMuPDF, konvensi y-naik yang sama
 * batch5_calib.py).
 *
 * A.2 (Position Date/time), B.1 (Commence search date/time) dan B.2 (Drift
 * interval) TERIKAT store + DERIVASI OTOMATIS (permintaan operator —
 * ./datumAutoFill): kotak yang kosong diisi dari worksheet hulu — A.2/B.1 =
 * tanggal-waktu Distress Time worksheet ASW (hasil ADW B.13 > kotak
 * Distress Time ASW), B.2 = Total hours (D) worksheet ASW. A.3 (posisi
 * LKP) yang kosong diisi hasil ADW point B.14 (posisi akhir glide, pass
 * aktif; fallback posisi insiden A.2 ADW). Isian operator/AI selalu menang.
 */
import type { IamsarFormField, IamsarFormDef, IamsarResolveContext } from './types';
import { formatDmsDisplay } from './overlay';
import { lookupComputed, lookupValue } from '@/lib/sar/iamsarFormState';
import { deriveAswDistressFromAdwB13 } from './aswDistress';
import { deriveIamsarIdentityHeader } from './identityHeader';
import {
  datumIntervalHoursFromAsw,
  deriveDatumDistressDateTime,
  deriveDatumStartPos,
} from './datumAutoFill';

// Tipe & transformasi layar digeneralisasi ke ./types (batch R2-1) —
// diekspor ulang di sini demi kompatibilitas pemakaian lama (R1).
export type { IamsarFormField, IamsarFormDef, IamsarFormLine } from './types';
export { formLineToScreenBox } from './types';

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
    // ---- halaman 355 (K-13): identitas header (kunci id.* bersama) ----
    // Koordinat = path vektor halaman asli (scripts/k13_header_calib.py);
    // layout baris: y 741.4 Case title/number/Date, y 719.9 Planner/Datum
    // number/Search plan, y 696.4 Search object.
    { id: 'header-case-title', page: 355, kind: 'input', storeKey: 'id.caseTitle', line: { x0: 147.21, x1: 351.21, y: 741.39 }, note: 'Header — Case title: judul kasus ringkas (analisis AI asisten dari soal, mis. "PK-TAL Lost Contact"; input operator/AI)' },
    { id: 'header-case-number', page: 355, kind: 'input', storeKey: 'id.caseNumber', line: { x0: 419.14, x1: 495.21, y: 741.39 }, note: 'Header — Case number (default "01", editable; input)' },
    { id: 'header-date', page: 355, kind: 'input', storeKey: 'id.date', line: { x0: 522.11, x1: 581.10, y: 741.39 }, note: 'Header — Date: tanggal SAAT INPUT (hari ini) format Basarnas MMDD (ketikan operator/AI menang; input)' },
    { id: 'header-planner', page: 355, kind: 'input', storeKey: 'id.planner', line: { x0: 169.58, x1: 351.21, y: 719.89 }, note: 'Header — Planner\'s name (otomatis nama akun login sampai disunting manual; input)' },
    { id: 'header-datum-number', page: 355, kind: 'input', storeKey: 'id.datumNumber', line: { x0: 427.79, x1: 459.21, y: 719.89 }, note: 'Header — Datum number (default "01", editable; input)' },
    { id: 'header-search-plan', page: 355, kind: 'input', storeKey: 'id.searchPlan', line: { x0: 546.21, x1: 581.10, y: 719.89 }, note: 'Header — Search plan A/B/C (default "A" — dilingkari otomatis; input)' },
    { id: 'header-search-object', page: 355, kind: 'input', storeKey: 'id.searchObject', line: { x0: 162.68, x1: 351.21, y: 696.39 }, note: 'Header — Search object (analisis AI asisten; diterapkan setelah operator konfirmasi pilihan di kartu kolom chat; input)' },
    // ---- halaman 355 (K-13): bagian A–E (input) ----
    // A.2 Position Date/time & B.1 Commence search date/time — kotak PERTAMA
    // (huruf Z tercetak sesudahnya, x 444.47) = JAM HHMM; kotak KEDUA =
    // TANGGAL format Basarnas MMDD (mis. 27 Maret → "0327"). Kosong →
    // DERIVASI OTOMATIS dari Distress Time worksheet ASW (datumAutoFill):
    // hasil ADW B.13 bila ADW sudah menghitung akhir glide, fallback kotak
    // Distress Time ASW; isian operator/AI selalu menang.
    { id: 'A.2-time', page: 355, kind: 'input', storeKey: 'datum.A.2-time', line: { x0: 369.21, x1: 439.21, y: 588.39 }, note: 'A.2 — Position Date/time: JAM HHMM pada kotak pertama (Z tercetak sesudahnya; nilai TIDAK menambah Z; zona lain dikonversi ke UTC seperti tab Hitung Dasar; kosong = otomatis dari Distress Time ASW/ADW B.13; input)' },
    { id: 'A.2-date', page: 355, kind: 'input', storeKey: 'datum.A.2-date', line: { x0: 479.21, x1: 549.21, y: 588.39 }, note: 'A.2 — Position Date/time: TANGGAL kotak kedua, format Basarnas MMDD (mis. 0327); kosong = otomatis dari Distress Time ASW/ADW B.13; input' },
    { id: 'A.3-lat', page: 355, kind: 'input', storeKey: 'lat', line: { x0: 369.21, x1: 439.21, y: 565.89 }, note: 'A.3 — Latitude of position (input pengguna; kosong = otomatis hasil ADW B.14 pass aktif, fallback posisi insiden A.2 ADW)' },
    { id: 'A.3-lng', page: 355, kind: 'input', storeKey: 'lng', line: { x0: 479.21, x1: 549.21, y: 565.89 }, note: 'A.3 — Longitude of position (input pengguna; kosong = otomatis hasil ADW B.14 pass aktif, fallback posisi insiden A.2 ADW)' },
    // B.1 Commence search date/time — layout sama dengan A.2: kotak PERTAMA
    // (Z tercetak di x 444.47) = JAM HHMM, kotak KEDUA = TANGGAL MMDD.
    // Kosong → derivasi otomatis dari Distress Time worksheet ASW (sumber
    // sama dengan A.2 — datum ber-anchored di distress, lama hanyut di B.2).
    { id: 'B.1-time', page: 355, kind: 'input', storeKey: 'datum.B.1-time', line: { x0: 369.21, x1: 439.21, y: 509.39 }, note: 'B.1 — Commence search date/time: JAM HHMM kotak pertama (Z tercetak sesudahnya; kosong = otomatis dari Distress Time ASW/ADW B.13; input)' },
    { id: 'B.1-date', page: 355, kind: 'input', storeKey: 'datum.B.1-date', line: { x0: 479.21, x1: 549.21, y: 509.39 }, note: 'B.1 — Commence search date/time: TANGGAL kotak kedua format Basarnas MMDD (kosong = otomatis dari Distress Time ASW/ADW B.13; input)' },
    { id: 'B.2', page: 355, kind: 'input', storeKey: 'intervalHours', line: { x0: 479.21, x1: 549.21, y: 486.89 }, note: 'B.2 — Drift interval (jam; kosong = otomatis Total hours (D) worksheet ASW; input pengguna)' },
    { id: 'C.1-dir', page: 355, kind: 'computed', line: { x0: 369.21, x1: 439.21, y: 417.89 }, note: 'C.1 — ASW arah (°T, readback worksheet ASW A.2, read-only; override tercatat)' },
    { id: 'C.1-spd', page: 355, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 417.89 }, note: 'C.1 — ASW laju (kts, readback worksheet ASW A.2, read-only; override tercatat)' },
    { id: 'C.2', page: 355, kind: 'input', storeKey: 'aswdVeKts', line: { x0: 479.21, x1: 549.21, y: 382.89 }, note: 'C.2 — ASWDVe (kts, input dari worksheet ASW)' },
    { id: 'D.1-dir', page: 355, kind: 'computed', line: { x0: 369.21, x1: 439.21, y: 313.89 }, note: 'D.1 — TWC arah (°T, efektif: hasil worksheet TWC > manual; override kunci twcDir)' },
    { id: 'D.1-spd', page: 355, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 313.89 }, note: 'D.1 — TWC laju (kts, efektif: hasil worksheet TWC > manual; override kunci twcSpeed)' },
    { id: 'D.2', page: 355, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 291.39 }, note: 'D.2 — TWCe (kts, efektif: B.6 worksheet TWC > manual; override kunci twcError)' },
    { id: 'E.1-dir', page: 355, kind: 'computed', line: { x0: 369.21, x1: 439.21, y: 222.39 }, note: 'E.1 — LW kiri arah (°T, efektif: baris 6a worksheet LW > manual; override kunci lwLeftDir)' },
    { id: 'E.1-spd', page: 355, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 222.39 }, note: 'E.1 — LW kiri laju (kts, efektif: baris 6a worksheet LW > manual; override kunci lwLeftSpeed)' },
    { id: 'E.2-dir', page: 355, kind: 'computed', line: { x0: 369.21, x1: 439.21, y: 199.89 }, note: 'E.2 — LW kanan arah (°T, efektif: baris 6b worksheet LW > manual; override kunci lwRightDir)' },
    { id: 'E.2-spd', page: 355, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 199.89 }, note: 'E.2 — LW kanan laju (kts, efektif: baris 6b worksheet LW > manual; override kunci lwRightSpeed)' },
    { id: 'E.3', page: 355, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 177.39 }, note: 'E.3 — LWe (kts, efektif: baris 7 worksheet LW > manual; override kunci lwError)' },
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
  /**
   * Target "circle one" TERCETAK (kotak huruf per karakter — diekstrak
   * scripts/r2cal_chars.py dari hlm 355/356). Lingkaran digambar HANYA bila
   * nilai sumber cocok (aturan C.2): hemisfer A.3 dari lat/lng store,
   * hemisfer G.1/G.2 dari hasil engine; Search plan A/B/C = decision kunci
   * id.searchPlan (default "A" seed store); LKP/EIP/PD menunggu kunci store
   * → sementara tidak pernah digambar (tanpa teks palsu).
   */
  circles: [
    // ---- hlm 355 · A.3 (belahan dari input pengguna) ----
    { id: 'A.3-lat-N', page: 355, option: 'N', source: { kind: 'coord', fieldId: 'A.3-lat' }, box: { x0: 444.49, x1: 452.66, y0: 564.09, y1: 576.58 }, note: 'A.3 — belahan latitude (N tercetak)' },
    { id: 'A.3-lat-S', page: 355, option: 'S', source: { kind: 'coord', fieldId: 'A.3-lat' }, box: { x0: 455.69, x1: 460.94, y0: 564.09, y1: 576.58 }, note: 'A.3 — belahan latitude (S tercetak)' },
    { id: 'A.3-lng-W', page: 355, option: 'W', source: { kind: 'coord', fieldId: 'A.3-lng' }, box: { x0: 554.5, x1: 565.0, y0: 564.09, y1: 576.58 }, note: 'A.3 — belahan longitude (W tercetak)' },
    { id: 'A.3-lng-E', page: 355, option: 'E', source: { kind: 'coord', fieldId: 'A.3-lng' }, box: { x0: 567.69, x1: 572.94, y0: 564.09, y1: 576.58 }, note: 'A.3 — belahan longitude (E tercetak)' },
    // ---- hlm 355 · A.1 Type of position (keputusan operator, kunci
    //      `dt.a1` — default "LKP" seed store; permintaan operator
    //      "lingkari point A.1 Last Known Position Estimated secara
    //      default (editable)" — lingkaran pindah mengikuti nilai dt.a1). ----
    { id: 'A.1-LKP', page: 355, option: 'LKP', source: { kind: 'decision', storeKey: 'dt.a1' }, box: { x0: 459.22, x1: 476.51, y0: 640.09, y1: 652.58 }, note: 'A.1 — LKP (default terlingkar; keputusan operator dt.a1)' },
    { id: 'A.1-EIP', page: 355, option: 'EIP', source: { kind: 'decision', storeKey: 'dt.a1' }, box: { x0: 459.21, x1: 472.87, y0: 627.59, y1: 640.08 }, note: 'A.1 — EIP (keputusan operator dt.a1)' },
    { id: 'A.1-PD', page: 355, option: 'PD', source: { kind: 'decision', storeKey: 'dt.a1' }, box: { x0: 459.22, x1: 473.09, y0: 615.09, y1: 627.59 }, note: 'A.1 — PD (keputusan operator dt.a1)' },
    // ---- hlm 355 · Search plan A/B/C — decision kunci id.searchPlan
    //      (default "A" seed store — aturan C.2; kotak huruf tercetak hlm 355
    //      terekalibrasi sejak R2 — identik worksheet ASW/AWA/ADW). ----
    { id: 'header-plan-A', page: 355, option: 'A', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 517.04, x1: 524.04, y0: 718.09, y1: 730.58 }, note: 'Header — Search plan A (tergambar bila id.searchPlan = "A")' },
    { id: 'header-plan-B', page: 355, option: 'B', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 526.96, x1: 533.38, y0: 718.09, y1: 730.58 }, note: 'Header — Search plan B (tergambar bila id.searchPlan = "B")' },
    { id: 'header-plan-C', page: 355, option: 'C', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 536.3, x1: 543.3, y0: 718.09, y1: 730.58 }, note: 'Header — Search plan C (tergambar bila id.searchPlan = "C")' },
    // ---- hlm 356 · G.1/G.2 (belahan dari hasil engine WGS-84) ----
    { id: 'G.1-lat-N', page: 356, option: 'N', source: { kind: 'coord', fieldId: 'G.1-lat' }, box: { x0: 416.13, x1: 424.3, y0: 531.69, y1: 544.19 }, note: 'G.1 — belahan datum kiri latitude (N tercetak)' },
    { id: 'G.1-lat-S', page: 356, option: 'S', source: { kind: 'coord', fieldId: 'G.1-lat' }, box: { x0: 427.32, x1: 432.57, y0: 531.69, y1: 544.19 }, note: 'G.1 — belahan datum kiri latitude (S tercetak)' },
    { id: 'G.1-lng-W', page: 356, option: 'W', source: { kind: 'coord', fieldId: 'G.1-lng' }, box: { x0: 526.14, x1: 536.64, y0: 531.69, y1: 544.19 }, note: 'G.1 — belahan datum kiri longitude (W tercetak)' },
    { id: 'G.1-lng-E', page: 356, option: 'E', source: { kind: 'coord', fieldId: 'G.1-lng' }, box: { x0: 539.32, x1: 544.57, y0: 531.69, y1: 544.19 }, note: 'G.1 — belahan datum kiri longitude (E tercetak)' },
    { id: 'G.2-lat-N', page: 356, option: 'N', source: { kind: 'coord', fieldId: 'G.2-lat' }, box: { x0: 416.15, x1: 424.32, y0: 509.19, y1: 521.69 }, note: 'G.2 — belahan datum kanan latitude (N tercetak)' },
    { id: 'G.2-lat-S', page: 356, option: 'S', source: { kind: 'coord', fieldId: 'G.2-lat' }, box: { x0: 427.34, x1: 432.59, y0: 509.19, y1: 521.69 }, note: 'G.2 — belahan datum kanan latitude (S tercetak)' },
    { id: 'G.2-lng-W', page: 356, option: 'W', source: { kind: 'coord', fieldId: 'G.2-lng' }, box: { x0: 526.16, x1: 536.66, y0: 509.19, y1: 521.69 }, note: 'G.2 — belahan datum kanan longitude (W tercetak)' },
    { id: 'G.2-lng-E', page: 356, option: 'E', source: { kind: 'coord', fieldId: 'G.2-lng' }, box: { x0: 539.34, x1: 544.59, y0: 509.19, y1: 521.69 }, note: 'G.2 — belahan datum kanan longitude (E tercetak)' },
  ],
} as const satisfies IamsarFormDef;

export type IamsarK13FieldId = (typeof IAMSAR_K13_FORM.fields)[number]['id'];

/**
 * Nilai overlay per field: input pengguna tampil apa adanya (teks mentah
 * store), hasil engine diformat tetap. Fungsi MURNI — dipakai identik di
 * layar dan ekspor PDF (satu sumber kebenaran nilai).
 */
export function resolveK13FieldValue(
  field: IamsarFormField,
  ctx: IamsarResolveContext,
): string {
  const { store, results } = ctx;
  if (field.kind === 'input') {
    const manual = field.storeKey ? lookupValue(store, field.storeKey) : '';
    if (manual.trim() !== '') return manual;
    // DERIVASI OTOMATIS kotak header yang kosong (permintaan operator —
    // ./identityHeader: Case/Datum number "01", Date MMDD, Search plan "A");
    // kotak A.2/B.1/A.3/B.2 memakai derivasi datumAutoFill di switch bawah.
    if (field.id.startsWith('header-')) {
      return deriveIamsarIdentityHeader(field.id, (k) => lookupValue(store, k));
    }
    // DERIVASI OTOMATIS kotak kosong (permintaan operator — datumAutoFill;
    // precedensi aturan b.2: isian operator/AI di atas selalu menang):
    //   A.2/B.1 = tanggal-waktu Distress Time worksheet ASW
    //     (hasil ADW B.13 pass aktif > kotak Distress Time ASW);
    //   A.3     = hasil worksheet ADW point B.14 (posisi akhir glide,
    //     pass aktif) — fallback posisi insiden A.2 ADW;
    //   B.2     = Total hours (D) worksheet ASW.
    const getVal = (key: string): string => lookupValue(store, key);
    switch (field.id) {
      case 'A.2-time':
      case 'B.1-time':
        return deriveDatumDistressDateTime(getVal, deriveAswDistressFromAdwB13(store, results))?.timeHhmm ?? '';
      case 'A.2-date':
      case 'B.1-date':
        return deriveDatumDistressDateTime(getVal, deriveAswDistressFromAdwB13(store, results))?.dateMmdd ?? '';
      case 'A.3-lat': {
        const pos = deriveDatumStartPos(getVal, results.adwPass1, results.adwPass2);
        return pos ? formatDmsDisplay(pos.lat, 'lat').text : '';
      }
      case 'A.3-lng': {
        const pos = deriveDatumStartPos(getVal, results.adwPass1, results.adwPass2);
        return pos ? formatDmsDisplay(pos.lng, 'lng').text : '';
      }
      case 'B.2': {
        const hours = datumIntervalHoursFromAsw(results.asw);
        return hours !== null ? hours.toFixed(2) : '';
      }
    }
    return manual;
  }
  const datumInput = results.datumInput;
  // D/E efektif: override tercatat > worksheet hulu (engine) > manual legacy
  const effective = (key: string, engine: string): string =>
    lookupComputed(store, key, engine !== '' ? engine : lookupValue(store, key));
  const num1 = (raw: string): string => {
    const v = parseFloat(raw);
    return Number.isFinite(v) ? v.toFixed(1) : '';
  };
  const num2 = (raw: string): string => {
    const v = parseFloat(raw);
    return Number.isFinite(v) ? v.toFixed(2) : '';
  };
  if (datumInput) {
    switch (field.id) {
      case 'C.1-dir':
        return lookupComputed(store, 'k13.C.1-dir', results.asw?.aswDirDegT != null ? results.asw.aswDirDegT.toFixed(1) : '');
      case 'C.1-spd':
        return lookupComputed(store, 'k13.C.1-spd', results.asw?.aswSpeedKts != null ? results.asw.aswSpeedKts.toFixed(2) : '');
      case 'D.1-dir':
        return effective('twcDir', datumInput.twc.dirDegT.toFixed(1));
      case 'D.1-spd':
        return effective('twcSpeed', datumInput.twc.speedKts.toFixed(2));
      case 'D.2':
        return effective('twcError', datumInput.twc.errorKts.toFixed(2));
      case 'E.1-dir':
        return effective('lwLeftDir', datumInput.lw.left.dirDegT.toFixed(1));
      case 'E.1-spd':
        return effective('lwLeftSpeed', datumInput.lw.left.speedKts.toFixed(2));
      case 'E.2-dir':
        return effective('lwRightDir', datumInput.lw.right.dirDegT.toFixed(1));
      case 'E.2-spd':
        return effective('lwRightSpeed', datumInput.lw.right.speedKts.toFixed(2));
      case 'E.3':
        return effective('lwError', datumInput.lw.errorKts.toFixed(2));
    }
  }
  switch (field.id) {
    case 'C.1-dir':
      return lookupComputed(store, 'k13.C.1-dir', results.asw?.aswDirDegT != null ? results.asw.aswDirDegT.toFixed(1) : '');
    case 'C.1-spd':
      return lookupComputed(store, 'k13.C.1-spd', results.asw?.aswSpeedKts != null ? results.asw.aswSpeedKts.toFixed(2) : '');
    // tanpa engine hulu → D/E tampil nilai manual legacy (perilaku R1)
    case 'D.1-dir':
      return lookupComputed(store, 'twcDir', num1(lookupValue(store, 'twcDir')));
    case 'D.1-spd':
      return lookupComputed(store, 'twcSpeed', num2(lookupValue(store, 'twcSpeed')));
    case 'D.2':
      return lookupComputed(store, 'twcError', num2(lookupValue(store, 'twcError')));
    case 'E.1-dir':
      return lookupComputed(store, 'lwLeftDir', num1(lookupValue(store, 'lwLeftDir')));
    case 'E.1-spd':
      return lookupComputed(store, 'lwLeftSpeed', num2(lookupValue(store, 'lwLeftSpeed')));
    case 'E.2-dir':
      return lookupComputed(store, 'lwRightDir', num1(lookupValue(store, 'lwRightDir')));
    case 'E.2-spd':
      return lookupComputed(store, 'lwRightSpeed', num2(lookupValue(store, 'lwRightSpeed')));
    case 'E.3':
      return lookupComputed(store, 'lwError', num2(lookupValue(store, 'lwError')));
  }
  const result = results.datum;
  if (!result) return '';
  switch (field.id) {
    case 'F.1-kiri':
      return result.drift.left.dirDegT.toFixed(1);
    case 'F.1-kanan':
      return result.drift.right.dirDegT.toFixed(1);
    case 'F.2-kiri':
      // 3 desimal agar F.2 × B.2 terbaca cocok dengan F.3 (aturan D) —
      // nilai mentah engine tetap dipakai di seluruh rantai hitung.
      return result.drift.left.speedKts.toFixed(3);
    case 'F.2-kanan':
      return result.drift.right.speedKts.toFixed(3);
    case 'F.3-kiri':
      // distNm = speedKts × interval (persis di engine) → 3 desimal.
      return result.drift.left.distNm.toFixed(3);
    case 'F.3-kanan':
      return result.drift.right.distNm.toFixed(3);
    case 'F.4':
      return result.dveKts.toFixed(2);
    case 'G.1-lat':
      return formatDmsDisplay(result.datumLeft.lat, 'lat').text;
    case 'G.1-lng':
      return formatDmsDisplay(result.datumLeft.lng, 'lng').text;
    case 'G.2-lat':
      return formatDmsDisplay(result.datumRight.lat, 'lat').text;
    case 'G.2-lng':
      return formatDmsDisplay(result.datumRight.lng, 'lng').text;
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
