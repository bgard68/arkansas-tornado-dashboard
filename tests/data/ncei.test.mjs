import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeCoverage, isCovered } from '../../scripts/lib/coverage.mjs';
import { filingKey, readPastRows, readRoster } from '../../scripts/lib/ncei.mjs';
import { createReport } from '../../scripts/lib/report.mjs';
import { csvOf, nceiRow, ofKind } from './helpers/fixtures.mjs';

function read(rows) {
  const report = createReport();
  return { ...readRoster(csvOf(rows), report), report };
}

/** Three rows of one track, each starting where and when the one before ends. */
const TRACK = [
  nceiRow({ EVENT_ID: '11', CZ_FIPS: '1', END_DATE_TIME: '07-MAR-26 12:05:00', TOR_LENGTH: '4.68', INJURIES_DIRECT: '2',
    BEGIN_LON: '-93.95', END_LON: '-93.8', TOR_OTHER_CZ_NAME: 'SECOND' }),
  nceiRow({ EVENT_ID: '12', CZ_FIPS: '3', BEGIN_DATE_TIME: '07-MAR-26 12:05:00', END_DATE_TIME: '07-MAR-26 12:09:00',
    TOR_F_SCALE: 'EF2', TOR_LENGTH: '2.12', TOR_WIDTH: '350', DEATHS_DIRECT: '1', BEGIN_LON: '-93.8', END_LON: '-93.6',
    TOR_OTHER_CZ_NAME: 'THIRD' }),
  nceiRow({ EVENT_ID: '13', CZ_FIPS: '5', BEGIN_DATE_TIME: '07-MAR-26 12:10:00', END_DATE_TIME: '07-MAR-26 12:15:00',
    TOR_LENGTH: '7.81', INJURIES_DIRECT: '3', BEGIN_LON: '-93.6', END_LON: '-93.5' }),
];

test('county rows of one track become one tornado, in whatever order they are listed', () => {
  const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const order of orders) {
    const { tornadoes, report } = read(order.map((index) => TRACK[index]));
    assert.equal(tornadoes.length, 1, String(order));
    const [tornado] = tornadoes;
    assert.equal(tornado.id, 'ncei-11');
    assert.deepEqual([tornado.date, tornado.time], ['2026-03-07', '12:00']);
    assert.deepEqual([tornado.ef, tornado.inj, tornado.fat, tornado.lenMi, tornado.widYd], [2, 5, 1, 14.61, 350]);
    assert.deepEqual(tornado.path, [[34.1, -93.95], [34.1, -93.8], [34.1, -93.6], [34.1, -93.5]]);
    assert.deepEqual(tornado.officialCounties, ['05001', '05003', '05005']);
    assert.equal(tornado.multiState, false);
    assert.equal(tornado.prelim, true);
    assert.equal(ofKind(report, 'chained').length, 1);
    assert.equal(ofKind(report, 'open-chain').length, 0);
  }
});

test('two brief tornadoes at the same place and minute stay two tornadoes', () => {
  const brief = { BEGIN_DATE_TIME: '07-MAR-26 12:00:00', END_DATE_TIME: '07-MAR-26 12:00:00', END_LON: '-93.9', TOR_LENGTH: '0.1' };
  const { tornadoes } = read([nceiRow({ ...brief, EVENT_ID: '1' }), nceiRow({ ...brief, EVENT_ID: '2', END_LON: '-93.899' })]);
  assert.deepEqual(tornadoes.map(({ id }) => id).sort(), ['ncei-1', 'ncei-2']);
  assert.deepEqual(tornadoes.map(({ lenMi }) => lenMi), [0.1, 0.1]);
});

