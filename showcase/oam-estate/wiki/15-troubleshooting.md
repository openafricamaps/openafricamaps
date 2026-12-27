# Dépannage

## Serveur

**« La variable … manque ».** Copiez `server/.env.example` vers `server/.env`, et lancez depuis `server/`.

**« SMS_MODE=screen donne le code à n'importe qui ».** Vous êtes en production sans passerelle SMS. C'est voulu.

**`Connection refused` au démarrage.** La base n'est pas là : `docker compose up -d --wait db`. Si le port 5545 est pris, changez-le dans `docker-compose.yml` et dans `DATABASE_URL`.

**Flyway refuse de démarrer.** Une migration déjà lancée a été modifiée. Remettez-la, et ajoutez-en une nouvelle.

**« La démonstration est déjà là ».** Elle ne se remplit qu'une fois. Pour recommencer, et tout perdre : `docker compose down -v`.

**« Trop de demandes » pendant un essai.** Vingt demandes de code ou connexions par dix minutes et par adresse. Attendez, ou redémarrez le serveur.

**Tout le monde partage la même limite.** Derrière un proxy, mettez `TRUST_PROXY=true`.

## Cartes

**La carte est vide.** L'appareil ne joint pas OpenAfricaMaps. Ouvrez l'adresse de la carte suivie de `/maps/styles/light` dans le navigateur du même appareil.

**« La carte ne répond pas » pour un trajet, alors que la carte s'affiche.** Le serveur d'OAM-Estate ne joint pas OpenAfricaMaps, ou sa clé n'a pas le droit `routing`. Dans un conteneur, `localhost` n'est pas votre machine : voir `DOCKER_OAM_URL`.

**Un bien n'a pas de quartier.** La carte ne répondait pas quand il a été écrit. Il est redemandé à l'envoi et à chaque changement de lieu.

**« Cette zone a expiré ».** Une zone vit trente jours. L'application en refait une, ou cherche partout.

**Le cercle ne contient pas le bien.** Ce serait un défaut grave. Vérifiez que le rayon (350 m) et le décalage (300 m au plus) n'ont pas été changés, et prévenez-nous.

## Applications

**« Pas de réseau » sur un téléphone, alors qu'il y en a.** `10.0.2.2` et `localhost` ne désignent l'ordinateur que dans un émulateur ou un simulateur. Donnez son adresse : [Sur un téléphone](03-installation.md#sur-un-téléphone).

**La version publiée d'Android ne joint rien.** Elle exige `https`.

**La construction d'Android ne finit jamais.** Vu une fois, avec `lintDebug` et `assembleDebug` dans la même commande : l'empaquetage attendait des tâches que lint retenait, sans rien calculer. Arrêtez-la, puis lancez-les l'une après l'autre.

**L'APK publié ne s'installe pas.** Il n'est pas signé. Donnez votre clé par `ESTATE_KEYSTORE`.

**« 0000 0001 » n'est pas reconnu.** Un numéro qui commence par `00` se lit comme un numéro international. Tapez `+223 00 00 00 01`.

**Je suis déconnecté après une mise à jour.** La clé du Keystore a disparu, ou l'application a été réinstallée. Le jeton ne se relit plus : reconnectez-vous.

**XcodeGen : « No such module 'EstateKit' ».** Lancez `xcodegen` depuis `ios/`, et gardez `sdk/` à côté.

**Une adresse iOS est coupée après `http:`.** Écrivez `http:/$()/…` dans un `.xcconfig`.

**Windows : une construction échoue sur un nom de fichier trop long.** Rapprochez le projet de la racine du disque.

## Console

**La connexion revient à la page de connexion.** En `http`, `COOKIE_SECURE` doit valoir `false`.

**« Cette page est réservée à l'équipe ».** Le compte n'a pas de rôle : `admin <numéro>`, ou demandez à un administrateur.

**Les photos manquent.** `API_PUBLIC_URL` doit être joignable par le navigateur, pas seulement par le conteneur.
