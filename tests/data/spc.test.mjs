import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditOwnTornadoes, auditNeighbours } from '../../scripts/lib/border-audit.mjs';
import { createReport } from '../../scripts/lib/report.mjs';
import { readSpc } from '../../scripts/lib/spc.mjs';
import { crossingRows, csvOf, ofKind, readSpcRows, spcRow, tornadoRecord } from './helpers/fixtures.mjs';
import { createWorld } from './helpers/world.mjs';

const one = (rows) => {
  const { tornadoes } = readSpcRows(rows);
  assert.equal(tornadoes.length, 1);
  return tornadoes[0];
};

test('an Arkansas row becomes one tornado with its own figures', () => {
  const tornado = one([spcRow({ mag: '4', inj: '100', fat: '6', len: '27', wid: '1053', f1: '19', f2: '59' })]);
  assert.equal(tornado.id, 'spc-20000501-500');
  assert.deepEqual([tornado.date, tornado.time, tornado.epoch], ['2000-05-01', '12:00', Date.UTC(2000, 4, 1, 18)]);
  assert.deepEqual([tornado.ef, tornado.inj, tornado.fat, tornado.lenMi, tornado.widYd], [4, 100, 6, 27, 1053]);
  assert.deepEqual(tornado.path, [[34.05, -93.95], [34.1, -93.9]]);
  assert.deepEqual(tornado.officialCounties, ['05019', '05059']);
  assert.equal(tornado.multiState, false);
  assert.equal('ar' in tornado, false);
  assert.equal(tornado.prelim, false);
});

test('a missing end point leaves one location, not a line to 0, 0', () => {
  assert.deepEqual(one([spcRow({ elat: '0.0', elon: '0.0' })]).path, [[34.05, -93.95]]);
  assert.deepEqual(one([spcRow({ elat: '34.05', elon: '-93.95' })]).path, [[34.05, -93.95]]);
});

test('magnitude -9 is unknown and width 0 is not recorded', () => {
  const { ef, widYd } = one([spcRow({ mag: '-9', wid: '0' })]);
  assert.equal(ef, -1);
  assert.equal(widYd, null);
});

test('a tornado that came from Oklahoma is one tornado with separate Arkansas figures', () => {
  const { tornadoes, report } = readSpcRows(crossingRows());
  assert.equal(tornadoes.length, 1);
  const [tornado] = tornadoes;
  assert.equal(tornado.startState, 'OK');
  assert.equal(tornado.multiState, true);
  assert.deepEqual([tornado.ef, tornado.inj, tornado.fat, tornado.lenMi, tornado.widYd], [3, 10, 3, 12, 400]);
  assert.deepEqual(tornado.ar, { ef: 2, inj: 6, fat: 2, lenMi: 5, widYd: 200 });
  assert.deepEqual(tornado.officialCounties, ['05001'], 'Oklahoma\'s county 1 must not turn into Arkansas\'s');
  assert.equal(ofKind(report, 'chained').length, 1);
});

test('a tornado that leaves Arkansas and one that returns keep one Arkansas total', () => {
  const [whole, , arkansas] = crossingRows({ whole: { st: 'AR', ns: '3' } });
  const later = { ...arkansas, time: '12:20:00', inj: '1', fat: '0', len: '2.5', f1: '3' };
  const tornado = one([whole, arkansas, { ...arkansas, st: 'OK', time: '12:10:00', f1: '5' }, later]);
  assert.equal(tornado.startState, 'AR');
  assert.deepEqual(tornado.ar, { ef: 2, inj: 7, fat: 2, lenMi: 7.5, widYd: 200 });
  assert.deepEqual(tornado.officialCounties, ['05001', '05003']);
});

