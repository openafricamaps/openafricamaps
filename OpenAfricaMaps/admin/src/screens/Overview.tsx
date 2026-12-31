import { CircleCheck, Globe, KeyRound, ListChecks, MapPin } from 'lucide-react';
import type { ReactNode } from 'react';
import { Stat, StatComparison, StatGroup, StatIcon, StatLabel, StatValue } from '@/components/keyframery/stat';
import { Failure, Go, Loading, Notice, Page, Panel, Row, Rows, Status } from '@/components/ui';
import { Usage } from '@/components/Usage';
import { api, type Health, type Overview as Figures, type ServiceSettings } from '@/lib/api';
import { countryName, dateTime, number, percent } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { isServiceUp, JOB_STATUS, JOB_TYPES, modeLabel, SERVICES } from '@/lib/labels';
import { useAsync, useEvery } from '@/lib/use-async';

const REFRESH_MS = 10_000;

export function Overview() {
  const overview = useAsync(() => api.overview(), []);
  const health = useAsync(() => api.health(), []);
  const settings = useAsync(() => api.settings(), []);
  useEvery(REFRESH_MS, Boolean(overview.data?.kpis.runningJobs), overview.reload);

  const { data } = overview;
  const kpis = data?.kpis;
  const stats = [
    {
      label: tr('Places', 'Lieux'),
      icon: MapPin,
      value: kpis?.placesTotal,
      note: tr(`${number(kpis?.customPlacesTotal ?? 0)} added by you`, `dont ${number(kpis?.customPlacesTotal ?? 0)} ajoutés par vous`),
    },
    {
      label: tr('Countries ready', 'Pays prêts'),
      icon: Globe,
      value: kpis?.countriesReady,
      note: tr(`out of ${kpis?.countriesCatalog ?? 0} possible`, `sur ${kpis?.countriesCatalog ?? 0} possibles`),
    },
    {
      label: tr('Active keys', 'Clés actives'),
      icon: KeyRound,
      value: kpis?.activeKeys,
      note: tr(`out of ${kpis?.totalKeys ?? 0} created`, `sur ${kpis?.totalKeys ?? 0} créées`),
    },
    {
      label: tr('Jobs in progress', 'Travaux en cours'),
      icon: ListChecks,
      value: kpis?.runningJobs,
      note: tr('waiting or running', 'en attente ou lancés'),
    },
  ];

  return (
    <Page title={tr('Overview', "Vue d'ensemble")} text={tr('What your service holds, and what needs your attention.', 'Ce que contient votre service, et ce qui demande votre attention.')}>
      {overview.error && <Failure text={overview.error} retry={overview.reload} />}
      <StatGroup aria-label={tr('Key figures', 'Chiffres clés')}>
        {stats.map(({ label, icon: Icon, value, note }) => (
          <Stat key={label} label={label} value={value} formatValue={number} loading={!data && overview.loading}>
            <StatLabel />
            <StatIcon>
              <Icon />
            </StatIcon>
            <StatValue />
            <StatComparison>{note}</StatComparison>
          </Stat>
        ))}
      </StatGroup>
      {data && !health.loading && !settings.loading && (
        <Attention points={pointsOf(data, health.data, settings.data)} />
      )}
      <Panel title={tr('Requests received with a key', 'Demandes reçues avec une clé')}>
        <Usage />
      </Panel>
      <Panel title={tr('Latest jobs', 'Derniers travaux')} actions={<Go to="jobs">{tr('See all', 'Tout voir')}</Go>} flush>
        {!data && overview.loading && <Loading />}
        {data?.recentJobs.length === 0 && <p className="px-5 pb-5 text-[13px] text-muted-foreground">{tr('No job yet.', "Aucun travail pour l'instant.")}</p>}
        {!!data?.recentJobs.length && (
          <Rows>
            {data.recentJobs.slice(0, 5).map((job) => (
              <Row
                key={job.id}
                title={JOB_TYPES[job.type] ?? job.type}
                text={[job.countryCode && countryName(job.countryCode), dateTime(job.createdAt)].filter(Boolean).join(', ')}
              >
                <Status tone={JOB_STATUS[job.status]?.tone}>
                  {job.status === 'RUNNING' ? percent(job.progress) : (JOB_STATUS[job.status]?.label ?? job.status)}
                </Status>
              </Row>
            ))}
          </Rows>
        )}
      </Panel>
    </Page>
  );
}

interface Point {
  id: string;
  text: ReactNode;
  link: ReactNode;
}

function Attention({ points }: { points: Point[] }) {
  if (points.length === 0) {
    return (
      <p className="flex items-center gap-2 text-[14px] text-muted-foreground">
        <CircleCheck className="size-[18px] text-[oklch(0.55_0.15_150)] dark:text-[oklch(0.74_0.16_150)]" />
        {tr('Everything is working. Nothing needs your attention.', 'Tout fonctionne. Rien ne demande votre attention.')}
      </p>
    );
  }
  return (
    <Notice tone="warn" title={tr('Needs your attention', 'À regarder')}>
      <ul className="grid gap-1.5">
        {points.map((point) => (
          <li key={point.id}>
            {point.text} {point.link}
          </li>
        ))}
      </ul>
    </Notice>
  );
}

function pointsOf({ kpis, recentJobs }: Figures, health: Health | null, settings: ServiceSettings | null): Point[] {
  const points: Point[] = [];
  const down = Object.entries(health?.services ?? {}).filter(([, state]) => !isServiceUp(state));
  if (!health) {
    points.push({ id: 'health', text: tr('The status of the service could not be read.', "L'état du service n'a pas pu être lu."), link: <Go to="status">{tr('Status', 'État du service')}</Go> });
  }
  if (down.length > 0) {
    const names = down.map(([name]) => SERVICES[name] ?? name).join(', ');
    points.push({ id: 'down', text: tr(`Not working: ${names}.`, `Ne répond pas : ${names}.`), link: <Go to="status">{tr('See the status', "Voir l'état")}</Go> });
  }
  if (kpis.countriesReady === 0) {
    points.push({ id: 'country', text: tr('No country is ready: the map has no data.', "Aucun pays n'est prêt : la carte n'a pas de données."), link: <Go to="countries">{tr('Import a country', 'Importer un pays')}</Go> });
  }
  // Only the last job of each kind: an older failure may have been solved since.
  const seen = new Set<string>();
  for (const job of recentJobs) {
    const kind = `${job.type}:${job.countryCode}`;
    if (!seen.has(kind) && job.status === 'FAILED') {
      points.push({ id: job.id, text: tr(`Failed on ${dateTime(job.createdAt)}: ${JOB_TYPES[job.type] ?? job.type}.`, `Échec le ${dateTime(job.createdAt)} : ${JOB_TYPES[job.type] ?? job.type}.`), link: <Go to="jobs">{tr('See why', 'Voir pourquoi')}</Go> });
    }
    seen.add(kind);
  }
  const chosen = settings?.settings.OAM_PROFILES?.value.split(',').map((name) => name.trim()) ?? [];
  // The car engine is already in the status of the service.
  const silent = settings?.engines.filter((engine) => engine.profile !== 'car' && chosen.includes(engine.profile) && !engine.answers) ?? [];
  if (silent.length > 0) {
    const names = silent.map((engine) => modeLabel(engine.mode).toLowerCase()).join(', ');
    points.push({ id: 'engines', text: tr(`Means of transport without an engine: ${names}.`, `Moyens de transport sans moteur : ${names}.`), link: <Go to="settings/routes">{tr('Routes settings', 'Réglages des trajets')}</Go> });
  }
  return points;
}
