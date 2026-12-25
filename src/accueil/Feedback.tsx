'use client';

import { type FormEvent, useRef, useState } from 'react';
import { JOBS } from './facts';
import { POINT } from './Logo';
import { gsap, MOVES, useGSAP } from './motion';
import { Reveal } from './Reveal';
import type { HomeTexts } from './texts';

type State = 'writing' | 'sending' | 'sent' | 'failed' | 'busy';

export function Feedback({ t, jobs, countries }: { t: HomeTexts['feedback']; jobs: HomeTexts['jobs']['list']; countries: { code: string; name: string }[] }) {
  const [state, setState] = useState<State>('writing');

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setState('sending');
    try {
      const { ok, status } = await fetch('/avis', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(fields) });
      setState(ok ? 'sent' : status === 429 ? 'busy' : 'failed');
    } catch {
      setState('failed');
    }
  };

  return (
    <section id="feedback" className="section feedback" data-tone="ivory">
      <Reveal className="feedback-text">
        <h2 data-in>{t.title}</h2>
        <p data-in>{t.text}</p>
      </Reveal>
      {state === 'sent' ? <Thanks t={t} again={() => setState('writing')} /> : (
        <form onSubmit={send}>
          <label className="field">
            <span>{t.message}</span>
            <textarea name="message" required maxLength={2000} rows={5} placeholder={t.example} />
          </label>
          <div className="pair">
            <label className="field">
              <span>{t.job} <em>{t.optional}</em></span>
              <select name="job" defaultValue="">
                <option value="">{t.choose}</option>
                {jobs.map(([title, sector], i) => <option key={title} value={JOBS[i]}>{title}{t.colon}{sector.toLowerCase()}</option>)}
              </select>
            </label>
            <label className="field">
              <span>{t.country} <em>{t.optional}</em></span>
              <select name="country" defaultValue="">
                <option value="">{t.choose}</option>
                {countries.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
              </select>
            </label>
          </div>
          <label className="field">
            <span>{t.contact} <em>{t.optional}</em></span>
            <input name="contact" maxLength={120} autoComplete="email" aria-describedby="contact-use" />
            <small id="contact-use">{t.contactUse}</small>
          </label>
          <label className="trap" aria-hidden>{t.website}<input name="website" tabIndex={-1} autoComplete="off" /></label>
          <div className="actions">
            <button type="submit" className="button" disabled={state === 'sending'}>{state === 'sending' ? t.sending : t.send}</button>
            <p role="alert">
              {state === 'failed' && t.failed}
              {state === 'busy' && t.busy}
            </p>
          </div>
        </form>
      )}
    </section>
  );
}

/** The logo closes around the point: the message has arrived. */
function Thanks({ t, again }: { t: HomeTexts['feedback']; again: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      root.current!.focus({ preventScroll: true });
      gsap.matchMedia().add(MOVES, () => {
        gsap.timeline()
          .from('.thanks-point', { y: -3, autoAlpha: 0, duration: 0.45, ease: 'power3.in' })
          .from('.thanks-outline', { drawSVG: '0%', duration: 0.9, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' })
          .from('.thanks-text > *', { y: 20, autoAlpha: 0, duration: 0.5, stagger: 0.08, ease: 'power3.out' }, 0.6);
      });
    },
    { scope: root },
  );
  return (
    <div ref={root} className="thanks" tabIndex={-1} role="status">
      <svg viewBox="0.6 0.5 7 7" aria-hidden>
        <path className="thanks-outline" d="M5.75 2.425 6.75 3.5 5.85 6.6 1.95 6.18 1.45 2.75 4.75 1.35Z" fill="none" stroke="currentColor" strokeWidth="0.86" strokeLinejoin="round" />
        <path className="thanks-point" d={POINT} fill="#C4502A" />
      </svg>
      <div className="thanks-text">
        <h3>{t.thanks}</h3>
        <p>{t.thanksText}</p>
        <button type="button" onClick={again}>{t.again}</button>
      </div>
    </div>
  );
}
