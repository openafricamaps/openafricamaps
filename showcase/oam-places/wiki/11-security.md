# 11. Sécurité

Pour signaler une faille, voir [SECURITY.md](../SECURITY.md).

## Politique de sécurité du contenu

`src/proxy.ts` la pose sur chaque page, avec un nonce neuf.

| Directive | Valeur | Raison |
| --- | --- | --- |
| `script-src` | `'self' 'nonce-…' 'strict-dynamic'` | Aucun script ajouté à la page ne s'exécute |
| `style-src` | `'self' 'unsafe-inline'` | Les composants posent des positions et des tailles calculées |
| `connect-src`, `img-src` | le site et OpenAfricaMaps | Tuiles, style et icônes de la carte |
| `worker-src` | `'self' blob:` | MapLibre dessine dans un worker |
| `frame-ancestors` | `'none'` | Le site ne s'affiche pas dans un autre |

S'y ajoutent `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` (position seulement), `X-Frame-Options`, et HSTS quand `APP_URL` est en `https://`.

## Entrées

Chaque action et chaque route valide ses paramètres avec Zod, sur le serveur. Les formulaires affichent les erreurs, mais n'en décident pas.

- Un site web n'est accepté qu'en `http` ou `https` : pas de lien `javascript:`.
- Les requêtes SQL sont paramétrées par Drizzle.
- Le texte des personnes est affiché par React, qui l'échappe. Les données structurées échappent `<`.
- L'adresse de retour après connexion ne peut pas mener à un autre site.

## Droits

Vérifiés sur le serveur, à chaque action et à chaque page d'administration. Voir [Comptes et rôles](10-authentication.md).

Les actions n'acceptent que les demandes venues du site : Next.js compare l'origine, et les témoins de connexion sont `HttpOnly` et `SameSite=Lax`.

## Limites

| Quoi | Limite | Compté |
| --- | --- | --- |
| Contributions | 12 par heure et par compte | Dans la base |
| Connexions | 6 par minute et par adresse IP | Dans la base |
| Inscriptions | 10 par heure et par adresse IP | Dans la base |
| Lectures de `/api` | 120 par minute et par adresse IP | En mémoire, par instance |

Les adresses IP viennent de `X-Forwarded-For`. **Le serveur mandataire doit réécrire cet en-tête**, sinon une personne peut le choisir et contourner les limites. La variable `E2E`, réservée aux parcours, coupe la limite des connexions : elle ne doit pas exister en production.

## Secrets

`.env` n'est pas suivi par Git. La clé privée d'OpenAfricaMaps ne sort pas du serveur : elle n'est lue que par des modules marqués `server-only`. La clé publique est visible de tous, par nature ; limitez-la à votre domaine.

## Vie privée

- La position sert à la recherche ou au trajet demandé, et n'est pas enregistrée dans la base. « Autour de moi » l'écrit dans l'adresse de la page, arrondie à une dizaine de mètres : elle est donc dans un lien partagé, et peut l'être dans les journaux du serveur mandataire.
- La session garde l'adresse IP et le navigateur, pour 30 jours.
- Aucun outil de mesure, aucune police ni aucun script venus d'ailleurs.
- La carte est demandée à OpenAfricaMaps, qui voit donc l'adresse IP du navigateur.

## Ce qui reste à la charge de qui installe

HTTPS, les sauvegardes, la limitation générale du trafic, et la mise à jour des dépendances.
