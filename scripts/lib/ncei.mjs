// NCEI Storm Events: one row per county segment, chained here into single tornadoes.
import { MATCH } from './config.mjs';
import { checkedId, checkedLat, checkedLon, cleanText } from './codes.mjs';
import { parseCsv } from './csv.mjs';
import { distanceMiles } from './geometry.mjs';
import { combineImpacts, readImpact } from './impact.mjs';
import { ARKANSAS } from './states.mjs';
import { epochToCst, minutesBetween, nceiToEpoch } from './time.mjs';

const COLUMNS = ['EVENT_ID', 'EVENT_TYPE', 'STATE', 'CZ_FIPS', 'CZ_NAME', 'CZ_TIMEZONE', 'WFO', 'BEGIN_YEARMONTH',
  'BEGIN_DATE_TIME', 'END_DATE_TIME', 'TOR_F_SCALE', 'TOR_LENGTH', 'TOR_WIDTH', 'INJURIES_DIRECT', 'DEATHS_DIRECT',
  'BEGIN_LAT', 'BEGIN_LON', 'END_LAT', 'END_LON', 'TOR_OTHER_CZ_NAME'];
const HOUR = 3_600_000;

function normaliseSegment(row, target) {
  const state = target.stateFromName(row.STATE);
  const hoursToCst = target.zones.get(row.CZ_TIMEZONE);
  if (hoursToCst === undefined) throw new RangeError(`Time zone is not one of ${target.name}'s: ${row.CZ_TIMEZONE}`);
  const begin = nceiToEpoch(row.BEGIN_DATE_TIME) + hoursToCst * HOUR;
  const end = nceiToEpoch(row.END_DATE_TIME) + hoursToCst * HOUR;
  if (Number.isNaN(begin) || Number.isNaN(end)) throw new RangeError(`Bad time: ${row.BEGIN_DATE_TIME}`);
  if (end < begin) throw new RangeError(`Ends before it begins: ${row.BEGIN_DATE_TIME}`);
  return {
    eventId: checkedId(row.EVENT_ID, /^\d{1,12}$/, 'NCEI event number'),
    state, countyName: cleanText(row.CZ_NAME, 60), begin, end,
    county: state === target.code ? target.countyFips(row.CZ_FIPS) : null,
    ...readImpact({
      rating: row.TOR_F_SCALE, inj: row.INJURIES_DIRECT, fat: row.DEATHS_DIRECT, lenMi: row.TOR_LENGTH, widYd: row.TOR_WIDTH,
    }),
    from: [checkedLat(row.BEGIN_LAT), checkedLon(row.BEGIN_LON)],
    to: [checkedLat(row.END_LAT), checkedLon(row.END_LON)],
    /** Set by a reviewed correction, when the account says that this is not the tornado before it. */
    startsAnew: false,
    continuesInto: cleanText(row.TOR_OTHER_CZ_NAME, 60),
    /** Only ever adds evidence, so a file without accounts is still usable. */
    account: row.EVENT_NARRATIVE ?? '',
  };
}

/** Applies the reviewed corrections of single rows. A row whose value has changed needs a new review. */
function fixSegment(segment, fixes, report) {
  return fixes.filter(({ id }) => id === segment.eventId).reduce((fixed, { field, from, to, evidence }) => {
    if (fixed[field] !== from) throw new Error(`NCEI ${segment.eventId}: ${field} is now ${fixed[field]}; review its correction again`);
    report.add('overridden', { source: 'ncei', id: segment.eventId, reason: evidence, field, sourceValue: from, value: to });
    return { ...fixed, [field]: to };
  }, segment);
}

/** The key under which an office's filing for a month (YYYYMM) is recorded. */
export const filingKey = (office, month) => `${office} ${month}`;

/**
 * Tornado segments in the state and its neighbours, and which offices filed for which months.
 * `kind` names the report entry for a row that cannot be used; `blocking` says whether an
 * unusable row of the state itself must stop the build.
 */
function parseSegments(csvText, report, { kind, blocking, state }) {
  const reject = (id, reason, blocks) => report.add(kind, { source: 'ncei', id, reason, blocking: blocks });
  const filed = new Set();
  const { rows, total } = parseCsv(csvText, {
    required: COLUMNS,
    keep: (row) => {
      filed.add(filingKey(row.WFO, row.BEGIN_YEARMONTH));
      return row.EVENT_TYPE === 'Tornado' && state.stateFromName(row.STATE) !== null;
    },
    onBadRow: (line, reason) => reject(`line ${line}`, reason, blocking),
  });
  const segments = [];
  for (const row of rows) {
    try {
      segments.push(fixSegment(normaliseSegment(row, state), state.nceiFixes, report));
    } catch (error) {
      // The checks throw RangeError for a bad value; any other error is a bug.
      if (!(error instanceof RangeError)) throw error;
      reject(row.EVENT_ID, `${row.STATE}: ${error.message}`, blocking && state.stateFromName(row.STATE) === state.code);
    }
  }
  return { segments, filed, total };
}

