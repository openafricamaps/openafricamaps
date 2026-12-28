# Intégration d'OpenAfricaMaps

OAM-Ride utilise les paquets officiels, copiés sans modification dans `vendor/` :

| Paquet | Où | SHA-256 |
| :--- | :--- | :--- |
| `@openafricamaps/sdk` 1.0.0 | API, console, application | `94822c16…10cf` |
| `@openafricamaps/react-native` 1.0.0 | Application | `f0f65884…0fdc` |

Le SDK React Native dépend du SDK JavaScript. Une ligne `overrides`, dans `mobile/pnpm-workspace.yaml`, lui donne notre copie. Aucune partie n'appelle l'API d'OpenAfricaMaps sans passer par un SDK.

## Qui appelle quoi

| Besoin | Fonction du SDK | Fichier |
| :--- | :--- | :--- |
| Carte de l'application | `OamMap` (React Native) | `mobile/src/map/RideMap.native.tsx` |
| Carte de la démonstration web | `OamMap` (`sdk/map`) | `mobile/src/map/RideMap.web.tsx` |
| Carte de la console | `OamMap` (`sdk/map`) | `console/src/components/map/city-map.tsx` |
| Recherche d'un lieu | `useOamSuggestions` | `mobile/src/features/client/search.tsx` |
| Guidage du chauffeur | `useNavigation`, `client.navigation` | `mobile/src/lib/guidance.ts` |
| Conduite simulée | `RouteDrive` | `mobile/src/features/driver/use-duty.ts` |
| Ville sans réseau | `OfflineMaps` | `mobile/src/lib/offline.ts` |
| Trajet et durée du devis | `directions` | `api/src/oam/oam.service.ts` |
| Choix du chauffeur | `matrix` | idem |
| Temps restant | `eta` | idem |
| Adresse d'un point | `reverse` | idem |
| Zone desservie | `geofence` | idem |
| Distance facturée | `mapMatching` | idem |

L'application n'a que la clé publique : carte et recherche. Tout ce qui sert à décider ou à facturer part de notre serveur, avec la clé privée.

## Le guidage passe par notre serveur

`useNavigation` n'exige pas un client complet, seulement un objet qui sait répondre à `navigation`. Nous lui donnons le nôtre, qui interroge `GET /driver/navigation`. Le SDK fait tout le reste : suivre la position, annoncer, voir qu'on a quitté le trajet, en redemander un.

```ts
const guide: NavigationRouteClient = {
  navigation: ({ from, to, mode, destinationName }) =>
    api.get('/driver/navigation', { from: formatCoordinate(from), to: formatCoordinate(to), mode, destinationName }),
};
const navigation = useNavigation(guide, { onAnnouncement, onOffRoute, onArrival });
```

Le guidage n'est ouvert que pendant une course.

## Le plus proche en temps

`matrix` répond en une demande au temps de route de 25 chauffeurs vers un client. À Bamako, un chauffeur à 900 m sur l'autre rive est souvent à quinze minutes. Si le service ne répond pas, la recherche continue avec une estimation à vol d'oiseau, à 5 m/s : mieux vaut un chauffeur approximatif que pas de chauffeur.

## La distance facturée

À l'arrivée, la trace du téléphone est allégée, recalée sur les routes par `mapMatching`, par lots de 100 points, puis mesurée. Le prix final suit cette distance, sans dépasser le prix annoncé de plus de 20 %. Si le recalage s'écarte trop de la trace (moins de 60 % ou plus de 160 %), on garde la trace. Sans trace, on garde le prix annoncé.

## Quand OpenAfricaMaps ne répond pas

| Ce qui manque | Ce que voit la personne |
| :--- | :--- |
| La carte | Le bandeau « La carte ne s'affiche pas ». Le reste de l'écran marche |
| La recherche | « … ne répond pas. Montrez le lieu sur la carte, ou réessayez dans un instant » |
| Le devis | « Pas de prix », et un bouton pour réessayer |
| `matrix` | Rien : la recherche continue à vol d'oiseau |
| `eta` | La durée disparaît, la position reste |
| `mapMatching` | Rien : la trace du téléphone est mesurée |
| `reverse` | Le service d'adresses ne répond pas, mais « le point suffit pour partir » |

L'API attend six secondes, puis répond `503 MAPS_UNAVAILABLE`.

## Défauts et limites du SDK constatés

Constatés avec les versions 1.0.0, contre un serveur local avec les données du Mali. Les numéros servent de référence. Les défauts marqués « corrigé » le sont dans les paquets embarqués aujourd'hui, avec un serveur OpenAfricaMaps à jour.

