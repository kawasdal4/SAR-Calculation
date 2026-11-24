/**
 * CATATAN PENJABARAN PEMBULATAN B.7 — worksheet ADW IAMSAR (K-6).
 *
 * Permintaan operator: penjabaran pembulatan B.7 — yang sudah tampil pada
 * panel perhitungan gaya worksheet ADW AusSAR "(Alt loss ÷ rated → X min)" —
 * ditampilkan JUGA pada TEMPLATE WORKSHEET ASLI (overlay layar = ekspor).
 *
 * Penempatan (kalibrasi hlm 348, pt y-naik): baris B.7 satuan tercetak
 * "min" membentang x 511.7..541.9 dengan baseline ≈ 372.5; ruang kanannya
 * kosong sampai tepi halaman (651.968 pt) — catatan italic kecil ditulis
 * di x0 = kotak + 25 pt (baseline disamakan dengan baseline "min"),
 * TANPA garis/border/background (aturan B.1 tetap berlaku; pengecualian
 * ini permintaan eksplisit operator, teks ≤ 6.5 pt warna abu slate).
 *
 * Teks PERSIS gaya worksheet ADW AusSAR (AeronauticalDriftWorksheet +
 * IamsarAdwCalcPanel): "({formatFt(B.3)} ÷ {formatNum4(B.6)} → {menit
 * setengah-ke-atas} min)". Panah → TIDAK ada di WinAnsi — sanitize
 * overlay memetakannya ke '->' sehingga layar = ekspor.
 */
import type { IamsarAdwPassResult } from '@/methods/iamsar/engine/adwK6';
import type { IamsarFormField } from './types';
import { helveticaBoldTextWidth, NOTE_FONT_MAX, NOTE_FONT_MIN, NOTE_FONT_STEP } from './styleGuide';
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

export interface AdwB7NoteSeed {
  /** Teks penjabaran mentah (belum sanitasi WinAnsi), mis. "(10.000 ÷ 1.515 → 7 min)". */
  text: string;
  /** Jangkar kiri (pt) — kanan satuan tercetak "min". */
  x: number;
  /** Baseline (pt, y-naik) — disamakan dengan baseline "min" tercetak. */
  baselineY: number;
  /** Lebar maksimum tersedia sampai tepi halaman (pt). */
  maxW: number;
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
  return {
    text: `(${formatFtNote(altLoss)} ÷ ${formatNum4Note(rated)} → ${roundHalfUpToMinute(td)} min)`,
    x,
    baselineY,
    maxW: pageWidth - x - 8,
  };
}

export interface NoteFit {
  size: number;
  width: number;
}

/**
 * Muat catatan pada lebar maksimum — kecilkan bertahap NOTE_FONT_MAX →
 * NOTE_FONT_MIN (metrik Helvetica yang sama dengan ekspor). Null bila
 * tetap tidak muat (pemanggil menandai "perlu kalibrasi" — tidak dipotong).
 */
export function fitNoteText(text: string, maxW: number): NoteFit | null {
  let size = NOTE_FONT_MAX;
  for (;;) {
    const width = helveticaBoldTextWidth(text, size);
    if (width <= maxW) return { size, width };
    if (size - NOTE_FONT_STEP < NOTE_FONT_MIN) return null;
    size = Math.round((size - NOTE_FONT_STEP) * 100) / 100;
  }
}
