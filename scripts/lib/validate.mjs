// Last gates before publishing. The page's own validator (assets/js/validate.js) checks the file
// format and runs in the build too; this module checks what the page does not.
import { SANITY } from './config.mjs';
import { isImpact } from './impact.mjs';
import { ARKANSAS } from './states.mjs';

const ID_FORMAT = /^(?:spc-\d{8}-\d{1,10}(?:-\d{1,3})?|ncei-\d{1,12}|dat-\d{1,12})$/;

/** Tracks may leave the state, but not the box around it and the parts of its neighbours they can reach. */
const inRegion = ({ region: { south, north, west, east } }) => ([lat, lon]) => (
  lat >= south && lat <= north && lon >= west && lon <= east);
const isSortedSet = (list) => list.every((value, index) => index === 0 || list[index - 1] < value);

function tornadoProblems(tornado, state) {
  const share = tornado[state.shareKey];
  const checks = {
    'malformed id': ID_FORMAT.test(tornado.id) && tornado.id.startsWith(`${tornado.source}-`),
    'figures out of range': isImpact(tornado) && (!share || isImpact(share)),
    'path outside the region': tornado.path.every(inRegion(state)),
    'no county': tornado.counties.length > 0,
    'counties or cities repeated or unsorted': isSortedSet(tornado.counties) && isSortedSet(tornado.cities),
    'unknown start state': state.regionStates.has(tornado.startState),
    'start state contradicts multiState': tornado.startState === state.code || tornado.multiState,
    'cities on a record with an unreliable location': !tornado.locationConflict || tornado.cities.length === 0,
    'location conflict without a note': !tornado.locationConflict || tornado.notes?.length > 0,
  };
  return Object.entries(checks).filter(([, passed]) => !passed).map(([problem]) => `${tornado.id}: ${problem}`);
}

