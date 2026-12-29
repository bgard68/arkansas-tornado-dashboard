// Which roads get a route number, and that nothing else of a road's name leaves the reader of
// the Census files. The names here are the forms those files use, and hostile ones.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../assets/js/roads.js';
import { ROADS } from '../../scripts/lib/config.mjs';
import { INTERSTATE, OTHER_MAIN_ROAD, ROAD_CLASS_IDS, STATE_HIGHWAY, US_HIGHWAY } from '../../scripts/lib/road-classes.mjs';
import { METRES_PER_UNIT } from '../../scripts/lib/road-measure.mjs';
import { readRoadSource } from '../../scripts/lib/road-source.mjs';
import { listedRoutes, NUMBERED_CLASS_IDS, routeNumber } from '../../scripts/lib/route-number.mjs';
import { STATE_CODES } from '../../scripts/lib/states.mjs';
import { BASE, roadsZip } from './helpers/road-archive.mjs';

const Core = globalThis.TornadoCore;
const read = (roads) => readRoadSource(roadsZip(roads), BASE);
const ESCAPE = String.fromCharCode(27);

/** Names that look like a numbered route and are another road, or no road name at all. */
const NOT_AN_INTERSTATE = [
  'I- 35 E', 'I- 35 W', 'I- 69E', 'I- 69C', 'I- 69 E', 'W I- 20', 'I- -35 N', 'I- 40 Bus', 'I- 40 Byp', 'I- 69 Spr', 'I- 40 Alt', 'I- 69 Hov', 'I- 10 Hov Ln', 'Old I- 40',
  'I-40', 'I 40', 'I-  40', 'I- 40 ', ' I- 40', 'i- 40', 'I- 040', 'I- 0', 'I- 00', 'I- 1000', 'I- 4000', 'I- 40.0', 'I- 4e1', 'I- +40', 'I- -40', 'I- 0x28', 'I- 4O',
  'I- 40\n', 'I- 40\nI- 30', 'I- 40\r', 'I- 40\u0000', 'I- 40\u2028', 'I- \u0664\u0660', 'I- \uff14\uff10', 'I- ', 'I-', '', ' ',
  'US Hwy 40', 'State Hwy 40', 'Interstate 40', '40', '<script>alert(1)</script>', 'I- 40<img src=x onerror=alert(1)>', `I- 40${ESCAPE}[2J`, '__proto__', 'constructor',
];
const NOT_A_US_HIGHWAY = [
  'US Hwy 71 Bus', 'US Hwy 61 Byp', 'US Hwy 45 Alt', 'US Hwy 259 Scn', 'US Hwy 79 Spur', 'US Hwy 64 E', 'US Hwy 64 W', 'US Hwy 49 N', 'US Hwy 71 S',
  'E US Hwy 64', 'NW US Hwy 50', 'N US Hwy 61', 'Old US Hwy 90', 'US Hwy 11E', 'US Hwy 11W', 'US Hwy 70S', 'US Hwy 49E', 'US Hwy 90Z Bus', 'US Hwy 90 Alt',
  'US Hwy67', 'US Hwy  67', 'US Hwy 67 ', ' US Hwy 67', 'us hwy 67', 'US HWY 67', 'US Highway 67', 'US 67', 'US-67', 'U.S. Hwy 67', 'Hwy 67',
  'US Hwy 067', 'US Hwy 0', 'US Hwy 1000', 'US Hwy 67.5', 'US Hwy 6e1', 'US Hwy -67', 'US Hwy 67\n', 'US Hwy 67\nUS Hwy 68', 'US Hwy 67\u0000', 'US Hwy \u0666\u0667',
  'I- 40', 'State Hwy 7', 'State Rte 7', '', '67', '</script><script>alert(1)</script>', 'US Hwy 67"><svg onload=alert(1)>', `US Hwy 67${ESCAPE}]0;x`, 'toString',
];
const NOT_A_STATE_HIGHWAY = [
  'State Hwy A', 'State Hwy Hh', 'State Hwy 9A', 'State Hwy 9a', 'State Hwy 3e', 'State Hwy 49w', 'State Hwy 51A', 'State Rte 22A', 'State Rte 3132-1', 'State Rte 611-9',
  'State Loop 1', 'State Loop 1604', 'State Spur 5', 'State Spur', 'State Rd 22', 'State Rd 70 E', 'State Hwy 16 Scn', 'State Hwy 1 Bus', 'State Rte 6 Bus', 'State Rte 2 Alt',
  'State Hwy 84 W', 'E State Hwy 22', 'N State Hwy 6', 'State Rte N 169', 'State Rte 69 S', 'Old State Hwy 7', 'State Hwy 7 Byp', 'State Hwy 7 Spur',
  'State Hwy7', 'State Hwy  7', 'State Hwy 7 ', ' State Hwy 7', 'state hwy 7', 'STATE HWY 7', 'State Highway 7', 'State Route 7', 'State 7', 'Hwy 7', 'AR 7', 'FM 1960',
  'State Hwy 07', 'State Hwy 0', 'State Rte 0', 'State Hwy 10000', 'State Rte 31321', 'State Hwy 7.5', 'State Hwy 7e2', 'State Hwy -7', 'State Hwy 7\n', 'State Rte 7\nState Rte 8',
  'State Hwy 7\u0000', 'State Hwy \u0667', 'State HwyRte 7', 'State Hwy|Rte 7', 'I- 40', 'US Hwy 67', '', '7', '<script>alert(1)</script>', `State Hwy 7${ESCAPE}[2J`, 'valueOf',
];

