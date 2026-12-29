// Where the route numbers go and in which order the file lists them: about evenly along each
// route, on the drawn line of its class, never two side by side, the same on every run.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROADS } from '../../scripts/lib/config.mjs';
import { SURE_WITHIN_METRES } from '../../scripts/lib/near-lines.mjs';
import { METRES_PER_UNIT } from '../../scripts/lib/road-measure.mjs';
import { buildRoadLines } from '../../scripts/lib/roads.mjs';
import { inMapOrder, placeRouteLabels } from '../../scripts/lib/route-labels.mjs';
import { listedRoutes, NUMBERED_CLASS_IDS } from '../../scripts/lib/route-number.mjs';
import { STATE_CODES } from '../../scripts/lib/states.mjs';
import { workLimit } from '../../scripts/lib/work-limit.mjs';

/** Ten-thousandths of a degree of latitude to a kilometre. */
const KM = 1_000 / METRES_PER_UNIT;
const SOUTH = 340_000;
const WEST = -923_000;
/** Ten-thousandths of a degree of longitude to a kilometre, at 34 degrees north. */
const KM_EAST = KM / Math.cos((34 * Math.PI) / 180);

/** A point `north` and `east` kilometres from 34 N 92.3 W. */
const at = (north, east = 0) => [SOUTH + Math.round(north * KM), WEST + Math.round(east * KM_EAST)];
/** A road straight north from one kilometre mark to another, with a point at every kilometre. */
function northRoad(from, to, east = 0) {
  const points = [];
  for (let km = from; km < to; km += 1) points.push(at(km, east));
  return [...points, at(to, east)];
}
const route = (classId, number, ...lines) => lines.map((points) => ({ classId, number, points }));
/** The lines as they are drawn when nothing is thinned or shared: the roads themselves. */
const asDrawn = (numbered) => numbered.map(({ classId, points }) => ({ classId, points }));
/** Every route may carry its number, unless a test lists the routes of a state. */
const everyRoute = () => true;
const place = (numbered, drawn = asDrawn(numbered), ...rest) => placeRouteLabels(numbered, drawn, everyRoute, ...rest);
/** What is counted for a class when nothing is left out. */
const NOTHING_LEFT_OUT = { offRoad: 0, tooClose: 0, unlisted: [], tooShort: [], stubs: [], without: [] };
/** Short pieces that were passed over, with their length to ten metres: see toMetre. */
const stubsOf = (counts, classId) => counts.get(classId).stubs.map(([number, metres, lat, lon]) => [number, Math.round(metres / 10) * 10, lat, lon]);
/** A point in degrees, as a passed-over piece is reported. */
const degrees = ([lat, lon]) => [lat / 1e4, lon / 1e4];
/**
 * Routes that got no number, with the length of their lines to ten metres: a point here is
 * a whole ten-thousandth of a degree, so a kilometre mark is up to six metres off.
 */
const toMetre = (routes) => routes.map(([number, metres]) => [number, Math.round(metres / 10) * 10]);

/** How many kilometres north of 34 N a number lies, to a tenth. */
const kmNorth = ([, , lat]) => Math.round(((lat * 1e4 - SOUTH) / KM) * 10) / 10;
const kmApart = (a, b) => Math.hypot((a[2] - b[2]) * 1e4 / KM, (a[3] - b[3]) * 1e4 / KM_EAST);
const northOf = (labels, classId, number) => labels.filter((label) => label[0] === classId && label[1] === number).map(kmNorth).sort((a, b) => a - b);

