# Connexion

Un numéro de téléphone et un mot de passe. Le projet n'envoie pas de SMS et ne fait pas semblant d'en envoyer.

## Deux jetons

| | Jeton court | Jeton long |
| :--- | :--- | :--- |
| Forme | JWT signé HS256 | 32 octets au hasard |
| Durée | 15 minutes | 30 jours |
| Dans la base | non | son empreinte SHA-256 seulement |
| Sert à | appeler l'API, ouvrir le temps réel | en obtenir un neuf, une seule fois |

```mermaid
sequenceDiagram
  participant T as Téléphone
  participant A as API
  T->>A: numéro, mot de passe
  A-->>T: court 1, long 1
  T->>A: long 1
  A-->>T: court 2, long 2
  Note over A: long 1 reste accepté 30 s :<br>sur un réseau faible, la réponse se perd
  T->>A: long 1, une heure après
  Note over A: déjà échangé : sans doute volé.<br>Toute la connexion est fermée
  A-->>T: 401 SIGNED_OUT
```

Le rôle n'est pas cru sur parole : à chaque requête, l'API relit le compte dans la base. Une suspension agit tout de suite, y compris sur le temps réel.

## Où dorment les jetons

| Où | Comment |
| :--- | :--- |
| Android | Stockage chiffré, clé dans le Keystore. La sauvegarde automatique est coupée |
| iOS | Trousseau |
| Version web de l'application | Stockage du navigateur, chiffré par `flutter_secure_storage`. C'est une démonstration, pas une version à publier |
| Console | Cookies `httpOnly`, `sameSite=lax`, `secure` en `https`. Le JavaScript de la page ne les lit pas |

La console donne le jeton court à la page, et lui seul, pour ouvrir le WebSocket : l'API est à une autre adresse. Il expire en moins de quinze minutes.

## Mots de passe

Huit caractères au moins, hachés avec Argon2id (19 Mio, 2 passes), le réglage de l'OWASP. Un numéro inconnu prend le même temps et reçoit la même réponse qu'un mauvais mot de passe. Changer son mot de passe ferme tous les autres appareils.

L'inscription, elle, dit qu'un numéro est déjà pris. C'est un choix : sans SMS, une personne ne comprendrait pas autrement.

## Rôles

| Rôle | Naît | Peut travailler |
| :--- | :--- | :--- |
| `client` | Par l'application | Tout de suite |
| `courier` | Par l'application, avec un dossier | Après validation |
| `merchant` | Par la console | Son commerce est visible après validation |
| `admin` | Par une commande sur le serveur | Tout de suite |

Aucune route ne crée d'administrateur. Le premier se crée sur le serveur ; le mot de passe passe par l'environnement pour ne pas rester dans l'historique :

```bash
ADMIN_NAME="…" ADMIN_PHONE="…" ADMIN_PASSWORD="…" pnpm -C api admin:create
```

Dans l'image Docker : `node dist/create-admin.js`.
