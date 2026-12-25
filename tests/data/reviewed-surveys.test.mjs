// Surveyed tornadoes that NCEI does not list: added only from the reviewed list, and never twice.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { filingKey } from '../../scripts/lib/ncei.mjs';
import { createReport } from '../../scripts/lib/report.mjs';
import { lineCode, SURVEY_NOTE } from '../../scripts/lib/reviewed-surveys.mjs';
import { deserialize } from '../../scripts/lib/serialize.mjs';
import { ARKANSAS, STATE_CODES, stateProfile } from '../../scripts/lib/states.mjs';
import { SURVEYED_TORNADOES } from '../../scripts/lib/surveyed-tornadoes.mjs';
import { readSurveys } from '../../scripts/lib/surveys.mjs';
import { drawTracks } from '../../scripts/lib/tracks.mjs';
import { ofKind, surveyFeature, tornadoRecord } from './helpers/fixtures.mjs';
import { createWorld } from './helpers/world.mjs';

const LINE = [[34.1, -93.95], [34.1, -93.85]];
const FILED = new Set([filingKey('LZK', '202603')]);
/** A row that describes surveyFeature({ id: 9, path: LINE }). */
const ROW = {
  id: '9', name: 'Test', states: ['AR'], date: '2026-03-07', time: '12:00', ef: 1, inj: 0, fat: 0, lenMi: 5.7, widYd: 100,
  line: lineCode(LINE), evidence: 'A reason.', distinctFrom: [],
};

function draw({ row = {}, survey = {}, listed = [], filed = FILED, features = [surveyFeature({ id: 9, path: LINE, ...survey })] } = {}) {
  const report = createReport();
  const state = { ...ARKANSAS, surveyedTornadoes: [{ ...ROW, ...row }] };
  const tornadoes = drawTracks(
    { listed, surveys: readSurveys(features, report), countyRows: [], filed, until: Date.UTC(2026, 11, 23, 18) },
    { ...createWorld(), state }, report);
  return { tornadoes, report };
}

test('a reviewed survey becomes a preliminary tornado with a note', () => {
  const { tornadoes, report } = draw();
  assert.deepEqual(tornadoes.map(({ id, prelim, source, notes }) => [id, prelim, source, notes]), [['dat-9', true, 'dat', [SURVEY_NOTE]]]);
  assert.deepEqual(ofKind(report, 'added-after-review').map(({ id }) => id), ['9']);
  assert.deepEqual(ofKind(report, 'survey-not-listed'), []);
});

test('the ends of a short track may round to one point', () => {
  const path = [[34.10001, -93.95001], [34.10002, -93.95002]];
  assert.equal(draw({ survey: { path }, row: { line: lineCode(path) } }).tornadoes.length, 1);
});

test('a survey without a row stays in the report', () => {
  const others = [surveyFeature({ id: 9, path: LINE }), surveyFeature({ id: 10, path: [[34.7, -93.9], [34.7, -93.8]] })];
  const { tornadoes, report } = draw({ features: others });
  assert.deepEqual(tornadoes.map(({ id }) => id), ['dat-9']);
  assert.deepEqual(ofKind(report, 'survey-not-listed').map(({ id }) => id), ['10']);
});

test('once NCEI lists the tornado, its record is used and the row is reported', () => {
  const listed = [tornadoRecord({ id: 'ncei-1', source: 'ncei', path: LINE })];
  const { tornadoes, report } = draw({ listed });
  assert.deepEqual(tornadoes.map(({ id, geom }) => [id, geom]), [['ncei-1', 'survey']]);
  assert.deepEqual(ofKind(report, 'surveyed-row-not-needed').map(({ id }) => id), ['9']);
});

test('a survey is added once when its office has filed nothing, too', () => {
  assert.deepEqual(draw({ filed: new Set() }).tornadoes.map(({ id }) => id), ['dat-9']);
});

test('a listed tornado close by stops the build until it is reviewed as another one', () => {
  // An hour late, so that it does not match the survey by itself.
  const near = tornadoRecord({ id: 'ncei-1', source: 'ncei', time: '13:00', path: [[34.13, -93.95], [34.13, -93.85]] });
  assert.throws(() => draw({ listed: [near] }), /Survey 9 \(Test\) is close to ncei-1/);
  assert.deepEqual(draw({ listed: [near], row: { distinctFrom: ['ncei-1'] } }).tornadoes.map(({ id }) => id), ['ncei-1', 'dat-9']);
  for (const far of [{ path: [[34.3, -93.95], [34.3, -93.85]] }, { date: '2026-03-09' }]) {
    assert.equal(draw({ listed: [{ ...near, ...far, ...(far.date && { epoch: near.epoch + 2 * 86_400_000 }) }] }).tornadoes.length, 2);
  }
});

