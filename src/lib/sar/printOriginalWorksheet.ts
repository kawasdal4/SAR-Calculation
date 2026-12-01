'use client';

import { stampPrintFooter } from '@/lib/sar/printFooter';

/**
 * Cetak SATU worksheet asli (halaman PDF + overlay nilai) — hanya elemen
 * target yang tercetak, fit ke SATU lembar kertas A4 portrait.
 *
 * Prinsip:
 *  - Target diberi class `sar-el-print-target` dan <html> diberi class
 *    `sar-el-printing`; CSS @media print (globals.css) menyembunyikan seluruh
 *    konten lain via `visibility: hidden` dan menampilkan hanya target.
 *  - Ukuran target diukur lalu dikompres dengan CSS `zoom` agar muat pada
 *    SATU halaman A4 (margin @page 6mm) — fit-to-paper.
 *  - Footer stempel "Printed by: … | SAR Calculator" tetap tampil.
 *  - Variabel dibersihkan setelah dialog cetak ditutup (afterprint).
 */

/** Area konten A4 portrait dengan margin @page 6mm (96 dpi). */
const A4_CONTENT_W_PX = Math.round(((210 - 12) * 96) / 25.4);
const A4_CONTENT_H_PX = Math.round(((297 - 12) * 96) / 25.4);

const MIN_ZOOM = 0.2;

/**
 * Cetak satu elemen worksheet asli fit satu halaman.
 * Dipakai tombol "Cetak" pada panel Worksheet Asli (AusSarOriginalWorksheet):
 * hasil cetak hanya lembar asli + overlay nilainya, tanpa keterangan lain.
 */
export function printOriginalWorksheet(el: HTMLElement | null, docTitle?: string): void {
  if (!el || typeof window === 'undefined') return;
  stampPrintFooter();

  const html = document.documentElement;
  html.classList.add('sar-el-printing');
  el.classList.add('sar-el-print-target');

  // Zoom = skala terkecil agar konten muat lebar & tinggi satu halaman A4.
  const contentW = el.offsetWidth;
  const contentH = el.scrollHeight;
  const zoom = contentW > 0 && contentH > 0
    ? Math.max(MIN_ZOOM, Math.min(1, A4_CONTENT_W_PX / contentW, A4_CONTENT_H_PX / contentH))
    : 1;
  el.style.zoom = zoom.toFixed(3);

  const previousTitle = document.title;
  if (docTitle) document.title = docTitle;

  const cleanup = () => {
    window.removeEventListener('afterprint', cleanup);
    html.classList.remove('sar-el-printing');
    el.classList.remove('sar-el-print-target');
    el.style.removeProperty('zoom');
    document.title = previousTitle;
  };
  window.addEventListener('afterprint', cleanup);

  // Beri kesempatan browser menerapkan class/zoom sebelum dialog cetak dibuka.
  window.setTimeout(() => window.print(), 60);
}
