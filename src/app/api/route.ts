import { NextResponse } from "next/server";
import { getSession, unauthorized } from '@/lib/auth';
import type { NextRequest } from 'next/server';

export async function GET(req: NextRequest) {
  if (!getSession(req)) return unauthorized();
  return NextResponse.json({ message: "Hello, world!" });
}