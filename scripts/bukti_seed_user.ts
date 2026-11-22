/**
 * Akun uji LOKAL untuk pengambilan bukti tampilan (dev db custom.db saja).
 * Password acak → ditulis ke /tmp/bukti_pw (0600) — TIDAK pernah masuk repo.
 * Pemakaian: bun scripts/bukti_seed_user.ts
 */
import { Database } from 'bun:sqlite';
import { randomBytes, scryptSync } from 'crypto';

const pw = randomBytes(12).toString('base64url');
const salt = randomBytes(16).toString('hex');
const hash = scryptSync(pw, salt, 64).toString('hex');

const dbh = new Database('/home/z/my-project/db/custom.db');
dbh.run(
  `INSERT OR REPLACE INTO Account (id, identifier, name, role, passwordHash, createdAt, updatedAt)
   VALUES ('bukti-local-001', 'bukti-iamsar@local.test', 'Akun Bukti Lokal', 'operator', ?, datetime('now'), datetime('now'))`,
  [`${salt}:${hash}`],
);
await Bun.write('/tmp/bukti_pw', pw);
console.log('akun bukti siap — identifier: bukti-iamsar@local.test (password di /tmp/bukti_pw)');
