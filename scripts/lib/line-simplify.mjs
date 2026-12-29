// Thins a line: leaves out the points that lie close enough to the line between their
// neighbours (the Douglas-Peucker method). Pure: no input, output or clock.
//
// A point is [lat, lon] in whole ten-thousandths of a degree, like everywhere in the roads build.
import { COORDINATE_DECIMALS, ROADS } from './config.mjs';
import { pointToSegment } from './geometry.mjs';
import { workLimit } from './work-limit.mjs';

const UNITS_PER_DEGREE = 10 ** COORDINATE_DECIMALS;
/** A degree of latitude is taken as 111,320 metres, a little more than it is in these states. */
const METRES_PER_UNIT = 111_320 / UNITS_PER_DEGREE;

/**
 * The points as [x, y] in metres from the first one. East-west distances use the latitude
 * nearest the equator, where a degree of longitude is longest, so a distance is never
 * measured as shorter than it is.
 */
function toMetres(points) {
  const [firstLat, firstLon] = points[0];
  const lowest = points.reduce((least, [lat]) => Math.min(least, Math.abs(lat)), Infinity);
  const lonScale = METRES_PER_UNIT * Math.cos((lowest / UNITS_PER_DEGREE) * (Math.PI / 180));
  return points.map(([lat, lon]) => [(lon - firstLon) * lonScale, (lat - firstLat) * METRES_PER_UNIT]);
}

/**
 * The line with as few of its points as will keep it within `toleranceMetres` of where it
 * was. The two ends always stay, and so does every point whose place in the line is listed
 * in `fixed`. `movedMetres` is how far the farthest left-out point lies from the new line.
 * @param {number[][]} points at least two
 * @param {number} toleranceMetres
 * @param {number[]} [fixed]
 * @param {{spend: (count: number) => void}} [work] stops a line that would take too long to thin
 * @returns {{points: number[][], movedMetres: number}}
 */
export function simplifyLine(points, toleranceMetres, fixed = [], work = workLimit(ROADS.maxWorkSteps, 'This line')) {
  const metres = toMetres(points);
  const stays = new Uint8Array(points.length);
  const anchors = [0, ...fixed, points.length - 1];
  for (const index of anchors) stays[index] = 1;
  // Each entry is a stretch between two points that stay, still to be looked at.
  const open = anchors.slice(1).map((end, index) => [anchors[index], end]);
  let movedMetres = 0;
  while (open.length > 0) {
    const [from, to] = open.pop();
    // Every point in between is measured. A real road splits near its middle; a line drawn
    // to split at its end each time would cost the number of its points squared.
    work.spend(to - from - 1);
    let [farthest, distance] = [-1, 0];
    for (let index = from + 1; index < to; index += 1) {
      const here = pointToSegment(metres[index], metres[from], metres[to]);
      if (here > distance) [farthest, distance] = [index, here];
    }
    if (distance > toleranceMetres) {
      stays[farthest] = 1;
      open.push([from, farthest], [farthest, to]);
    } else {
      movedMetres = Math.max(movedMetres, distance);
    }
  }
  return { points: points.filter((_, index) => stays[index] === 1), movedMetres };
}
