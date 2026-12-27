# Contexte : la racine d'OAM-Delivery (vendor/ et contract/ sont à côté de api/).
FROM node:24-alpine AS build
RUN npm install --global pnpm@11.17.0
WORKDIR /app/api
COPY vendor/openafricamaps-sdk-1.0.0.tgz /app/vendor/
COPY api/package.json api/pnpm-lock.yaml api/pnpm-workspace.yaml ./
# Le cache garde ce qui est déjà téléchargé : sur une ligne lente, on reprend.
RUN --mount=type=cache,id=pnpm,target=/pnpm-store \
  pnpm install --frozen-lockfile --store-dir=/pnpm-store --network-concurrency=6 --fetch-retries=5
COPY contract /app/contract
COPY api ./
RUN pnpm build
# Seules les dépendances de production restent, prises dans le cache s'il est encore là.
RUN --mount=type=cache,id=pnpm,target=/pnpm-store \
  CI=true pnpm install --prod --frozen-lockfile --prefer-offline --store-dir=/pnpm-store --network-concurrency=6 --fetch-retries=5

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app/api
COPY --from=build --chown=node:node /app/api/package.json ./
COPY --from=build --chown=node:node /app/api/node_modules ./node_modules
COPY --from=build --chown=node:node /app/api/drizzle ./drizzle
COPY --from=build --chown=node:node /app/api/dist ./dist
USER node
EXPOSE 4300
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:4300/health || exit 1
# Au démarrage, l'API met sa base à jour ; un verrou évite deux mises à jour à la fois.
CMD ["node", "dist/main.js"]
