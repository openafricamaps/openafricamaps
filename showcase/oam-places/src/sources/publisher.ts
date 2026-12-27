import type { Place } from '@/domain/place';

/**
 * Point d'extension : envoyer les contributions acceptées vers le service
 * Places d'OpenAfricaMaps.
 *
 * L'API Places est en lecture seule pour une application : le SDK n'a aucune
 * méthode d'écriture, et les lieux propres à une installation s'ajoutent par
 * l'administration du serveur. Rien n'est donc envoyé aujourd'hui, et rien ne
 * fait semblant de l'être : `keepLocal` rend `sent: false`, et le guide sert
 * lui-même ces lieux.
 *
 * Le jour où l'API accepte l'écriture : écrire un `PlacePublisher` qui
 * l'appelle, et le nommer à la place de `keepLocal` dans `publisher()`. Il est
 * appelé après chaque acceptation, une fois la base à jour.
 */
export interface PlacePublisher {
  publish(place: Place): Promise<PublishResult>;
}

export type PublishResult =
  | { sent: true; oamId: string }
  | { sent: false; reason: 'read_only' | 'refused'; detail?: string };

export const keepLocal: PlacePublisher = {
  publish: async () => ({ sent: false, reason: 'read_only' }),
};

export function publisher(): PlacePublisher {
  return keepLocal;
}
