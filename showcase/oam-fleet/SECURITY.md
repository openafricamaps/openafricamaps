# Sécurité

## Signaler une faille

N'ouvrez pas d'issue publique. Utilisez « Report a vulnerability » dans l'onglet « Security » du dépôt. Dites ce qui est touché, comment le reproduire et ce qu'un attaquant obtiendrait. Vous recevrez une réponse sous sept jours.

La version corrigée est la dernière publiée.

## Ce qui compte le plus ici

- **La frontière entre deux organisations.** Une page, un fichier, une alerte en direct ou une tâche ne doit jamais montrer la flotte d'une autre.
- **Les déplacements des chauffeurs.** Une position dit où une personne se trouve. Elle est gardée le temps réglé par l'organisation, puis effacée.
- **Les jetons des boîtiers**, montrés une fois et gardés sous forme d'empreinte. Un jeton n'écrit que pour son véhicule, et ne lit rien d'autre.
- **Les rôles**, vérifiés par le serveur à chaque action, pas seulement dans les menus.
- **Les fichiers joints**, gardés hors du site public et servis seulement à l'organisation.

Le détail des protections, et ce qui reste à la charge de celui qui déploie, est dans [la page Sécurité du wiki](wiki/11-security.md).

## Avant d'ouvrir au public

Donnez votre propre `APP_KEY`, changez le mot de passe de la base et `REVERB_APP_SECRET`, servez tout en `https` avec `SESSION_SECURE_COOKIE=true`, réglez `REVERB_ALLOWED_ORIGINS`, et ne lancez pas `db:seed` : il crée des comptes au mot de passe public. En production, il refuse de lui-même.
