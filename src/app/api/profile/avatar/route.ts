import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { getSessionAccount } from '@/lib/profile';

/**
 * Avatar akun yang sedang login.
 * GET  /api/profile/avatar — kirim isi gambar (image/png|jpeg|webp).
 * POST /api/profile/avatar — upload avatar baru (multipart, field "file").
 *   Validasi: PNG/JPEG/WebP, maksimum 2 MB. Disimpan sebagai bytes di baris
 *   Account (pola sama dengan TempMapFile storage 'db') — aman serverless.
 */
const ALLOWED = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_BYTES = 2 * 1024 * 1024;

export async function GET(req: NextRequest) {
  const { error, account } = await getSessionAccount(req);
  if (error) return error;
  if (!account!.avatarBytes || !account!.avatarMime) {
    return Response.json({ error: 'Avatar belum diunggah.' }, { status: 404 });
  }
  const body = Buffer.from(account!.avatarBytes);
  return new Response(body, {
    headers: {
      'Content-Type': account!.avatarMime,
      'Content-Length': String(body.length),
      'Cache-Control': 'private, max-age=0, must-revalidate',
    },
  });
}

export async function POST(req: NextRequest) {
  const { error, account } = await getSessionAccount(req);
  if (error) return error;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: 'Form tidak valid.' }, { status: 400 });
  }

  const file = form.get('file');
  if (!(file instanceof File)) {
    return Response.json(
      { error: 'Berkas avatar tidak ditemukan.' },
      { status: 400 },
    );
  }
  if (!ALLOWED.has(file.type)) {
    return Response.json(
      { error: 'Format harus PNG, JPG, atau WebP.' },
      { status: 400 },
    );
  }
  if (file.size > MAX_BYTES) {
    return Response.json(
      { error: 'Ukuran berkas maksimum 2 MB.' },
      { status: 400 },
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  await db.account.update({
    where: { id: account!.id },
    data: {
      avatarMime: file.type,
      avatarBytes: bytes,
      avatarUpdatedAt: new Date(),
    },
  });

  return Response.json({
    ok: true,
    avatarUrl: `/api/profile/avatar?v=${Date.now()}`,
  });
}
