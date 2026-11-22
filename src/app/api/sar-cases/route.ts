import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { normalizeCaseProfile } from '@/lib/sar/caseProfile';

/** GET /api/sar-cases?profile=aussar|iamsar — daftar kasus (terbaru dulu).
 *  PEMISAHAN PROFIL: dengan param = hanya kasus profil tersebut (save/load
 *  mengikuti toggle profil); tanpa param = semua (kompatibel pembaca lama). */
export async function GET(req: NextRequest) {
  try {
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
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 },
    );
  }
}

/** POST /api/sar-cases — create a new SAR case. */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.title || !body.state) {
      return NextResponse.json(
        { error: 'title and state are required' },
        { status: 400 },
      );
    }
    // PEMISAHAN PROFIL: profil kasus divalidasi server-side (default aussar
    // agar payload lama tanpa profil tetap diterima).
    const profile = normalizeCaseProfile(body.profile) ?? 'aussar';
    const created = await db.sarCase.create({
      data: {
        title: String(body.title),
        caseNumber: body.caseNumber ?? null,
        searchObject: body.searchObject ?? null,
        phase: body.phase ?? 'DISTRESS',
        profile,
        state: typeof body.state === 'string' ? body.state : JSON.stringify(body.state),
        notes: body.notes ?? null,
      },
    });
    return NextResponse.json({ case: created }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 },
    );
  }
}
