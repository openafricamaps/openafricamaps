import { useState } from 'react';
import { Globe } from 'lucide-react';
import { FoundRow } from '../../components/FoundRow';
import { Badge, Button, Confirm, Dialog, Failure, Field, Loading, Section, Switch, toast } from '../../components/ui';
import { admin, type CatalogEntry } from '../../lib/admin';
import { countryName, dateTime, number, percent, plural } from '../../lib/format';
import { COUNTRY_STATUS } from '../../lib/labels';
import { errorText } from '../../lib/oam';
import { go } from '../../lib/route';
import { useAsync } from '../../lib/useAsync';
import { tr } from '../../lib/i18n';

const REGIONS: Record<string, string> = { west: tr('West Africa', 'Afrique de l\'Ouest'), north: tr('North Africa', 'Afrique du Nord'), central: tr('Central Africa', 'Afrique centrale'), east: tr('East Africa', 'Afrique de l\'Est'), southern: tr('Southern Africa', 'Afrique australe') };
const SCHEDULES = [
  { id: '', label: tr('Setting of the service', 'Réglage du service') }, { id: 'manual', label: tr('Never (by hand)', 'Jamais (à la main)') }, { id: 'daily', label: tr('Every day', 'Chaque jour') },
  { id: 'weekly', label: tr('Every week', 'Chaque semaine') }, { id: 'monthly', label: tr('Every month', 'Chaque mois') },
];

export function Countries() {
  const catalog = useAsync(() => admin.catalog(), []);
  const [text, setText] = useState('');
  const [opened, setOpened] = useState<string | null>(null);
  const [adding, setAdding] = useState<CatalogEntry | null>(null);
  const wanted = text.trim().toLowerCase();
  const matches = (catalog.data ?? []).filter((item) => `${item.nameFr} ${item.name} ${item.code}`.toLowerCase().includes(wanted));
  const installed = matches.filter((item) => item.country);
  const others = matches.filter((item) => !item.country);

  const add = async () => {
    if (!adding) return;
    try {
      const country = await admin.addCountry(adding.code);
      toast(tr(`${adding.name} is added, still empty`, `${adding.nameFr} est ajouté, encore vide`));
      catalog.reload();
      setOpened(country.code);
    } catch (error) {
      toast(errorText(error));
    }
    setAdding(null);
  };

  return (
    <>
      <input type="text" aria-label={tr('Search for a country', 'Chercher un pays')} placeholder={tr('Search for a country', 'Chercher un pays')} value={text} onChange={(event) => setText(event.target.value)} />
      {catalog.error && <Failure text={catalog.error} retry={catalog.reload} />}
      {!catalog.data && catalog.loading && <Loading />}
      {installed.length > 0 && (
        <Section title={tr('On your service', 'Sur votre service')}>
          <ul className="list">
            {installed.map((item) => {
              const status = COUNTRY_STATUS[item.country!.opsStatus];
              return <FoundRow key={item.code} title={tr(item.name, item.nameFr)} icon={Globe} subtitle={plural(item.country!.counts.places, tr('place', 'lieu'), tr('places', 'lieux'))} onClick={() => setOpened(item.code)} aside={<Badge tone={status?.tone}>{status?.label ?? item.country!.opsStatus}</Badge>} />;
            })}
          </ul>
        </Section>
      )}
      {others.length > 0 && (
        <Section title={tr('Other countries of Africa', 'Autres pays d\'Afrique')}>
          <ul className="list">
            {others.map((item) => <FoundRow key={item.code} title={tr(item.name, item.nameFr)} icon={Globe} subtitle={REGIONS[item.region] ?? item.region} onClick={() => setAdding(item)} aside={tr('Add', 'Ajouter')} />)}
          </ul>
        </Section>
      )}
      {opened && <CountryDialog code={opened} onClose={() => { setOpened(null); catalog.reload(); }} />}
      {adding && (
        <Confirm title={tr(`Add ${adding.name}?`, `Ajouter : ${adding.nameFr} ?`)} text={tr('The country is created empty and hidden. You will then start the import of its data.', 'Le pays est créé vide et invisible. Vous lancerez ensuite l\'import de ses données.')} action={tr('Add', 'Ajouter')} onConfirm={() => void add()} onClose={() => setAdding(null)} />
      )}
    </>
  );
}

