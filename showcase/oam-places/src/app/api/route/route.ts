import { OamApiError } from '@openafricamaps/sdk';
import { z } from 'zod';
import { position, read } from '@/server/api';
import { routeBetween } from '@/server/geo';

const params = z.object({
  from: position,
  to: position,
  mode: z.enum(['motorcycle', 'driving']).default('motorcycle'),
});

/** Itinéraire calculé côté serveur : une clé publique n'a pas ce droit. */
export const GET = read(params, async ({ from, to, mode }) => {
  try {
    return { route: await routeBetween(from, to, mode) };
  } catch (error) {
    if (error instanceof OamApiError) return { route: null };
    throw error;
  }
});
