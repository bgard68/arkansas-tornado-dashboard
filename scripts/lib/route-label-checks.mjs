// The checks that the route numbers of a roads file must pass before it is written. They
// look at the file as the page reads it back, not at what the build meant to write.
import { ROADS } from './config.mjs';
import { indexLines } from './near-lines.mjs';
import { UNITS_PER_DEGREE } from './road-measure.mjs';
import { workLimit } from './work-limit.mjs';

/** A position of the page, in degrees, as a point of the build. */
const toUnits = (position) => position.map((degrees) => Math.round(degrees * UNITS_PER_DEGREE));

/**
 * Why the route numbers of a file must not be published; an empty list when they are sound.
 * @param {{read: {byClass: Map<number, number[][][]>, labels: {classId: number, text: string, position: number[]}[]},
 *   placed: number, fewest: number, onRoadMetres?: number, work?: {spend: (count: number) => void}}} file
 *   `read` is the file as the page's reader gives it, `placed` how many numbers the build put
 *   into it, `fewest` the smallest number the state may have, and `onRoadMetres` how far a
 *   number may lie from the nearest road of its class
 * @returns {string[]}
 */
export function findLabelProblems({ read, placed, fewest, onRoadMetres = ROADS.labels.onRoadMetres, work = workLimit(ROADS.labels.maxWorkSteps, 'These route numbers') }) {
  const { byClass, labels } = read;
  const problems = [];
  if (labels.length !== placed) problems.push(`The file reads back with ${labels.length} route numbers, not the ${placed} that were placed`);
  if (labels.length < fewest) problems.push(`Only ${labels.length} route numbers; at least ${fewest} are expected`);

  const indexes = new Map();
  const indexOf = (classId) => indexes.get(classId)
    ?? indexes.set(classId, indexLines((byClass.get(classId) ?? []).map((line) => line.map(toUnits)), work)).get(classId);
  const offRoad = [];
  for (const [at, { classId, text, position }] of labels.entries()) {
    const { metres } = indexOf(classId).nearest(toUnits(position));
    if (!(metres <= onRoadMetres)) offRoad.push(`number ${at + 1}, ${text} at ${position.join(', ')}`);
  }
  if (offRoad.length > 0) {
    problems.push(`${offRoad.length} route numbers lie more than ${onRoadMetres} metres from every road of their class; the first is ${offRoad[0]}`);
  }
  return problems;
}
