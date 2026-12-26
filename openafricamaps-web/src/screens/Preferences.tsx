import { useState } from 'react';
import { Button, Field, Page, Section, Switch, Tabs, toast } from '../components/ui';
import { countryName } from '../lib/format';
import { EVERY_COUNTRY, oam, settings, SERVICE_URL, type DataLanguage, type Settings } from '../lib/oam';
import { useAsync } from '../lib/useAsync';

export function Preferences() {
  const current = settings.use();
  const [key, setKey] = useState(current.apiKey);
  const change = (next: Partial<Settings>) => settings.set((all) => ({ ...all, ...next }));
  const countries = useAsync(() => oam().countries().then(({ data }) => data), [current.apiKey]);
  return (
    <Page title="Réglages">
      <Section title="Affichage">
        <Tabs<Settings['theme']> label="Thème" value={current.theme} onChange={(theme) => change({ theme })} options={[{ id: 'auto', label: 'Automatique' }, { id: 'light', label: 'Clair' }, { id: 'dark', label: 'Sombre' }]} />
        <Field label="Langue de la carte et de la voix">
          <select value={current.lang} onChange={(event) => change({ lang: event.target.value as DataLanguage })}>
            <option value="fr">Français</option><option value="en">Anglais</option><option value="pt">Portugais</option>
            <option value="ar">Arabe</option><option value="sw">Swahili</option>
          </select>
        </Field>
        <Switch checked={current.voice} onChange={(voice) => change({ voice })}>Voix pendant la navigation</Switch>
      </Section>
      <Section title="Recherche">
        <Field label="Pays">
          <select value={current.country} onChange={(event) => change({ country: event.target.value })}>
            <option value="">Pays par défaut du service</option>
            <option value={EVERY_COUNTRY}>Tous les pays installés</option>
            {countries.data?.map((country) => <option key={country.code} value={country.code}>{countryName(country.code)}</option>)}
          </select>
        </Field>
      </Section>
      <Section title="Accès">
        <form className="stack" onSubmit={(event) => { event.preventDefault(); change({ apiKey: key.trim() }); toast('Réglage enregistré'); }}>
          <Field label="Clé d'accès" hint="Utile seulement si le service en demande une. Mettez une clé publique (oam_pk_…), jamais une clé secrète.">
            <input type="text" value={key} autoComplete="off" spellCheck={false} onChange={(event) => setKey(event.target.value)} />
          </Field>
          <Button type="submit">Enregistrer</Button>
        </form>
        <p className="hint">Service : {SERVICE_URL}. Cette adresse se change dans le fichier <code>.env</code> de l'application.</p>
      </Section>
    </Page>
  );
}
