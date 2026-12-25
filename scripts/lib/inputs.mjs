// Which files a build needs, and turning each into text or features.
import { gunzipSync } from 'node:zlib';
import { DOWNLOAD_LIMITS, SPC_LAST_YEAR, URLS } from './config.mjs';
import { isTornadoWarning } from './iem.mjs';
import { ARKANSAS } from './states.mjs';
import { isoSeconds } from './time.mjs';

function arcgisQuery(layer, parameters) {
  return `${layer}/query?${new URLSearchParams({ outFields: '*', outSR: '4326', ...parameters })}`;
}

const surveysUrl = (box, page = {}) => arcgisQuery(URLS.datLines, {
  where: '1=1',
  geometry: box,
  geometryType: 'esriGeometryEnvelope',
  inSR: '4326',
  spatialRel: 'esriSpatialRelIntersects',
  returnGeometry: 'true',
  ...page,
  f: 'json',
});

function reportsUrl(start, end, offices) {
  const stamp = (epoch) => new Date(epoch).toISOString().replace(/\D/g, '').slice(0, 12);
  return `${URLS.iem}/lsr.php?sts=${stamp(start)}&ets=${stamp(end)}&wfos=${offices.join(',')}`;
}

function warningsUrl(start, end, offices) {
  const chosen = offices.map((office) => `wfos=${office}`).join('&');
  return `${URLS.iem}/sbw.py?sts=${isoSeconds(start)}&ets=${isoSeconds(end)}&${chosen}`;
}

const inStates = (codes) => `STATE IN (${codes.map((code) => `'${code}'`).join(',')})`;
const boundaryUrl = (layer, codes) => arcgisQuery(layer, { where: inStates(codes), f: 'geojson' });

const asText = (content) => content.toString('utf8');
const unzip = (content) => asText(gunzipSync(content, { maxOutputLength: DOWNLOAD_LIMITS.maxUnzippedBytes }));

const LIMIT_REACHED = 'The answer was cut short by the server\'s record limit';

function parseAnswer(content) {
  const value = JSON.parse(asText(content));
  if (value.error) throw new Error(`The server answered with an error: ${JSON.stringify(value.error)}`);
  if (!Array.isArray(value.features)) throw new Error('The answer has no feature list');
  return { features: value.features, isCut: Boolean(value.exceededTransferLimit || value.properties?.exceededTransferLimit) };
}

export function parseFeatures(content) {
  const { features, isCut } = parseAnswer(content);
  if (isCut) throw new Error(LIMIT_REACHED);
  return features;
}

/** The storm report server sends no more rows than this and does not say when it left some out. */
const REPORT_LIMIT = 10_000;

export function parseReports(content) {
  const features = parseFeatures(content);
  if (features.length >= REPORT_LIMIT) throw new Error(LIMIT_REACHED);
  return features;
}

/** This year's storm reports, in one answer or in one per office, which states then share. */
async function gatherReports(get, { nightOf, end }, year, { offices, hasReportsByOffice }) {
  const request = (name, chosen) => get(name, reportsUrl(Date.UTC(year, 0, 1, 6), end, chosen), { parse: parseReports });
  if (!hasReportsByOffice) return request(`iem-reports-${nightOf}.json`, offices);
  const answers = [];
  for (const office of offices) answers.push(await request(`iem-reports-${nightOf}-${office}.json`, [office]));
  return { value: answers.flatMap(({ value }) => value), retrieved: answers.map(({ retrieved }) => retrieved).sort()[0] };
}

/** Records asked for at a time where one answer cannot hold them all. */
const PAGE_SIZE = 1_000;
/** Several times what the list holds today, so that a server that ignores the page number cannot keep the build busy. */
const MAX_PAGES = 100;

/** One page of a longer list. Only a full page may say that more records follow. */
export function parsePage(content) {
  const { features, isCut } = parseAnswer(content);
  if (features.length > PAGE_SIZE || (isCut && features.length < PAGE_SIZE)) throw new Error(LIMIT_REACHED);
  return features;
}

/**
 * Damage surveys inside the state's search box. A named box is shared by several states and too
 * large for one answer, so it is read page by page, until a page is not full.
 */
async function gatherSurveys(get, nightOf, { box, name }) {
  if (!name) return get(`dat-lines-${nightOf}.json`, surveysUrl(box), { parse: parseFeatures });
  const pages = [];
  do {
    const number = pages.length;
    if (number === MAX_PAGES) throw new Error('The survey list does not end');
    const page = { orderByFields: 'objectid', resultOffset: String(number * PAGE_SIZE), resultRecordCount: String(PAGE_SIZE) };
    pages.push(await get(`dat-lines-${name}-${nightOf}-${number + 1}.json`, surveysUrl(box, page), { parse: parsePage }));
  } while (pages.at(-1).value.length === PAGE_SIZE);
  const value = pages.flatMap((page) => page.value);
  if (new Set(value.map(({ attributes }) => attributes.objectid)).size !== value.length) {
    throw new Error('The survey list changed while it was read; run again with --refresh');
  }
  return { value, retrieved: pages[0].retrieved };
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
export async function gatherInputs(get, window, state = ARKANSAS) {
  const { startYear, endYear } = window.data;
  const { nightOf, start, end } = window.night;
  const { offices, fileName } = state;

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
  const warnings = await get(fileName(`iem-warnings-${nightOf}.json`), warningsUrl(start, end, offices), { parse: parseFeatures });
  return {
    spcTornadoes: await get('spc-tornadoes.csv', URLS.spcTornadoes, { parse: asText }),
    spcSegments: await get('spc-segments.csv', URLS.spcSegments, { parse: asText }),
    pastStormEvents,
    stormEvents: await stormEventsOf(endYear, unzip),
    surveys: await gatherSurveys(get, nightOf, state.surveys),
    yearReports: await gatherReports(get, window.night, endYear, state),
    warnings,
    warningTexts: await gatherWarningTexts(get, warnings.value),
    states: await get(fileName('states.json'), boundaryUrl(URLS.states, state.neighbourFips), { parse: parseFeatures }),
    counties: await get(fileName('counties.json'), boundaryUrl(URLS.counties, [state.fips]), { parse: parseFeatures }),
    places: await get(fileName('places.json'), boundaryUrl(URLS.places, [state.fips]), { parse: parseFeatures }),
    population: await get(fileName('population.csv'), `${URLS.population}${Number(state.fips)}.csv`, { parse: asText }),
  };
}
