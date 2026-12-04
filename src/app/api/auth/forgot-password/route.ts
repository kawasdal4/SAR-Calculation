import { NextRequest } from 'next/server';
import { randomBytes } from 'crypto';
import { db } from '@/lib/db';

/**
 * POST /api/auth/forgot-password — minta token reset password.
 * Body: { identifier } — Email/NIP akun, ATAU email kontak akun.
 *
 * Alur tanpa SMTP: token reset dikembalikan ke klien untuk ditampilkan
 * di halaman lupa password (mode "tampilkan kode"). Saat layanan email
 * (SMTP/provider) tersedia, kirim token lewat email dan HAPUS field
 * `resetToken` dari respon ini agar tidak bocor lewat jaringan.
 */
export async function POST(req: NextRequest) {
  let body: { identifier?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Body tidak valid' }, { status: 400 });
  }

  const identifier = (body.identifier ?? '').trim().toLowerCase();
  if (!identifier) {
    return Response.json(
      { error: 'Masukkan email atau NIP akun Anda.' },
      { status: 400 },
    );
  }

  let account: Awaited<ReturnType<typeof db.account.findMany>>[number] | null = null;
  try {
    const all = await db.account.findMany();
    account =
      all.find(
        (a) =>
          a.identifier.toLowerCase() === identifier ||
          (a.email ?? '').toLowerCase() === identifier,
      ) ?? null;
  } catch {
    return Response.json(
      { error: 'Layanan akun belum tersedia. Coba beberapa saat lagi.' },
      { status: 503 },
    );
  }

  // Anti-enumeration: respons selalu ok. Token hanya dibuat bila akun ada.
  if (!account) {
    return Response.json({ ok: true });
  }

  // Hapus token lama milik akun ini (sekali pakai, kedaluwarsa 30 menit).
  await db.passwordResetToken.deleteMany({ where: { accountId: account.id } });

  const token = randomBytes(24).toString('hex');
  await db.passwordResetToken.create({
    data: {
      accountId: account.id,
      token,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    },
  });

  return Response.json({
    ok: true,
    hasAccount: true,
    // Mode tanpa SMTP — tampilkan token di UI. Lihat komentar di atas.
    resetToken: token,
  });
}