function CountryDialog({ code, onClose }: { code: string; onClose: () => void }) {
  const country = useAsync(() => admin.country(code), [code]);
  const [asking, setAsking] = useState<'import' | 'boundaries' | 'disable' | null>(null);
  const data = country.data;

  const act = async (action: () => Promise<unknown>, done: string) => {
    try {
      await action();
      toast(done);
      country.reload();
    } catch (error) {
      toast(errorText(error));
    }
    setAsking(null);
  };
  if (!data) return <Dialog title={tr('Country', 'Pays')} onClose={onClose}>{country.error ? <Failure text={country.error} retry={country.reload} /> : <Loading />}</Dialog>;
  if (asking === 'import' || asking === 'boundaries') {
    const whole = asking === 'import';
    return (
      <Confirm
        title={whole ? tr(`Import ${countryName(data.code)}?`, `Importer ${countryName(data.code)} ?`) : tr(`Import the boundaries of ${countryName(data.code)}?`, `Importer les limites de ${countryName(data.code)} ?`)}
        text={whole
          ? tr('The service downloads the whole country, then computes the routes and the map again. It takes from a few minutes to several hours and keeps the machine very busy.', 'Le service télécharge le pays entier puis recalcule les routes et la carte. Cela dure de quelques minutes à plusieurs heures et occupe beaucoup la machine.')
          : tr('Only the regions, cercles and localities are imported. The routes and the map do not change.', 'Seules les régions, les cercles et les localités sont importés. Les routes et la carte ne changent pas.')}
        action={tr('Start the import', 'Lancer l\'import')} onClose={() => setAsking(null)}
        onConfirm={() => void act(async () => { await (whole ? admin.importCountry(data.id) : admin.importBoundaries(data.id)); onClose(); go('/admin/travaux'); }, tr('Import queued', 'Import mis en attente'))}
      />
    );
  }
  if (asking === 'disable') {
    return <Confirm title={tr(`Disable ${countryName(data.code)}?`, `Désactiver ${countryName(data.code)} ?`)} text={tr('The country disappears from the answers of the service. Its data is kept: you can enable it again.', 'Le pays disparaît des réponses du service. Ses données sont gardées : vous pourrez le réactiver.')} action={tr('Disable', 'Désactiver')} danger onClose={() => setAsking(null)} onConfirm={() => void act(() => admin.enableCountry(data.id, false), tr('Country disabled', 'Pays désactivé'))} />;
  }
  const status = COUNTRY_STATUS[data.opsStatus];
  const custom = data.updateSchedule && !SCHEDULES.some((item) => item.id === data.updateSchedule);
  return (
    <Dialog title={countryName(data.code)} onClose={onClose}>
      <div className="stack">
        <div><Badge tone={status?.tone}>{status?.label ?? data.opsStatus}</Badge></div>
        <dl className="facts">
          <dt>{tr('Places', 'Lieux')}</dt><dd>{number(data.counts.places)}</dd>
          <dt>{tr('Streets', 'Rues')}</dt><dd>{number(data.counts.streets)}</dd>
          <dt>{tr('Localities', 'Localités')}</dt><dd>{number(data.counts.localities)}</dd>
          {data.boundaries.levels.map((level) => <div key={level.level} style={{ display: 'contents' }}><dt>{tr('Boundaries, level', 'Limites, niveau')} {level.level}</dt><dd>{number(level.count)}</dd></div>)}
          <dt>{tr('Imported on', 'Importé le')}</dt><dd>{data.lastImportedAt ? dateTime(data.lastImportedAt) : tr('Never', 'Jamais')}</dd>
          <dt>{tr('Data from', 'Données du')}</dt><dd>{data.osmDataTimestamp ? dateTime(data.osmDataTimestamp) : tr('Unknown', 'Inconnu')}</dd>
        </dl>
        <Switch checked={data.status !== 'DISABLED'} onChange={(on) => (on ? void act(() => admin.enableCountry(data.id, true), tr('Country enabled', 'Pays activé')) : setAsking('disable'))}>{tr('Visible in the service', 'Visible dans le service')}</Switch>
        <Field label={tr('Automatic update', 'Mise à jour automatique')} hint={tr('It happens at night, at the hours set on the service.', 'Elle a lieu la nuit, dans l\'horaire réglé sur le service.')}>
          <select value={data.updateSchedule ?? ''} onChange={(event) => void act(() => admin.scheduleCountry(data.id, event.target.value || null), tr('Update set', 'Mise à jour réglée'))}>
            {SCHEDULES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            {custom && <option value={data.updateSchedule!}>{data.updateSchedule}</option>}
          </select>
        </Field>
        <div className="row end">
          <Button disabled={data.activeJob !== null} onClick={() => setAsking('boundaries')}>{tr('Boundaries only', 'Limites seulement')}</Button>
          <Button look="main" disabled={data.activeJob !== null} onClick={() => setAsking('import')}>{data.lastImportedAt ? tr('Update', 'Mettre à jour') : tr('Import', 'Importer')}</Button>
        </div>
        {data.activeJob && <p className="hint">{tr('A job is already running for this country (', 'Un travail est déjà en cours pour ce pays (')}{percent(data.activeJob.progress)}).</p>}
      </div>
    </Dialog>
  );
}
