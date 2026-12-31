import { ExternalLink, Plus, RotateCcw, X } from 'lucide-react';
import { createContext, useContext, useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/keyframery/button';
import { Checkbox } from '@/components/keyframery/checkbox';
import { Input } from '@/components/keyframery/input';
import { Switch } from '@/components/keyframery/switch';
import { Tabs, TabsList, TabsPanel, TabsPanels, TabsTab } from '@/components/keyframery/tabs';
import { Choice, Confirm, done, Failure, Go, Loading, Notice, Page, Panel, Status, SubmitButton, type Question } from '@/components/ui';
import { api, type ServiceSettings } from '@/lib/api';
import { dateTime, duration, number, percent, plural } from '@/lib/format';
import { errorText } from '@/lib/http';
import { tr } from '@/lib/i18n';
import { modeLabel, PROVIDERS, SCHEDULES } from '@/lib/labels';
import { go, useRoute } from '@/lib/route';
import { LANGUAGES, listOf, problemOf, rangesOf, textOfRanges, WEEK_DAYS } from '@/lib/settings';
import { useAsync } from '@/lib/use-async';
import { cn } from '@/lib/utils';
import { REBUILD_MAP, REBUILD_ROUTES } from './Jobs';

const CRON = 'cron';
const FIRST_CRON = '0 3 * * 1';
const NEW_RANGE: [string, string] = ['12:00', '14:00'];

/** `null`: back to the value of `.env`. */
type Draft = Record<string, string | null>;
interface Form {
  view: ServiceSettings;
  value: (name: string) => string;
  change: (name: string, value: string | null) => void;
  /** Set aside, not saved yet. */
  touched: (name: string) => boolean;
  ask: (question: Question) => void;
}
const FormContext = createContext<Form | null>(null);
const useForm = () => useContext(FormContext)!;

const TABS: Record<string, { label: string; panel: () => ReactNode }> = {
  map: { label: tr('Map and data', 'Carte et données'), panel: () => <MapSettings /> },
  routes: { label: tr('Routes', 'Trajets'), panel: () => <RouteSettings /> },
  search: { label: tr('Search and texts', 'Recherche et textes'), panel: () => <SearchSettings /> },
  limits: { label: tr('Limits', 'Limites'), panel: () => <LimitSettings /> },
  operator: { label: tr('Operator', 'Exploitant'), panel: () => <OperatorSettings /> },
};

export function SettingsScreen() {
  const loaded = useAsync(() => api.settings(), []);
  const [saved, setSaved] = useState<ServiceSettings | null>(null);
  const view = saved ?? loaded.data;
  return (
    <Page
      title={tr('Settings', 'Réglages')}
      text={
        <>
          {tr('Your choices here come before those of the', 'Vos choix ici passent avant ceux du fichier')} <code className="font-mono text-[13px]">.env</code>{' '}
          {tr('file and apply without a restart. Passwords, addresses and ports stay in that file.', "et s'appliquent sans redémarrer. Les mots de passe, les adresses et les ports restent dans ce fichier.")}
        </>
      }
    >
      {loaded.error && <Failure text={loaded.error} retry={loaded.reload} />}
      {!view && loaded.loading && <Panel><Loading lines={5} /></Panel>}
      {view && <SettingsForm view={view} onSaved={setSaved} />}
    </Page>
  );
}

function SettingsForm({ view, onSaved }: { view: ServiceSettings; onSaved: (view: ServiceSettings) => void }) {
  const [, asked = ''] = useRoute();
  const tab = asked in TABS ? asked : 'map';
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);

  const value = (name: string) => (name in draft ? (draft[name] ?? view.settings[name].initial) : view.settings[name].value);
  const change = (name: string, next: string | null) =>
    setDraft(({ [name]: _, ...others }) => (next === view.settings[name].value ? others : { ...others, [name]: next }));
  const names = Object.keys(draft);
  const wrong = names.filter((name) => draft[name] !== null && problemOf(name, view.settings[name], value(name)));

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      // The service takes no empty value: clearing a text goes back to `.env`.
      const settings = Object.fromEntries(names.map((name) => [name, draft[name]?.trim() || null]));
      onSaved({ ...view, ...(await api.changeSettings({ settings })) });
      setDraft({});
      done(tr('Settings saved', 'Réglages enregistrés'));
    } catch (failure) {
      setError(errorText(failure));
    }
    setBusy(false);
  };

  return (
    <FormContext value={{ view, value, change, touched: (name) => name in draft, ask: setQuestion }}>
      {/* Without its button, the Enter key would load the page again. */}
      <form noValidate onSubmit={(event) => event.preventDefault()}>
        <Tabs value={tab} onValueChange={(next) => next && go(`settings/${next}`)}>
          <div className="-mx-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            <TabsList aria-label={tr('Groups of settings', 'Groupes de réglages')}>
              {Object.entries(TABS).map(([id, { label }]) => (
                <TabsTab key={id} value={id}>
                  {label}
                </TabsTab>
              ))}
            </TabsList>
          </div>
          <TabsPanels className="mt-4">
            {Object.entries(TABS).map(([id, { panel }]) => (
              <TabsPanel key={id} value={id}>
                <div className="grid grid-cols-1 gap-6 p-px">{panel()}</div>
              </TabsPanel>
            ))}
          </TabsPanels>
        </Tabs>
        {error && <div className="mt-6"><Failure text={tr(`Nothing has changed. ${error}`, `Rien n'a changé. ${error}`)} /></div>}
        {names.length > 0 && (
          <div className="sticky bottom-4 z-10 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-popover px-4 py-3 shadow-[0_0_0_1px_var(--border),0_12px_32px_-12px_rgb(0_0_0/0.28)]">
            <p className="text-[13px] font-medium" role="status">
              {wrong.length > 0
                ? plural(wrong.length, tr('value to correct', 'valeur à corriger'), tr('values to correct', 'valeurs à corriger'))
                : plural(names.length, tr('change not saved', 'changement non enregistré'), tr('changes not saved', 'changements non enregistrés'))}
            </p>
            <div className="flex gap-2">
              <Button disabled={busy} onClick={() => { setDraft({}); setError(null); }}>
                {tr('Cancel', 'Annuler')}
              </Button>
              <SubmitButton onSend={save} disabled={wrong.length > 0}>{tr('Save', 'Enregistrer')}</SubmitButton>
            </div>
          </div>
        )}
      </form>
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </FormContext>
  );
}

