import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { getSessionAccount, WA_RE, normalizeWhatsApp } from '@/lib/profile';

/**
 * Profil mandiri akun yang sedang login.
 * GET /api/profile    — data profil (identifier, email+status verifikasi,
 *                        nama, WhatsApp, URL avatar dengan cache-buster).
 * PUT  /api/profile   — ubah nama & WhatsApp secara mandiri.
 */
export async function GET(req: NextRequest) {
  const { error, account } = await getSessionAccount(req);
  if (error) return error;

  return Response.json({
    identifier: account!.identifier,
    name: account!.name,
    email: account!.email,
    emailVerified: account!.emailVerified,
    whatsapp: account!.whatsapp,
    avatarUrl: account!.avatarBytes
      ? `/api/profile/avatar?v=${account!.avatarUpdatedAt?.getTime() ?? 0}`
      : null,
  });
}

export async function PUT(req: NextRequest) {
  const { error, account } = await getSessionAccount(req);
  if (error) return error;

  let body: { name?: string; whatsapp?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Body tidak valid' }, { status: 400 });
  }

  const name = (body.name ?? '').trim() || null;
  const waRaw = (body.whatsapp ?? '').trim();
  let whatsapp: string | null = null;
  if (waRaw) {
    whatsapp = normalizeWhatsApp(waRaw);
    if (!WA_RE.test(whatsapp)) {
      return Response.json(
        { error: 'Nomor WhatsApp tidak valid (contoh: 081234567890).' },
        { status: 400 },
      );
    }
  }

  const updated = await db.account.update({
    where: { id: account!.id },
    data: { name, whatsapp },
    select: { name: true, whatsapp: true },
  });

  return Response.json({ ok: true, ...updated });
}
