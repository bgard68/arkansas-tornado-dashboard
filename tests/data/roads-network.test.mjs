// Joining and thinning the roads: each stretch of pavement once, in its most important class,
// and never moved farther than the stated tolerance.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROADS } from '../../scripts/lib/config.mjs';
import { simplifyLine } from '../../scripts/lib/line-simplify.mjs';
import { joinRoads } from '../../scripts/lib/road-network.mjs';
import { workLimit } from '../../scripts/lib/work-limit.mjs';

const CLASSES = [1, 2, 3, 4];
/** A point near Little Rock, `north` and `east` ten-thousandths of a degree from 34.7 N 92.3 W. */
const at = (north, east) => [347_000 + north, -923_000 + east];
const road = (classId, ...points) => ({ classId, points });
const join = (roads) => joinRoads(roads, CLASSES);
const shape = (lines) => lines.map(({ classId, points }) => [classId, points]);

/** The same numbers on every run, so a failure can be repeated. */
function numbersFrom(seed) {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

const stretchKey = (a, b) => [a.join(), b.join()].sort().join(' ');
/** Every step between two different neighbouring points, with the classes of the lines that take it. */
function stretchesOf(lines) {
  const found = new Map();
  for (const { classId, points } of lines) {
    for (let index = 1; index < points.length; index += 1) {
      const key = stretchKey(points[index - 1], points[index]);
      if (points[index - 1].join() !== points[index].join()) found.set(key, [...(found.get(key) ?? []), classId]);
    }
  }
  return found;
}

/** Roads along the lines of a grid, of mixed classes, many of them sharing stretches. */
function gridRoads(seed, count = 60) {
  const random = numbersFrom(seed);
  const pick = (size) => Math.floor(random() * size);
  return Array.from({ length: count }, () => {
    let [north, east] = [pick(8) * 10, pick(8) * 10];
    const points = [at(north, east)];
    for (let step = 0; step < 2 + pick(12); step += 1) {
      if (random() < 0.5) north = Math.max(0, Math.min(70, north + (random() < 0.5 ? 10 : -10)));
      else east = Math.max(0, Math.min(70, east + (random() < 0.5 ? 10 : -10)));
      points.push(at(north, east));
    }
    return road(1 + pick(4), ...points);
  });
}

test('a stretch that two routes share is kept once, as the more important of them', () => {
  const [a, b, c, d, x, y] = [at(0, 0), at(0, 10), at(0, 20), at(0, 30), at(10, 10), at(-10, 20)];
  const lines = join([road(2, x, b, c, y), road(1, a, b, c, d)]);
  assert.deepEqual(shape(lines), [[1, [a, b, c, d]], [2, [y, c]], [2, [b, x]]]);
  // The interstate keeps the two points where the U.S. highway leaves it.
  assert.deepEqual(lines.map(({ fixed }) => fixed), [[1, 2], [], []]);
});

test('the same line listed again, in either direction or under another name, adds nothing', () => {
  const [a, b, c] = [at(0, 0), at(5, 10), at(0, 20)];
  const once = join([road(3, a, b, c)]);
  assert.deepEqual(shape(once), [[3, [a, b, c]]]);
  assert.deepEqual(join([road(3, a, b, c), road(3, c, b, a), road(4, a, b, c), road(3, a, b, c)]), once);
  // What is left of each line runs from its more southern end.
  assert.deepEqual(shape(join([road(4, a, b, c), road(4, c, b, a), road(2, b, c)])), [[2, [c, b]], [4, [a, b]]]);
});

test('pieces of one class that meet end to end become one line', () => {
  const [a, b, c, d] = [at(0, 0), at(0, 10), at(0, 20), at(0, 30)];
  assert.deepEqual(shape(join([road(3, c, d), road(3, a, b), road(3, c, b)])), [[3, [a, b, c, d]]]);
  // Pieces of different classes stay apart, and so do three that meet in one place.
  assert.deepEqual(shape(join([road(3, a, b), road(4, b, c)])), [[3, [a, b]], [4, [b, c]]]);
  const fork = at(10, 10);
  assert.deepEqual(shape(join([road(3, a, b), road(3, b, c), road(3, b, fork)])), [[3, [a, b]], [3, [b, c]], [3, [b, fork]]]);
});

test('a point given twice in a row, or a road of one point, is no stretch', () => {
  const [a, b] = [at(0, 0), at(0, 10)];
  assert.deepEqual(shape(join([road(1, a, a, b, b, b), road(2, a, a), road(3, b)])), [[1, [a, b]]]);
  assert.deepEqual(join([]), []);
});

test('a ring starts at its lowest point whichever way it was listed', () => {
  const [a, b, c, d] = [at(0, 0), at(0, 10), at(10, 10), at(10, 0)];
  const ring = [[3, [a, b, c, d, a]]];
  assert.deepEqual(shape(join([road(3, a, b, c, d, a)])), ring);
  assert.deepEqual(shape(join([road(3, c, b, a, d, c)])), ring);
  assert.deepEqual(shape(join([road(3, c, d), road(3, d, a, b), road(3, c, b)])), ring);
  // A road of another class that touches the ring fixes the point where it does.
  const touched = join([road(3, c, b, a, d, c), road(4, c, at(20, 20))]);
  assert.deepEqual(shape(touched), [[3, [a, b, c, d, a]], [4, [c, at(20, 20)]]]);
  assert.deepEqual(touched[0].fixed, [2]);
  // A road of its own class there makes it a line from that point and back to it.
  assert.deepEqual(shape(join([road(3, a, b, c, d, a), road(3, c, at(20, 20))])), [[3, [c, b, a, d, c]], [3, [c, at(20, 20)]]]);
});

test('every stretch of the source is in exactly one line, with the most important class that used it', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const roads = gridRoads(seed);
    const expected = new Map([...stretchesOf(roads)].map(([key, classes]) => [key, Math.min(...classes)]));
    const found = stretchesOf(join(roads));
    assert.deepEqual([...found].filter(([, classes]) => classes.length !== 1), [], `seed ${seed}: a stretch is listed twice`);
    assert.deepEqual(new Map([...found].map(([key, [classId]]) => [key, classId])), expected, `seed ${seed}`);
  }
});

