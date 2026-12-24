# Arkansas Tornado Dashboard

[![CI](https://github.com/bgard68/arkansas-tornado-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/bgard68/arkansas-tornado-dashboard/actions/workflows/ci.yml)
[![CodeQL](https://github.com/bgard68/arkansas-tornado-dashboard/actions/workflows/codeql.yml/badge.svg)](https://github.com/bgard68/arkansas-tornado-dashboard/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

An interactive map of the recorded tornado paths in Arkansas from 1977 to 2026. Pick a county or a city to see which tornadoes crossed it, when, how strong they were, and how many people were hurt.

**Try it: [bgard68.github.io/arkansas-tornado-dashboard](https://bgard68.github.io/arkansas-tornado-dashboard/)**

[![The dashboard: tornado paths on a map of Arkansas, with filters and totals](docs/screenshot.png)](https://bgard68.github.io/arkansas-tornado-dashboard/)

> **Not an official National Weather Service product. Do not use it for safety decisions.** For current warnings, follow [weather.gov](https://www.weather.gov/).

## Run it

There is nothing to install or build. Use whichever suits you:

- Open the [live site](https://bgard68.github.io/arkansas-tornado-dashboard/).
- Download the repository and double-click `index.html`. It works offline.
- Run `npm start` to serve it from your own computer. This needs [Node.js](https://nodejs.org/).

## The night of December 22, 2026

**When the data was collected on December 23, no tornado had been confirmed in Arkansas for that night.** The National Weather Service did issue tornado warnings for parts of the state, based on radar. The dashboard shows them as *warned areas*, separate from tornado paths, and does not count them as tornadoes. Damage surveys can take days, so this can change with a later refresh.

## Where the data comes from

| Source | Used for |
|---|---|
| [NWS Storm Prediction Center](https://www.spc.noaa.gov/wcm/) | Tornadoes through 2025 |
| [NCEI Storm Events Database](https://www.ncei.noaa.gov/stormevents/) | Tornadoes from January to August 2026, though some offices have not filed August yet. Also refines the records for 1977 to 2025 |
| [NWS Damage Assessment Toolkit](https://apps.dat.noaa.gov/stormdamage/damageviewer/) | Surveyed paths, mostly from 2016 on, and tornadoes after August 2026 |
| [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/) | Archived NWS warnings and storm reports for the last night |
| [U.S. Census Bureau](https://www.census.gov/) | County and city boundaries, city populations |

Keep these limits in mind:

- **Paths are mostly straight lines** between a recorded start and end. The real track may have curved, so "crossed this city" can be wrong near the edge of a path.
- **Some tornadoes have only one recorded location** and appear as a point.
- **2026 is preliminary.** Ratings, paths and casualties can still change.
- **Older records are less complete.** Weak tornadoes were reported less often in earlier decades, so a rising count does not by itself mean more tornadoes.
- **Ratings before February 2007** used the original F scale. A tornado's own details show F; the filters, totals and legend use EF for both.
- **Deaths and injuries belong to a whole tornado,** not to each county or city it crossed. Do not add them up across places.

[docs/DATA.md](docs/DATA.md) explains how the records are selected, matched and checked.

## Architecture

The page is plain HTML, CSS and JavaScript. It has no runtime npm dependencies, no server and no build step. [Leaflet](https://leafletjs.com/) is bundled, and nothing is loaded from another site.

```text
public sources -> scripts/build-data.mjs -> data/tornado-data.js -> index.html + assets/js
```

| Part | Responsibility |
|---|---|
| `scripts/build-data.mjs` | Entry point: connects the downloads, the rules and the output file |
| `scripts/lib/` | Data rules. They take their input as arguments; only `files.mjs` reads or writes files |
| `data/tornado-data.js` | The generated data, and the only thing the scripts and the page share |
| `assets/js/`, `TornadoCore` files | The page's logic: checking the data, filtering, totals, geometry, wording. No browser access |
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
| `npm run build:data -- --refresh` | Downloads the sources again and rebuilds the data file |
| `npm start` | Serves the page at `http://127.0.0.1:8080/`, for this computer only. Use `npm start -- --port 9000` for another port |

**Refresh the data.** Only the repository owner may update the published data.

1. Run `npm run build:data -- --refresh`. Add `--night YYYY-MM-DD` to choose which night counts as the last one.
2. Read the report it prints. It lists every record that was rejected, matched or in conflict. If a check fails, the existing data file is left as it was.
3. Run `npm run check`, open `index.html`, and review the diff. Each tornado is on its own line.
4. Commit the data file by itself, so that it can be undone by itself.

**Deploy.** A push to `main` updates the live site only if it changes `index.html`, `assets/`, `vendor/` or the data file, and only after `npm run check` passes there. Changes to documentation, tests, tooling or workflows deploy nothing. The **Deploy site** workflow can also be started by hand.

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
