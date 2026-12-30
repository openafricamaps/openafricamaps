import type { ReactNode } from 'react';
import type { Lang } from '@/langue';
import { PageMenu } from './AgentButtons';
import { type Api, COSTS, type Endpoint, type Param } from './apis';
import { Code } from './Code';
import { Examples } from './Examples';
import { docsHref } from './pages';
import { type Language, LANGUAGES } from './languages';
import { Rich } from './Rich';
import { answerOf, examplesOf, triedUrl } from './source';
import { DOCS } from './texts';

function Params({ lang, params, title }: { lang: Lang; params: Param[]; title: string }) {
  return (
    <>
      <h3>{title}</h3>
      <dl className="params">
        {params.map(({ name, type, required, text }) => (
          <div key={name}>
            <dt><code>{name}</code><span>{type}{required && <strong> {DOCS[lang].api.required}</strong>}</span></dt>
            <dd><Rich lang={lang}>{text}</Rich></dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function EndpointSection({ lang, endpoint }: { lang: Lang; endpoint: Endpoint }) {
  const { id, title, method, path, text, params = [], body, fields, file } = endpoint;
  const t = DOCS[lang].api;
  const codes = examplesOf(lang, endpoint);
  return (
    <section id={id} className="endpoint">
      <div className="about">
        <h2><a href={`#${id}`}>{title}</a></h2>
        <p className="address"><b>{method}</b><code>{path}</code></p>
        <p><Rich lang={lang}>{text}</Rich></p>
        <p className="cost">{t.cost(COSTS[id] ?? 1)}{method === 'GET' && <a href={triedUrl(endpoint)} target="_blank" rel="noreferrer">{t.try}</a>}</p>
        {params.length > 0 && <Params lang={lang} title={t.params} params={params} />}
        {body && <Params lang={lang} title={t.body} params={body} />}
        {fields && (
          <>
            <h3>{t.fields}</h3>
            <dl className="params">{fields.map(([name, what]) => <div key={name}><dt><code>{name}</code></dt><dd><Rich lang={lang}>{what}</Rich></dd></div>)}</dl>
          </>
        )}
      </div>
      <div className="shown">
        <Examples
          label={t.languages}
          panels={Object.fromEntries(LANGUAGES.map(({ id: language, label }) => [language, <Code key={language} lang={lang} code={codes[language]} label={t.example(label)} />])) as Record<Language, ReactNode>}
        />
        <h3>{t.answer}</h3>
        {file === 'image' && (
          // eslint-disable-next-line @next/next/no-img-element -- The very file the service answered.
          <img src="/docs/image-de-carte.webp" alt={t.picture} width={600} height={320} />
        )}
        {file && file !== 'image' && <p><Rich lang={lang}>{file}</Rich></p>}
        {!file && <Code lang={lang} code={answerOf(lang, id)} label={t.answerLabel} />}
      </div>
    </section>
  );
}

export function ApiPage({ lang, api, family }: { lang: Lang; api: Api; family: string }) {
  const { api: t, agents } = DOCS[lang];
  return (
    <>
      <header className="page-head">
        <div className="page-top"><p className="family">{family}</p><PageMenu lang={lang} t={agents} href={docsHref(lang, api.slug)} /></div>
        <h1>OpenAfricaMaps {api.name}</h1>
        <p className="lead">{api.lead}</p>
        <ul className="uses">{api.uses.map((use) => <li key={use}>{use}</li>)}</ul>
        <p><Rich lang={lang}>{t.right(api.right)}</Rich></p>
        {api.notes?.map((note) => <p key={note} className="note"><Rich lang={lang}>{note}</Rich></p>)}
        {api.endpoints.length > 1 && (
          <nav aria-label={t.onPage} className="on-page">
            <ul>{api.endpoints.map(({ id, title, method, path }) => <li key={id}><a href={`#${id}`}><span>{title}</span><code>{method} {path}</code></a></li>)}</ul>
          </nav>
        )}
      </header>
      {api.endpoints.map((endpoint) => <EndpointSection key={endpoint.id} lang={lang} endpoint={endpoint} />)}
    </>
  );
}
