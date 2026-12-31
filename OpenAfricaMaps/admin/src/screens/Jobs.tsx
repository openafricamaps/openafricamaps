import { Globe, ListChecks, Map as MapIcon, RotateCw, Route, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/keyframery/button';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@/components/keyframery/collapsible';
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack, ProgressValue } from '@/components/keyframery/progress';
import { Choice, Confirm, done, failed, Failure, Loading, Modal, Nothing, Notice, Page, Panel, Row, Rows, Status, type Question } from '@/components/ui';
import { api, type Job, type JobStep } from '@/lib/api';
import { countryName, dateTime, duration, percent, plural, time } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { JOB_STATUS, JOB_TYPES, STEP_NAMES, STEP_STATUS } from '@/lib/labels';
import { useAsync, useEvery } from '@/lib/use-async';

const ICONS: Record<string, LucideIcon> = { IMPORT_COUNTRY: Globe, REBUILD_ROUTING: Route, BUILD_TILES: MapIcon };
const REFRESH_MS = 5000;
const queued = () => done(tr('Job queued', "Travail mis en file d'attente"));

export const REBUILD_ROUTES: Question = {
  title: tr('Compute the routes again?', 'Recalculer les routes ?'),
  text: tr(
    'The routing engines are rebuilt for every installed country. The more countries there are, the longer it takes and the more memory it needs. The current routes keep working meanwhile.',
    'Les moteurs de trajet sont refabriqués pour tous les pays installés. Plus il y a de pays, plus cela dure et demande de la mémoire. Les trajets actuels marchent pendant ce temps.',
  ),
  action: tr('Start', 'Lancer'),
  run: () => api.rebuildRouting().then(queued),
};
export const REBUILD_MAP: Question = {
  title: tr('Rebuild the base map?', 'Refaire le fond de carte ?'),
  text: tr(
    'The map is rebuilt for every installed country. This may download several hundred MB. The current map stays on screen meanwhile.',
    'La carte est refabriquée pour tous les pays installés. Cela peut télécharger plusieurs centaines de Mo. La carte actuelle reste affichée pendant ce temps.',
  ),
  action: tr('Start', 'Lancer'),
  run: () => api.buildTiles().then(queued),
};

export function Jobs() {
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [opened, setOpened] = useState<string | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const jobs = useAsync(() => api.jobs({ type, status }), [type, status]);
  const active = useAsync(() => api.activeJobs(), []);
  const countries = useAsync(() => api.countries(), []);
  const running = active.data?.length ?? 0;
  const reload = () => {
    active.reload();
    jobs.reload();
  };
  useEvery(REFRESH_MS, running > 0, active.reload);
  useEvery(REFRESH_MS, running > 0, jobs.reload);
  const countryOf = (job: Job) => {
    const code = countries.data?.find((item) => item.id === job.countryId)?.code;
    return code && countryName(code);
  };
  const ask = (heavy: Question) => setQuestion({ ...heavy, run: () => heavy.run().then(reload) });

  return (
    <Page
      title={tr('Jobs', 'Travaux')}
      text={tr('Imports and computations, which run one after the other in the background.', "Les imports et les calculs, qui avancent l'un après l'autre en arrière-plan.")}
      actions={
        <>
          <Button onClick={() => ask(REBUILD_ROUTES)}>
            <Route /> {tr('Compute the routes', 'Recalculer les routes')}
          </Button>
          <Button onClick={() => ask(REBUILD_MAP)}>
            <MapIcon /> {tr('Rebuild the map', 'Refaire la carte')}
          </Button>
        </>
      }
    >
      {running > 0 && (
        <Notice title={plural(running, tr('job waiting or running', 'travail en attente ou lancé'), tr('jobs waiting or running', 'travaux en attente ou lancés'))}>
          {tr('If a job stays in the queue, start the “worker” program.', "Si un travail reste en attente, démarrez le programme « worker ».")}
        </Notice>
      )}
      <Panel
        title={tr('History', 'Historique')}
        flush
        actions={
          <div className="flex flex-wrap gap-2">
            <Choice aria-label={tr('Type of job', 'Type de travail')} value={type} onChange={setType} options={{ '': tr('All jobs', 'Tous les travaux'), ...JOB_TYPES }} />
            <Choice aria-label={tr('Status', 'État')} value={status} onChange={setStatus} options={{ '': tr('Any status', 'Tous les états'), ...Object.fromEntries(Object.entries(JOB_STATUS).map(([id, { label }]) => [id, label])) }} />
          </div>
        }
      >
        {jobs.error && <div className="px-5 pb-5"><Failure text={jobs.error} retry={jobs.reload} /></div>}
        {!jobs.data && jobs.loading && <Loading lines={5} />}
        {jobs.data?.length === 0 && <Nothing icon={ListChecks} title={tr('No job', 'Aucun travail')} />}
        {!!jobs.data?.length && (
          <Rows>
            {jobs.data.map((job) => (
              <Row
                key={job.id}
                icon={ICONS[job.type] ?? ListChecks}
                title={JOB_TYPES[job.type] ?? job.type}
                text={[countryOf(job), dateTime(job.createdAt)].filter(Boolean).join(', ')}
                onOpen={() => setOpened(job.id)}
              >
                <Status tone={JOB_STATUS[job.status]?.tone}>
                  {job.status === 'RUNNING' ? percent(job.progress) : (JOB_STATUS[job.status]?.label ?? job.status)}
                </Status>
              </Row>
            ))}
          </Rows>
        )}
      </Panel>
      {opened && <JobWindow id={opened} onClose={() => { setOpened(null); reload(); }} />}
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </Page>
  );
}

