'use client';

/**
 * Footer stempel untuk SELURUH hasil print aplikasi (aturan pengguna):
 *   "Printed by: <akun login> | <tanggal-jam format Militer/NATO DTG> | SAR Calculator"
 *
 * Mekanisme:
 *  - Sebuah <div class="sar-print-footer"> ditempel ke <body>. Di layar ia
 *    disembunyikan; saat print CSS `@media print` menampilkannya di bawah
 *    TENGAH tiap halaman cetak (position: fixed diulang di semua halaman,
 *    gaya italic).
 *  - Waktu & nama akun diperbarui otomatis pada event `beforeprint` (mencakup
 *    semua jalur window.print: worksheet fit, worksheet asli, portal lembar
 *    UPS/MoBo, dokumen, peta A3, studio peta scan, Ctrl+P browser).
 *  - Jalur headless (?printFreeze, page.pdf() tidak memicu beforeprint)
 *    dicover oleh stampPrintFooter() eksplisit di printSheets/printFit.
 *
 * Format DTG Militer/NATO mengikuti konversi di tab Hitung Dasar
 * (src/lib/sar/dtg.mjs — MONTH_SHORT_ID & huruf zona):
 *   DDHHMM<G|H|I|Z> MON YY — G=WIB(+7), H=WITA(+8), I=WIT(+9), Z=UTC.
 */

import { MONTH_SHORT_ID } from '@/lib/sar/dtg.mjs';

const FOOTER_ID = 'sar-print-footer';

/** Nama akun yang login — di-set dari page.tsx (hasil /api/auth/me). */
let footerUser: string | null = null;

/** Perbarui nama akun pada footer cetak (dipanggil saat sesi dimuat). */
export function setPrintFooterUser(name: string | null | undefined): void {
  footerUser = (name ?? '').trim() || null;
  stampPrintFooter();
}

/** Huruf zona DTG: WIB→G, WITA→H, WIT→I, selain itu Z (UTC). */
function dtgZoneLetter(now: Date): string {
  const offsetH = -now.getTimezoneOffset() / 60;
  if (offsetH === 7) return 'G';
  if (offsetH === 8) return 'H';
  if (offsetH === 9) return 'I';
  return 'Z';
}

/** "011830Z DES 26" — DTG (Militer/NATO) dari waktu cetak (zona lokal). */
export function formatNatoDtg(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const mon = (MONTH_SHORT_ID[now.getMonth()] ?? '').toUpperCase();
  return `${p(now.getDate())}${p(now.getHours())}${p(now.getMinutes())}${dtgZoneLetter(now)} ${mon} ${String(now.getFullYear()).slice(-2)}`;
}

/** Teks stempel: "Printed by: <akun> | <DTG> | SAR Calculator". */
export function formatPrintStamp(now: Date = new Date()): string {
  const user = footerUser ?? '-';
  return `Printed by: ${user} | ${formatNatoDtg(now)} | SAR Calculator`;
}

/** Pastikan footer cetak ada di <body> dan berisi waktu cetak terkini. */
export function stampPrintFooter(now: Date = new Date()): void {
  if (typeof document === 'undefined') return;
  let el = document.getElementById(FOOTER_ID) as HTMLDivElement | null;
  if (!el) {
    el = document.createElement('div');
    el.id = FOOTER_ID;
    el.className = 'sar-print-footer';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
  el.textContent = formatPrintStamp(now);
}

/**
 * Pasang listener global sekali di root aplikasi: setiap pencetakan
 * memperbarui stempel waktu footer. Mengembalikan fungsi pembersih.
 */
export function installPrintFooterListener(): () => void {
  if (typeof window === 'undefined') return () => {};
  const onBeforePrint = () => stampPrintFooter();
  window.addEventListener('beforeprint', onBeforePrint);
  stampPrintFooter();
  return () => window.removeEventListener('beforeprint', onBeforePrint);
}
