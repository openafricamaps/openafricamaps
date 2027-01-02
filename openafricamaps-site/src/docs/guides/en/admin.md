# Manage your service

> The administration: countries, keys, settings and imports, without touching a file.

## Where it is

Your own service serves it, at the address `/admin`: for example `https://maps.example.org/admin`, or `http://localhost:3000/admin` on your computer. It is in English or in French, light or dark, and works on a phone.

This site only keeps the [map](/carte) to try the service. Nothing is managed from it.

## Enter

The code is the value of `OAM_ADMIN_TOKEN`, in the `.env` file of the server. In production, it needs 32 characters or more: without them, the administration stays closed.

```bash
# .env
OAM_ADMIN_TOKEN=a-long-code-that-nobody-can-guess
```

- The browser keeps the code in this tab only. Close the tab, and you are out.
- Whoever knows the code can change everything: give it to few people.
- `OAM_ADMIN_UI=false` closes these pages. The `/v1/admin` addresses still answer to the code.

## What each screen is for

| Screen | What you do there |
| :--- | :--- |
| **Overview** | See the key figures, the latest jobs and what needs your attention |
| **Status** | See which programs work, and what applications get from the service |
| **Settings** | Change the map, the routes, the texts, the limits and your contact |
| **Countries** | Add a country, import it, update it, show it or hide it |
| **Jobs** | Follow the imports and the computations, resume one that failed |
| **Map** | Check on a map what the database really holds |
| **My places** | Add your shops, depots or pickup points, one by one or from a CSV file |
| **Access keys** | Create a key for each application, limit it, renew it, revoke it |
| **Features** | Turn off what you do not want to offer |

## A first path

Example: you open a delivery service in Mali.

1. **Countries**: look for Mali, press “Add”, then “Import”.
2. **Jobs**: follow the import, step by step. You can close the page, the work goes on. The routes and the base map are then computed by themselves.
3. **Map**: choose Mali, then “Pharmacies”. If Bamako is covered with points, the data is there.
4. **Access keys**: create a public key for your application, with the `routing` right if it computes routes. Copy it at once: it is shown only once.

From the first key on, the service asks every application for one. See [Keys, errors and limits](/docs/keys-errors-limits).

In **Countries**, “Boundaries only” imports the regions and municipalities again, without the rest. To use your own file, see [Countries and boundaries](/docs/countries-boundaries).

## Check the data on the map

The **Map** screen shows the places, the localities and the administrative areas of the database, for every country: even one that is hidden, or whose import is not finished. Only your countries are drawn, without their neighbours.

| Filter | Choices |
| :--- | :--- |
| Country | One, or all |
| What to show | Places, localities or areas |
| Category | Pharmacies, schools, markets… |
| Source | OpenStreetMap, Overture, or your own places |
| Missing information | Category, address, phone or opening hours |
| Kind of locality, level of area | City, village, neighborhood… or region, commune… |
| Name | Part of a name |

The number next to each choice says how many there are. Click a point to read its details.

This map is for checking, not for editing. Your own places are changed in **My places**, all the others on [OpenStreetMap](https://www.openstreetmap.org): the correction arrives with a next update of the country.

## When an import stops

- **A tool is missing.** With Docker, the service downloads it by itself. It checks the tools before it downloads the country.
- **The network is cut.** The download continues where it stopped.
- **A step fails.** In **Jobs**, open the job, read the reason, then press “Resume”. The steps already finished are skipped, as long as the OpenStreetMap file is still the same. With a newer file, they are done again.
- **The disk.** The temporary data of a failed import is removed.

A country that was never imported stays hidden from the applications until its import is complete.

## What can be set

These settings apply without a restart. The values of `.env` stay the starting point: a choice made in **Settings** comes before them, and you can go back to them at any time.

| Group | What it holds |
| :--- | :--- |
| Map and data | Provider of the base map, how often and at what hours the data is updated |
| Routes | Means of transport, correction of the travel times, rush hours |
| Search and texts | Usual language, usual distance of a search, number of addresses |
| Limits | Requests per minute, size of one request |
| Operator | Your name and your contact, on the legal page |

When you change the provider of the base map, every map follows. The first time, the new map is built first, by itself: the former one stays on screen until then. After that, going from one to the other takes a few seconds.

Passwords, addresses and ports stay in `.env`: change them there, then restart.
