// NCEI's county rows for older tornadoes: they confirm counties and add points between the ends.
import { MATCH } from './config.mjs';
import { ARKANSAS } from './codes.mjs';
import { pathLengthMiles, pointToPathMiles } from './geometry.mjs';
import { minutesBetween } from './time.mjs';

const samePlace = (a, b) => a.every((value, axis) => Math.abs(value - b[axis]) <= MATCH.countyLineDeg);

/** A row with the same minute, county, length and width. This beats position: NCEI swapped some positions. */
const isSameEvent = ({ epoch, officialCounties, lenMi, widYd }) => (row) => row.begin === epoch
  && officialCounties.includes(row.county) && row.lenMi === lenMi && row.widYd === widYd;

/**
 * Follows county rows by position from a tornado's start to its end. Returns [] unless every step has exactly
 * one candidate and the chain arrives at the recorded end.
 */
function followRows({ path, epoch }, rows) {
  const pool = rows.filter((row) => row.begin >= epoch - MATCH.surveyMinutes * 60_000
    && minutesBetween(row.begin, epoch) <= MATCH.countyLineMinutes);
  const chain = [];
  let candidates = pool.filter((row) => samePlace(row.from, path[0])
    && minutesBetween(row.begin, epoch) <= MATCH.surveyMinutes);
  while (candidates.length === 1) {
    const [row] = candidates;
    chain.push(row);
    if (samePlace(row.to, path.at(-1))) return chain;
    candidates = pool.filter((next) => !chain.includes(next) && next.begin >= row.begin
      && minutesBetween(next.begin, row.begin) <= row.lenMi * MATCH.countyLineMinutesPerMile + MATCH.countyLineSlackMinutes
      && samePlace(next.from, row.to));
  }
  return [];
}

const idOf = (chain) => chain.map((row) => row.eventId).join('+');

/**
 * Matches a tornado with its county rows and adds the Arkansas counties they name. Rows that
 * share no county with the tornado's own codes describe another tornado and are not used.
 */
export function matchCountyRows(tornado, rows, report) {
  const sameEvent = rows.filter(isSameEvent(tornado));
  const countyRows = sameEvent.length === 1 ? sameEvent : followRows(tornado, rows);
  const named = new Set(countyRows.filter((row) => row.state === ARKANSAS).map((row) => row.county));
  const official = new Set(tornado.officialCounties);
  if (named.size > 0 && named.isDisjointFrom(official)) {
    report.add('county-rows-refused', {
      source: 'ncei', id: idOf(countyRows), for: tornado.sourceId,
      reason: 'same position, but no county in common with the source; not used', named: [...named],
    });
    return tornado;
  }
  const added = [...named.difference(official)];
  if (added.length > 0) {
    report.add('county-added-by-ncei', {
      source: tornado.source, id: tornado.sourceId, reason: `matched NCEI rows ${idOf(countyRows)} name another county`, added,
    });
  }
  return {
    ...tornado, countyRows, officialCounties: [...tornado.officialCounties, ...added],
    ...(countyRows.length > 0 && { accounts: countyRows.map((row) => row.account) }),
  };
}

/** Bends a straight line through the county-line points of its NCEI rows; the source's ends stay. */
export function addCountyPoints(tornado, report) {
  const { countyRows = [], path, lenMi } = tornado;
  if (tornado.geom !== 'line' || countyRows.length < 2) return tornado;
  const bent = [path[0], ...countyRows.slice(0, -1).map((row) => row.to), path.at(-1)];
  const entry = {
    source: 'ncei', id: idOf(countyRows), for: tornado.sourceId,
    recordedMiles: lenMi, chainMiles: Number(pathLengthMiles(bent).toFixed(1)),
  };
  if (entry.chainMiles > lenMi + Math.max(MATCH.countyLineExtraMiles, lenMi * MATCH.countyLineExtraShare)) {
    report.add('county-points-refused', { ...entry, reason: 'line through them is much longer than recorded; straight line kept' });
    return tornado;
  }
  const offset = Math.max(...bent.slice(1, -1).map((point) => pointToPathMiles(point, path)));
  report.add('county-points', {
    ...entry, reason: 'county-line points added to the straight line', movedMiles: Number(offset.toFixed(2)),
  });
  return { ...tornado, path: bent, geom: 'segments' };
}
