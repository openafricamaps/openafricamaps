import { useState } from 'react';
import { Badge, Button, Confirm, Failure, Field, Loading, Notice, Section, Switch, toast } from '../../components/ui';
import { admin, settingsError, type ServiceSettings as View, type SettingName } from '../../lib/admin';
import { number, plural } from '../../lib/format';
import { modeLabel } from '../../lib/labels';
import { oam } from '../../lib/oam';
import { go } from '../../lib/route';
import { loadService } from '../../lib/service';
import { useAsync } from '../../lib/useAsync';
import { tr } from '../../lib/i18n';

const PROVIDERS: Record<string, string> = { protomaps: tr('Protomaps (ready in a few minutes)', 'Protomaps (prêt en quelques minutes)'), oam: tr('OpenAfricaMaps (built here)', 'OpenAfricaMaps (fabriqué ici, sans tiers)') };
const SCHEDULES: Record<string, string> = { manual: tr('Never (by hand)', 'Jamais (à la main)'), daily: tr('Every day', 'Chaque jour'), weekly: tr('Every week', 'Chaque semaine'), monthly: tr('Every month', 'Chaque mois') };
const CRON = 'cron';
const FIRST_CRON = '0 3 * * 1';

type Draft = Partial<Record<SettingName, string | null>>;

/** The settings of the service that need no restart. */
export function ServiceSettings() {
  const loaded = useAsync(() => admin.settings(), []);
  const [saved, setSaved] = useState<View | null>(null);
  const view = saved ?? loaded.data;
  if (loaded.error) return <Failure text={loaded.error} retry={loaded.reload} />;
  return view ? <Form view={view} onSaved={setSaved} /> : <Loading />;
}

