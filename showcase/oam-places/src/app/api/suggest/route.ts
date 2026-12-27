import { z } from 'zod';
import { city } from '@/lib/env';
import { position, read } from '@/server/api';
import { suggest } from '@/server/geo';

const params = z.object({ q: z.string().trim().max(80), near: position.optional() });

export const GET = read(params, ({ q, near }) => suggest(q, near ?? city().center));
