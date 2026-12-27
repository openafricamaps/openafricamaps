import { z } from 'zod';
import { position, read } from '@/server/api';
import { lookAlikes } from '@/server/geo';

const params = z.object({
  at: position,
  name: z.string().trim().max(120).default(''),
  category: z.string().max(60).optional(),
});

/** Lieux proches qui ressemblent à celui que l'on ajoute. */
export const GET = read(params, ({ at, name, category }) => lookAlikes(name, category ?? null, at));