/** County rows of a past year. They only refine SPC records, so an unusable row is no loss. */
export const readPastRows = (csvText, report, state = ARKANSAS) => parseSegments(
  csvText, report, { kind: 'county-row-unusable', blocking: false, state }).segments;

const samePlace = (a, b) => a.every((value, axis) => Math.abs(value - b[axis]) <= MATCH.segmentJoinDeg);

const nextCounty = (previous, next) => (previous.state !== next.state || previous.countyName !== next.countyName)
  && distanceMiles(previous.to, next.from) <= MATCH.countyJoinMiles;

const follows = (next, previous, isJoined) => next !== previous && !next.startsAnew
  && isJoined(previous, next)
  && minutesBetween(previous.end, next.begin) <= MATCH.segmentJoinMinutes
  && next.begin >= previous.begin
  // Two rows with the same start and time are parallel, not consecutive.
  && !(next.begin === previous.begin && samePlace(next.from, previous.from));

/**
 * Joins segments end to start, first those that meet exactly, then rows of neighboring counties
 * that nearly do. Two possible successors for one segment is an error, not a choice.
 */
export function chainSegments(segments) {
  const nextOf = new Map();
  const hasPrevious = new Set();
  const join = (isJoined) => {
    const open = segments.filter((segment) => !nextOf.has(segment));
    const free = segments.filter((segment) => !hasPrevious.has(segment));
    for (const segment of open) {
      const successors = free.filter((other) => follows(other, segment, isJoined));
      if (successors.length === 0) continue;
      if (successors.length > 1 || hasPrevious.has(successors[0])) {
        throw new Error(`NCEI segment ${segment.eventId} has an ambiguous continuation`);
      }
      nextOf.set(segment, successors[0]);
      hasPrevious.add(successors[0]);
    }
  };
  join((previous, next) => samePlace(previous.to, next.from));
  join(nextCounty);
  const chains = segments.filter((segment) => !hasPrevious.has(segment)).map((first) => {
    const chain = [];
    for (let segment = first; segment; segment = nextOf.get(segment)) chain.push(segment);
    return chain;
  });
  if (chains.flat().length !== segments.length) throw new Error('NCEI segments follow each other in a circle');
  return chains;
}

function toTornado(chain, state) {
  const own = chain.filter((segment) => segment.state === state.code);
  const multiState = own.length < chain.length;
  return {
    id: `ncei-${chain[0].eventId}`,
    sourceId: chain.map((segment) => segment.eventId).join('+'),
    ...epochToCst(chain[0].begin), epoch: chain[0].begin,
    ...combineImpacts(chain),
    path: [chain[0].from, ...chain.map((segment) => segment.to)],
    geom: chain.length > 1 ? 'segments' : 'line',
    officialCounties: [...new Set(own.map((segment) => segment.county))],
    accounts: chain.map((segment) => segment.account),
    startState: chain[0].state,
    multiState,
    ...(multiState && { [state.shareKey]: combineImpacts(own) }),
    source: 'ncei', prelim: true,
  };
}

/** The state's tornadoes of the current year, and which offices have filed for which months. */
export function readRoster(csvText, report, state = ARKANSAS) {
  const { segments, filed, total } = parseSegments(csvText, report, { kind: 'rejected-row', blocking: true, state });
  const chains = chainSegments(segments).filter((chain) => chain.some((segment) => segment.state === state.code));
  for (const chain of chains) {
    if (chain.length > 1) {
      report.add('chained', {
        source: 'ncei', id: chain.map((segment) => segment.eventId).join('+'),
        reason: 'county segments joined end to start',
        segments: chain.map((segment) => `${segment.state} ${segment.countyName}`),
      });
    }
    const last = chain.at(-1);
    if (last.continuesInto) {
      report.add('open-chain', {
        source: 'ncei', id: last.eventId, reason: `names a next county that was not joined: ${last.continuesInto}`,
      });
    }
  }
  return { tornadoes: chains.map((chain) => toTornado(chain, state)), filed, totalRows: total };
}
