# OpenAfricaMaps import worker: runs the import jobs and the OSM update
# scheduler, with every native tool installed in the image (osmium, osm2pgsql,
# OSRM). It never needs the Docker socket.
#
#   docker build -f docker/worker.Dockerfile -t openafricamaps-worker .

# ── Build ──
FROM node:22-bookworm-slim AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.17.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN npx prisma generate && pnpm build && pnpm prune --prod

# ── Node runtime, copied into the OSRM image ──
FROM node:22-bookworm-slim AS node

# ── Runtime: the OSRM image (Debian), plus osmium, osm2pgsql and Node ──
# Same pinned OSRM as the routing servers: data built here is served there.
FROM ghcr.io/project-osrm/osrm-backend@sha256:8a1b1bc938412f15f9b5b32d794c4ec6bf4a85dfbbabfa0a014b70b187edb53b
RUN apt-get update -qq \
    && apt-get install -y -qq --no-install-recommends \
       osmium-tool osm2pgsql ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY --from=node /usr/local/bin/node /usr/local/bin/node

WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package.json /app/prisma.config.ts ./
# The OSRM profiles next to the stock ones, so `require('lib/…')` resolves.
COPY docker/osrm/*.lua /opt/
RUN printf '#!/bin/sh\nexec node /app/dist/cli/oam.js "$@"\n' > /usr/local/bin/oam \
    && chmod +x /usr/local/bin/oam

ENV NODE_ENV=production \
    OAM_TOOLS=local \
    OAM_DATA_DIR=/data \
    OAM_OSRM_PROFILES_DIR=/opt
VOLUME /data
ENTRYPOINT []
CMD ["node", "dist/worker.js"]
