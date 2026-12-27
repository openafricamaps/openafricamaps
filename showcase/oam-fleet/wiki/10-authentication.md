# Authentification

## Les personnes

Une session, dans un cookie `HttpOnly` et `SameSite=Lax`, gardée dans la base. Elle expire après huit heures sans activité, sauf « Rester connecté ».

- **Inscription** : crée une organisation et son propriétaire.
- **Invitation** : un propriétaire ou un gestionnaire invite une adresse, avec un rôle. Le lien sert une fois, pendant sept jours. Il part par e-mail, et s'affiche pour être envoyé autrement.
- **Mot de passe** : dix caractères au moins, avec des lettres et des chiffres. Haché avec bcrypt.
- **Mot de passe oublié** : un lien par e-mail. La réponse est la même que l'adresse existe ou non.
- **Essais** : cinq erreurs, puis une minute d'attente, par adresse et par machine.
- **Suspension** : la personne perd ses sessions aussitôt. Un écran déjà ouvert sur le direct revient à la connexion à sa prochaine vérification, une minute plus tard au plus.

## Les rôles

| Droit | Propriétaire | Gestionnaire | Répartiteur | Lecture seule |
| :--- | :---: | :---: | :---: | :---: |
| Consulter | ✓ | ✓ | ✓ | ✓ |
| Dessiner les zones | ✓ | ✓ | ✓ | |
| Traiter les alertes | ✓ | ✓ | ✓ | |
| Affecter les chauffeurs | ✓ | ✓ | ✓ | |
| Suivre les incidents | ✓ | ✓ | ✓ | |
| Véhicules, chauffeurs, boîtiers | ✓ | ✓ | | |
| Documents | ✓ | ✓ | | |
| Équipe et journal | ✓ | ✓ | | |
| Réglages de l'organisation | ✓ | | | |

La table est dans `app/Enums/Role.php`, et nulle part ailleurs. Un gestionnaire ne peut ni nommer un propriétaire ni toucher à l'un d'eux, et personne ne change son propre rôle : il reste donc toujours un propriétaire.

Le droit est vérifié **dans l'action**, pas seulement dans le menu. `PermissionsTest` appelle chaque action avec chaque rôle.

## Les boîtiers

Un jeton de quarante caractères au hasard, précédé de `oamf_`. La base n'en garde que l'empreinte SHA-256 : il est montré une fois, puis ne peut qu'être changé. Un nouveau jeton rend l'ancien inutile aussitôt. Un véhicule a un seul boîtier actif.

## Le direct

Écouter une organisation demande une session ouverte dans cette organisation. Reverb vérifie l'origine du site, et l'application signe l'accès au canal privé.
