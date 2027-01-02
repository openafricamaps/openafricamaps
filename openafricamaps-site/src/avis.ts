import { appendFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { JOBS } from './accueil/facts';
import { type Lang, LOCALES } from './langue';

/** The catalogue of the service, without Mali, which is ready. */
const NEXT = 'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG MR MU MW MZ NA NE NG RW SC SD SL SN SO SS ST SZ TD TG TN TZ UG ZA ZM ZW'.split(' ');
const FULL = 20_000_000;

export const LONGEST = { message: 2000, contact: 120 };

export interface Feedback {
  message: string;
  job: string | null;
  country: string | null;
  contact: string | null;
}

export function nextCountries(lang: Lang): { code: string; name: string }[] {
  const names = new Intl.DisplayNames(LOCALES[lang], { type: 'region' });
  return NEXT.map((code) => ({ code, name: names.of(code)! })).sort((a, b) => a.name.localeCompare(b.name, LOCALES[lang]));
}

/** What the visitor sent, cleaned, or null when it cannot be kept. */
export function readFeedback(sent: unknown): Feedback | null {
  if (typeof sent !== 'object' || sent === null) return null;
  const field = (name: string) => {
    const value = (sent as Record<string, unknown>)[name];
    return typeof value === 'string' ? value.trim() : '';
  };
  const message = field('message');
  const contact = field('contact');
  if (!message || message.length > LONGEST.message || contact.length > LONGEST.contact) return null;
  return {
    message,
    job: JOBS.find((job) => job === field('job')) ?? null,
    country: NEXT.find((code) => code === field('country')) ?? null,
    contact: contact || null,
  };
}

/** Opens an issue in a private repository, or adds a line to a file when there is no token for it. */
export async function keepFeedback(feedback: Feedback): Promise<void> {
  const token = process.env.AVIS_GITHUB_TOKEN?.trim();
  await (token ? openIssue(feedback, token) : addLine(feedback));
}

/** For a host that keeps no file, such as Vercel. */
async function openIssue({ message, job, country, contact }: Feedback, token: string): Promise<void> {
  const repository = process.env.AVIS_GITHUB_REPO?.trim() || 'openafricamaps/avis';
  const [title] = message.split('\n');
  const details = Object.entries({ Métier: job, Pays: country, Contact: contact }).filter(([, value]) => value);
  const response = await fetch(`https://api.github.com/repos/${repository}/issues`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'openafricamaps-site' },
    body: JSON.stringify({
      title: title.length > 70 ? `${title.slice(0, 69)}…` : title,
      body: [message.replace(/^/gm, '> '), ...details.map(([name, value]) => `**${name}** : ${value}`)].join('\n\n'),
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${repository}`);
}

async function addLine(feedback: Feedback): Promise<void> {
  const file = path.resolve(/* turbopackIgnore: true */ process.env.AVIS_FILE ?? 'avis/avis.jsonl');
  await mkdir(path.dirname(file), { recursive: true });
  const size = await stat(file).then((found) => found.size, () => 0);
  if (size > FULL) throw new Error(`${file} is full`);
  await appendFile(file, `${JSON.stringify({ date: new Date().toISOString(), ...feedback })}\n`, 'utf8');
}
