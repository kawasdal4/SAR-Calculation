/**
 * STORE UKURAN FONT OVERLAY WORKSHEET ASLI (lintas-tab, lintas-worksheet).
 *
 * Aturan (permintaan user):
 *  1. Setiap chip overlay harus FIT dulu di tempatnya berdasarkan nilai yang
 *     di-overlay (lebar chip tidak boleh melebihi area kosong di sekitar
 *     kotak isian sampai chip/tepi lembar terdekat pada baris yang sama).
 *  2. Ukuran font TERKECIL hasil penyusutan itu menjadi acuan seragam untuk
 *     SEMUA chip di SEMUA tab worksheet (store module-level sehingga tetap
 *     konsisten saat user pindah-pindah tab).
 *
 * Komponen worksheet melaporkan ukuran minimum yang dibutuhkannya lewat
 * reportRequiredFont(); semua worksheet membaca snapshot yang sama lewat
 * useSyncExternalStore → tampilan font seragam di seluruh tab.
 */

/** Ukuran font dasar (px) saat pengukuran lebar natural chip. */
export const OVERLAY_FONT_BASE = 11;

/** Ukuran minimum absolut agar tetap terbaca. */
export const OVERLAY_FONT_MIN = 5.5;

let uniformFont: number | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

/**
 * Laporkan ukuran font minimum yang dibutuhkan sebuah worksheet agar semua
 * chip-nya fit. Ukuran terkecil yang pernah dilaporkan menang (acuan global).
 */
export function reportRequiredFont(px: number) {
  if (!Number.isFinite(px) || px <= 0) return;
  const clamped = Math.max(OVERLAY_FONT_MIN, Math.min(OVERLAY_FONT_BASE, px));
  if (uniformFont === null || clamped < uniformFont - 0.05) {
    uniformFont = clamped;
    emit();
  } else if (uniformFont !== null && clamped < uniformFont) {
    // normalisasi perbedaan kecil floating point
    uniformFont = clamped;
    emit();
  }
}

export function subscribeOverlayFont(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Snapshot ukuran font seragam (fallback ke BASE sebelum ada laporan). */
export function getOverlayFontSnapshot(): number {
  return uniformFont ?? OVERLAY_FONT_BASE;
}

/** Hanya untuk test/dev — reset store. */
export function resetOverlayFont() {
  uniformFont = null;
  emit();
}
