import { type Api, COSTS, type Endpoint, exampleUrl, type Param } from './apis';
import { Code } from './Code';
import { Examples } from './Examples';
import saved from './reponses.json';
import { Rich } from './Rich';

const SHOWN = 'https://cartes.exemple.org';
const SERVICE = process.env.NEXT_PUBLIC_OAM_URL!;
const answers = saved.answers as Record<string, unknown>;

/** JSON where a position or a pair stays on one line. */
function json(value: unknown): string {
  return JSON.stringify(value, null, 2).replace(/\[\s+(-?[\d.]+(?:,\s+-?[\d.]+)*)\s+\]/g, (_, numbers: string) => `[${numbers.replace(/\s+/g, ' ')}]`);
}

function curl(endpoint: Endpoint): string {
  const lines = ['curl -H "Authorization: Bearer $OAM_KEY"'];
  if (endpoint.example.body) lines.push('  -H "Content-Type: application/json"', `  -d '${json(endpoint.example.body)}'`);
  if (endpoint.file) lines.push(`  -o ${endpoint.file === 'image' ? 'carte.webp' : 'reponse'}`);
  return [...lines, `  "${SHOWN}${exampleUrl(endpoint, saved.ids)}"`].join(' \\\n');
}

function Params({ params, title }: { params: Param[]; title: string }) {
  return (
    <>
      <h3>{title}</h3>
      <dl className="params">
        {params.map(({ name, type, required, text }) => (
          <div key={name}>
            <dt><code>{name}</code><span>{type}{required && <strong> obligatoire</strong>}</span></dt>
            <dd><Rich>{text}</Rich></dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function EndpointSection({ endpoint }: { endpoint: Endpoint }) {
  const { id, title, method, path, text, params = [], body, fields, js, dart, file } = endpoint;
  const cost = COSTS[id] ?? 1;
  return (
    <section id={id} className="endpoint">
      <div className="about">
        <h2><a href={`#${id}`}>{title}</a></h2>
        <p className="address"><b>{method}</b><code>{path}</code></p>
        <p><Rich>{text}</Rich></p>
        <p className="cost">Coût : {cost} unité{cost > 1 && 's'}{method === 'GET' && <a href={SERVICE + exampleUrl(endpoint, saved.ids)} target="_blank" rel="noreferrer">Essayer sur le service</a>}</p>
        {params.length > 0 && <Params title="Paramètres" params={params} />}
        {body && <Params title="Corps de la demande" params={body} />}
        {fields && (
          <>
            <h3>Dans la réponse</h3>
            <dl className="params">{fields.map(([name, what]) => <div key={name}><dt><code>{name}</code></dt><dd><Rich>{what}</Rich></dd></div>)}</dl>
          </>
        )}
      </div>
      <div className="shown">
        <Examples id={id} js={<Code code={js} label="Exemple en JavaScript" />} dart={<Code code={dart} label="Exemple en Dart" />} curl={<Code code={curl(endpoint)} label="Exemple avec curl" />} />
        <h3>Réponse</h3>
        {file === 'image' && (
          // eslint-disable-next-line @next/next/no-img-element -- The very file the service answered.
          <img src="/docs/image-de-carte.webp" alt="Le centre de Bamako, avec un repère A" width={600} height={320} />
        )}
        {file && file !== 'image' && <p>{file}</p>}
        {!file && <Code code={json(answers[id])} label="Réponse, raccourcie" />}
      </div>
    </section>
  );
}

export function ApiPage({ api, family }: { api: Api; family: string }) {
  return (
    <>
      <header className="page-head">
        <p className="family">{family}</p>
        <h1>OpenAfricaMaps {api.name}</h1>
        <p className="lead">{api.lead}</p>
        <ul className="uses">{api.uses.map((use) => <li key={use}>{use}</li>)}</ul>
        <p><Rich>{`Droit de la clé : ${api.right}. Dans les exemples, \`oam\` est le client créé dans [Démarrer](/docs/demarrer). Les réponses sont réelles, raccourcies.`}</Rich></p>
        {api.notes?.map((note) => <p key={note} className="note"><Rich>{note}</Rich></p>)}
        {api.endpoints.length > 1 && (
          <nav aria-label="Sur cette page" className="on-page">
            <ul>{api.endpoints.map(({ id, title, method, path }) => <li key={id}><a href={`#${id}`}>{title}</a><code>{method} {path}</code></li>)}</ul>
          </nav>
        )}
      </header>
      {api.endpoints.map((endpoint) => <EndpointSection key={endpoint.id} endpoint={endpoint} />)}
    </>
  );
}
