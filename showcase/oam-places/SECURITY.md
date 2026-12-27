# Sécurité

## Signaler une faille

N'ouvrez pas de ticket public. Utilisez le signalement privé du dépôt (onglet « Security », puis « Report a vulnerability »), avec :

- ce que la faille permet ;
- les étapes pour la reproduire ;
- la version ou le commit concerné.

La faille est rendue publique une fois corrigée, avec votre nom si vous le voulez.

## Versions suivies

Seule la dernière version reçoit des correctifs.

## Ce qui protège l'application

Le détail est dans [wiki/11-security.md](wiki/11-security.md) : politique de sécurité du contenu avec nonce, droits vérifiés à chaque action, entrées validées sur le serveur, limites d'envoi, journal des décisions.

## Limites connues

- Aucun e-mail n'est envoyé : l'adresse n'est pas vérifiée, et un mot de passe oublié ne se réinitialise pas seul.
- La limite des lectures est comptée en mémoire, par instance.
- Les limites par adresse IP se fient à `X-Forwarded-For`. Le serveur mandataire doit réécrire cet en-tête.