const Group = ({ title, text, children }: { title: string; text?: ReactNode; children: ReactNode }) => (
  <Panel title={title} text={text} flush>
    <div className="divide-y divide-border border-t border-border">{children}</div>
  </Panel>
);

interface Control {
  id: string;
  'aria-describedby': string;
  'aria-invalid'?: true;
}
/** One setting: what it does on the left, its control on the right. */
function Setting({ name, label, hint, show = (text) => text, wide, children }: { name: string; label: string; hint?: ReactNode; show?: (value: string) => string; wide?: boolean; children: (control: Control) => ReactNode }) {
  const { view, value, change, touched } = useForm();
  const id = useId();
  const setting = view.settings[name];
  const problem = problemOf(name, setting, value(name));
  const changed = value(name) !== setting.initial;
  return (
    <div className={cn('grid gap-x-8 gap-y-3 px-5 py-4', !wide && '@[620px]:grid-cols-[minmax(0,1fr)_260px] @[620px]:items-start')}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={id} className="text-[14px] leading-5 font-medium">{label}</label>
          {touched(name) ? <Status tone="active">{tr('Not saved', 'Non enregistré')}</Status> : setting.source === 'admin' && <Status>{tr('Changed here', 'Modifié ici')}</Status>}
        </div>
        <div id={`${id}-hint`} className="mt-0.5 text-[13px] leading-5 text-muted-foreground">
          {hint && <p>{hint}</p>}
          <code className="font-mono text-[11.5px]">{name}</code>
        </div>
      </div>
      <div className="grid min-w-0 content-start justify-items-stretch gap-1.5">
        {children({ id, 'aria-describedby': `${id}-hint`, ...(problem ? { 'aria-invalid': true } : {}) })}
        {problem && <p role="alert" className="text-[12.5px] leading-[1.45] text-destructive">{problem}</p>}
        {changed && (
          <button
            type="button"
            onClick={() => change(name, null)}
            className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-[6px] text-left text-[12.5px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RotateCcw className="size-3.5 shrink-0" />
            {tr('Back to:', 'Revenir à :')} {setting.initial ? show(setting.initial) : tr('empty', 'vide')}
          </button>
        )}
      </div>
    </div>
  );
}

function NumberSetting({ unit, show, ...props }: { name: string; label: string; hint?: ReactNode; unit?: string; show?: (value: string) => string }) {
  const { view, value, change } = useForm();
  const { rule } = view.settings[props.name];
  const readable = show ?? ((text: string) => number(Number(text)));
  if (rule.type !== 'number') return null;
  const range = tr(`From ${number(rule.min)} to ${number(rule.max)}.`, `De ${number(rule.min)} à ${number(rule.max)}.`);
  return (
    <Setting {...props} hint={props.hint ?? range} show={readable}>
      {(control) => (
        <div className="flex items-center gap-2.5">
          <Input {...control} type="number" inputMode="decimal" min={rule.min} max={rule.max} step={rule.decimals ? 0.05 : 1} value={value(props.name)} onChange={(event) => change(props.name, event.target.value)} className="tabular-nums" />
          {unit && <span className="shrink-0 text-[13px] text-muted-foreground">{unit}</span>}
        </div>
      )}
    </Setting>
  );
}

const ON_OFF = (value: string) => (value === 'true' || value === 'urban' ? tr('on', 'en marche') : tr('off', 'éteint'));
function SwitchSetting({ on = 'true', off = 'false', ...props }: { name: string; label: string; hint?: ReactNode; on?: string; off?: string }) {
  const { value, change } = useForm();
  return (
    <Setting {...props} show={ON_OFF}>
      {(control) => (
        <Switch {...control} checked={value(props.name) === on} onCheckedChange={(next) => change(props.name, next ? on : off)} className="@[620px]:justify-self-end" />
      )}
    </Setting>
  );
}

const NoticeRow = ({ children }: { children: ReactNode }) => <div className="px-5 py-4">{children}</div>;

function MapSettings() {
  const { view, value, change, touched, ask } = useForm();
  const provider = value('OAM_BASEMAP_PROVIDER').toLowerCase();
  const live = view.basemap;
  const schedule = value('OAM_UPDATE_SCHEDULE');
  const byCron = !(schedule in SCHEDULES);
  const [[from, to]] = rangesOf(value('OAM_UPDATE_WINDOW'));
  return (
    <>
      <Group title={tr('Base map', 'Fond de carte')}>
        <Setting
          name="OAM_BASEMAP_PROVIDER"
          label={tr('Provider', 'Fournisseur')}
          show={(id) => PROVIDERS[id] ?? id}
          hint={live && tr(
            `Map in service: ${PROVIDERS[live.provider] ?? live.provider}${live.builtAt ? `, of ${dateTime(live.builtAt)}` : ''}.`,
            `Carte en service : ${PROVIDERS[live.provider] ?? live.provider}${live.builtAt ? `, du ${dateTime(live.builtAt)}` : ''}.`,
          )}
        >
          {(control) => <Choice {...control} wrapperClassName="w-full" value={provider} options={PROVIDERS} onChange={(next) => change('OAM_BASEMAP_PROVIDER', next)} />}
        </Setting>
        {live && live.provider !== provider && !touched('OAM_BASEMAP_PROVIDER') && (
          <NoticeRow>
            {view.basemapBuilding ? (
              <Notice>
                {tr('The chosen map is being built. The former one stays on screen until then: ', "La carte choisie est en fabrication. L'ancienne reste affichée jusque-là : ")}
                <Go to="jobs">{tr('see Jobs', 'voir Travaux')}</Go>.
              </Notice>
            ) : (
              <Notice tone="warn" action={<Button size="sm" onClick={() => ask(REBUILD_MAP)}>{tr('Build the map', 'Fabriquer la carte')}</Button>}>
                {tr('The chosen map is not built yet: the former one stays on screen.', "La carte choisie n'est pas encore fabriquée : l'ancienne reste affichée.")}
              </Notice>
            )}
          </NoticeRow>
        )}
        <SwitchSetting name="OAM_TILES_AFTER_IMPORT" label={tr('Rebuild the map after each update', 'Refaire la carte après chaque mise à jour')} hint={tr('Off, the map keeps its date until you rebuild it by hand.', "Éteint, la carte garde sa date jusqu'à ce que vous la refassiez à la main.")} />
      </Group>
      <Group title={tr('Data updates', 'Mises à jour des données')}>
        <Setting
          name="OAM_UPDATE_SCHEDULE"
          label={tr('How often', 'Fréquence')}
          show={(id) => SCHEDULES[id] ?? id}
          hint={
            byCron
              ? tr('Minute, hour, day of the month, month, day of the week. “0 3 * * 1” means every Monday at 3 a.m.', 'Minute, heure, jour du mois, mois, jour de la semaine. « 0 3 * * 1 » veut dire chaque lundi à 3 h.')
              : <>{tr('A country can have its own:', 'Un pays peut avoir la sienne :')} <Go to="countries">{tr('Countries', 'Pays')}</Go></>
          }
        >
          {(control) => (
            <>
              <Choice {...control} wrapperClassName="w-full" value={byCron ? CRON : schedule} options={{ ...SCHEDULES, [CRON]: tr('Exact day and time', 'Jour et heure précis') }} onChange={(next) => change('OAM_UPDATE_SCHEDULE', next === CRON ? FIRST_CRON : next)} />
              {byCron && <Input aria-label={tr('Moment, in cron format', 'Moment, au format cron')} spellCheck={false} className="font-mono" value={schedule} onChange={(event) => change('OAM_UPDATE_SCHEDULE', event.target.value)} />}
            </>
          )}
        </Setting>
        {!byCron && schedule !== 'manual' && (
          <Setting name="OAM_UPDATE_WINDOW" label={tr('Allowed hours', 'Heures permises')} hint={tr(`Hours of the server (${view.timezone}). Choose the ones when it is used the least.`, `Heures du serveur (${view.timezone}). Choisissez celles où il sert le moins.`)}>
            {(control) => <TimeRange control={control} from={from} to={to} onChange={(range) => change('OAM_UPDATE_WINDOW', textOfRanges([range]))} />}
          </Setting>
        )}
      </Group>
    </>
  );
}

const TimeRange = ({ control, from, to, onChange }: { control?: Control; from: string; to: string; onChange: (range: [string, string]) => void }) => (
  <div className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-muted-foreground">
    <Input {...control} type="time" aria-label={tr('From', 'De')} value={from} onChange={(event) => onChange([event.target.value, to])} />
    {tr('to', 'à')}
    <Input type="time" aria-label={tr('To', 'À')} value={to} onChange={(event) => onChange([from, event.target.value])} />
  </div>
);

/** `1.35` is read as "35% longer". */
function factorText(text: string): string {
  const gap = Math.round((Number(text) - 1) * 100);
  if (!Number.isFinite(gap) || gap === 0) return tr('no correction', 'sans correction');
  return gap > 0 ? tr(`${percent(gap)} longer`, `${percent(gap)} plus long`) : tr(`${percent(-gap)} shorter`, `${percent(-gap)} plus court`);
}

function RouteSettings() {
  const { view, value, change, ask } = useForm();
  const profiles = listOf(value('OAM_PROFILES'));
  const silent = view.engines.filter((engine) => profiles.includes(engine.profile) && !engine.answers);
  const ranges = rangesOf(value('OAM_RUSH_HOURS'));
  const days = listOf(value('OAM_RUSH_DAYS'));
  const setRanges = (next: Array<[string, string]>) => change('OAM_RUSH_HOURS', textOfRanges(next));
  return (
    <>
      <Group title={tr('Means of transport', 'Moyens de transport')}>
        <Setting name="OAM_PROFILES" show={(text) => view.engines.filter((engine) => listOf(text).includes(engine.profile)).map((engine) => modeLabel(engine.mode)).join(', ')} label={tr('Offered to the applications', 'Proposés aux applications')} hint={tr('Each one needs its own engine on the server. The car cannot be removed: it also answers for the others when they have no engine.', "Chacun demande son propre moteur sur le serveur. La voiture ne peut pas être retirée : elle répond aussi pour les autres quand ils n'ont pas de moteur.")}>
          {(control) => (
            <ul id={control.id} className="grid gap-3">
              {view.engines.map(({ mode, profile, answers }) => (
                <li key={profile} className="flex items-center justify-between gap-3">
                  <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px]">
                    <Checkbox
                      checked={profiles.includes(profile)}
                      disabled={profile === 'car'}
                      onCheckedChange={(on) => change('OAM_PROFILES', view.engines.map((engine) => engine.profile).filter((name) => (name === profile ? on : profiles.includes(name))).join(','))}
                    />
                    {modeLabel(mode)}
                  </label>
                  <Status tone={answers ? 'good' : profiles.includes(profile) ? 'bad' : 'neutral'}>{answers ? tr('Engine ready', 'Moteur prêt') : tr('No engine', 'Pas de moteur')}</Status>
                </li>
              ))}
            </ul>
          )}
        </Setting>
        {silent.length > 0 && (
          <NoticeRow>
            <Notice tone="warn" title={tr(`Without an engine: ${silent.map((engine) => modeLabel(engine.mode).toLowerCase()).join(', ')}`, `Sans moteur : ${silent.map((engine) => modeLabel(engine.mode).toLowerCase()).join(', ')}`)} action={<Button size="sm" onClick={() => ask(REBUILD_ROUTES)}>{tr('Compute the routes', 'Recalculer les routes')}</Button>}>
              {tr('The routes will fail, or will be computed for a car. Save, start the engines on the server with', 'Les trajets échoueront, ou seront calculés pour une voiture. Enregistrez, démarrez les moteurs sur le serveur avec')}{' '}
              <code className="font-mono text-[12px]">docker compose --profile full up -d</code>
              {tr(', then compute the routes again.', ', puis recalculez les routes.')}
            </Notice>
          </NoticeRow>
        )}
        <SwitchSetting name="OAM_ROUTING_AFTER_IMPORT" label={tr('Compute the routes after each update', 'Recalculer les routes après chaque mise à jour')} hint={tr('Off, the new roads are only used after a computation started by hand.', 'Éteint, les nouvelles routes ne servent qu’après un calcul lancé à la main.')} />
      </Group>
      <Group title={tr('Travel times', 'Durées des trajets')} text={tr('Compare with your real journeys, then correct.', 'Comparez avec vos vrais trajets, puis corrigez.')}>
        <NumberSetting name="OAM_ETA_FACTOR" label={tr('Correction of every time', 'Correction de toutes les durées')} show={factorText} hint={tr(`Now: ${factorText(value('OAM_ETA_FACTOR'))}. 1.2 makes the times 20% longer.`, `En ce moment : ${factorText(value('OAM_ETA_FACTOR'))}. 1.2 allonge les durées de 20 %.`)} />
        <SwitchSetting name="OAM_TRAFFIC_PROFILE" on="urban" off="off" label={tr('Longer times at rush hour', 'Durées plus longues aux heures de pointe')} hint={tr('At the local time of the country crossed.', "À l'heure du pays traversé.")} />
        {value('OAM_TRAFFIC_PROFILE') === 'urban' && (
          <>
            <Setting name="OAM_RUSH_HOURS" label={tr('Rush hours', 'Heures de pointe')}>
              {(control) => (
                <div className="grid gap-2">
                  {ranges.map(([from, to], i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <TimeRange control={i === 0 ? control : undefined} from={from} to={to} onChange={(range) => setRanges(ranges.map((old, at) => (at === i ? range : old)))} />
                      <Button variant="ghost" size="icon" disabled={ranges.length === 1} aria-label={tr('Remove this period', 'Retirer cette période')} onClick={() => setRanges(ranges.filter((_, at) => at !== i))}>
                        <X />
                      </Button>
                    </div>
                  ))}
                  <Button size="sm" className="justify-self-start" onClick={() => setRanges([...ranges, NEW_RANGE])}>
                    <Plus /> {tr('Add a period', 'Ajouter une période')}
                  </Button>
                </div>
              )}
            </Setting>
            <Setting name="OAM_RUSH_DAYS" label={tr('Days concerned', 'Jours concernés')} show={(text) => listOf(text).map((day) => WEEK_DAYS[day] ?? day).join(', ')}>
              {(control) => (
                <div id={control.id} role="group" aria-label={tr('Days concerned', 'Jours concernés')} className="grid grid-cols-4 gap-x-3 gap-y-2.5">
                  {Object.entries(WEEK_DAYS).map(([day, label]) => (
                    <label key={day} className="flex cursor-pointer items-center gap-2 text-[13px]">
                      <Checkbox checked={days.includes(day)} onCheckedChange={(on) => change('OAM_RUSH_DAYS', Object.keys(WEEK_DAYS).filter((name) => (name === day ? on : days.includes(name))).join(','))} />
                      {label}
                    </label>
                  ))}
                </div>
              )}
            </Setting>
            <NumberSetting name="OAM_RUSH_FACTOR" label={tr('By car, truck', 'En voiture, en camion')} show={factorText} hint={tr(`At rush hour: ${factorText(value('OAM_RUSH_FACTOR'))}.`, `Aux heures de pointe : ${factorText(value('OAM_RUSH_FACTOR'))}.`)} />
            <NumberSetting name="OAM_RUSH_FACTOR_MOTO" label={tr('By motorcycle, tricycle', 'À moto, en tricycle')} show={factorText} hint={tr(`At rush hour: ${factorText(value('OAM_RUSH_FACTOR_MOTO'))}.`, `Aux heures de pointe : ${factorText(value('OAM_RUSH_FACTOR_MOTO'))}.`)} />
          </>
        )}
      </Group>
    </>
  );
}

