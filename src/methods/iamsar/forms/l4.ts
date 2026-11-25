/**
 * REGISTRY TEMPLATE FORM ASLI — Widely diverging datums worksheet
 * (App. L-4, hlm fisik 390, Vol II 2022) — BATCH 2.
 *
 * Koordinat: path vektor halaman asli (r2cal2, terevalidasi 184/184).
 * Baris 1/2/3 = readback (Zta baris 14; Datum G.3; Datum H.2); baris 4 =
 * keputusan operator (lingkaran a/b); 5.a/5.b input; 5.c = Σ (wajib = baris
 * 1); 6.a = L = DD + (2 × E) — rumus tercetak.
 *
 * IDENTITAS HEADER (permintaan operator — tidak lagi menunggu store v2):
 * Case title/number, Date, Planner's name, Datum number dan Search plan
 * terikat kunci `id.*` YANG SAMA dengan worksheet AWA/ADW/EA (input dua
 * arah + derivasi bersama ./identityHeader): case title = analisis AI
 * asisten dari soal; Case/Datum number default "01"; Date = tanggal kasus
 * MMDD Basarnas atau TANGGAL SAAT INPUT; Planner = nama akun login;
 * Search plan default "A" — dilingkari otomatis.
 */
import type { IamsarFormDef } from './types';

export const IAMSAR_L4_FORM = {
  id: 'iamsar-wdd',
  title: 'Widely diverging datums worksheet',
  docId: 'iamsar-vol-ii',
  pages: [390] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 390: 'L-4' },
  fields: [
    { id: 'header-case-title', page: 390, kind: 'input', storeKey: 'id.caseTitle', line: { x0: 114.80, x1: 322.87, y: 751.39 }, note: 'Header — Case title: judul kasus ringkas (analisis AI asisten dari soal, mis. "PK-TAL Lost Contact"; input operator/AI)' },
    { id: 'header-case-number', page: 390, kind: 'input', storeKey: 'id.caseNumber', line: { x0: 387.87, x1: 466.87, y: 751.39 }, note: 'Header — Case number (default "01", editable; input)' },
    { id: 'header-date', page: 390, kind: 'input', storeKey: 'id.date', line: { x0: 493.76, x1: 552.76, y: 751.39 }, note: 'Header — Date: tanggal kasus format Basarnas MMDD (kosong = tanggal ter-input worksheet hulu, bila belum ada → tanggal SAAT INPUT; input)' },
    { id: 'header-planner', page: 390, kind: 'input', storeKey: 'id.planner', line: { x0: 141.24, x1: 322.87, y: 728.89 }, note: 'Header — Planner\'s name (otomatis nama akun login sampai disunting manual; input)' },
    { id: 'header-datum-number', page: 390, kind: 'input', storeKey: 'id.datumNumber', line: { x0: 396.52, x1: 430.87, y: 728.89 }, note: 'Header — Datum number (default "01", editable; input)' },
    { id: 'header-search-plan', page: 390, kind: 'input', storeKey: 'id.searchPlan', line: { x0: 517.87, x1: 552.76, y: 728.89 }, note: 'Header — Search plan A/B/C (default "A" — dilingkari otomatis; input)' },
    { id: 'datum-left-lat', page: 390, kind: 'input', storeKey: 'wdd.leftLat', line: { x0: 110.87, x1: 198.87, y: 701.52 }, note: 'Datum (left) — Latitude (input)' },
    { id: 'datum-left-lng', page: 390, kind: 'input', storeKey: 'wdd.leftLng', line: { x0: 213.87, x1: 301.87, y: 701.52 }, note: 'Datum (left) — Longitude (input)' },
    { id: 'datum-right-lat', page: 390, kind: 'input', storeKey: 'wdd.rightLat', line: { x0: 356.87, x1: 443.87, y: 701.52 }, note: 'Datum (right) — Latitude (input)' },
    { id: 'datum-right-lng', page: 390, kind: 'input', storeKey: 'wdd.rightLng', line: { x0: 458.87, x1: 552.76, y: 701.52 }, note: 'Datum (right) — Longitude (input)' },
    { id: 'search-object', page: 390, kind: 'input', storeKey: 'id.searchObject', line: { x0: 134.33, x1: 394.87, y: 665.72 }, note: 'Search object (analisis AI asisten; diterapkan setelah operator konfirmasi pilihan di kartu kolom chat; kunci bersama seluruh worksheet ber-header; input)' },
    { id: 'date-time', page: 390, kind: 'input', storeKey: 'id.dateTime', line: { x0: 444.40, x1: 552.76, y: 665.72 }, note: 'Date/time — tanggal-jam DATUM format Basarnas "MMDD.HHMM Z" (kunci bersama L-1/L-4/L-7; kosong = derivasi Datum Time ASW hasil analisis AI; pilihan operator via kartu Datum time kolom chat; input)' },
    { id: '1-zta', page: 390, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 620.72 }, note: '1 — Zta (baca-balik L-1 baris 14, read-only)' },
    { id: '2-dd', page: 390, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 585.72 }, note: '2 — DD (baca-balik Datum G.3, read-only)' },
    { id: '3-e', page: 390, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 550.72 }, note: '3 — E (baca-balik Datum H.2, read-only)' },
    { id: '5a', page: 390, kind: 'input', storeKey: 'wdd.5a', line: { x0: 450.87, x1: 520.87, y: 437.72 }, note: '5.a — Available search effort Za(left) (NM², input)' },
    { id: '5b', page: 390, kind: 'input', storeKey: 'wdd.5b', line: { x0: 450.87, x1: 520.87, y: 419.22 }, note: '5.b — Available search effort Za(right) (NM², input)' },
    { id: '5c', page: 390, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 388.22 }, note: '5.c — Zta = Za(left) + Za(right) (engine; wajib = baris 1)' },
    { id: '6a', page: 390, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 318.22 }, note: '6.a — Length of datum line L = DD + (2 × E) (NM, engine) → EA baris 2.b' },
  ],
  circles: [
    // Lingkaran search plan mengikuti kunci id.searchPlan (default "A" —
    // seed store; aturan C.2 decision; kotak huruf tercetak hlm 390).
    { id: 'header-plan-A', page: 390, option: 'A', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 488.69, x1: 495.70, y0: 727.09, y1: 739.58 }, note: 'Header — Search plan A (tergambar bila id.searchPlan = "A")' },
    { id: 'header-plan-B', page: 390, option: 'B', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 498.62, x1: 505.03, y0: 727.09, y1: 739.58 }, note: 'Header — Search plan B (tergambar bila id.searchPlan = "B")' },
    { id: 'header-plan-C', page: 390, option: 'C', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 507.95, x1: 514.95, y0: 727.09, y1: 739.58 }, note: 'Header — Search plan C (tergambar bila id.searchPlan = "C")' },
    { id: 'path-a', page: 390, option: 'a', source: { kind: 'decision', storeKey: 'wdd.path' }, box: { x0: 106.87, x1: 112.12, y0: 495.43, y1: 507.92 }, note: 'Baris 4.a — Two separate point datums (keputusan operator)' },
    { id: 'path-b', page: 390, option: 'b', source: { kind: 'decision', storeKey: 'wdd.path' }, box: { x0: 106.87, x1: 112.70, y0: 476.93, y1: 489.42 }, note: 'Baris 4.b — A line datum between two point datums (keputusan operator)' },
  ],
} as const satisfies IamsarFormDef;

export type IamsarL4FieldId = (typeof IAMSAR_L4_FORM.fields)[number]['id'];
