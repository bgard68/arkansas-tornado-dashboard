import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCountyPoints, matchCountyRows } from '../../scripts/lib/county-rows.mjs';
import { dropDuplicates, reportTouching } from '../../scripts/lib/duplicates.mjs';
import { readPastRows } from '../../scripts/lib/ncei.mjs';
import { createReport } from '../../scripts/lib/report.mjs';
import { csvOf, nceiRow, ofKind, tornadoRecord } from './helpers/fixtures.mjs';

const tornado = tornadoRecord({
  id: 'spc-19990307-5', sourceId: '1999-03-07 5', date: '1999-03-07', path: [[34.1, -93.9], [34.1, -93.5]], lenMi: 23,
});

/** Two county rows of the same track, meeting a little north of the straight line. */
const ROWS = [
  { EVENT_ID: '1', CZ_FIPS: '1', BEGIN_DATE_TIME: '07-MAR-99 12:00:00', END_DATE_TIME: '07-MAR-99 12:20:00',
    BEGIN_LON: '-93.9', END_LAT: '34.12', END_LON: '-93.7' },
  { EVENT_ID: '2', CZ_FIPS: '3', BEGIN_DATE_TIME: '07-MAR-99 12:20:00', END_DATE_TIME: '07-MAR-99 12:40:00',
    BEGIN_LAT: '34.12', BEGIN_LON: '-93.7', END_LON: '-93.5' },
];
const rowsFrom = (...rows) => readPastRows(csvOf(rows.map((row) => nceiRow({ CZ_TIMEZONE: 'CST', ...row }))), createReport());

function match(rows, record = tornado) {
  const report = createReport();
  return { matched: matchCountyRows(record, rows, report), report };
}

test('county rows from start to end confirm counties and bend the straight line', () => {
  for (const rows of [ROWS, ROWS.toReversed()]) {
    const { matched, report } = match(rowsFrom(...rows));
    assert.deepEqual(matched.officialCounties, ['05001', '05003']);
    assert.deepEqual(ofKind(report, 'county-added-by-ncei')[0].added, ['05003']);
    const drawn = addCountyPoints(matched, report);
    assert.deepEqual(drawn.path, [[34.1, -93.9], [34.12, -93.7], [34.1, -93.5]]);
    assert.equal(drawn.geom, 'segments');
  }
});

test('rows that do not reach the recorded end, or could be read two ways, change nothing', () => {
  const cases = {
    'missing last row': rowsFrom(ROWS[0]),
    'ends elsewhere': rowsFrom(ROWS[0], { ...ROWS[1], END_LON: '-93.4' }),
    'two rows continue': rowsFrom(...ROWS, { ...ROWS[1], EVENT_ID: '3', END_LAT: '34.3' }),
    'another day': rowsFrom(...ROWS.map((row) => ({
      ...row, BEGIN_DATE_TIME: row.BEGIN_DATE_TIME.replace('07', '08'), END_DATE_TIME: row.END_DATE_TIME.replace('07', '08') }))),
  };
  for (const [name, rows] of Object.entries(cases)) {
    const { matched, report } = match(rows);
    assert.deepEqual(matched.officialCounties, ['05001'], name);
    assert.deepEqual(addCountyPoints(matched, report).path, tornado.path, name);
    assert.deepEqual(report.entries, [], name);
  }
});

test('rows at the same place that share no county with the tornado belong to another one', () => {
  const { matched, report } = match(rowsFrom(...ROWS), { ...tornado, officialCounties: ['05099'] });
  assert.deepEqual(matched.officialCounties, ['05099']);
  assert.deepEqual(addCountyPoints(matched, report).path, tornado.path);
  assert.equal(ofKind(report, 'county-rows-refused').length, 1);
});

test('a row that begins long after the tornado could have arrived does not continue it', () => {
  const late = { ...ROWS[1], BEGIN_DATE_TIME: '07-MAR-99 14:00:00', END_DATE_TIME: '07-MAR-99 14:20:00' };
  assert.deepEqual(match(rowsFrom(ROWS[0], late)).matched.officialCounties, ['05001']);
});

// --- A row that agrees on minute, county, length and width, whatever its position ----------

/** NCEI's rows for SPC tornadoes 1725 and 1729 of 2004-10-18. The first lies where SPC puts the second. */
const BIGGERS = {
  EVENT_ID: '5427208', CZ_FIPS: '121', BEGIN_DATE_TIME: '18-OCT-04 16:16:00', END_DATE_TIME: '18-OCT-04 16:20:00',
  TOR_F_SCALE: 'F0', TOR_LENGTH: '.5', TOR_WIDTH: '25', BEGIN_LAT: '36.41667', BEGIN_LON: '-90.73333',
  END_LAT: '36.41667', END_LON: '-90.73333', EVENT_NARRATIVE: 'Account of 5427208.',
};
const DATTO = {
  ...BIGGERS, EVENT_ID: '5427275', CZ_FIPS: '21', BEGIN_DATE_TIME: '18-OCT-04 16:25:00', END_DATE_TIME: '18-OCT-04 16:27:00',
  BEGIN_LAT: '36.03333', BEGIN_LON: '-90.66667', END_LAT: '36.03333', END_LON: '-90.66667', EVENT_NARRATIVE: 'Account of 5427275.',
};
const spc1729 = tornadoRecord({
  id: 'spc-20041018-1729', sourceId: '2004-10-18 1729', date: '2004-10-18', time: '16:25', path: [[36.42, -90.73]], geom: 'point',
  ef: 0, lenMi: 0.5, widYd: 25, officialCounties: ['05021'],
});
const spc1725 = {
  ...spc1729, id: 'spc-20041018-1725', sourceId: '2004-10-18 1725', time: '16:16', epoch: Date.parse('2004-10-18T16:16:00-06:00'),
  path: [[36.33, -90.8]], officialCounties: ['05121'],
};
const usedRows = ({ countyRows = [] }) => countyRows.map(({ eventId }) => eventId);

