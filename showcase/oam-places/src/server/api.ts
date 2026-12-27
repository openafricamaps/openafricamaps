import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z, ZodError } from 'zod';
import { SourceUnavailable } from '@/sources/place-source';
import { allowRead } from './quota';

const READS_PER_MINUTE = 120;

const coordinates = z
  .string()
  .regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/)
  .transform((value) => value.split(',').map(Number) as [number, number])
  .refine(([lat, lng]) => Math.abs(lat) <= 90 && Math.abs(lng) <= 180);

export const position = coordinates.transform(([latitude, longitude]) => ({ latitude, longitude }));

export const bounds = z
  .string()
  .regex(/^(-?\d+(\.\d+)?,){3}-?\d+(\.\d+)?$/)
  .transform((value) => value.split(',').map(Number) as [number, number, number, number])
  .refine(([west, south, east, north]) => west < east && south < north);

/** Adresse de la personne, telle que le serveur mandataire la donne. */
function clientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'direct';
}

/** Enveloppe commune des lectures : limite, paramètres, pannes. */
export function read<S extends z.ZodType>(
  schema: S,
  answer: (params: z.infer<S>) => Promise<unknown>,
) {
  return async (request: NextRequest): Promise<NextResponse> => {
    if (!allowRead(clientIp(request), READS_PER_MINUTE)) {
      return NextResponse.json({ error: 'too_many_requests' }, { status: 429, headers: { 'Retry-After': '60' } });
    }
    try {
      const params = schema.parse(Object.fromEntries(request.nextUrl.searchParams));
      return NextResponse.json(await answer(params), { headers: { 'Cache-Control': 'private, no-store' } });
    } catch (error) {
      if (error instanceof ZodError || error instanceof RangeError || error instanceof SyntaxError) {
        return NextResponse.json({ error: 'bad_request' }, { status: 400 });
      }
      if (error instanceof SourceUnavailable) {
        return NextResponse.json({ error: 'map_service_unavailable' }, { status: 503 });
      }
      console.error(error);
      return NextResponse.json({ error: 'internal' }, { status: 500 });
    }
  };
}
