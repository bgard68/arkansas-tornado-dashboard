// The roads files of the page, one per state: thinning the roads, packing each line into
// text, and the checks a file must pass before it is written. assets/js/roads.js reads them.
import { ROADS } from './config.mjs';
import { simplifyLine } from './line-simplify.mjs';
import { ROAD_CLASS_IDS } from './road-classes.mjs';
import { joinRoads } from './road-network.mjs';
import { readAssignment, toJson } from './serialize.mjs';
import { workLimit } from './work-limit.mjs';

const PREFIX = 'globalThis.TORNADO_ROADS = ';
const SUFFIX = ';\n';
const SCHEMA_VERSION = 1;

const FIRST_CHARACTER = 63;
const MORE_FOLLOWS = 32;

/** A whole number as text: five bits to a character, lowest first, the sign in the lowest bit. */
function packNumber(value) {
  let rest = value < 0 ? -2 * value - 1 : 2 * value;
  let text = '';
  for (; rest >= MORE_FOLLOWS; rest = Math.floor(rest / MORE_FOLLOWS)) {
    text += String.fromCharCode(FIRST_CHARACTER + MORE_FOLLOWS + (rest % MORE_FOLLOWS));
  }
  return text + String.fromCharCode(FIRST_CHARACTER + rest);
}

/**
 * A line as text, in the "encoded polyline" scheme: each point as its change from the point
 * before, latitude first; the first as its change from 0, 0. Points are [lat, lon] in whole
 * ten-thousandths of a degree.
 */
export function packLine(points) {
  let [lat, lon] = [0, 0];
  let text = '';
  for (const [nextLat, nextLon] of points) {
    text += packNumber(nextLat - lat) + packNumber(nextLon - lon);
    [lat, lon] = [nextLat, nextLon];
  }
  return text;
}

const isOnePoint = (points) => points.every(([lat, lon]) => lat === points[0][0] && lon === points[0][1]);

/**
 * The lines of a roads file from a state's roads: every stretch once, joined, thinned and
 * packed, in a fixed order. `counts` says what the file must hold when it is read back, how
 * far thinning moved a line at most, and what was left out: source roads shorter than the
 * rounding (`tooShort`), loops smaller than the tolerance that touch no other road
 * (`tooSmall`), and lines that thinning made the same as a line already there, such as the
 * other side of a divided road between two crossings (`same`). `work` counts the steps that
 * joining and thinning take and stops them at its limit: see scripts/lib/work-limit.mjs. The
 * steps depend on the order of the roads; what is returned does not.
 * @param {{classId: number, points: number[][]}[]} roads
 * @param {number} [toleranceMetres]
 * @param {{spend: (count: number) => void}} [work]
 */
export function buildRoadLines(roads, toleranceMetres = ROADS.toleranceMetres, work = workLimit(ROADS.maxWorkSteps, 'These roads')) {
  const byClass = new Map(ROAD_CLASS_IDS.map((id) => [id, { lines: 0, points: 0 }]));
  const lines = [];
  const packed = new Set();
  let [movedMetres, tooSmall, same] = [0, 0, 0];
  // The most important class comes first, so of two lines that are the same it is the one kept.
  for (const { classId, points, fixed } of joinRoads(roads, ROAD_CLASS_IDS, work)) {
    const thinned = simplifyLine(points, toleranceMetres, fixed, work);
    if (isOnePoint(thinned.points)) {
      tooSmall += 1;
      continue;
    }
    movedMetres = Math.max(movedMetres, thinned.movedMetres);
    const text = packLine(thinned.points);
    if (packed.has(text) || packed.has(packLine(thinned.points.toReversed()))) {
      same += 1;
      continue;
    }
    packed.add(text);
    byClass.get(classId).lines += 1;
    byClass.get(classId).points += thinned.points.length;
    lines.push([classId, text]);
  }
  const tooShort = roads.filter(({ points }) => isOnePoint(points)).length;
  return { lines, counts: { byClass, movedMetres, tooShort, tooSmall, same } };
}

/** A roads file as an object, its keys in the order they are written. */
export const roadsFile = ({ state, source, lines }) => ({ schemaVersion: SCHEMA_VERSION, state: state.code, source, lines });

/** One assignment of plain JSON, one road per line, so that a change shows as a short diff. */
export function serializeRoads({ lines, ...rest }) {
  const head = Object.entries(rest).map(([key, value]) => `"${key}":${toJson(value)}`);
  return `${PREFIX}{\n${[...head, `"lines":[\n${lines.map(toJson).join(',\n')}\n]`].join(',\n')}\n}${SUFFIX}`;
}

/** Reads a published roads file back into an object. */
export function deserializeRoads(text) {
  return readAssignment(text, PREFIX, 'roads');
}

const total = (byClass, key) => [...byClass.values()].reduce((sum, entry) => sum + entry[key], 0);

/**
 * Why a roads file must not be published; an empty list when it is sound. `readRoads` is the
 * page's own reader, so the build never writes a file that the page would refuse. `minimum`
 * is the fewest lines and points the state may have, and `maxBytes` the largest file.
 * @param {{text: string, counts: {byClass: Map<number, {lines: number, points: number}>}, state: {code: string},
 *   readRoads: (data: unknown, state: {code: string}) => {ok: boolean, problem?: string, byClass?: Map<number, number[][][]>},
 *   minimum?: {lines: number, points: number}, maxBytes?: number}} file
 * @returns {string[]}
 */
export function findRoadsProblems({ text, counts, state, readRoads, minimum = ROADS.minimums[state.code], maxBytes = ROADS.maxFileBytes }) {
  const read = readRoads(deserializeRoads(text), state);
  if (!read.ok) return [`The page would refuse the file: ${read.problem}`];
  const problems = [];
  for (const [classId, expected] of counts.byClass) {
    const found = read.byClass.get(classId);
    const points = found.reduce((sum, line) => sum + line.length, 0);
    if (found.length !== expected.lines || points !== expected.points) {
      problems.push(`Class ${classId} reads back as ${found.length} lines and ${points} points, not the ${expected.lines} and ${expected.points} that were packed`);
    }
  }
  const [lines, points] = [total(counts.byClass, 'lines'), total(counts.byClass, 'points')];
  if (!minimum) problems.push(`No smallest number of roads is set for ${state.code}`);
  else if (lines < minimum.lines || points < minimum.points) {
    problems.push(`Only ${lines} lines and ${points} points; at least ${minimum.lines} and ${minimum.points} are expected`);
  }
  const bytes = Buffer.byteLength(text);
  if (bytes > maxBytes) problems.push(`The file would be ${bytes} bytes; the limit is ${maxBytes}`);
  return problems;
}
