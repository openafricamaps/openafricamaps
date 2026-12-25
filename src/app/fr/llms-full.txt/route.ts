import { llmsFull } from '@/docs/source';
import { SITE } from '@/site';

export const GET = () => new Response(llmsFull('fr', SITE), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
