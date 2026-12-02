import { NextRequest } from 'next/server';
import { getSession, unauthorized } from '@/lib/auth';
import { db } from '@/lib/db';

/**
 * GET /api/auth/me — identitas sesi saat ini (u = identifier, r = role,
 * name = nama tampilan akun, avatarUrl, email + status verifikasi).
 * Dipakai client (header app, halaman /akun & /profil) untuk mengetahui role.
 */
export async function GET(req: NextRequest) {
  const session = getSession(req);
  if (!session) return unauthorized();
  let name = session.u;
  let avatarUrl: string | null = null;
  let email: string | null = null;
  let emailVerified = false;
  let whatsapp: string | null = null;
  try {
    const all = await db.account.findMany();
    const account = all.find(
      (a) => a.identifier.toLowerCase() === session.u.toLowerCase(),
    );
    if (account) {
      name = account.name?.trim() || session.u;
      email = account.email;
      emailVerified = account.emailVerified;
      whatsapp = account.whatsapp;
      if (account.avatarBytes) {
        avatarUrl = `/api/profile/avatar?v=${account.avatarUpdatedAt?.getTime() ?? 0}`;
      }
    }
  } catch {
    // Tetap sediakan identifier bila DB belum tersedia (mis. dev lokal).
  }
  return Response.json({
    u: session.u,
    r: session.r,
    name,
    avatarUrl,
    email,
    emailVerified,
    whatsapp,
  });
}