function SearchSettings() {
  const { view, value, change } = useForm();
  const { rule } = view.settings.OAM_DEFAULT_LANGUAGE;
  const languages = rule.type === 'choice' ? Object.fromEntries(rule.choices.map((id) => [id, LANGUAGES[id] ?? id])) : LANGUAGES;
  return (
    <>
      <Group title={tr('Texts', 'Textes')}>
        <Setting name="OAM_DEFAULT_LANGUAGE" label={tr('Usual language', 'Langue habituelle')} show={(id) => languages[id] ?? id} hint={tr('Used for the instructions and the names when an application does not ask for another one.', "Sert aux instructions et aux noms quand une application n'en demande pas une autre.")}>
          {(control) => <Choice {...control} wrapperClassName="w-full" value={value('OAM_DEFAULT_LANGUAGE')} options={languages} onChange={(next) => change('OAM_DEFAULT_LANGUAGE', next)} />}
        </Setting>
      </Group>
      <Group title={tr('Search', 'Recherche')}>
        <NumberSetting name="OAM_DEFAULT_RADIUS_METERS" unit="m" show={(text) => `${number(Number(text))} m`} label={tr('Usual distance around a point', "Distance habituelle autour d'un point")} hint={tr('For “near me” searches that do not give a distance.', 'Pour les recherches « près de moi » qui ne donnent pas de distance.')} />
        <NumberSetting name="GEOCODING_LIMIT" label={tr('Addresses returned', "Nombre d'adresses proposées")} hint={tr('How many answers a search for an address gives.', "Combien de réponses donne une recherche d'adresse.")} />
        <NumberSetting name="GEOCODING_CACHE_TTL_SECONDS" unit="s" show={(text) => duration(Number(text))} label={tr('Memory of the addresses', 'Mémoire des adresses')} hint={tr(`An address already searched is answered from memory for ${duration(Number(value('GEOCODING_CACHE_TTL_SECONDS')) || 0)}.`, `Une adresse déjà cherchée est redonnée de mémoire pendant ${duration(Number(value('GEOCODING_CACHE_TTL_SECONDS')) || 0)}.`)} />
      </Group>
    </>
  );
}

