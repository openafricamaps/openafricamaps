# OpenAfricaMaps API image.

# ── Build stage ──
FROM node:22-alpine AS builder
WORKDIR /app

# Pinned pnpm: `allowBuilds` (pnpm-workspace.yaml) is pnpm 11 syntax.
RUN corepack enable && corepack prepare pnpm@11.17.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN npx prisma generate && pnpm build && pnpm build:ops

# ── Runtime stage ──
FROM node:22-alpine AS runner
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@11.17.0 --activate
ENV NODE_ENV=production

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
RUN pnpm install --prod --frozen-lockfile

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-ops ./dist-ops
# Map style templates, fonts and sprites, read at runtime.
COPY --from=builder /app/assets ./assets
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/prisma ./prisma

EXPOSE 3000

# Apply migrations and reference data, then start. Both are idempotent.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist-ops/prisma/seed.js && node dist/main"]
