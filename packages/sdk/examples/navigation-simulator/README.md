# Simulateur de livreur GPS

Démo statique de `NavigationSession` à Bamako : un livreur virtuel suit un itinéraire réel, et la carte montre le suivi, les annonces et le recalcul. Elle n'est pas incluse dans le package npm.

## Lancer

Depuis la racine du dépôt, avec une API OpenAfricaMaps démarrée et le Mali importé :

```bash
pnpm build:sdk
node packages/sdk/examples/navigation-simulator/serve.mjs
```

Ouvrir <http://localhost:8085>. L'API attendue est `http://localhost:3000` ; pour une autre adresse, remplir le champ ou ouvrir `http://localhost:8085/?api=https://maps.example.org`.

La clé API se saisit dans la page. Elle reste en mémoire : ni l'URL ni le navigateur ne la conservent.

## Que vérifier

| Action | Résultat attendu |
|---|---|
| **Démarrer** | Le livreur suit le tracé ; annonces à 200 m, 50 m et à la manœuvre |
| **Dévier** | Il prend une autre rue ; « Hors itinéraire » après 5 s, puis nouveau tracé (l'ancien reste en pointillé) |
| **Couper le réseau**, puis **Dévier** | L'erreur est signalée, l'ancien tracé est conservé, nouvel essai toutes les 10 s |
| **Bruit GPS** | Le suivi reste stable, sans recalcul injustifié |

`Temps ×4` accélère aussi l'horloge de la session : les délais (5 s, 10 s) sont exprimés en temps simulé.

MapLibre GL JS est chargé depuis unpkg. Sans fond de carte disponible, le trajet s'affiche sur un fond uni.
