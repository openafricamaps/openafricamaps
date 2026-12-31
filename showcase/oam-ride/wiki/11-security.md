# Sécurité

Pour signaler une faille, voir [SECURITY.md](../SECURITY.md).

## Ce qui est protégé, et comment

**Les mots de passe** sont hachés avec Argon2id (19 Mo, 2 passes). La connexion prend le même temps que le numéro existe ou non, et répond la même phrase.

**L'accès** est fermé par défaut : une route sans `@Public()` demande un jeton, et `@Roles(…)` le rôle. Un test parcourt les routes protégées avec chaque rôle. La course d'un autre est « introuvable ».

**Les positions** ne sont montrées qu'à trois personnes : le chauffeur, son client entre l'acceptation et l'arrivée, l'administration. Avant de commander, le client voit un temps d'approche, jamais où sont les chauffeurs. Elles sont effacées après trente jours, chaque nuit.

**Les numéros de téléphone** sont échangés à l'acceptation et disparaissent de la réponse dès que la course est finie.

**Le prix** vient du serveur. L'application commande un devis par son identifiant, valable dix minutes et lié à la personne : un montant modifié dans le téléphone n'a nulle part où aller.

**La course** ne peut avoir qu'un chauffeur : verrou de ligne et index unique, vérifiés par un test où plusieurs chauffeurs acceptent en même temps.

**Les entrées** passent toutes par un schéma Zod, WebSocket compris. Un corps JSON pèse 64 ko au plus. Une position impossible (plus de 60 m/s depuis la précédente) est écartée.

**Le débit** est limité : 240 demandes par minute et par personne, dix par minute pour la connexion et l'inscription, comptées par adresse et par numéro. Une même adresse n'a droit qu'à cent essais par minute sur chacune, tous numéros confondus. Derrière la console, l'API voit l'adresse du serveur de la console : ses connexions partagent donc cette limite.

**La console** garde ses jetons dans des cookies `httpOnly` et `SameSite=Lax`, avec une politique de contenu à nonce et l'interdiction d'être mise dans un cadre. Chaque décision de l'administration est écrite dans le journal.

**L'application** interdit `http` quand elle est construite avec `APP_VARIANT=production`.

## Ce qui reste à votre charge

- Servir tout en `https`, et régler `TRUST_PROXY` sur le nombre exact de proxys : trop haut, chacun peut inventer son adresse et contourner la limite de débit.
- Changer le mot de passe de la base et le secret des jetons.
- Vérifier les numéros par SMS avant d'ouvrir au public. Aujourd'hui, quelqu'un peut s'inscrire avec le numéro d'un autre.
- Vérifier les permis et les plaques : la console montre ce que le chauffeur a écrit, pas une pièce.
- Sauvegarder la base, et surveiller les journaux.

## Limites connues

- Un chauffeur qui trafique son téléphone peut envoyer de fausses positions. La distance mesurée est plafonnée à 20 % au-dessus du prix annoncé, ce qui borne le gain.
- La limite de débit est tenue en mémoire : elle ne se partage pas entre plusieurs instances.
- Il n'y a pas de second facteur pour l'administration.
