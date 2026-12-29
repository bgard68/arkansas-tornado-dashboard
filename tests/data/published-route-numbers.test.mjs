// Checks the route numbers in the roads files of assets/data/ themselves, one file per state.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import '../../assets/js/roads.js';
import { ROADS } from '../../scripts/lib/config.mjs';
import { ROAD_CLASS_IDS } from '../../scripts/lib/road-classes.mjs';
import { deserializeRoads, findRoadsProblems } from '../../scripts/lib/roads.mjs';
import { NUMBERED_CLASS_IDS } from '../../scripts/lib/route-number.mjs';
import { STATE_CODES, stateProfile } from '../../scripts/lib/states.mjs';

const Core = globalThis.TornadoCore;
const REPO = new URL('../../', import.meta.url);

/**
 * What each file holds, as the build of the 2025 Census files gave it: for interstates, U.S.
 * highways and state highways, how many numbers there are and on how many routes. A new
 * year's files will change these a little; a large change needs a look before they are updated.
 */
const EXPECTED = {
  AR: [[124, 10], [607, 20], [1_351, 359]],
  LA: [[150, 12], [398, 16], [1_794, 1_063]],
  MS: [[138, 9], [361, 13], [956, 273]],
  MO: [[228, 18], [560, 21], [913, 180]],
  OK: [[156, 7], [864, 26], [738, 129]],
  TN: [[202, 15], [513, 28], [1_046, 378]],
  TX: [[511, 18], [2_008, 37], [1_508, 245]],
};

/**
 * Numbers the Census files name plainly that were not found among each state's interstates
 * and U.S. highways, as [interstates, U.S. highways]. None of them may be in a file.
 */
const TURNED_DOWN = {
  AR: [[], [217]], LA: [[], [22]], MS: [[], []], MO: [[], [3, 25, 66, 79, 175]],
  OK: [[], [17, 58, 66, 94]], TN: [[181], [29]], TX: [[49], [66, 100, 114, 130]],
};
/**
 * Listed routes that have no number in the file all the same, as [interstates, U.S. highways]:
 * U.S. 166 is under a kilometre long in Missouri, and U.S. 23 runs all its way through
 * Tennessee along Interstate 26, where the line is drawn as the interstate.
 */
const LISTED_WITHOUT_A_NUMBER = { MO: [[], [166]], TN: [[], [23]] };

const KM_PER_DEGREE = 111.32;
/** Kilometres between two positions, east-west at the latitude halfway between them. */
function kmBetween([latA, lonA], [latB, lonB]) {
  const eastScale = Math.cos((((latA + latB) / 2) * Math.PI) / 180);
  return Math.hypot((lonB - lonA) * KM_PER_DEGREE * eastScale, (latB - latA) * KM_PER_DEGREE);
}

/**
 * Metres from a place to the nearest of the lines: every stretch of every line whose box
 * comes near the place is measured, with no help from the build's own way of looking.
 */
function metresToNearest([lat, lon], boxed) {
  const eastScale = Math.cos((lat * Math.PI) / 180);
  const km = ([pointLat, pointLon]) => [(pointLon - lon) * KM_PER_DEGREE * eastScale, (pointLat - lat) * KM_PER_DEGREE];
  let nearest = Infinity;
  for (const { line, south, north, west, east } of boxed) {
    if (lat < south || lat > north || lon < west || lon > east) continue;
    for (let index = 1; index < line.length; index += 1) {
      const [[ax, ay], [bx, by]] = [km(line[index - 1]), km(line[index])];
      const [dx, dy] = [bx - ax, by - ay];
      const along = dx === 0 && dy === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
      nearest = Math.min(nearest, Math.hypot(ax + along * dx, ay + along * dy));
    }
  }
  return nearest * 1_000;
}

/** Each line with its box, widened by a hundredth of a degree: about a kilometre. */
const withBoxes = (lines) => lines.map((line) => ({
  line,
  south: Math.min(...line.map(([lat]) => lat)) - 0.01, north: Math.max(...line.map(([lat]) => lat)) + 0.01,
  west: Math.min(...line.map(([, lon]) => lon)) - 0.01, east: Math.max(...line.map(([, lon]) => lon)) + 0.01,
}));

const files = new Map(STATE_CODES.map((code) => {
  const state = stateProfile(code);
  const text = readFileSync(new URL(Core.roadsPath(code), REPO), 'utf8');
  const data = deserializeRoads(text);
  return [code, { state, text, data, read: Core.readRoads(data, state) }];
}));
const numbersOf = (labels, classId) => [...new Set(labels.filter((label) => label.classId === classId).map(({ number }) => number))].sort((a, b) => a - b);

test('every state has route numbers expected of it, and they are written down for each', () => {
  assert.deepEqual(Object.keys(EXPECTED), STATE_CODES);
  assert.deepEqual(NUMBERED_CLASS_IDS, [1, 2, 3]);
});