test('a line that crosses a listed one is close to it, however far apart the ends are', () => {
  const crossing = tornadoRecord({ id: 'ncei-1', source: 'ncei', path: [[34.02, -93.9], [34.18, -93.9]] });
  assert.throws(() => draw({ listed: [crossing] }), /close to ncei-1/);
});

test('a changed or missing survey stops the build', () => {
  for (const survey of [{ efscale: 'EF2' }, { length: 5.8 }, { width: 150 }, { injuries: 1 }, { fatalities: 1 },
    { path: [LINE[0], [34.11, -93.9], LINE[1]] }, { at: '2026-03-07T18:05:00Z' }, { at: '2026-03-08T18:00:00Z' },
    { path: [[34.12, -93.95], [34.1, -93.85]] }, { path: [[34.1, -93.95], [34.1, -93.8]] }]) {
    assert.throws(() => draw({ survey }), /Survey 9 \(Test\) now has/, JSON.stringify(survey));
  }
  assert.throws(() => draw({ features: [surveyFeature({ id: 10, path: LINE })] }), /Survey 9 \(Test\) is gone/);
});

test('a survey that touches a state its row does not name stops the build', () => {
  assert.throws(() => draw({ row: { states: ['MO'] } }), /also touches Arkansas/);
  assert.deepEqual(draw({ row: { states: ['MO'] }, features: [] }).tornadoes, [], 'a row about another state is no concern');
});

test('a row of a year that SPC covers stops the build', () => {
  assert.throws(() => draw({ row: { date: '2025-03-07' } }), /year that SPC now covers/);
});

// --- The published list ------------------------------------------------------------

const REPO = new URL('../../', import.meta.url);
const files = STATE_CODES.map((code) => [code, deserialize(readFileSync(new URL(stateProfile(code).output, REPO), 'utf8')).tornadoes]);

/** The counties of each, and how many cities. */
const PLACES = {
  2571610: ['22079', 0],
  2573976: ['29095', 1],
  2583189: ['28065', 1],
  2620772: ['22103', 0],
  2626781: ['29083', 1],
  2627173: ['29083', 1],
  2641172: ['29037', 2],
  2642381: ['29047', 1],
  2642382: ['29075', 1],
  2649172: ['29047', 1],
  2649173: ['29047 29049', 0],
  2660780: ['29041 29089 29195', 3],
  2663981: ['29175', 1],
  2665972: ['29041 29175', 1],
  2677574: ['29117', 0],
  2677575: ['29115', 0],
  2677576: ['29115', 0],
  2681584: ['29003', 1],
  2713983: ['29047 29095', 4],
  2713987: ['29047', 1],
  2713990: ['29171', 0],
  2713991: ['29001', 0],
  2759572: ['29015', 0],
  2823975: ['29227', 0],
};

test('the list holds the 24 tornadoes the owner approved, each with its evidence', () => {
  assert.equal(new Set(SURVEYED_TORNADOES.map(({ id }) => id)).size, 24);
  const perState = Object.groupBy(SURVEYED_TORNADOES, ({ states }) => states.join());
  assert.deepEqual(Object.entries(perState).map(([code, rows]) => [code, rows.length]).toSorted(), [['LA', 2], ['MO', 21], ['MS', 1]]);
  for (const { id, evidence } of SURVEYED_TORNADOES) assert.ok(evidence.length > 40, id);
});

test('each is published once, with its note, in the states it touches and no other', () => {
  for (const { id, states, date, time, ef, line } of SURVEYED_TORNADOES) {
    const found = files.flatMap(([code, tornadoes]) => tornadoes.filter((entry) => entry.id === `dat-${id}`).map((entry) => [code, entry]));
    assert.deepEqual(found.map(([code]) => code), states, id);
    const [[, tornado]] = found;
    assert.deepEqual([tornado.date, tornado.time, tornado.ef, tornado.inj, tornado.fat, tornado.prelim], [date, time, ef, 0, 0, true], id);
    assert.ok(tornado.notes.includes(SURVEY_NOTE), id);
    assert.equal(lineCode(tornado.path), line, id);
    assert.deepEqual([tornado.counties.join(' '), tornado.cities.length], PLACES[id], id);
  }
});

test('the surveys found to be tornadoes already listed, and NCEI\'s double filings, are not published', () => {
  const ids = new Set(files.flatMap(([, tornadoes]) => tornadoes.map(({ id }) => id)));
  for (const id of ['dat-2587587', 'dat-2587581', 'dat-2671975', 'dat-2671977', 'dat-2638774', 'dat-2633598', 'dat-2667172',
    'ncei-1351023', 'ncei-1351318', 'ncei-1323856']) assert.ok(!ids.has(id), id);
});
