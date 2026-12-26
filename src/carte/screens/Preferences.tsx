import { useState } from 'react';
import { Button, Field, Page, Section, Switch, Tabs, toast } from '../components/ui';
import { countryName } from '../lib/format';
import { EVERY_COUNTRY, oam, settings, SERVICE_URL, type Settings } from '../lib/oam';
import { useAsync } from '../lib/useAsync';
import { LANG, pageIn, tr } from '../lib/i18n';
import { LANG_NAMES, LANGS } from '@/langue';

export function Preferences() {
  const current = settings.use();
  const [key, setKey] = useState(current.apiKey);
  const change = (next: Partial<Settings>) => settings.set((all) => ({ ...all, ...next }));
  const countries = useAsync(() => oam().countries().then(({ data }) => data), [current.apiKey]);
  return (
    <Page title={tr('Settings', 'Réglages')}>
      <Section title={tr('Display', 'Affichage')}>
        <div className="tabs" role="group" aria-label={tr('Language', 'Langue')}>
          {LANGS.map((id) => <a key={id} href={`${pageIn(id)}#/reglages`} lang={id} hrefLang={id} aria-current={id === LANG ? 'true' : undefined}>{LANG_NAMES[id]}</a>)}
        </div>
        <Tabs<Settings['theme']> label={tr('Theme', 'Thème')} value={current.theme} onChange={(theme) => change({ theme })} options={[{ id: 'auto', label: tr('Automatic', 'Automatique') }, { id: 'light', label: tr('Light', 'Clair') }, { id: 'dark', label: tr('Dark', 'Sombre') }]} />
        <Field label={tr('Language of the map and of the voice', 'Langue de la carte et de la voix')}>
          <select value={current.dataLang} onChange={(event) => change({ dataLang: event.target.value as Settings['dataLang'] })}>
            <option value="auto">{tr('Same as the application', 'Celle de l\'application')}</option>
            <option value="fr">{tr('French', 'Français')}</option><option value="en">{tr('English', 'Anglais')}</option><option value="pt">{tr('Portuguese', 'Portugais')}</option>
            <option value="ar">{tr('Arabic', 'Arabe')}</option><option value="sw">Swahili</option>
          </select>
        </Field>
        <Switch checked={current.voice} onChange={(voice) => change({ voice })}>{tr('Voice during navigation', 'Voix pendant la navigation')}</Switch>
      </Section>
      <Section title={tr('Search', 'Recherche')}>
        <Field label={tr('Country', 'Pays')}>
          <select value={current.country} onChange={(event) => change({ country: event.target.value })}>
            <option value="">{tr('Default country of the service', 'Pays par défaut du service')}</option>
            <option value={EVERY_COUNTRY}>{tr('All the installed countries', 'Tous les pays installés')}</option>
            {countries.data?.map((country) => <option key={country.code} value={country.code}>{countryName(country.code)}</option>)}
          </select>
        </Field>
      </Section>
      <Section title={tr('Access', 'Accès')}>
        <form className="stack" onSubmit={(event) => { event.preventDefault(); change({ apiKey: key.trim() }); toast(tr('Setting saved', 'Réglage enregistré')); }}>
          <Field label={tr('Access key', 'Clé d\'accès')} hint={tr('Useful only if the service asks for one. Put a public key (oam_pk_…), never a secret key.', 'Utile seulement si le service en demande une. Mettez une clé publique (oam_pk_…), jamais une clé secrète.')}>
            <input type="text" value={key} autoComplete="off" spellCheck={false} onChange={(event) => setKey(event.target.value)} />
          </Field>
          <Button type="submit">{tr('Save', 'Enregistrer')}</Button>
        </form>
        <p className="hint">{tr('Service:', 'Service :')} {SERVICE_URL}{tr('. This address is changed in the', '. Cette adresse se change dans le fichier')} <code>.env</code> {tr('file of the application.', 'de l\'application.')}</p>
      </Section>
    </Page>
  );
}
