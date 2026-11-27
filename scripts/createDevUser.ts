/**
 * Seed akun developer LOKAL untuk verifikasi visual (dev server + sqlite /tmp).
 * Bukan bagian dari aplikasi produksi — hanya membuat akun operator di db uji.
 * Jalankan: DATABASE_URL="file:/tmp/sar-dev.db" bun scripts/createDevUser.ts
 */
import { hashPassword } from '../src/lib/auth';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const IDENTIFIER = 'dev-local@sar.local';
const PASSWORD = 'dev-visual-2026';

async function main() {
  const existing = await prisma.account.findUnique({ where: { identifier: IDENTIFIER } });
  if (existing) {
    console.log('OK — akun sudah ada:', IDENTIFIER);
  } else {
    await prisma.account.create({
      data: {
        identifier: IDENTIFIER,
        name: 'Dev Visual',
        role: 'operator',
        passwordHash: hashPassword(PASSWORD),
      },
    });
    console.log('OK — akun dibuat:', IDENTIFIER);
  }
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
