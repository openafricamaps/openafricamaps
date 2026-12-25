import Link from 'next/link';
import { FAMILIES } from '@/docs/apis';
import { Code } from '@/docs/Code';
import { GUIDES } from '@/docs/pages';

const FIRST = `const { data } = await oam.search({
  q: 'pharmacie hamdallaye',
  near: [12.6392, -8.0028],
});`;

export default function DocsHome() {
  return (
    <div className="docs-home">
      <header className="page-head">
        <h1>Construire avec OpenAfricaMaps</h1>
        <p className="lead">Quatre familles d’API, deux SDK, une seule adresse : celle de votre serveur.</p>
        <Code code={FIRST} label="Chercher une pharmacie" />
        <p><Link href="/docs/demarrer" className="button">Démarrer</Link></p>
      </header>
      {FAMILIES.map(({ id, name, text, apis }) => (
        <section key={id} id={id} className="family-list">
          <div><h2>{name}</h2><p>{text}</p></div>
          <ul>{apis.map((api) => <li key={api.slug}><Link href={`/docs/${api.slug}`}>{api.name}</Link><p>{api.lead}</p></li>)}</ul>
        </section>
      ))}
      <section className="family-list">
        <div><h2>Guides</h2><p>Pour bien commencer</p></div>
        <ul className="is-short">{GUIDES.map(({ slug, name }) => <li key={slug}><Link href={`/docs/${slug}`}>{name}</Link></li>)}</ul>
      </section>
    </div>
  );
}
