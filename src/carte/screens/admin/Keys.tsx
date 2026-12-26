import { useState } from 'react';
import { Copy, Plus } from 'lucide-react';
import { copy } from '../../components/PointCard';
import { Badge, Button, Chip, Confirm, Dialog, Failure, Field, Loading, Notice, Section, Tabs, toast } from '../../components/ui';
import { admin, type ApiKey, type KeyInput } from '../../lib/admin';
import { date, number, plural } from '../../lib/format';
import { SCOPES } from '../../lib/labels';
import { errorText, settings } from '../../lib/oam';
import { useAsync } from '../../lib/useAsync';
import { UsageSection } from './Summary';
import { tr } from '../../lib/i18n';

export function Keys() {
  const keys = useAsync(() => admin.keys(), []);
  const [editing, setEditing] = useState<ApiKey | 'new' | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ action: 'rotate' | 'revoke'; key: ApiKey } | null>(null);
  const [usageOf, setUsageOf] = useState<string | null>(null);

  const confirm = async () => {
    if (!asking) return;
    try {
      if (asking.action === 'rotate') setSecret((await admin.rotateKey(asking.key.id)).key);
      else await admin.revokeKey(asking.key.id);
      keys.reload();
    } catch (error) {
      toast(errorText(error));
    }
    setAsking(null);
  };

  return (
    <Section title={tr('Access keys', 'Clés d\'accès')} actions={<Button look="main" onClick={() => setEditing('new')}><Plus size={18} aria-hidden /> {tr('Create', 'Créer')}</Button>}>
      {keys.error && <Failure text={keys.error} retry={keys.reload} />}
      {!keys.data && keys.loading && <Loading />}
      {keys.data?.length === 0 && (
        <Notice>{tr('No key for now: in development, the service answers everyone. From the first key on, it will ask every application for one, this one included.', 'Aucune clé pour l\'instant : en développement, le service répond à tout le monde. Dès la première clé créée, il la demandera à chaque application, y compris à celle-ci.')}</Notice>
      )}
      <ul className="stack">
        {keys.data?.map((key) => (
          <li key={key.id} className="option" style={{ display: 'block' }}>
            <div className="row">
              <strong className="grow">{key.name}</strong>
              <Badge tone={key.revokedAt ? 'bad' : 'good'}>{key.revokedAt ? tr('Revoked', 'Annulée') : tr('Active', 'Active')}</Badge>
            </div>
            <p className="hint">
              <code>{key.prefix}</code> · {key.kind === 'PUBLIC' ? tr('public', 'publique') : tr('secret', 'secrète')} · {key.scopes.length ? key.scopes.map((scope) => SCOPES[scope] ?? scope).join(', ') : tr('all services', 'tous les services')}
            </p>
            <p className="hint">
              {key.rpm ? tr(`${number(key.rpm)} requests per minute`, `${number(key.rpm)} demandes par minute`) : tr('No limit per minute', 'Sans limite par minute')}
              {key.dailyQuota ? tr(`, ${number(key.dailyQuota)} per day`, `, ${number(key.dailyQuota)} par jour`) : ''}
              {key.expiresAt ? tr(`, until ${date(key.expiresAt)}`, `, jusqu'au ${date(key.expiresAt)}`) : ''}. {plural(key.usage.monthRequests, tr('request', 'demande'))} {tr('in 30 days.', 'en 30 jours.')}
            </p>
            {!key.revokedAt && (
              <div className="chips">
                <Chip on={false} onClick={() => setEditing(key)}>{tr('Edit', 'Modifier')}</Chip>
                <Chip on={usageOf === key.id} onClick={() => setUsageOf(usageOf === key.id ? null : key.id)}>{tr('Usage', 'Utilisation')}</Chip>
                <Chip on={false} onClick={() => setAsking({ action: 'rotate', key })}>{tr('Renew', 'Renouveler')}</Chip>
                <Chip on={false} onClick={() => setAsking({ action: 'revoke', key })}>{tr('Revoke the key', 'Annuler la clé')}</Chip>
              </div>
            )}
            {usageOf === key.id && <UsageSection keyId={key.id} />}
          </li>
        ))}
      </ul>
      {editing && (
        <KeyForm
          existing={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
          onSaved={(created) => { setEditing(null); setSecret(created); keys.reload(); }}
        />
      )}
      {secret && <NewSecret secret={secret} onClose={() => setSecret(null)} />}
      {asking && (
        <Confirm
          title={asking.action === 'rotate' ? tr(`Renew “${asking.key.name}”?`, `Renouveler « ${asking.key.name} » ?`) : tr(`Revoke “${asking.key.name}”?`, `Annuler « ${asking.key.name} » ?`)}
          text={asking.action === 'rotate' ? tr('The old key will stop working at once. You will have to put the new one in every application.', 'L\'ancienne clé cessera de marcher tout de suite. Il faudra mettre la nouvelle dans chaque application.') : tr('The applications that use this key will be refused at once. A revoked key cannot be used again.', 'Les applications qui utilisent cette clé seront refusées tout de suite. Une clé annulée ne peut pas être remise en service.')}
          action={asking.action === 'rotate' ? tr('Renew', 'Renouveler') : tr('Revoke the key', 'Annuler la clé')} danger onConfirm={() => void confirm()} onClose={() => setAsking(null)}
        />
      )}
    </Section>
  );
}

