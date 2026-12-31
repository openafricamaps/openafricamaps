import { ChartNoAxesColumn, Copy, Ellipsis, KeyRound, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/keyframery/button';
import { Checkbox } from '@/components/keyframery/checkbox';
import { Input } from '@/components/keyframery/input';
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from '@/components/keyframery/menu';
import { SegmentedControl, SegmentedControlItem } from '@/components/keyframery/segmented-control';
import { Textarea } from '@/components/keyframery/textarea';
import { Confirm, copy, done, Failure, Labeled, Loading, Modal, Nothing, Notice, Page, Panel, Row, Rows, Status, SubmitButton, type Question } from '@/components/ui';
import { Usage } from '@/components/Usage';
import { api, type ApiKey, type KeyInput } from '@/lib/api';
import { date, number, plural } from '@/lib/format';
import { errorText } from '@/lib/http';
import { tr } from '@/lib/i18n';
import { SCOPES } from '@/lib/labels';
import { useAsync } from '@/lib/use-async';

/** What the service accepts. */
const MAX_PER_MINUTE = 1_000_000;
const MAX_PER_DAY = 100_000_000;

export function Keys() {
  const keys = useAsync(() => api.keys(), []);
  const [editing, setEditing] = useState<ApiKey | 'new' | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [usageOf, setUsageOf] = useState<ApiKey | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);

  const askRotate = (key: ApiKey) =>
    setQuestion({
      title: tr(`Renew “${key.name}”?`, `Renouveler « ${key.name} » ?`),
      text: tr('The old key stops working at once. You will have to put the new one in every application.', "L'ancienne clé cesse de marcher tout de suite. Il faudra mettre la nouvelle dans chaque application."),
      action: tr('Renew', 'Renouveler'),
      danger: true,
      run: async () => {
        setSecret((await api.rotateKey(key.id)).key);
        keys.reload();
      },
    });
  const askRevoke = (key: ApiKey) =>
    setQuestion({
      title: tr(`Revoke “${key.name}”?`, `Annuler « ${key.name} » ?`),
      text: tr('The applications that use this key are refused at once. A revoked key cannot be used again.', 'Les applications qui utilisent cette clé sont refusées tout de suite. Une clé annulée ne peut pas être remise en service.'),
      action: tr('Revoke the key', 'Annuler la clé'),
      danger: true,
      run: async () => {
        await api.revokeKey(key.id);
        done(tr('Key revoked', 'Clé annulée'));
        keys.reload();
      },
    });

  return (
    <Page
      title={tr('Access keys', "Clés d'accès")}
      text={tr('Each application that uses your service gets its own key, with its own rights and limits.', 'Chaque application qui utilise votre service reçoit sa clé, avec ses droits et ses limites.')}
      actions={
        <Button variant="primary" onClick={() => setEditing('new')}>
          <Plus /> {tr('Create a key', 'Créer une clé')}
        </Button>
      }
    >
      {keys.error && <Failure text={keys.error} retry={keys.reload} />}
      <Panel flush>
        {!keys.data && keys.loading && <Loading />}
        {keys.data?.length === 0 && (
          <Nothing icon={KeyRound} title={tr('No key yet', "Aucune clé pour l'instant")}>
            {tr('From the first key on, the service asks every application for one, your site included.', 'Dès la première clé, le service en demande une à chaque application, votre site compris.')}
          </Nothing>
        )}
        {!!keys.data?.length && (
          <div className="-mt-px">
            <Rows>
              {keys.data.map((key) => (
                <Row key={key.id} title={key.name} text={<KeyText apiKey={key} />}>
                  <Status tone={key.revokedAt ? 'bad' : 'good'}>{key.revokedAt ? tr('Revoked', 'Annulée') : tr('Active', 'Active')}</Status>
                  <Menu>
                    <MenuTrigger aria-label={tr(`Actions for ${key.name}`, `Actions pour ${key.name}`)} className="w-8 px-0">
                      <Ellipsis className="size-4" />
                    </MenuTrigger>
                    <MenuContent align="end" className="w-48">
                      <MenuItem value="usage" onSelect={() => setUsageOf(key)}>
                        <MenuItemIcon><ChartNoAxesColumn /></MenuItemIcon>
                        {tr('Usage', 'Utilisation')}
                      </MenuItem>
                      {!key.revokedAt && (
                        <>
                          <MenuItem value="edit" onSelect={() => setEditing(key)}>
                            <MenuItemIcon><Pencil /></MenuItemIcon>
                            {tr('Edit', 'Modifier')}
                          </MenuItem>
                          <MenuItem value="rotate" onSelect={() => askRotate(key)}>
                            <MenuItemIcon><RefreshCw /></MenuItemIcon>
                            {tr('Renew', 'Renouveler')}
                          </MenuItem>
                          <MenuSeparator />
                          <MenuItem value="revoke" destructive onSelect={() => askRevoke(key)}>
                            <MenuItemIcon><Trash2 /></MenuItemIcon>
                            {tr('Revoke the key', 'Annuler la clé')}
                          </MenuItem>
                        </>
                      )}
                    </MenuContent>
                  </Menu>
                </Row>
              ))}
            </Rows>
          </div>
        )}
      </Panel>
      {editing && (
        <KeyWindow
          existing={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(created) => {
            setSecret(created);
            keys.reload();
          }}
        />
      )}
      {secret && <SecretWindow secret={secret} onClose={() => setSecret(null)} />}
      {usageOf && (
        <Modal title={tr(`Usage of “${usageOf.name}”`, `Utilisation de « ${usageOf.name} »`)} wide onClose={() => setUsageOf(null)}>
          {() => <Usage keyId={usageOf.id} />}
        </Modal>
      )}
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </Page>
  );
}

