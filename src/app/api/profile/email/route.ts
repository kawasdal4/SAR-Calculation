import { NextRequest } from 'next/server';
import { randomBytes } from 'crypto';
import { db } from '@/lib/db';
import { getSessionAccount, EMAIL_RE } from '@/lib/profile';

/**
 * Penggantian email mandiri — WAJIB verifikasi email baru sebelum berlaku.
 *
 * POST /api/profile/email — { newEmail }
 *   Validasi & simpan permintaan; kode verifikasi (6 digit) dibuat dan
 *   dikembalikan ke klien (mode tanpa SMTP — ditampilkan di UI; saat SMTP
 *   tersedia kirim ke newEmail dan hapus field verifyCode dari respon).
 *   Email lama belum berubah sampai verifikasi sukses.
 *
 * PUT /api/profile/email — { code }
 *   Verifikasi kode → email akun diganti, emailVerified = true.
 */
const CODE_TTL_MS = 30 * 60 * 1000;

export async function POST(req: NextRequest) {
  const { error, account } = await getSessionAccount(req);
  if (error) return error;

  let body: { newEmail?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Body tidak valid' }, { status: 400 });
  }

  const newEmail = (body.newEmail ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(newEmail)) {
    return Response.json(
      { error: 'Format email baru tidak valid.' },
      { status: 400 },
    );
  }
  if ((account!.email ?? '').toLowerCase() === newEmail) {
    return Response.json(
      { error: 'Email baru sama dengan email saat ini.' },
      { status: 400 },
    );
  }
  // Email baru tidak boleh dipakai akun lain (kolom email unik).
  const taken = await db.account.findUnique({ where: { email: newEmail } });
  if (taken && taken.id !== account!.id) {
    return Response.json(
      { error: 'Email tersebut sudah dipakai akun lain.' },
      { status: 409 },
    );
  }

  // Satu permintaan aktif per akun — hapus yang lama.
  await db.emailChangeToken.deleteMany({ where: { accountId: account!.id } });

  // Kode 6 digit mudah dibaca/diketik (bukan hex panjang).
  const code = String(randomBytes(3).readUIntBE(0, 3)).padStart(6, '0');
  await db.emailChangeToken.create({
    data: {
      accountId: account!.id,
      newEmail,
      token: code,
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    },
  });

  return Response.json({
    ok: true,
    newEmail,
    expiresInSeconds: CODE_TTL_MS / 1000,
    // Mode tanpa SMTP — tampilkan kode di UI (lihat komentar di atas).
    verifyCode: code,
  });
}

export async function PUT(req: NextRequest) {
  const { error, account } = await getSessionAccount(req);
  if (error) return error;

  let body: { code?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Body tidak valid' }, { status: 400 });
  }

  const code = (body.code ?? '').trim();
  const row = await db.emailChangeToken.findFirst({
    where: { accountId: account!.id, token: code },
  });
  if (!row || row.used || row.expiresAt.getTime() < Date.now()) {
    return Response.json(
      { error: 'Kode verifikasi salah atau sudah kedaluwarsa.' },
      { status: 400 },
    );
  }

  // Verifikasi sukses → terapkan email baru (transaksi: ganti email + pakai kode).
  await db.$transaction([
    db.account.update({
      where: { id: account!.id },
      data: { email: row.newEmail, emailVerified: true },
    }),
    db.emailChangeToken.update({ where: { id: row.id }, data: { used: true } }),
  ]);

  return Response.json({ ok: true, email: row.newEmail, emailVerified: true });
}
