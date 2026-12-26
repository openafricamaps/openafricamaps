# ═══════════════════════════════════════════════════════════════════════════
# Boîte à outils OpenStreetMap — osmium
# ═══════════════════════════════════════════════════════════════════════════
#
# POURQUOI UNE IMAGE SÉPARÉE PLUTÔT QU'UNE DÉPENDANCE npm
#
# Reconstruire la géométrie d'une route depuis un extrait `.osm.pbf` exige de
# résoudre ses références de nœuds — donc de tenir une table
# « identifiant → coordonnées » pour tout le fichier. Le Mali compte environ dix
# millions de nœuds : en JavaScript, cela se compte en gigaoctets, et aucune
# bibliothèque npm ne contourne ce mur.
#
# `osmium export` le fait en C++ avec un index disque, et sort du GeoJSON dont
# les géométries sont DÉJÀ résolues. Node n'a plus qu'à lire des lignes.
#
# C'est la division du travail qui convient : le C++ pour le calcul lourd et la
# mémoire, TypeScript pour la logique métier — normalisation du vocabulaire,
# règle de conflit, provenance — qui reste partagée avec les autres imports.
#
# Construire l'image :
#     docker build -f docker/osmium.Dockerfile -t openafricamaps-osmium .
#
# Elle n'est utilisée QU'EN OUTILLAGE, jamais servie : le backend ne l'appelle
# pas, c'est le script `pnpm import:pbf` qui l'orchestre.

FROM debian:bookworm-slim

RUN apt-get update -qq \
    && apt-get install -y -qq --no-install-recommends osmium-tool ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd -g 1000 -f oam \
    && (id -u 1000 >/dev/null 2>&1 || useradd -u 1000 -g 1000 -m -s /bin/sh oam) \
    && mkdir -p /data && chown 1000:1000 /data

# Les fichiers de travail sont montés ici par le script.
WORKDIR /data
USER 1000:1000

ENTRYPOINT ["osmium"]
