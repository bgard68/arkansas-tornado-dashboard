# Arkansas Tornado Dashboard

[![CI](https://github.com/bgard68/arkansas-tornado-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/bgard68/arkansas-tornado-dashboard/actions/workflows/ci.yml)
[![CodeQL](https://github.com/bgard68/arkansas-tornado-dashboard/actions/workflows/codeql.yml/badge.svg)](https://github.com/bgard68/arkansas-tornado-dashboard/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

An interactive map of the recorded tornado paths in Arkansas and six nearby states from 1977 to 2026. Pick a county or a city to see which tornadoes crossed it, when, how strong they were, and how many people were hurt.

**Try it: [bgard68.github.io/arkansas-tornado-dashboard](https://bgard68.github.io/arkansas-tornado-dashboard/)**

[![The dashboard: tornado paths on a map of Arkansas, with filters and totals](docs/screenshot.png)](https://bgard68.github.io/arkansas-tornado-dashboard/)

> **Not an official National Weather Service product. Do not use it for safety decisions.** For current warnings, follow [weather.gov](https://www.weather.gov/).

## Choose a state

The page opens with Arkansas. The **State** menu at the top switches to another state, and each state has its own link:

| State | Link | Data file |
|---|---|---|
| Arkansas | [the plain address](https://bgard68.github.io/arkansas-tornado-dashboard/) | `data/tornado-data.js` |
| Louisiana | [`?state=LA`](https://bgard68.github.io/arkansas-tornado-dashboard/?state=LA) | `assets/data/tornado-data-la.js` |
| Mississippi | [`?state=MS`](https://bgard68.github.io/arkansas-tornado-dashboard/?state=MS) | `assets/data/tornado-data-ms.js` |
| Missouri | [`?state=MO`](https://bgard68.github.io/arkansas-tornado-dashboard/?state=MO) | `assets/data/tornado-data-mo.js` |
| Oklahoma | [`?state=OK`](https://bgard68.github.io/arkansas-tornado-dashboard/?state=OK) | `assets/data/tornado-data-ok.js` |
| Tennessee | [`?state=TN`](https://bgard68.github.io/arkansas-tornado-dashboard/?state=TN) | `assets/data/tornado-data-tn.js` |
| Texas | [`?state=TX`](https://bgard68.github.io/arkansas-tornado-dashboard/?state=TX) | `assets/data/tornado-data-tx.js` |
| All states | [`?state=ALL`](https://bgard68.github.io/arkansas-tornado-dashboard/?state=ALL) | all seven, about 3.5 MB to download |

**All states** shows the seven on one map. A tornado that crossed a state line is in the file of every listed state it touched; there it counts once, with the deaths and injuries of the listed states. Use that page for a total: adding up the single pages counts such tornadoes more than once.

**Pick one state in the State menu** while all are shown, and the whole page is about that state: the figures, charts and lists are those of its own page, and the map goes to it, with the neighbors as dim outlines. To get back, use **Back to all states** above the map, the Esc key, the browser's Back button, or All states in the menu. An address such as [`?state=ALL&focus=TX`](https://bgard68.github.io/arkansas-tornado-dashboard/?state=ALL&focus=TX) opens it that way.

**Arkansas had the closest review.** Its records got the most checking by hand, and its city hits were compared with the written accounts where there are any. The other states follow the same rules, but their city hits rest on the drawn paths and were not checked against written accounts.

## What the page opens with

- **The last three years.** The map, figures and lists start with 2024 to 2026. Choose an earlier year in the **From** menu to see more, back to 1977. **Reset** returns to the last three years.
- **The look of a printed atlas.** Cities are dots, state capitals are stars, and the names of the surrounding states stand around the map. The **Colors** menu has two themes: Light, which the page starts with, and Dark. Your browser remembers which one you chose, and nothing is sent anywhere.

## Roads on the map

Two boxes under the map add roads. Roads is ticked at first and Street map is not. Neither choice is remembered.

### The Roads box

**Roads** draws interstates, U.S. highways, state highways and other main roads as thin lines under the tornado paths, and in Arkansas local roads too. They are gray, except that the light theme has orange interstates. Untick the box to hide them. These roads come from files that are part of this site.

- Interstates show from zoom 4, U.S. highways from zoom 6.5 and the other roads from zoom 8.5. From zoom 11 a note says that tornado paths are approximate and must not be read to the street. In the six other states, closer than zoom 13 all roads are hidden, and with one of them chosen the map stops at zoom 14. A note beside the box says when to zoom in or out.
- Route numbers show on signs: a blue shield with a red top for an interstate, a white shield for a U.S. highway and a white oval for a state highway. State highway numbers show from zoom 10. A sign never covers a place name or the selected path, so not every stretch has one.
- Only a plain numbered route gets a sign. Business, bypass and lettered routes such as US 71B or I-35E get none, and neither does a stretch that two routes share. [The data notes](docs/DATA.md#roads) say how the numbers were checked and what is left out.
- A state's roads file, 165 to 479 KB, is loaded only while the box is ticked and that state is in view. The page for all states loads all seven.
- **Local roads, Arkansas only.** Neighborhood streets, county roads, ramps and service roads show from zoom 11.5, and street names from zoom 14. The map goes down to zoom 16 there. Not every street has a name on the map: a name is left out where it would not fit or would cover something else.
- Each of the 75 Arkansas counties has a local roads file of its own, 61 to 691 KB. Only the counties in view are loaded, so the page opens as fast as without them.
- Private roads, alleys, trails and parking lots are left out. The six other states have no local roads here. For all seven states together the Census source files were about 765 MB zipped when measured once, on December 25, 2026.
- Roads cannot be chosen.

### The Street map box

Tick **Street map** to show a street map from OpenStreetMap under the tornado paths: local streets and their names, creeks and places, down to zoom 17.

- Its pictures come from OpenStreetMap's server, not from this site. While the box is ticked, OpenStreetMap receives your internet address, your browser type, this site's address and the area you view. Nothing is sent until you tick it.
- The street map has its own roads and names. While it is on, the lines and signs of the Roads box are not drawn. The page's own place names, county outlines and tornado paths stay, because the street map's names are hard to read under the paths.
- It needs an internet connection and is not offered when the page is opened from a folder. OpenStreetMap does not promise the service: if its pictures do not come, the box unticks itself and says so.
- Tornado paths are approximate. A line over a street or building does not mean it was hit.
- © OpenStreetMap contributors. The map data is available under the Open Database License: see [openstreetmap.org/copyright](https://www.openstreetmap.org/copyright).

## Run it

There is nothing to install or build. Use whichever suits you:

- Open the [live site](https://bgard68.github.io/arkansas-tornado-dashboard/).
- Download the repository and double-click `index.html`. It works offline, except for the Street map box, which is not offered there.
- Run `npm start` to serve it from your own computer. This needs [Node.js](https://nodejs.org/).

## The night of December 22, 2026

**When the data was collected on December 23, no tornado had been confirmed in Arkansas for that night.** The National Weather Service did issue tornado warnings for parts of the state, based on radar. The dashboard shows them as *warned areas*, separate from tornado paths, and does not count them as tornadoes. Damage surveys can take days, so this can change with a later refresh.

For the other states, that night was checked on December 25. Each state's page has its own summary of it.

## Where the data comes from

| Source | Used for |
|---|---|
| [NWS Storm Prediction Center](https://www.spc.noaa.gov/wcm/) | Tornadoes through 2025 |
| [NCEI Storm Events Database](https://www.ncei.noaa.gov/stormevents/) | Tornadoes from January to August 2026, though some offices have not filed August yet. Also refines the records for 1977 to 2025 |
| [NWS Damage Assessment Toolkit](https://apps.dat.noaa.gov/stormdamage/damageviewer/) | Surveyed paths, mostly from 2016 on, and tornadoes after August 2026 |
| [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/) | Archived NWS warnings and storm reports for the last night |
| [U.S. Census Bureau](https://www.census.gov/) | County and city boundaries, city populations |
| [U.S. Census Bureau, TIGER/Line Shapefiles 2025](https://www2.census.gov/geo/tiger/TIGER2025/PRISECROADS/) | Roads: interstates, U.S. highways, state highways and other main roads, and their route numbers |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | The street map under the paths, only while the Street map box is ticked. © OpenStreetMap contributors |

Keep these limits in mind:

- **Paths are mostly straight lines** between a recorded start and end. The real track may have curved, so "crossed this city" can be wrong near the edge of a path.
- **Some tornadoes have only one recorded location** and appear as a point.
- **2026 is preliminary.** Ratings, paths and casualties can still change.
- **Older records are less complete.** Weak tornadoes were reported less often in earlier decades, so a rising count does not by itself mean more tornadoes.
- **Ratings before February 2007** used the original F scale. A tornado's own details show F; the filters, totals and legend use EF for both.
- **Deaths and injuries belong to a whole tornado,** not to each county or city it crossed. Do not add them up across places.

[docs/DATA.md](docs/DATA.md) explains how the records are selected, matched and checked. [docs/REVIEWS.md](docs/REVIEWS.md) records the reviews: what they found, what was fixed, and what was not and why.

## Architecture

The page is plain HTML, CSS and JavaScript. It has no runtime npm dependencies, no server and no build step. [Leaflet](https://leafletjs.com/) is bundled. Nothing is loaded from another site unless you tick the Street map box, which shows map pictures from OpenStreetMap.

```text
public sources -> scripts/build-data.mjs -> one data file per state -> index.html + assets/js
```

| Part | Responsibility |
|---|---|
| `scripts/build-data.mjs` | Entry point: connects the downloads, the rules and the output file |
| `scripts/lib/` | Data rules. They take their input as arguments; only `files.mjs` reads or writes files |
| `data/tornado-data.js` | The generated data for Arkansas, loaded with the page |
| `assets/data/` | The generated data for the other states, one file each. The page loads one only when its state is chosen |
| `assets/js/`, `TornadoCore` files | The page's logic: the list of states, checking the data, filtering, totals, geometry, wording. No browser access. The build uses the same check |
| `assets/js/`, `TornadoUI` files | The views. `app.js` connects them to the logic |
| `scripts/site/` | Says which files make up the site, and how a request is read |
| `scripts/stage-site.mjs`, `scripts/serve.mjs` | Copy those files for the live site, or serve them on your own computer |
| `scripts/check-hygiene.mjs`, `scripts/check-commits.mjs`, `scripts/hygiene/` | The checks that keep sensitive text out of files, names and commits |

Dependencies point one way: views use the logic, and the logic does not know the views exist. ESLint enforces this, and `tests/repo/architecture.test.mjs` checks that the ESLint rules work and cover every file.

## Operations

You need Node.js 22.13 or later and [gitleaks](https://github.com/gitleaks/gitleaks). Install the development tools once with `npm ci`.

| Command | What it does |
|---|---|
| `npm run check` | Everything CI runs: secret scan, commit check, hygiene check, lint and tests |
| `npm run build:data -- --refresh` | Downloads the sources again and rebuilds the Arkansas data file. Add `--state TX` for another state |
| `npm run roads:local` | Rebuilds the 75 files with the local roads of Arkansas from the Census road archives, one download for each county. Add `-- --from <folder>` to use archives that you already have |
| `npm run roads` | Rebuilds the seven roads files from the Census road archives. Needed only for a new year of Census files. Add `--state TX` for one state |
| `npm start` | Serves the page at `http://127.0.0.1:8080/`, for this computer only. Use `npm start -- --port 9000` for another port |

**Refresh the data.** Only the repository owner may update the published data.

1. Run `npm run build:data -- --refresh` for Arkansas, and again with `--state` LA, MS, MO, OK, TN and TX. Refresh all seven for the same night, because the page for all states joins them. Add `--night YYYY-MM-DD` to choose which night counts as the last one.
2. Read the report it prints. It lists every record that was rejected, matched or in conflict. If a check fails, that state's data file is left as it was.
3. Run `npm run check`, open `index.html`, and review the diff. Each tornado is on its own line.
4. Commit the seven data files together and nothing else, so that they can be undone together.

**Deploy.** A push to `main` updates the live site only if it changes `index.html`, `assets/`, `vendor/` or a data file, and only after `npm run check` passes there. Changes to documentation, tests, tooling or workflows deploy nothing. The **Deploy site** workflow can also be started by hand.

**Roll back.** Run `git revert <commit>` on the data commit and push. That deploys the previous data.

### Before you commit

This repository is public. Turn on its git hooks once per clone:

```sh
git config core.hooksPath .githooks
```

They block a commit that contains secrets, credentials, `.env` files, chat transcripts, AI assistant files, email addresses, paths from your computer, or wrong line endings. The commit message is checked too, and your git email must be your [GitHub noreply address](https://github.com/settings/emails). If a tool is missing, the commit is blocked instead of going unchecked. CI repeats the checks.

Line endings are set in `.gitattributes`, so `core.autocrlf` does not matter. Git LFS is not used.

## License

The code is under the [MIT License](LICENSE). Leaflet 1.9.4 is included under its own [BSD 2-Clause License](vendor/leaflet/LICENSE), copyright Volodymyr Agafonkin and CloudMade. The data comes from the public sources listed above.

To report a security problem, see [SECURITY.md](SECURITY.md).
