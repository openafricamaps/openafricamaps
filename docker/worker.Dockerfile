# OpenAfricaMaps import worker: runs the import jobs and the OSM update
# scheduler, with every native tool installed in the image (osmium, osm2pgsql,
# OSRM, Planetiler, pmtiles). It never needs the Docker socket.
#
#   docker build -f docker/worker.Dockerfile -t openafricamaps-worker .

# ── Build ──
FROM node:22-bookworm-slim AS builder
WORKDIR /app
ENV CI=true
RUN corepack enable && corepack prepare pnpm@11.17.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/sdk/package.json ./packages/sdk/package.json
RUN pnpm install --frozen-lockfile --fetch-retries=5 --fetch-retry-mintimeout=20000
COPY . .
RUN pnpm prisma:generate && pnpm build && pnpm prune --prod && pnpm prisma:generate

# ── Node runtime, copied into the OSRM image ──
FROM node:22-bookworm-slim AS node

# ── Java 25, required by Planetiler 0.11 (jammy: its glibc is older than bookworm's) ──
FROM eclipse-temurin:25-jre-jammy AS java

# ── Planetiler, pinned and checked against its published SHA-256 ──
FROM debian:bookworm-slim AS planetiler
ARG PLANETILER_VERSION=0.11.2
ARG PLANETILER_SHA256=ef972d7ce4688c182fe05399dbebc877cb23ea38467f91454f61c9d95fb32248
RUN apt-get update -qq \
    && apt-get install -y -qq --no-install-recommends curl ca-certificates \
    && curl -fsSL -o /planetiler.jar \
       "https://github.com/onthegomap/planetiler/releases/download/v${PLANETILER_VERSION}/planetiler.jar" \
    && echo "${PLANETILER_SHA256}  /planetiler.jar" | sha256sum -c -

# ── pmtiles (go-pmtiles), pinned and checked against our computed SHA-256 ──
# Protomaps does not publish a checksums file for the release tarballs.
FROM debian:bookworm-slim AS pmtiles
ARG TARGETARCH
ARG PMTILES_VERSION=1.31.2
ARG PMTILES_SHA256_AMD64=3ed7dbf4ec2e6dfe5e25b6f70d1ffc932729f93c86db353bf514dd71010a312f
ARG PMTILES_SHA256_ARM64=f8bd47e7ea866863489cad588fbaf2f31f42e5821f7a03f009b3769f05801cb1
RUN apt-get update -qq \
    && apt-get install -y -qq --no-install-recommends curl ca-certificates \
    && arch="${TARGETARCH:-$(dpkg --print-architecture)}" \
    && case "${arch}" in \
         amd64) go_arch=x86_64; sha="${PMTILES_SHA256_AMD64}" ;; \
         arm64) go_arch=arm64;  sha="${PMTILES_SHA256_ARM64}" ;; \
         *) echo "Unsupported architecture: ${arch}" >&2; exit 1 ;; \
       esac \
    && curl -fsSL -o /pmtiles.tar.gz \
       "https://github.com/protomaps/go-pmtiles/releases/download/v${PMTILES_VERSION}/go-pmtiles_${PMTILES_VERSION}_Linux_${go_arch}.tar.gz" \
    && echo "${sha}  /pmtiles.tar.gz" | sha256sum -c - \
    && tar -xzf /pmtiles.tar.gz -C /usr/local/bin pmtiles

# ── Runtime: the OSRM image (Debian), plus osmium, osm2pgsql, Node, Java ──
# Same pinned OSRM as the routing servers: data built here is served there.
FROM ghcr.io/project-osrm/osrm-backend@sha256:8a1b1bc938412f15f9b5b32d794c4ec6bf4a85dfbbabfa0a014b70b187edb53b
RUN apt-get update -qq \
    && apt-get upgrade -y -qq --no-install-recommends \
    && apt-get install -y -qq --no-install-recommends \
       osmium-tool osm2pgsql ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && (getent group 1000 >/dev/null || groupadd -g 1000 oam) \
    && (id -u 1000 >/dev/null 2>&1 || useradd -u 1000 -g 1000 -m -s /bin/sh oam) \
    && mkdir -p /data && chown -R 1000:1000 /data
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=java /opt/java/openjdk /opt/java/openjdk
COPY --from=planetiler /planetiler.jar /opt/planetiler/planetiler.jar
COPY --from=pmtiles /usr/local/bin/pmtiles /usr/local/bin/pmtiles
COPY docker/bin/planetiler /usr/local/bin/planetiler
COPY docker/bin/oam /usr/local/bin/oam
RUN chmod +x /usr/local/bin/planetiler /usr/local/bin/oam
# Fails the build when Planetiler needs a newer Java than the one copied above.
RUN planetiler --help >/dev/null

WORKDIR /app
COPY --from=builder --chown=1000:1000 /app/node_modules ./node_modules
COPY --from=builder --chown=1000:1000 /app/dist ./dist
COPY --from=builder --chown=1000:1000 /app/prisma ./prisma
COPY --from=builder --chown=1000:1000 /app/package.json /app/prisma.config.ts ./
# The OSRM profiles next to the stock ones, so `require('lib/…')` resolves.
COPY docker/osrm/*.lua /opt/

USER 1000:1000

ENV NODE_ENV=production \
    HOME=/tmp \
    CHECKPOINT_DISABLE=1 \
    OAM_TOOLS=local \
    OAM_DATA_DIR=/data \
    OAM_OSRM_PROFILES_DIR=/opt
VOLUME /data
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD test -r /proc/1/cmdline && grep -q worker /proc/1/cmdline || exit 1
ENTRYPOINT []
CMD ["node", "dist/worker.js"]