for (const [code, { state, text, data, read }] of files) {
  const routeOf = ({ classId, number }) => `${classId} ${number}`;

  test(`${state.name}: the page reads the route numbers, as many of each class as expected`, () => {
    assert.equal(read.ok, true, read.problem);
    assert.equal(read.labels.length, data.labels.length);
    const counts = NUMBERED_CLASS_IDS.map((classId) => [read.labels.filter((label) => label.classId === classId).length, numbersOf(read.labels, classId).length]);
    assert.deepEqual(counts, EXPECTED[code]);
    assert.ok(counts.every(([labels, routes]) => labels > 0 && routes > 0));
    assert.ok(read.labels.length >= ROADS.minimums[code].labels, `${read.labels.length} numbers`);
    // Nine tenths of what there is, like the other minimums.
    assert.ok(ROADS.minimums[code].labels >= 0.88 * read.labels.length, `the minimum of ${ROADS.minimums[code].labels} is far below ${read.labels.length}`);
  });

  test(`${state.name}: every interstate and U.S. number is on the state's list, and none that was turned down is there`, () => {
    const { interstates, usHighways } = ROADS.labels.listed[code];
    const [withoutInterstate, withoutUs] = LISTED_WITHOUT_A_NUMBER[code] ?? [[], []];
    // Exactly the listed routes, less those the file has no place for.
    assert.deepEqual(numbersOf(read.labels, 1), interstates.filter((number) => !withoutInterstate.includes(number)));
    assert.deepEqual(numbersOf(read.labels, 2), usHighways.filter((number) => !withoutUs.includes(number)));
    const [noInterstate, noUs] = TURNED_DOWN[code];
    for (const number of noInterstate) assert.ok(!read.labels.some((label) => label.classId === 1 && label.number === number), `I-${number}`);
    for (const number of noUs) assert.ok(!read.labels.some((label) => label.classId === 2 && label.number === number), `US ${number}`);
    // Read from the text as well, in case the page's reader and this test share a mistake.
    for (const number of noInterstate) assert.ok(!text.includes(`[1,${number},`), `I-${number}`);
    for (const number of noUs) assert.ok(!text.includes(`[2,${number},`), `US ${number}`);
  });

  test(`${state.name}: the build's own checks find nothing wrong with the file as it is published`, () => {
    const byClass = new Map(ROAD_CLASS_IDS.map((id) => [id, { lines: read.byClass.get(id).length, points: read.byClass.get(id).reduce((sum, line) => sum + line.length, 0) }]));
    assert.deepEqual(findRoadsProblems({ text, counts: { byClass, labels: read.labels.length }, state, readRoads: Core.readRoads }), []);
  });

  test(`${state.name}: every route number lies on a road of its own class`, () => {
    const limit = ROADS.labels.onRoadMetres;
    for (const classId of NUMBERED_CLASS_IDS) {
      const boxed = withBoxes(read.byClass.get(classId));
      const off = read.labels.filter((label) => label.classId === classId)
        .map((label) => [label.text, label.position, metresToNearest(label.position, boxed)]).filter(([, , metres]) => !(metres <= limit));
      assert.deepEqual(off.slice(0, 3), [], `${off.length} numbers of class ${classId} lie more than ${limit} metres from its roads`);
    }
    assert.equal(limit, 50);
  });

  test(`${state.name}: a route number is a whole number at a position of four decimals, within the state's roads`, () => {
    const points = ROAD_CLASS_IDS.flatMap((id) => read.byClass.get(id)).flat();
    const [south, north] = [Math.min(...points.map(([lat]) => lat)), Math.max(...points.map(([lat]) => lat))];
    const [west, east] = [Math.min(...points.map(([, lon]) => lon)), Math.max(...points.map(([, lon]) => lon))];
    for (const [classId, number, lat, lon] of data.labels) {
      assert.ok(NUMBERED_CLASS_IDS.includes(classId) && Number.isInteger(number) && number >= 1 && number <= (classId === 3 ? 9_999 : 999), `${classId} ${number}`);
      assert.ok(Number(lat.toFixed(4)) === lat && Number(lon.toFixed(4)) === lon, `${lat}, ${lon}`);
      assert.ok(lat >= south && lat <= north && lon >= west && lon <= east, `${lat}, ${lon}`);
    }
    assert.match(text, /\n\],"labels":\[\[[0-9.,[\]-]+\]\]\n\};\n$/, 'the numbers are on the line that closes the list of roads');
  });

  test(`${state.name}: no two numbers of one route are close together`, () => {
    const byRoute = Map.groupBy(read.labels, routeOf);
    for (const labels of byRoute.values()) {
      const apartKm = ROADS.labels.spacing.get(labels[0].classId).apartMetres / 1_000;
      for (const [index, a] of labels.entries()) {
        for (const b of labels.slice(index + 1)) {
          // Measured here on a slightly different scale than in the build, so a metre is allowed.
          assert.ok(kmBetween(a.position, b.position) >= apartKm - 0.001, `${a.text}: ${a.position} and ${b.position}`);
        }
      }
    }
  });

  test(`${state.name}: all interstate numbers come first, then all U.S. ones, then the state ones; each kind starts with one number of every route, and no route is far behind`, () => {
    const classes = read.labels.map(({ classId }) => classId);
    assert.deepEqual(classes, classes.toSorted((a, b) => a - b));
    for (const classId of NUMBERED_CLASS_IDS) {
      const labels = read.labels.filter((label) => label.classId === classId);
      const routes = numbersOf(labels, classId);
      assert.deepEqual(labels.slice(0, routes.length).map(({ number }) => number), routes, 'the first numbers are one of each route, in the order of the routes');
      // Round by round: the first number of a route belongs to the first round, its next two
      // to the second, its next four to the third, and the rounds come one after the other.
      const seen = new Map();
      let round = 0;
      for (const label of labels) {
        const count = (seen.get(label.number) ?? 0) + 1;
        seen.set(label.number, count);
        const roundOf = Math.floor(Math.log2(count));
        assert.ok(roundOf >= round, `${label.text} comes after a later round began`);
        round = roundOf;
      }
    }
  });
}

