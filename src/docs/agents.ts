import type { Lang } from '../langue';

/** Coding agents, with the file each one reads at the start of a session. */
export const AGENTS = [
  { id: 'claude-code', name: 'Claude Code', file: 'CLAUDE.md' },
  { id: 'codex', name: 'Codex', file: 'AGENTS.md' },
  { id: 'cursor', name: 'Cursor', file: '.cursor/rules/openafricamaps.mdc' },
  { id: 'gemini', name: 'Gemini CLI', file: 'GEMINI.md' },
  { id: 'copilot', name: 'GitHub Copilot', file: '.github/copilot-instructions.md' },
] as const;
export type Agent = (typeof AGENTS)[number];

/** What is pasted into the agent. `site` is the address the reader is on. */
export function agentPrompt(agent: Agent, lang: Lang, site: string, page?: { address: string; markdown: string }): string {
  const text = lang === 'en' ? english(agent, site) : french(agent, site);
  if (!page) return text;
  const intro = lang === 'en' ? `I am working from this page (${page.address}):` : `Je travaille à partir de cette page (${page.address}) :`;
  return `${text}\n\n${intro}\n\n${page.markdown}`;
}

const english = ({ file }: Agent, site: string) => `Add OpenAfricaMaps to this project.

OpenAfricaMaps is a map platform for Africa that runs on our own server: maps, routes, places and regions, through a REST API, an SDK for JavaScript and an SDK for Flutter.

1. Read the documentation first. ${site}/llms.txt lists every page, ${site}/llms-full.txt holds all of them.
2. Look in the project for the address of the service and the key. If they are missing, ask me. Read them from the environment (OAM_URL, OAM_KEY) and never write a secret key in the code.
3. Take care of what is easy to get wrong:
   - A position is written latitude, longitude. Only GeoJSON and MapLibre want longitude first.
   - The SDKs are not on npm or pub.dev yet: install them from the OpenAfricaMaps folder, packages/sdk and packages/flutter.
   - A public key cannot compute routes, unless it was given the \`routing\` right. Keep secret keys on the server.
   - Every answer is { data, meta, attribution, requestId }. Test error.code, not the message.
   - Always show the OpenStreetMap credit on the map.
4. Keep these rules for the next sessions: write them in ${file}, in a short "OpenAfricaMaps" section, without erasing what is already there.
5. Check your work: send one real request to the service, show me the answer, then run the project.`;

const french = ({ file }: Agent, site: string) => `Ajoute OpenAfricaMaps à ce projet.

OpenAfricaMaps est une plateforme de cartes de l’Afrique qui tourne sur notre propre serveur : cartes, trajets, lieux et territoires, avec une API REST, un SDK for JavaScript et un SDK for Flutter.

1. Lis d’abord la documentation. ${site}/fr/llms.txt liste toutes les pages, ${site}/fr/llms-full.txt les contient toutes.
2. Cherche dans le projet l’adresse du service et la clé. Si elles manquent, demande-les-moi. Lis-les dans l’environnement (OAM_URL, OAM_KEY) et n’écris jamais une clé secrète dans le code.
3. Fais attention à ce qui trompe souvent :
   - Une position s’écrit latitude, longitude. Seuls GeoJSON et MapLibre veulent la longitude d’abord.
   - Les SDK ne sont pas encore sur npm ni sur pub.dev : installe-les depuis le dossier OpenAfricaMaps, packages/sdk et packages/flutter.
   - Une clé publique ne calcule pas de trajets, sauf si elle a reçu le droit \`routing\`. Garde les clés secrètes sur le serveur.
   - Chaque réponse est { data, meta, attribution, requestId }. Teste error.code, pas le message.
   - Montre toujours les sources OpenStreetMap sur la carte.
4. Garde ces règles pour les prochaines sessions : écris-les dans ${file}, dans une courte section « OpenAfricaMaps », sans effacer ce qui s’y trouve.
5. Vérifie ton travail : envoie une vraie demande au service, montre-moi la réponse, puis lance le projet.`;
