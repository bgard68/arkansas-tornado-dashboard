// Turns the roads of a source, where one stretch of pavement is listed once per route name,
// into lines that cover each stretch once. Pure: points in, lines out, in a fixed order.
//
// A point is [lat, lon] in whole ten-thousandths of a degree. Two roads share a stretch when
// they share both of its end points after rounding, which holds for a source drawn from one
// set of edges.
import { COORDINATE_DECIMALS, ROADS } from './config.mjs';
import { workLimit } from './work-limit.mjs';

const UNITS_PER_DEGREE = 10 ** COORDINATE_DECIMALS;
/** Added to a latitude and to a longitude so that neither is below zero. */
const LAT_OFFSET = 90 * UNITS_PER_DEGREE;
const LON_OFFSET = 180 * UNITS_PER_DEGREE;
const LON_SPAN = 2 * LON_OFFSET + 1;

/** One number per point, in the order south to north, then west to east. */
const keyOf = ([lat, lon]) => (lat + LAT_OFFSET) * LON_SPAN + lon + LON_OFFSET;
const pointOf = (key) => [Math.floor(key / LON_SPAN) - LAT_OFFSET, (key % LON_SPAN) - LON_OFFSET];

const otherEnd = (stretch, node) => (stretch.a === node ? stretch.b : stretch.a);

/**
 * Every stretch between two neighbouring points, once, with the most important class of the
 * roads that run over it. Returns a Map from a point's key to the stretches that end there.
 */
function collectStretches(roads, classIds, work) {
  const atNode = new Map();
  const endsAt = (node) => atNode.get(node) ?? atNode.set(node, []).get(node);
  // The most important class goes first, so whoever lists a stretch first keeps it.
  for (const classId of classIds) {
    for (const road of roads) {
      if (road.classId !== classId) continue;
      const keys = road.points.map(keyOf);
      for (let index = 1; index < keys.length; index += 1) {
        const [a, b] = [keys[index - 1], keys[index]];
        if (a === b) continue;
        // Every stretch already at the point is looked at. A real point has a few; a source
        // that ran thousands of roads into one point would cost their number squared.
        const known = endsAt(a);
        work.spend(known.length);
        if (known.some((stretch) => otherEnd(stretch, a) === b)) continue;
        const stretch = { a, b, classId, walked: false };
        endsAt(a).push(stretch);
        endsAt(b).push(stretch);
      }
    }
  }
  return atNode;
}

/**
 * Follows stretches of one class from `start` until the road forks, ends or closes on itself.
 * Returns the keys passed and where among them another class touches: those must stay in
 * place. `isRing` says that the walk came round to a start that is no fork or loose end.
 */
function walk(atNode, start, first, work) {
  const keys = [start];
  const fixed = atNode.get(start).length > 2 ? [0] : [];
  let [node, stretch] = [start, first];
  for (;;) {
    stretch.walked = true;
    node = otherEnd(stretch, node);
    keys.push(node);
    const all = atNode.get(node);
    // Counted for the same reason as in collectStretches: many walks can end at one crowded point.
    work.spend(all.length);
    const same = all.filter(({ classId }) => classId === first.classId);
    if (same.length !== 2) return { keys, fixed, isRing: false };
    stretch = same[0] === stretch ? same[1] : same[0];
    if (stretch.walked) return { keys, fixed, isRing: true };
    if (all.length > 2) fixed.push(keys.length - 1);
  }
}

/** A ring turned so that it starts and ends at its lowest key. */
function fromLowest({ keys, fixed }) {
  const open = keys.slice(0, -1);
  const lowest = open.reduce((best, key, index) => (key < open[best] ? index : best), 0);
  const turned = (index) => (index - lowest + open.length) % open.length;
  return {
    keys: [...open.slice(lowest), ...open.slice(0, lowest), open[lowest]],
    fixed: fixed.map(turned).sort((a, b) => a - b),
  };
}

/** The same line whichever end or, for a ring, whichever point the walk happened to start from. */
function inFixedOrder(walked) {
  const { keys, fixed } = walked.isRing ? fromLowest(walked) : walked;
  const last = keys.length - 1;
  const [forward, backward] = keys[0] === keys[last] ? [keys[1], keys[last - 1]] : [keys[0], keys[last]];
  const ordered = forward <= backward
    ? { keys, fixed }
    : { keys: keys.toReversed(), fixed: fixed.map((index) => last - index).reverse() };
  // The two ends always stay in place, so only the points between them need to be listed.
  return { keys: ordered.keys, fixed: ordered.fixed.filter((index) => index > 0 && index < last) };
}

function compareLines(a, b) {
  if (a.classId !== b.classId) return a.classId - b.classId;
  for (let index = 0; index < Math.min(a.keys.length, b.keys.length); index += 1) {
    if (a.keys[index] !== b.keys[index]) return a.keys[index] - b.keys[index];
  }
  return a.keys.length - b.keys.length;
}

/**
 * Lines that cover every stretch of the given roads exactly once. A stretch that several
 * roads share goes to the most important class among them; stretches of one class that meet
 * end to end, with no third of that class there, become one line. The result does not depend
 * on the order of `roads`.
 * @param {{classId: number, points: number[][]}[]} roads
 * @param {number[]} classIds most important first
 * @param {{spend: (count: number) => void}} [work] stops roads that would take too long to join
 * @returns {{classId: number, points: number[][], fixed: number[]}[]} `fixed` lists the places
 *   in `points` where a road of another class meets the line
 */
export function joinRoads(roads, classIds, work = workLimit(ROADS.maxWorkSteps, 'These roads')) {
  const atNode = collectStretches(roads, classIds, work);
  const lines = [];
  const walkFrom = (node, stretch) => lines.push({ classId: stretch.classId, ...inFixedOrder(walk(atNode, node, stretch, work)) });
  // First from every fork and loose end, which leaves only rings that no other road of
  // their class touches.
  for (const [node, stretches] of atNode) {
    for (const classId of classIds) {
      const same = stretches.filter((stretch) => stretch.classId === classId);
      if (same.length === 2) continue;
      for (const stretch of same) if (!stretch.walked) walkFrom(node, stretch);
    }
  }
  for (const [node, stretches] of atNode) {
    for (const stretch of stretches) if (!stretch.walked) walkFrom(node, stretch);
  }
  return lines.sort(compareLines).map(({ classId, keys, fixed }) => ({ classId, points: keys.map(pointOf), fixed }));
}
