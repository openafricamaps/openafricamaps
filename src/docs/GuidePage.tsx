import { Code } from './Code';
import { type Block, parseMarkdown } from './markdown';
import { Rich } from './Rich';

const NAMES: Record<string, string> = { ts: 'JavaScript', dart: 'Dart', bash: 'Commande', json: 'JSON', yaml: 'YAML' };

function Piece({ block }: { block: Block }) {
  switch (block.kind) {
    case 'title': return <h1><Rich>{block.text}</Rich></h1>;
    case 'lead': return <p className="lead"><Rich>{block.text}</Rich></p>;
    case 'heading': return <h2 id={block.id}><a href={`#${block.id}`}>{block.text}</a></h2>;
    case 'text': return <p><Rich>{block.text}</Rich></p>;
    case 'code': return <Code code={block.code} label={NAMES[block.language] ?? block.language} />;
    case 'list': {
      const items = block.items.map((item) => <li key={item}><Rich>{item}</Rich></li>);
      return block.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
    }
    case 'table': {
      const side = (column: number) => (block.right[column] ? 'is-right' : undefined);
      return (
        <div className="table" tabIndex={0} role="group" aria-label="Tableau">
          <table>
            <thead><tr>{block.head.map((cell, i) => <th key={i} scope="col" className={side(i)}><Rich>{cell}</Rich></th>)}</tr></thead>
            <tbody>{block.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j} className={side(j)}><Rich>{cell}</Rich></td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    }
  }
}

export function GuidePage({ source }: { source: string }) {
  const blocks = parseMarkdown(source);
  const headings = blocks.filter((block) => block.kind === 'heading');
  return (
    <div className="guide">
      <article>{blocks.map((block, i) => <Piece key={i} block={block} />)}</article>
      <nav aria-label="Sur cette page"><ul>{headings.map(({ id, text }) => <li key={id}><a href={`#${id}`}>{text}</a></li>)}</ul></nav>
    </div>
  );
}
