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

Start with the [service](OpenAfricaMaps/README.md). Each folder installs its own dependencies.

## Licence

The code is under the [Apache License 2.0](LICENSE), except the mobile application, which is under the [MIT License](openafricamaps-flutter-essai/LICENSE.md). Map data: © OpenStreetMap contributors, [ODbL](https://opendatacommons.org/licenses/odbl/). Each folder has its own licence file, with the parts that come from elsewhere in its `NOTICE`.

[Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security policy](SECURITY.md)
