'use client';

/**
 * CETAK BERKAS PDF (blob) — preview print = isi PDF, bukan halaman app.
 *
 * Permintaan operator: tombol "Cetak" pada worksheet asli harus membuka
 * preview cetak yang berisi SATU-SATUNYA lembar worksheet asli + overlay —
 * bukan tab/panel app. Cara paling aman & WYSIWYG: PDF hasil overlay
 * (pdf-lib — halaman asli vektor + isian, sama dengan "Ekspor PDF")
 * dicetak lewat IFRAME TERSEMBUNYI: browser menampilkan PDF itu di
 * dialog print, sehingga hasil cetak = file PDF itu apa adanya.
 *
 * Pola print-js (printJS printPDF): iframe src = blob URL → onload →
 * contentWindow.print(). Chrome/Firefox/Edge mencetak PDF di iframe via
 * penampil PDF bawaan. Fallback bila print iframe gagal (penampil PDF
 * internal dinonaktifkan): buka tab baru dengan blob PDF (operator memilih
 * Ctrl+P / tombol cetak penampil PDF).
 *
 * TIDAK dipakai window.print() halaman — itu mencetak DOM app (kartu,
 * tombol, tab — hal lain yang tidak boleh muncul).
 */

/** Buka dialog cetak untuk blob PDF (application/pdf). */
export function printPdfBlob(blob: Blob): Promise<void> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.setAttribute('title', 'print-pdf');
    // Ukuran >0 wajib agar penampil PDF bawaan Chrome memuat dokumen.
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;opacity:0;border:0;visibility:hidden;';
    let settled = false;
    const cleanup = () => {
      if (settled) return;
      settled = true;
      iframe.remove();
      URL.revokeObjectURL(url);
      resolve();
    };
    const fallbackOpenTab = () => {
      // Penampil PDF iframe tidak tersedia → buka blob di tab baru; operator
      // mencetak dari sana (jendela popup diblokir → unduh via nama sama).
      window.open(url, '_blank');
      // Beri waktu tab membuka blob sebelum URL dicabut.
      window.setTimeout(cleanup, 60_000);
    };
    iframe.onload = () => {
      try {
        const win = iframe.contentWindow;
        if (!win) throw new Error('iframe window tidak tersedia');
        win.focus();
        win.print(); // Chrome: mencetak PDF iframe; selesai → afterprint
        // Bila print() sinkron selesai tanpa dialog (headless/uji) → bersihkan.
        window.setTimeout(cleanup, 1_500);
      } catch {
        fallbackOpenTab();
      }
    };
    iframe.onerror = fallbackOpenTab;
    iframe.src = url;
    document.body.appendChild(iframe);
    // Batas atas bila onload tidak pernah menyala (mis. blob gagal dibaca).
    window.setTimeout(() => {
      if (!settled) fallbackOpenTab();
    }, 10_000);
  });
}
