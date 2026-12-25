import { llmsIndex } from '@/docs/source';
import { SITE } from '@/site';

export const GET = () => new Response(llmsIndex('fr', SITE), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