function NewSecret({ secret, onClose }: { secret: string; onClose: () => void }) {
  const isPublic = secret.startsWith('oam_pk_');
  return (
    <Dialog title={tr('Your key', 'Votre clé')} onClose={onClose}>
      <div className="stack">
        <Notice tone="warn">{tr('Copy it now: the service will never show it again.', 'Copiez-la maintenant : le service ne la montrera plus jamais.')}</Notice>
        <pre>{secret}</pre>
        <div className="row end">
          {isPublic && <Button onClick={() => { settings.set((all) => ({ ...all, apiKey: secret })); toast(tr('This application now uses the key', 'Cette application utilise maintenant la clé')); }}>{tr('Use in this application', 'Utiliser dans cette application')}</Button>}
          <Button look="main" onClick={() => void copy(secret, tr('Key copied', 'Clé copiée'))}><Copy size={18} aria-hidden /> {tr('Copy', 'Copier')}</Button>
        </div>
      </div>
    </Dialog>
  );
}

function KeyForm({ existing, onClose, onSaved }: { existing: ApiKey | null; onClose: () => void; onSaved: (secret: string | null) => void }) {
  const [name, setName] = useState(existing?.name ?? tr('My application', 'Mon application'));
  const [kind, setKind] = useState<ApiKey['kind']>(existing?.kind ?? 'PUBLIC');
  const [scopes, setScopes] = useState<string[]>(existing?.scopes ?? ['tiles', 'styles', 'geocode', 'places', 'routing', 'offline']);
  const [origins, setOrigins] = useState(existing?.allowedOrigins.join('\n') ?? '');
  const [rpm, setRpm] = useState(String(existing?.rpm ?? 600));
  const [quota, setQuota] = useState(existing?.dailyQuota ? String(existing.dailyQuota) : '');
  const [expires, setExpires] = useState(existing?.expiresAt?.slice(0, 10) ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    const input: KeyInput = {
      name: name.trim(), scopes, rpm: Number(rpm) || 0, dailyQuota: Number(quota) || null,
      allowedOrigins: origins.split(/[\n,]/).map((line) => line.trim()).filter(Boolean),
      expiresAt: expires ? new Date(`${expires}T23:59:59`).toISOString() : null,
    };
    try {
      if (existing) {
        await admin.updateKey(existing.id, input);
        onSaved(null);
      } else onSaved((await admin.createKey({ ...input, kind })).key);
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  };
  return (
    <Dialog title={existing ? tr(`Edit “${existing.name}”`, `Modifier « ${existing.name} »`) : tr('New key', 'Nouvelle clé')} onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <Field label={tr('Name', 'Nom')}><input type="text" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder={tr('Delivery application', 'Application de livraison')} /></Field>
        {!existing && (
          <>
            <Tabs<ApiKey['kind']> label={tr('Type of key', 'Type de clé')} value={kind} onChange={setKind} options={[{ id: 'PUBLIC', label: tr('Public', 'Publique') }, { id: 'SECRET', label: tr('Secret', 'Secrète') }]} />
            <p className="hint">{kind === 'PUBLIC' ? tr('For a website or a mobile application: anyone can read it.', 'Pour un site ou une application mobile : tout le monde peut la lire.') : tr('For a server only: it must never be visible.', 'Pour un serveur seulement : elle ne doit jamais être visible.')}</p>
          </>
        )}
        <div className="field">
          <span className="field-label" id="scopes">{tr('Allowed services', 'Services permis')}</span>
          <div className="chips" role="group" aria-labelledby="scopes">
            {Object.entries(SCOPES).map(([id, label]) => (
              <Chip key={id} on={scopes.includes(id)} onClick={() => setScopes((all) => (all.includes(id) ? all.filter((item) => item !== id) : [...all, id]))}>{label}</Chip>
            ))}
          </div>
          {scopes.length === 0 && <span className="hint">{tr('Nothing chosen: every service is allowed.', 'Aucun choix : tous les services sont permis.')}</span>}
        </div>
        <Field label={tr('Allowed websites', 'Sites autorisés')} hint={tr('One per line, for example maps.example.org. Empty: every website.', 'Un par ligne, par exemple cartes.exemple.org. Vide : tous les sites.')}><textarea style={{ minHeight: 70 }} value={origins} onChange={(event) => setOrigins(event.target.value)} /></Field>
        <div className="columns">
          <Field label={tr('Requests per minute', 'Demandes par minute')}><input type="number" min={0} max={1_000_000} value={rpm} onChange={(event) => setRpm(event.target.value)} /></Field>
          <Field label={tr('Per day', 'Par jour')}><input type="number" min={1} placeholder={tr('No limit', 'Sans limite')} value={quota} onChange={(event) => setQuota(event.target.value)} /></Field>
        </div>
        <Field label={tr('Valid until', 'Valable jusqu\'au')}><input type="date" value={expires} onChange={(event) => setExpires(event.target.value)} /></Field>
        {error && <Failure text={error} />}
        <div className="row end"><Button onClick={onClose}>{tr('Close', 'Fermer')}</Button><Button look="main" type="submit" busy={busy}>{tr('Save', 'Enregistrer')}</Button></div>
      </form>
    </Dialog>
  );
}