function Form({ view, onSaved }: { view: View; onSaved: (view: View) => void }) {
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [building, setBuilding] = useState<'carte' | 'routes' | null>(null);
  const basemap = useAsync(() => oam().mapMetadata().then(({ data }) => data.basemap), []);

  const value = (name: SettingName): string => {
    const typed = draft[name];
    return typed === undefined ? view.settings[name].value : (typed ?? view.settings[name].initial);
  };
  const change = (name: SettingName, next: string | null) =>
    setDraft((current) => {
      const { ...others } = current;
      delete others[name];
      return next === view.settings[name].value ? others : { ...others, [name]: next };
    });
  const flag = (name: SettingName, on: string, off: string) => ({
    checked: value(name) === on, onChange: (next: boolean) => change(name, next ? on : off),
  });
  const count = Object.keys(draft).length;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      onSaved({ ...view, ...(await admin.changeSettings({ settings: draft })) });
      setDraft({});
      await loadService();
      toast(tr('Settings saved', 'Réglages enregistrés'));
    } catch (failure) {
      setError(settingsError(failure));
    }
    setBusy(false);
  };
  const build = async () => {
    setBusy(true);
    try {
      await (building === 'carte' ? admin.buildTiles() : admin.rebuildRouting());
      toast(tr('Job queued', 'Travail mis en attente'));
      go('/admin/travaux');
    } catch (failure) {
      setError(settingsError(failure));
      setBuilding(null);
    }
    setBusy(false);
  };

  const schedule = value('OAM_UPDATE_SCHEDULE');
  const byCron = !(schedule in SCHEDULES);
  const [from = '', to = ''] = value('OAM_UPDATE_WINDOW').split('-').map((time) => time.trim().padStart(5, '0'));
  const profiles = value('OAM_PROFILES').split(',').map((name) => name.trim().toLowerCase());
  const silent = view.engines.filter((engine) => profiles.includes(engine.profile) && !engine.answers);
  const eta = Number(value('OAM_ETA_FACTOR'));
  const provider = view.settings.OAM_BASEMAP_PROVIDER.value.toLowerCase();
  const wantsNewMap = Boolean(basemap.data?.version && basemap.data.provider !== provider);
  const origin = (name: SettingName, shown: (text: string) => string = (text) => text) =>
    value(name) !== view.settings[name].initial && (
      <button type="button" className="link" onClick={() => change(name, null)}>{tr('Back to the first value:', 'Revenir à la valeur de départ :')} {shown(view.settings[name].initial)}</button>
    );

  return (
    <form className="settings" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <p className="hint">{tr('These choices come before those of the', 'Ces choix passent avant ceux du fichier')} <code>.env</code> {tr('file and apply without a restart.', 'et s\'appliquent sans redémarrer.')}</p>

      <Section title={tr('Base map', 'Fond de carte')}>
        <Field label={tr('Provider', 'Fournisseur')} hint={basemap.data?.version ? tr(`Map shown right now: ${basemap.data.provider === 'oam' ? 'OpenAfricaMaps' : 'Protomaps'}.`, `Carte affichée en ce moment : ${basemap.data.provider === 'oam' ? 'OpenAfricaMaps' : 'Protomaps'}.`) : undefined}>
          <select value={value('OAM_BASEMAP_PROVIDER').toLowerCase()} onChange={(event) => change('OAM_BASEMAP_PROVIDER', event.target.value)}>
            {Object.entries(PROVIDERS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </Field>
        {origin('OAM_BASEMAP_PROVIDER', (id) => PROVIDERS[id] ?? id)}
        {wantsNewMap && !('OAM_BASEMAP_PROVIDER' in draft) && (
          <Notice tone="warn">{tr('The new provider will be used the next time the map is built.', 'Le nouveau fournisseur servira à la prochaine fabrication de la carte.')} <button type="button" className="link" onClick={() => setBuilding('carte')}>{tr('Rebuild the map now', 'Refaire la carte maintenant')}</button></Notice>
        )}
        <Switch {...flag('OAM_TILES_AFTER_IMPORT', 'true', 'false')}>{tr('Rebuild the map after each update', 'Refaire la carte après chaque mise à jour')}</Switch>
      </Section>

      <Section title={tr('Data updates', 'Mises à jour des données')}>
        <Field label={tr('How often', 'Fréquence')} hint={tr('A country can have its own: “Countries” tab.', 'Un pays peut avoir la sienne : onglet « Pays ».')}>
          <select value={byCron ? CRON : schedule} onChange={(event) => change('OAM_UPDATE_SCHEDULE', event.target.value === CRON ? FIRST_CRON : event.target.value)}>
            {Object.entries(SCHEDULES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            <option value={CRON}>{tr('Exact day and time', 'Jour et heure précis')}</option>
          </select>
        </Field>
        {byCron && (
          <Field label={tr('Moment, in cron format', 'Moment, au format cron')} hint={tr('Minute, hour, day of the month, month, day of the week. “0 3 * * 1” means: every Monday at 3 a.m.', 'Minute, heure, jour du mois, mois, jour de la semaine. « 0 3 * * 1 » veut dire : chaque lundi à 3 h.')}>
            <input type="text" spellCheck={false} required value={schedule} onChange={(event) => change('OAM_UPDATE_SCHEDULE', event.target.value)} />
          </Field>
        )}
        {!byCron && schedule !== 'manual' && (
          <>
            <div className="columns">
              <Field label={tr('Between', 'Entre')}><input type="time" required value={from} onChange={(event) => change('OAM_UPDATE_WINDOW', `${event.target.value}-${to}`)} /></Field>
              <Field label={tr('And', 'Et')}><input type="time" required value={to} onChange={(event) => change('OAM_UPDATE_WINDOW', `${from}-${event.target.value}`)} /></Field>
            </div>
            <p className="hint">{tr('Time of the server:', 'Heures du serveur :')} {view.timezone}{view.timezone === 'UTC' && tr(', the same time as in Bamako', ', la même heure qu\'à Bamako')}.</p>
          </>
        )}
        {origin('OAM_UPDATE_SCHEDULE', (id) => SCHEDULES[id]?.toLowerCase() ?? id)}
        {origin('OAM_UPDATE_WINDOW')}
      </Section>

      <Section title={tr('Means of transport', 'Moyens de transport')}>
        <ul className="switches">
          {view.engines.map(({ mode, profile, answers }) => (
            <li key={profile} className="row">
              <div className="grow">
                <Switch
                  checked={profiles.includes(profile)} disabled={profile === 'car'}
                  onChange={(on) => change('OAM_PROFILES', view.engines.map((engine) => engine.profile).filter((name) => (name === profile ? on : profiles.includes(name))).join(','))}
                >
                  {modeLabel(mode)}
                </Switch>
              </div>
              <Badge tone={answers ? 'good' : profiles.includes(profile) ? 'bad' : 'neutral'}>{answers ? tr('Engine ready', 'Moteur prêt') : tr('No engine', 'Pas de moteur')}</Badge>
            </li>
          ))}
        </ul>
        {silent.length > 0 && (
          <Notice tone="warn">
            {plural(silent.length, tr('means of transport chosen', 'moyen de transport choisi'), tr('means of transport chosen', 'moyens de transport choisis'))} {tr('without an engine: ', 'sans moteur : ')}{silent.map((engine) => modeLabel(engine.mode).toLowerCase()).join(', ')}{tr('. The routes will fail or will be computed for a car. Save, start the engines on the server with', '. Les trajets échoueront ou seront calculés pour une voiture. Enregistrez, démarrez les moteurs sur le serveur avec')} <code>docker compose --profile full up -d</code>{tr(', then', ', puis')} <button type="button" className="link" onClick={() => setBuilding('routes')}>{tr('compute the routes again', 'recalculez les routes')}</button>
          </Notice>
        )}
        <Switch {...flag('OAM_ROUTING_AFTER_IMPORT', 'true', 'false')}>{tr('Compute the routes again after each update', 'Recalculer les routes après chaque mise à jour')}</Switch>
      </Section>

      <Section title={tr('Travel times', 'Durées des trajets')}>
        <Field label={eta === 1 ? tr('Computed times, without correction', 'Durées calculées, sans correction') : tr(`Times ${eta > 1 ? 'lengthened' : 'shortened'} by ${Math.round(Math.abs(eta - 1) * 100)}%`, `Durées ${eta > 1 ? 'allongées' : 'raccourcies'} de ${Math.round(Math.abs(eta - 1) * 100)} %`)} hint={tr('Compare with your real journeys, then correct.', 'Comparez avec vos vrais trajets, puis corrigez.')}>
          <input type="range" min={0.5} max={3} step={0.05} value={eta} onChange={(event) => change('OAM_ETA_FACTOR', String(Number(event.target.value)))} />
        </Field>
        <Switch {...flag('OAM_TRAFFIC_PROFILE', 'urban', 'off')}>{tr('Lengthen the times at rush hour', 'Allonger les durées aux heures de pointe')}</Switch>
      </Section>

      <Section title="Protection">
        <Field label={tr('Requests per minute, for each visitor or key', 'Demandes par minute, pour chaque visiteur ou clé')} hint={value('OAM_RATE_LIMIT_PER_MINUTE') === '0' ? tr('0: no limit. To be avoided on a service open to the internet.', '0 : aucune limite. À éviter sur un service ouvert sur internet.') : tr('A key can have its own limit. 0 removes the limit.', 'Une clé peut avoir sa propre limite. 0 enlève la limite.')}>
          <input type="number" min={0} max={1_000_000} step={1} required value={value('OAM_RATE_LIMIT_PER_MINUTE')} onChange={(event) => change('OAM_RATE_LIMIT_PER_MINUTE', event.target.value)} />
        </Field>
        {origin('OAM_RATE_LIMIT_PER_MINUTE', (text) => number(Number(text)))}
      </Section>

      <p className="hint">{tr('The passwords, the addresses and the ports stay in', 'Les mots de passe, les adresses et les ports restent dans')} <code>.env</code>{tr(': they are used before the service starts.', ' : ils servent avant que le service ne démarre.')}</p>
      {error && <Failure text={error} />}
      {count > 0 && (
        <div className="save-bar">
          <Button onClick={() => { setDraft({}); setError(null); }} disabled={busy}>{tr('Cancel', 'Annuler')}</Button>
          <Button look="main" type="submit" busy={busy && !building} className="grow">{tr('Save', 'Enregistrer')} {plural(count, tr('change', 'changement'))}</Button>
        </div>
      )}
      {building && (
        <Confirm
          title={building === 'carte' ? tr('Rebuild the base map?', 'Refaire le fond de carte ?') : tr('Compute the routes again?', 'Recalculer les routes ?')}
          text={building === 'carte' ? tr('The map is rebuilt for every installed country. This may download several hundred MB. The current map stays on screen meanwhile.', 'La carte est refabriquée pour tous les pays installés. Cela peut télécharger plusieurs centaines de Mo. La carte actuelle reste affichée pendant ce temps.') : tr('The engines are rebuilt for every country. For Mali, allow a few minutes and a lot of memory.', 'Les moteurs sont refabriqués pour tous les pays. Pour le Mali, comptez quelques minutes et beaucoup de mémoire.')}
          action={tr('Start', 'Lancer')} busy={busy} onConfirm={() => void build()} onClose={() => setBuilding(null)}
        />
      )}
    </form>
  );
}