export function findRecordProblems({ tornadoes, counties, places }, state = ARKANSAS) {
  return [
    ...tornadoes.flatMap((tornado) => tornadoProblems(tornado, state)),
    ...[...counties, ...places].filter((area) => !area.polygons.flat(2).every(inRegion(state)))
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

/** Leaves out years before the new window: the oldest year drops out when the window moves on. */
const inWindow = (tornadoes, window) => (
  window ? tornadoes.filter((tornado) => Number(yearOf(tornado)) >= window.startYear) : tornadoes);

/**
 * Each year of the existing file: its tornadoes paired by id with the new ones, and those whose id
 * is gone. SPC keeps its ids, so in a year that is SPC's in both files nothing replaces those. In
 * other years ids change, when an office files with NCEI or SPC takes over, so new ones may.
 */
function compareYears(now, before) {
  const nowByYear = Map.groupBy(now, yearOf);
  return [...Map.groupBy(before, yearOf)].map(([year, earlier]) => {
    const later = nowByYear.get(year) ?? [];
    const laterById = new Map(later.map((tornado) => [tornado.id, tornado]));
    const earlierIds = new Set(earlier.map(({ id }) => id));
    return {
      pairs: earlier.filter(({ id }) => laterById.has(id)).map((tornado) => [tornado, laterById.get(tornado.id)]),
      gone: earlier.filter(({ id }) => !laterById.has(id)),
      replacements: [...earlier, ...later].every(isFromSpc) ? [] : later.filter(({ id }) => !earlierIds.has(id)),
    };
  });
}

const count = (list, matches) => list.filter(matches).length;
const countUnreplaced = ({ gone, replacements }, belongs) => (
  Math.max(0, count(gone, belongs) - count(replacements, belongs)));

const lostFrom = (belongs) => (year) => (
  count(year.pairs, ([earlier, later]) => belongs(earlier) && !belongs(later)) + countUnreplaced(year, belongs));

const isDetailed = (tornado) => isSurveyed(tornado) || followsCountyPoints(tornado);
const keepsDetail = (earlier, later) => (
  isSurveyed(later) || (followsCountyPoints(later) && later.path.length >= earlier.path.length));

/**
 * Paths that lost county-line points and got no survey line. Lost surveys have limits of their own.
 * Where ids change, a lost survey cannot be told from a lost county-point path, so it counts here
 * too, up to the number of county-point paths there were: better to stop than to miss one.
 */
const lostDetail = (year) => (
  count(year.pairs, ([earlier, later]) => followsCountyPoints(earlier) && !keepsDetail(earlier, later))
  + Math.min(count(year.gone, followsCountyPoints), countUnreplaced(year, isDetailed)));

/**
 * What must not shrink, by the names in SANITY.maxLost. NCEI and the surveys count together for the
 * current year, because a tornado moves from one to the other when its office files.
 */
function listParts(movedYears) {
  const isMoved = (tornado) => movedYears.has(yearOf(tornado));
  const part = (belongs, lostIn = lostFrom(belongs)) => ({ belongs, lostIn });
  return {
    spc: part((tornado) => !isMoved(tornado) && isFromSpc(tornado)),
    currentYear: part((tornado) => !isMoved(tornado) && !isFromSpc(tornado)),
    surveyed: part((tornado) => !isMoved(tornado) && isSurveyed(tornado)),
    detailedPaths: part(isDetailed, lostDetail),
    movedYear: part(isMoved),
    movedYearSurveyed: part((tornado) => isMoved(tornado) && isSurveyed(tornado)),
  };
}

function lossProblems({ tornadoes }, previousTornadoes) {
  const parts = listParts(findMovedYears(tornadoes, previousTornadoes));
  const years = compareYears(tornadoes, previousTornadoes);
  return Object.entries(SANITY.maxLost).flatMap(([name, allowed]) => {
    const { belongs, lostIn } = parts[name];
    const lost = years.reduce((total, year) => total + lostIn(year), 0);
    if (lost <= allowed) return [];
    const [now, before] = [count(tornadoes, belongs), count(previousTornadoes, belongs)];
    return [`${name}: ${now} tornadoes, ${now < before ? 'down from' : 'against'} ${before} `
      + `in the existing file; ${lost} lost counted by year, ${allowed} allowed`];
  });
}

/** Signs that a source was empty, cut short or badly changed since the last good build. */
export function findSanityProblems({ dataset, sourceRows, reportEntries, previous, state = ARKANSAS }) {
  const { minimums } = state;
  const { tornadoes, counties, places } = dataset;
  const populated = places.filter((place) => place.pop !== null).length;
  const checks = {
    [`SPC has only ${sourceRows.spc} rows`]: sourceRows.spc >= SANITY.spcRows,
    [`NCEI has only ${sourceRows.ncei} rows`]: sourceRows.ncei >= SANITY.nceiRows,
    [`only ${sourceRows.surveys} damage-survey lines`]: sourceRows.surveys >= minimums.surveyLines,
    [`only ${sourceRows.stormReports} storm reports this year`]: sourceRows.stormReports >= minimums.stormReports,
    [`${counties.length} counties, expected ${minimums.counties}`]: counties.length === minimums.counties,
    [`only ${places.length} places`]: places.length >= minimums.places,
    [`only ${populated} places have a population`]: populated >= places.length * SANITY.placesWithPopulation,
    [`only ${tornadoes.length} tornadoes`]: tornadoes.length >= minimums.tornadoes,
  };
  return [
    ...Object.entries(checks).filter(([, passed]) => !passed).map(([problem]) => problem),
    ...(previous ? lossProblems(dataset, inWindow(previous.tornadoes, dataset.window)) : []),
    ...reportEntries.filter((entry) => entry.kind === 'rejected-row' && entry.blocking)
      .map((entry) => `rejected ${state.name} or unreadable row: ${entry.source} ${entry.id}: ${entry.reason}`),
  ];
}
