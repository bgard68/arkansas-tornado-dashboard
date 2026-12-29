// A roads file is read from outside the page's code, so it is checked before anything is drawn.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';

const state = (code) => Core.STATES.find((entry) => entry.code === code);
// Google's published example for this packing, at five decimals: three points.
const EXAMPLE = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';
// Two points in Arkansas: 34.7465 N 92.2896 W, then 0.0100 north and 0.0200 east.
const SHORT = 'qseT~oiw@gEoK';
const file = (lines = [[1, SHORT]], rest = {}) => ({ schemaVersion: 1, state: 'AR', lines, ...rest });

test('a packed line comes back as its points', () => {
  assert.deepEqual(Core.decodeRoadLine(SHORT), [[34.7465, -92.2896], [34.7565, -92.2696]]);
  // The same numbers as the published example, which this file format reads as four decimals.
  assert.deepEqual(Core.decodeRoadLine(EXAMPLE), [[385, -1202], [407, -1209.5], [432.52, -1264.53]]);
});

test('a damaged line is refused, never guessed at', () => {
  for (const wrong of ['', 'qseT~oiw@', 'qseT', `${SHORT}g`, `${SHORT}gE`, 'qseT~oiw@g oK', 'qseT\u00e9oiw@gEoK',
    '~~~~~~~~~~~~', null, undefined, 7, [SHORT], { length: 4 }]) {
    assert.equal(Core.decodeRoadLine(wrong), null, String(wrong));
  }
});

test('a sound file gives its lines by kind of road', () => {
  const { ok, byClass } = Core.readRoads(file([[1, SHORT], [3, SHORT], [1, SHORT]]), state('AR'));
  assert.equal(ok, true);
  assert.deepEqual([...byClass].map(([id, lines]) => [id, lines.length]), [[1, 2], [2, 0], [3, 1], [4, 0]]);
  assert.deepEqual(byClass.get(3)[0][0], [34.7465, -92.2896]);
});

test('a file that is missing, damaged, hostile or about another state is refused with a reason', () => {
  const far = '_p~iF~ps|U_ulLnnqC'; // far outside the seven states
  const cases = [
    [null, /did not load/], [undefined, /did not load/], ['text', /did not load/],
    [file(undefined, { schemaVersion: 2 }), /unknown format/],
    [file(undefined, { state: 'TX' }), /another state/],
    [{ schemaVersion: 1, lines: [[1, SHORT]] }, /another state/],
    [file([]), /no list/], [file('lines'), /no list/], [file({ length: 1 }), /no list/],
    [file([[1, SHORT], [5, SHORT]]), /road 2 is damaged/],
    [file([['1', SHORT]]), /road 1 is damaged/],
    [file([['__proto__', SHORT]]), /road 1 is damaged/],
    [file([[1, '<img src=x>']]), /road 1 is damaged/],
    [file([null]), /road 1 is damaged/],
    [file([[1, far]]), /road 1 is damaged/],
  ];
  for (const [data, problem] of cases) {
    const result = Core.readRoads(data, state('AR'));
    assert.equal(result.ok, false);
    assert.match(result.problem, problem);
    assert.equal(result.byClass, undefined);
  }
});

test('each state has a file of its own, Arkansas too', () => {
  assert.deepEqual(Core.STATES.map(({ code }) => Core.roadsPath(code)).slice(0, 2), ['assets/data/roads-ar.js', 'assets/data/roads-la.js']);
});

test('interstates show first, and nothing shows closer than the paths are exact', () => {
  assert.deepEqual(Core.ROAD_CLASSES.map(({ id }) => id), [1, 2, 3, 4]);
  assert.ok(Core.ROAD_CLASSES.every(({ fromZoom }) => fromZoom < Core.ROADS_MAX_ZOOM));
  assert.equal(Math.min(...Core.ROAD_CLASSES.map(({ fromZoom }) => fromZoom)), Core.ROAD_CLASSES[0].fromZoom);
});

