// Every road of a county, for close zooms: where such files exist, from which zoom they show, how
// thick, and what a file holds. Pure code, no DOM. scripts/lib/local-roads.mjs writes the files.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  const LOCAL_ROADS_SCHEMA_VERSION = 1;
  const STATE_WITH_LOCAL_ROADS = 'AR';
  /** The kind of road that only these files have, after those of ROAD_CLASSES. */
  const LOCAL_ROAD = { id: 5, name: 'Local road', major: false };
  const FROM_ZOOM = 11.5;
  const NAMES_FROM_ZOOM = 14;
  /** As close as the map goes where it has these roads. */
  const LOCAL_ROADS_MAX_ZOOM = 16;

  const UNITS_PER_DEGREE = 1e5; // five decimals, about one meter
  const MAX_LINES = 50_000;
  const MAX_NAMES = 20_000;
  const MAX_POINTS = 5_000; // of one road: the longest has 578, and finding room for a name grows with the square
  const NAME = /^[ -~]{1,80}$/; // printable, without accents, as the source writes them
  const COUNTY_ID = /^05\d{3}$/;
  /** Arkansas lies inside this box. A point outside it is a damaged file. */
  const REGION = { south: 32.9, north: 36.6, west: -94.7, east: -89.5 };

  /** Whether streets of this kind get their name written along them. The others have route signs. */
  const isNamedOnMap = (classId) => classId > 3;

  const hasLocalRoads = (state) => state === Core.ALL_STATES || state.code === STATE_WITH_LOCAL_ROADS;
  /** The path of a county's file, or null for a county that has none. */
  const localRoadsPath = (countyId) => (COUNTY_ID.test(countyId) ? `assets/local-roads/${countyId}.js` : null);

  /**
   * The kinds of road to draw from these files at this zoom: local roads first, and closer than
   * the state's own roads go, the main roads too, which these files hold more exactly.
   */
  function localClassesAt(zoom) {
    const steady = Core.steadyZoom(zoom);
    if (steady < FROM_ZOOM || steady > LOCAL_ROADS_MAX_ZOOM) return [];
    return steady > Core.ROADS_MAX_ZOOM ? [...Core.ROAD_CLASSES, LOCAL_ROAD] : [LOCAL_ROAD];
  }

  /** Width in pixels. Always below 3, the thinnest tornado path this close. */
  function localRoadWidth({ id, major }, zoom) {
    if (major) return 2.5;
    if (id !== LOCAL_ROAD.id) return 2;
    if (zoom < 13) return 0.6;
    return zoom < 14.5 ? 0.9 : 1.25;
  }

  const isInRegion = ([lat, lon]) => lat >= REGION.south && lat <= REGION.north && lon >= REGION.west && lon <= REGION.east;

  /**
   * Checks a county's file and unpacks it. Returns { ok: true, byClass }, a Map from a road
   * class id to its lines, each { name, points } with '' for a road without a name; or
   * { ok: false, problem }. Nothing is drawn from a file that fails.
   */
  function readLocalRoads(data, countyId) {
    const fail = (problem) => ({ ok: false, problem });
    if (data === null || typeof data !== 'object') return fail('the file did not load');
    if (data.schemaVersion !== LOCAL_ROADS_SCHEMA_VERSION) return fail('the file has an unknown format');
    if (data.county !== countyId) return fail('the file is about another county');
    const { names, lines } = data;
    if (!Array.isArray(names) || names.length > MAX_NAMES) return fail('the file has no list of names');
    const wrong = names.findIndex((name) => typeof name !== 'string' || !NAME.test(name));
    if (wrong !== -1) return fail(`name ${wrong + 1} is damaged`);
    if (!Array.isArray(lines) || lines.length === 0 || lines.length > MAX_LINES) return fail('the file has no list of roads');
    const byClass = new Map([...Core.ROAD_CLASSES, LOCAL_ROAD].map(({ id }) => [id, []]));
    for (const [at, entry] of lines.entries()) {
      // A name is given by its place in the list, counted from 1. 0 is a road without one.
      const [classId, nameAt, text] = Array.isArray(entry) ? entry : [];
      const isNamed = Number.isInteger(nameAt) && nameAt >= 0 && nameAt <= names.length;
      const points = byClass.has(classId) && isNamed ? Core.decodeRoadLine(text, UNITS_PER_DEGREE) : null;
      if (points === null || points.length > MAX_POINTS || !points.every(isInRegion)) return fail(`road ${at + 1} is damaged`);
      byClass.get(classId).push({ name: nameAt === 0 ? '' : names[nameAt - 1], points });
    }
    return { ok: true, byClass };
  }

  Object.assign(Core, {
    LOCAL_ROAD, LOCAL_ROADS_SCHEMA_VERSION, LOCAL_ROADS_MAX_ZOOM, LOCAL_ROADS_FROM_ZOOM: FROM_ZOOM, STREET_NAMES_FROM_ZOOM: NAMES_FROM_ZOOM,
    hasLocalRoads, isNamedOnMap, localRoadsPath, localClassesAt, localRoadWidth, readLocalRoads,
  });
})();
