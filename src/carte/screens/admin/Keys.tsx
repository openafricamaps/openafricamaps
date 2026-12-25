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
    <Section title="Clés d'accès" actions={<Button look="main" onClick={() => setEditing('new')}><Plus size={18} aria-hidden /> Créer</Button>}>
      {keys.error && <Failure text={keys.error} retry={keys.reload} />}
      {!keys.data && keys.loading && <Loading />}
      {keys.data?.length === 0 && (
        <Notice>Aucune clé pour l'instant : en développement, le service répond à tout le monde. Dès la première clé créée, il la demandera à chaque application, y compris à celle-ci.</Notice>
      )}
      <ul className="stack">
        {keys.data?.map((key) => (
          <li key={key.id} className="option" style={{ display: 'block' }}>
            <div className="row">
              <strong className="grow">{key.name}</strong>
              <Badge tone={key.revokedAt ? 'bad' : 'good'}>{key.revokedAt ? 'Annulée' : 'Active'}</Badge>
            </div>
            <p className="hint">
              <code>{key.prefix}</code> · {key.kind === 'PUBLIC' ? 'publique' : 'secrète'} · {key.scopes.length ? key.scopes.map((scope) => SCOPES[scope] ?? scope).join(', ') : 'tous les services'}
            </p>
            <p className="hint">
              {key.rpm ? `${number(key.rpm)} demandes par minute` : 'Sans limite par minute'}
              {key.dailyQuota ? `, ${number(key.dailyQuota)} par jour` : ''}
              {key.expiresAt ? `, jusqu'au ${date(key.expiresAt)}` : ''}. {plural(key.usage.monthRequests, 'demande')} en 30 jours.
            </p>
            {!key.revokedAt && (
              <div className="chips">
                <Chip on={false} onClick={() => setEditing(key)}>Modifier</Chip>
                <Chip on={usageOf === key.id} onClick={() => setUsageOf(usageOf === key.id ? null : key.id)}>Utilisation</Chip>
                <Chip on={false} onClick={() => setAsking({ action: 'rotate', key })}>Renouveler</Chip>
                <Chip on={false} onClick={() => setAsking({ action: 'revoke', key })}>Annuler la clé</Chip>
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
          title={asking.action === 'rotate' ? `Renouveler « ${asking.key.name} » ?` : `Annuler « ${asking.key.name} » ?`}
          text={asking.action === 'rotate' ? "L'ancienne clé cessera de marcher tout de suite. Il faudra mettre la nouvelle dans chaque application." : 'Les applications qui utilisent cette clé seront refusées tout de suite. Une clé annulée ne peut pas être remise en service.'}
          action={asking.action === 'rotate' ? 'Renouveler' : 'Annuler la clé'} danger onConfirm={() => void confirm()} onClose={() => setAsking(null)}
        />
      )}
    </Section>
  );
}

function NewSecret({ secret, onClose }: { secret: string; onClose: () => void }) {
  const isPublic = secret.startsWith('oam_pk_');
  return (
    <Dialog title="Votre clé" onClose={onClose}>
      <div className="stack">
        <Notice tone="warn">Copiez-la maintenant : le service ne la montrera plus jamais.</Notice>
        <pre>{secret}</pre>
        <div className="row end">
          {isPublic && <Button onClick={() => { settings.set((all) => ({ ...all, apiKey: secret })); toast('Cette application utilise maintenant la clé'); }}>Utiliser dans cette application</Button>}
          <Button look="main" onClick={() => void copy(secret, 'Clé copiée')}><Copy size={18} aria-hidden /> Copier</Button>
        </div>
      </div>
    </Dialog>
  );
}

function KeyForm({ existing, onClose, onSaved }: { existing: ApiKey | null; onClose: () => void; onSaved: (secret: string | null) => void }) {
  const [name, setName] = useState(existing?.name ?? 'Mon application');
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
    <Dialog title={existing ? `Modifier « ${existing.name} »` : 'Nouvelle clé'} onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <Field label="Nom"><input type="text" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="Application de livraison" /></Field>
        {!existing && (
          <>
            <Tabs<ApiKey['kind']> label="Type de clé" value={kind} onChange={setKind} options={[{ id: 'PUBLIC', label: 'Publique' }, { id: 'SECRET', label: 'Secrète' }]} />
            <p className="hint">{kind === 'PUBLIC' ? 'Pour un site ou une application mobile : tout le monde peut la lire.' : 'Pour un serveur seulement : elle ne doit jamais être visible.'}</p>
          </>
        )}
        <div className="field">
          <span className="field-label" id="scopes">Services permis</span>
          <div className="chips" role="group" aria-labelledby="scopes">
            {Object.entries(SCOPES).map(([id, label]) => (
              <Chip key={id} on={scopes.includes(id)} onClick={() => setScopes((all) => (all.includes(id) ? all.filter((item) => item !== id) : [...all, id]))}>{label}</Chip>
            ))}
          </div>
          {scopes.length === 0 && <span className="hint">Aucun choix : tous les services sont permis.</span>}
        </div>
        <Field label="Sites autorisés" hint="Un par ligne, par exemple cartes.exemple.org. Vide : tous les sites."><textarea style={{ minHeight: 70 }} value={origins} onChange={(event) => setOrigins(event.target.value)} /></Field>
        <div className="columns">
          <Field label="Demandes par minute"><input type="number" min={0} max={1_000_000} value={rpm} onChange={(event) => setRpm(event.target.value)} /></Field>
          <Field label="Par jour"><input type="number" min={1} placeholder="Sans limite" value={quota} onChange={(event) => setQuota(event.target.value)} /></Field>
        </div>
        <Field label="Valable jusqu'au"><input type="date" value={expires} onChange={(event) => setExpires(event.target.value)} /></Field>
        {error && <Failure text={error} />}
        <div className="row end"><Button onClick={onClose}>Fermer</Button><Button look="main" type="submit" busy={busy}>Enregistrer</Button></div>
      </form>
    </Dialog>
  );
}
