# 1. Présentation

OAM-Places est un guide de lieux pour une ville, Bamako par défaut. On y cherche une pharmacie ouverte, un hôtel près d'un quartier, une banque sur son chemin ; on y ajoute la boutique qui manque.

## À qui il sert

- **À qui cherche un lieu**, souvent depuis un téléphone et parfois avec peu de réseau. La lecture ne demande pas de compte.
- **À qui connaît son quartier** et veut compléter ou corriger une fiche.
- **À l'équipe du guide**, qui relit chaque proposition.

## Ce qui le distingue

**L'adresse comme on la dit.** À Bamako, un numéro de rue aide peu. La fiche commence par un repère (« À 45 m au nord de… »), puis donne le quartier, la rue si elle a un nom, et le Plus Code.

**La moto d'abord.** C'est le mode choisi par défaut pour un itinéraire.

**Ce qu'on ne sait pas est écrit.** Peu de lieux ont leurs horaires. Un lieu sans horaires est « horaires inconnus », jamais « fermé ».

**Une panne ne vide pas le guide.** Si OpenAfricaMaps ne répond pas, les lieux ajoutés ou corrigés par les habitants restent lisibles, et la page dit ce qui manque.

## D'où viennent les données

```mermaid
flowchart LR
  OSM[OpenStreetMap] --> OAM[OpenAfricaMaps]
  OAM -->|SDK| Guide[OAM-Places]
  Habitants -->|contributions relues| Base[(PostGIS)]
  Base --> Guide
```

Les lieux d'OpenAfricaMaps ne sont pas recopiés dans la base du guide. Elle ne contient que ce que les habitants ont ajouté ou corrigé, et un index du nombre de lieux par quartier.

## Ce qu'il ne fait pas

- Une contribution acceptée paraît dans le guide, mais n'est pas renvoyée à OpenAfricaMaps ni à OpenStreetMap : l'API est en lecture seule pour une application. Voir [l'intégration](06-openafricamaps-integration.md#envoyer-les-contributions).
- Il n'y a ni avis, ni notes, ni photos.
- Aucun e-mail n'est envoyé.
