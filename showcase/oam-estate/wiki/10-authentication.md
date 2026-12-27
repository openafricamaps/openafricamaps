# Connexion et droits

Un compte est un numéro de téléphone. Un code par SMS remplace le mot de passe : au Mali, tout le monde a un numéro, peu de gens lisent leurs courriels.

```mermaid
sequenceDiagram
  participant P as Personne
  participant A as Application
  participant S as Serveur
  P->>A: 70 12 34 56
  A->>S: POST /v1/sign-in/code
  S-->>P: SMS : 482913
  S-->>A: newcomer: true
  P->>A: 482913, et son nom si le numéro est nouveau
  A->>S: POST /v1/sign-in
  S-->>A: jeton, et la personne
```

## Le code

Six chiffres, valable dix minutes, cinq essais, une seule fois. Un nouveau code annule l'ancien. Quarante-cinq secondes entre deux demandes, huit par jour et par numéro, vingt demandes ou essais par dix minutes et par adresse.

Il est gardé sous forme de HMAC avec `APP_SECRET` : une copie de la base ne donne pas les codes en cours.

Avec `SMS_MODE=screen`, aucun SMS ne part. Le code revient dans la réponse, et l'application écrit « Démonstration : aucun SMS n'est envoyé ». Le serveur refuse ce réglage en production.

## La session

Un jeton de 256 bits tiré au hasard. La base n'en garde que l'empreinte. La session dure soixante jours et se prolonge tant qu'elle sert. Se déconnecter, être suspendu ou effacer son compte la ferme aussitôt.

| Où | Rangement du jeton |
| :--- | :--- |
| Android | Fichier de l'application, chiffré en AES-GCM par une clé du Keystore. Exclu des sauvegardes |
| iOS | Trousseau, lisible sur ce téléphone seulement, une fois déverrouillé |
| Console | Cookie `httpOnly`, `SameSite=Strict`, `Secure` en `https`. Le navigateur ne lit jamais le jeton |

## Les rôles

| | Visite | Compte | Relecture | Administration |
| :--- | :-: | :-: | :-: | :-: |
| Chercher et lire | ✓ | ✓ | ✓ | ✓ |
| Écrire, voir un numéro, signaler, publier | | ✓ | ✓ | ✓ |
| Voir la vraie position d'un bien | | les siens | ✓ | ✓ |
| Relire, retirer, traiter un signalement | | | ✓ | ✓ |
| Suspendre un compte ordinaire | | | ✓ | ✓ |
| Suspendre un membre de l'équipe, donner un rôle | | | | ✓ |

Personne ne change son propre rôle, ni ne se suspend. Le dernier administrateur ne peut pas effacer son compte. Le premier se nomme en ligne de commande : `admin <numéro>`.

## Effacer son compte

Depuis l'application, sans rien demander à personne. Les annonces, leurs photos, les favoris, les conversations, les signalements et le numéro disparaissent. Il reste une ligne sans nom ni numéro, pour que le journal de relecture garde un sens.