test('the result does not depend on the order or the direction of the source roads', () => {
  for (const seed of [1, 2, 3]) {
    const roads = gridRoads(seed);
    const random = numbersFrom(seed + 100);
    const mixed = roads.map((entry) => (random() < 0.5 ? entry : road(entry.classId, ...entry.points.toReversed())))
      .map((entry) => [random(), entry]).sort(([a], [b]) => a - b).map(([, entry]) => entry);
    assert.notDeepEqual(mixed, roads);
    assert.deepEqual(join(mixed), join(roads), `seed ${seed}`);
  }
});

test('lines are listed by class, then from south to north', () => {
  const lines = join(gridRoads(7));
  const order = lines.map(({ classId, points }) => [classId, points[0][0], points[0][1]]);
  assert.deepEqual(order, order.toSorted((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]));
  assert.ok(lines.every(({ points, fixed }) => fixed.every((index) => index > 0 && index < points.length - 1)));
});

// --- Thinning ---

const METRES_PER_DEGREE = 111_320;
/** Metres from a point to a line, measured afresh at the point's own latitude. */
function metresFromLine([lat, lon], line) {
  const eastScale = Math.cos((lat / 1e4) * (Math.PI / 180));
  const metres = ([pointLat, pointLon]) => [((pointLon - lon) / 1e4) * METRES_PER_DEGREE * eastScale, ((pointLat - lat) / 1e4) * METRES_PER_DEGREE];
  let nearest = Infinity;
  for (let index = 1; index < line.length; index += 1) {
    const [[ax, ay], [bx, by]] = [metres(line[index - 1]), metres(line[index])];
    const [dx, dy] = [bx - ax, by - ay];
    const along = dx === 0 && dy === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
    nearest = Math.min(nearest, Math.hypot(ax + along * dx, ay + along * dy));
  }
  return nearest;
}

/** A road that wanders: `count` points from `start`, each a short step in a slowly turning direction. */
function wanderingLine(seed, start, count = 400) {
  const random = numbersFrom(seed);
  let [lat, lon] = start;
  let heading = random() * 2 * Math.PI;
  return Array.from({ length: count }, () => {
    heading += (random() - 0.5) * 0.9;
    const step = 1 + random() * 12;
    [lat, lon] = [Math.round(lat + Math.sin(heading) * step), Math.round(lon + Math.cos(heading) * step)];
    return [lat, lon];
  });
}

