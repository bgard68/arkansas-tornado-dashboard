// Which files a build needs, and turning each into text or features.
import { gunzipSync } from 'node:zlib';
import { DOWNLOAD_LIMITS, NWS_OFFICES, SPC_LAST_YEAR, SURVEY_BOX, URLS } from './config.mjs';
import { ARKANSAS_FIPS, NEIGHBOUR_FIPS } from './codes.mjs';
import { isTornadoWarning } from './iem.mjs';
import { isoSeconds } from './time.mjs';

function arcgisQuery(layer, parameters) {
  return `${layer}/query?${new URLSearchParams({ outFields: '*', outSR: '4326', ...parameters })}`;
}

const SURVEYS_URL = arcgisQuery(URLS.datLines, {
  where: '1=1',
  geometry: SURVEY_BOX,
  geometryType: 'esriGeometryEnvelope',
  inSR: '4326',
  spatialRel: 'esriSpatialRelIntersects',
  returnGeometry: 'true',
  f: 'json',
});

function reportsUrl(start, end) {
  const stamp = (epoch) => new Date(epoch).toISOString().replace(/\D/g, '').slice(0, 12);
  return `${URLS.iem}/lsr.php?sts=${stamp(start)}&ets=${stamp(end)}&wfos=${NWS_OFFICES.join(',')}`;
}

function warningsUrl(start, end) {
  const offices = NWS_OFFICES.map((office) => `wfos=${office}`).join('&');
  return `${URLS.iem}/sbw.py?sts=${isoSeconds(start)}&ets=${isoSeconds(end)}&${offices}`;
}

const inStates = (codes) => `STATE IN (${codes.map((code) => `'${code}'`).join(',')})`;
const boundaryUrl = (layer, codes) => arcgisQuery(layer, { where: inStates(codes), f: 'geojson' });

const asText = (content) => content.toString('utf8');
const unzip = (content) => asText(gunzipSync(content, { maxOutputLength: DOWNLOAD_LIMITS.maxUnzippedBytes }));

export function parseFeatures(content) {
  const value = JSON.parse(asText(content));
  if (value.error) throw new Error(`The server answered with an error: ${JSON.stringify(value.error)}`);
  if (value.exceededTransferLimit || value.properties?.exceededTransferLimit) {
    throw new Error('The answer was cut short by the server\'s record limit');
  }
  if (!Array.isArray(value.features)) throw new Error('The answer has no feature list');
  return value.features;
}

/** Real warnings are a few thousand characters; the limit keeps a broken answer from stalling the build. */
const MAX_WARNING_LENGTH = 50_000;

export function parseWarningText(content) {
  if (content.length > MAX_WARNING_LENGTH) throw new Error('The answer is too long for an NWS warning');
  const text = asText(content);
  if (!text.includes('.NEW.')) throw new Error('The answer is not a new NWS warning');
  return text;
}

/** Newest Storm Events details file for a year; NCEI puts the creation date in the name. */
export function newestStormEventsFile(indexHtml, year) {
  const names = indexHtml.match(new RegExp(`StormEvents_details-ftp_v1\\.0_d${year}_c\\d{8}\\.csv\\.gz`, 'g'));
  if (!names) throw new Error(`NCEI lists no Storm Events file for ${year}`);
  return names.sort().at(-1);
}

const PRODUCT_ID = /^\d{12}-K[A-Z]{3}-WFUS5\d-TOR[A-Z\d]{3}$/;

/** Official text of each tornado warning, keyed by product id. */
async function gatherWarningTexts(get, warnings) {
  const texts = new Map();
  for (const { product_id: product } of warnings.map((feature) => feature.properties).filter(isTornadoWarning)) {
    if (!PRODUCT_ID.test(product)) throw new Error('Unexpected NWS product id in the warning list');
    const { value } = await get(`warning-${product}.txt`, URLS.iemText + product, { parse: parseWarningText, immutable: true });
    texts.set(product, value);
  }
  return texts;
}

/**
 * Fetches everything for one night. `get(name, url, {parse})` returns {value, retrieved}.
 * Downloads run one at a time to stay polite to public servers. Past years stay zipped until
 * they are read, because all of them unzipped would not fit in memory together.
 */
export async function gatherInputs(get, window) {
  const { startYear, endYear } = window.data;
  const { nightOf, start, end } = window.night;

  const index = await get('ncei-index.html', URLS.nceiIndex, { parse: asText });
  const stormEventsOf = async (year, parse) => {
    const name = newestStormEventsFile(index.value, year);
    return { name, ...await get(name, URLS.nceiIndex + name, { parse, immutable: true }) };
  };
  const pastStormEvents = [];
  for (let year = startYear; year <= SPC_LAST_YEAR; year += 1) {
    const { value, retrieved } = await stormEventsOf(year, (content) => content);
    pastStormEvents.push({ retrieved, readText: () => unzip(value) });
  }
  const warnings = await get(`iem-warnings-${nightOf}.json`, warningsUrl(start, end), { parse: parseFeatures });
  return {
    spcTornadoes: await get('spc-tornadoes.csv', URLS.spcTornadoes, { parse: asText }),
    spcSegments: await get('spc-segments.csv', URLS.spcSegments, { parse: asText }),
    pastStormEvents,
    stormEvents: await stormEventsOf(endYear, unzip),
    surveys: await get(`dat-lines-${nightOf}.json`, SURVEYS_URL, { parse: parseFeatures }),
    yearReports: await get(`iem-reports-${nightOf}.json`, reportsUrl(Date.UTC(endYear, 0, 1, 6), end), { parse: parseFeatures }),
    warnings,
    warningTexts: await gatherWarningTexts(get, warnings.value),
    states: await get('states.json', boundaryUrl(URLS.states, NEIGHBOUR_FIPS), { parse: parseFeatures }),
    counties: await get('counties.json', boundaryUrl(URLS.counties, [ARKANSAS_FIPS]), { parse: parseFeatures }),
    places: await get('places.json', boundaryUrl(URLS.places, [ARKANSAS_FIPS]), { parse: parseFeatures }),
    population: await get('population.csv', URLS.population, { parse: asText }),
  };
}