function LimitSettings() {
  const { value } = useForm();
  return (
    <>
      <Group title={tr('Protection', 'Protection')}>
        <NumberSetting
          name="OAM_RATE_LIMIT_PER_MINUTE"
          label={tr('Requests per minute', 'Demandes par minute')}
          hint={
            value('OAM_RATE_LIMIT_PER_MINUTE') === '0'
              ? tr('0 means no limit: avoid it on a service open to the internet.', '0 veut dire aucune limite : à éviter sur un service ouvert sur internet.')
              : <>{tr('For each visitor without a key, and for each new key. A key can have its own limit:', 'Pour chaque visiteur sans clé, et pour chaque nouvelle clé. Une clé peut avoir sa propre limite :')} <Go to="keys">{tr('Access keys', "Clés d'accès")}</Go></>
          }
        />
      </Group>
      <Group title={tr('Size of one request', "Taille d'une demande")} text={tr('Higher limits let applications do more at once, and ask more of the server.', "Des limites plus hautes permettent d'en faire plus à la fois, et demandent plus au serveur.")}>
        <NumberSetting name="OAM_MAX_WAYPOINTS" label={tr('Points of a route', "Points d'un trajet")} />
        <NumberSetting name="OAM_MAX_TOUR_STOPS" label={tr('Stops of a round', "Arrêts d'une tournée")} />
        <NumberSetting name="OAM_MAX_FLEET_VEHICLES" label={tr('Couriers of a shared round', "Livreurs d'une tournée partagée")} />
        <NumberSetting name="OAM_MAX_FLEET_STOPS" label={tr('Stops of a shared round', "Arrêts d'une tournée partagée")} />
        <NumberSetting name="OAM_MAX_MATRIX_SIDE" label={tr('Distance table: points on each side', 'Tableau des distances : points par côté')} />
        <NumberSetting name="OAM_MAX_MATRIX_CELLS" label={tr('Distance table: cells in all', 'Tableau des distances : cases en tout')} />
        <NumberSetting name="OAM_MAX_ISOCHRONE_MINUTES" unit="min" label={tr('Longest travel time zone', 'Plus grande zone de temps de trajet')} />
        <NumberSetting name="OAM_MAX_BATCH_ITEMS" label={tr('Addresses in bulk', 'Adresses en lot')} />
        <NumberSetting name="OAM_MAX_GEOFENCE_POINTS" label={tr('Points compared with zones', 'Points comparés aux zones')} />
        <NumberSetting name="OAM_MAX_GEOFENCE_ZONES" label={tr('Zones compared at once', 'Zones comparées à la fois')} />
      </Group>
    </>
  );
}

