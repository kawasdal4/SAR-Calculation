/**
 * REGISTRY TEMPLATE FORM ASLI — Total available search effort (Zta) worksheet
 * (App. L-1, hlm fisik 387, Vol II 2022) — BATCH 2.
 *
 * Koordinat: path vektor halaman asli (r2cal2, terevalidasi 184/184 garis
 * registry). Tabel 5 kolom (kolom 1-5, x 421.10…576.10); baris 1-13 per
 * kolom; baris 14 (Zta) & 15 (SR) kotak lebar tunggal.
 * Rumus: T = 85% × lesser(4,5); W = Wu×fw×fv×ff dibulatkan 1 desimal
 * SEBELUM Z (aturan pembulatan contoh kerja Appendix Q — P-3 4.59→4.6,
 * Zta 5193.5); Z = V×T×W; Zta = ΣZ; SR = baca-balik Datum H.3; SR > 4 →
 * worksheet L-4. OSE (baris 4) & V (baris 3) diisi dari lembar Alokasi Aset
 * Udara/Laut yang cocok; baris 5 daylight = Sunset − ETA on-scene (modul
 * sunset NOAA + waktu keberangkatan + transit satu arah) — panel ETA/daylight
 * di bawah worksheet; ketikan manual SELALU menang (aturan b.2).
 *
 * IDENTITAS HEADER (permintaan operator — tidak lagi menunggu store v2):
 * Case title/number, Date, Planner's name, Datum number dan Search plan
 * terikat kunci `id.*` YANG SAMA dengan worksheet AWA/ADW/EA (input dua
 * arah + derivasi bersama ./identityHeader): case title = analisis AI
 * asisten dari soal; Case/Datum number default "01"; Date = TANGGAL SAAT
 * INPUT (hari ini — instruksi operator); Planner = nama akun login;
 * Search plan default "A" — dilingkari otomatis.
 *
 * CONTINUATION SHEET (addendum §1): satu lembar L-1 = 5 kolom tercetak;
 * fasilitas ke-6 dst otomatis lembar lanjutan (./l1Sheets — struktur,
 * header, urutan kolom & format PERSIS halaman asli, marker halaman
 * "Page X of Y" digambar pada MARGIN KOSONG bawah halaman — y 180, di
 * bawah baris 16 dan di atas footer tercetak — TIDAK mengubah kotak
 * formulir asli). Zta baris 14 = GLOBAL semua lembar (§1.1).
 */
import type { IamsarFormField, IamsarFormDef } from './types';