test('points on a straight line between their neighbours are left out, the ends never', () => {
  const line = [at(0, 0), at(0, 10), at(0, 20), at(0, 30)];
  assert.deepEqual(simplifyLine(line, 15), { points: [at(0, 0), at(0, 30)], movedMetres: 0 });
  assert.deepEqual(simplifyLine(line, 0).points, [at(0, 0), at(0, 30)]);
  assert.deepEqual(simplifyLine([at(0, 0), at(0, 1)], 15).points, [at(0, 0), at(0, 1)]);
  // One step north is about 11 metres: inside a tolerance of 15, outside one of 10.
  const bent = [at(0, 0), at(1, 10), at(0, 20)];
  assert.deepEqual(simplifyLine(bent, 15).points, [at(0, 0), at(0, 20)]);
  assert.ok(Math.abs(simplifyLine(bent, 15).movedMetres - 11.132) < 0.001);
  assert.deepEqual(simplifyLine(bent, 10), { points: bent, movedMetres: 0 });
});

test('a point where another road meets the line stays where it is', () => {
  const line = [at(0, 0), at(0, 10), at(0, 20), at(0, 30), at(0, 40)];
  assert.deepEqual(simplifyLine(line, 15, [2]).points, [at(0, 0), at(0, 20), at(0, 40)]);
  assert.deepEqual(simplifyLine(line, 15, [1, 3]).points, [at(0, 0), at(0, 10), at(0, 30), at(0, 40)]);
});

test('thinning never moves a line farther than the tolerance', () => {
  const starts = [[258_835, -974_000], [347_465, -922_896], [406_100, -951_000], [365_000, -816_961]];
  for (const tolerance of [5, 15, 40, 100]) {
    for (const [seed, start] of starts.entries()) {
      const line = wanderingLine(seed + 1, start);
      const fixed = [50, 51, 200];
      const { points, movedMetres } = simplifyLine(line, tolerance, fixed);
      const label = `tolerance ${tolerance}, line ${seed + 1}`;
      const farthest = Math.max(...line.map((point) => metresFromLine(point, points)));
      assert.ok(farthest <= tolerance, `${label}: a point is ${farthest} m from the thinned line`);
      assert.ok(movedMetres <= tolerance && movedMetres >= farthest - 1e-6, `${label}: reported ${movedMetres} m, measured ${farthest} m`);
      // The thinned line is made of the line's own points, in their order, with its ends and fixed points.
      let from = 0;
      for (const point of points) {
        from = line.indexOf(point, from) + 1;
        assert.ok(from > 0, `${label}: a point was added or moved`);
      }
      for (const index of [0, ...fixed, line.length - 1]) assert.ok(points.includes(line[index]), `${label}: point ${index} is gone`);
      // So that keeping every point does not count as passing.
      assert.ok(points.length < line.length * 0.7, `${label}: ${points.length} of ${line.length} points are left`);
    }
  }
});

test('a tighter tolerance keeps more points', () => {
  const line = wanderingLine(9, [347_465, -922_896]);
  const kept = [100, 40, 15, 5, 0].map((tolerance) => simplifyLine(line, tolerance).points.length);
  assert.deepEqual(kept, kept.toSorted((a, b) => a - b));
  assert.ok(kept[0] >= 2 && kept.at(-1) <= line.length && kept[0] < kept.at(-1));
});

test('a loop smaller than the tolerance comes down to its one fixed point, a larger one does not', () => {
  const small = [at(0, 0), at(0, 1), at(1, 1), at(1, 0), at(0, 0)];
  assert.deepEqual(simplifyLine(small, 15).points, [at(0, 0), at(0, 0)]);
  const large = [at(0, 0), at(0, 10), at(10, 10), at(10, 0), at(0, 0)];
  assert.deepEqual(simplifyLine(large, 15).points, large);
});

// --- The limit on work ---
//
// Three shapes that cost the square of their size. Each is refused by the count of its
// steps, which is the same on every machine; no clock is read.

const SMALL_LIMIT = 20_000;
const CROWDED = at(0, 0);
/** Different points north of the crowded one, a hundred to a row. */
const beside = (index, north = 1) => at(north + Math.floor(index / 100), index % 100);

/** A zigzag that swings wider at every point, so that thinning splits one point off its end each time. */
const sawLine = (count) => Array.from({ length: count }, (_, index) => at(index % 2 === 0 ? index : -index, index));
/** One road that leaves a point and comes back to it, `spokes` times. */
const hubRoad = (spokes) => road(1, CROWDED, ...Array.from({ length: spokes }, (_, index) => [beside(index), CROWDED]).flat());
/** `spokes` roads of two stretches each that all end at one point, which the source lists last. */
const roadsIntoOnePoint = (spokes) => [
  ...Array.from({ length: spokes }, (_, index) => road(1, beside(index, 5_000), beside(index))),
  ...Array.from({ length: spokes }, (_, index) => road(1, beside(index), CROWDED)),
];

