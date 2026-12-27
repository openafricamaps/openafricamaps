import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ACCESS } from '@/server/session';

/**
 * Le jeton court, pour ouvrir le WebSocket de l'API depuis la page. Un cookie
 * `httpOnly` n'y va pas : l'API est sur une autre adresse.
 */
export async function GET() {
  const token = (await cookies()).get(ACCESS)?.value;
  if (!token) return new NextResponse(null, { status: 401 });
  return NextResponse.json({ token }, { headers: { 'cache-control': 'no-store' } });
}