export const IAMSAR_L1_FORM = {
  id: 'iamsar-zta',
  title: 'Total available search effort (Zta) worksheet',
  docId: 'iamsar-vol-ii',
  pages: [387] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 387: 'L-1' },
  fields: [
    { id: 'header-case-title', page: 387, kind: 'input', storeKey: 'id.caseTitle', line: { x0: 143.15, x1: 351.21, y: 698.87 }, note: 'Header — Case title: judul kasus ringkas (analisis AI asisten dari soal, mis. "PK-TAL Lost Contact"; input operator/AI)' },
    { id: 'header-case-number', page: 387, kind: 'input', storeKey: 'id.caseNumber', line: { x0: 416.22, x1: 495.21, y: 698.87 }, note: 'Header — Case number (default "01", editable; input)' },
    { id: 'header-date', page: 387, kind: 'input', storeKey: 'id.date', line: { x0: 522.11, x1: 581.10, y: 698.87 }, note: 'Header — Date: tanggal SAAT INPUT (hari ini) format Basarnas MMDD (ketikan operator/AI menang; input)' },
    { id: 'header-planner', page: 387, kind: 'input', storeKey: 'id.planner', line: { x0: 169.58, x1: 351.21, y: 676.37 }, note: 'Header — Planner\'s name (otomatis nama akun login sampai disunting manual; input)' },
    { id: 'header-datum-number', page: 387, kind: 'input', storeKey: 'id.datumNumber', line: { x0: 424.87, x1: 459.21, y: 676.37 }, note: 'Header — Datum number (default "01", editable; input)' },
    { id: 'header-search-plan', page: 387, kind: 'input', storeKey: 'id.searchPlan', line: { x0: 546.21, x1: 581.10, y: 676.37 }, note: 'Header — Search plan A/B/C (default "A" — dilingkari otomatis; input)' },
    { id: 'datum-left-lat', page: 387, kind: 'input', storeKey: 'zta.leftLat', line: { x0: 139.21, x1: 227.21, y: 649.00 }, note: 'Datum (left) — Latitude (input; belahan lingkaran menunggu kotak huruf)' },
    { id: 'datum-left-lng', page: 387, kind: 'input', storeKey: 'zta.leftLng', line: { x0: 242.21, x1: 330.21, y: 649.00 }, note: 'Datum (left) — Longitude (input)' },
    { id: 'datum-right-lat', page: 387, kind: 'input', storeKey: 'zta.rightLat', line: { x0: 385.21, x1: 472.21, y: 649.00 }, note: 'Datum (right) — Latitude (input)' },
    { id: 'datum-right-lng', page: 387, kind: 'input', storeKey: 'zta.rightLng', line: { x0: 487.21, x1: 581.10, y: 649.00 }, note: 'Datum (right) — Longitude (input)' },
    { id: 'search-object', page: 387, kind: 'input', storeKey: 'id.searchObject', line: { x0: 162.68, x1: 423.21, y: 605.20 }, note: 'Search object (analisis AI asisten; diterapkan setelah operator konfirmasi pilihan di kartu kolom chat; kunci bersama seluruh worksheet ber-header; input)' },
    { id: 'date-time', page: 387, kind: 'input', storeKey: 'id.dateTime', line: { x0: 472.75, x1: 581.10, y: 605.20 }, note: 'Date/time — tanggal-jam DATUM format Basarnas "MMDD.HHMM Z" (kunci bersama L-1/L-4/L-7; kosong = derivasi Datum Time ASW hasil analisis AI; pilihan operator via kartu Datum time kolom chat; input)' },
    ...ztaColumnFields(),
    { id: '14-zta', page: 387, kind: 'computed', line: { x0: 454.10, x1: 543.10, y: 282.08 }, note: '14 — Total available search effort Zta = ΣZ GLOBAL seluruh lembar (kolom 1..N, addendum §1.1) → L-4 baris 1, EA baris 1' },
    { id: '15-sr', page: 387, kind: 'computed', line: { x0: 454.10, x1: 543.10, y: 252.70 }, note: '15 — Separation ratio SR (baca-balik Datum H.3, read-only)' },
    {
      // CONTINUATION SHEET marker (addendum §1.5) — digambar HANYA bila kasus
      // memakai > 1 lembar (resolver: total lembar > 1); posisi MARGIN KOSONG
      // bawah halaman (y 180 — antara baris 16 y≈236 dan footer y≈63):
      // identitas kasus + penanda "Page X of Y" TANPA mengubah kotak asli.
      id: 'sheet-marker-s1',
      page: 387,
      kind: 'computed',
      noUnit: true,
      line: { x0: 110.00, x1: 540.00, y: 180.00 },
      note: 'Penanda halaman continuation sheet — "L-1 Page X of Y · Case: <title>" (hanya bila > 1 lembar; margin kosong — bukan kotak formulir asli)',
    },
  ],
  circles: [
    // Lingkaran search plan mengikuti kunci id.searchPlan (default "A" —
    // seed store; aturan C.2 decision; kotak huruf tercetak hlm 387).
    { id: 'header-plan-A', page: 387, option: 'A', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 517.04, x1: 524.04, y0: 674.57, y1: 687.06 }, note: 'Header — Search plan A (tergambar bila id.searchPlan = "A")' },
    { id: 'header-plan-B', page: 387, option: 'B', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 526.96, x1: 533.38, y0: 674.57, y1: 687.06 }, note: 'Header — Search plan B (tergambar bila id.searchPlan = "B")' },
    { id: 'header-plan-C', page: 387, option: 'C', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 536.30, x1: 543.30, y0: 674.57, y1: 687.06 }, note: 'Header — Search plan C (tergambar bila id.searchPlan = "C")' },
    { id: 'unit-metres', page: 387, option: 'metres', source: { kind: 'decision', storeKey: 'zta.unit' }, box: { x0: 209.45, x1: 239.17, y0: 422.34, y1: 434.84 }, note: 'Baris 7 — satuan ketinggian metres (keputusan operator)' },
    { id: 'unit-feet', page: 387, option: 'feet', source: { kind: 'decision', storeKey: 'zta.unit' }, box: { x0: 242.29, x1: 258.55, y0: 422.34, y1: 434.84 }, note: 'Baris 7 — satuan ketinggian feet (keputusan operator)' },
  ],
} as const satisfies IamsarFormDef;

