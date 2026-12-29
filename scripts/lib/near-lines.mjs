// Finds the place on many lines that is nearest to a point, without measuring every line:
// each stretch is filed under the squares of a grid that it may cross, and a point is
// measured only against the stretches filed under its own square and the eight around it.
// Pure: points in, a distance out. A point is [lat, lon] in ten-thousandths of a degree.
import { eastMetresPerUnit, METRES_PER_UNIT } from './road-measure.mjs';

/** A square is a hundredth of a degree on each side: 1,113 metres north to south. */
const CELL_UNITS = 100;
/**
 * Whatever lies this close to a point is always found, for a point south of 44 degrees north.
 * A square is narrowest in the north: 834 metres from west to east at 41.5 degrees, which is
 * north of every listed state, and 800 at 44.
 */
export const SURE_WITHIN_METRES = 800;
/** One number per square. A column is at most 18,000 either way, so no two squares share one. */
const keyOf = (row, column) => row * 100_000 + column;
const cellOf = (value) => Math.floor(value / CELL_UNITS);

/**
 * @param {number[][][]} lines each a list of at least two points
 * @param {{spend: (count: number) => void}} work counts the squares a stretch is filed under
 *   and the stretches a point is measured against, and stops them at its limit: a stretch
 *   drawn across the whole region would otherwise be filed under millions of squares
 * @returns {{nearest: (point: number[]) => {metres: number, point: number[] | null}}} `nearest`
 *   gives the nearest place on a line and how far it is. Anything within SURE_WITHIN_METRES
 *   is found; with nothing in the nine squares, `metres` is Infinity and `point` null.
 */
export function indexLines(lines, work) {
  const cells = new Map();
  for (const points of lines) {
    for (let index = 1; index < points.length; index += 1) {
      const stretch = [points[index - 1], points[index]];
      const [south, north] = [cellOf(Math.min(stretch[0][0], stretch[1][0])), cellOf(Math.max(stretch[0][0], stretch[1][0]))];
      const [west, east] = [cellOf(Math.min(stretch[0][1], stretch[1][1])), cellOf(Math.max(stretch[0][1], stretch[1][1]))];
      work.spend((north - south + 1) * (east - west + 1));
      for (let row = south; row <= north; row += 1) {
        for (let column = west; column <= east; column += 1) {
          const key = keyOf(row, column);
          const filed = cells.get(key);
          if (filed === undefined) cells.set(key, [stretch]);
          else filed.push(stretch);
        }
      }
    }
  }

  function nearest([lat, lon]) {
    const east = eastMetresPerUnit(lat);
    let best = { metres: Infinity, point: null };
    for (let row = cellOf(lat) - 1; row <= cellOf(lat) + 1; row += 1) {
      for (let column = cellOf(lon) - 1; column <= cellOf(lon) + 1; column += 1) {
        const filed = cells.get(keyOf(row, column)) ?? [];
        work.spend(filed.length);
        for (const [a, b] of filed) {
          // In metres from the point itself, so the point is at 0, 0.
          const [ax, ay] = [(a[1] - lon) * east, (a[0] - lat) * METRES_PER_UNIT];
          const [dx, dy] = [(b[1] - a[1]) * east, (b[0] - a[0]) * METRES_PER_UNIT];
          const lengthSquared = dx * dx + dy * dy;
          const along = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared));
          const metres = Math.hypot(ax + along * dx, ay + along * dy);
          if (metres < best.metres) best = { metres, point: [a[0] + along * (b[0] - a[0]), a[1] + along * (b[1] - a[1])] };
        }
      }
    }
    return best;
  }

  return { nearest };
}