test('rows of one modern tornado share a time stamp and are joined; another stamp is another tornado', () => {
  const [whole, oklahoma, arkansas] = crossingRows();
  const modern = { yr: '2021', date: '2021-05-01' };
  const { tornadoes } = readSpcRows([
    { ...whole, ...modern, om: '2105011200-01' }, { ...oklahoma, ...modern, om: '2105011200-02' },
    { ...arkansas, ...modern, om: '2105011200-03' }, spcRow({ ...modern, om: '2105011230-01', time: '12:30:00' }),
  ]);
  assert.deepEqual(tornadoes.map(({ id }) => id), ['spc-20210501-2105011200-01', 'spc-20210501-2105011230-01']);
});

test('the same row number in another year is another tornado', () => {
  const rows = [spcRow(), spcRow({ yr: '2001', date: '2001-05-01' })];
  assert.deepEqual(readSpcRows(rows).tornadoes.map(({ date }) => date), ['2000-05-01', '2001-05-01']);
});

test('continuation rows add their counties to the tornado and are not tornadoes', () => {
  const ends = { edat: '2000-05-01', etime: '13:00:00' };
  const { tornadoes, report } = readSpcRows([
    spcRow({ ...ends, f1: '1', f2: '3', f3: '5', f4: '7' }), spcRow({ ...ends, sg: '-9', f1: '9', f2: '11' }),
  ]);
  assert.equal(tornadoes.length, 1);
  assert.deepEqual(tornadoes[0].officialCounties, ['05001', '05003', '05005', '05007', '05009', '05011']);
  assert.deepEqual(ofKind(report, 'chained')[0].counties, ['05009', '05011']);
});

test('a continuation row that fits no tornado stops the build instead of losing a county', () => {
  assert.throws(() => readSpcRows([spcRow(), spcRow({ sg: '-9', f1: '9' })]), /county continuation/);
});

test('an Arkansas tornado marked multi-state but without a segment row is reported and kept', () => {
  const { tornadoes, report } = readSpcRows([spcRow({ ns: '2', sn: '0', mag: '2', fat: '1' }), spcRow({ om: '501' })]);
  const tornado = tornadoes.find(({ id }) => id === 'spc-20000501-500');
  assert.ok(tornado, 'the tornado must not disappear');
  assert.deepEqual([tornado.ef, tornado.fat, tornado.startState, tornado.officialCounties], [2, 1, 'AR', ['05001']]);
  assert.ok(report.entries.some(({ source, id }) => source === 'spc' && id === '2000-05-01 500'), 'it must be in the report');
});

test('a segment without its whole-track row stops the build', () => {
  const [, oklahoma, arkansas] = crossingRows();
  assert.throws(() => readSpcRows([oklahoma, arkansas, spcRow()]), /whole track/);
});

test('bad Arkansas rows are counted, named and block publishing; a neighbour\'s bad row does not', () => {
  const bad = { mag: '9', slat: '0', inj: 'x', fat: '-1', date: '2000-02-31', tz: '9', len: '', f1: '2', ns: 'x' };
  for (const [column, value] of Object.entries(bad)) {
    const { tornadoes, report } = readSpcRows([spcRow(), spcRow({ om: '501', [column]: value })]);
    assert.equal(tornadoes.length, 1, column);
    const blocking = ofKind(report, 'rejected-row').filter((entry) => entry.blocking);
    assert.ok(blocking.length > 0 && blocking.every(({ id }) => id.includes('501')), column);
  }
  const { report } = readSpcRows([spcRow(), spcRow({ om: '501', st: 'OK', mag: '9' })]);
  const rejected = ofKind(report, 'rejected-row');
  assert.ok(rejected.length > 0);
  assert.ok(rejected.every((entry) => entry.blocking === false));
});

test('a row number that is not a plain number is rejected, whatever it holds', () => {
  for (const om of ['5"><b>', '5\u001b[31m', '../5', '']) {
    const { tornadoes, report } = readSpcRows([spcRow(), spcRow({ om })]);
    assert.equal(tornadoes.length, 1, JSON.stringify(om));
    assert.ok(ofKind(report, 'rejected-row').some(({ reason }) => /malformed/.test(reason)), JSON.stringify(om));
  }
});

