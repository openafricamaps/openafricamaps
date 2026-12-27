# Sécurité

## Signaler une faille

N'ouvrez pas d'issue publique. Utilisez « Report a vulnerability » dans l'onglet « Security » du dépôt. Dites ce qui est touché, comment le reproduire et ce qu'un attaquant obtiendrait. Vous recevrez une réponse sous sept jours.

La version corrigée est la dernière publiée.

## Ce qui compte le plus ici

- **Le code de remise**, que seul le client voit. Le livreur ne le reçoit jamais de l'API, et cinq erreurs bloquent la saisie.
- **La position d'un livreur**, visible par ses clients pendant leur livraison, par le commerce concerné et par l'administration.
- **Les adresses et les numéros de téléphone**, montrés seulement à qui livre, et seulement pendant la livraison.
- **Les montants**, calculés par le serveur. Le téléphone ne renvoie que l'identifiant d'un prix annoncé.
- **Les commandes d'un commerce**, invisibles pour les autres commerces.

Le détail des protections, et ce qui reste à la charge de celui qui déploie, est dans [la page Sécurité du wiki](wiki/11-security.md).

## Avant d'ouvrir au public

Changez `JWT_SECRET` et le mot de passe de la base, ne lancez pas `pnpm db:setup` (il crée des comptes de démonstration au mot de passe public), servez tout en `https`, mettez `COOKIE_SECURE=true` dans la console, et signez l'application avec votre propre clé.