test('an interstate, a U.S. highway and a state highway named after their route get its number', () => {
  assert.equal(routeNumber(INTERSTATE, 'I- 40'), 40);
  assert.equal(routeNumber(US_HIGHWAY, 'US Hwy 67'), 67);
  assert.equal(routeNumber(STATE_HIGHWAY, 'State Hwy 7'), 7);
  assert.equal(routeNumber(STATE_HIGHWAY, 'State Rte 7'), 7);
  // One to three digits: the smallest and the largest there can be.
  assert.deepEqual(['I- 1', 'I- 2', 'I- 10', 'I- 99', 'I- 100', 'I- 630', 'I- 999'].map((name) => routeNumber(INTERSTATE, name)), [1, 2, 10, 99, 100, 630, 999]);
  assert.deepEqual(['US Hwy 1', 'US Hwy 9', 'US Hwy 49', 'US Hwy 412', 'US Hwy 999'].map((name) => routeNumber(US_HIGHWAY, name)), [1, 9, 49, 412, 999]);
  // A state highway may have four: Louisiana numbers its routes into the thousands.
  assert.deepEqual(['State Hwy 1', 'State Hwy 112', 'State Hwy 980', 'State Rte 1', 'State Rte 3132', 'State Hwy 9999', 'State Rte 9999'].map((name) => routeNumber(STATE_HIGHWAY, name)), [1, 112, 980, 1, 3132, 9999, 9999]);
});

test('every other name gets no number: business routes, directions, letters, and names made to deceive', () => {
  for (const name of NOT_AN_INTERSTATE) assert.equal(routeNumber(INTERSTATE, name), null, JSON.stringify(name));
  for (const name of NOT_A_US_HIGHWAY) assert.equal(routeNumber(US_HIGHWAY, name), null, JSON.stringify(name));
  for (const name of NOT_A_STATE_HIGHWAY) assert.equal(routeNumber(STATE_HIGHWAY, name), null, JSON.stringify(name));
});

test('a name that is not text gets no number, whatever it would turn into as text', () => {
  const asText = { toString: () => 'I- 40' };
  for (const name of [undefined, null, 40, true, ['I- 40'], asText, Symbol('I- 40'), () => 'I- 40']) {
    assert.equal(routeNumber(INTERSTATE, name), null, String(typeof name));
  }
});

test('each class has its own form of name, and the other main roads carry no number', () => {
  assert.deepEqual(NUMBERED_CLASS_IDS, [INTERSTATE, US_HIGHWAY, STATE_HIGHWAY]);
  const names = ['I- 40', 'US Hwy 67', 'State Hwy 7', 'State Rte 7'];
  assert.deepEqual(names.map((name) => routeNumber(INTERSTATE, name)), [40, null, null, null]);
  assert.deepEqual(names.map((name) => routeNumber(US_HIGHWAY, name)), [null, 67, null, null]);
  assert.deepEqual(names.map((name) => routeNumber(STATE_HIGHWAY, name)), [null, null, 7, 7]);
  for (const classId of [OTHER_MAIN_ROAD, 0, 5, -1, undefined, null, '1', 'constructor']) {
    for (const name of names) assert.equal(routeNumber(classId, name), null, `${String(classId)}: ${name}`);
  }
});

