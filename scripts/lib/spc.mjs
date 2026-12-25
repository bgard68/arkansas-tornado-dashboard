// SPC tornado database: rows, state segments and county continuations into one record per tornado.
//
// The "actual" file has one row per tornado. The "all" file adds, for tornadoes that crossed a
// state line, one segment row per state (sg=2), and rows with more county codes (sg=-9).
// Only the segment rows say officially that a tornado entered a state, and which counties it hit.
import { MATCH } from './config.mjs';
import { checkedCount, checkedId, checkedLat, checkedLon } from './codes.mjs';
import { parseCsv } from './csv.mjs';
import { distanceMiles } from './geometry.mjs';
import { combineImpacts, readImpact } from './impact.mjs';
import { ARKANSAS } from './states.mjs';
import { cstToEpoch } from './time.mjs';

const COLUMNS = ['om', 'yr', 'date', 'time', 'tz', 'st', 'mag', 'inj', 'fat', 'slat', 'slon', 'elat', 'elon',
  'len', 'wid', 'ns', 'sg', 'f1', 'f2', 'f3', 'f4', 'edat', 'etime'];
const COUNTY_COLUMNS = ['f1', 'f2', 'f3', 'f4'];
const CST_CODE = '3';
const ROW_NUMBER = /^\d{1,10}(-\d{1,3})?$/;
const ROLE = new Map([['1', 'whole'], ['2', 'segment'], ['-9', 'continuation']]);

/** From 2007 the row number is a time stamp plus "-01"; rows of one tornado share the stamp. */
const groupKey = (row) => `${row.yr}|${row.om.replace(/^(\d{10})-\d+$/, '$1')}`;

function pathOf(row) {
  const start = [checkedLat(row.slat), checkedLon(row.slon)];
  if (Number(row.elat) === 0 && Number(row.elon) === 0) return [start];
  const end = [checkedLat(row.elat), checkedLon(row.elon)];
  return start[0] === end[0] && start[1] === end[1] ? [start] : [start, end];
}

function normaliseRow(row, state) {
  const isOwn = row.st === state.code;
  const role = ROLE.get(row.sg);
  if (!role) throw new RangeError(`Unknown segment code sg=${row.sg}`);
  if (!/^[A-Z]{2}$/.test(row.st)) throw new RangeError(`Unknown state: ${row.st}`);
  const time = row.time.slice(0, 5);
  const epoch = cstToEpoch(row.date, time);
  if (Number.isNaN(epoch)) throw new RangeError(`Bad date or time: ${row.date} ${row.time}`);
  const base = {
    om: checkedId(row.om, ROW_NUMBER, 'SPC row number'), group: groupKey(row), role, state: row.st, date: row.date, time, epoch,
    ends: `${row.edat} ${row.etime}`,
    states: checkedCount(row.ns, 10, 'State count'),
    countyCodes: COUNTY_COLUMNS.map((column) => row[column]),
    ownCounties: isOwn ? COUNTY_COLUMNS.map((column) => state.countyFips(row[column])).filter(Boolean) : [],
  };
  if (role === 'continuation') return base;
  if (row.tz !== CST_CODE && isOwn) throw new RangeError(`Time zone is not CST: tz=${row.tz}`);
  return {
    ...base,
    ...readImpact({ rating: row.mag, inj: row.inj, fat: row.fat, lenMi: row.len, widYd: row.wid }),
    path: pathOf(row),
  };
}

/** Applies the reviewed corrections of unusable fields. A row whose value has changed needs a new review. */
function fixRow(row, fixes, report) {
  return fixes.filter(({ date, om, sg }) => date === row.date && om === row.om && sg === row.sg).reduce((fixed, { column, from, to, evidence }) => {
    if (fixed[column] !== from) throw new Error(`SPC ${row.date} ${row.om}: ${column} is now ${fixed[column]}; review its correction again`);
    report.add('overridden', { source: 'spc', id: `${row.date} ${row.om}`, reason: evidence, field: column, sourceValue: from, value: to });
    return { ...fixed, [column]: to };
  }, row);
}

function parseRows(csvText, source, { startYear, report, state }) {
  const reject = (id, reason, blocking) => report.add('rejected-row', { source, id, reason, blocking });
  const { rows, total } = parseCsv(csvText, {
    required: COLUMNS,
    keep: (row) => !(Number(row.yr) < startYear),
    onBadRow: (line, reason) => reject(`line ${line}`, reason, true),
  });
  const valid = [];
  for (const row of rows) {
    try {
      valid.push(normaliseRow(row.st === state.code ? fixRow(row, state.spcFixes, report) : row, state));
    } catch (error) {
      // The checks throw RangeError for a bad value; any other error is a bug.
      if (!(error instanceof RangeError)) throw error;
      reject(`${row.st} ${row.date} ${row.om}`, error.message, row.st === state.code);
    }
  }
  return { rows: valid, total };
}

function only(candidates, what, row) {
  if (candidates.length !== 1) {
    throw new Error(`SPC ${row.date} ${row.om}: ${candidates.length} candidates for ${what}`);
  }
  return candidates[0];
}

