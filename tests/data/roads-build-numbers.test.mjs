// The roads build script as a whole, for the route numbers: what it writes, what it reports
// about names that give no number, and what stops it. On made-up archives, with no network.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import '../../assets/js/roads.js';
import { ROADS } from '../../scripts/lib/config.mjs';
import { deserializeRoads } from '../../scripts/lib/roads.mjs';
import { roadsZip } from './helpers/road-archive.mjs';
import { roadsSandbox } from './helpers/roads-sandbox.mjs';

const Core = globalThis.TornadoCore;
const ESCAPE = String.fromCharCode(27);
const ROAD_COUNT = ROADS.minimums.AR.lines + 100;
const POINTS_PER_ROAD = Math.ceil(ROADS.minimums.AR.points / ROADS.minimums.AR.lines) + 1;
const KINDS = [['I', 'S1100'], ['U', 'S1200'], ['S', 'S1200'], ['C', 'S1200'], ['M', 'S1200']];

/**
 * Short roads inside Arkansas that touch nothing, a fifth of them of each kind, each a zigzag
 * that thinning leaves alone. `nameOf(index, type)` names a road; without it the interstates
 * and U.S. highways are pieces of the routes that Arkansas lists, far from each other, and
 * each state highway is a route of its own: see helpers/road-archive.mjs.
 */
function manyRoads(nameOf = () => undefined, count = ROAD_COUNT) {
  return Array.from({ length: count }, (_, index) => {
    const [south, west] = [33.1 + (index % 60) * 0.05, -94.5 + Math.floor(index / 60) * 0.07];
    const [type, kind] = KINDS[index % KINDS.length];
    const line = Array.from({ length: POINTS_PER_ROAD }, (__, step) => [west + step * 0.002, south + (step % 2) * 0.001]);
    return { type, kind, parts: [line], name: nameOf(index, type) };
  });
}

/**
 * Roads that must get no number, as [route type, name, degrees of latitude it runs]. Six have
 * names that give none, some of them made to break a report or a page. Two are named plainly
 * after routes that Arkansas does not list, and one after a state highway of 557 metres. The
 * last three are 891 metres each under the names of routes that have long pieces elsewhere.
 */
const ODD_ROADS = [
  ['U', `US Hwy 67${ESCAPE}[2J\r\nUS Hwy 68`, 0.09], ['U', 'US Hwy 71 Bus', 0.09], ['I', 'I- 35 E', 0.09],
  ['U', '</script><script>alert(1)</script>', 0.09], ['S', 'State Hwy A', 0.09], ['S', 'State Loop 1', 0.09],
  ['I', 'I- 181', 0.09], ['U', 'US Hwy 217', 0.09], ['S', 'State Hwy 5000', 0.005],
  ['I', 'I- 40', 0.008], ['U', 'US Hwy 67', 0.008], ['S', 'State Hwy 3', 0.008],
];
const oddRoads = () => ODD_ROADS.map(([type, name, north], index) => ({
  type, kind: type === 'I' ? 'S1100' : 'S1200', name,
  // Ten kilometres long but for the short ones, north of every other road: those reach 36.05 degrees north.
  parts: [[[-92 + index * 0.05, 36.2], [-92 + index * 0.05, 36.2 + north]]],
}));

