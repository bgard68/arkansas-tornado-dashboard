// Route numbers come from the roads file, so each is checked before the map writes it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';

const ARKANSAS = Core.STATES.find(({ code }) => code === 'AR');
// Two points in Arkansas, as in roads.test.mjs.
const SHORT = 'qseT~oiw@gEoK';
const file = (labels) => ({ schemaVersion: 1, state: 'AR', lines: [[1, SHORT]], ...(labels !== undefined && { labels }) });
const read = (labels) => Core.readRoads(file(labels), ARKANSAS);

test('a route is named as travelers know it, and two kinds of road with one number get two names', () => {
  assert.equal(Core.routeLabelText(1, 49), 'I-49');
  assert.equal(Core.routeLabelText(2, 49), 'US 49');
  assert.equal(Core.routeLabelText(3, 49), 'Hwy 49');
});

test('a sound file gives its route numbers in the order of the file', () => {
  const { ok, labels } = read([[2, 67, 35.25, -91.75], [1, 40, 34.7465, -92.2896], [3, 7, 34.5, -93.05], [3, 3132, 34.7, -92.4]]);
  assert.equal(ok, true);
  assert.deepEqual(labels, [
    { classId: 2, number: 67, text: 'US 67', position: [35.25, -91.75] },
    { classId: 1, number: 40, text: 'I-40', position: [34.7465, -92.2896] },
    { classId: 3, number: 7, text: 'Hwy 7', position: [34.5, -93.05] },
    { classId: 3, number: 3132, text: 'Hwy 3132', position: [34.7, -92.4] },
  ]);
});

test('a file from before there were route numbers, or with none, is sound and has none', () => {
  for (const labels of [undefined, null, []]) {
    const result = read(labels);
    assert.equal(result.ok, true);
    assert.deepEqual(result.labels, []);
    assert.equal(result.byClass.get(1).length, 1);
  }
});

test('one damaged or hostile route number refuses the whole file, roads and all', () => {
  const good = [1, 40, 34.7465, -92.2896];
  const wrong = [
    [4, 7, 34.7, -92.3], [5, 7, 34.7, -92.3], [0, 40, 34.7, -92.3], ['1', 40, 34.7, -92.3], [1.5, 40, 34.7, -92.3],
    [1, 0, 34.7, -92.3], [1, -40, 34.7, -92.3], [1, 10000, 34.7, -92.3], [1, 40.5, 34.7, -92.3], [1, '40', 34.7, -92.3],
    [1, '<img src=x onerror=alert(1)>', 34.7, -92.3], [1, Number.NaN, 34.7, -92.3], [1, Infinity, 34.7, -92.3],
    [1, 40, '34.7', -92.3], [1, 40, 34.7, null], [1, 40, Number.NaN, -92.3], [1, 40, 34.7, Infinity],
    [1, 40, 24.9, -92.3], [1, 40, 41.6, -92.3], [1, 40, 34.7, -107.6], [1, 40, 34.7, -80.9], [1, 40, -92.3, 34.7],
    [1, 40, 34.7], [1, 40, 34.7, -92.3, 0], [], null, undefined, 'I-40', 40, { 0: 1, 1: 40, 2: 34.7, 3: -92.3, length: 4 },
  ];
  for (const entry of wrong) {
    for (const labels of [[entry], [good, entry], [entry, good]]) {
      const result = read(labels);
      assert.equal(result.ok, false, JSON.stringify(entry));
      assert.equal(result.problem, `route number ${labels.indexOf(entry) + 1} is damaged`, JSON.stringify(entry));
      assert.deepEqual(Object.keys(result), ['ok', 'problem']);
    }
  }
});

test('the largest route number is 9999, and the other main roads carry none', () => {
  assert.equal(read([[3, 9999, 34.7, -92.3]]).ok, true);
  assert.equal(read([[3, 10000, 34.7, -92.3]]).ok, false);
  assert.equal(read([[3, 1, 34.7, -92.3]]).ok, true);
  assert.equal(read([[4, 1, 34.7, -92.3]]).ok, false);
});

test('a list of route numbers that is not a list, or longer than any state needs, is refused', () => {
  const good = [1, 40, 34.7465, -92.2896];
  for (const labels of ['[[1,40,34.7,-92.3]]', 7, true, { length: 1, 0: good }, { 0: good }]) {
    const result = read(labels);
    assert.equal(result.ok, false, JSON.stringify(labels));
    assert.equal(result.problem, 'the file has a damaged list of route numbers');
  }
  assert.equal(read(Array.from({ length: 10_000 }, () => good)).ok, true);
  const tooMany = read(Array.from({ length: 10_001 }, () => good));
  assert.equal(tooMany.ok, false);
  assert.equal(tooMany.problem, 'the file has a damaged list of route numbers');
});

test('only the file\'s own list is read: a list that something put on every object is not the file\'s', () => {
  const planted = [[1, 666, 34.7, -92.3]];
  for (const home of [Object.prototype, Core.readRoads.constructor('return Object.prototype')()]) {
    Object.defineProperty(home, 'labels', { value: planted, configurable: true, writable: true });
    try {
      const result = read(undefined);
      assert.equal(result.ok, true);
      assert.deepEqual(result.labels, [], 'a file with no list has no route numbers, whatever every object inherits');
    } finally {
      delete home.labels;
    }
  }
  const inherited = Object.assign(Object.create({ labels: planted }), file(undefined));
  assert.deepEqual(Core.readRoads(inherited, ARKANSAS).labels, []);
});

test('a list with a gap, or a number wrapped in an object, is refused', () => {
  const good = [1, 40, 34.7465, -92.2896];
  const gap = [good, good, good];
  delete gap[1];
  assert.equal(1 in gap, false, 'the list has a gap');
  assert.equal(read(gap).problem, 'route number 2 is damaged');
  const wrapped = [[new Number(1), 40, 34.7, -92.3], [1, new Number(40), 34.7, -92.3], [1, 40, new Number(34.7), -92.3], [1, 40, 34.7, new Number(-92.3)]];
  for (const entry of wrapped) {
    assert.equal(read([entry]).problem, 'route number 1 is damaged', JSON.stringify(entry));
  }
  const entryWithGap = [1, 40, 34.7, -92.3];
  delete entryWithGap[2];
  assert.equal(read([entryWithGap]).problem, 'route number 1 is damaged');
});

test('a route number stands inside the region of the seven states, its edges included', () => {
  for (const [lat, lon] of [[25, -92.3], [41.5, -92.3], [34.7, -107.5], [34.7, -81]]) {
    assert.equal(read([[2, 67, lat, lon]]).ok, true, `${lat}, ${lon}`);
  }
  for (const [lat, lon] of [[24.9999, -92.3], [41.5001, -92.3], [34.7, -107.5001], [34.7, -80.9999], [-34.7, -92.3], [34.7, 92.3]]) {
    assert.equal(read([[2, 67, lat, lon]]).problem, 'route number 1 is damaged', `${lat}, ${lon}`);
  }
});

test('the same route number twice is two route numbers: the map, not the reader, keeps them apart', () => {
  const twice = read([[1, 40, 34.7465, -92.2896], [1, 40, 34.7465, -92.2896]]);
  assert.equal(twice.ok, true);
  assert.equal(twice.labels.length, 2);
});
