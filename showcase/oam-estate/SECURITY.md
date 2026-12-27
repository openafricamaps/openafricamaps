# Sécurité

## Signaler une faille

N'ouvrez pas d'issue publique. Utilisez « Report a vulnerability » dans l'onglet « Security » du dépôt. Dites ce qui est touché, comment le reproduire et ce qu'un attaquant obtiendrait. Vous recevrez une réponse sous sept jours.

La version corrigée est la dernière publiée.

## Ce qui compte le plus ici

- **La vraie position d'un bien** quand l'annonceur la veut approximative. Elle ne sort du serveur que pour lui et pour l'équipe de relecture. Cela vaut aussi pour le repère, le Plus Code et l'arrivée d'un trajet.
- **`APP_SECRET`** : il fixe le décalage des positions approximatives et protège les codes de connexion. S'il fuit, les vraies positions se recalculent.
- **Les numéros de téléphone** : jamais dans la liste ni dans la fiche. Il faut un compte, et le nombre de demandes est limité.
- **La position cachée dans une photo** : retirée par le téléphone, puis encore par le serveur.
- **Les conversations** : celles des autres répondent « n'existe pas ». L'équipe de relecture ne les lit pas.
- **Les annonces non publiées** : visibles par leur auteur et par l'équipe seulement.

Le détail des protections, et ce qui reste à la charge de celui qui déploie, est dans [la page Sécurité du wiki](wiki/11-security.md).

## Avant d'ouvrir au public

Mettez `ESTATE_ENV=production` : le serveur refuse alors de démarrer sans passerelle SMS et sans un `APP_SECRET` à vous. Changez le mot de passe de la base, ne lancez pas `demo`, servez tout en `https`, mettez `COOKIE_SECURE=true` dans la console, et signez les applications avec votre propre clé.
