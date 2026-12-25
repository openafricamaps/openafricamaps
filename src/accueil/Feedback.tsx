'use client';

import { type FormEvent, useRef, useState } from 'react';
import { JOBS } from './facts';
import { POINT } from './Logo';
import { gsap, MOVES, useGSAP } from './motion';
import { Reveal } from './Reveal';

type State = 'writing' | 'sending' | 'sent' | 'failed' | 'busy';

export function Feedback({ countries }: { countries: { code: string; name: string }[] }) {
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
    <section id="avis" className="section feedback" data-tone="ivory">
      <Reveal className="feedback-text">
        <h2 data-in>Dites-nous ce qu’il vous manque.</h2>
        <p data-in>La plateforme se construit maintenant. Une idée, un défaut, une adresse mal placée, un pays à ouvrir : votre avis décide de la suite.</p>
      </Reveal>
      {state === 'sent' ? <Thanks again={() => setState('writing')} /> : (
        <form onSubmit={send}>
          <label className="field">
            <span>Votre avis</span>
            <textarea name="message" required maxLength={2000} rows={5} placeholder="Par exemple : dans mon quartier, il manque…" />
          </label>
          <div className="pair">
            <label className="field">
              <span>Vous voulez surtout <em>(facultatif)</em></span>
              <select name="job" defaultValue="">
                <option value="">Choisir</option>
                {JOBS.map(({ title, sector }) => <option key={title} value={title}>{title} : {sector.toLowerCase()}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Pays à ouvrir ensuite <em>(facultatif)</em></span>
              <select name="country" defaultValue="">
                <option value="">Choisir</option>
                {countries.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
              </select>
            </label>
          </div>
          <label className="field">
            <span>E-mail ou téléphone <em>(facultatif)</em></span>
            <input name="contact" maxLength={120} autoComplete="email" aria-describedby="contact-use" />
            <small id="contact-use">Il sert seulement à vous répondre.</small>
          </label>
          <label className="trap" aria-hidden>Site web<input name="website" tabIndex={-1} autoComplete="off" /></label>
          <div className="actions">
            <button type="submit" className="button" disabled={state === 'sending'}>{state === 'sending' ? 'Envoi…' : 'Envoyer mon avis'}</button>
            <p role="alert">
              {state === 'failed' && 'L’envoi n’a pas marché. Votre texte est toujours là : réessayez.'}
              {state === 'busy' && 'Beaucoup d’avis arrivent en même temps. Réessayez dans une minute.'}
            </p>
          </div>
        </form>
      )}
    </section>
  );
}

/** The logo closes around the point: the message has arrived. */
function Thanks({ again }: { again: () => void }) {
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
        <h3>Bien arrivé. Merci !</h3>
        <p>Si vous avez laissé un contact, nous pourrons vous répondre.</p>
        <button type="button" onClick={again}>Donner un autre avis</button>
      </div>
    </div>
  );
}
