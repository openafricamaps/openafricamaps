import { useState } from 'react';
import { Badge, Button, Confirm, Failure, Field, Loading, Notice, Section, Switch, toast } from '../../components/ui';
import { admin, settingsError, type ServiceSettings as View, type SettingName } from '../../lib/admin';
import { number, plural } from '../../lib/format';
import { modeLabel } from '../../lib/labels';
import { oam } from '../../lib/oam';
import { go } from '../../lib/route';
import { loadService } from '../../lib/service';
import { useAsync } from '../../lib/useAsync';

const PROVIDERS: Record<string, string> = { protomaps: 'Protomaps (prêt en quelques minutes)', oam: 'OpenAfricaMaps (fabriqué ici, sans tiers)' };
const SCHEDULES: Record<string, string> = { manual: 'Jamais (à la main)', daily: 'Chaque jour', weekly: 'Chaque semaine', monthly: 'Chaque mois' };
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
      toast('Réglages enregistrés');
    } catch (failure) {
      setError(settingsError(failure));
    }
    setBusy(false);
  };
  const build = async () => {
    setBusy(true);
    try {
      await (building === 'carte' ? admin.buildTiles() : admin.rebuildRouting());
      toast('Travail mis en attente');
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
      <button type="button" className="link" onClick={() => change(name, null)}>Revenir à la valeur de départ : {shown(view.settings[name].initial)}</button>
    );

  return (
    <form className="settings" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <p className="hint">Ces choix passent avant ceux du fichier <code>.env</code> et s'appliquent sans redémarrer.</p>

      <Section title="Fond de carte">
        <Field label="Fournisseur" hint={basemap.data?.version ? `Carte affichée en ce moment : ${basemap.data.provider === 'oam' ? 'OpenAfricaMaps' : 'Protomaps'}.` : undefined}>
          <select value={value('OAM_BASEMAP_PROVIDER').toLowerCase()} onChange={(event) => change('OAM_BASEMAP_PROVIDER', event.target.value)}>
            {Object.entries(PROVIDERS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </Field>
        {origin('OAM_BASEMAP_PROVIDER', (id) => PROVIDERS[id] ?? id)}
        {wantsNewMap && !('OAM_BASEMAP_PROVIDER' in draft) && (
          <Notice tone="warn">Le nouveau fournisseur servira à la prochaine fabrication de la carte. <button type="button" className="link" onClick={() => setBuilding('carte')}>Refaire la carte maintenant</button></Notice>
        )}
        <Switch {...flag('OAM_TILES_AFTER_IMPORT', 'true', 'false')}>Refaire la carte après chaque mise à jour</Switch>
      </Section>

      <Section title="Mises à jour des données">
        <Field label="Fréquence" hint="Un pays peut avoir la sienne : onglet « Pays ».">
          <select value={byCron ? CRON : schedule} onChange={(event) => change('OAM_UPDATE_SCHEDULE', event.target.value === CRON ? FIRST_CRON : event.target.value)}>
            {Object.entries(SCHEDULES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            <option value={CRON}>Jour et heure précis</option>
          </select>
        </Field>
        {byCron && (
          <Field label="Moment, au format cron" hint="Minute, heure, jour du mois, mois, jour de la semaine. « 0 3 * * 1 » veut dire : chaque lundi à 3 h.">
            <input type="text" spellCheck={false} required value={schedule} onChange={(event) => change('OAM_UPDATE_SCHEDULE', event.target.value)} />
          </Field>
        )}
        {!byCron && schedule !== 'manual' && (
          <>
            <div className="columns">
              <Field label="Entre"><input type="time" required value={from} onChange={(event) => change('OAM_UPDATE_WINDOW', `${event.target.value}-${to}`)} /></Field>
              <Field label="Et"><input type="time" required value={to} onChange={(event) => change('OAM_UPDATE_WINDOW', `${from}-${event.target.value}`)} /></Field>
            </div>
            <p className="hint">Heures du serveur : {view.timezone}{view.timezone === 'UTC' && ', la même heure qu\'à Bamako'}.</p>
          </>
        )}
        {origin('OAM_UPDATE_SCHEDULE', (id) => SCHEDULES[id]?.toLowerCase() ?? id)}
        {origin('OAM_UPDATE_WINDOW')}
      </Section>

      <Section title="Moyens de transport">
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
              <Badge tone={answers ? 'good' : profiles.includes(profile) ? 'bad' : 'neutral'}>{answers ? 'Moteur prêt' : 'Pas de moteur'}</Badge>
            </li>
          ))}
        </ul>
        {silent.length > 0 && (
          <Notice tone="warn">
            {plural(silent.length, 'moyen de transport choisi', 'moyens de transport choisis')} sans moteur : {silent.map((engine) => modeLabel(engine.mode).toLowerCase()).join(', ')}. Les trajets échoueront ou seront calculés pour une voiture.
            Enregistrez, démarrez les moteurs sur le serveur avec <code>docker compose --profile full up -d</code>, puis <button type="button" className="link" onClick={() => setBuilding('routes')}>recalculez les routes</button>
          </Notice>
        )}
        <Switch {...flag('OAM_ROUTING_AFTER_IMPORT', 'true', 'false')}>Recalculer les routes après chaque mise à jour</Switch>
      </Section>

      <Section title="Durées des trajets">
        <Field label={eta === 1 ? 'Durées calculées, sans correction' : `Durées ${eta > 1 ? 'allongées' : 'raccourcies'} de ${Math.round(Math.abs(eta - 1) * 100)} %`} hint="Comparez avec vos vrais trajets, puis corrigez.">
          <input type="range" min={0.5} max={3} step={0.05} value={eta} onChange={(event) => change('OAM_ETA_FACTOR', String(Number(event.target.value)))} />
        </Field>
        <Switch {...flag('OAM_TRAFFIC_PROFILE', 'urban', 'off')}>Allonger les durées aux heures de pointe</Switch>
      </Section>

      <Section title="Protection">
        <Field label="Demandes par minute, pour chaque visiteur ou clé" hint={value('OAM_RATE_LIMIT_PER_MINUTE') === '0' ? "0 : aucune limite. À éviter sur un service ouvert sur internet." : "Une clé peut avoir sa propre limite. 0 enlève la limite."}>
          <input type="number" min={0} max={1_000_000} step={1} required value={value('OAM_RATE_LIMIT_PER_MINUTE')} onChange={(event) => change('OAM_RATE_LIMIT_PER_MINUTE', event.target.value)} />
        </Field>
        {origin('OAM_RATE_LIMIT_PER_MINUTE', (text) => number(Number(text)))}
      </Section>

      <p className="hint">Les mots de passe, les adresses et les ports restent dans <code>.env</code> : ils servent avant que le service ne démarre.</p>
      {error && <Failure text={error} />}
      {count > 0 && (
        <div className="save-bar">
          <Button onClick={() => { setDraft({}); setError(null); }} disabled={busy}>Annuler</Button>
          <Button look="main" type="submit" busy={busy && !building} className="grow">Enregistrer {plural(count, 'changement')}</Button>
        </div>
      )}
      {building && (
        <Confirm
          title={building === 'carte' ? 'Refaire le fond de carte ?' : 'Recalculer les routes ?'}
          text={building === 'carte' ? 'La carte est refabriquée pour tous les pays installés. Cela peut télécharger plusieurs centaines de Mo. La carte actuelle reste affichée pendant ce temps.' : 'Les moteurs sont refabriqués pour tous les pays. Pour le Mali, comptez quelques minutes et beaucoup de mémoire.'}
          action="Lancer" busy={busy} onConfirm={() => void build()} onClose={() => setBuilding(null)}
        />
      )}
    </form>
  );
}
