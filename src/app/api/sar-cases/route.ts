import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { normalizeCaseProfile } from '@/lib/sar/caseProfile';
import { conciseRouteError, normalizeCaseFields } from '@/lib/dbErrors';
import { withSchemaHeal } from '@/lib/dbSchema';
import { getSession, unauthorized } from '@/lib/auth';

/** GET /api/sar-cases?profile=aussar|iamsar — daftar kasus (terbaru dulu).
 *  PEMISAHAN PROFIL: dengan param = hanya kasus profil tersebut (save/load
 *  mengikuti toggle profil); tanpa param = semua (kompatibel pembaca lama). */
export async function GET(req: NextRequest) {
  if (!getSession(req)) return unauthorized();
  try {
    // Self-heal skema: sinkron di awal (memoized); bila query kena drift
    // (tabel/kolom hilang) → push ulang + regenerate klien + retry sekali.
    return await withSchemaHeal(async () => {
      const profile = normalizeCaseProfile(req.nextUrl.searchParams.get('profile'));
      const cases = await db.sarCase.findMany({
        orderBy: { updatedAt: 'desc' },
        where: profile ? { profile } : undefined,
        select: {
          id: true,
          title: true,
          caseNumber: true,
          searchObject: true,
          phase: true,
          notes: true,
          profile: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      return NextResponse.json({ cases });
    });
  } catch (e) {
    return NextResponse.json(
      { error: conciseRouteError(e) },
      { status: 500 },
    );
  }
}

/** POST /api/sar-cases — create a new SAR case. */
export async function POST(req: NextRequest) {
  if (!getSession(req)) return unauthorized();
  try {
    return await withSchemaHeal(async () => {
      const body = await req.json();
      if (!body?.title || !body?.state) {
        return NextResponse.json(
          { error: 'title and state are required' },
          { status: 400 },
        );
      }
      // Normalisasi tipe: field yang salah tipe (mis. phase angka) dulunya
      // lolos sampai Prisma → 500 dump panjang; kini dijaga di sini.
      const fields = normalizeCaseFields(body);
      // PEMISAHAN PROFIL: profil kasus divalidasi server-side (default aussar
      // agar payload lama tanpa profil tetap diterima).
      const profile = normalizeCaseProfile(body.profile) ?? 'aussar';
      const created = await db.sarCase.create({
        data: {
          ...fields,
          profile,
          state: typeof body.state === 'string' ? body.state : JSON.stringify(body.state),
        },
      });
      return NextResponse.json({ case: created }, { status: 201 });
    });
  } catch (e) {
    return NextResponse.json(
      { error: conciseRouteError(e) },
      { status: 500 },
    );
  }
}
