// The route numbers in a roads file: how the file holds them, and the checks that stop a file
// whose numbers are lost, too few or off their roads from being written.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../assets/js/roads.js';
import { ROADS } from '../../scripts/lib/config.mjs';
import { ROAD_CLASS_IDS } from '../../scripts/lib/road-classes.mjs';
import { deserializeRoads, findRoadsProblems, packLine, roadsFile, serializeRoads } from '../../scripts/lib/roads.mjs';
import { findLabelProblems } from '../../scripts/lib/route-label-checks.mjs';
import { STATE_CODES, stateProfile } from '../../scripts/lib/states.mjs';
import { workLimit } from '../../scripts/lib/work-limit.mjs';

const Core = globalThis.TornadoCore;
const ARKANSAS = stateProfile('AR');
const SOURCE = { name: 'Made-up roads', url: 'https://data.example/roads.zip', vintage: 'TIGER/Line 2025', retrieved: '2026-12-25' };

/** Three roads straight north from 34.7 to 34.8 degrees, one of each class that carries numbers. */
const LON = { 1: -923_000, 2: -922_000, 3: -921_000 };
const LINES = [1, 2, 3].map((classId) => [classId, packLine([[347_000, LON[classId]], [348_000, LON[classId]]])]);
/** A number of each class in the middle of its road. */
const ON_ROAD = [[1, 40, 34.75, -92.3], [2, 67, 34.75, -92.2], [3, 7, 34.75, -92.1]];
const fileWith = (labels, lines = LINES) => roadsFile({ state: ARKANSAS, source: SOURCE, lines, labels });
const COUNTS = { byClass: new Map(ROAD_CLASS_IDS.map((id) => [id, { lines: id === 4 ? 0 : 1, points: id === 4 ? 0 : 2 }])) };
const problemsOf = (labels, changes = {}) => findRoadsProblems({
  text: serializeRoads(fileWith(labels)), counts: { ...COUNTS, labels: labels?.length }, state: ARKANSAS, readRoads: Core.readRoads,
  minimum: { lines: 3, points: 6, labels: 0 }, maxBytes: 2_000, ...changes,
});
/** A unit of longitude at 34.75 degrees north is 9.147 metres. */
const eastOf = (classId, units) => (LON[classId] + units) / 1e4;

// --- The file ---

test('the route numbers follow the roads on the line that closes their list', () => {
  assert.equal(serializeRoads(fileWith(ON_ROAD, LINES.slice(0, 2))), [
    'globalThis.TORNADO_ROADS = {',
    '"schemaVersion":1,',
    '"state":"AR",',
    '"source":{"name":"Made-up roads","url":"https://data.example/roads.zip","vintage":"TIGER/Line 2025","retrieved":"2026-12-25"},',
    '"lines":[',
    `[1,${JSON.stringify(LINES[0][1])}],`,
    `[2,${JSON.stringify(LINES[1][1])}]`,
    '],"labels":[[1,40,34.75,-92.3],[2,67,34.75,-92.2],[3,7,34.75,-92.1]]',
    '};',
    '',
  ].join('\n'));
});

test('a file with route numbers reads back as it was written, and one made without any has no list of them', () => {
  const file = fileWith(ON_ROAD);
  assert.deepEqual(Object.keys(file), ['schemaVersion', 'state', 'source', 'lines', 'labels']);
  assert.deepEqual(deserializeRoads(serializeRoads(file)), file);
  assert.equal(serializeRoads(deserializeRoads(serializeRoads(file))), serializeRoads(file));
  // The roads take as many lines of text as before: the numbers add none.
  assert.equal(serializeRoads(file).split('\n').length, LINES.length + 8);
  const bare = fileWith(undefined);
  assert.deepEqual(Object.keys(bare), ['schemaVersion', 'state', 'source', 'lines']);
  assert.doesNotMatch(serializeRoads(bare), /labels/);
  assert.ok(serializeRoads(bare).endsWith('\n]\n};\n'));
  // A state whose roads carry no number at all still says so.
  assert.ok(serializeRoads(fileWith([])).endsWith('\n],"labels":[]\n};\n'));
  assert.deepEqual(deserializeRoads(serializeRoads(fileWith([]))).labels, []);
});