test('rows join only when both the place and the time continue', () => {
  const next = (changes) => nceiRow({ EVENT_ID: '2', BEGIN_LON: '-93.8', END_LON: '-93.7', ...changes });
  const cases = [
    ['one minute later', next({ BEGIN_DATE_TIME: '07-MAR-26 12:06:00', END_DATE_TIME: '07-MAR-26 12:09:00' }), 1],
    ['ten minutes later', next({ BEGIN_DATE_TIME: '07-MAR-26 12:15:00', END_DATE_TIME: '07-MAR-26 12:20:00' }), 2],
    ['a mile away', next({ BEGIN_LON: '-93.78', BEGIN_DATE_TIME: '07-MAR-26 12:05:00', END_DATE_TIME: '07-MAR-26 12:09:00' }), 2],
    ['an hour earlier', next({ BEGIN_DATE_TIME: '07-MAR-26 11:00:00', END_DATE_TIME: '07-MAR-26 11:05:00' }), 2],
  ];
  for (const [name, row, count] of cases) assert.equal(read([nceiRow({ EVENT_ID: '1' }), row]).tornadoes.length, count, name);
});

test('a row that began a minute before another does not continue it', () => {
  const later = nceiRow({ EVENT_ID: '1', BEGIN_DATE_TIME: '07-MAR-26 12:01:00', END_DATE_TIME: '07-MAR-26 12:01:00' });
  const earlier = nceiRow({ EVENT_ID: '2', END_DATE_TIME: '07-MAR-26 12:00:00', BEGIN_LON: '-93.8', END_LON: '-93.7' });
  assert.equal(read([later, earlier]).tornadoes.length, 2);
});

test('two possible continuations stop the build instead of being guessed', () => {
  const start = { BEGIN_DATE_TIME: '07-MAR-26 12:05:00', END_DATE_TIME: '07-MAR-26 12:09:00', BEGIN_LON: '-93.8' };
  assert.throws(() => read([
    nceiRow({ EVENT_ID: '1' }), nceiRow({ ...start, EVENT_ID: '2', END_LON: '-93.7' }),
    nceiRow({ ...start, EVENT_ID: '3', END_LAT: '34.3', END_LON: '-93.7' }),
  ]), /segment 1 has an ambiguous continuation/);
});

test('a track from Oklahoma keeps its start state and an Arkansas share', () => {
  const { tornadoes } = read([
    { ...TRACK[1], INJURIES_DIRECT: '4' }, { ...TRACK[0], STATE: 'OKLAHOMA', CZ_FIPS: '2' },
    nceiRow({ EVENT_ID: '99', STATE: 'OKLAHOMA', CZ_FIPS: '2', BEGIN_LON: '-95', END_LON: '-94.9' }),
  ]);
  assert.equal(tornadoes.length, 1, 'a tornado that stays in Oklahoma is not listed');
  assert.equal(tornadoes[0].startState, 'OK');
  assert.equal(tornadoes[0].multiState, true);
  assert.deepEqual([tornadoes[0].inj, tornadoes[0].fat, tornadoes[0].lenMi], [6, 1, 6.8]);
  assert.deepEqual(tornadoes[0].ar, { ef: 2, inj: 4, fat: 1, lenMi: 2.12, widYd: 350 });
  assert.deepEqual(tornadoes[0].officialCounties, ['05003']);
});

test('a row that names a next county nobody lists is reported', () => {
  const { tornadoes, report } = read([nceiRow({ TOR_OTHER_CZ_NAME: 'NOWHERE' })]);
  assert.equal(tornadoes.length, 1);
  assert.match(ofKind(report, 'open-chain')[0].reason, /NOWHERE/);
});