test('the build and the page agree on which classes carry a number and how large one may be', () => {
  // The page is the home of both: a number it would refuse must not come out of the name rule.
  const SHORT = 'qseT~oiw@gEoK';
  const accepts = (classId, number) => Core.readRoads({ schemaVersion: 1, state: 'AR', lines: [[1, SHORT]], labels: [[classId, number, 34.75, -92.28]] }, { code: 'AR' }).ok;
  assert.deepEqual(ROAD_CLASS_IDS.filter((classId) => accepts(classId, 40)), NUMBERED_CLASS_IDS);
  const largest = [[INTERSTATE, 'I- 999'], [US_HIGHWAY, 'US Hwy 999'], [STATE_HIGHWAY, 'State Hwy 9999'], [STATE_HIGHWAY, 'State Rte 9999']];
  for (const [classId, name] of largest) assert.equal(accepts(classId, routeNumber(classId, name)), true, name);
  for (const [classId, name] of [[INTERSTATE, 'I- 1'], [US_HIGHWAY, 'US Hwy 1'], [STATE_HIGHWAY, 'State Hwy 1']]) assert.equal(accepts(classId, routeNumber(classId, name)), true, name);
  // One more than the page takes, and nothing at all, come out of no name.
  for (const classId of NUMBERED_CLASS_IDS) assert.deepEqual([accepts(classId, 10_000), accepts(classId, 0)], [false, false]);
  for (const name of ['I- 10000', 'US Hwy 10000', 'State Hwy 10000', 'State Rte 10000', 'I- 0', 'US Hwy 0', 'State Hwy 0', 'State Rte 0']) {
    for (const classId of NUMBERED_CLASS_IDS) assert.equal(routeNumber(classId, name), null, name);
  }
  // The largest number of each kind in the build, found by trying every number the page takes
  // and one more: 999 for an interstate and a U.S. highway, which have no more than three
  // digits anywhere, and 9999 for a state highway. The page takes up to 9999 of any kind.
  const names = new Map([[INTERSTATE, ['I- ']], [US_HIGHWAY, ['US Hwy ']], [STATE_HIGHWAY, ['State Hwy ', 'State Rte ']]]);
  assert.deepEqual([...names.keys()], NUMBERED_CLASS_IDS);
  const largestOf = (classId, start) => {
    let most = 0;
    for (let number = 0; number <= 10_000; number += 1) if (routeNumber(classId, `${start}${number}`) === number) most = number;
    return most;
  };
  assert.deepEqual([...names].flatMap(([classId, starts]) => starts.map((start) => largestOf(classId, start))), [999, 999, 9999, 9999]);
  for (const classId of NUMBERED_CLASS_IDS) assert.deepEqual([accepts(classId, 9_999), accepts(classId, 10_000)], [true, false]);
  // And the page writes a number of each of these classes, and of no other.
  assert.deepEqual(NUMBERED_CLASS_IDS.map((classId) => Core.routeLabelText(classId, 7)), ['I-7', 'US 7', 'Hwy 7']);
  assert.match(Core.routeLabelText(OTHER_MAIN_ROAD, 7), /undefined/);
});

// --- The lists of each state ---

test('an interstate or a U.S. highway carries its number only when its state lists it; a state highway needs no list', () => {
  const mayCarry = listedRoutes({ interstates: [40, 440], usHighways: [67] });
  assert.deepEqual([40, 440, 67, 181, 4, 400].map((number) => mayCarry(INTERSTATE, number)), [true, true, false, false, false, false]);
  assert.deepEqual([67, 40, 217, 6, 670].map((number) => mayCarry(US_HIGHWAY, number)), [true, false, false, false, false]);
  assert.deepEqual([7, 40, 67, 9_999].map((number) => mayCarry(STATE_HIGHWAY, number)), [true, true, true, true]);
  // No other class carries a number, listed or not.
  for (const classId of [OTHER_MAIN_ROAD, 0, 5, undefined, 'interstates']) assert.equal(mayCarry(classId, 40), false, String(classId));
  // A number is matched as a number: its text, or a list that holds it, is not it.
  assert.deepEqual([mayCarry(INTERSTATE, '40'), mayCarry(INTERSTATE, [40]), mayCarry(INTERSTATE, undefined)], [false, false, false]);
});

test('a state with no list, or a list that is not its own, allows no interstate and no U.S. number', () => {
  const inherited = Object.create({ interstates: [40], usHighways: [67] });
  for (const lists of [undefined, null, {}, { interstates: [] }, inherited]) {
    const mayCarry = listedRoutes(lists);
    assert.deepEqual([mayCarry(INTERSTATE, 40), mayCarry(US_HIGHWAY, 67), mayCarry(STATE_HIGHWAY, 7)], [false, false, true]);
  }
  // One list does not stand in for the other.
  assert.equal(listedRoutes({ interstates: [40] })(US_HIGHWAY, 40), false);
  assert.equal(listedRoutes({ usHighways: [40] })(INTERSTATE, 40), false);
});