/** The same numbers on every run, so a failure can be repeated. */
function numbersFrom(seed) {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

// --- Placing ---

test('a route gets a number for about every ten kilometres, each in the middle of its stretch', () => {
  const { labels, counts } = place(route(1, 40, northRoad(0, 40)));
  assert.deepEqual(northOf(labels, 1, 40), [5, 15, 25, 35]);
  assert.deepEqual(counts.get(1), { ...NOTHING_LEFT_OUT, routes: 1, labels: 4 });
  // Each is [class, number, latitude, longitude] in degrees with at most four decimals.
  for (const label of labels) {
    assert.deepEqual(label.slice(0, 2), [1, 40]);
    assert.equal(label[3], -92.3);
    assert.ok(label.slice(2).every((degrees) => Number(degrees.toFixed(4)) === degrees), String(label));
  }
});

test('the number of a route follows its length, and a route shorter than the spacing still gets one', () => {
  assert.deepEqual(northOf(place(route(1, 630, northRoad(0, 3))).labels, 1, 630), [1.5]);
  assert.deepEqual(northOf(place(route(1, 630, [at(0), at(1.2)])).labels, 1, 630), [0.6]);
  assert.deepEqual(northOf(place(route(2, 67, northRoad(0, 14))).labels, 2, 67), [7]);
  assert.deepEqual(northOf(place(route(2, 67, northRoad(0, 16))).labels, 2, 67), [4, 12]);
  assert.deepEqual(northOf(place(route(2, 67, northRoad(0, 26))).labels, 2, 67), [4.3, 13, 21.7]);
});

test('a route whose lines are under a kilometre in all gets no number, and is counted', () => {
  assert.equal(ROADS.labels.shortestMetres, 1_000);
  // 990 metres, and 1,010: the lines are measured, not the count of their points.
  for (const classId of NUMBERED_CLASS_IDS) {
    const short = place(route(classId, 62, [at(0), at(0.5), at(0.99)]));
    assert.deepEqual(short.labels, []);
    assert.deepEqual({ ...short.counts.get(classId), tooShort: toMetre(short.counts.get(classId).tooShort) }, { ...NOTHING_LEFT_OUT, routes: 0, labels: 0, tooShort: [[62, 990]] });
    assert.deepEqual(northOf(place(route(classId, 62, [at(0), at(0.5), at(1.01)])).labels, classId, 62), [0.5]);
  }
  // A short route beside a long one of another number is still short.
  const beside = place([...route(3, 7, northRoad(0, 30)), ...route(3, 62, [at(0, 1), at(0.4, 1)])]);
  assert.deepEqual(northOf(beside.labels, 3, 62), []);
  assert.deepEqual(toMetre(beside.counts.get(3).tooShort), [[62, 400]]);
  assert.equal(beside.counts.get(3).routes, 1);
});

test('a piece of a route under a kilometre long and apart from the rest of it gets no number, however long the route', () => {
  // Forty kilometres of Interstate 35, and 900 metres under its name sixty kilometres on:
  // far from every number of the route, so only this rule keeps a number off it.
  for (const classId of NUMBERED_CLASS_IDS) {
    const { labels, counts } = place(route(classId, 35, northRoad(0, 40), [at(100), at(100.9)]));
    assert.ok(northOf(labels, classId, 35).every((km) => km < 40), String(northOf(labels, classId, 35)));
    assert.equal(counts.get(classId).routes, 1);
    assert.deepEqual(stubsOf(counts, classId), [[35, 900, ...degrees(at(100))]]);
    assert.deepEqual([counts.get(classId).tooClose, counts.get(classId).offRoad, counts.get(classId).without], [0, 0, []]);
  }
  // A kilometre and a little more is a piece that gets its number.
  assert.deepEqual(northOf(place(route(1, 35, northRoad(0, 40), [at(100), at(101.2)])).labels, 1, 35), [5, 15, 25, 35, 100.6]);
  // Right beside the long piece and not joined to it, the short one is passed over all the
  // same, and counted as a short piece, not as a place too close to another number.
  const beside = place(route(1, 35, northRoad(0, 40), [at(20, 0.03), at(20.9, 0.03)]));
  assert.deepEqual(northOf(beside.labels, 1, 35), [5, 15, 25, 35]);
  assert.deepEqual([beside.counts.get(1).stubs.length, beside.counts.get(1).tooClose], [1, 0]);
  // Two short pieces apart from each other are two pieces, however near: the two sides of a
  // divided road of 600 metres, which the source does not join, get no number between them.
  const sides = place(route(3, 62, [at(0), at(0.6)], [at(0, 0.03), at(0.6, 0.03)]));
  assert.deepEqual(sides.labels, []);
  assert.deepEqual(stubsOf(sides.counts, 3).map(([number, metres]) => [number, metres]), [[62, 600], [62, 600]]);
  // The route is long enough in all, so it is counted as one that still has no number.
  assert.deepEqual([sides.counts.get(3).tooShort, toMetre(sides.counts.get(3).without)], [[], [[62, 1_200]]]);
});

test('short lines that are joined make one piece, as long as all of them together', () => {
  // Three lines of 500 metres that meet at one point, as where a route forks: a piece of
  // 1,500 metres, which gets a number.
  const fork = at(0.5);
  const forked = place(route(2, 67, [at(0), fork], [fork, at(1)], [fork, at(0.5, 0.5)]));
  assert.equal(forked.labels.length, 1);
  assert.deepEqual(forked.counts.get(2).stubs, []);
  // A short branch off a long line belongs to its piece: its place is left out as too close
  // to the number beside it, not passed over as a short piece.
  const branched = place(route(1, 40, northRoad(0, 20), northRoad(20, 40), [at(20), at(20, 0.4)]));
  assert.deepEqual(northOf(branched.labels, 1, 40), [5, 15, 25, 35]);
  assert.deepEqual([branched.counts.get(1).stubs, branched.counts.get(1).tooClose], [[], 1]);
  // Lines joined through others are one piece too: four of 300 metres, end to end at forks.
  const side = (km) => [at(km), at(km, 0.3)];
  const chain = place(route(3, 7, [at(0), at(0.3)], side(0.3), [at(0.3), at(0.6)], side(0.6), [at(0.6), at(0.9)], side(0.9), [at(0.9), at(1.2)]));
  assert.ok(chain.labels.length >= 1);
  assert.deepEqual(chain.counts.get(3).stubs, []);
});

test('a route that its state does not list gets no number, however plain its name, and is counted', () => {
  const numbered = [
    ...route(1, 40, northRoad(0, 40)), ...route(1, 181, northRoad(0, 40, 20)),
    ...route(2, 67, northRoad(0, 20, 40)), ...route(2, 217, northRoad(0, 20, 60)),
    ...route(3, 7, northRoad(0, 30, 80)),
  ];
  const listed = placeRouteLabels(numbered, asDrawn(numbered), listedRoutes({ interstates: [40], usHighways: [67] }));
  assert.deepEqual([...new Set(listed.labels.map(([classId, number]) => `${classId} ${number}`))], ['1 40', '2 67', '3 7']);
  assert.deepEqual(toMetre(listed.counts.get(1).unlisted), [[181, 40_000]]);
  assert.deepEqual(toMetre(listed.counts.get(2).unlisted), [[217, 20_000]]);
  assert.deepEqual([1, 2, 3].map((classId) => listed.counts.get(classId).routes), [1, 1, 1]);
  // A state with no lists: no interstate and no U.S. highway is written, and a state highway is.
  for (const lists of [undefined, {}, { interstates: [], usHighways: [] }]) {
    const none = placeRouteLabels(numbered, asDrawn(numbered), listedRoutes(lists));
    assert.deepEqual([...new Set(none.labels.map(([classId, number]) => `${classId} ${number}`))], ['3 7']);
    assert.deepEqual([1, 2].map((classId) => none.counts.get(classId).unlisted.map(([number]) => number)), [[40, 181], [67, 217]]);
    assert.deepEqual(none.counts.get(3).unlisted, []);
  }
  // Only a plain yes lets a number through: an answer that is merely not empty does not.
  for (const answer of [undefined, null, 0, 1, 'yes', {}]) {
    assert.deepEqual(placeRouteLabels(numbered, asDrawn(numbered), () => answer).labels, [], String(answer));
  }
  // A route that is not listed is left out before it is short, and counted once.
  const both = placeRouteLabels(route(2, 217, [at(0), at(0.8)]), [], listedRoutes({}));
  assert.deepEqual([toMetre(both.counts.get(2).unlisted), both.counts.get(2).tooShort], [[[217, 800]], []]);
});

test('a state highway has its numbers wider apart than an interstate or a U.S. highway', () => {
  assert.deepEqual([...ROADS.labels.spacing].map(([classId, { everyMetres }]) => [classId, everyMetres]), [[1, 10_000], [2, 10_000], [3, 15_000]]);
  assert.deepEqual(northOf(place(route(3, 7, northRoad(0, 60))).labels, 3, 7), [7.5, 22.5, 37.5, 52.5]);
  assert.deepEqual(northOf(place(route(2, 7, northRoad(0, 60))).labels, 2, 7), [5, 15, 25, 35, 45, 55]);
  // Two short pieces whose middles are eight kilometres apart: near enough to share a number
  // on a state highway, and not on an interstate.
  const pieces = (classId) => route(classId, 9, northRoad(0, 2), northRoad(8, 10));
  assert.deepEqual(northOf(place(pieces(1)).labels, 1, 9), [1, 9]);
  assert.deepEqual(northOf(place(pieces(3)).labels, 3, 9), [1]);
  assert.equal(place(pieces(3)).counts.get(3).tooClose, 1);
});

test('the two sides of a divided highway get one row of numbers between them, not two', () => {
  // The second side runs 27 metres to the east, and a short branch splits it at 13 kilometres,
  // so its stretches differ from those of the first side.
  const first = northRoad(0, 40);
  const [second, branch] = [northRoad(0, 40, 0.027), [at(13, 0.027), at(13, 0.3), at(13, 0.5)]];
  const numbered = route(1, 40, first, second, branch);
  const { labels, counts } = place(numbered);
  assert.deepEqual(northOf(labels, 1, 40), [5, 15, 25, 35]);
  assert.ok(labels.every((label) => label[3] === -92.3), 'all on the longer line, the first side');
  assert.equal(counts.get(1).tooClose, 5);
  // The same with the sides the other way round in the source.
  assert.deepEqual(place(route(1, 40, branch, second, first)).labels, labels);
  for (const a of labels) for (const b of labels) assert.ok(a === b || kmApart(a, b) >= 6);
});

test('a route in several pieces gets numbers on each, and a short piece beside a long one gets none', () => {
  // The short piece is a kilometre and a half long, so it is not passed over for its length.
  const { labels, counts } = place(route(2, 67, northRoad(50, 70), [at(20.2), at(21.7)], northRoad(0, 20)));
  assert.deepEqual(northOf(labels, 2, 67), [5, 15, 55, 65]);
  assert.deepEqual([counts.get(2).tooClose, counts.get(2).stubs], [1, []]);
  // Far enough from the long piece, the short one gets its own.
  assert.deepEqual(northOf(place(route(2, 67, northRoad(0, 20), [at(22), at(23.5)])).labels, 2, 67), [5, 15, 22.8]);
});

test('a route that closes on itself gets its numbers all the way round, none too close to another', () => {
  const ring = [...northRoad(0, 20), at(20, 10), ...northRoad(0, 20, 20).reverse(), at(0, 10), at(0)];
  const { labels } = place(route(1, 610, ring));
  assert.equal(labels.length, 8);
  for (const a of labels) for (const b of labels) assert.ok(a === b || kmApart(a, b) >= 6, `${a} and ${b}`);
});

test('a number sits on the drawn line of its class, not on the road as the source has it', () => {
  // The source road swings nine metres to the east at every other point; thinning draws it straight.
  const swinging = northRoad(0, 40).map(([lat, lon], index) => [lat, lon + (index % 2)]);
  const numbered = route(1, 40, swinging);
  const { drawn } = buildRoadLines(asDrawn(numbered));
  assert.deepEqual(drawn, [{ classId: 1, points: [at(0), at(40)] }]);
  const { labels } = place(numbered, drawn);
  assert.deepEqual(northOf(labels, 1, 40), [5, 15, 25, 35]);
  assert.deepEqual(labels.map((label) => label[3]), [-92.3, -92.3, -92.3, -92.3]);
});

test('where a route runs along a more important road it gets no number, because the line there is not its own', () => {
  // The interstate runs 30 kilometres. The U.S. highway shares all of it and goes on to 50;
  // one state highway shares all of that and goes on to 65, another lies wholly on the U.S. highway.
  const numbered = [
    ...route(1, 40, northRoad(0, 30)), ...route(2, 67, northRoad(0, 50)),
    ...route(3, 7, northRoad(0, 65)), ...route(3, 62, northRoad(30, 50)),
  ];
  const { drawn } = buildRoadLines(asDrawn(numbered));
  assert.deepEqual(drawn.map(({ classId, points }) => [classId, kmNorth([0, 0, points[0][0] / 1e4]), kmNorth([0, 0, points.at(-1)[0] / 1e4])]), [[1, 0, 30], [2, 30, 50], [3, 50, 65]]);
  const { labels, counts } = place(numbered, drawn);
  assert.deepEqual(northOf(labels, 1, 40), [5, 15, 25]);
  assert.deepEqual(northOf(labels, 2, 67), [35, 45]);
  assert.deepEqual(northOf(labels, 3, 7), [56.9]);
  assert.deepEqual(northOf(labels, 3, 62), []);
  assert.deepEqual(counts.get(2), { ...NOTHING_LEFT_OUT, routes: 1, labels: 2, offRoad: 3 });
  assert.deepEqual({ ...counts.get(3), without: toMetre(counts.get(3).without) }, { ...NOTHING_LEFT_OUT, routes: 1, labels: 1, offRoad: 4, without: [[62, 20_000]] });
});

test('two routes of one class on the same road each get their numbers there', () => {
  const road = northRoad(0, 30);
  const { labels } = place([...route(2, 67, road), ...route(2, 167, road)]);
  assert.deepEqual(northOf(labels, 2, 67), [5, 15, 25]);
  assert.deepEqual(northOf(labels, 2, 167), [5, 15, 25]);
});

test('a place with no drawn line of its class within reach is left out, not moved far', () => {
  const numbered = route(1, 40, northRoad(0, 40));
  // The drawn line runs 22 metres east of the route, and then 36: within reach, and out of it.
  const drawnAt = (east) => [{ classId: 1, points: [at(0, east), at(40, east)] }];
  assert.equal(ROADS.labels.snapMetres, 25);
  assert.equal(place(numbered, drawnAt(0.022)).labels.length, 4);
  const far = place(numbered, drawnAt(0.036));
  assert.deepEqual(far.labels, []);
  assert.deepEqual({ ...far.counts.get(1), without: toMetre(far.counts.get(1).without) }, { ...NOTHING_LEFT_OUT, routes: 0, labels: 0, offRoad: 4, without: [[40, 40_000]] });
  // A line of another class does not count, however near.
  assert.deepEqual(place(numbered, [{ classId: 2, points: [at(0), at(40)] }]).labels, []);
});

test('a road of a class that carries no number is refused, not given one', () => {
  assert.throws(() => place([{ classId: 4, number: 5, points: northRoad(0, 10) }]), { message: 'Roads of class 4 carry no route numbers' });
});

// --- The order ---

const runs = (labels) => labels.reduce((found, label) => {
  const last = found.at(-1);
  if (last && last[0] === label[0] && last[1] === label[1]) last[2] = [...last[2], kmNorth(label)].sort((a, b) => a - b);
  else found.push([label[0], label[1], [kmNorth(label)]]);
  return found;
}, []);

test('every interstate number comes before any U.S. one, and those before any state one; within a class the middle of every route comes first, then the middle of each half', () => {
  const numbered = [
    ...route(3, 10, northRoad(0, 45, 120)), ...route(3, 7, northRoad(0, 45, 100)),
    ...route(2, 67, northRoad(0, 30, 80)), ...route(2, 65, northRoad(0, 30, 60)),
    ...route(1, 40, northRoad(0, 70, 40)), ...route(1, 30, northRoad(0, 30, 20)), ...route(1, 440, northRoad(0, 10)),
  ];
  const { labels } = place(numbered);
  assert.deepEqual(runs(labels), [
    [1, 30, [15]], [1, 40, [35]], [1, 440, [5]],
    // Interstate 40 alone has a third round, which follows its second directly.
    [1, 30, [5, 25]], [1, 40, [5, 15, 25, 45, 55, 65]],
    [2, 65, [15]], [2, 67, [15]],
    [2, 65, [5, 25]], [2, 67, [5, 25]],
    [3, 7, [22.5]], [3, 10, [22.5]],
    [3, 7, [7.5, 37.5]], [3, 10, [7.5, 37.5]],
  ]);
  const along40 = labels.filter(([classId, number]) => classId === 1 && number === 40).map(kmNorth);
  assert.deepEqual([along40.slice(0, 1), along40.slice(1, 3).sort((a, b) => a - b), along40.slice(3).sort((a, b) => a - b)], [[35], [15, 55], [5, 25, 45, 65]]);
  assert.deepEqual(labels.map(([classId]) => classId), [...Array(11).fill(1), ...Array(6).fill(2), ...Array(6).fill(3)]);
});

test('any leading part of the list is spread evenly over a route', () => {
  const { labels } = place(route(1, 40, northRoad(0, 150)));
  assert.equal(labels.length, 15);
  const leading = (count) => labels.slice(0, count).map(kmNorth).sort((a, b) => a - b);
  assert.deepEqual(leading(1), [75]);
  assert.deepEqual(leading(3), [35, 75, 115]);
  assert.deepEqual(leading(7), [15, 35, 55, 75, 95, 115, 135]);
  assert.deepEqual(leading(15), [5, 15, 25, 35, 45, 55, 65, 75, 85, 95, 105, 115, 125, 135, 145]);
});

test('the places of a route are taken from one end to the other, however they are given', () => {
  // Seven places along a road that turns a corner, given out of order: the corner is the
  // middle, and the middle of each arm comes next.
  const along = [at(0), at(10), at(20), at(30), at(30, 10), at(30, 20), at(30, 30)];
  const work = workLimit(1_000, 'These route numbers');
  const labels = inMapOrder([{ classId: 2, number: 67, places: [4, 0, 6, 2, 5, 1, 3].map((index) => along[index]) }], work);
  const degrees = (...indexes) => indexes.map((index) => [2, 67, along[index][0] / 1e4, along[index][1] / 1e4]);
  assert.deepEqual(labels.slice(0, 1), degrees(3));
  assert.deepEqual(labels.slice(1, 3).sort(), degrees(1, 5).sort());
  assert.deepEqual(labels.slice(3).sort(), degrees(0, 2, 4, 6).sort());
  // Six places still to measure, then five, and so on down to one.
  assert.equal(work.steps(), 21);
  assert.deepEqual(inMapOrder([], work), []);
  // One place, or two, need no measuring; each route gives its first before any gives its second.
  const [one, two] = [{ classId: 1, number: 40, places: [along[0]] }, { classId: 3, number: 7, places: [along[6], along[3]] }];
  assert.deepEqual(inMapOrder([one, two], work), [[1, 40, along[0][0] / 1e4, along[0][1] / 1e4], [3, 7, along[3][0] / 1e4, along[3][1] / 1e4], [3, 7, along[6][0] / 1e4, along[6][1] / 1e4]]);
  assert.equal(work.steps(), 21);
  // A more important class gives all its numbers before the next gives its first, whatever
  // order the routes come in.
  const three = { classId: 1, number: 30, places: [along[1], along[2]] };
  assert.deepEqual(inMapOrder([two, three, one], work).map(([classId, number]) => [classId, number]), [[1, 30], [1, 40], [1, 30], [3, 7], [3, 7]]);
});

// --- The same on every run ---

test('the same roads in any order, and either way round, give the same numbers', () => {
  const random = numbersFrom(7);
  const numbered = [];
  for (let each = 0; each < 40; each += 1) {
    const classId = NUMBERED_CLASS_IDS[each % 3];
    const [from, east] = [Math.floor(random() * 80), Math.floor(random() * 6) * 15];
    // Roads of a few routes, many of them end to end or side by side.
    numbered.push(...route(classId, 1 + (each % 4), northRoad(from, from + 5 + Math.floor(random() * 40), east + (each % 2) * 0.03)));
  }
  const drawn = buildRoadLines(asDrawn(numbered)).drawn;
  const first = place(numbered, drawn);
  assert.ok(first.labels.length > 40, `${first.labels.length} numbers`);
  for (let round = 0; round < 5; round += 1) {
    const mixed = numbered.map((road) => ({ road, key: random() })).sort((a, b) => a.key - b.key)
      .map(({ road }) => (random() < 0.5 ? road : { ...road, points: road.points.toReversed() }));
    assert.deepEqual(place(mixed, drawn), first);
  }
  assert.equal(JSON.stringify(place(numbered, drawn).labels), JSON.stringify(first.labels));
});

// --- The work ---

test('placing counts its steps and stops at the limit', () => {
  const numbered = route(1, 40, northRoad(0, 40));
  assert.throws(() => place(numbered, asDrawn(numbered), workLimit(10, 'These route numbers')), { message: 'These route numbers would take more than 10 steps of work, which no real roads come near' });
  const work = workLimit(1_000_000, 'These route numbers');
  assert.equal(place(numbered, asDrawn(numbered), work).labels.length, 4);
  // Filing the 40 stretches of the drawn line under squares, 35 of them under two: 75.
  // Joining the route's one road: 118. Moving each of the 4 places onto the line, against
  // the 6 stretches filed around it: 24. Measuring each new number against those before it:
  // 0, 1, 2 and 3. Putting the 4 numbers in order from end to end: 3, 2 and 1. Finding
  // the pieces of the route: one for each end of its one line.
  assert.equal(work.steps(), 75 + 118 + 24 + 6 + 6 + 2);
});

test('a route in very many pieces costs the number of its numbers squared, and that is counted', () => {
  // Three hundred pieces of one route, each 1,200 metres long and seven kilometres from the
  // next: each gets a number, and each new place is measured against all before it, in
  // placing and again in ordering.
  const pieces = Array.from({ length: 300 }, (_, index) => [at((index % 20) * 7, Math.floor(index / 20) * 7), at((index % 20) * 7 + 1.2, Math.floor(index / 20) * 7)]);
  const numbered = route(1, 40, ...pieces);
  const work = workLimit(10_000_000, 'These route numbers');
  assert.equal(place(numbered, asDrawn(numbered), work).labels.length, 300);
  const pairs = (300 * 299) / 2;
  assert.ok(work.steps() >= 2 * pairs && work.steps() < 2 * pairs + 20_000, `${work.steps()} steps`);
  assert.throws(() => place(numbered, asDrawn(numbered), workLimit(pairs, 'These route numbers')), /would take more than 44850 steps of work/);
});

// --- The settings ---

/**
 * The steps that placing, ordering and checking each state's route numbers took, as the
 * build of the 2025 archives prints them ("work to place, order and check the numbers").
 */
const REAL_STEPS = { AR: 1_853_819, LA: 1_700_061, MS: 1_337_766, MO: 1_481_205, OK: 1_160_859, TN: 2_664_898, TX: 2_836_265 };

test('the settings for route numbers fit each other and the rest of the build', () => {
  const { spacing, snapMetres, onRoadMetres, maxWorkSteps } = ROADS.labels;
  assert.deepEqual([...spacing.keys()], NUMBERED_CLASS_IDS);
  for (const { everyMetres, apartMetres } of spacing.values()) {
    // More than half the spacing, or the second side of a divided highway could get numbers
    // of its own between those of the first; less than the spacing, or a route would lose every other one.
    assert.ok(apartMetres > everyMetres / 2 && apartMetres < everyMetres, `${apartMetres} of ${everyMetres}`);
    assert.ok(apartMetres >= 5_000);
  }
  // Rounding a position to four decimals moves it by up to eight metres.
  const rounding = Math.hypot(METRES_PER_UNIT / 2, METRES_PER_UNIT / 2);
  assert.ok(snapMetres >= ROADS.toleranceMetres + rounding && snapMetres <= 2 * ROADS.toleranceMetres);
  assert.ok(onRoadMetres >= snapMetres + rounding && onRoadMetres <= SURE_WITHIN_METRES);
  assert.deepEqual(Object.keys(REAL_STEPS), STATE_CODES);
  const most = Object.values(REAL_STEPS).reduce((a, b) => Math.max(a, b));
  assert.ok(maxWorkSteps > 10 * most && maxWorkSteps < 20 * most, `${maxWorkSteps / most} times`);
});
