import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { conciseRouteError, normalizeCaseFields } from '@/lib/dbErrors';
import { withSchemaHeal } from '@/lib/dbSchema';
import { getSession, unauthorized } from '@/lib/auth';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** GET /api/sar-cases/[id] — fetch a single SAR case (including state JSON). */
export async function GET(req: NextRequest, { params }: RouteContext) {
  if (!getSession(req)) return unauthorized();
  try {
    return await withSchemaHeal(async () => {
      const { id } = await params;
      const found = await db.sarCase.findUnique({ where: { id } });
      if (!found) {
        return NextResponse.json({ error: 'Case not found' }, { status: 404 });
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

/** PUT /api/sar-cases/[id] — update an existing SAR case. */
export async function PUT(req: NextRequest, { params }: RouteContext) {
  if (!getSession(req)) return unauthorized();
  try {
    return await withSchemaHeal(async () => {
      const { id } = await params;
      const body = await req.json();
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

/** DELETE /api/sar-cases/[id] — remove a SAR case. */
export async function DELETE(req: NextRequest, { params }: RouteContext) {
  if (!getSession(req)) return unauthorized();
  try {
    return await withSchemaHeal(async () => {
      const { id } = await params;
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
