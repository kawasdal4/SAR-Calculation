/**
 * Preload lingkungan test (dipasang lewat bunfig.toml [test] preload).
 * Dijalankan SEBELUM modul test mana pun diimpor sehingga singleton
 * PrismaClient (src/lib/db) selalu mengikat DATABASE_URL sqlite temp yang
 * benar, dan token sesi test punya secret — terlepas dari urutan impor file
 * test dalam satu proses `bun test`.
 *
 * Dampak E2E (tests/e2eIamsarWiring.test.ts): jalur persistensi aktual
 * (POST/GET /api/sar-cases + Prisma) siap dipakai tanpa menyentuh DB dev.
 * Skema sqlite temp disiapkan DI SINI (bukan mid-test) agar withSchemaHeal
 * tidak perlu menjalankan `prisma generate` di tengah proses test.
 */
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const repoRoot = join(import.meta.dir, '..');
const prismaCli = join(repoRoot, 'node_modules', 'prisma', 'build', 'index.js');
const sqliteSchema = join(repoRoot, 'prisma', 'schema.sqlite.prisma');
const sqliteDb = '/tmp/sar-e2e-test.db';

process.env.DATABASE_URL ??= `file:${sqliteDb}`;
process.env.SAR_AUTH_SECRET ??= 'sar-test-preload-secret';

const runPrisma = (args: string[]) =>
  spawnSync(process.execPath, [prismaCli, ...args], { cwd: repoRoot, stdio: 'pipe' });

const clientSchema = join(repoRoot, 'node_modules', '.prisma', 'client', 'schema.prisma');
const dialect = existsSync(clientSchema) ? readFileSync(clientSchema, 'utf8') : '';

if (!existsSync(clientSchema) || !dialect.includes('provider = "sqlite"')) {
  // Klien belum ada / masih provider lain → generate klien sqlite sekali.
  runPrisma(['generate', '--schema', sqliteSchema]);
}
// Pastikan file DB sqlite temp + tabel siap SEBELUM test berjalan (cepat:
// dilewati bila file sudah ada dari run sebelumnya).
if (!existsSync(sqliteDb)) {
  process.env.DATABASE_URL = `file:${sqliteDb}`;
  runPrisma(['db', 'push', '--schema', sqliteSchema, '--skip-generate']);
}
export {};