test('the page reads the numbers of a file the build wrote, in the order of the file', () => {
  const { ok, labels } = Core.readRoads(deserializeRoads(serializeRoads(fileWith(ON_ROAD.toReversed()))), ARKANSAS);
  assert.equal(ok, true);
  assert.deepEqual(labels.map(({ text, position }) => [text, ...position]), [['Hwy 7', 34.75, -92.1], ['US 67', 34.75, -92.2], ['I-40', 34.75, -92.3]]);
});

// --- The checks ---

test('a sound file with route numbers has no problems', () => {
  assert.deepEqual(problemsOf(ON_ROAD), []);
  assert.deepEqual(problemsOf([]), []);
  assert.deepEqual(problemsOf(undefined), []);
});

test('a file whose route numbers do not read back in the number that was placed is not written', () => {
  assert.deepEqual(problemsOf(ON_ROAD, { counts: { ...COUNTS, labels: 4 } }), ['The file reads back with 3 route numbers, not the 4 that were placed']);
  assert.deepEqual(problemsOf(ON_ROAD.slice(0, 1), { counts: { ...COUNTS, labels: 0 } }), ['The file reads back with 1 route numbers, not the 0 that were placed']);
  // Counts that say nothing of route numbers mean that none was placed.
  assert.deepEqual(problemsOf(ON_ROAD, { counts: COUNTS }), ['The file reads back with 3 route numbers, not the 0 that were placed']);
  assert.deepEqual(problemsOf(undefined, { counts: { ...COUNTS, labels: 2 } }), ['The file reads back with 0 route numbers, not the 2 that were placed']);
});

test('a state with suspiciously few route numbers is not written', () => {
  assert.deepEqual(problemsOf(ON_ROAD, { minimum: { lines: 3, points: 6, labels: 3 } }), []);
  assert.deepEqual(problemsOf(ON_ROAD, { minimum: { lines: 3, points: 6, labels: 4 } }), ['Only 3 route numbers; at least 4 are expected']);
  assert.deepEqual(problemsOf([], { minimum: { lines: 3, points: 6, labels: 1 } }), ['Only 0 route numbers; at least 1 are expected']);
  // Without a minimum of its own, the settings decide: three are far too few for Arkansas.
  const fromSettings = findRoadsProblems({ text: serializeRoads(fileWith(ON_ROAD)), counts: { ...COUNTS, labels: 3 }, state: ARKANSAS, readRoads: Core.readRoads });
  assert.deepEqual(fromSettings, ['Only 3 lines and 6 points; at least 3200 and 54000 are expected', `Only 3 route numbers; at least ${ROADS.minimums.AR.labels} are expected`]);
});

test('a route number that lies off every road of its class is not written', () => {
  assert.equal(ROADS.labels.onRoadMetres, 50);
  // Five units of longitude are 46 metres here, and six are 55.
  for (const classId of [1, 2, 3]) {
    const moved = (units) => ON_ROAD.map((label) => (label[0] === classId ? [label[0], label[1], label[2], eastOf(classId, units)] : label));
    assert.deepEqual(problemsOf(moved(5)), [], `class ${classId}`);
    assert.deepEqual(problemsOf(moved(-5)), [], `class ${classId}`);
    assert.equal(problemsOf(moved(6)).length, 1, `class ${classId}`);
    assert.equal(problemsOf(moved(-6)).length, 1, `class ${classId}`);
  }
  assert.deepEqual(problemsOf([ON_ROAD[0], [2, 67, 34.75, -92.1994], ON_ROAD[2]]), [
    '1 route numbers lie more than 50 metres from every road of their class; the first is number 2, US 67 at 34.75, -92.1994',
  ]);
  // Beyond the end of its road, and far from any road at all.
  assert.deepEqual(problemsOf([[1, 40, 34.8006, -92.3], [3, 7, 35.9, -93.5], ON_ROAD[1]]), [
    '2 route numbers lie more than 50 metres from every road of their class; the first is number 1, I-40 at 34.8006, -92.3',
  ]);
  assert.deepEqual(problemsOf([[1, 40, 34.8004, -92.3]]), []);
});