test('bad Arkansas rows are counted and block publishing', () => {
  const bad = {
    EVENT_ID: '1;DROP', CZ_FIPS: '4', CZ_TIMEZONE: 'EST-5', BEGIN_DATE_TIME: '32-MAR-26 12:00:00', END_DATE_TIME: '07-MAR-26 11:00:00',
    TOR_F_SCALE: 'EF9', TOR_LENGTH: '', INJURIES_DIRECT: '-2', DEATHS_DIRECT: 'none', BEGIN_LAT: '', END_LON: '93.8',
  };
  for (const [column, value] of Object.entries(bad)) {
    const { tornadoes, report } = read([nceiRow({ EVENT_ID: '1', BEGIN_LAT: '34.9', END_LAT: '34.9' }), nceiRow({ [column]: value })]);
    assert.equal(tornadoes.length, 1, column);
    assert.deepEqual(ofKind(report, 'rejected-row').map(({ blocking }) => blocking), [true], column);
  }
  const { report } = read([nceiRow(), nceiRow({ STATE: 'TENNESSEE', CZ_TIMEZONE: 'EST-5' })]);
  assert.deepEqual(ofKind(report, 'rejected-row').map(({ blocking }) => blocking), [false]);
});

test('other events and other states are not tornadoes in Arkansas', () => {
  const { tornadoes, totalRows } = read([
    nceiRow({ EVENT_TYPE: 'Thunderstorm Wind' }), nceiRow({ STATE: 'KANSAS' }), nceiRow({ EVENT_ID: '7' }),
  ]);
  assert.deepEqual(tornadoes.map(({ id }) => id), ['ncei-7']);
  assert.equal(totalRows, 3);
});

test('unusable rows of past years are reported but never block, because SPC has those tornadoes', () => {
  const report = createReport();
  const rows = readPastRows(csvOf([nceiRow({ CZ_TIMEZONE: 'CST' }), nceiRow({ BEGIN_LAT: '' })]), report);
  assert.equal(rows.length, 1);
  assert.deepEqual(report.entries.map(({ kind, blocking }) => [kind, blocking]), [['county-row-unusable', false]]);
});

// --- Which office has filed for which month -----------------------------------

const survey = (offices, at) => ({ offices, epoch: Date.parse(at) });

test('coverage is judged office by office and month by month', () => {
  const { filed } = read([
    nceiRow({ WFO: 'SHV', BEGIN_YEARMONTH: '202608', EVENT_TYPE: 'Hail' }), nceiRow({ WFO: 'LZK', BEGIN_YEARMONTH: '202607' }),
  ]);
  const august = '2026-08-15T18:00:00Z';
  assert.equal(isCovered(survey(['SHV'], august), filed), true, 'any filed event shows that the office has reported the month');
  assert.equal(isCovered(survey(['LZK'], august), filed), false, 'another office\'s filing does not count');
  assert.equal(isCovered(survey(['LZK', 'SHV'], august), filed), false, 'both offices must have filed');
  assert.equal(isCovered(survey(['SHV', 'OUN'], august), filed), true, 'an office outside Arkansas is not waited for');
  assert.equal(isCovered(survey([], august), filed), false, 'no office named: not covered');
});

test('the month of a survey is taken in CST, as NCEI files it', () => {
  const filed = new Set([filingKey('LZK', '202607')]);
  assert.equal(isCovered(survey(['LZK'], '2026-08-01T05:59:00Z'), filed), true);
  assert.equal(isCovered(survey(['LZK'], '2026-08-01T06:00:00Z'), filed), false);
});

test('past years are covered by SPC', () => {
  assert.equal(isCovered(survey(['LZK'], '2026-01-01T05:59:00Z'), new Set()), true);
  assert.equal(isCovered(survey(['LZK'], '2026-01-01T06:00:00Z'), new Set()), false);
});

test('the coverage text names every office and month still missing', () => {
  const offices = ['LZK', 'TSA', 'SHV', 'MEG', 'JAN'];
  const filed = new Set(offices.map((office) => filingKey(office, '202601')));
  assert.equal(describeCoverage(filed, 2026), 'Tornadoes 2026-01 to 2026-01');
  for (const office of ['TSA', 'MEG', 'JAN']) filed.add(filingKey(office, '202602'));
  const text = describeCoverage(filed, 2026);
  assert.match(text, /^Tornadoes 2026-01 to 2026-02; /);
  assert.match(text, /LZK, SHV for 2026-02/);
  assert.throws(() => describeCoverage(new Set(), 2026), /No Arkansas office has filed/);
});
