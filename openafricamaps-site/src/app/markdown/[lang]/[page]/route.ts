import { slugsIn } from '@/docs/pages';
import { pageMarkdown } from '@/docs/source';
import { isLang, LANGS } from '@/langue';
import { SITE } from '@/site';

export const generateStaticParams = () => LANGS.flatMap((lang) => slugsIn(lang).map((page) => ({ lang, page })));

/** A page of the documentation as Markdown, for people and for agents: `/docs/geocoding.md`. */
export async function GET(_: Request, { params }: { params: Promise<{ lang: string; page: string }> }) {
  const { lang, page } = await params;
  const markdown = isLang(lang) ? pageMarkdown(lang, page, SITE) : null;
  return markdown === null ? new Response(null, { status: 404 }) : new Response(markdown, { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
}
