# OpenAfricaMaps

Maps for Africa, on your own server. This repository holds the whole project.

**[Website](https://openafricamaps.vercel.app)** · **[Documentation for developers](https://openafricamaps.vercel.app/docs)** ([en français](https://openafricamaps.vercel.app/fr/docs))

The map of the website needs a running service, and none is online yet: start [your own](OpenAfricaMaps/README.md) to try it.

| Folder | Content |
| :--- | :--- |
| [`OpenAfricaMaps/`](OpenAfricaMaps/README.md) | The service: API, imports, Docker, wiki, and the SDKs in `sdks/` |
| [`openafricamaps-site/`](openafricamaps-site/README.md) | The website: presentation, documentation and map application (Next.js) |
| [`openafricamaps-flutter-essai/`](openafricamaps-flutter-essai/README.md) | The mobile application (Flutter) |
| [`showcase/`](showcase/README.md) | Five sample applications built with the SDKs: places, rides, delivery, fleet and real estate (in French) |

Each folder installs its own dependencies.

## Install with Docker

You need Docker with Compose on a `linux/amd64` machine, and 8 GB of RAM. On Windows, use Docker Desktop and run the commands in Git Bash.

```bash
git clone https://github.com/openafricamaps/openafricamaps.git
cd openafricamaps/OpenAfricaMaps
OAM_VERSION=1.0.0-rc.3 ./scripts/install.sh ml
echo 'OAM_VERSION=1.0.0-rc.3' >> .env
```

The script downloads the two images of the service, starts everything and imports the country you name, here Mali (`ml`). The last line keeps the same version at the next start. At the end, the API answers on `http://localhost:3000`, and its access key is in `.env`.

Next: the [service](OpenAfricaMaps/README.md) in English, or the [complete installation guide](OpenAfricaMaps/docs/wiki/Installation.md) in French (ports, settings, production).

| Image | Role |
| :--- | :--- |
| [`api`](https://github.com/openafricamaps/openafricamaps/pkgs/container/openafricamaps%2Fapi) | Answers the applications: search, addresses, routes, maps |
| [`worker`](https://github.com/openafricamaps/openafricamaps/pkgs/container/openafricamaps%2Fworker) | Imports the countries, and prepares their routes and maps |

## Licence

The code is under the [Apache License 2.0](LICENSE), except the mobile application, which is under the [MIT License](openafricamaps-flutter-essai/LICENSE.md). Map data: © OpenStreetMap contributors, [ODbL](https://opendatacommons.org/licenses/odbl/). Each folder has its own licence file, with the parts that come from elsewhere in its `NOTICE`.

[Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security policy](SECURITY.md)
