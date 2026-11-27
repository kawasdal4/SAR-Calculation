import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { conciseRouteError, normalizeCaseFields } from '@/lib/dbErrors';
import { withSchemaHeal } from '@/lib/dbSchema';
import { getSession, unauthorized } from '@/lib/auth';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** PEMISAHAN AKUN Save/Load Case: keputusan akses satu kasus untuk sesi.
 *  - Kasus milik akun sendiri (owner = session.u): akses penuh.
 *  - Kasus ARSIP LAMA (owner kosong, warisan sebelum fitur per-akun):
 *    boleh dibaca siapa saja (back-compat muat kasus lama), tetapi hanya
 *    role developer boleh mengubah/menghapus.
 *  - Kasus milik akun lain: ditolak (403) — jalur save/load benar-benar
 *    terpisah per akun, semua profil (aussar/iamsar/montecarlo). */
function accessDecision(
  caseOwner: string,
  identifier: string,
  role: string,
): 'full' | 'read-only' | 'denied' {
  if (caseOwner === identifier) return 'full';
  if (caseOwner === '') return role === 'developer' ? 'full' : 'read-only';
  return 'denied';
}

/** GET /api/sar-cases/[id] — fetch a single SAR case (including state JSON). */
export async function GET(req: NextRequest, { params }: RouteContext) {
  const session = getSession(req);
  if (!session) return unauthorized();
  try {
    return await withSchemaHeal(async () => {
      const { id } = await params;
      const found = await db.sarCase.findUnique({ where: { id } });
      if (!found) {
        return NextResponse.json({ error: 'Case not found' }, { status: 404 });
      }
      if (accessDecision(found.owner, session.u, session.r) === 'denied') {
        return NextResponse.json(
          { error: 'Kasus milik akun lain — jalur save/load per akun.' },
          { status: 403 },
        );
      }
      return NextResponse.json({ case: found });
    });
  } catch (e) {
    return NextResponse.json(
      { error: conciseRouteError(e) },
      { status: 500 },
    );
  }
}

/** PUT /api/sar-cases/[id] — update an existing SAR case (pemilik saja). */
export async function PUT(req: NextRequest, { params }: RouteContext) {
  const session = getSession(req);
  if (!session) return unauthorized();
  try {
    return await withSchemaHeal(async () => {
      const { id } = await params;
      const existing = await db.sarCase.findUnique({ where: { id }, select: { owner: true } });
      if (!existing) {
        return NextResponse.json({ error: 'Case not found' }, { status: 404 });
      }
      const access = accessDecision(existing.owner, session.u, session.r);
      if (access === 'denied') {
        return NextResponse.json(
          { error: 'Kasus milik akun lain — tidak dapat diubah.' },
          { status: 403 },
        );
      }
      if (access === 'read-only') {
        return NextResponse.json(
          { error: 'Kasus arsip lama — hanya role developer yang dapat mengubah.' },
          { status: 403 },
        );
      }
      const bodyText = await req.text();
      const body = JSON.parse(bodyText);
      // Normalisasi tipe field case (title/caseNumber/searchObject/phase/notes)
      // — phase di luar enum/tipe salah dulunya menyebabkan 500 Prisma mentah.
      const fields = normalizeCaseFields({ ...body, title: body.title ?? 'x' });
      const updated = await db.sarCase.update({
        where: { id },
        data: {
          ...(body.title != null && { title: fields.title }),
          ...(body.caseNumber != null && { caseNumber: fields.caseNumber }),
          ...(body.searchObject != null && { searchObject: fields.searchObject }),
          ...(body.phase != null && { phase: fields.phase }),
          ...(body.state != null && {
            state: typeof body.state === 'string' ? body.state : JSON.stringify(body.state),
          }),
          ...(body.notes != null && { notes: fields.notes }),
        },
      });
      return NextResponse.json({ case: updated });
    });
  } catch (e) {
    return NextResponse.json(
      { error: conciseRouteError(e) },
      { status: 500 },
    );
  }
}

/** DELETE /api/sar-cases/[id] — remove a SAR case (pemilik saja). */
export async function DELETE(req: NextRequest, { params }: RouteContext) {
  const session = getSession(req);
  if (!session) return unauthorized();
  try {
    return await withSchemaHeal(async () => {
      const { id } = await params;
      const existing = await db.sarCase.findUnique({ where: { id }, select: { owner: true } });
      if (!existing) {
        return NextResponse.json({ error: 'Case not found' }, { status: 404 });
      }
      const access = accessDecision(existing.owner, session.u, session.r);
      if (access === 'denied') {
        return NextResponse.json(
          { error: 'Kasus milik akun lain — tidak dapat dihapus.' },
          { status: 403 },
        );
      }
      if (access === 'read-only') {
        return NextResponse.json(
          { error: 'Kasus arsip lama — hanya role developer yang dapat menghapus.' },
          { status: 403 },
        );
      }
      await db.sarCase.delete({ where: { id } });
      return NextResponse.json({ ok: true });
    });
  } catch (e) {
    return NextResponse.json(
      { error: conciseRouteError(e) },
      { status: 500 },
    );
  }
}