function KeyText({ apiKey: key }: { apiKey: ApiKey }) {
  const limits = [
    key.rpm ? tr(`${number(key.rpm)} requests per minute`, `${number(key.rpm)} demandes par minute`) : tr('No limit per minute', 'Sans limite par minute'),
    key.dailyQuota && tr(`${number(key.dailyQuota)} per day`, `${number(key.dailyQuota)} par jour`),
    key.expiresAt && tr(`until ${date(key.expiresAt)}`, `jusqu'au ${date(key.expiresAt)}`),
    `${plural(key.usage.monthRequests, tr('request', 'demande'))} ${tr('in 30 days', 'en 30 jours')}`,
  ];
  return (
    <>
      <span className="block">
        <code className="font-mono text-[12px]">{key.prefix}</code>{' '}
        {key.kind === 'PUBLIC' ? tr('public', 'publique') : tr('secret', 'secrète')},{' '}
        {key.scopes.length ? key.scopes.map((scope) => SCOPES[scope] ?? scope).join(', ').toLowerCase() : tr('all services', 'tous les services')}
      </span>
      <span className="block">{limits.filter(Boolean).join(', ')}</span>
    </>
  );
}

const SecretWindow = ({ secret, onClose }: { secret: string; onClose: () => void }) => (
  <Modal title={tr('Your key', 'Votre clé')} onClose={onClose}>
    {() => (
      <>
        <Notice tone="warn">{tr('Copy it now: the service will never show it again.', 'Copiez-la maintenant : le service ne la montrera plus jamais.')}</Notice>
        <pre tabIndex={0} className="rounded-[10px] bg-muted p-3 font-mono text-[13px] break-all whitespace-pre-wrap select-all">
          {secret}
        </pre>
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => void copy(secret, tr('Key copied', 'Clé copiée'))}>
            <Copy /> {tr('Copy the key', 'Copier la clé')}
          </Button>
        </div>
      </>
    )}
  </Modal>
);

function KeyWindow({ existing, onClose, onSaved }: { existing: ApiKey | null; onClose: () => void; onSaved: (secret: string | null) => void }) {
  return (
    <Modal wide title={existing ? tr(`Edit “${existing.name}”`, `Modifier « ${existing.name} »`) : tr('New key', 'Nouvelle clé')} onClose={onClose}>
      {(close) => <KeyForm existing={existing} close={close} onSaved={onSaved} />}
    </Modal>
  );
}

