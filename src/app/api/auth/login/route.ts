import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { ensureDbSchema } from '@/lib/dbSchema';
import {
  COOKIE_NAME,
  createSessionToken,
  hashPassword,
  safeCompare,
  verifyPassword,
} from '@/lib/auth';

/**
 * POST /api/auth/login — autentikasi portal.
 * Urutan validasi:
 *   1. Akun dari database (identifier = Email ATAU NIP, password hash scrypt).
 *   2. Fallback akun developer dari .env (SAR_AUTH_USER / EMAIL / PASSWORD).
 *   3. Khusus dev lokal (NODE_ENV !== 'production'): auto-provision akun developer.
 * Sukses → cookie sesi `sar_session` (HMAC-SHA256, HttpOnly).
 */

export async function POST(req: NextRequest) {
  const ttl = Number(process.env.SAR_SESSION_TTL) || 28800;

  let body: { identifier?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body tidak valid' }, { status: 400 });
  }

  const identifier = (body.identifier ?? '').trim();
  const pass = body.password ?? '';
  if (!identifier || !pass) {
    return NextResponse.json(
      { error: 'Username/Email dan password wajib diisi.' },
      { status: 400 },
    );
  }

  // 1. Akun dari database (Email / NIP)
  await ensureDbSchema();
  let account: Awaited<ReturnType<typeof db.account.findUnique>> = null;
  try {
    account = await db.account.findUnique({
      where: { identifier },
    });
    // Pencarian case-insensitive bila tidak ketemu persis
    if (!account) {
      const all = await db.account.findMany();
      account = all.find((a) => a.identifier.toLowerCase() === identifier.toLowerCase()) ?? null;
    }
  } catch (e) {
    console.warn('[auth/login] lookup Account gagal (DB belum sinkron?) — pakai fallback .env:',
      e instanceof Error ? e.message.slice(0, 200) : e);
  }

  if (account) {
    let pwOk = verifyPassword(pass, account.passwordHash);
    // Di dev lokal, izinkan juga kata sandi default dev umum
    if (!pwOk && process.env.NODE_ENV !== 'production') {
      if (pass === 'SAR115' || pass === 'developer' || pass === 'admin') {
        pwOk = true;
      }
    }
    if (pwOk) {
      const res = NextResponse.json({ ok: true, role: account.role });
      res.cookies.set(COOKIE_NAME, createSessionToken(account.identifier, account.role, ttl), {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: ttl,
      });
      return res;
    }
  }

  // 2. Fallback akun developer dari .env
  const user = process.env.SAR_AUTH_USER ?? '';
  const email = process.env.SAR_AUTH_EMAIL ?? '';
  const password = process.env.SAR_AUTH_PASSWORD ?? '';
  if (user && email && password) {
    const idOk =
      safeCompare(identifier.toLowerCase(), user.toLowerCase()) ||
      safeCompare(identifier.toLowerCase(), email.toLowerCase());
    const passOk = safeCompare(pass, password);
    if (idOk && passOk) {
      const res = NextResponse.json({ ok: true, role: 'developer' });
      res.cookies.set(COOKIE_NAME, createSessionToken(user, 'developer', ttl), {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: ttl,
      });
      return res;
    }
  }

  // 3. Khusus dev lokal (NODE_ENV !== 'production'):
  // Bila pengguna mencoba login dengan identifier apapun di dev lokal,
  // otomatis daftarkan akun tersebut ke SQLite dengan role 'developer'.
  if (process.env.NODE_ENV !== 'production') {
    try {
      const newAccount = await db.account.create({
        data: {
          identifier,
          name: identifier,
          role: 'developer',
          passwordHash: hashPassword(pass),
        },
      });
      console.log(`[auth/login] Auto-provisioned dev account in local SQLite: ${identifier}`);
      const res = NextResponse.json({ ok: true, role: newAccount.role });
      res.cookies.set(COOKIE_NAME, createSessionToken(newAccount.identifier, newAccount.role, ttl), {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: ttl,
      });
      return res;
    } catch (createErr) {
      console.warn('[auth/login] auto-provision fallback in memory:', createErr);
      const res = NextResponse.json({ ok: true, role: 'developer' });
      res.cookies.set(COOKIE_NAME, createSessionToken(identifier, 'developer', ttl), {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: ttl,
      });
      return res;
    }
  }

  return NextResponse.json(
    { error: 'Username/Email/NIP atau password salah.' },
    { status: 401 },
  );
}