function JobWindow({ id, onClose }: { id: string; onClose: () => void }) {
  const job = useAsync(() => api.job(id), [id]);
  const [question, setQuestion] = useState<Question | null>(null);
  const { data } = job;
  useEvery(REFRESH_MS, data?.status === 'PENDING' || data?.status === 'RUNNING', job.reload);
  const askCancel = () =>
    setQuestion({
      title: tr('Cancel this job?', 'Annuler ce travail ?'),
      text: tr('It has not started: nothing changes in the data.', "Il n'a pas commencé : rien ne change dans les données."),
      action: tr('Cancel the job', 'Annuler le travail'),
      danger: true,
      run: async () => {
        await api.cancelJob(id);
        done(tr('Job canceled', 'Travail annulé'));
        job.reload();
      },
    });
  const resume = async (failure: Job) => {
    try {
      await startAgain(failure);
      queued();
      onClose();
    } catch (error) {
      failed(error);
    }
  };
  return (
    <>
      <Modal title={data ? (JOB_TYPES[data.type] ?? data.type) : tr('Job', 'Travail')} text={data && dateTime(data.createdAt)} wide onClose={onClose}>
        {() => (
          <>
            {job.error && <Failure text={job.error} retry={job.reload} />}
            {!data && job.loading && <Loading />}
            {data && <JobDetails job={data} onCancel={askCancel} onResume={canStartAgain(data) ? () => resume(data) : undefined} />}
          </>
        )}
      </Modal>
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </>
  );
}

const canStartAgain = ({ status, type, countryId }: Job) =>
  status === 'FAILED' && (type === 'REBUILD_ROUTING' || type === 'BUILD_TILES' || (type === 'IMPORT_COUNTRY' && countryId !== null));

/** The service itself skips what the failed import had finished. */
function startAgain({ type, countryId, params }: Job): Promise<Job> {
  if (type === 'REBUILD_ROUTING') return api.rebuildRouting();
  if (type === 'BUILD_TILES') return api.buildTiles();
  return params?.boundariesOnly ? api.importBoundaries(countryId!) : api.importCountry(countryId!);
}

function JobDetails({ job, onCancel, onResume }: { job: Job; onCancel: () => void; onResume?: () => Promise<void> }) {
  return (
    <>
      {job.status === 'RUNNING' ? (
        <Progress value={job.progress}>
          <ProgressLabel>{tr('Progress', 'Avancement')}</ProgressLabel>
          <ProgressValue>{() => percent(job.progress)}</ProgressValue>
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
      ) : (
        <div><Status tone={JOB_STATUS[job.status]?.tone}>{JOB_STATUS[job.status]?.label ?? job.status}</Status></div>
      )}
      {job.error && <Failure text={job.error} />}
      {!!job.steps?.length && (
        <ol className="divide-y divide-border rounded-[12px] shadow-[0_0_0_1px_var(--border)]">
          {job.steps.map((step) => (
            <Step key={step.key} step={step} over={job.status !== 'PENDING' && job.status !== 'RUNNING'} />
          ))}
        </ol>
      )}
      {!!job.logs?.length && (
        <Collapsible>
          <CollapsibleTrigger>{tr(`Log (${job.logs.length} lines)`, `Journal (${job.logs.length} lignes)`)}</CollapsibleTrigger>
          <CollapsiblePanel>
            <pre tabIndex={0} className="max-h-72 overflow-auto rounded-[10px] bg-muted p-3 font-mono text-[12px] leading-5 whitespace-pre-wrap">
              {job.logs.map((line) => `${time(line.at)}  ${line.message}`).join('\n')}
            </pre>
          </CollapsiblePanel>
        </Collapsible>
      )}
      {onResume && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-[48ch] text-[13px] leading-5 text-muted-foreground">
            {job.type === 'IMPORT_COUNTRY'
              ? tr('The finished steps are kept as long as the OpenStreetMap file has not changed.', "Les étapes déjà finies sont gardées tant que le fichier d'OpenStreetMap n'a pas changé.")
              : tr('What was unfinished has been removed: the current version stays in service.', "Ce qui n'était pas fini a été supprimé : la version actuelle reste en service.")}
          </p>
          <Button variant="primary" onClick={onResume}>
            <RotateCw /> {tr('Resume', 'Reprendre')}
          </Button>
        </div>
      )}
      {job.status === 'PENDING' && (
        <div className="flex justify-end">
          <Button variant="destructive" onClick={onCancel}>
            {tr('Cancel this job', 'Annuler ce travail')}
          </Button>
        </div>
      )}
    </>
  );
}

function Step({ step, over }: { step: JobStep; over: boolean }) {
  // What was still to come when the job stopped never came.
  const status = STEP_STATUS[over && step.status === 'pending' ? 'missed' : step.status];
  const seconds = step.startedAt && step.endedAt ? (Date.parse(step.endedAt) - Date.parse(step.startedAt)) / 1000 : null;
  const detail = [step.detail?.replace(/\.$/, ''), seconds !== null && duration(seconds)].filter(Boolean).join(', ');
  return (
    <li className="flex items-center justify-between gap-3 px-3.5 py-2.5">
      <span className="min-w-0">
        <span className="block text-[13.5px] leading-5 font-medium">{STEP_NAMES[step.key] ?? step.label}</span>
        {detail && <span className="block text-[12.5px] leading-[1.4] text-muted-foreground">{detail}</span>}
      </span>
      <Status tone={status?.tone}>{status?.label ?? step.status}</Status>
    </li>
  );
}