function KeyForm({ existing, close, onSaved }: { existing: ApiKey | null; close: () => void; onSaved: (secret: string | null) => void }) {
  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<ApiKey['kind']>(existing?.kind ?? 'PUBLIC');
  const [scopes, setScopes] = useState<string[]>(existing?.scopes ?? Object.keys(SCOPES));
  const [origins, setOrigins] = useState(existing?.allowedOrigins.join('\n') ?? '');
  const [rpm, setRpm] = useState(existing ? String(existing.rpm) : '');
  const [quota, setQuota] = useState(existing?.dailyQuota ? String(existing.dailyQuota) : '');
  const [expires, setExpires] = useState(existing?.expiresAt?.slice(0, 10) ?? '');
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    const input: KeyInput = {
      name: name.trim(),
      scopes,
      ...(rpm === '' ? {} : { rpm: Number(rpm) }),
      dailyQuota: Number(quota) || null,
      allowedOrigins: origins.split(/[\n,]/).map((line) => line.trim()).filter(Boolean),
      expiresAt: expires ? new Date(`${expires}T23:59:59`).toISOString() : null,
    };
    try {
      if (existing) {
        await api.updateKey(existing.id, input);
        done(tr('Key saved', 'Clé enregistrée'));
        onSaved(null);
      } else onSaved((await api.createKey({ ...input, kind })).key);
      close();
    } catch (failure) {
      setError(errorText(failure));
    }
  };

  return (
    <form className="grid gap-5">
      <Labeled label={tr('Name', 'Nom')} hint={tr('To recognize the application that uses it.', "Pour reconnaître l'application qui l'utilise.")}>
        {(control) => <Input {...control} required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder={tr('Delivery application', 'Application de livraison')} />}
      </Labeled>
      {!existing && (
        <div className="grid gap-2">
          <SegmentedControl aria-label={tr('Type of key', 'Type de clé')} value={kind} onValueChange={(next) => next && setKind(next as ApiKey['kind'])}>
            <SegmentedControlItem value="PUBLIC">{tr('Public', 'Publique')}</SegmentedControlItem>
            <SegmentedControlItem value="SECRET">{tr('Secret', 'Secrète')}</SegmentedControlItem>
          </SegmentedControl>
          <p className="text-[12px] leading-[1.45] text-muted-foreground">
            {kind === 'PUBLIC'
              ? tr('For a website or a mobile application: anyone can read it there.', "Pour un site ou une application mobile : tout le monde peut l'y lire.")
              : tr('For a server only: it must never be visible.', 'Pour un serveur seulement : elle ne doit jamais être visible.')}
          </p>
        </div>
      )}
      <fieldset className="grid gap-2.5">
        <legend className="mb-2.5 text-[13px] font-medium">{tr('Allowed services', 'Services permis')}</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {Object.entries(SCOPES).map(([id, label]) => (
            <label key={id} className="flex cursor-pointer items-center gap-2.5 text-[13px]">
              <Checkbox checked={scopes.includes(id)} onCheckedChange={(on) => setScopes((all) => (on ? [...all, id] : all.filter((item) => item !== id)))} />
              {label}
            </label>
          ))}
        </div>
        {scopes.length === 0 && (
          <p className="text-[12px] text-muted-foreground">{tr('Nothing chosen: every service is allowed.', 'Aucun choix : tous les services sont permis.')}</p>
        )}
      </fieldset>
      <Labeled label={tr('Allowed websites', 'Sites autorisés')} hint={tr('One per line, such as maps.example.org. Empty: every website.', 'Un par ligne, comme cartes.exemple.org. Vide : tous les sites.')}>
        {(control) => <Textarea {...control} value={origins} onChange={(event) => setOrigins(event.target.value)} />}
      </Labeled>
      <div className="grid gap-5 sm:grid-cols-3">
        <Labeled label={tr('Requests per minute', 'Demandes par minute')} hint={existing ? tr('0: no limit.', '0 : sans limite.') : tr('Empty: the limit of the service. 0: none.', 'Vide : la limite du service. 0 : aucune.')}>
          {(control) => <Input {...control} type="number" min={0} max={MAX_PER_MINUTE} step={1} required={Boolean(existing)} value={rpm} onChange={(event) => setRpm(event.target.value)} />}
        </Labeled>
        <Labeled label={tr('Per day', 'Par jour')} hint={tr('Empty: no limit.', 'Vide : sans limite.')}>
          {(control) => <Input {...control} type="number" min={1} max={MAX_PER_DAY} step={1} value={quota} onChange={(event) => setQuota(event.target.value)} />}
        </Labeled>
        <Labeled label={tr('Valid until', "Valable jusqu'au")} hint={tr('Empty: no end.', 'Vide : sans fin.')}>
          {(control) => <Input {...control} type="date" value={expires} onChange={(event) => setExpires(event.target.value)} />}
        </Labeled>
      </div>
      {error && <Failure text={error} />}
      <div className="flex justify-end gap-2">
        <Button onClick={close}>{tr('Cancel', 'Annuler')}</Button>
        <SubmitButton onSend={save}>{existing ? tr('Save', 'Enregistrer') : tr('Create the key', 'Créer la clé')}</SubmitButton>
      </div>
    </form>
  );
}
