/**
 * Akun uji LOKAL untuk pengambilan bukti tampilan (DB dev yang
 * dikonfigurasi .env saja). Password acak → ditulis ke /tmp/bukti_pw
 * (0600) — TIDAK pernah masuk repo.
 * Pemakaian: bun scripts/bukti_seed_user.ts
 *
 * 2026-11-22: DB migrasi SQLite (db/custom.db) → PostgreSQL Prisma
 * (`@/lib/db`); skema/hash scrypt "salt:hash" tidak berubah.
 */
import { randomBytes } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/auth';

const pw = randomBytes(12).toString('base64url');

const dbh = new PrismaClient();
await dbh.account.upsert({
  where: { identifier: 'bukti-iamsar@local.test' },
  update: { passwordHash: hashPassword(pw) },
  create: {
    identifier: 'bukti-iamsar@local.test',
    name: 'Akun Bukti Lokal',
    role: 'operator',
    passwordHash: hashPassword(pw),
  },
});
await dbh.$disconnect();
await Bun.write('/tmp/bukti_pw', pw);
console.log('akun bukti siap — identifier: bukti-iamsar@local.test (password di /tmp/bukti_pw)');