### 1. Dans un navigateur, `OamClient` échouait à chaque demande (corrigé)

- **Reproduction** : `new OamClient({ baseUrl })` dans une page, puis n'importe quel appel.
- **Effet** : « Failed to execute 'fetch' on 'Window': Illegal invocation ». Le client garde `fetch` dans un champ et l'appelle comme sa propre méthode ; un navigateur refuse. Sous Node et React Native, cela passe.
- **Correction** : le SDK lie `fetch` à la page. Notre option `fetch` est retirée de l'application et de la console.

### 2. `mapMatching` écartait des points en silence (corrigé)

- **Reproduction** : une trace de 3,9 km avec deux positions dans la même seconde. `timestamp` attend des secondes entières, ce que la documentation du type ne dit pas.
- **Effet** : 201 m au lieu de 3 866 m, avec une confiance de 0,98. Si toutes les heures sont égales, `NO_ROUTE_FOUND`.
- **Correction** : le service garde un point par seconde et recale les autres points sans perdre de route. L'API envoie donc toujours les heures. Elle compare encore le résultat à la longueur de la trace, car un signal faible peut aussi le fausser.

### 3. L'autocomplétion ne tient pas compte de la proximité

- **Reproduction** : « aéroport » avec `near` à Bamako.
- **Effet** : Kidal, à 1 200 km, arrive avant Bamako ; « mosquée » donne d'abord Kayes.
- **Contournement** : demander vingt résultats et écarter ceux à plus de 35 km. `OamSearchField` ne permet pas de filtrer : nous utilisons `useOamSuggestions`.
- **Proposition** : un `radius`, et une propriété `filter` sur le champ.

### 4. `useOamSuggestions` ne dit pas s'il cherche encore

- **Effet** : une liste vide veut dire « en cours », « rien trouvé » ou « panne ». Un écran qui s'y fie affiche « Rien trouvé » pendant la frappe.
- **Contournement** : un petit état à côté du hook (`useAnswer`, dans `search.tsx`).
- **Proposition** : rendre `{ suggestions, status }`.

### 5. Le SDK React Native n'a qu'une entrée, qui charge la carte native

- **Effet** : importer un simple hook casse une cible web.
- **Contournement** : un module vide pour trois paquets natifs, dans `metro.config.js`.
- **Proposition** : une entrée `/hooks` sans dépendance native.

### 6. `RouteDrive` n'existe pas dans le SDK JavaScript

- **Effet** : un simulateur sous Node ne peut pas s'en servir. `pnpm simulate` a le sien.
- **Proposition** : le déplacer dans `@openafricamaps/sdk`, il n'a rien de natif.

### 7. Les consignes de `navigation` sont figées

- **Effet** : le texte contient une distance écrite d'avance et tutoie, sans option. Dit trois fois, il annonce trois fois la même distance.
- **Contournement** : reconstruire la phrase depuis la manœuvre (`mobile/src/lib/orders.ts`).
- **Proposition** : une phrase sans distance, et un choix du registre.

### 8. La carte React Native ne signale pas un échec

- **Effet** : `onReady` existe, rien pour une erreur. Un style introuvable laisse un écran gris.
- **Contournement** : sans `onReady` en dix secondes, l'application le dit.
- **Proposition** : `onError`, comme sur le web.

### 9. La carte web impose `position: relative` à son conteneur

- **Effet** : un conteneur placé en `absolute inset-0` perd sa hauteur, et la carte est invisible.
- **Contournement** : une enveloppe placée, et un conteneur de pleine taille dedans.
- **Proposition** : ne poser la règle que si la position est `static`.

### 10. Limites des cartes

- Un repère est un cercle : pas d'icône ni de vue personnalisée. Nos épingles et nos véhicules sont donc des `Marker` de MapLibre, posés dans l'`OamMap`.
- `moveTo` n'accepte pas de marge, alors que `fit` en accepte. Une feuille basse cache donc le point visé.
- Pas d'évènement quand le déplacement de la carte se termine : il manque pour poser un point sous une épingle fixe.
- Sur le web, les crédits restent en bas à gauche.
- L'image `townhall` manque dans les icônes du style : MapLibre écrit un avertissement.

### 11. Limites des services

- `matrix` accepte 25 origines au plus. L'API lui donne donc les 25 chauffeurs les plus proches à vol d'oiseau.
- `geofence` refuse tout champ en plus dans `points`, même un nom.
- `reverse` rend souvent le lieu lui-même comme repère : « Total, près de Total ». Nous l'écartons.
- Les durées en moto et en voiture sont presque identiques, alors qu'une moto passe où une voiture attend.
