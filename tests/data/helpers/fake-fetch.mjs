// Loaded before the build script (node --import) so that a test run never touches the network.
// Each address the build may ask for is answered from a file in SOURCES_DIR; no file means 404.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const NAMES = [
  [/_actual_tornadoes\.csv$/, 'spc-tornadoes.csv'],
  [/_all_tornadoes\.csv$/, 'spc-segments.csv'],
  [/\/stormevents\/csvfiles\/$/, 'ncei-index.html'],
  [/_d2026_c\d{8}\.csv\.gz$/, 'ncei-2026.csv.gz'],
  [/_d\d{4}_c\d{8}\.csv\.gz$/, 'ncei-past.csv.gz'],
  [/nws_damageassessmenttoolkit/, 'surveys.json'],
  [/\/sbw\.py\?/, 'warnings.json'],
  [/\/lsr\.php\?/, 'reports.json'],
  [/\/nwstext\//, 'warning.txt'],
  [/State_County\/MapServer\/7\//, 'states.json'],
  [/State_County\/MapServer\/11\//, 'counties.json'],
  [/Places_/, 'places.json'],
  [/sub-est/, 'population.csv'],
];

globalThis.fetch = async (url) => {
  const name = NAMES.find(([pattern]) => pattern.test(url))?.[1] ?? 'unknown address';
  const file = path.join(process.env.SOURCES_DIR, name);
  return existsSync(file) ? new Response(readFileSync(file)) : new Response('missing', { status: 404 });
};
