// Plane geometry on [lat, lon] points. Pure: no input, output or clock.
//
// Points are projected to miles around a reference latitude. Over one tornado track or one
// county the error is far below the 0.01 degree (about half a mile) rounding of older records.
// Polygons are [ring, hole, ...]; a shape is a list of polygons; rings are closed.

const MILES_PER_DEGREE_LAT = 68.94;
const MILES_PER_DEGREE_LON_AT_EQUATOR = 69.17;

function projector(refLat) {
  const lonScale = MILES_PER_DEGREE_LON_AT_EQUATOR * Math.cos((refLat * Math.PI) / 180);
  return ([lat, lon]) => [lon * lonScale, lat * MILES_PER_DEGREE_LAT];
}

/** Distance from a point to a segment in the plane, in the unit of its [x, y] arguments. */
export function pointToSegment([x, y], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const along = lengthSquared === 0 ? 0 : ((x - ax) * dx + (y - ay) * dy) / lengthSquared;
  const t = Math.max(0, Math.min(1, along));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

const turn = ([ax, ay], [bx, by], [cx, cy]) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));

function segmentDistance(a, b, c, d) {
  if (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0) return 0;
  return Math.min(
    pointToSegment(a, c, d), pointToSegment(b, c, d),
    pointToSegment(c, a, b), pointToSegment(d, a, b),
  );
}

/** Consecutive pairs of a line; a single point becomes one zero-length segment. */
function segmentsOf(line) {
  if (line.length === 1) return [[line[0], line[0]]];
  return line.slice(1).map((point, index) => [line[index], point]);
}

export function distanceMiles(a, b) {
  const project = projector((a[0] + b[0]) / 2);
  const [ax, ay] = project(a);
  const [bx, by] = project(b);
  return Math.hypot(ax - bx, ay - by);
}

export function pathLengthMiles(path) {
  return path.slice(1).reduce((sum, point, index) => sum + distanceMiles(path[index], point), 0);
}

export function pointToPathMiles(point, path) {
  const project = projector(point[0]);
  const target = project(point);
  return Math.min(...segmentsOf(path.map(project)).map(([a, b]) => pointToSegment(target, a, b)));
}

export function boundsOf(points) {
  const box = { south: Infinity, west: Infinity, north: -Infinity, east: -Infinity };
  for (const [lat, lon] of points) {
    box.south = Math.min(box.south, lat);
    box.north = Math.max(box.north, lat);
    box.west = Math.min(box.west, lon);
    box.east = Math.max(box.east, lon);
  }
  return box;
}

/** Even-odd rule over all rings, so holes count as outside. */
export function pointInShape([lat, lon], shape) {
  let inside = false;
  for (const ring of shape.flat()) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const [latA, lonA] = ring[i];
      const [latB, lonB] = ring[j];
      const crosses = (latA > lat) !== (latB > lat)
        && lon < ((lonB - lonA) * (lat - latA)) / (latB - latA) + lonA;
      if (crosses) inside = !inside;
    }
  }
  return inside;
}

/** Miles from a path to a shape; 0 when they touch or the path lies inside. */
export function pathToShapeMiles(path, shape) {
  if (path.some((point) => pointInShape(point, shape))) return 0;
  const project = projector(path[0][0]);
  const pathSegments = segmentsOf(path.map(project));
  let nearest = Infinity;
  for (const ring of shape.flat()) {
    for (const [c, d] of segmentsOf(ring.map(project))) {
      for (const [a, b] of pathSegments) nearest = Math.min(nearest, segmentDistance(a, b, c, d));
      if (nearest === 0) return 0;
    }
  }
  return nearest;
}

/** Whether two shapes overlap or touch, including one lying wholly inside the other. */
export const shapesOverlap = (a, b) => [[a, b], [b, a]].some(([shape, other]) => (
  shape.some(([outer]) => pathToShapeMiles(outer, other) === 0)));

const GRID_STEPS = 40;

/** Evenly spaced points inside an area, for estimating shares of it. */
export function gridInside({ polygons, bounds }) {
  const at = (low, high, index) => low + ((index + 0.5) * (high - low)) / GRID_STEPS;
  const steps = Array.from({ length: GRID_STEPS }, (_, index) => index);
  return steps.flatMap((row) => steps.map((column) => [
    at(bounds.south, bounds.north, row), at(bounds.west, bounds.east, column),
  ])).filter((point) => pointInShape(point, polygons));
}

/** Where on a segment (0 to 1) it crosses the outline of a shape. */
function crossings([ax, ay], [bx, by], shape) {
  const [dx, dy] = [bx - ax, by - ay];
  return shape.flat().flatMap((ring) => segmentsOf(ring).flatMap(([[cx, cy], [ex, ey]]) => {
    const [rx, ry] = [ex - cx, ey - cy];
    const cross = dx * ry - dy * rx;
    if (cross === 0) return [];
    const along = ((cx - ax) * ry - (cy - ay) * rx) / cross;
    const onRing = ((cx - ax) * dy - (cy - ay) * dx) / cross;
    return along > 0 && along < 1 && onRing >= 0 && onRing <= 1 ? [along] : [];
  }));
}

/** Miles of a path that lie inside a shape: each segment is cut at the outline and the inner pieces summed. */
export function milesInside(path, shape) {
  return segmentsOf(path).reduce((sum, [from, to]) => {
    const cuts = [0, ...crossings(from, to, shape).sort((a, b) => a - b), 1];
    const at = (t) => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
    const pieces = cuts.slice(1).map((end, index) => [cuts[index], end]);
    const share = pieces.filter(([start, end]) => pointInShape(at((start + end) / 2), shape))
      .reduce((total, [start, end]) => total + end - start, 0);
    return sum + share * distanceMiles(from, to);
  }, 0);
}

/** Points along a path no more than `stepMiles` apart, ends included. */
export function samplePath(path, stepMiles) {
  const samples = [path[0]];
  for (const [from, to] of segmentsOf(path)) {
    const steps = Math.max(1, Math.ceil(distanceMiles(from, to) / stepMiles));
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      samples.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]);
    }
  }
  return samples;
}

export function roundPath(path, decimals) {
  const round = (value) => Number(value.toFixed(decimals));
  return path
    .map(([lat, lon]) => [round(lat), round(lon)])
    .filter((point, index, all) => index === 0 || point[0] !== all[index - 1][0] || point[1] !== all[index - 1][1]);
}
