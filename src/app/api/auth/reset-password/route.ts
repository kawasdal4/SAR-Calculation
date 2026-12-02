import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { hashPassword } from '@/lib/auth';

/**
 * POST /api/auth/reset-password — pasang password baru memakai token reset.
 * Body: { token, password } — token dari /api/auth/forgot-password,
 * berlaku 30 menit dan hanya sekali pakai.
 */
export async function POST(req: NextRequest) {
  let body: { token?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Body tidak valid' }, { status: 400 });
  }

  const token = (body.token ?? '').trim();
  const password = body.password ?? '';
  if (!token) {
    return Response.json({ error: 'Kode reset wajib diisi.' }, { status: 400 });
  }
  if (password.length < 6) {
    return Response.json(
      { error: 'Password baru minimal 6 karakter.' },
      { status: 400 },
    );
  }

  const row = await db.passwordResetToken.findUnique({ where: { token } });
  if (!row || row.used || row.expiresAt.getTime() < Date.now()) {
    return Response.json(
      { error: 'Kode reset tidak valid atau sudah kedaluwarsa.' },
      { status: 400 },
    );
  }

  await db.$transaction([
    db.account.update({
      where: { id: row.accountId },
      data: { passwordHash: hashPassword(password) },
    }),
    db.passwordResetToken.update({
      where: { id: row.id },
      data: { used: true },
    }),
  ]);

  return Response.json({ ok: true });
}