const countiesOf = (rows) => [...new Set(rows.flatMap((row) => row.ownCounties))];

/** SPC's whole-track row should start where its first segment starts; if not, it needs a review. */
function checkStart(whole, segments, report) {
  const first = segments[0];
  if (!first || distanceMiles(whole.path[0], first.path[0]) <= MATCH.spcStartMiles) return;
  report.add('source-conflict', {
    source: 'spc', id: `${whole.date} ${whole.om}`, reason: 'whole-track row does not start at its first state segment',
    rowStart: [whole.state, whole.time, whole.path[0]], segmentStart: [first.state, first.time, first.path[0]],
  });
}

function toTornado(whole, segments, continuations, { report, state }) {
  const own = segments.filter((segment) => segment.state === state.code);
  const multiState = whole.states > 1;
  checkStart(whole, segments, report);
  return {
    id: `spc-${whole.date.replaceAll('-', '')}-${whole.om}`,
    sourceId: `${whole.date} ${whole.om}`,
    date: whole.date, time: whole.time, epoch: whole.epoch,
    ef: whole.ef, inj: whole.inj, fat: whole.fat, lenMi: whole.lenMi, widYd: whole.widYd,
    path: whole.path, geom: 'line',
    officialCounties: countiesOf([...(own.length > 0 ? own : [whole]), ...continuations]),
    startState: whole.state,
    multiState,
    ...(multiState && { [state.shareKey]: own.length > 0 ? combineImpacts(own) : null }),
    source: 'spc', prelim: false,
  };
}

/** Continuation rows belong to the tornado whose four county columns are already full. */
function attachContinuations(group, rows, { report, state }) {
  const attached = new Map();
  for (const row of rows) {
    const full = group.filter((other) => other.role !== 'continuation' && other.state === state.code
      && other.ends === row.ends && other.countyCodes.every((code) => Number(code) !== 0));
    const owner = only(full, 'county continuation', row);
    attached.set(owner, [...(attached.get(owner) ?? []), row]);
    report.add('chained', {
      source: 'spc', id: `${row.date} ${row.om}`, reason: `more county codes for ${owner.om}`, counties: countiesOf([row]),
    });
  }
  return attached;
}

function tornadoesInGroup(group, context) {
  const { report, state } = context;
  const isOwn = (row) => row.state === state.code;
  const wholes = group.filter((row) => row.role === 'whole');
  const segments = group.filter((row) => row.role === 'segment');
  const continuations = attachContinuations(
    group, group.filter((row) => row.role === 'continuation' && isOwn(row)), context,
  );
  const more = (rows) => rows.flatMap((row) => continuations.get(row) ?? []);

  const inside = wholes.filter((row) => row.states === 1 && isOwn(row))
    .map((whole) => toTornado(whole, [], more([whole]), context));
  if (!segments.some(isOwn)) {
    // SPC starts these in the state but gives no segment for it: kept, with the state's share unknown.
    const unsplit = wholes.filter((row) => row.states > 1 && isOwn(row));
    for (const { date, om } of unsplit) {
      report.add(`no-${state.slug}-segment`, {
        source: 'spc', id: `${date} ${om}`, reason: `multi-state tornado without a segment row for ${state.name}; kept, its share unknown`,
      });
    }
    return [...inside, ...unsplit.map((whole) => toTornado(whole, segments, more([whole]), context))];
  }

  const crossing = only(wholes.filter((row) => row.states > 1), 'whole track', segments[0]);
  const ordered = segments.toSorted((a, b) => a.epoch - b.epoch
    || Number(b.state === crossing.state) - Number(a.state === crossing.state));
  report.add('chained', {
    source: 'spc', id: `${crossing.date} ${crossing.om}`, reason: 'state segments joined to the whole track',
    segments: ordered.map((segment) => `${segment.state} ${segment.om}`),
  });
  return [...inside, toTornado(crossing, ordered, more(ordered), context)];
}

/** Every tornado SPC places in the state, plus all other states' tornadoes for the border audit. */
export function readSpc({ tornadoesCsv, segmentsCsv, startYear, report, state = ARKANSAS }) {
  const context = { startYear, report, state };
  const actual = parseRows(tornadoesCsv, 'spc-tornadoes', context);
  const all = parseRows(segmentsCsv, 'spc-segments', context);

  const groups = Map.groupBy(all.rows, (row) => row.group);
  const tornadoes = [...groups.values()].flatMap((group) => tornadoesInGroup(group, context));

  // The two files must agree on which tornadoes start in the state.
  const startKeys = (rows) => new Set(rows
    .filter((row) => row.role === 'whole' && row.state === state.code).map((row) => `${row.date} ${row.om}`));
  const difference = startKeys(actual.rows).symmetricDifference(startKeys(all.rows));
  if (difference.size > 0) throw new Error(`SPC files disagree on: ${[...difference].join(', ')}`);

  const listed = new Set(tornadoes.map((tornado) => tornado.sourceId));
  return {
    tornadoes,
    elsewhere: actual.rows.filter((row) => row.state !== state.code && !listed.has(`${row.date} ${row.om}`)),
    totalRows: Math.min(actual.total, all.total),
  };
}
