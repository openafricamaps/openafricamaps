# Afficher une carte

Page d'exemple de `OamMap` : marqueurs, ligne, zone, position, thème, langue et événements. Elle n'est pas incluse dans le package npm.

Depuis la racine du dépôt :

```bash
pnpm build:sdk
node sdks/sdk/examples/map/serve.mjs
```

Ouvrir <http://localhost:8086>. Aucune API n'est nécessaire : `serve.mjs` lance aussi un faux service sur le port suivant, avec quelques rues inventées.

Avec un vrai service : `http://localhost:8086/?api=https://maps.example.org&key=cle-publique`. N'y mettez jamais une clé secrète, car l'adresse reste dans l'historique du navigateur.
