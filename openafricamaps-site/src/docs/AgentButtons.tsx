'use client';

import { Bot, Check, ChevronDown, Copy, ExternalLink } from 'lucide-react';
import { useRef, useState } from 'react';
import { Menu, MenuContent, MenuGroup, MenuGroupLabel, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from '@/components/keyframery/menu';
import type { Lang } from '@/langue';
import { type Agent, AGENTS, agentPrompt, otherAgent } from './agents';
import type { DocsTexts } from './texts';

type Texts = DocsTexts['agents'];

/** Safari only lets a page copy during the press: it is given the text to come. */
async function copyText(text: string | Promise<string>) {
  if (typeof text === 'string') return navigator.clipboard.writeText(text);
  if (typeof ClipboardItem === 'undefined') return navigator.clipboard.writeText(await text);
  return navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then((ready) => new Blob([ready], { type: 'text/plain' })) })]);
}

// eslint-disable-next-line @next/next/no-img-element -- A small drawing, already as light as it can be.
const AgentLogo = ({ id }: { id: Agent['id'] }) => <img src={`/agents/${id}.svg`} alt="" width={18} height={18} className={`agent-logo is-${id}`} />;

/** Says what was copied, to the eyes and to the screen readers. */
function useSaid() {
  const [said, setSaid] = useState<{ id: string; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = (id: string, text: string) => {
    clearTimeout(timer.current);
    setSaid({ id, text });
    timer.current = setTimeout(() => setSaid(null), 3200);
  };
  return [said, say] as const;
}

/** One button for each agent: the press copies the prompt to paste. */
export function AgentButtons({ lang, t }: { lang: Lang; t: Texts }) {
  const [said, say] = useSaid();
  const copy = async (agent: Agent) => {
    try {
      await copyText(agentPrompt(agent, lang, window.location.origin));
      say(agent.id, t.copied.replace('{name}', agent.name));
    } catch {
      say('failed', t.failed);
    }
  };
  return (
    <div className="agents">
      <ul>
        {AGENTS.map((agent) => (
          <li key={agent.id}>
            <button type="button" aria-label={t.copyFor.replace('{name}', agent.name)} onClick={() => void copy(agent)}>
              <AgentLogo id={agent.id} />
              <span>{agent.name}</span>
              {said?.id === agent.id ? <Check size={15} aria-hidden className="agent-done" /> : <Copy size={15} aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
      <p role="status">{said?.text}</p>
    </div>
  );
}

/** One button for all the agents: it opens the list, and a choice copies its prompt. `note` stands beside it until then. */
export function AgentMenu({ lang, t, label, note }: { lang: Lang; t: Texts; label: string; note: string }) {
  const [said, say] = useSaid();
  const copy = async (id: string) => {
    const agent = AGENTS.find((one) => one.id === id);
    try {
      await copyText(agentPrompt(agent ?? otherAgent(lang), lang, window.location.origin));
      say(id, agent ? t.copied.replace('{name}', agent.name) : t.copiedOther);
    } catch {
      say('failed', t.failed);
    }
  };
  return (
    <>
      <Menu onAction={(id) => void copy(id)}>
        <MenuTrigger className="button button-quiet agent-menu">
          <span className="agent-row" aria-hidden>{AGENTS.map(({ id }) => <AgentLogo key={id} id={id} />)}</span>
          {label}
          {said && said.id !== 'failed' ? <Check aria-hidden /> : <ChevronDown aria-hidden />}
        </MenuTrigger>
        <MenuContent align="start" className="agent-list">
          <MenuGroup>
            <MenuGroupLabel>{t.pick}</MenuGroupLabel>
            {AGENTS.map(({ id, name }) => <MenuItem key={id} value={id}><AgentLogo id={id} /><span>{name}</span><Copy aria-hidden /></MenuItem>)}
          </MenuGroup>
          <MenuSeparator />
          <MenuItem value="other"><span className="agent-logo"><Bot aria-hidden /></span><span>{t.other}</span><Copy aria-hidden /></MenuItem>
        </MenuContent>
      </Menu>
      <div className="agent-said">
        {!said && <p className="note">{note}</p>}
        <p role="status">{said?.text}</p>
      </div>
    </>
  );
}

/** On a page: the same prompts with the page inside, or the page alone. */
export function PageMenu({ lang, t, href }: { lang: Lang; t: Texts; href: string }) {
  const [said, say] = useSaid();
  const page = useRef<Promise<string>>(undefined);
  const load = () => (page.current ??= fetch(`${href}.md`).then((answer) => (answer.ok ? answer.text() : Promise.reject(answer.status))).catch((error) => {
    page.current = undefined;
    throw error;
  }));
  const act = async (value: string) => {
    if (value === 'view') return void window.open(`${href}.md`, '_blank', 'noreferrer');
    const agent = AGENTS.find(({ id }) => id === value);
    try {
      await copyText(load().then((markdown) => (agent ? agentPrompt(agent, lang, window.location.origin, { address: window.location.origin + href, markdown }) : markdown)));
      say(value, agent ? t.copied.replace('{name}', agent.name) : t.copiedPage);
    } catch {
      say('failed', t.failed);
    }
  };
  return (
    <div className="page-menu">
      <Menu onAction={(value) => void act(value)} onOpenChange={(open) => { if (open) load().catch(() => undefined); }}>
        <MenuTrigger>{said && said.id !== 'failed' ? <Check aria-hidden /> : <Bot aria-hidden />}{t.button}<ChevronDown aria-hidden /></MenuTrigger>
        <MenuContent align="end" className="min-w-60">
          <MenuGroup>
            <MenuGroupLabel>{t.prompts}</MenuGroupLabel>
            {AGENTS.map(({ id, name }) => <MenuItem key={id} value={id}><MenuItemIcon><AgentLogo id={id} /></MenuItemIcon>{name}</MenuItem>)}
          </MenuGroup>
          <MenuSeparator />
          <MenuItem value="copy"><MenuItemIcon><Copy /></MenuItemIcon>{t.copyPage}</MenuItem>
          <MenuItem value="view"><MenuItemIcon><ExternalLink /></MenuItemIcon>{t.viewPage}</MenuItem>
        </MenuContent>
      </Menu>
      <p role="status">{said?.text}</p>
    </div>
  );
}
