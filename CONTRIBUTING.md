# Contributing to OpenAfricaMaps

Thank you for helping build an open, sovereign geospatial stack for Africa.

## Development Setup

The service and the SDKs are in `OpenAfricaMaps/`: every command and path below starts there.

```bash
cd OpenAfricaMaps
pnpm install
cp .env.example .env
docker compose up -d postgres redis
pnpm prisma:generate
pnpm db:migrate
pnpm seed
pnpm start:dev
```

## Running Tests & Quality Checks

```bash
pnpm test          # Unit test suite
pnpm test:e2e      # Supertest E2E API contract suite
pnpm lint          # ESLint + Prettier
pnpm build         # API production build
pnpm build:ops     # Seed / ops build
pnpm build:sdk     # TypeScript SDK build
```

## Adding or Improving Country Support
- Pan-African country definitions (ISO2, Geofabrik extract, default locale, driving side `left|right`, IANA timezone, region) live in `src/geo-ops/catalog/africa-countries.ts`.
- Please add or update tests in `src/geo-ops/catalog/africa-countries.spec.ts` when editing country metadata.

## Documentation
- All documentation lives in `docs/wiki/`, in French. Update the relevant page in the same change as the code.
- Pages use the GitHub wiki layout (`Home.md`, `_Sidebar.md`). To publish them to the GitHub wiki, copy the folder and drop the `.md` from internal links, which GitHub wikis do not resolve:
  `sed -i -E 's/\]\(([A-Za-z-]+)\.md/](\1/g' *.md`

## Pull Request Expectations
- Keep modules self-contained and pure domain logic separated from NestJS controllers.
- Never silently swallow errors or claim unsupported features; update `GET /v1` (`root-resources.ts`) and `/v1/capabilities` when shipping public endpoints.
- All CI checks (`lint`, `test`, `test:e2e`, `build`, `build:ops`, `build:sdk`) must pass before merging.
