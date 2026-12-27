import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { db } from '@/db/client';

export const dynamic = 'force-dynamic';

/** Pour la surveillance : la base répond-elle ? */
export async function GET() {
  try {
    await db().execute(sql`select 1`);
    return NextResponse.json({ status: 'ok' });
  } catch {
    return NextResponse.json({ status: 'database_unavailable' }, { status: 503 });
  }
}
