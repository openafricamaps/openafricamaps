# Contexte : la racine d'OAM-Ride (vendor/ et contract/ sont à côté de console/).
FROM node:24-alpine AS build
RUN npm install --global pnpm@11.17.0
ENV NEXT_TELEMETRY_DISABLED=1 STANDALONE=1
WORKDIR /app/console
COPY vendor /app/vendor
COPY console/package.json console/pnpm-lock.yaml console/pnpm-workspace.yaml ./
# Le cache garde ce qui est déjà téléchargé : sur une ligne lente, on reprend.
RUN --mount=type=cache,id=pnpm,target=/pnpm-store \
  pnpm install --frozen-lockfile --store-dir=/pnpm-store --network-concurrency=6 --fetch-retries=5
COPY contract /app/contract
COPY console ./
RUN pnpm build

FROM node:24-alpine
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=4201 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app/console/.next/standalone ./
COPY --from=build --chown=node:node /app/console/.next/static ./console/.next/static
USER node
EXPOSE 4201
HEALTHCHECK --interval=10s --timeout=3s --start-period=15s \
  CMD wget -qO- http://127.0.0.1:4201/connexion >/dev/null || exit 1
CMD ["node", "console/server.js"]