/** Numbers the Census files name plainly that were not found among each state's routes. */
const NOT_ROUTES = {
  AR: { interstates: [], usHighways: [217] },
  LA: { interstates: [], usHighways: [22] },
  MS: { interstates: [], usHighways: [] },
  MO: { interstates: [], usHighways: [3, 25, 66, 79, 175] },
  OK: { interstates: [], usHighways: [17, 58, 66, 94] },
  TN: { interstates: [181], usHighways: [29] },
  TX: { interstates: [49], usHighways: [66, 100, 114, 130] },
};

test('every state has its two lists, each of numbers the name rule can give, in order, and without the numbers that were turned down', () => {
  assert.deepEqual(Object.keys(ROADS.labels.listed), STATE_CODES);
  assert.deepEqual(Object.keys(NOT_ROUTES), STATE_CODES);
  for (const code of STATE_CODES) {
    assert.deepEqual(Object.keys(ROADS.labels.listed[code]), ['interstates', 'usHighways'], code);
    const mayCarry = listedRoutes(ROADS.labels.listed[code]);
    for (const [key, classId, start] of [['interstates', INTERSTATE, 'I- '], ['usHighways', US_HIGHWAY, 'US Hwy ']]) {
      const list = ROADS.labels.listed[code][key];
      assert.ok(list.length >= 7 && list.length <= 40, `${code} ${key}: ${list.length}`);
      assert.deepEqual(list, [...new Set(list)].sort((a, b) => a - b), `${code} ${key}`);
      for (const number of list) assert.equal(routeNumber(classId, `${start}${number}`), number, `${code} ${key} ${number}`);
      for (const number of NOT_ROUTES[code][key]) assert.equal(mayCarry(classId, number), false, `${code} ${key} ${number}`);
    }
  }
  // The lists of Arkansas, in full.
  assert.deepEqual(ROADS.labels.listed.AR, {
    interstates: [30, 40, 49, 55, 430, 440, 530, 540, 555, 630],
    usHighways: [49, 59, 61, 62, 63, 64, 65, 67, 70, 71, 79, 82, 165, 167, 270, 271, 278, 371, 412, 425],
  });
});

// --- Through the reader of the Census files ---

/** A road that runs 1,000 ten-thousandths of a degree north: 11,132 metres. */
const northward = (lon) => [[lon, 34.7], [lon, 34.8]];
const NORTHWARD_METRES = Math.round(1_000 * METRES_PER_UNIT);

test('an archive gives the numbered roads once more, with the number and nothing of the name', () => {
  const { roads, numbered } = read([
    { type: 'I', kind: 'S1100', name: 'I- 40', parts: [northward(-92.3)] },
    { type: 'U', kind: 'S1200', name: 'US Hwy 67', parts: [northward(-92.2), northward(-92.1)] },
    { type: 'U', kind: 'S1100', name: 'US Hwy 167', parts: [northward(-92.0)] },
    { type: 'U', kind: 'S1200', name: 'US Hwy 67 Bus', parts: [northward(-91.9)] },
    { type: 'S', kind: 'S1200', name: 'State Hwy 7', parts: [northward(-91.8)] },
    { type: 'S', kind: 'S1100', name: 'State Rte 3132', parts: [northward(-91.7)] },
    { type: 'S', kind: 'S1200', name: 'I- 40', parts: [northward(-91.6)] },
    { type: 'M', kind: 'S1200', name: 'US Hwy 67', parts: [northward(-91.5)] },
    { type: 'C', kind: 'S1200', name: 'State Hwy 7', parts: [northward(-91.4)] },
  ]);
  const line = (lon) => [[347_000, Math.round(lon * 1e4)], [348_000, Math.round(lon * 1e4)]];
  // A line in two parts gives two roads, and the number goes with each.
  assert.deepEqual(numbered, [
    { classId: 1, number: 40, points: line(-92.3) }, { classId: 2, number: 67, points: line(-92.2) },
    { classId: 2, number: 67, points: line(-92.1) }, { classId: 2, number: 167, points: line(-92.0) },
    { classId: 3, number: 7, points: line(-91.8) }, { classId: 3, number: 3132, points: line(-91.7) },
  ]);
  // The roads themselves are as they were before there were numbers: a class and points.
  assert.deepEqual(roads.map((road) => Object.keys(road)), Array.from({ length: 10 }, () => ['classId', 'points']));
  assert.deepEqual(roads.map(({ classId }) => classId), [1, 2, 2, 2, 2, 3, 3, 3, 4, 4]);
});

