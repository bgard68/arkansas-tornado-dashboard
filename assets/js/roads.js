// Roads under the tornado paths: what a roads file holds and how its lines are packed.
// Pure code, no DOM. scripts/lib/roads.mjs writes the files, and tests keep the two in step.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  const ROADS_SCHEMA_VERSION = 1;
  /** The kinds of road, most important first. `fromZoom` is where a kind starts to show. */
  const ROAD_CLASSES = [
    { id: 1, name: 'Interstate', fromZoom: 4, major: true },
    { id: 2, name: 'U.S. highway', fromZoom: 6.5, major: true },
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
  /** The kinds of road that carry a route number on the map, and how the number is written. */
  const ROUTE_PREFIXES = new Map([[1, 'I-'], [2, 'US '], [3, 'Hwy ']]);
  const MAX_ROUTE_NUMBER = 9999; // Louisiana numbers its state routes into the thousands
  const MAX_LABELS = 10_000;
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
   * is the change from the point before, latitude first, in parts of a degree: ten-thousandths
   * unless `unitsPerDegree` says otherwise.
   */
  function decodeRoadLine(text, unitsPerDegree = UNITS_PER_DEGREE) {
    const numbers = typeof text === 'string' ? unpackNumbers(text) : null;
    if (numbers === null || numbers.length < 4 || numbers.length % 2 === 1) return null;
    const points = [];
    let [lat, lon] = [0, 0];
    for (let i = 0; i < numbers.length; i += 2) {
      lat += numbers[i];
      lon += numbers[i + 1];
      points.push([lat / unitsPerDegree, lon / unitsPerDegree]);
    }
    return points;
  }

  const isInRegion = ([lat, lon]) => lat >= REGION.south && lat <= REGION.north && lon >= REGION.west && lon <= REGION.east;

  /** A route by name, such as "I-40", "US 67" or "Hwy 7": two kinds of road may share a number. */
  const routeLabelText = (classId, number) => `${ROUTE_PREFIXES.get(classId)}${number}`;

  /**
   * One route number of a file, [classId, number, lat, lon] in degrees, as
   * { classId, number, text, position: [lat, lon] }, or null when the entry is damaged. The map
   * writes `number` on a sign whose shape tells the kind of road; `text` names the route.
   */
  function readRouteLabel(entry) {
    if (!Array.isArray(entry) || entry.length !== 4) return null;
    const [classId, number, lat, lon] = entry;
    if (!ROUTE_PREFIXES.has(classId) || !Number.isInteger(number) || number < 1 || number > MAX_ROUTE_NUMBER) return null;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !isInRegion([lat, lon])) return null;
    return { classId, number, text: routeLabelText(classId, number), position: [lat, lon] };
  }

  /**
   * Checks a roads file and unpacks it. Returns { ok: true, byClass, labels }, or
   * { ok: false, problem }. `byClass` is a Map from a road class id to its lines. `labels` are
   * the route numbers, the most important first; a file from before there were any has none,
   * and gives an empty list. Nothing is drawn from a file that fails.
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
    // The file's own list only: a value that something put on every object is not the file's.
    const listed = (Object.hasOwn(data, 'labels') ? data.labels : null) ?? [];
    if (!Array.isArray(listed) || listed.length > MAX_LABELS) return fail('the file has a damaged list of route numbers');
    const labels = [];
    for (const [at, entry] of listed.entries()) {
      const label = readRouteLabel(entry);
      if (label === null) return fail(`route number ${at + 1} is damaged`);
      labels.push(label);
    }
    return { ok: true, byClass, labels };
  }

  Object.assign(Core, { ROAD_CLASSES, ROADS_MAX_ZOOM, ROADS_CAUTION_ZOOM, ROADS_SCHEMA_VERSION, roadsPath, decodeRoadLine, readRoads, routeLabelText });
})();
