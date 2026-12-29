// Geometry: distance and area on [lat, lon] points, and boxes on the screen.
// Pure code, no DOM.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  const EARTH_RADIUS_MI = 3958.7613;
  const RADIANS = Math.PI / 180;

  /** Flat x/y in miles around `origin`; the error is small at the 25 mile scale used here. */
  function toLocalMiles([lat, lon], origin) {
    return [
      (lon - origin[1]) * RADIANS * EARTH_RADIUS_MI * Math.cos(origin[0] * RADIANS),
      (lat - origin[0]) * RADIANS * EARTH_RADIUS_MI,
    ];
  }

  /** Distance from the local origin (0, 0) to the segment a-b. */
  function originToSegment([ax, ay], [bx, by]) {
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    const along = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / lengthSquared));
    return Math.hypot(ax + along * dx, ay + along * dy);
  }

  /** Shortest distance in miles from a point to a path of one or more points. */
  function distanceToPathMiles(point, path) {
    const local = path.map((vertex) => toLocalMiles(vertex, point));
    if (local.length === 1) return Math.hypot(...local[0]);
    let nearest = Infinity;
    for (let i = 1; i < local.length; i += 1) {
      nearest = Math.min(nearest, originToSegment(local[i - 1], local[i]));
    }
    return nearest;
  }

  function pointInRing([lat, lon], ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const [latA, lonA] = ring[i];
      const [latB, lonB] = ring[j];
      const crosses = (latA > lat) !== (latB > lat)
        && lon < ((lonB - lonA) * (lat - latA)) / (latB - latA) + lonA;
      if (crosses) inside = !inside;
    }
    return inside;
  }

  /** `polygons` is a list of [outer ring, hole, ...]. */
  const pointInPolygons = (point, polygons) => polygons.some(([outer, ...holes]) => (
    pointInRing(point, outer) && !holes.some((hole) => pointInRing(point, hole))
  ));

  /** The smallest [south, west, north, east] around the outer rings. */
  function boundingBox(polygons) {
    let [south, west, north, east] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [outer] of polygons) {
      for (const [lat, lon] of outer) {
        south = Math.min(south, lat);
        west = Math.min(west, lon);
        north = Math.max(north, lat);
        east = Math.max(east, lon);
      }
    }
    return [south, west, north, east];
  }

  /** A quick test before the exact one, which has to walk along the whole outline. */
  const pointInBounds = ([lat, lon], [south, west, north, east]) => (
    lat >= south && lat <= north && lon >= west && lon <= east);

  /** Whether two [south, west, north, east] boxes share any ground. */
  const boundsMeet = ([south, west, north, east], [south2, west2, north2, east2]) => (
    south <= north2 && north >= south2 && west <= east2 && east >= west2);

  // Screen boxes are { left, right, top, bottom } in pixels.
  const boxesOverlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const boxInside = (inner, outer) => inner.left >= outer.left && inner.right <= outer.right
    && inner.top >= outer.top && inner.bottom <= outer.bottom;

  /** Whether the segment a-b, on { x, y } points, touches the box: it is cut down side by side until nothing is left. */
  function segmentMeetsBox(a, b, box) {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    let [from, to] = [0, 1];
    for (const [step, room] of [[-dx, a.x - box.left], [dx, box.right - a.x], [-dy, a.y - box.top], [dy, box.bottom - a.y]]) {
      if (step === 0 && room < 0) return false;
      if (step < 0) from = Math.max(from, room / step);
      if (step > 0) to = Math.min(to, room / step);
    }
    return from <= to;
  }

  /** The same for a path of one or more points. */
  const pathMeetsBox = (points, box) => points.some((point, i) => segmentMeetsBox(points[Math.max(0, i - 1)], point, box));

  const AIR = 3; // pixels kept free around whatever is written on the map
  /** The room a name or a sign of this size takes when it is centered on `point`, with air around it. */
  function roomAround({ width, height }, { x, y }) {
    const [reach, rise] = [width / 2 + AIR, height / 2 + AIR];
    return { left: x - reach, right: x + reach, top: y - rise, bottom: y + rise };
  }

  const grown = ({ left, right, top, bottom }, by) => ({ left: left - by, right: right + by, top: top - by, bottom: bottom + by });
  /**
   * Whether `box` may be written on the map: whole inside `view`, touching none of the boxes in
   * `taken`, and no nearer than `clearance` to `path`, a list of { x, y } that may be empty.
   */
  const hasRoom = (box, { view, taken, path, clearance }) => boxInside(box, view)
    && !taken.some((other) => boxesOverlap(box, other))
    && !pathMeetsBox(path, grown(box, clearance));

  Object.assign(Core, {
    distanceToPathMiles, pointInPolygons, boundingBox, pointInBounds, boundsMeet, boxesOverlap, boxInside, pathMeetsBox, roomAround, hasRoom,
  });
})();
