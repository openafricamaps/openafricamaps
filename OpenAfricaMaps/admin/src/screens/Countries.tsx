import { Globe, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/keyframery/button';
import { Input, InputGroup } from '@/components/keyframery/input';
import { Choice, Confirm, done, failed, Failure, Labeled, Loading, Modal, Nothing, Page, Panel, Row, Rows, Status, Toggle, type Question } from '@/components/ui';
import { api, type CatalogEntry, type CountryDetail } from '@/lib/api';
import { countryName, dateTime, number, percent, plain, plural } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { COUNTRY_STATUS, REGIONS, SCHEDULES } from '@/lib/labels';
import { go } from '@/lib/route';
import { useAsync, useEvery } from '@/lib/use-async';

const REFRESH_MS = 10_000;

export function Countries() {
  const catalog = useAsync(() => api.catalog(), []);
  const [text, setText] = useState('');
  const [opened, setOpened] = useState<string | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const matches = (catalog.data ?? []).filter((item) => plain(`${item.nameFr} ${item.name} ${item.code}`).includes(plain(text)));
  const installed = matches.filter((item) => item.country);
  const others = matches.filter((item) => !item.country);
  useEvery(REFRESH_MS, installed.some((item) => item.country?.activeJob), catalog.reload);

  const ask = (item: CatalogEntry) => {
    const name = tr(item.name, item.nameFr);
    setQuestion({
      title: tr(`Add ${name}?`, `Ajouter : ${name} ?`),
      text: tr(
        'The country is created empty and hidden. You then start the import of its data.',
        "Le pays est créé vide et invisible. Vous lancez ensuite l'import de ses données.",
      ),
      action: tr('Add', 'Ajouter'),
      run: async () => {
        const country = await api.addCountry(item.code);
        done(tr(`${name} is added`, `${name} est ajouté`));
        catalog.reload();
        setOpened(country.code);
      },
    });
  };

  return (
    <Page title={tr('Countries', 'Pays')} text={tr('The countries your service knows: their data, their visibility and their updates.', 'Les pays que connaît votre service : leurs données, leur visibilité et leurs mises à jour.')}>
      <InputGroup className="max-w-sm">
        <Search />
        <Input type="search" aria-label={tr('Search for a country', 'Chercher un pays')} placeholder={tr('Search for a country', 'Chercher un pays')} value={text} onChange={(event) => setText(event.target.value)} />
      </InputGroup>
      {catalog.error && <Failure text={catalog.error} retry={catalog.reload} />}
      <Panel title={tr('On your service', 'Sur votre service')} flush>
        {!catalog.data && catalog.loading && <Loading />}
        {catalog.data && installed.length === 0 && (
          <Nothing icon={Globe} title={text ? tr('No country with this name', 'Aucun pays à ce nom') : tr('No country yet', "Aucun pays pour l'instant")}>
            {!text && tr('Add one from the list below.', 'Ajoutez-en un dans la liste ci-dessous.')}
          </Nothing>
        )}
        {installed.length > 0 && (
          <Rows>
            {installed.map(({ code, name, nameFr, country }) => {
              const status = COUNTRY_STATUS[country!.opsStatus];
              return (
                <Row
                  key={code}
                  icon={Globe}
                  title={tr(name, nameFr)}
                  text={[
                    plural(country!.counts.places, tr('place', 'lieu'), tr('places', 'lieux')),
                    country!.lastImportedAt && tr(`imported on ${dateTime(country!.lastImportedAt)}`, `importé le ${dateTime(country!.lastImportedAt)}`),
                  ].filter(Boolean).join(', ')}
                  onOpen={() => setOpened(code)}
                >
                  <Status tone={status?.tone}>{country!.activeJob ? percent(country!.activeJob.progress) : (status?.label ?? country!.opsStatus)}</Status>
                </Row>
              );
            })}
          </Rows>
        )}
      </Panel>
      {others.length > 0 && (
        <Panel title={tr('Other countries of Africa', "Autres pays d'Afrique")} flush>
          <Rows>
            {others.map((item) => (
              <Row key={item.code} title={tr(item.name, item.nameFr)} text={REGIONS[item.region] ?? item.region}>
                <Button size="sm" aria-label={tr(`Add ${item.name}`, `Ajouter ${item.nameFr}`)} onClick={() => ask(item)}>
                  <Plus /> {tr('Add', 'Ajouter')}
                </Button>
              </Row>
            ))}
          </Rows>
        </Panel>
      )}
      {opened && <CountryWindow code={opened} onClose={() => { setOpened(null); catalog.reload(); }} />}
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </Page>
  );
}

function CountryWindow({ code, onClose }: { code: string; onClose: () => void }) {
  const country = useAsync(() => api.country(code), [code]);
  const [question, setQuestion] = useState<Question | null>(null);
  const { data } = country;
  return (
    <>
      <Modal title={countryName(code)} wide onClose={onClose}>
        {(close) => (
          <>
            {country.error && <Failure text={country.error} retry={country.reload} />}
            {!data && country.loading && <Loading />}
            {data && <CountryDetails country={data} reload={country.reload} ask={setQuestion} close={close} />}
          </>
        )}
      </Modal>
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </>
  );
}

function CountryDetails({ country, reload, ask, close }: { country: CountryDetail; reload: () => void; ask: (question: Question) => void; close: () => void }) {
  const name = countryName(country.code);
  const status = COUNTRY_STATUS[country.opsStatus];
  const working = country.activeJob !== null;
  const facts: Array<[string, string]> = [
    [tr('Places', 'Lieux'), number(country.counts.places)],
    [tr('Streets', 'Rues'), number(country.counts.streets)],
    [tr('Localities', 'Localités'), number(country.counts.localities)],
    ...country.boundaries.levels.map(({ level, count }): [string, string] => [tr(`Boundaries, level ${level}`, `Limites, niveau ${level}`), number(count)]),
    [tr('Imported on', 'Importé le'), country.lastImportedAt ? dateTime(country.lastImportedAt) : tr('Never', 'Jamais')],
    [tr('Data from', 'Données du'), country.osmDataTimestamp ? dateTime(country.osmDataTimestamp) : tr('Unknown', 'Inconnu')],
  ];
  const own = country.updateSchedule;
  const schedules = {
    '': tr('As set for the service', 'Comme réglé pour le service'),
    ...SCHEDULES,
    ...(own && !(own in SCHEDULES) ? { [own]: own } : {}),
  };

  const act = async (action: () => Promise<unknown>, message: string) => {
    try {
      await action();
      done(message);
      reload();
    } catch (error) {
      failed(error);
    }
  };
  const start = async (action: () => Promise<unknown>) => {
    await action();
    done(tr('Import queued', "Import mis en file d'attente"));
    close();
    go('jobs');
  };
  const askImport = () =>
    ask({
      title: country.lastImportedAt ? tr(`Update ${name}?`, `Mettre à jour : ${name} ?`) : tr(`Import ${name}?`, `Importer : ${name} ?`),
      text: tr(
        'The service downloads the whole country, then computes the routes and the map again. It takes from a few minutes to several hours, depending on the size of the country, and keeps the machine very busy.',
        'Le service télécharge le pays entier, puis recalcule les routes et la carte. Cela dure de quelques minutes à plusieurs heures selon la taille du pays, et occupe beaucoup la machine.',
      ),
      action: tr('Start the import', "Lancer l'import"),
      run: () => start(() => api.importCountry(country.id)),
    });
  const askBoundaries = () =>
    ask({
      title: tr(`Import the boundaries of ${name}?`, `Importer les limites : ${name} ?`),
      text: tr(
        'Only the administrative areas are imported, from your file if you gave one. The routes and the map do not change.',
        'Seules les zones administratives sont importées, depuis votre fichier si vous en avez donné un. Les routes et la carte ne changent pas.',
      ),
      action: tr('Start the import', "Lancer l'import"),
      run: () => start(() => api.importBoundaries(country.id)),
    });
  const show = (visible: boolean) => {
    if (visible) return void act(() => api.enableCountry(country.id, true), tr('Country visible', 'Pays visible'));
    ask({
      title: tr(`Hide ${name}?`, `Masquer : ${name} ?`),
      text: tr(
        'The country disappears from the answers of the service. Its data is kept: you can show it again.',
        'Le pays disparaît des réponses du service. Ses données sont gardées : vous pourrez le remontrer.',
      ),
      action: tr('Hide', 'Masquer'),
      danger: true,
      run: async () => {
        await api.enableCountry(country.id, false);
        done(tr('Country hidden', 'Pays masqué'));
        reload();
      },
    });
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <Status tone={status?.tone}>{status?.label ?? country.opsStatus}</Status>
        {country.activeJob && (
          <span className="text-[13px] text-muted-foreground">
            {tr('A job is running for this country:', 'Un travail est en cours pour ce pays :')} {percent(country.activeJob.progress)}
          </span>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[12px] text-muted-foreground">{label}</dt>
            <dd className="text-[14px] font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <Toggle
        label={tr('Visible in the service', 'Visible dans le service')}
        text={tr('Hidden, a country keeps its data.', 'Masqué, un pays garde ses données.')}
        checked={country.status !== 'DISABLED'}
        onChange={show}
      />
      <Labeled label={tr('Automatic update', 'Mise à jour automatique')} hint={tr('At the hours chosen in Settings, Map and data.', 'Aux heures choisies dans Réglages, Carte et données.')}>
        {(control) => (
          <Choice {...control} wrapperClassName="w-full" value={own ?? ''} options={schedules} onChange={(next) => void act(() => api.scheduleCountry(country.id, next || null), tr('Update set', 'Mise à jour réglée'))} />
        )}
      </Labeled>
      <div className="flex flex-wrap justify-end gap-2">
        <Button disabled={working} onClick={askBoundaries}>
          {tr('Boundaries only', 'Limites seulement')}
        </Button>
        <Button variant="primary" disabled={working} onClick={askImport}>
          {country.lastImportedAt ? tr('Update now', 'Mettre à jour') : tr('Import', 'Importer')}
        </Button>
      </div>
    </>
  );
}
