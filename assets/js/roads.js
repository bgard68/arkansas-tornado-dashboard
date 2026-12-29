// Roads under the tornado paths: what a roads file holds and how its lines are packed.
// Pure code, no DOM. scripts/lib/roads.mjs writes the files, and tests keep the two in step.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  const ROADS_SCHEMA_VERSION = 1;
  /** The kinds of road, most important first. `fromZoom` is where a kind starts to show. */
  const ROAD_CLASSES = [
    { id: 1, name: 'Interstate', fromZoom: 7, major: true },
    { id: 2, name: 'U.S. highway', fromZoom: 8.5, major: true },
    { id: 3, name: 'State highway', fromZoom: 8.5, major: false },
    { id: 4, name: 'Other main road', fromZoom: 8.5, major: false },
  ];
  /** Closer than this no road is drawn: a town search stops here, and so do the roads. */
  const ROADS_MAX_ZOOM = 13;
  /** From here on, roads would suggest that a path is exact to the street, so a note says it is not. */
  const ROADS_CAUTION_ZOOM = 11;

  const UNITS_PER_DEGREE = 1e4; // four decimals, about 11 metres, like every other position
  const FIRST_CHARACTER = 63; // each character holds five bits and one "more follows" bit
  const MAX_GROUPS = 5; // enough for 180 degrees
  const MAX_LINES = 100_000;
  /** Every listed state lies inside this box. A point outside it is a damaged file. */
  const REGION = { south: 25, north: 41.5, west: -107.5, east: -81 };

  const roadsPath = (code) => `assets/data/roads-${code.toLowerCase()}.js`;

  /** The whole numbers packed into `text`, or null when it is not such a text. */
  function unpackNumbers(text) {
    const numbers = [];
    let [value, groups] = [0, 0];
    for (let i = 0; i < text.length; i += 1) {
      const bits = text.charCodeAt(i) - FIRST_CHARACTER;
      if (bits < 0 || bits > 63 || groups === MAX_GROUPS) return null;
      value += (bits & 31) * 32 ** groups;
      groups += 1;
      if (bits < 32) {
        numbers.push(value % 2 === 1 ? -(value + 1) / 2 : value / 2);
        [value, groups] = [0, 0];
      }
    }
    return groups === 0 ? numbers : null;
  }

  /**
   * A packed line as [[lat, lon], ...], or null when the text is damaged. Each pair of numbers
   * is the change from the point before, in ten-thousandths of a degree, latitude first.
   */
  function decodeRoadLine(text) {
    const numbers = typeof text === 'string' ? unpackNumbers(text) : null;
    if (numbers === null || numbers.length < 4 || numbers.length % 2 === 1) return null;
    const points = [];
    let [lat, lon] = [0, 0];
    for (let i = 0; i < numbers.length; i += 2) {
      lat += numbers[i];
      lon += numbers[i + 1];
      points.push([lat / UNITS_PER_DEGREE, lon / UNITS_PER_DEGREE]);
    }
    return points;
  }

  const isInRegion = ([lat, lon]) => lat >= REGION.south && lat <= REGION.north && lon >= REGION.west && lon <= REGION.east;

  /**
   * Checks a roads file and unpacks it. Returns { ok: true, byClass }, a Map from a road class
   * id to its lines, or { ok: false, problem }. Nothing is drawn from a file that fails.
   */
  function readRoads(data, state) {
    const fail = (problem) => ({ ok: false, problem });
    if (data === null || typeof data !== 'object') return fail('the file did not load');
    if (data.schemaVersion !== ROADS_SCHEMA_VERSION) return fail('the file has an unknown format');
    if (data.state !== state.code) return fail('the file is about another state');
    if (!Array.isArray(data.lines) || data.lines.length === 0 || data.lines.length > MAX_LINES) return fail('the file has no list of roads');
    const byClass = new Map(ROAD_CLASSES.map(({ id }) => [id, []]));
    for (const [at, entry] of data.lines.entries()) {
      const [classId, text] = Array.isArray(entry) ? entry : [];
      const points = byClass.has(classId) ? decodeRoadLine(text) : null;
      if (points === null || !points.every(isInRegion)) return fail(`road ${at + 1} is damaged`);
      byClass.get(classId).push(points);
    }
    return { ok: true, byClass };
  }

  Object.assign(Core, { ROAD_CLASSES, ROADS_MAX_ZOOM, ROADS_CAUTION_ZOOM, ROADS_SCHEMA_VERSION, roadsPath, decodeRoadLine, readRoads });
})();