test('2004-10-18: each tornado gets its own NCEI row although one row has the other tornado\'s position', () => {
  for (const rows of [[BIGGERS, DATTO], [DATTO, BIGGERS]]) {
    for (const [record, own] of [[spc1729, '5427275'], [spc1725, '5427208']]) {
      const { matched, report } = match(rowsFrom(...rows), record);
      assert.deepEqual(usedRows(matched), [own], record.id);
      assert.deepEqual(matched.accounts, [`Account of ${own}.`], record.id);
      assert.deepEqual(matched.officialCounties, record.officialCounties);
      assert.deepEqual(matched.path, record.path, 'the row\'s position is not taken over');
      assert.deepEqual(report.entries, []);
    }
  }
});

test('an exact row beats a closer row in the same county', () => {
  const closer = { ...BIGGERS, CZ_FIPS: '21' };
  assert.deepEqual(usedRows(match(rowsFrom(closer, DATTO), spc1729).matched), ['5427275']);
});

test('minute, county, length and width must all agree for a row to beat position', () => {
  const closer = { ...BIGGERS, CZ_FIPS: '21' };
  const differences = {
    minute: { BEGIN_DATE_TIME: '18-OCT-04 16:26:00' }, county: { CZ_FIPS: '55' }, length: { TOR_LENGTH: '.6' }, width: { TOR_WIDTH: '30' },
  };
  for (const [name, change] of Object.entries(differences)) {
    assert.deepEqual(usedRows(match(rowsFrom(closer, { ...DATTO, ...change }), spc1729).matched), ['5427208'], name);
    assert.deepEqual(usedRows(match(rowsFrom({ ...DATTO, ...change }), spc1729).matched), [], `${name}, no closer row`);
  }
});

test('two rows that agree exactly are not chosen between: position decides, or nothing does', () => {
  const twin = { ...DATTO, EVENT_ID: '5427276' };
  const closer = { ...BIGGERS, CZ_FIPS: '21' };
  assert.deepEqual(usedRows(match(rowsFrom(DATTO, twin), spc1729).matched), []);
  assert.deepEqual(usedRows(match(rowsFrom(DATTO, twin, closer), spc1729).matched), ['5427208']);
});

test('a neighbour\'s county number is not read as an Arkansas county', () => {
  const { matched } = match(rowsFrom(ROWS[0], { ...ROWS[1], STATE: 'OKLAHOMA' }));
  assert.deepEqual(matched.officialCounties, ['05001']);
});

test('points that would make the line much longer than recorded are refused and reported', () => {
  const far = [{ ...ROWS[0], END_LAT: '34.5' }, { ...ROWS[1], BEGIN_LAT: '34.5' }];
  const { matched, report } = match(rowsFrom(...far));
  const drawn = addCountyPoints(matched, report);
  assert.deepEqual(drawn.path, tornado.path);
  assert.equal(drawn.geom, 'line');
  assert.equal(ofKind(report, 'county-points-refused').length, 1);
});

test('a surveyed line is never bent through county rows', () => {
  const { matched, report } = match(rowsFrom(...ROWS), { ...tornado, geom: 'survey' });
  assert.deepEqual(addCountyPoints(matched, report).path, tornado.path);
});

test('an exact repeat is dropped once and reported; anything else is kept', () => {
  const report = createReport();
  const other = { ...tornado, id: 'other', time: '12:01' };
  const kept = dropDuplicates([tornado, { ...tornado, id: 'copy', sourceId: 'copy' }, other], report);
  assert.deepEqual(kept.map(({ id }) => id), [tornado.id, 'other']);
  assert.deepEqual(ofKind(report, 'deduplicated').map(({ id }) => id), ['copy']);
});

test('records that touch end to start on one day are reported and both kept', () => {
  const report = createReport();
  const later = tornadoRecord({ sourceId: 'later', time: '12:40', path: [[34.1, -93.8], [34.1, -93.7]] });
  reportTouching([later, tornadoRecord({ sourceId: 'first' }), { ...later, sourceId: 'next day', date: '2026-03-08' }], report);
  assert.deepEqual(ofKind(report, 'may-be-one-tornado').map(({ id, minutesApart }) => [id, minutesApart]), [['later', 40]]);
});
