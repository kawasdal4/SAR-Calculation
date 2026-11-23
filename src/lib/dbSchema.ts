/**
 * Pemulihan otomatis skema SQLite saat server start / sebelum query case.
 *
 * Masalah: setelah pull commit baru dengan perubahan skema Prisma (mis. kolom
 * `profile`, model baru), database lama / klien Prisma di node_modules bisa
 * basi → setiap query kasus melempar P2021 (tabel hilang) / P2022 / "Unknown
 * argument" → dialog "Failed to load cases: Skema database tidak sinkron"
 * di KEDUA profil (AusSAR & IAMSAR memakai API sar-cases yang sama).
 *
 * Solusi: `ensureDbSchema()` menjalankan `prisma db push` (sekaligus
 * `prisma generate` agar klien tidak basi) SATU KALI per proses, dipanggil:
 *   1. Saat boot via src/instrumentation.ts (sebelum route dimuat), dan
 *   2. Sebagai jaring pengaman di awal handler /api/sar-cases (load/save case).
 *
 * HANYA untuk DATABASE_URL `file:` (SQLite lokal). Postgres/Supabase produksi
 * tidak pernah di-push otomatis — pesan SCHEMA_HINT di dbErrors.ts tetap
 * memandu operator.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { isSchemaDriftError } from '@/lib/dbErrors';

export type DbSchemaStatus = 'synced' | 'skipped' | 'failed';

const GLOBAL_KEY = '__sarEnsureDbSchema';

declare global {
  // Memoisasi lintas HMR/re-instantiasi modul di dev (globalThis).
  var __sarEnsureDbSchema: Promise<DbSchemaStatus> | undefined;
}

function log(...args: unknown[]) {
  console.log('[db-schema]', ...args);
}

/** URL database sqlite → jalur berkas absolut (bila absolut). */
function sqliteFilePath(url: string): string | null {
  if (!/^file:/i.test(url)) return null;
  const p = url.slice(5).replace(/^\/\//, '').split('?')[0];
  // Prisma: jalur relatif dihitung dari direktori skema — mkdir hanya untuk
  // jalur absolut agar tidak salah buat direktori.
  return path.isAbsolute(p) ? p : null;
}

async function runSchemaSync(): Promise<DbSchemaStatus> {
  const url = process.env.DATABASE_URL ?? '';
  if (!/^file:/i.test(url)) {
    // Postgres/Supabase: jangan sentuh database remote — biarkan pesan hint.
    return 'skipped';
  }

  const repoRoot = process.cwd();
  const cli = path.join(repoRoot, 'node_modules', 'prisma', 'build', 'index.js');
  const schema = path.join(repoRoot, 'prisma', 'schema.sqlite.prisma');
  if (!fs.existsSync(cli) || !fs.existsSync(schema)) {
    log('prisma CLI/skema sqlite tidak ditemukan — lewati auto-push');
    return 'failed';
  }

  // Pastikan direktori berkas database ada (db baru dari nol).
  const dbFile = sqliteFilePath(url);
  if (dbFile) {
    try {
      fs.mkdirSync(path.dirname(dbFile), { recursive: true });
    } catch {
      /* biarkan prisma yang melaporkan bila tetap gagal */
    }
  }

  // db push TANPA --skip-generate → skema + klien Prisma dibuat baru,
  // memulihkan juga klien basi di node_modules (akar "Unknown argument").
  // 2 percobaan: dev server berjalan bisa mengunci SQLite sesaat (SQLITE_BUSY).
  const args = [cli, 'db', 'push', '--schema', schema, '--accept-data-loss'];
  const pushOnce = () =>
    new Promise<boolean>((resolve) => {
      execFile(
        process.execPath,
        args,
        { env: process.env, cwd: repoRoot, timeout: 120_000 },
        (err, stdout, stderr) => {
          if (err) {
            log('db push GAGAL:', String(stderr || stdout || err.message).slice(0, 500));
            resolve(false);
          } else {
            const tail = String(stdout).split('\n').filter(Boolean).slice(-2).join(' | ');
            log('db push OK:', tail || 'selesai');
            resolve(true);
          }
        },
      );
    });
  let ok = await pushOnce();
  if (!ok) {
    await new Promise((r) => setTimeout(r, 800));
    log('mencoba ulang db push…');
    ok = await pushOnce();
  }
  return ok ? 'synced' : 'failed';
}

/** Jalankan sinkronisasi skema sekali per proses (memoized) — aman di-await
 *  dari banyak route; panggilan berikutnya langsung selesai. `force: true`
 *  dipakai jalur pemulihan (query gagal karena drift) untuk push ulang. */
export function ensureDbSchema(opts?: { force?: boolean }): Promise<DbSchemaStatus> {
  if (opts?.force) {
    log('db push PAKSA (pemulihan drift)…');
    globalThis[GLOBAL_KEY] = runSchemaSync().catch((e) => {
      log('unexpected error:', e);
      return 'failed' as const;
    });
    return globalThis[GLOBAL_KEY];
  }
  if (!globalThis[GLOBAL_KEY]) {
    log('memeriksa skema SQLite…');
    globalThis[GLOBAL_KEY] = runSchemaSync().catch((e) => {
      log('unexpected error:', e);
      return 'failed' as const;
    });
  }
  return globalThis[GLOBAL_KEY];
}

/** Bungkus handler query DB: sinkron skema dulu (memoized, cepat), lalu
 *  bila query melempar error drift (tabel/kolom hilang dsb.), push ulang
 *  skema + regenerate klien dan COBA SEKALI LAGI — pulih TANPA restart.
 *  Bila tetap gagal setelah pemulihan (klien basi di memori), error dibiarkan
 *  naik → conciseRouteError memberi petunjuk RESTART. */
export async function withSchemaHeal<T>(fn: () => Promise<T>): Promise<T> {
  await ensureDbSchema();
  try {
    return await fn();
  } catch (e) {
    if (!isSchemaDriftError(e)) throw e;
    log('query gagal karena drift — paksa push + regenerate, lalu retry…');
    await ensureDbSchema({ force: true });
    return await fn();
  }
}
