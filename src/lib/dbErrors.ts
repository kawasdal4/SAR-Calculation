/**
 * Pesan error DB/route yang RINGKAS untuk respons JSON & toast klien.
 *
 * Sebelumnya: error Prisma dibalik mentah (ribuan karakter dump invokasi
 * Turbopack) → toast "Save failed: HTTP 500" tanpa penyebab jelas. Helper
 * ini memetakan penyebab umum (skema usang, tabel hilang, JSON terpotong,
 * tipe kolom salah) ke pesan singkat + petunjuk perbaikan.
 */

/** Hint pemulihan skema — sesuai provider DATABASE_URL aktif. */
function schemaHint(): string {
  const url = process.env.DATABASE_URL ?? '';
  if (/^postgres/i.test(url)) {
    return 'Skema database Postgres tidak sinkron — deploy ulang (build Vercel kini menjalankan `prisma db push` otomatis) atau jalankan `bun run db:push:pg`; pastikan DATABASE_URL & DIRECT_URL (session pooler, port 5432) terisi.';
  }
  return 'Skema database tidak sinkron — jalankan `bun run db:push` lalu RESTART server dan muat ulang halaman (SQLite dipulihkan otomatis saat boot / saat query gagal).';
}

/** Klien Prisma di proses berjalan basi: skema berubah tapi server belum
 *  direstart — DMMF lama tetap di memori walau file di disk sudah baru. */
const STALE_CLIENT_HINT =
  'Prisma client di proses ini basi (skema berubah tanpa restart) — skema & klien sudah dipulihkan di disk; RESTART server dev (Ctrl+C → bun run dev) lalu muat ulang halaman. Bila tetap muncul setelah restart, laporkan pesan ini.';

/** Deteksi error drift skema (P2021 tabel hilang / P2022 kolom hilang /
 *  Unknown argument klien basi) — dipakai withSchemaHeal untuk retry. */
export function isSchemaDriftError(e: unknown): boolean {
  const code = (e as { code?: string } | null)?.code;
  if (code === 'P2021' || code === 'P2022') return true;
  const msg = (e instanceof Error ? e.message : String(e ?? '')).replace(/\s+/g, ' ');
  return /Unknown argument|Unknown arg|no such table|no such column|does not exist in the current database|relation .* does not exist|The table `.*` does not exist/i.test(msg);
}

export function conciseRouteError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e ?? '');
  const msg = raw.replace(/\s+/g, ' ').trim();

  // Prisma: kolom/argumen tidak dikenal. withSchemaHeal sudah mencoba push+
  // generate lalu retry — bila masih muncul, DMMF di proses ini basi.
  if (/Unknown argument|Unknown arg/i.test(msg)) return STALE_CLIENT_HINT;
  // SQLite: tabel/berkas database belum ada; Postgres: relasi hilang.
  if (/no such table|no such column|does not exist in the current database|relation .* does not exist|The table `.*` does not exist/i.test(msg)) {
    return schemaHint();
  }
  if (/file does not exist|database .* does not exist|SQLITE_CANTOPEN/i.test(msg)) {
    return `Berkas database tidak ditemukan — jalankan \`bun run db:push\`. (${msg})`;
  }
  // Body JSON terpotong (payload sangat besar melewati batas server).
  if (/Unterminated string in JSON|Unexpected end of JSON/i.test(msg)) {
    return 'Payload terlalu besar atau terpotong saat dikirim — kurangi data kasus (observasi/lembar) lalu simpan lagi.';
  }
  // Tipe kolom Prisma salah (mis. phase angka) — sisipkan cuplikan pendek.
  if (/Invalid value for argument|Expected .* provided/i.test(msg)) {
    return `Nilai field tidak valid untuk database: ${msg.slice(0, 220)}`;
  }
  if (/Unique constraint failed/i.test(msg)) {
    return `Data duplikat (melanggar constraint unik): ${msg.slice(0, 220)}`;
  }
  if (/Timed out fetching a new connection|connection pool|Can't reach database/i.test(msg)) {
    return 'Koneksi database gagal/time-out — cek DATABASE_URL lalu ulangi.';
  }
  return msg.length > 300 ? `${msg.slice(0, 300)}…` : msg;
}

/** Normalisasi field case menjadi tipe aman untuk Prisma (semua string). */
export function normalizeCaseFields(body: Record<string, unknown>): {
  title: string;
  caseNumber: string | null;
  searchObject: string | null;
  phase: string;
  notes: string | null;
} {
  const str = (v: unknown): string | null =>
    v === undefined || v === null ? null : String(v);
  const phaseRaw = str(body.phase);
  const PHASES = new Set(['UNCERTAINTY', 'ALERT', 'DISTRESS']);
  return {
    title: String(body.title ?? '').trim(),
    caseNumber: str(body.caseNumber),
    searchObject: str(body.searchObject),
    phase: phaseRaw && PHASES.has(phaseRaw) ? phaseRaw : 'DISTRESS',
    notes: str(body.notes),
  };
}
