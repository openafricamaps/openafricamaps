# Contributing to OpenAfricaMaps

Thank you for helping build an open, sovereign geospatial stack for Africa.

## Your First Contribution

1. For a bug or an idea, open an [issue](https://github.com/openafricamaps/openafricamaps/issues) first, so nobody works for nothing. A question goes to [Discussions](https://github.com/openafricamaps/openafricamaps/discussions), a security problem to [SECURITY.md](SECURITY.md).
2. Fork the repository and create a branch from `main`.
3. Make one change per pull request, with its test and its documentation.
4. Run the checks of the folder you changed (see below), then open the pull request.

Each folder installs its own dependencies: you only need the tools of the one you change.

## Development Setup

The service and the SDKs are in `OpenAfricaMaps/`: every command and path starts there, except in [Checks of the Other Folders](#checks-of-the-other-folders). You need Node 22 or later, pnpm 11 and Docker.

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

After a change in `sdks/sdk`, also run `pnpm build:laravel` and commit `sdks/laravel/resources/dist`: the Laravel SDK keeps a copy of the map script.

## Checks of the Other Folders

Paths start at the root of the repository. GitHub runs these checks when a pull request changes the folder.

| Folder | You need | Checks |
| :--- | :--- | :--- |
| `OpenAfricaMaps/admin` | Node 22, pnpm | `pnpm test`, `pnpm build` |
| `OpenAfricaMaps/sdks/flutter` | Flutter 3.47 | `flutter analyze`, `flutter test` |
| `OpenAfricaMaps/sdks/kotlin` | Java 21, Android SDK | `./gradlew build` |
| `OpenAfricaMaps/sdks/laravel` | PHP 8.2 or later, Composer | `composer lint`, `composer analyse`, `vendor/bin/phpunit` |
| `OpenAfricaMaps/sdks/react-native` | Node 22, pnpm | `pnpm --dir ../sdk build`, then `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` |
| `OpenAfricaMaps/sdks/swift` | Swift 6.4 (a Mac for the map) | `swift test` |
| `openafricamaps-site` | Node 22, pnpm | `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` |
| `openafricamaps-flutter-essai` | Flutter 3.47 | `flutter analyze`, `flutter test` (the screenshots only match on Windows; elsewhere, leave out `test/screen_matrix_test.dart`) |
| `showcase/*` | See its README | See its `CONTRIBUTING.md` |

A method added to the JavaScript SDK must be added to the Kotlin, Swift and Laravel SDKs too: their tests fail until it is.

The Docker images are built when a pull request changes a Dockerfile or the dependencies. Browser tests and tests tagged `live` need a server with imported data, so GitHub does not run them.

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
- All the checks GitHub runs on the pull request must pass before merging.
- By contributing, you agree that your work is published under the licence of the folder you change, and you follow the [code of conduct](CODE_OF_CONDUCT.md).
