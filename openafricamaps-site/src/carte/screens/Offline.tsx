import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { OfflinePack } from '@openafricamaps/sdk';
import { Badge, Button, Confirm, Failure, IconButton, Loading, Notice, Page, Section, toast } from '../components/ui';
import { bytes, date, number } from '../lib/format';
import { errorText, oam } from '../lib/oam';
import { closePack, deletePack, downloadPack, openedPack, openPack, savedPacks, type SavedPack } from '../lib/offline';
import { useAsync } from '../lib/useAsync';
import { tr } from '../lib/i18n';

export function Offline() {
  const opened = openedPack.use();
  const saved = useAsync(savedPacks, []);
  const available = useAsync(() => oam().offlinePacks().then(({ data }) => data), []);
  const [progress, setProgress] = useState<{ id: string; ratio: number } | null>(null);
  const [removing, setRemoving] = useState<SavedPack | null>(null);

  const get = async (pack: OfflinePack) => {
    setProgress({ id: pack.id, ratio: 0 });
    try {
      await downloadPack(pack, (ratio) => setProgress({ id: pack.id, ratio }));
      saved.reload();
      toast(tr(`${pack.name} is available offline`, `${pack.name} est disponible hors ligne`));
    } catch (error) {
      toast(errorText(error));
    } finally {
      setProgress(null);
    }
  };
  const open = async (pack: SavedPack) => {
    try {
      await openPack(pack);
    } catch {
      toast(tr('This map cannot be opened. Delete it, then download it again.', 'Cette carte ne peut pas être ouverte. Supprimez-la, puis téléchargez-la de nouveau.'));
    }
  };

  return (
    <Page title={tr('Offline', 'Hors ligne')}>
      <p className="hint">{tr('A downloaded map lets you find your way and look for a place without a connection. Routes need the service.', 'Une carte téléchargée permet de se repérer et de chercher un lieu sans connexion. Les trajets ont besoin du service.')}</p>
      {opened && (
        <Notice>
          {tr('You are using the map “', 'Vous utilisez la carte « ')}{opened.pack.meta.name}{tr('”.', ' ».')}
          <button type="button" className="link" onClick={closePack}>{tr('Back to the service', 'Revenir au service')}</button>
        </Notice>
      )}
      <Section title={tr('On this device', 'Sur cet appareil')}>
        {saved.error && <Failure text={saved.error} retry={saved.reload} />}
        {saved.data?.length === 0 && <p className="hint">{tr('No downloaded map.', 'Aucune carte téléchargée.')}</p>}
        <ul className="stack">
          {saved.data?.map((pack) => (
            <li key={pack.meta.id} className="row">
              <span className="grow">
                <span className="title">{pack.meta.name}</span>
                <span className="subtitle">{bytes(pack.tiles.size + (pack.search?.size ?? 0))}{tr(', from', ', du')} {date(pack.meta.createdAt)}</span>
              </span>
              {opened?.pack.meta.id === pack.meta.id ? <Badge tone="good">{tr('In use', 'Utilisée')}</Badge> : <Button look="main" onClick={() => void open(pack)}>{tr('Use', 'Utiliser')}</Button>}
              <IconButton label={tr(`Delete ${pack.meta.name}`, `Supprimer ${pack.meta.name}`)} onClick={() => setRemoving(pack)}><Trash2 size={18} /></IconButton>
            </li>
          ))}
        </ul>
      </Section>
      <Section title={tr('To download', 'À télécharger')}>
        {available.error && <Failure text={available.error} retry={available.reload} />}
        {available.loading && <Loading />}
        {available.data?.length === 0 && (
          <Notice>
            {tr('The service does not offer any map yet. In the OpenAfricaMaps folder, create one with the command', 'Le service ne propose pas encore de carte. Dans le dossier d\'OpenAfricaMaps, créez-en une avec la commande')}{' '}
            <code>node dist/cli/oam.js offline-pack bamako --bbox -8.12,12.53,-7.87,12.73 --name Bamako</code>
          </Notice>
        )}
        <ul className="stack">
          {available.data?.map((pack) => {
            const mine = saved.data?.find((item) => item.meta.id === pack.id);
            const current = mine?.meta.sha256 === pack.sha256;
            return (
              <li key={pack.id} className="stack">
                <div className="row">
                  <span className="grow">
                    <span className="title">{pack.name}</span>
                    <span className="subtitle">
                      {bytes(pack.sizeBytes + (pack.search?.sizeBytes ?? 0))}
                      {pack.search && tr(`, ${number(pack.search.counts.places)} places and ${number(pack.search.counts.streets)} streets`, `, ${number(pack.search.counts.places)} lieux et ${number(pack.search.counts.streets)} rues`)}
                    </span>
                  </span>
                  {current ? <Badge tone="good">{tr('Up to date', 'À jour')}</Badge> : (
                    <Button busy={progress?.id === pack.id} disabled={progress !== null} onClick={() => void get(pack)}>{mine ? tr('Update', 'Mettre à jour') : tr('Download', 'Télécharger')}</Button>
                  )}
                </div>
                {progress?.id === pack.id && (
                  <div className="progress" role="progressbar" aria-label={tr('Download', 'Téléchargement')} aria-valuenow={Math.round(progress.ratio * 100)}><i style={{ width: `${progress.ratio * 100}%` }} /></div>
                )}
              </li>
            );
          })}
        </ul>
      </Section>
      {removing && (
        <Confirm
          title={tr(`Delete ${removing.meta.name}?`, `Supprimer ${removing.meta.name} ?`)} text={tr('The map will be erased from this device. You will be able to download it again.', 'La carte sera effacée de cet appareil. Vous pourrez la télécharger de nouveau.')} action={tr('Delete', 'Supprimer')} danger
          onClose={() => setRemoving(null)}
          onConfirm={() => void deletePack(removing.meta.id).then(() => { setRemoving(null); saved.reload(); }, (error: unknown) => toast(errorText(error)))}
        />
      )}
    </Page>
  );
}