describe('the roads build and the route numbers', { concurrency: 4 }, () => {
  let sandbox;
  let built;
  before(async () => {
    sandbox = roadsSandbox(roadsZip([...manyRoads(), ...oddRoads()]));
    built = await sandbox.build();
  });
  after(() => sandbox.remove());

  test('writes a number for every route, which the page reads back on its road', () => {
    assert.equal(built.status, 0, built.stderr);
    const text = sandbox.output();
    const { ok, labels, byClass } = Core.readRoads(deserializeRoads(text), { code: 'AR' });
    assert.equal(ok, true);
    // A fifth of the roads are interstates, a fifth U.S. highways and a fifth state highways,
    // each far from the next of its route and far too short for more than one number.
    assert.equal(labels.length, 3 * (ROAD_COUNT / 5));
    assert.deepEqual([1, 2, 3].map((classId) => labels.filter((label) => label.classId === classId).length), [660, 660, 660]);
    // Only numbers that Arkansas lists, and all of them.
    const numbersOf = (classId) => [...new Set(labels.filter((label) => label.classId === classId).map(({ number }) => number))].sort((a, b) => a - b);
    assert.deepEqual([numbersOf(1), numbersOf(2)], [ROADS.labels.listed.AR.interstates, ROADS.labels.listed.AR.usHighways]);
    // All interstate numbers come first, then all U.S. ones, then the state ones.
    assert.deepEqual(labels.map(({ classId }) => classId), [...Array(660).fill(1), ...Array(660).fill(2), ...Array(660).fill(3)]);
    // Each kind begins with one number of every route, in the order of the routes.
    assert.deepEqual(labels.slice(0, 10).map(({ number }) => number), ROADS.labels.listed.AR.interstates);
    assert.deepEqual(labels.slice(660, 680).map(({ number }) => number), ROADS.labels.listed.AR.usHighways);
    // Each number sits on a point or a stretch of a road of its class: here, within its box.
    const boxes = new Map([1, 2, 3].map((classId) => [classId, byClass.get(classId).map((line) => [Math.min(...line.map(([lat]) => lat)), Math.max(...line.map(([lat]) => lat)), line[0][1], line.at(-1)[1]])]));
    for (const { classId, position: [lat, lon] } of labels) {
      assert.ok(boxes.get(classId).some(([south, north, west, east]) => lat >= south && lat <= north && lon >= west && lon <= east), `${classId}: ${lat}, ${lon}`);
    }
    assert.ok(/\n\],"labels":\[\[1,30,3[3-6]\.[0-9]+,-9[0-9]\.[0-9]+\],/.test(text), 'the numbers follow the list of roads, on the line that closes it');
  });

  test('reports the numbers of each class, and the names that give none, safely', () => {
    assert.match(built.stdout, /\n {2}route numbers: class 1: 660 on 10 routes; class 2: 660 on 20 routes; class 3: 660 on 660 routes\n/);
    assert.match(built.stdout, /\n {2}places left out because the line there is drawn as a more important road: class 1: 0; class 2: 0; class 3: 0\n/);
    assert.match(built.stdout, /\n {2}places left out as too close to a number of the same route: class 1: 0; class 2: 0; class 3: 0\n/);
    assert.match(built.stdout, /\n {2}routes left out because their number is not on the list of this state: class 1: I-181 \(10\.0 km\); class 2: US 217 \(10\.0 km\); class 3: none\n/);
    assert.match(built.stdout, /\n {2}routes left out as shorter than 1000 metres in all: class 1: none; class 2: none; class 3: Hwy 5000 \(0\.6 km\)\n/);
    assert.match(built.stdout, /\n {2}pieces of a route passed over as shorter than 1000 metres and apart from the rest of it: class 1: 1; class 2: 1; class 3: 1\n/);
    // Those of interstates and U.S. highways are listed one by one, with a place to look at.
    assert.match(built.stdout, /\n {2}those of class 1: I-40 \(891 m at 36\.2, -91\.55\)\n {2}those of class 2: US 67 \(891 m at 36\.2, -91\.5\)\n {2}routes that are listed/);
    assert.match(built.stdout, /\n {2}routes that are listed and long enough and still have no number, for want of a line of their own or of a long piece: class 1: none; class 2: none; class 3: none\n/);
    assert.match(built.stdout, /\n {2}source records of these classes whose name gives no number: class 1: 1, 10 km; class 2: 3, 30 km; class 3: 2, 20 km\n/);
    assert.match(built.stdout, /\n {2}the longest of them in class 1: "I- 35 E" \(1 records, 10 km\)\n/);
    // Of the same length, so in the order of their names; control characters are replaced.
    assert.match(built.stdout, /\n {2}the longest of them in class 2: "<\/script><script>alert\(1\)<\/script>" \(1 records, 10 km\), "US Hwy 67\?\[2J\?\?US Hwy 68" \(1 records, 10 km\), "US Hwy 71 Bus" \(1 records, 10 km\)\n/);
    assert.match(built.stdout, /\n {2}the longest of them in class 3: "State Hwy A" \(1 records, 10 km\), "State Loop 1" \(1 records, 10 km\)\n/);
    assert.match(built.stdout, new RegExp(`\\n {2}work to place, order and check the numbers: [0-9]+ steps; the limit is ${ROADS.labels.maxWorkSteps}\\n`));
    assert.ok(!built.stdout.includes(ESCAPE) && !built.stdout.includes('\r'), 'no control character reaches the terminal');
  });

  test('puts nothing of a name into the file, and no number on a road whose name gives none, whose route is not listed or whose route is too short', () => {
    const text = sandbox.output();
    assert.doesNotMatch(text, /script|Hwy|Loop|I- /);
    const { labels, byClass } = Core.readRoads(deserializeRoads(text), { code: 'AR' });
    // The twelve odd roads are drawn, and none has a number: no number lies that far north.
    assert.equal(byClass.get(1).length + byClass.get(2).length + byClass.get(3).length, 3 * (ROAD_COUNT / 5) + ODD_ROADS.length);
    assert.deepEqual(labels.filter(({ position: [lat] }) => lat > 36.1), []);
    assert.deepEqual(labels.filter(({ text }) => ['I-181', 'US 217', 'Hwy 5000'].includes(text)), []);
  });

  test('gives the same bytes again from its own copy of the archive', async () => {
    const first = sandbox.output();
    const again = await sandbox.build({ fromFolder: false });
    assert.equal(again.status, 0, again.stderr);
    assert.equal(sandbox.output(), first);
    assert.equal(again.stdout, built.stdout);
  });

  test('writes no file when the archive has suspiciously few route numbers', async () => {
    // The same roads, but only one in fifteen is named after a route.
    const few = roadsSandbox(roadsZip(manyRoads((index, type) => (index % 15 < 3 ? undefined : `${type} road ${index}`))));
    try {
      const { status, stdout, stderr } = await few.build();
      assert.equal(status, 1);
      assert.match(stdout, /route numbers: class 1: 220 on 10 routes; class 2: 220 on 20 routes; class 3: 220 on 220 routes\n/);
      assert.equal(stderr, `\nNot published, the existing files are unchanged:\nArkansas:\n- Only 660 route numbers; at least ${ROADS.minimums.AR.labels} are expected\n`);
      assert.equal(few.output(), null);
    } finally {
      few.remove();
    }
  });

  test('goes by the lists of the state it builds, not by those of another', async () => {
    // Twenty interstates and twenty U.S. highways in Louisiana, named after the routes that
    // Arkansas lists, each ten kilometres long and far from the next. Louisiana lists two of
    // those interstates, 49 and 55, and nine of those U.S. highways.
    const { interstates, usHighways } = ROADS.labels.listed.AR;
    const roads = Array.from({ length: 40 }, (_, index) => ({
      type: index % 2 === 0 ? 'I' : 'U', kind: index % 2 === 0 ? 'S1100' : 'S1200',
      parts: [[[-93.5 + (index % 8) * 0.2, 30.5 + Math.floor(index / 8) * 0.3], [-93.5 + (index % 8) * 0.2, 30.59 + Math.floor(index / 8) * 0.3]]],
    }));
    const louisiana = roadsSandbox(roadsZip(roads, { base: 'tl_2025_22_prisecroads' }), 'LA');
    try {
      const { status, stdout, stderr } = await louisiana.build();
      // Far too few roads for Louisiana, so nothing is written; the report is made all the same.
      assert.equal(status, 1);
      assert.match(stderr, /^\nNot published, the existing files are unchanged:\nLouisiana:\n- Only 40 lines and 80 points; at least /);
      const shared = (list, own) => list.filter((number) => own.includes(number));
      assert.deepEqual([shared(interstates, ROADS.labels.listed.LA.interstates), shared(usHighways, ROADS.labels.listed.LA.usHighways)], [[49, 55], [61, 63, 65, 71, 79, 165, 167, 371, 425]]);
      assert.match(stdout, /\n {2}route numbers: class 1: 4 on 2 routes; class 2: 9 on 9 routes; class 3: 0 on 0 routes\n/);
      assert.match(stdout, /\n {2}routes left out because their number is not on the list of this state: class 1: I-30 \(20\.0 km\), I-40 \(20\.0 km\), I-430 \(20\.0 km\), I-440 \(20\.0 km\), I-530 \(20\.0 km\), I-540 \(20\.0 km\), I-555 \(20\.0 km\), I-630 \(20\.0 km\); class 2: US 49 \(10\.0 km\), US 59 \(10\.0 km\), US 62 \(10\.0 km\), US 64 \(10\.0 km\), US 67 \(10\.0 km\), US 70 \(10\.0 km\), US 82 \(10\.0 km\), US 270 \(10\.0 km\), US 271 \(10\.0 km\), US 278 \(10\.0 km\), US 412 \(10\.0 km\); class 3: none\n/);
      assert.equal(louisiana.output(), null);
    } finally {
      louisiana.remove();
    }
  });

  test('stops on an archive whose route numbers would take hours to place, and keeps no copy of it', async () => {
    // One route in 8,100 pieces of 1,200 metres, each some ten kilometres from the next: every piece
    // gets a number, and each is measured against all before it, 32.8 million times in all.
    const pieces = Array.from({ length: 8_100 }, (_, index) => {
      const [lon, lat] = [-100 + (index % 90) * 0.1, 30 + Math.floor(index / 90) * 0.1];
      return { type: 'I', kind: 'S1100', name: 'I- 40', parts: [[[lon, lat], [lon, lat + 0.011]]] };
    });
    const slow = roadsSandbox(roadsZip([...manyRoads(), ...pieces]));
    try {
      const { status, stderr } = await slow.build();
      assert.equal(status, 1);
      assert.match(stderr, /^Build stopped, the existing files are unchanged: The route numbers of tl_2025_05_prisecroads\.zip would take more than 30000000 steps of work, which no real roads come near\n/);
      assert.equal(slow.output(), null);
      assert.equal(slow.keptArchive(), false);
    } finally {
      slow.remove();
    }
  });
});
