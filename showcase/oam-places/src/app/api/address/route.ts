import { OamApiError } from '@openafricamaps/sdk';
import { z } from 'zod';
import { position, read } from '@/server/api';
import { addressOf } from '@/server/geo';

/** Adresse parlée d'un point ; `address: null` hors des pays installés. */
export const GET = read(z.object({ at: position }), async ({ at }) => {
  try {
    return { address: await addressOf(at) };
  } catch (error) {
    if (error instanceof OamApiError) return { address: null };
    throw error;
  }
});
