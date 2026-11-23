/**
 * Unit test pemulihan skema: deteksi error drift + pesan ringkas per provider.
 * Latar: dialog "Failed to load cases — Skema database tidak sinkron" di kedua
 * profil; kini withSchemaHeal retry otomatis + pesan spesifik (SQLite/Postgres,
 * klien basi → RESTART).
 */
import { afterAll, describe, expect, test } from 'bun:test';
import { conciseRouteError, isSchemaDriftError } from '../src/lib/dbErrors';

describe('isSchemaDriftError', () => {
  test('P2021/P2022 berdasarkan code Prisma', () => {
    expect(isSchemaDriftError({ code: 'P2021', message: 'x' })).toBe(true);
    expect(isSchemaDriftError({ code: 'P2022', message: 'x' })).toBe(true);
    expect(isSchemaDriftError({ code: 'P2002', message: 'x' })).toBe(false);
  });

  test('SQLite: tabel tidak ada', () => {
    expect(
      isSchemaDriftError(
        new Error('The table `main.Account` does not exist in the current database.'),
      ),
    ).toBe(true);
    expect(isSchemaDriftError(new Error('no such table: SarCase'))).toBe(true);
  });

  test('Postgres: relasi tidak ada', () => {
    expect(isSchemaDriftError(new Error('relation "SarCase" does not exist'))).toBe(true);
  });

  test('Klien basi: Unknown argument', () => {
    expect(
      isSchemaDriftError(new Error("Unknown argument `profile`. Available options are marked with ?")),
    ).toBe(true);
  });

  test('Error lain tidak dianggap drift', () => {
    expect(isSchemaDriftError(new Error('Unique constraint failed'))).toBe(false);
    expect(isSchemaDriftError(new Error('Payload terlalu besar'))).toBe(false);
    expect(isSchemaDriftError(null)).toBe(false);
  });
});

describe('conciseRouteError — pemetaan pesan', () => {
  const prevUrl = process.env.DATABASE_URL;

  test('Unknown argument (setelah retry gagal) → instruksi RESTART', () => {
    const msg = conciseRouteError(new Error("Unknown argument `profile`"));
    expect(msg).toContain('RESTART server dev');
    expect(msg).toContain('bun run dev');
  });

  test('DATABASE_URL sqlite → hint db:push', () => {
    process.env.DATABASE_URL = 'file:/tmp/x.db';
    const msg = conciseRouteError(new Error('no such table: SarCase'));
    expect(msg).toContain('bun run db:push');
    expect(msg).not.toContain('db:push:pg');
  });

  test('DATABASE_URL postgres → hint db:push:pg', () => {
    process.env.DATABASE_URL = 'postgresql://u:p@pooler.example.com:6543/postgres';
    const msg = conciseRouteError(new Error('relation "SarCase" does not exist'));
    expect(msg).toContain('db:push:pg');
  });

  test('Payload JSON terpotong → pesan payload', () => {
    expect(conciseRouteError(new Error('Unterminated string in JSON'))).toContain(
      'Payload terlalu besar',
    );
  });

  // Kembalikan env agar test lain tidak terpengaruh.
  afterAll(() => {
    if (prevUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevUrl;
  });
});
