/**
 * Hook startup Next.js — dijalankan sekali saat server boot (sebelum route
 * dimuat). Sinkronkan skema SQLite lokal agar load/save case (kedua profil)
 * tidak gagal dengan "Skema database tidak sinkron" setelah pull commit baru.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { ensureDbSchema } = await import('@/lib/dbSchema');
  const status = await ensureDbSchema();
  if (status === 'synced') {
    console.log('[startup] Skema SQLite tersinkronisasi (db push + generate)');
  } else if (status === 'failed') {
    console.warn('[startup] Auto db push gagal — jalankan `bun run db:push` manual');
  }
}