test('a cut-off row blocks publishing, because nobody can say which state it was in', () => {
  const report = createReport();
  const text = `${csvOf([spcRow()])}501,2000,05\n`;
  const { tornadoes } = readSpc({ tornadoesCsv: text, segmentsCsv: text, startYear: 1977, report });
  assert.equal(tornadoes.length, 1);
  const rejected = ofKind(report, 'rejected-row');
  assert.equal(rejected.length, 2, 'once per file');
  assert.ok(rejected.every(({ blocking, id }) => blocking === true && id === 'line 3'));
});

test('years before the window are left out', () => {
  const rows = [spcRow({ yr: '1976', date: '1976-12-31' }), spcRow({ om: '501', yr: '1977', date: '1977-01-01' })];
  const { tornadoes, totalRows } = readSpcRows(rows);
  assert.deepEqual(tornadoes.map(({ date }) => date), ['1977-01-01']);
  assert.equal(totalRows, 2, 'the row count that guards against a cut-off file covers the whole file');
});

test('the two SPC files must agree on Arkansas', () => {
  const rows = [spcRow(), spcRow({ om: '501' })];
  assert.throws(() => readSpcRows(rows, { wholeRows: [rows[0]] }), /disagree on: 2000-05-01 501/);
});

test('a whole track that starts far from its first segment is reported', () => {
  assert.equal(ofKind(readSpcRows(crossingRows()).report, 'source-conflict').length, 0);
  const { report } = readSpcRows(crossingRows({ whole: { slat: '34.5' } }));
  assert.equal(ofKind(report, 'source-conflict').length, 1);
});

// --- Border cases -------------------------------------------------------------

function neighbourAudit(rows) {
  const { counties, stateLookup } = createWorld();
  const { elsewhere, tornadoes, report } = readSpcRows([spcRow(), ...rows]);
  auditNeighbours(elsewhere, counties, stateLookup, report);
  return { tornadoes, excluded: ofKind(report, 'excluded') };
}

test('a neighbour\'s tornado drawn inside Arkansas is listed with its depth, and not added', () => {
  const { tornadoes, excluded } = neighbourAudit([
    spcRow({ om: '800', st: 'OK', slon: '-94.2', elon: '-93.9', slat: '34.1', elat: '34.1' }),
    spcRow({ om: '801', st: 'OK', slon: '-94.4', elon: '-94.1' }),
  ]);
  assert.equal(tornadoes.length, 1);
  assert.deepEqual(excluded.map(({ id }) => id), ['2000-05-01 800']);
  assert.ok(Math.abs(excluded[0].deepestMiles - 5.7) < 0.1, `${excluded[0].deepestMiles} miles`);
  assert.ok(Math.abs(excluded[0].shareInside - 1 / 3) < 0.02, `${excluded[0].shareInside} inside`);
});

test('a neighbour\'s multi-state tornado that reaches Arkansas without an Arkansas row is listed too', () => {
  const { excluded } = neighbourAudit([
    spcRow({ om: '800', st: 'OK', ns: '2', sn: '0', slon: '-94.2', elon: '-93.9', slat: '34.1', elat: '34.1' }),
    spcRow({ om: '800', st: 'OK', ns: '2', sg: '2', slon: '-94.2', elon: '-94', slat: '34.1', elat: '34.1' }),
  ]);
  assert.deepEqual(excluded.map(({ id }) => id), ['2000-05-01 800']);
});

test('an Arkansas tornado drawn outside the state is reported', () => {
  const { stateLookup } = createWorld();
  const report = createReport();
  auditOwnTornadoes([
    tornadoRecord({ sourceId: 'inside' }), tornadoRecord({ sourceId: 'crossing', path: [[34.1, -94.1], [34.1, -93.9]] }),
    tornadoRecord({ sourceId: 'outside', path: [[34.1, -94.5]] }),
  ], stateLookup, report);
  assert.deepEqual(ofKind(report, 'outside-arkansas').map(({ id }) => id), ['outside']);
});
