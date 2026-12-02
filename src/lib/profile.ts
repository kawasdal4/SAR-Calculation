import { db } from '@/lib/db';
import { getSession, unauthorized } from '@/lib/auth';
import type { NextRequest } from 'next/server';

/**
 * Helper profil mandiri: ambil baris Account milik sesi saat ini.
 * Lookup identifier case-insensitive (login mengizinkan variasi kapital).
 */
export async function getSessionAccount(req: NextRequest) {
  const session = getSession(req);
  if (!session) return { session: null, account: null, error: unauthorized() };
  const all = await db.account.findMany();
  const account =
    all.find(
      (a) => a.identifier.toLowerCase() === session.u.toLowerCase(),
    ) ?? null;
  // Akun fallback .env (belum ada baris di database) tidak punya profil —
  // API profil akan 404 dan UI mengarahkan agar akun dibuat dulu.
  return { session, account, error: account ? null : unauthorized('Akun tidak ditemukan di database.') };
}

/** Regex email & nomor WhatsApp (8–16 digit, boleh diawali +). */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const WA_RE = /^\+?\d[\d\s-]{7,17}$/;

/** Normalisasi nomor WhatsApp: buang spasi/strip, pertahankan + awal. */
export function normalizeWhatsApp(raw: string): string {
  const t = raw.trim();
  const plus = t.startsWith('+');
  const digits = t.replace(/[^\d]/g, '');
  return (plus ? '+' : '') + digits;
}
