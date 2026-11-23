/**
 * Pesan error DB/route yang RINGKAS untuk respons JSON & toast klien.
 *
 * Sebelumnya: error Prisma dibalik mentah (ribuan karakter dump invokasi
 * Turbopack) → toast "Save failed: HTTP 500" tanpa penyebab jelas. Helper
 * ini memetakan penyebab umum (skema usang, tabel hilang, JSON terpotong,
 * tipe kolom salah) ke pesan singkat + petunjuk perbaikan.
 */

const SCHEMA_HINT =
  'Skema database tidak sinkron — jalankan `bun run db:push` lalu RESTART server dan muat ulang halaman (server mulai 16.11 juga memulihkan skema otomatis saat boot).';

export function conciseRouteError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e ?? '');
  const msg = raw.replace(/\s+/g, ' ').trim();

  // Prisma: kolom/argumen tidak dikenal (schema drift, mis. kolom `profile`
  // belum ada di database lama) → setiap save/update 500.
  if (/Unknown argument|Unknown arg/i.test(msg)) return SCHEMA_HINT;
  // SQLite: tabel/berkas database belum ada; Postgres: relasi hilang.
  if (/no such table|no such column|does not exist in the current database|relation .* does not exist|The table `.*` does not exist/i.test(msg)) {
    return SCHEMA_HINT;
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
