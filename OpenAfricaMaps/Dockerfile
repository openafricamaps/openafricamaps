# OpenAfricaMaps API image.

# ── Build stage ──
FROM node:22-alpine AS builder
WORKDIR /app
ENV CI=true

# Pinned pnpm: `allowBuilds` (pnpm-workspace.yaml) is pnpm 11 syntax.
RUN corepack enable && corepack prepare pnpm@11.17.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY sdks/sdk/package.json ./sdks/sdk/package.json
RUN pnpm install --frozen-lockfile --fetch-retries=5 --fetch-retry-mintimeout=20000

COPY . .
RUN pnpm prisma:generate && pnpm build && pnpm build:ops && pnpm prune --prod && pnpm prisma:generate

# ── Administration pages, served at /admin ──
FROM node:22-alpine AS admin
WORKDIR /admin
ENV CI=true
RUN corepack enable && corepack prepare pnpm@11.17.0 --activate
COPY admin/package.json admin/pnpm-lock.yaml admin/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --fetch-retries=5 --fetch-retry-mintimeout=20000
COPY admin .
RUN pnpm build

# ── Fonts for the text of static map images (SIL Open Font License 1.1) ──
# The packages hold every width and weight (54 MB): only the six files used are kept.
FROM node:22-alpine AS fonts
RUN apk add --no-cache font-noto font-noto-arabic font-noto-ethiopic \
 && mkdir /fonts \
 && cd /usr/share/fonts/noto \
 && cp NotoSans-Regular.ttf NotoSans-Bold.ttf \
       NotoSansArabic-Regular.ttf NotoSansArabic-Bold.ttf \
       NotoSansEthiopic-Regular.ttf NotoSansEthiopic-Bold.ttf /fonts/

# ── Runtime stage ──
FROM node:22-alpine AS runner
WORKDIR /app

# The base image can be some days behind the security fixes of Alpine.
RUN apk upgrade --no-cache

# Without fontconfig and a font, every letter of a PNG or WebP map is a box.
RUN apk add --no-cache fontconfig
COPY --from=fonts /fonts /usr/share/fonts/noto
RUN fc-cache -f

# Strip unused package managers (npm/yarn/corepack) from the runtime image:
# reduces attack surface and eliminates bundled npm CLI CVEs.
RUN rm -rf \
    /usr/local/lib/node_modules/npm \
    /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm \
    /usr/local/bin/npx \
    /usr/local/bin/corepack \
    /opt/yarn* \
    /usr/local/bin/yarn \
    /usr/local/bin/yarnpkg

ENV NODE_ENV=production \
    HOME=/tmp \
    CHECKPOINT_DISABLE=1

COPY --chown=node:node package.json pnpm-workspace.yaml prisma.config.ts ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/dist-ops ./dist-ops
# Map style templates, fonts and sprites, read at runtime.
COPY --from=builder --chown=node:node /app/assets ./assets
COPY --from=builder --chown=node:node /app/prisma ./prisma
COPY --from=admin --chown=node:node /admin/dist ./admin/dist

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health/live >/dev/null 2>&1 || exit 1

# Apply migrations and reference data, then start. Both are idempotent.
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && node dist-ops/prisma/seed.js && node dist/main"]
