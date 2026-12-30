import { Fragment } from 'react';
import type { Lang } from '@/langue';
import { PageMenu } from './AgentButtons';
import { Code } from './Code';
import { type Block, parseMarkdown } from './markdown';
import { docsHref, isSdkPage } from './pages';
import { Rich } from './Rich';
import { SdkLinks, SdkTabs } from './Sdks';
import { guideSource } from './source';
import { DOCS } from './texts';

const NAMES: Record<string, string> = { ts: 'JavaScript', tsx: 'JavaScript', dart: 'Dart', kotlin: 'Kotlin', swift: 'Swift', php: 'PHP', blade: 'Blade', html: 'HTML', xml: 'XML', json: 'JSON', yaml: 'YAML', dotenv: '.env' };

function Piece({ lang, block }: { lang: Lang; block: Block }) {
  const rich = (text: string) => <Rich lang={lang}>{text}</Rich>;
  switch (block.kind) {
    case 'title': return <h1>{rich(block.text)}</h1>;
    case 'lead': return <p className="lead">{rich(block.text)}</p>;
    case 'heading': return <h2 id={block.id}><a href={`#${block.id}`}>{block.text}</a></h2>;
    case 'text': return <p>{rich(block.text)}</p>;
    case 'code': return <Code lang={lang} code={block.code} label={NAMES[block.language] ?? DOCS[lang].api.command} />;
    case 'list': {
      const items = block.items.map((item) => <li key={item}>{rich(item)}</li>);
      return block.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
    }
    case 'table': {
      const side = (column: number) => (block.right[column] ? 'is-right' : undefined);
      return (
        <div className="table-box" tabIndex={0} role="group" aria-label={DOCS[lang].api.table}>
          <table>
            <thead><tr>{block.head.map((cell, i) => <th key={i} scope="col" className={side(i)}>{rich(cell)}</th>)}</tr></thead>
            <tbody>{block.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j} className={side(j)}>{rich(cell)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    }
  }
}

export function GuidePage({ lang, slug }: { lang: Lang; slug: string }) {
  const { api, agents, sdks } = DOCS[lang];
  const sdk = isSdkPage(slug);
  const blocks = parseMarkdown(guideSource(lang, slug));
  const headings = blocks.filter((block) => block.kind === 'heading');
  return (
    <div className="guide">
      <article>
        <div className="page-top"><p className="family">{sdk ? sdks.title : 'Guides'}</p><PageMenu lang={lang} t={agents} href={docsHref(lang, slug)} /></div>
        {sdk && <SdkTabs lang={lang} slug={slug} />}
        {blocks.map((block, i) => <Fragment key={i}><Piece lang={lang} block={block} />{sdk && block.kind === 'lead' && <SdkLinks lang={lang} slug={slug} />}</Fragment>)}
      </article>
      <nav aria-label={api.onPage}><p>{api.onPage}</p><ul>{headings.map(({ id, text }) => <li key={id}><a href={`#${id}`}>{text}</a></li>)}</ul></nav>
    </div>
  );
}
