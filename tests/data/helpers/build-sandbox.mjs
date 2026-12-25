// Runs the real build script end to end on made-up sources, in a temporary copy of the project.
// The copy differs in one way: the three tables of reviewed records are empty, because they name
// real tornadoes. The sources are just large enough to pass the build's own minimum sizes.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { SANITY } from '../../../scripts/lib/config.mjs';
import { csvOf, nceiRow, spcRow, surveyFeature } from './fixtures.mjs';
import { countyFeatures, COUNTY_SIZE, placeFeature, populationRow, stateFeatures } from './world.mjs';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const FAKE_FETCH = new URL('./fake-fetch.mjs', import.meta.url).href;
const COPIED = ['scripts/build-data.mjs', 'scripts/lib', 'assets/js/core.js', 'assets/js/states.js', 'assets/js/validate.js'];
const TABLES = [
  ['scripts/lib/overrides.mjs', 'OVERRIDES'],
  ['scripts/lib/struck-towns.mjs', 'STRUCK_TOWNS'],
  ['scripts/lib/struck-towns.mjs', 'TOWNS_OUTSIDE'],
];

export const PRODUCT = '202612230537-KLZK-WFUS54-TORLZK';
const PLACES_PER_COUNTY = Math.ceil(SANITY.places / 75);

/** `count` lines that only add to a file's size: rows the build counts but does not use. */
const filler = (row, count) => csvOf([row]).split('\n')[1].concat('\n').repeat(count);
const withFiller = (rows, fillerRow, count) => csvOf(rows) + filler(fillerRow, count);

/** One short tornado in county 1 per day, from 1977 on. */
function spcTornadoes() {
  return Array.from({ length: SANITY.tornadoes }, (_, index) => {
    const date = new Date(Date.UTC(1977, 0, 1 + index)).toISOString().slice(0, 10);
    return spcRow({ om: String(index + 1), yr: date.slice(0, 4), date });
  });
}

function placeList() {
  return Array.from({ length: PLACES_PER_COUNTY * 75 }, (_, index) => {
    const [west, south] = countyFeatures()[index % 75].geometry.coordinates[0][0];
    const step = COUNTY_SIZE / (PLACES_PER_COUNTY + 1);
    return {
      geoid: `05${String(index + 1).padStart(5, '0')}`, name: `Place ${index + 1}`,
      south: south + 0.01 + Math.floor(index / 75) * step, west: west + 0.15, size: 0.01,
    };
  });
}

export const reportFeature = (changes = {}) => ({ properties: {
  st: 'AR', valid: '2026-12-23T05:38:00Z', type: 'T', typetext: 'TORNADO', city: 'Place 1', county: 'County 1',
  lat: 34.1, lon: -93.9, source: 'Public', remark: 'Seen.', ...changes,
} });

/** Every source as a value a test may change before writing it. */
export function goodSources() {
  const places = placeList();
  return {
    spcRows: spcTornadoes(),
    spcFiller: SANITY.spcRows,
    nceiStamp: '20261119',
    nceiRows: [nceiRow({ EVENT_ID: '77', BEGIN_YEARMONTH: '202601', BEGIN_DATE_TIME: '07-JAN-26 12:00:00', END_DATE_TIME: '07-JAN-26 12:05:00' })],
    surveys: Array.from({ length: SANITY.surveyLines }, (_, index) => surveyFeature({ id: index + 1, efscale: 'TSTM/Wind' })),
    reports: [reportFeature(), ...Array.from({ length: SANITY.stormReports }, () => reportFeature({ st: 'TX' }))],
    warnings: [{
      properties: {
        phenomena: 'TO', significance: 'W', status: 'NEW', wfo: 'LZK', eventid: 48, issue: '2026-12-23T05:37:00Z',
        expire: '2026-12-23T06:15:00Z', tornadotag: 'RADAR INDICATED', product_id: PRODUCT,
      },
      geometry: { type: 'MultiPolygon', coordinates: [countyFeatures()[0].geometry.coordinates] },
    }],
    warningText: 'WFUS54 KLZK 230537\nTORLZK\nARC001-003-230615-\n/O.NEW.KLZK.TO.W.0048.261223T0537Z-261223T0615Z/\n',
    counties: countyFeatures(), states: stateFeatures(), places: places.map(placeFeature),
    population: places.map(({ geoid }) => populationRow(geoid)),
  };
}

const newFolder = () => mkdtempSync(path.join(os.tmpdir(), 'tornado-build-'));

export function createSandbox() {
  const root = newFolder();
  mkdirSync(path.join(root, 'sources'));
  for (const entry of COPIED) cpSync(path.join(REPO, entry), path.join(root, entry), { recursive: true });
  writeFileSync(path.join(root, 'package.json'), '{"type":"module"}\n');
  for (const [file, name] of TABLES) {
    const text = readFileSync(path.join(root, file), 'utf8');
    const emptied = text.replace(new RegExp(`(export const ${name} = \\[)[\\s\\S]*?\\n\\];`), '$1];');
    assert.notEqual(emptied, text, `${name} was not found in ${file}`);
    writeFileSync(path.join(root, file), emptied);
  }
  return sandboxAt(root);
}

function sandboxAt(root) {
  const sources = path.join(root, 'sources');
  const output = path.join(root, 'data', 'tornado-data.js');
  const put = (name, content) => writeFileSync(path.join(sources, name), content);
  const putFeatures = (name, features) => put(name, JSON.stringify({ features }));
  return {
    /** The same project, sources, downloads and published file in a folder of its own. */
    clone() {
      const copy = newFolder();
      cpSync(root, copy, { recursive: true });
      return sandboxAt(copy);
    },
    writeSources(values) {
      const old = Object.fromEntries(Object.keys(spcRow()).map((name) => [name, name === 'yr' ? '1950' : '']));
      const spc = withFiller(values.spcRows, old, values.spcFiller);
      put('spc-tornadoes.csv', spc);
      put('spc-segments.csv', spc);
      const nameOf = (year, stamp) => `StormEvents_details-ftp_v1.0_d${year}_c${stamp}.csv.gz`;
      const pastNames = Array.from({ length: 49 }, (_, index) => nameOf(1977 + index, '20260323'));
      put('ncei-index.html', [...pastNames, nameOf(2026, values.nceiStamp)].join('\n'));
      const hail = nceiRow({ EVENT_TYPE: 'Hail', BEGIN_YEARMONTH: '202601' });
      put('ncei-2026.csv.gz', gzipSync(withFiller(values.nceiRows, hail, SANITY.nceiRows)));
      put('ncei-past.csv.gz', gzipSync(csvOf([hail])));
      put('population.csv', csvOf(values.population));
      put('warning.txt', values.warningText);
      for (const name of ['surveys', 'reports', 'warnings', 'states', 'counties', 'places']) putFeatures(`${name}.json`, values[name]);
    },
    /** Replaces one source file with any text. */
    putRaw: put,
    run: (...args) => new Promise((resolve) => {
      execFile(
        process.execPath, ['--import', FAKE_FETCH, path.join(root, 'scripts/build-data.mjs'), ...args],
        { env: { ...process.env, SOURCES_DIR: sources }, timeout: 60_000, maxBuffer: 16 * 1024 * 1024 },
        // A failed build is a result to check, so its exit code is returned and not thrown.
        (error, stdout, stderr) => resolve({ status: error ? error.code : 0, stdout, stderr }),
      );
    }),
    readOutput: () => readFileSync(output, 'utf8'),
    removeOutput: () => rmSync(output),
    outputFiles: () => readdirSync(path.dirname(output)),
    remove: () => rmSync(root, { recursive: true, force: true }),
  };
}
