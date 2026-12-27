# syntax=docker/dockerfile:1

FROM node:24-alpine AS deps
WORKDIR /app
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY vendor vendor
# Le cache garde ce qui est déjà téléchargé : sur une ligne lente, on reprend.
RUN --mount=type=cache,id=pnpm,target=/pnpm-store \
  pnpm install --frozen-lockfile --store-dir=/pnpm-store --network-concurrency=6 --fetch-retries=5

# Applique les migrations, puis s'arrête.
FROM deps AS migrate
COPY scripts/migrate.mjs scripts/
COPY drizzle drizzle
USER node
CMD ["node", "scripts/migrate.mjs"]

FROM deps AS build
COPY . .
ENV BUILD_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM node:24-alpine AS app
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=4100 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# Polices des images de partage, lues à la demande.
COPY --from=build /app/src/assets ./src/assets
USER node
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD wget -qO- http://127.0.0.1:4100/api/health || exit 1
CMD ["node", "server.js"]
