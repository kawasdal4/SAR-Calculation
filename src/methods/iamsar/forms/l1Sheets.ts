/**
 * CONTINUATION SHEET L-1 (addendum ADDENDUM — KLARIFIKASI IMPLEMENTASI ZTA
 * WORKSHEET IAMSAR 2022 §1) — formulir asli L-1 hanya punya LIMA kolom
 * Search Facility tercetak. Struktur halaman ASLI dipertahankan (TIDAK
 * diperlebar); fasilitas ke-6 dst otomatis masuk lembar lanjutan:
 *
 *  - 1 lembar menampung maksimal 5 Search Facility (LIMa kolom tercetak);
 *  - lebih dari 5 → lembar L-1 kedua (continuation sheet) dibuat otomatis;
 *  - lebih dari 10 → lembar lanjutan berikutnya sesuai kebutuhan (maks 6
 *    lembar = 30 fasilitas — batas proteksi jumlah kolom global);
 *  - setiap lembar lanjutan mempertahankan struktur, header, urutan kolom,
 *    dan format formulir L-1 asli (koordinat halaman 387 yang sama);
 *  - informasi identitas kasus + penanda halaman "Page X of Y" digambar di
 *    MARGIN KOSONG bawah halaman — bukan kotak baru pada formulir asli;
 *  - jumlah Search Facility per kasus TIDAK dibatasi lima;
 *  - perhitungan tetap GLOBAL: satu kumpulan data Search Facility (kolom
 *    global c1..c30), Zta baris 14 = ΣZ SELURUH fasilitas semua lembar —
 *    subtotal per lembar hanya informatif (lihat panel ETA di bawah
 *    worksheet) — addendum §1.1;
 *  - identitas fasilitas = Asset ID Alokasi Aset (stabil — §1.2), bukan
 *    nomor kolom/halaman; data kolom global tidak tertukar saat lembar
 *    bertambah (kolom c6 tetap c6 apa pun jumlah lembar).
 *
 * Kolom global: lembar s menampung kolom global c=(s-1)*5+1 .. s*5. Field id
 * memakai nomor kolom GLOBAL (r1-c6 …) sehingga resolver memetakan langsung
 * ke zta.columns[global-1] hasil engine yang sama dengan lembar pertama.
 */
import type { IamsarFormField, IamsarFormDef } from './types';
import { IAMSAR_L1_FORM } from './l1';

/** Fasilitas per lembar — lima kolom tercetak formulir asli (addendum §1). */
export const IAMSAR_L1_FACILITIES_PER_SHEET = 5;

/** Batas proteksi lembar lanjutan (6 lembar × 5 kolom = 30 fasilitas). */
export const IAMSAR_L1_MAX_SHEETS = 6;

/** Id form registry untuk lembar ke-s (1-based). */
export function iamsarZtaSheetFormId(sheet: number): string {
  return sheet === 1 ? 'iamsar-zta' : `iamsar-zta-s${sheet}`;
}

/**
 * Rantai form lembar L-1 untuk switcher tab Zta — jumlah lembar dihitung
 * dari data kasus (iamsarZtaSheetCount); min 1 lembar (formulir asli).
 */
export function iamsarZtaSheetChain(sheetCount: number): string[] {
  const n = Math.min(Math.max(1, Math.round(sheetCount)), IAMSAR_L1_MAX_SHEETS);
  return Array.from({ length: n }, (_, i) => iamsarZtaSheetFormId(i + 1));
}

/**
 * Geser field kolom L-1 ke kolom global lembar ke-s — GEOMETRI KOTAK SAMA
 * (kolom tercetak 1-5 halaman asli); hanya id + kunci store yang memakai
 * nomor kolom global (c6..c30).
 */
function shiftColumnField(field: IamsarFormField, sheet: number): IamsarFormField {
  const m = /^(r\d+)-c(\d+)$/.exec(field.id);
  if (!m) return field;
  const globalCol = (sheet - 1) * IAMSAR_L1_FACILITIES_PER_SHEET + parseInt(m[2], 10);
  return {
    ...field,
    id: `${m[1]}-c${globalCol}`,
    storeKey: field.storeKey
      ? field.storeKey.replace(/^zta\.c\d+\./, `zta.c${globalCol}.`)
      : undefined,
    note: field.note.replace(/kolom \d+/, `kolom ${globalCol} (lembar ${sheet})`),
  } as IamsarFormField;
}

/**
 * Definisi lembar L-1 ke-s — halaman asli 387 dengan kolom global
 * (s-1)*5+1..s*5. Lembar 1 = IAMSAR_L1_FORM (formulir asli utuh). Lembar ≥ 2
 * = continuation sheet: header/datum/search object/date-time terikat kunci
 * `id.*`/`zta.leftLat`… YANG SAMA (identitas kasus mengikuti lembar pertama),
 * Zta/SR baris 14/15 GLOBAL (hasil engine yang sama).
 */
export function buildIamsarZtaSheetDef(sheet: number): IamsarFormDef {
  if (sheet <= 1) return IAMSAR_L1_FORM;
  const s = Math.min(sheet, IAMSAR_L1_MAX_SHEETS);
  const first = (s - 1) * IAMSAR_L1_FACILITIES_PER_SHEET + 1;
  const last = s * IAMSAR_L1_FACILITIES_PER_SHEET;
  const fields = IAMSAR_L1_FORM.fields.map((f) => shiftColumnField(f as IamsarFormField, s)).map((f) => {
    // Baris 14/15 — Zta/SR GLOBAL semua lembar (addendum §1.1).
    if (f.id === '14-zta') {
      return { ...f, note: '14 — Total available search effort Zta = ΣZ GLOBAL seluruh lembar (continuation sheet — subtotal per lembar hanya informatif)' } as IamsarFormField;
    }
    if (f.id === '15-sr') {
      return { ...f, note: '15 — Separation ratio SR (baca-balik Datum H.3, read-only — nilai global kasus)' } as IamsarFormField;
    }
    return f;
  });
  return {
    id: iamsarZtaSheetFormId(s),
    title: IAMSAR_L1_FORM.title,
    docId: IAMSAR_L1_FORM.docId,
    pages: IAMSAR_L1_FORM.pages,
    pageSize: { ...IAMSAR_L1_FORM.pageSize },
    printedPageLabels: { ...IAMSAR_L1_FORM.printedPageLabels },
    fields: [
      ...fields,
      {
        // Penanda halaman lembar lanjutan — margin kosong y 180 (bukan kotak
        // formulir asli; identitas kasus + "Page X of Y" — addendum §1.5).
        id: `sheet-marker-s${s}`,
        page: 387,
        kind: 'computed',
        noUnit: true,
        line: { x0: 110.0, x1: 540.0, y: 180.0 },
        note: `Penanda continuation sheet L-1 lembar ${s} — "L-1 Page ${s} of N · Case: <title>" (hanya bila > 1 lembar; margin kosong — bukan kotak formulir asli)`,
      },
    ],
    circles: IAMSAR_L1_FORM.circles ? [...IAMSAR_L1_FORM.circles] : undefined,
  } as unknown as IamsarFormDef;
}
