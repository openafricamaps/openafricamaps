# Authentification

Un numéro de téléphone et un mot de passe. Il n'y a pas de code par SMS : l'application n'en simule pas, elle dit simplement que le numéro n'est pas vérifié.

```mermaid
sequenceDiagram
  participant P as Application
  participant A as API
  participant B as Base
  P->>A: numéro et mot de passe
  A->>B: compare l'empreinte Argon2id
  A-->>P: jeton court (15 min) et jeton de renouvellement (30 jours)
  P->>A: demande avec le jeton court
  A->>B: relit le compte
  A-->>P: réponse
  Note over P,A: Le jeton court expire
  P->>A: jeton de renouvellement
  A->>B: l'échange contre un neuf, l'ancien ne sert plus
  A-->>P: deux jetons neufs
```

## Deux jetons

**Le jeton court** est un JWT signé (HS256), valable quinze minutes. Il dit seulement qui vous êtes. Le rôle et la suspension sont relus dans la base à chaque demande : une suspension agit tout de suite, sans attendre l'expiration.

**Le jeton de renouvellement** est une suite aléatoire, valable trente jours. La base n'en garde que l'empreinte SHA-256. Chaque usage le remplace.

## Un jeton volé

Les jetons nés d'une même connexion forment une famille. Si un jeton déjà échangé revient, quelqu'un l'a copié : toute la famille est annulée, et les deux doivent se reconnecter.

Une exception de trente secondes : un téléphone qui perd le réseau pendant l'échange n'a pas reçu la réponse, et réessaie de bonne foi.

## Où ils sont gardés

| Partie | Endroit |
| :--- | :--- |
| Android, iOS | Le stockage chiffré du système (`expo-secure-store`) |
| Démonstration web | `sessionStorage` : une session par onglet, perdue à sa fermeture |
| Console | Deux cookies `httpOnly`, que le JavaScript de la page ne lit pas |

La console renouvelle ses jetons dans `src/proxy.ts`, avant de construire la page. Pour le temps réel, la page demande le jeton court à `/api/live` ; elle ne voit jamais l'autre.

## Les rôles

| Rôle | Entre dans l'application | Entre dans la console |
| :--- | :---: | :---: |
| `client` | oui | non |
| `driver` | oui | non |
| `admin` | non | oui |

On ne devient pas administrateur par l'inscription. Le premier compte se crée sur le serveur : voir [Déploiement](13-deployment.md#le-premier-administrateur).

## Mot de passe oublié

Il n'y a pas de réinitialisation : sans SMS ni e-mail vérifié, elle ouvrirait une porte à n'importe qui. Avant une vraie mise en service, ajoutez la vérification du numéro par un opérateur, puis la réinitialisation par le même chemin.