/** The steps `run` takes with no limit, and how many were counted when a small limit stopped it. */
function costOf(run) {
  const free = workLimit(Infinity, 'These roads');
  run(free);
  const limited = workLimit(SMALL_LIMIT, 'These roads');
  assert.throws(() => run(limited), { message: 'These roads would take more than 20000 steps of work, which no real roads come near' });
  return { free: free.steps(), stoppedAt: limited.steps() };
}

test('a line drawn to be slow to thin is refused by the count of its steps', () => {
  const line = sawLine(500);
  const { free, stoppedAt } = costOf((work) => simplifyLine(line, 15, [], work));
  // Every point is measured against a line that is one point shorter each time: 498 + 497 + ... + 1.
  assert.equal(free, (498 * 499) / 2);
  // Stopped before the loop that would pass the limit, not after the work was done.
  assert.ok(stoppedAt > SMALL_LIMIT && stoppedAt <= SMALL_LIMIT + line.length, `${stoppedAt} steps`);
  // A road of as many points that wanders like a real one takes a small part of that.
  const real = workLimit(Infinity, 'This line');
  simplifyLine(wanderingLine(3, [347_465, -922_896], 500), 15, [], real);
  assert.ok(real.steps() > 500 && real.steps() < free / 10, `${real.steps()} steps`);
});

test('a road that runs into one point again and again is refused by the count of its steps', () => {
  const spokes = 300;
  const { free, stoppedAt } = costOf((work) => joinRoads([hubRoad(spokes)], CLASSES, work));
  // Going out, each stretch is looked for among those already at the point: 0 + 1 + ... + 299.
  // Coming back it is found at once, and each of the 300 lines is then walked in one step.
  assert.equal(free, (299 * 300) / 2 + 300 + 300);
  assert.ok(stoppedAt > SMALL_LIMIT && stoppedAt <= SMALL_LIMIT + spokes, `${stoppedAt} steps`);
});

test('many roads that end at one point are refused by the count of their steps', () => {
  const spokes = 200;
  const { free, stoppedAt } = costOf((work) => joinRoads(roadsIntoOnePoint(spokes), CLASSES, work));
  // Each road is walked from its far end: 2 stretches at its middle point, then all 200 at the
  // crowded one. Before that, each second stretch is looked for among the 1 at its start.
  assert.equal(free, 200 * (2 + 200) + 200);
  assert.ok(stoppedAt > SMALL_LIMIT && stoppedAt <= SMALL_LIMIT + spokes, `${stoppedAt} steps`);
});

test('joining and thinning have the limit of the settings unless they are given another', () => {
  // 11,000 spokes, or a zigzag of 11,000 points, need 60.5 million steps. Counting that far
  // takes a fraction of a second when joining and about two seconds when thinning.
  assert.throws(() => joinRoads([hubRoad(11_000)], CLASSES), { message: `These roads would take more than ${ROADS.maxWorkSteps} steps of work, which no real roads come near` });
  assert.throws(() => simplifyLine(sawLine(11_000), 15), { message: `This line would take more than ${ROADS.maxWorkSteps} steps of work, which no real roads come near` });
  assert.equal(join([hubRoad(300)]).length, 300);
});

test('a point anywhere on the globe comes back from joining as it went in', () => {
  // The far corners, where a latitude or longitude is as far below zero as it can be.
  const corners = [[-900_000, -1_800_000], [-900_000, 1_800_000], [900_000, -1_800_000], [900_000, 1_800_000], [0, 0]];
  assert.deepEqual(shape(join([road(2, ...corners)])), [[2, corners]]);
});

test('work is counted across calls, and a limit that is not passed changes nothing', () => {
  const work = workLimit(10, 'These three');
  work.spend(4);
  work.spend(6);
  assert.equal(work.steps(), 10);
  assert.throws(() => work.spend(1), { message: 'These three would take more than 10 steps of work, which no real roads come near' });
  const roads = gridRoads(5);
  assert.deepEqual(joinRoads(roads, CLASSES, workLimit(Infinity, 'These roads')), join(roads));
});
