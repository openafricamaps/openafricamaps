import { useState } from 'react';
import { Globe } from 'lucide-react';
import { FoundRow } from '../../components/FoundRow';
import { Badge, Button, Confirm, Dialog, Failure, Field, Loading, Section, Switch, toast } from '../../components/ui';
import { admin, type CatalogEntry } from '../../lib/admin';
import { countryName, dateTime, number, plural } from '../../lib/format';
import { COUNTRY_STATUS } from '../../lib/labels';
import { errorText } from '../../lib/oam';
import { go } from '../../lib/route';
import { useAsync } from '../../lib/useAsync';

const REGIONS: Record<string, string> = { west: "Afrique de l'Ouest", north: 'Afrique du Nord', central: 'Afrique centrale', east: "Afrique de l'Est", southern: 'Afrique australe' };
const SCHEDULES = [
  { id: '', label: 'Réglage du service' }, { id: 'manual', label: 'Jamais (à la main)' }, { id: 'daily', label: 'Chaque jour' },
  { id: 'weekly', label: 'Chaque semaine' }, { id: 'monthly', label: 'Chaque mois' },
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
      toast(`${adding.nameFr} est ajouté, encore vide`);
      catalog.reload();
      setOpened(country.code);
    } catch (error) {
      toast(errorText(error));
    }
    setAdding(null);
  };

  return (
    <>
      <input type="text" aria-label="Chercher un pays" placeholder="Chercher un pays" value={text} onChange={(event) => setText(event.target.value)} />
      {catalog.error && <Failure text={catalog.error} retry={catalog.reload} />}
      {!catalog.data && catalog.loading && <Loading />}
      {installed.length > 0 && (
        <Section title="Sur votre service">
          <ul className="list">
            {installed.map((item) => {
              const status = COUNTRY_STATUS[item.country!.opsStatus];
              return <FoundRow key={item.code} title={item.nameFr} icon={Globe} subtitle={plural(item.country!.counts.places, 'lieu', 'lieux')} onClick={() => setOpened(item.code)} aside={<Badge tone={status?.tone}>{status?.label ?? item.country!.opsStatus}</Badge>} />;
            })}
          </ul>
        </Section>
      )}
      {others.length > 0 && (
        <Section title="Autres pays d'Afrique">
          <ul className="list">
            {others.map((item) => <FoundRow key={item.code} title={item.nameFr} icon={Globe} subtitle={REGIONS[item.region] ?? item.region} onClick={() => setAdding(item)} aside="Ajouter" />)}
          </ul>
        </Section>
      )}
      {opened && <CountryDialog code={opened} onClose={() => { setOpened(null); catalog.reload(); }} />}
      {adding && (
        <Confirm title={`Ajouter : ${adding.nameFr} ?`} text="Le pays est créé vide et invisible. Vous lancerez ensuite l'import de ses données." action="Ajouter" onConfirm={() => void add()} onClose={() => setAdding(null)} />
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
  if (!data) return <Dialog title="Pays" onClose={onClose}>{country.error ? <Failure text={country.error} retry={country.reload} /> : <Loading />}</Dialog>;
  if (asking === 'import' || asking === 'boundaries') {
    const whole = asking === 'import';
    return (
      <Confirm
        title={whole ? `Importer ${countryName(data.code)} ?` : `Importer les limites de ${countryName(data.code)} ?`}
        text={whole
          ? 'Le service télécharge le pays entier puis recalcule les routes et la carte. Cela dure de quelques minutes à plusieurs heures et occupe beaucoup la machine.'
          : 'Seules les régions, les cercles et les localités sont importés. Les routes et la carte ne changent pas.'}
        action="Lancer l'import" onClose={() => setAsking(null)}
        onConfirm={() => void act(async () => { await (whole ? admin.importCountry(data.id) : admin.importBoundaries(data.id)); onClose(); go('/admin/travaux'); }, 'Import mis en attente')}
      />
    );
  }
  if (asking === 'disable') {
    return <Confirm title={`Désactiver ${countryName(data.code)} ?`} text="Le pays disparaît des réponses du service. Ses données sont gardées : vous pourrez le réactiver." action="Désactiver" danger onClose={() => setAsking(null)} onConfirm={() => void act(() => admin.enableCountry(data.id, false), 'Pays désactivé')} />;
  }
  const status = COUNTRY_STATUS[data.opsStatus];
  const custom = data.updateSchedule && !SCHEDULES.some((item) => item.id === data.updateSchedule);
  return (
    <Dialog title={countryName(data.code)} onClose={onClose}>
      <div className="stack">
        <div><Badge tone={status?.tone}>{status?.label ?? data.opsStatus}</Badge></div>
        <dl className="facts">
          <dt>Lieux</dt><dd>{number(data.counts.places)}</dd>
          <dt>Rues</dt><dd>{number(data.counts.streets)}</dd>
          <dt>Localités</dt><dd>{number(data.counts.localities)}</dd>
          {data.boundaries.levels.map((level) => <div key={level.level} style={{ display: 'contents' }}><dt>Limites, niveau {level.level}</dt><dd>{number(level.count)}</dd></div>)}
          <dt>Importé le</dt><dd>{data.lastImportedAt ? dateTime(data.lastImportedAt) : 'Jamais'}</dd>
          <dt>Données du</dt><dd>{data.osmDataTimestamp ? dateTime(data.osmDataTimestamp) : 'Inconnu'}</dd>
        </dl>
        <Switch checked={data.status !== 'DISABLED'} onChange={(on) => (on ? void act(() => admin.enableCountry(data.id, true), 'Pays activé') : setAsking('disable'))}>Visible dans le service</Switch>
        <Field label="Mise à jour automatique" hint="Elle a lieu la nuit, dans l'horaire réglé sur le service.">
          <select value={data.updateSchedule ?? ''} onChange={(event) => void act(() => admin.scheduleCountry(data.id, event.target.value || null), 'Mise à jour réglée')}>
            {SCHEDULES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            {custom && <option value={data.updateSchedule!}>{data.updateSchedule}</option>}
          </select>
        </Field>
        <div className="row end">
          <Button disabled={data.activeJob !== null} onClick={() => setAsking('boundaries')}>Limites seulement</Button>
          <Button look="main" disabled={data.activeJob !== null} onClick={() => setAsking('import')}>{data.lastImportedAt ? 'Mettre à jour' : 'Importer'}</Button>
        </div>
        {data.activeJob && <p className="hint">Un travail est déjà en cours pour ce pays ({data.activeJob.progress} %).</p>}
      </div>
    </Dialog>
  );
}
