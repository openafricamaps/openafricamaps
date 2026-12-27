# Sécurité

## Signaler une faille

N'ouvrez pas d'issue publique. Utilisez « Report a vulnerability » dans l'onglet « Security » du dépôt. Dites ce qui est touché, comment le reproduire et ce qu'un attaquant obtiendrait. Vous recevrez une réponse sous sept jours.

La version corrigée est la dernière publiée.

## Ce qui compte le plus ici

- La position d'un chauffeur, visible seulement par lui, par son client pendant la course et par l'administration.
- Les numéros de téléphone, échangés seulement pendant la course.
- Le prix, calculé par le serveur seulement.
- Les courses, qu'un seul chauffeur peut prendre.

Le détail des protections, et ce qui reste à la charge de celui qui déploie, est dans [la page Sécurité du wiki](wiki/11-security.md).

## Avant d'ouvrir au public

Changez `JWT_SECRET` et le mot de passe de la base, ne lancez pas `pnpm db:seed`, servez tout en `https`, et mettez `COOKIE_SECURE=true` dans la console.