test('an interstate that is only a secondary road is not drawn as one, and gets no number', () => {
  const { roads, numbered, unnumbered } = read([{ type: 'I', kind: 'S1200', name: 'I- 40', parts: [northward(-92.3)] }]);
  assert.deepEqual(roads.map(({ classId }) => classId), [OTHER_MAIN_ROAD]);
  assert.deepEqual(numbered, []);
  // Nor is it counted as an interstate without a number: it is not one on the map.
  assert.deepEqual([...unnumbered].map(([classId, { records }]) => [classId, records]), [[1, 0], [2, 0], [3, 0]]);
});

test('the roads without a number are counted by class and by name, with their length', () => {
  const { unnumbered } = read([
    { type: 'I', kind: 'S1100', name: 'I- 40', parts: [northward(-92.3)] },
    { type: 'I', kind: 'S1100', name: 'I- 35 E', parts: [northward(-92.2), northward(-92.1)] },
    { type: 'U', kind: 'S1200', name: 'US Hwy 71 Bus', parts: [northward(-92.0)] },
    { type: 'U', kind: 'S1200', name: 'US Hwy 71 Bus', parts: [northward(-91.9)] },
    { type: 'U', kind: 'S1100', name: 'US Hwy 11E', parts: [northward(-91.8)] },
    { type: 'S', kind: 'S1200', name: 'State Hwy 7', parts: [northward(-91.7)] },
    { type: 'S', kind: 'S1200', name: 'State Hwy A', parts: [northward(-91.6)] },
    { type: 'C', kind: 'S1200', name: 'County Rd 5', parts: [northward(-91.5)] },
  ]);
  const rounded = ({ records, metres }) => [records, Math.round(metres)];
  const named = (classId) => [...unnumbered.get(classId).names].map(([name, count]) => [name, ...rounded(count)]);
  assert.equal(NORTHWARD_METRES, 11_132);
  assert.deepEqual([...unnumbered.keys()], NUMBERED_CLASS_IDS);
  assert.deepEqual(rounded(unnumbered.get(1)), [1, 2 * NORTHWARD_METRES]);
  assert.deepEqual(named(1), [['I- 35 E', 1, 2 * NORTHWARD_METRES]]);
  assert.deepEqual(rounded(unnumbered.get(2)), [3, 3 * NORTHWARD_METRES]);
  assert.deepEqual(named(2), [['US Hwy 71 Bus', 2, 2 * NORTHWARD_METRES], ['US Hwy 11E', 1, NORTHWARD_METRES]]);
  assert.deepEqual(rounded(unnumbered.get(3)), [1, NORTHWARD_METRES]);
  assert.deepEqual(named(3), [['State Hwy A', 1, NORTHWARD_METRES]]);
});

test('a hostile name gives no number and reaches the report only as text that is safe to print', () => {
  const hostile = `US Hwy 67${ESCAPE}[2J\r\nUS Hwy 68\u0007`;
  const { roads, numbered, unnumbered, kinds } = read([
    { type: 'U', kind: 'S1200', name: hostile, parts: [northward(-92.3)] },
    { type: 'I', kind: 'S1100', name: '<script>alert(1)</script>', parts: [northward(-92.2)] },
  ]);
  assert.deepEqual(numbered, []);
  assert.deepEqual([...unnumbered.get(2).names.keys()], ['US Hwy 67?[2J??US Hwy 68?']);
  assert.deepEqual([...unnumbered.get(1).names.keys()], ['<script>alert(1)</script>']);
  // No control character is left anywhere in what the reader gives, and no name in the roads.
  const counted = [...unnumbered].map(([id, count]) => [id, { ...count, names: [...count.names] }]);
  assert.doesNotMatch(JSON.stringify([roads, numbered, [...kinds], counted]), /\\u00|\\r|\\n/);
  assert.doesNotMatch(JSON.stringify([roads, numbered, [...kinds]]), /Hwy|script/);
});

test('the error for an unknown kind of road does not quote its name', () => {
  const unknown = () => read([{ type: 'X', kind: 'S1200', name: `Evil${ESCAPE}[2J<script>`, parts: [northward(-92.3)] }]);
  assert.throws(unknown, { message: 'tl_2025_05_prisecroads.dbf has an unknown kind of road in row 1: {"RTTYP":"X","MTFCC":"S1200"}' });
});
