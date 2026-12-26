import { useEffect, useState } from 'react';
import { Cog, Gauge, Globe, Map as MapIcon, Route } from 'lucide-react';
import { FoundRow } from '../../components/FoundRow';
import { Badge, Button, Confirm, Dialog, Failure, Loading, Notice, Section, toast } from '../../components/ui';
import { admin, STEP_LABEL, STEP_NAME, STEP_TONE, type Job } from '../../lib/admin';
import { countryName, dateTime, duration, percent, time } from '../../lib/format';
import { JOB_STATUS, JOB_TYPES } from '../../lib/labels';
import { errorText } from '../../lib/oam';
import { useAsync } from '../../lib/useAsync';
import { tr } from '../../lib/i18n';

const JOB_ICONS: Record<string, typeof Cog> = { IMPORT_COUNTRY: Globe, REBUILD_ROUTING: Route, BUILD_TILES: MapIcon, REFRESH_TRAFFIC: Gauge };
const REFRESH_MS = 5000;
const HEAVY = {
  routes: { title: tr('Compute the routes again?', 'Recalculer les routes ?'), text: tr('The routing engines are rebuilt for every country. For Mali, allow a few minutes and a lot of memory.', 'Les moteurs de trajet sont refabriqués pour tous les pays. Pour le Mali, comptez quelques minutes et beaucoup de mémoire.'), run: () => admin.rebuildRouting() },
  carte: { title: tr('Rebuild the base map?', 'Refaire le fond de carte ?'), text: tr('The map is rebuilt for every installed country. This may download several hundred MB.', 'La carte est refabriquée pour tous les pays installés. Cela peut télécharger plusieurs centaines de Mo.'), run: () => admin.buildTiles() },
};

