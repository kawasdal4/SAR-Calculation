import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { normalizeCaseProfile } from '@/lib/sar/caseProfile';
import { conciseRouteError, normalizeCaseFields } from '@/lib/dbErrors';
import { withSchemaHeal } from '@/lib/dbSchema';
import { getSession, unauthorized } from '@/lib/auth';

/** PEMISAHAN AKUN Save/Load Case: setiap akun punya jalur simpan/muat
 *  sendiri untuk SEMUA profil (aussar, iamsar, montecarlo). Kasus difilter
 *  berdasarkan identifier akun sesi (session.u) — akun lain tidak pernah
 *  melihat kasus milik akun ini.
 *  ARSIP LAMA: kasus dengan owner kosong (dibuat sebelum fitur per-akun)
 *  tidak ditampilkan ke operator; role developer masih melihatnya agar
 *  data warisan tetap bisa diakses/dipindah oleh admin. */
function ownerScope(identifier: string, role: string) {
  return role === 'developer'
    ? { OR: [{ owner: identifier }, { owner: '' }] }
    : { owner: identifier };
}

/** GET /api/sar-cases?profile=aussar|iamsar|montecarlo — daftar kasus milik
 *  akun sesi (terbaru dulu).
 *  PEMISAHAN PROFIL: dengan param = hanya kasus profil tersebut (save/load
 *  mengikuti toggle profil / layar Monte Carlo); tanpa param = semua profil
 *  milik akun (kompatibel pembaca lama). */
export async function GET(req: NextRequest) {
  const session = getSession(req);
  if (!session) return unauthorized();
  try {
    // Self-heal skema: sinkron di awal (memoized); bila query kena drift
    // (tabel/kolom hilang) → push ulang + regenerate klien + retry sekali.
    return await withSchemaHeal(async () => {
      const profile = normalizeCaseProfile(req.nextUrl.searchParams.get('profile'));
      const cases = await db.sarCase.findMany({
        orderBy: { updatedAt: 'desc' },
        where: {
          ...ownerScope(session.u, session.r),
          ...(profile ? { profile } : {}),
        },
        select: {
          id: true,
          title: true,
          caseNumber: true,
          searchObject: true,
          phase: true,
          notes: true,
          profile: true,
          owner: true,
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

/** POST /api/sar-cases — create a new SAR case.
 *  PEMISAHAN AKUN: kasus baru selalu dicatat milik akun sesi (owner). */
export async function POST(req: NextRequest) {
  const session = getSession(req);
  if (!session) return unauthorized();
  try {
    return await withSchemaHeal(async () => {
      // Body dibaca SEKALI sebagai teks lalu di-parse — aman terhadap retry
      // withSchemaHeal (attempt kedua tidak boleh mengonsumsi body Request
      // yang sudah terpakai; error "Body already used").
      const bodyText = await req.text();
      const body = JSON.parse(bodyText);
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
          // Jalur simpan per akun: owner dari sesi, bukan dari body —
          // klien tidak bisa menimpan atas nama akun lain.
          owner: session.u,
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