test('a route number on a road of another class is off its road', () => {
  // Each number sits exactly on a road, but on the road of the next class.
  const swapped = [[1, 40, 34.75, -92.2], [2, 67, 34.75, -92.1], [3, 7, 34.75, -92.3]];
  assert.deepEqual(problemsOf(swapped), ['3 route numbers lie more than 50 metres from every road of their class; the first is number 1, I-40 at 34.75, -92.2']);
  // A file with no road of a number's class at all.
  const text = serializeRoads(fileWith([[3, 7, 34.75, -92.3]], LINES.slice(0, 1)));
  const counts = { byClass: new Map(ROAD_CLASS_IDS.map((id) => [id, { lines: id === 1 ? 1 : 0, points: id === 1 ? 2 : 0 }])), labels: 1 };
  assert.deepEqual(findRoadsProblems({ text, counts, state: ARKANSAS, readRoads: Core.readRoads, minimum: { lines: 1, points: 2 } }), [
    '1 route numbers lie more than 50 metres from every road of their class; the first is number 1, Hwy 7 at 34.75, -92.3',
  ]);
});

test('a file whose route numbers the page would refuse is not written, and the page gives the reason', () => {
  for (const wrong of [[4, 5, 34.75, -92.3], [1, 10_000, 34.75, -92.3], [1, 0, 34.75, -92.3], [1, 40.5, 34.75, -92.3], [1, 40, 34.75, -60], [1, '40', 34.75, -92.3], [1, 40, 34.75]]) {
    assert.deepEqual(problemsOf([ON_ROAD[0], wrong]), ['The page would refuse the file: route number 2 is damaged'], JSON.stringify(wrong));
  }
  const text = serializeRoads({ ...fileWith(ON_ROAD), labels: 'I-40' });
  assert.deepEqual(findRoadsProblems({ text, counts: COUNTS, state: ARKANSAS, readRoads: Core.readRoads }), ['The page would refuse the file: the file has a damaged list of route numbers']);
});

test('every problem of a file is given, those of the roads and those of the numbers', () => {
  const problems = problemsOf([[1, 40, 34.75, -92.2]], { counts: { ...COUNTS, labels: 2 }, minimum: { lines: 4, points: 6, labels: 5 }, maxBytes: 100 });
  assert.equal(problems.length, 5);
  assert.deepEqual(problems.slice(0, 4), [
    'Only 3 lines and 6 points; at least 4 and 6 are expected',
    'The file reads back with 1 route numbers, not the 2 that were placed',
    'Only 1 route numbers; at least 5 are expected',
    '1 route numbers lie more than 50 metres from every road of their class; the first is number 1, I-40 at 34.75, -92.2',
  ]);
  assert.match(problems[4], /^The file would be \d+ bytes; the limit is 100$/);
});

test('checking the numbers counts its steps and stops at the limit', () => {
  const read = Core.readRoads(fileWith(ON_ROAD), ARKANSAS);
  // Each road is one stretch across eleven squares. Each number is measured against its own
  // road once for each of the three squares around it that the road crosses.
  const work = workLimit(1_000, 'The route numbers');
  assert.deepEqual(findLabelProblems({ read, placed: 3, fewest: 0, work }), []);
  assert.equal(work.steps(), 3 * 11 + 3 * 3);
  assert.throws(() => findLabelProblems({ read, placed: 3, fewest: 0, work: workLimit(20, 'The route numbers') }), { message: 'The route numbers would take more than 20 steps of work, which no real roads come near' });
  assert.throws(() => problemsOf(ON_ROAD, { labelWork: workLimit(20, 'The route numbers') }), /The route numbers would take more than 20 steps of work/);
});

test('every state has a smallest number of route numbers that the page would take', () => {
  assert.deepEqual(Object.keys(ROADS.minimums), STATE_CODES);
  const many = (count) => Core.readRoads(fileWith(Array.from({ length: count }, () => ON_ROAD[0])), ARKANSAS).ok;
  for (const [code, { labels }] of Object.entries(ROADS.minimums)) {
    assert.ok(Number.isInteger(labels) && labels >= 1_000, `${code}: ${labels}`);
    // The page refuses a longer list than it needs, so a state must stay well below that.
    assert.equal(many(2 * labels), true, `${code}: the page would refuse twice its smallest number`);
  }
});
