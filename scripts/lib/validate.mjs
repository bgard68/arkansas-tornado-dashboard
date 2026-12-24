// Last gates before publishing. The page's own validator (assets/js/validate.js) checks the file
// format and runs in the build too; this module checks what the page does not.
import { SANITY } from './config.mjs';
import { ARKANSAS, REGION_STATES } from './codes.mjs';
import { isImpact } from './impact.mjs';

/** Tracks may leave Arkansas, but not this box around it and its neighbours. */
const REGION = { south: 31, north: 39, west: -97, east: -87 };
const ID_FORMAT = /^(?:spc-\d{8}-\d{1,10}(?:-\d{1,3})?|ncei-\d{1,12}|dat-\d{1,12})$/;

const inRegion = ([lat, lon]) => lat >= REGION.south && lat <= REGION.north && lon >= REGION.west && lon <= REGION.east;
const isSortedSet = (list) => list.every((value, index) => index === 0 || list[index - 1] < value);

function tornadoProblems(tornado) {
  const checks = {
    'malformed id': ID_FORMAT.test(tornado.id) && tornado.id.startsWith(`${tornado.source}-`),
    'figures out of range': isImpact(tornado) && (!tornado.ar || isImpact(tornado.ar)),
    'path outside the region': tornado.path.every(inRegion),
    'no county': tornado.counties.length > 0,
    'counties or cities repeated or unsorted': isSortedSet(tornado.counties) && isSortedSet(tornado.cities),
    'unknown start state': REGION_STATES.has(tornado.startState),
    'start state contradicts multiState': tornado.startState === ARKANSAS || tornado.multiState,
    'cities on a record with an unreliable location': !tornado.locationConflict || tornado.cities.length === 0,
    'location conflict without a note': !tornado.locationConflict || tornado.notes?.length > 0,
  };
  return Object.entries(checks).filter(([, passed]) => !passed).map(([problem]) => `${tornado.id}: ${problem}`);
}

export function findRecordProblems({ tornadoes, counties, places }) {
  return [
    ...tornadoes.flatMap(tornadoProblems),
    ...[...counties, ...places].filter((area) => !area.polygons.flat(2).every(inRegion))
      .map((area) => `${area.name}: boundary outside the region`),
  ];
}

const isFromSpc = (tornado) => tornado.source === 'spc';
const isSurveyed = (tornado) => tornado.geom === 'survey';
const followsCountyPoints = (tornado) => tornado.geom === 'segments';
const yearOf = (tornado) => String(tornado.date).slice(0, 4);

/** Years that only preliminary sources covered in the existing file and only SPC covers now. */
function findMovedYears(tornadoes, previousTornadoes) {
  const now = Map.groupBy(tornadoes, yearOf);
  const before = Map.groupBy(previousTornadoes, yearOf);
  return new Set([...before.keys()].filter((year) => (
    !before.get(year).some(isFromSpc) && now.has(year) && now.get(year).every(isFromSpc))));
}

/**
 * Lists that must not shrink. NCEI and the surveys count together for the current year, because a
 * tornado moves from one to the other when its office files.
 */
function listParts(tornadoes, movedYears) {
  const { true: moved = [], false: settled = [] } = Object.groupBy(
    tornadoes, (tornado) => movedYears.has(yearOf(tornado)));
  return {
    spc: settled.filter(isFromSpc),
    currentYear: settled.filter((tornado) => !isFromSpc(tornado)),
    surveyed: settled.filter(isSurveyed),
    // In a moved year the surveys have their own limit, so only paths through county points count here.
    detailedPaths: [
      ...settled.filter((tornado) => isSurveyed(tornado) || followsCountyPoints(tornado)),
      ...moved.filter(followsCountyPoints),
    ],
    movedYear: moved,
    movedYearSurveyed: moved.filter(isSurveyed),
  };
}

/** Leaves out years before the new window: the oldest year drops out when the window moves on. */
const inWindow = (tornadoes, window) => (
  window ? tornadoes.filter((tornado) => Number(yearOf(tornado)) >= window.startYear) : tornadoes);

/** Tornadoes missing in each year, so that a gain in one year cannot hide a loss in another. */
function countLost(now, before) {
  const left = Map.groupBy(now, yearOf);
  return [...Map.groupBy(before, yearOf)]
    .reduce((lost, [year, list]) => lost + Math.max(0, list.length - (left.get(year)?.length ?? 0)), 0);
}

function lossProblems({ tornadoes }, previousTornadoes) {
  const movedYears = findMovedYears(tornadoes, previousTornadoes);
  const now = listParts(tornadoes, movedYears);
  const before = listParts(previousTornadoes, movedYears);
  return Object.entries(SANITY.maxLost)
    .map(([part, allowed]) => ({ part, allowed, lost: countLost(now[part], before[part]) }))
    .filter(({ allowed, lost }) => lost > allowed)
    .map(({ part, allowed, lost }) => `${part}: ${now[part].length} tornadoes, down from ${before[part].length} `
      + `in the existing file; ${lost} lost counted by year, ${allowed} allowed`);
}

/** Signs that a source was empty, cut short or badly changed since the last good build. */
export function findSanityProblems({ dataset, sourceRows, reportEntries, previous }) {
  const { tornadoes, counties, places } = dataset;
  const populated = places.filter((place) => place.pop !== null).length;
  const checks = {
    [`SPC has only ${sourceRows.spc} rows`]: sourceRows.spc >= SANITY.spcRows,
    [`NCEI has only ${sourceRows.ncei} rows`]: sourceRows.ncei >= SANITY.nceiRows,
    [`only ${sourceRows.surveys} damage-survey lines`]: sourceRows.surveys >= SANITY.surveyLines,
    [`only ${sourceRows.stormReports} storm reports this year`]: sourceRows.stormReports >= SANITY.stormReports,
    [`${counties.length} counties, expected ${SANITY.counties}`]: counties.length === SANITY.counties,
    [`only ${places.length} places`]: places.length >= SANITY.places,
    [`only ${populated} places have a population`]: populated >= places.length * SANITY.placesWithPopulation,
    [`only ${tornadoes.length} tornadoes`]: tornadoes.length >= SANITY.tornadoes,
  };
  return [
    ...Object.entries(checks).filter(([, passed]) => !passed).map(([problem]) => problem),
    ...(previous ? lossProblems(dataset, inWindow(previous.tornadoes, dataset.window)) : []),
    ...reportEntries.filter((entry) => entry.kind === 'rejected-row' && entry.blocking)
      .map((entry) => `rejected Arkansas or unreadable row: ${entry.source} ${entry.id}: ${entry.reason}`),
  ];
}