test('roads show up to the zoom of a town search, with a caution from zoom 11 on', () => {
  assert.equal(Core.ROADS_MAX_ZOOM, 13);
  assert.equal(Core.ROADS_CAUTION_ZOOM, 11);
  assert.ok(Core.ROAD_CLASSES.every(({ fromZoom }) => fromZoom < Core.ROADS_CAUTION_ZOOM), 'every kind shows before the caution starts');
});

test('interstates and U.S. highways are the main roads, the two other kinds are not', () => {
  assert.deepEqual(Core.ROAD_CLASSES.map(({ id, major }) => [id, major]), [[1, true], [2, true], [3, false], [4, false]]);
});

/** Packs whole numbers the way a roads file does: the sign in the lowest bit, five bits to a character. */
function packNumber(number, groups = 0) {
  let value = number < 0 ? -2 * number - 1 : 2 * number;
  let text = '';
  // `groups` pads with empty groups, which a sound file never has.
  for (let written = 1; value >= 32 || written < groups; written += 1) {
    text += String.fromCharCode(63 + 32 + (value % 32));
    value = Math.floor(value / 32);
  }
  return text + String.fromCharCode(63 + value);
}
/** [[lat, lon], ...] as a packed line. */
function packLine(points) {
  const units = points.map(([lat, lon]) => [Math.round(lat * 1e4), Math.round(lon * 1e4)]);
  return units.map(([lat, lon], at) => packNumber(lat - (units[at - 1]?.[0] ?? 0)) + packNumber(lon - (units[at - 1]?.[1] ?? 0))).join('');
}

test('the packing of this test is the packing of the files', () => {
  assert.equal(packLine([[34.7465, -92.2896], [34.7565, -92.2696]]), SHORT);
  assert.deepEqual(Core.decodeRoadLine(packLine([[25, -107.5], [41.5, -81]])), [[25, -107.5], [41.5, -81]]);
});

test('a number spread over more characters than any position needs is refused, though it ends', () => {
  // SHORT again, its third number padded: 'gE' is two groups of five bits, here five and then six.
  const padded = (groups) => `qseT~oiw@${packNumber(100, groups)}oK`;
  assert.equal(padded(2), SHORT);
  assert.deepEqual(Core.decodeRoadLine(padded(5)), Core.decodeRoadLine(SHORT), 'five groups are still read');
  for (const groups of [6, 7, 12]) {
    assert.equal(Core.decodeRoadLine(padded(groups)), null, `${groups} groups`);
    assert.match(Core.readRoads(file([[1, padded(groups)]]), state('AR')).problem, /road 1 is damaged/);
  }
});

test('a file with more roads than any state has is refused whole', () => {
  const roads = (count) => Core.readRoads(file(Array.from({ length: count }, () => [1, SHORT])), state('AR'));
  assert.equal(roads(100_000).ok, true);
  assert.equal(roads(100_000).byClass.get(1).length, 100_000);
  // Part by part: a failed comparison of the whole result would print a hundred thousand roads.
  const tooMany = roads(100_001);
  assert.deepEqual(Object.keys(tooMany), ['ok', 'problem']);
  assert.equal(tooMany.ok, false);
  assert.equal(tooMany.problem, 'the file has no list of roads');
});

test('a point outside the box that holds the seven states is refused, on each of its four sides', () => {
  const inside = [34, -95];
  const read = (point) => Core.readRoads(file([[1, packLine([inside, point])]]), state('AR'));
  const step = 0.0001; // the smallest step a file can hold
  const sides = [
    ['south', [25, -95], [25 - step, -95]], ['north', [41.5, -95], [41.5 + step, -95]],
    ['west', [34, -107.5], [34, -107.5 - step]], ['east', [34, -81], [34, -81 + step]],
  ];
  for (const [side, onTheLine, beyond] of sides) {
    assert.equal(read(onTheLine).ok, true, `${side}: on the line`);
    assert.deepEqual(read(onTheLine).byClass.get(1)[0][1], onTheLine);
    assert.deepEqual(read(beyond), { ok: false, problem: 'road 1 is damaged' }, `${side}: one step beyond`);
  }
});