test('Arkansas: the interstates and U.S. highways with a number are exactly those that run there', () => {
  const { labels } = files.get('AR').read;
  assert.deepEqual(numbersOf(labels, 1), [30, 40, 49, 55, 430, 440, 530, 540, 555, 630]);
  // Without 217: the Census names 800 metres of road "US Hwy 217", and Arkansas has no such route.
  assert.deepEqual(numbersOf(labels, 2), [49, 59, 61, 62, 63, 64, 65, 67, 70, 71, 79, 82, 165, 167, 270, 271, 278, 371, 412, 425]);
  assert.deepEqual(labels.slice(0, 10).map(({ text }) => text), ['I-30', 'I-40', 'I-49', 'I-55', 'I-430', 'I-440', 'I-530', 'I-540', 'I-555', 'I-630']);
  // The U.S. numbers start when all 124 interstate numbers have been listed, the state ones after 607 more.
  assert.deepEqual([123, 124, 125, 730, 731].map((index) => labels[index].text.replace(/[0-9]+$/, '')), ['I-', 'US ', 'US ', 'US ', 'Hwy ']);
  assert.deepEqual([labels[124].text, labels[125].text, labels[731].classId], ['US 49', 'US 59', 3]);
});

test('Texas: Interstate 35 has no number in Dallas, where the Census names 900 metres of Interstate 35E after it', () => {
  const { labels } = files.get('TX').read;
  // The only interstate number within two kilometres of the place is of Interstate 635,
  // which does cross Interstate 35E there.
  const near = labels.filter(({ classId, position }) => classId === 1 && kmBetween(position, [32.9075, -96.8969]) <= 2);
  assert.deepEqual(near.map(({ text }) => text), ['I-635']);
  // Interstate 35 itself ends at Hillsboro and at Denton: between them the road is 35E or 35W.
  const between = labels.filter(({ text, position: [lat] }) => text === 'I-35' && lat > 32.1 && lat < 33.1);
  assert.deepEqual(between, []);
  assert.ok(labels.filter(({ text }) => text === 'I-35').length > 50);
});

test('Tennessee: U.S. 58 has its one number at Cumberland Gap, in the north-east corner of the state', () => {
  const along = files.get('TN').read.labels.filter(({ text }) => text === 'US 58').map(({ position }) => position);
  assert.deepEqual(along, [[36.597, -83.6592]]);
});

test('Arkansas: well-known state highways have their numbers', () => {
  const state = numbersOf(files.get('AR').read.labels, 3);
  for (const number of [7, 10, 12, 16, 59, 112]) assert.ok(state.includes(number), `Highway ${number}`);
  // Arkansas numbers its highways up to 980, and none of them by a letter.
  assert.equal(state.at(-1), 980);
});

test('Arkansas: Interstate 40 has its numbers from Fort Smith to West Memphis, about ten kilometres apart', () => {
  const along = files.get('AR').read.labels.filter(({ text }) => text === 'I-40').map(({ position }) => position).sort((a, b) => a[1] - b[1]);
  assert.equal(along.length, 46);
  assert.ok(along[0][1] < -94.3 && along.at(-1)[1] > -90.3, `${along[0]} to ${along.at(-1)}`);
  const gaps = along.slice(1).map((position, index) => kmBetween(along[index], position));
  assert.ok(Math.min(...gaps) >= 6 && Math.max(...gaps) <= 15, `${Math.min(...gaps)} to ${Math.max(...gaps)} km`);
});

test('Louisiana: state routes numbered in the thousands have their numbers', () => {
  const state = numbersOf(files.get('LA').read.labels, 3);
  assert.ok(state.at(-1) > 3_000 && state.at(-1) <= 9_999, String(state.at(-1)));
  assert.ok(state.filter((number) => number >= 1_000).length > 100);
});
