# 10. Comptes et rôles

Better Auth gère les comptes, par adresse e-mail et mot de passe. Les sessions sont dans la base, et durent 30 jours.

## Rôles

| Droit | Membre | Modération | Administration |
| --- | :-: | :-: | :-: |
| Contribuer (`contribute`) | oui | oui | oui |
| Répondre aux contributions (`moderate`) | | oui | oui |
| Retirer ou remettre un lieu (`managePlaces`) | | oui | oui |
| Lire les statistiques (`readStatistics`) | | oui | oui |
| Gérer les personnes (`manageUsers`) | | | oui |
| Lire le journal (`readAuditLog`) | | | oui |

La table est dans `src/domain/roles.ts`. Tout nouveau compte est membre : le rôle ne se choisit pas à l'inscription.

## Où le droit est vérifié

```mermaid
sequenceDiagram
  participant N as Navigateur
  participant A as Action ou page
  participant S as session.ts
  participant B as Base
  N->>A: demande, avec le témoin de session
  A->>S: requirePermission('moderate')
  S->>B: session, rôle, suspension
  B-->>S: compte
  alt droit manquant
    S-->>N: refus
  else
    A->>B: écriture
  end
```

- **Actions** : `requirePermission` au début de chacune.
- **Pages d'administration** : `requirePage`. Sans session, on va à la connexion. Sans le droit, la page répond 404.

Le rôle est relu dans la base à chaque demande : un changement s'applique tout de suite.

## La première personne à l'administration

Créez un compte sur le site, puis donnez-lui le rôle dans la base :

```bash
docker compose exec db psql -U oam_places -d oam_places -c "update \"user\" set role = 'admin' where email = 'vous@exemple.org'"
```

Elle nommera les autres depuis « Personnes ».

## Garde-fous

- Personne ne change son propre rôle.
- Il reste toujours au moins un compte actif à l'administration.
- Suspendre un compte ferme ses sessions et empêche sa connexion. Ses contributions restent.

## Mots de passe

10 caractères au moins, 128 au plus, hachés avec scrypt.

Le guide n'envoie aucun e-mail. L'adresse n'est donc pas vérifiée, et il n'y a pas de « mot de passe oublié ». Pour les ajouter, donnez un expéditeur à Better Auth (`sendVerificationEmail`, `sendResetPassword`) dans `src/server/auth.ts`.

## Limites de connexion

En production, par adresse IP : 6 tentatives de connexion par minute, 10 inscriptions par heure.
