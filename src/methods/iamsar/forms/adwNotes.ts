/**
 * CATATAN PENJABARAN PEMBULATAN B.7 — worksheet ADW IAMSAR (K-6).
 *
 * Permintaan operator: penjabaran pembulatan B.7 pada template worksheet
 * asli PERSIS gaya worksheet ADW AusSAR (AeronauticalDriftWorksheet baris 7):
 * "(12.000 ÷ 1515 → 8 min)" — teks LURUS slate-600 kecil, angka & rated
 * reguler, HASIL PEMBULATAN ("8 min") TEBAL, panah → sungguhan.
 *
 * Penempatan (kalibrasi hlm 348, pt y-naik): baris B.7 satuan tercetak
 * "min" membentang x 511.7..541.9 dengan baseline ≈ 372.5; ruang kanannya
 * kosong sampai tepi halaman (651.968 pt) — catatan ditulis di x0 = kotak
 * + 25 pt (baseline disamakan dengan baseline "min"), TANPA garis/border/
 * background (aturan B.1 tetap berlaku).
 *
 * Panah → TIDAK ada di WinAnsi — digambar VEKTOR (garis batang + kepala)
 * oleh ekspor DAN layar (bagian {kind:'arrow'}), sehingga layar = ekspor.
 * Bentuk segmen mengikuti DOM AusSAR persis: "({Alt loss} ÷ {rated} → "
 * + <b>"{menit} min"</b> + ")".
 */
import type { IamsarAdwPassResult } from '@/methods/iamsar/engine/adwK6';
import type { IamsarFormField } from './types';
import {
  NOTE_ARROW_W,
  NOTE_FONT_MAX,
  NOTE_FONT_MIN,
  NOTE_FONT_STEP,
  noteSegmentWidth,
} from './styleGuide';
import { roundHalfUpToMinute } from '@/methods/aussar/aswTime';

/** Pass part B aktif dari store — SAMA dengan resolver adw (adwActivePass). */
export function activeAdwPassOf(values: Record<string, string>): 'p1' | 'p2' {
  return values['adw.pass'] === 'p2' ? 'p2' : 'p1';
}

/** Kaki (ft) dengan pemisah ribuan titik — PERSIS panel/ADW AusSAR. */
export function formatFtNote(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '';
  return Math.round(val)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Maksimal 4 desimal, nol akhir dipangkas — PERSIS panel/ADW AusSAR. */
export function formatNum4Note(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '';
  return val
    .toFixed(4)
    .replace(/(\.\d*?)0+$/, '$1')
    .replace(/\.$/, '');
}

/**
 * Segmen catatan penjabaran — teks reguler/tebal ATAU panah vektor '→'.
 * Segmen teks TIDAK mengandung '→' (diganti bagian panah) sehingga lolos
 * sanitasi WinAnsi tanpa degradasi '->'.
 */
export type AdwNotePart =
  | { kind: 'text'; text: string; bold: boolean }
  | { kind: 'arrow' };

export interface AdwB7NoteSeed {
  /** Segmen gaya DOM AusSAR: "(12.000 ÷ 1515 " + [panah] + " 8 min"(bold) + ")". */
  parts: readonly AdwNotePart[];
  /** Teks polos (panah → asli) untuk provenance/test — "(12.000 ÷ 1515 → 8 min)". */
  plainText: string;
  /** Jangkar kiri (pt) — kanan satuan tercetak "min". */
  x: number;
  /** Baseline (pt, y-naik) — disamakan dengan baseline "min" tercetak. */
  baselineY: number;
  /** Lebar maksimum tersedia sampai tepi halaman (pt). */
  maxW: number;
}

/** Lebar total catatan pada ukuran font tertentu (pt) — segmen + panah. */
export function notePartsWidth(
  parts: readonly AdwNotePart[],
  size: number,
): number {
  let w = 0;
  for (const p of parts) {
    w += p.kind === 'arrow' ? NOTE_ARROW_W : noteSegmentWidth(p.text, p.bold, size);
  }
  return w;
}

/**
 * Bangun benih catatan B.7 — null bila hasil engine pass aktif belum
 * lengkap (td/rated/altLoss tidak terhitung atau rated ≤ 0). Fungsi MURNI.
 */
export function buildAdwB7NoteSeed(
  field: IamsarFormField,
  pageWidth: number,
  passResult: IamsarAdwPassResult | null,
): AdwB7NoteSeed | null {
  const td = passResult?.tdMin ?? null;
  const altLoss = passResult?.altLossFt ?? null;
  const rated = passResult?.ratedFtMin ?? null;
  if (
    td === null || !Number.isFinite(td) ||
    altLoss === null || !Number.isFinite(altLoss) ||
    rated === null || !Number.isFinite(rated) || rated <= 0
  ) {
    return null;
  }
  // Jangkar 25 pt kanan kotak: satuan "min" K-6 berakhir 541.9 pt —
  // kotak 520.87 + 25 = 545.87 memberi jarak ≥ 4 pt dari satuan (aturan B.6).
  const x = field.line.x1 + 25;
  // Baseline "min" tercetak ≈ 372.5 (kalibrasi piksel hlm 348).
  const baselineY = field.line.y + 3.1;
  // Segmen PERSIS DOM AusSAR: "({altLoss} ÷ {rated} → <b>{menit} min</b>)".
  const minutes = roundHalfUpToMinute(td);
  const parts: readonly AdwNotePart[] = [
    { kind: 'text', text: `(${formatFtNote(altLoss)} ÷ ${formatNum4Note(rated)} `, bold: false },
    { kind: 'arrow' },
    { kind: 'text', text: ' ', bold: false },
    { kind: 'text', text: `${minutes} min`, bold: true },
    { kind: 'text', text: ')', bold: false },
  ];
  const plainText = `(${formatFtNote(altLoss)} ÷ ${formatNum4Note(rated)} → ${minutes} min)`;
  return { parts, plainText, x, baselineY, maxW: pageWidth - x - 8 };
}

export interface NoteFit {
  size: number;
  width: number;
}

/**
 * Muat catatan pada lebar maksimum — kecilkan bertahap NOTE_FONT_MAX →
 * NOTE_FONT_MIN (metrik Helvetica reguler/tebal + panah vektor yang sama
 * dengan ekspor). Null bila tetap tidak muat (pemanggil menandai
 * "perlu kalibrasi" — tidak dipotong).
 */
export function fitNoteParts(
  parts: readonly AdwNotePart[],
  maxW: number,
): NoteFit | null {
  let size = NOTE_FONT_MAX;
  for (;;) {
    const width = notePartsWidth(parts, size);
    if (width <= maxW) return { size, width };
    if (size - NOTE_FONT_STEP < NOTE_FONT_MIN) return null;
    size = Math.round((size - NOTE_FONT_STEP) * 100) / 100;
  }
}