export function Jobs() {
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [opened, setOpened] = useState<string | null>(null);
  const [asking, setAsking] = useState<keyof typeof HEAVY | null>(null);
  const jobs = useAsync(() => admin.jobs({ type, status }), [type, status]);
  const datasets = useAsync(() => admin.datasets(), []);
  const active = useAsync(() => admin.activeJobs(), []);
  const countries = useAsync(() => admin.countries(), []);
  const countryOf = (job: Job) => {
    const code = countries.data?.find((item) => item.id === job.countryId)?.code;
    return code && countryName(code);
  };
  const running = (active.data?.length ?? 0) > 0;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => { active.reload(); jobs.reload(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [running, active.reload, jobs.reload]);

  const start = async () => {
    if (!asking) return;
    try {
      await HEAVY[asking].run();
      toast(tr('Job queued', 'Travail mis en attente'));
      active.reload();
      jobs.reload();
    } catch (error) {
      toast(errorText(error));
    }
    setAsking(null);
  };

  return (
    <>
      <div className="row">
        <Button onClick={() => setAsking('routes')}>{tr('Compute the routes again', 'Recalculer les routes')}</Button>
        <Button onClick={() => setAsking('carte')}>{tr('Rebuild the map', 'Refaire la carte')}</Button>
      </div>
      {running && <Notice>{active.data!.length === 1 ? tr('A job is waiting or running', 'Un travail attend ou avance') : tr(`${active.data!.length} jobs are waiting or running`, `${active.data!.length} travaux attendent ou avancent`)}{tr('. If it stays in the queue, start the “worker” program.', '. S\'il reste en attente, démarrez le programme « worker ».')}</Notice>}
      <Section title={tr('History', 'Historique')}>
        <div className="columns">
          <select aria-label={tr('Type of job', 'Type de travail')} value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">{tr('All jobs', 'Tous les travaux')}</option>
            {Object.keys(datasets.data?.jobTypes ?? JOB_TYPES).map((id) => <option key={id} value={id}>{JOB_TYPES[id] ?? id}</option>)}
          </select>
          <select aria-label={tr('Status', 'État')} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">{tr('Any status', 'Tous les états')}</option>
            {Object.entries(JOB_STATUS).map(([id, item]) => <option key={id} value={id}>{item.label}</option>)}
          </select>
        </div>
        {jobs.error && <Failure text={jobs.error} retry={jobs.reload} />}
        {!jobs.data && jobs.loading && <Loading />}
        {jobs.data?.length === 0 && <Notice>{tr('No job.', 'Aucun travail.')}</Notice>}
        <ul className="list">
          {jobs.data?.map((job) => (
            <FoundRow
              key={job.id} title={JOB_TYPES[job.type] ?? job.type} subtitle={[countryOf(job), dateTime(job.createdAt)].filter(Boolean).join(', ')} icon={JOB_ICONS[job.type] ?? Cog} onClick={() => setOpened(job.id)}
              aside={<Badge tone={JOB_STATUS[job.status]?.tone}>{job.status === 'RUNNING' ? percent(job.progress) : (JOB_STATUS[job.status]?.label ?? job.status)}</Badge>}
            />
          ))}
        </ul>
      </Section>
      {opened && <JobDialog id={opened} onClose={() => { setOpened(null); jobs.reload(); active.reload(); }} />}
      {asking && <Confirm {...HEAVY[asking]} action={tr('Start', 'Lancer')} onConfirm={() => void start()} onClose={() => setAsking(null)} />}
    </>
  );
}

function JobDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const job = useAsync(() => admin.job(id), [id]);
  const going = job.data?.status === 'PENDING' || job.data?.status === 'RUNNING';
  useEffect(() => {
    if (!going) return;
    const timer = setInterval(job.reload, REFRESH_MS);
    return () => clearInterval(timer);
  }, [going, job.reload]);
  const cancel = async () => {
    try {
      await admin.cancelJob(id);
      toast(tr('Job canceled', 'Travail annulé'));
      job.reload();
    } catch (error) {
      toast(errorText(error));
    }
  };
  const data = job.data;
  return (
    <Dialog title={data ? (JOB_TYPES[data.type] ?? data.type) : tr('Job', 'Travail')} onClose={onClose}>
      {job.error && <Failure text={job.error} retry={job.reload} />}
      {!data && job.loading && <Loading />}
      {data && (
        <div className="stack">
          <div className="row"><Badge tone={JOB_STATUS[data.status]?.tone}>{JOB_STATUS[data.status]?.label ?? data.status}</Badge><span className="hint">{dateTime(data.createdAt)}</span></div>
          {data.status === 'RUNNING' && <div className="progress" role="progressbar" aria-label={tr('Progress', 'Avancement')} aria-valuenow={data.progress}><i style={{ width: `${data.progress}%` }} /></div>}
          {data.error && <Failure text={data.error} />}
          <ol className="stack">{data.steps?.map((step) => <Step key={step.key} step={step} />)}</ol>
          {!!data.logs?.length && (
            <details>
              <summary>{tr('Log (', 'Journal (')}{data.logs.length})</summary>
              <pre tabIndex={0}>{data.logs.map((line) => `${time(line.at)}  ${line.message}`).join('\n')}</pre>
            </details>
          )}
          {data.status === 'PENDING' && <div className="row end"><Button look="danger" onClick={() => void cancel()}>{tr('Cancel this job', 'Annuler ce travail')}</Button></div>}
        </div>
      )}
    </Dialog>
  );
}

function Step({ step }: { step: NonNullable<Job['steps']>[number] }) {
  const seconds = step.startedAt && step.endedAt ? (Date.parse(step.endedAt) - Date.parse(step.startedAt)) / 1000 : null;
  return (
    <li className="row">
      <span className="grow">{STEP_NAME[step.key] ?? step.label}<span className="subtitle">{[step.detail, seconds !== null && duration(seconds)].filter(Boolean).join(', ')}</span></span>
      <Badge tone={STEP_TONE[step.status]}>{STEP_LABEL[step.status] ?? step.status}</Badge>
    </li>
  );
}
