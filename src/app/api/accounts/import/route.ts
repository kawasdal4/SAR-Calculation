import { NextRequest } from 'next/server';
import * as XLSX from 'xlsx';
import { db } from '@/lib/db';
import { hashPassword, requireDeveloper } from '@/lib/auth';
import { EMAIL_RE, normalizeWhatsApp, WA_RE } from '@/lib/profile';

/**
 * POST /api/accounts/import — daftarkan banyak akun dari berkas Excel.
 * KHUSUS role developer. Multipart field "file" (.xlsx/.xls/.csv).
 *
 * Format kolom (baris pertama = header, fleksibel huruf besar/kecil):
 *   Email | Nama | no. whatsapp
 * Setiap baris → akun baru: identifier = email, password awal default
 * (SAR_ACCOUNT_DEFAULT_PASSWORD / "SAR115"), emailVerified = false.
 * Baris duplikat/invalid dilewati dan dilaporkan per baris.
 */
const MAX_ROWS = 500;

function pick(row: Record<string, unknown>, ...keys: string[]): string {
  for (const k of Object.keys(row)) {
    const norm = k.toLowerCase().replace(/[\s._-]/g, '');
    if (keys.some((t) => norm === t)) {
      const v = row[k];
      return v == null ? '' : String(v).trim();
    }
  }
  return '';
}

export async function POST(req: NextRequest) {
  const { error } = requireDeveloper(req);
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
      { error: 'Berkas Excel tidak ditemukan (field "file").' },
      { status: 400 },
    );
  }
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
    return Response.json(
      { error: 'Format harus .xlsx, .xls, atau .csv.' },
      { status: 400 },
    );
  }

  let wb: XLSX.WorkBook;
  try {
    const buf = Buffer.from(await file.arrayBuffer());
    wb = XLSX.read(buf, { type: 'buffer' });
  } catch {
    return Response.json(
      { error: 'Berkas Excel tidak dapat dibaca.' },
      { status: 400 },
    );
  }

  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) {
    return Response.json(
      { error: 'Sheet kosong — tidak ada data.' },
      { status: 400 },
    );
  }
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });
  if (rows.length === 0) {
    return Response.json({ error: 'Tidak ada baris data.' }, { status: 400 });
  }
  if (rows.length > MAX_ROWS) {
    return Response.json(
      { error: `Maksimum ${MAX_ROWS} baris per impor.` },
      { status: 400 },
    );
  }

  const defaultPassword =
    process.env.SAR_ACCOUNT_DEFAULT_PASSWORD || 'SAR115';

  const results: Array<{
    row: number;
    email: string;
    status: 'created' | 'duplicate' | 'invalid';
    message?: string;
  }> = [];
  let created = 0;

  for (let i = 0; i < rows.length; i++) {
    const rowNo = i + 2; // +1 header, +1 base-1
    const email = pick(rows[i], 'email').toLowerCase();
    const nama = pick(rows[i], 'nama', 'name');
    const wa = pick(rows[i], 'nowhatsapp', 'whatsapp', 'wa', 'nowa', 'nohp', 'phone');

    if (!email) {
      results.push({ row: rowNo, email: '—', status: 'invalid', message: 'Kolom Email kosong' });
      continue;
    }
    if (!EMAIL_RE.test(email)) {
      results.push({ row: rowNo, email, status: 'invalid', message: 'Format email tidak valid' });
      continue;
    }
    let whatsapp: string | null = null;
    if (wa) {
      whatsapp = normalizeWhatsApp(wa);
      if (!WA_RE.test(whatsapp)) {
        results.push({ row: rowNo, email, status: 'invalid', message: 'Nomor WhatsApp tidak valid' });
        continue;
      }
    }

    const exists = await db.account.findUnique({ where: { identifier: email } });
    if (exists) {
      results.push({ row: rowNo, email, status: 'duplicate', message: 'Email sudah terdaftar' });
      continue;
    }

    await db.account.create({
      data: {
        identifier: email,
        name: nama || null,
        email,
        whatsapp,
        role: 'operator',
        passwordHash: hashPassword(defaultPassword),
      },
    });
    created++;
    results.push({ row: rowNo, email, status: 'created' });
  }

  return Response.json({ ok: true, created, total: rows.length, results });
}