/** Kolom 1-5 (x persis halaman): baris 1-13. */
function ztaColumnFields(): IamsarFormField[] {
  const ys: Array<[string, number]> = [
    ['r1', 536.81], ['r2', 520.11], ['r3', 503.42], ['r4', 486.72], ['r5', 470.02],
    ['r6', 440.83], ['r7', 411.63], ['r8', 394.94], ['r9', 378.24], ['r10', 349.04],
    ['r11', 332.35], ['r12', 315.65], ['r13', 298.95],
  ];
  const cols: Array<[number, number]> = [
    // Keputusan kalibrasi B5: kolom c2 (facility, r2) diperlebar −4 pt kiri /
    // +6 pt kanan (454.10..477.10 → 450.10..483.10) — gap cetak x 444..487
    // kosong untuk seluruh 13 baris (skrip batch5_calib.py); margin 4 pt ke
    // kolom c1 (444.10) & c3 (487.10). Entri ≤ 6 karakter muat ≥ 8,5 pt floor.
    // Keputusan kalibrasi B5-rev (laporan operator "warning perlu kalibrasi"
    // pada isian teks L-1: "Sub-Area A", "HR-3604", "KN SAR Drupada"): kolom
    // c1/c3/c4/c5 diperlebar ke gap cetak kosong di kanan/kirinya (x 444..450,
    // 510..520, 543..553 kosong untuk seluruh 13 baris; margin ≥ 1 pt ke garis
    // kolom tetangga; c5 memakai margin kanan halaman kosong s.d. 592) — c2
    // TETAP pada keputusan B5 terkunci (450.10..483.10). Teks lebih panjang
    // dari kolom kini muat dengan floor B5-rev (FILL_FONT_ABS_MIN) + spill ke
    // sel tetangga kosong sebaris TANPA dipotong.
    [421.10, 449.10], [450.10, 483.10], [487.10, 519.10], [520.10, 552.10], [553.10, 592.10],
  ];
  const labels: Record<string, string> = {
    r1: 'Search sub-area designation (teks)',
    r2: 'Search facility assigned (teks)',
    r3: 'Search facility speed V (kts) — kosong diisi dari lembar Alokasi Aset yang cocok',
    r4: 'On-scene endurance OSE (jam) — kosong diisi OSE lembar Alokasi Aset yang cocok',
    r5: 'Daylight hours remaining (jam) — kosong diisi Sunset − ETA on-scene (master prompt §8)',
    r6: 'Search endurance T = 85% × lesser(4,5) (engine)',
    r7: 'Search altitude',
    r8: 'Uncorrected sweep width Wu (NM)',
    r9: 'Weather/terrain correction fw/ft',
    r10: 'Velocity correction fv (pesawat saja)',
    r11: 'Fatigue correction ff',
    r12: 'Corrected sweep width W (engine; dibulatkan 1 desimal sebelum Z — App. Q)',
    r13: 'Search effort Z = V×T×W (engine)',
  };
  const fields: IamsarFormField[] = [];
  ys.forEach(([row, y]) => {
    const computed = row === 'r6' || row === 'r12' || row === 'r13';
    cols.forEach(([x0, x1], ci) => {
      const c = ci + 1;
      fields.push({
        id: `${row}-c${c}`,
        page: 387,
        kind: computed ? 'computed' : 'input',
        storeKey: computed ? undefined : `zta.c${c}.${row}`,
        noUnit: true,
        line: { x0, x1, y },
        note: `Baris ${Number(row.slice(1))} kolom ${c} — ${labels[row]}`,
      } as IamsarFormField);
    });
  });
  return fields;
}

export type IamsarL1FieldId = (typeof IAMSAR_L1_FORM.fields)[number]['id'];
