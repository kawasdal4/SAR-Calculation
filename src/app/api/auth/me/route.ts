import { NextRequest } from 'next/server';
import { getSession, unauthorized } from '@/lib/auth';
import { db } from '@/lib/db';

/**
 * GET /api/auth/me — identitas sesi saat ini (u = identifier, r = role,
 * name = nama tampilan akun).
 * Dipakai client (header app, halaman /akun) untuk mengetahui role.
 */
export async function GET(req: NextRequest) {
  const session = getSession(req);
  if (!session) return unauthorized();
  let name = session.u;
  try {
    const account = await db.account.findUnique({
      where: { identifier: session.u },
      select: { name: true },
    });
    name = account?.name?.trim() || session.u;
  } catch {
    // Tetap sediakan identifier bila DB belum tersedia (mis. dev lokal).
  }
  return Response.json({ u: session.u, r: session.r, name });
}
