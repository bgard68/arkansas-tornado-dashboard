// NCEI Storm Events: one row per county segment, chained here into single tornadoes.
import { MATCH } from './config.mjs';
import { ARKANSAS, arkansasCounty, checkedId, checkedLat, checkedLon, cleanText, stateFromName } from './codes.mjs';
import { parseCsv } from './csv.mjs';
import { combineImpacts, readImpact } from './impact.mjs';
import { epochToCst, minutesBetween, nceiToEpoch } from './time.mjs';

const COLUMNS = ['EVENT_ID', 'EVENT_TYPE', 'STATE', 'CZ_FIPS', 'CZ_NAME', 'CZ_TIMEZONE', 'WFO', 'BEGIN_YEARMONTH',
  'BEGIN_DATE_TIME', 'END_DATE_TIME', 'TOR_F_SCALE', 'TOR_LENGTH', 'TOR_WIDTH', 'INJURIES_DIRECT', 'DEATHS_DIRECT',
  'BEGIN_LAT', 'BEGIN_LON', 'END_LAT', 'END_LON', 'TOR_OTHER_CZ_NAME'];
/** Older files write "CST", newer ones "CST-6". */
const CST_NAMES = new Set(['CST', 'CST-6']);

function normaliseSegment(row) {
  const state = stateFromName(row.STATE);
  if (!CST_NAMES.has(row.CZ_TIMEZONE)) throw new RangeError(`Time zone is not CST: ${row.CZ_TIMEZONE}`);
  const begin = nceiToEpoch(row.BEGIN_DATE_TIME);
  const end = nceiToEpoch(row.END_DATE_TIME);
  if (Number.isNaN(begin) || Number.isNaN(end)) throw new RangeError(`Bad time: ${row.BEGIN_DATE_TIME}`);
  if (end < begin) throw new RangeError(`Ends before it begins: ${row.BEGIN_DATE_TIME}`);
  return {
    eventId: checkedId(row.EVENT_ID, /^\d{1,12}$/, 'NCEI event number'),
    state, countyName: cleanText(row.CZ_NAME, 60), begin, end,
    county: state === ARKANSAS ? arkansasCounty(row.CZ_FIPS) : null,
    ...readImpact({
      rating: row.TOR_F_SCALE, inj: row.INJURIES_DIRECT, fat: row.DEATHS_DIRECT, lenMi: row.TOR_LENGTH, widYd: row.TOR_WIDTH,
    }),
    from: [checkedLat(row.BEGIN_LAT), checkedLon(row.BEGIN_LON)],
    to: [checkedLat(row.END_LAT), checkedLon(row.END_LON)],
    continuesInto: cleanText(row.TOR_OTHER_CZ_NAME, 60),
    /** Only ever adds evidence, so a file without accounts is still usable. */
    account: row.EVENT_NARRATIVE ?? '',
  };
}

/** The key under which an office's filing for a month (YYYYMM) is recorded. */
export const filingKey = (office, month) => `${office} ${month}`;

/**
 * Tornado segments in Arkansas and its neighbours, and which offices filed for which months.
 * `kind` names the report entry for a row that cannot be used; `blocking` says whether an
 * unusable Arkansas row must stop the build.
 */
function parseSegments(csvText, report, { kind, blocking }) {
  const reject = (id, reason, blocks) => report.add(kind, { source: 'ncei', id, reason, blocking: blocks });
  const filed = new Set();
  const { rows, total } = parseCsv(csvText, {
    required: COLUMNS,
    keep: (row) => {
      filed.add(filingKey(row.WFO, row.BEGIN_YEARMONTH));
      return row.EVENT_TYPE === 'Tornado' && stateFromName(row.STATE) !== null;
    },
    onBadRow: (line, reason) => reject(`line ${line}`, reason, blocking),
  });
  const segments = [];
  for (const row of rows) {
    try {
      segments.push(normaliseSegment(row));
    } catch (error) {
      // The checks throw RangeError for a bad value; any other error is a bug.
      if (!(error instanceof RangeError)) throw error;
      reject(row.EVENT_ID, `${row.STATE}: ${error.message}`, blocking && stateFromName(row.STATE) === ARKANSAS);
    }
  }
  return { segments, filed, total };
}

/** County rows of a past year. They only refine SPC records, so an unusable row is no loss. */
export const readPastRows = (csvText, report) => parseSegments(
  csvText, report, { kind: 'county-row-unusable', blocking: false }).segments;

const samePlace = (a, b) => a.every((value, axis) => Math.abs(value - b[axis]) <= MATCH.segmentJoinDeg);

const follows = (next, previous) => next !== previous
  && samePlace(previous.to, next.from)
  && minutesBetween(previous.end, next.begin) <= MATCH.segmentJoinMinutes
  && next.begin >= previous.begin
  // Two rows with the same start and time are parallel, not consecutive.
  && !(next.begin === previous.begin && samePlace(next.from, previous.from));

/** Joins segments end to start. Two possible successors for one segment is an error, not a choice. */
export function chainSegments(segments) {
  const nextOf = new Map();
  const hasPrevious = new Set();
  for (const segment of segments) {
    const successors = segments.filter((other) => follows(other, segment));
    if (successors.length === 0) continue;
    if (successors.length > 1 || hasPrevious.has(successors[0])) {
      throw new Error(`NCEI segment ${segment.eventId} has an ambiguous continuation`);
    }
    nextOf.set(segment, successors[0]);
    hasPrevious.add(successors[0]);
  }
  const chains = segments.filter((segment) => !hasPrevious.has(segment)).map((first) => {
    const chain = [];
    for (let segment = first; segment; segment = nextOf.get(segment)) chain.push(segment);
    return chain;
  });
  if (chains.flat().length !== segments.length) throw new Error('NCEI segments follow each other in a circle');
  return chains;
}

function toTornado(chain) {
  const arkansas = chain.filter((segment) => segment.state === ARKANSAS);
  const multiState = arkansas.length < chain.length;
  return {
    id: `ncei-${chain[0].eventId}`,
    sourceId: chain.map((segment) => segment.eventId).join('+'),
    ...epochToCst(chain[0].begin), epoch: chain[0].begin,
    ...combineImpacts(chain),
    path: [chain[0].from, ...chain.map((segment) => segment.to)],
    geom: chain.length > 1 ? 'segments' : 'line',
    officialCounties: [...new Set(arkansas.map((segment) => segment.county))],
    accounts: chain.map((segment) => segment.account),
    startState: chain[0].state,
    multiState,
    ...(multiState && { ar: combineImpacts(arkansas) }),
    source: 'ncei', prelim: true,
  };
}

/** Arkansas tornadoes of the current year, and which offices have filed for which months. */
export function readRoster(csvText, report) {
  const { segments, filed, total } = parseSegments(csvText, report, { kind: 'rejected-row', blocking: true });
  const chains = chainSegments(segments).filter((chain) => chain.some((segment) => segment.state === ARKANSAS));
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
  return { tornadoes: chains.map(toTornado), filed, totalRows: total };
}
