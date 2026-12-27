import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { View } from 'react-native';
import { Button } from '@/design/button';
import { Checker } from '@/design/checker';
import { Notice, Skeleton } from '@/design/feedback';
import { Text } from '@/design/text';
import {
  downloadArea,
  findArea,
  findPack,
  offlineAvailable,
  removeArea,
  stopDownload,
  useOffline,
} from '@/lib/offline';
import { Screen } from './screen';

const megabytes = (bytes: number) =>
  `${(bytes / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} Mo`;

/** Bamako dans le téléphone : la carte et la recherche, sans réseau ni forfait. */
export function OfflineMapScreen() {
  const { area, progress } = useOffline();
  const pack = useQuery({ queryKey: ['pack'], queryFn: findPack, enabled: offlineAvailable && !area });
  const download = useMutation({ mutationFn: downloadArea });
  const remove = useMutation({ mutationFn: removeArea });
  useEffect(() => void findArea().catch(() => undefined), []);

  if (!offlineAvailable) {
    return (
      <Screen title="Carte hors connexion">
        <Notice icon="map">
          La carte hors connexion s’enregistre dans l’application Android ou iOS. Un navigateur ne sait pas la garder.
        </Notice>
      </Screen>
    );
  }

  return (
    <Screen
      title="Carte hors connexion"
      footer={
        progress !== null ? (
          <Button kind="plain" label="Arrêter" onPress={stopDownload} />
        ) : area ? (
          <Button kind="danger" label="Effacer du téléphone" busy={remove.isPending} onPress={() => remove.mutate()} />
        ) : (
          <Button
            icon="download"
            label="Télécharger Bamako"
            disabled={!pack.data}
            onPress={() => download.mutate()}
          />
        )
      }
    >
      <Text>
        Sans réseau, la carte de Bamako et la recherche des lieux restent dans le téléphone. Le prix et la commande,
        eux, demandent le réseau.
      </Text>
      {progress !== null ? (
        <View>
          <Checker progress={progress} label="Téléchargement" />
          <Text as="small" tone="muted">{`${Math.round(progress * 100)} %`}</Text>
        </View>
      ) : area ? (
        <Notice icon="done">{`${area.pack.name} est dans votre téléphone.`}</Notice>
      ) : pack.isPending ? (
        <Skeleton width="50%" />
      ) : pack.data ? (
        <Text as="strong">{megabytes(pack.data.sizeBytes + (pack.data.search?.sizeBytes ?? 0) + 3_000_000)}</Text>
      ) : (
        <Notice tone="danger" action={{ label: 'Réessayer', onPress: () => void pack.refetch() }}>
          La carte n’est pas disponible pour le moment.
        </Notice>
      )}
      {download.isError && progress === null && (
        <Notice tone="danger">Le téléchargement s’est arrêté. Ce qui est reçu est gardé : reprenez quand vous voulez.</Notice>
      )}
    </Screen>
  );
}