function OperatorSettings() {
  const { value, change } = useForm();
  const text = (name: string, placeholder: string, maxLength: number) => (control: Control) => (
    <Input {...control} maxLength={maxLength} placeholder={placeholder} value={value(name)} onChange={(event) => change(name, event.target.value)} />
  );
  return (
    <Group title={tr('Who runs this service', 'Qui fait tourner ce service')} text={tr('Shown to visitors on the legal page.', 'Montré aux visiteurs sur la page légale.')}>
      <Setting name="OAM_OPERATOR_NAME" label={tr('Name', 'Nom')} hint={tr('Your company, your association or your name.', 'Votre entreprise, votre association ou votre nom.')}>
        {text('OAM_OPERATOR_NAME', tr('Name of the operator', "Nom de l'exploitant"), 120)}
      </Setting>
      <Setting name="OAM_OPERATOR_CONTACT" label={tr('Contact', 'Contact')} hint={tr('An email address, or the address of a page.', "Une adresse e-mail, ou l'adresse d'une page.")}>
        {text('OAM_OPERATOR_CONTACT', 'contact@example.org', 200)}
      </Setting>
      <div className="px-5 py-4 text-[13px]">
        <a href="/v1/legal" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline dark:text-ring">
          {tr('See the legal page', 'Voir la page légale')} <ExternalLink className="size-3.5" />
        </a>
      </div>
    </Group>
  );
}
