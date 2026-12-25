import { searchIndex } from '@/docs/source';
import { isLang, LANGS } from '@/langue';

export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

/** What the search of the documentation knows, loaded when it opens. */
export async function GET(_: Request, { params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return isLang(lang) ? Response.json(searchIndex(lang)) : new Response(null, { status: 404 });
}
