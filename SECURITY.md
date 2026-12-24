# Security policy

## Reporting a vulnerability

Please report it privately through GitHub: open the repository's **Security** tab
and choose **Report a vulnerability**. Do not open a public issue for it.

Include what is affected, how to reproduce it, and what somebody could do with it.
Never paste a real password, token or key into a report.

## What is covered

Only the current `main` branch is maintained.

The dashboard is a static page. It has no server, accounts, cookies or analytics.
Reports that are especially useful:

- script or markup injection through the tornado, warning or storm report data
- a request that escapes the project folder in the local server, `scripts/serve.mjs`
- a way past the hygiene check or the secret scan
- a problem in the bundled copy of Leaflet

## Known advisory in the bundled Leaflet

Leaflet is a copy in `vendor/`, not an npm dependency, so `npm audit` and Dependabot
do not report on it. Its advisories have to be checked by hand.

[CVE-2025-69993](https://github.com/advisories/GHSA-h5cx-hfj5-x8v3) lists Leaflet up to
and including 1.9.4, the bundled version: `bindPopup` writes a string as raw HTML, and
tooltips treat strings the same way. This site uses no Leaflet popups and gives tooltips
DOM nodes, never strings, so the data cannot become markup that way.
`tests/ui/map-tips.test.mjs` checks the tooltips. Passing a string to either one would
make the site affected.

## Data errors

Wrong or missing tornado data is not a security problem. Open a normal issue for it.
