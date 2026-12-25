// Which counties and cities a tornado hit.
import { MATCH } from './config.mjs';
import { milesInside, pathToShapeMiles } from './geometry.mjs';
import { ARKANSAS } from './states.mjs';

const YARDS_PER_MILE = 1760;
/** Fewer miles than any degree in these states spans, for a quick check on bounding boxes. */
const MILES_PER_DEGREE = 50;
const WHOLE_DEGREES = [-2, -1, 0, 1, 2];

function mayTouch(path, { bounds }, miles) {
  const margin = miles / MILES_PER_DEGREE;
  const lats = path.map(([lat]) => lat);
  const lons = path.map(([, lon]) => lon);
  return Math.max(...lats) >= bounds.south - margin && Math.min(...lats) <= bounds.north + margin
    && Math.max(...lons) >= bounds.west - margin && Math.min(...lons) <= bounds.east + margin;
}

const within = (path, area, miles) => mayTouch(path, area, miles) && pathToShapeMiles(path, area.polygons) <= miles;

/** Whole-degree shifts [lat, lon] that would bring a path into every one of the given counties. */
export function wholeDegreeShifts(path, counties) {
  return WHOLE_DEGREES.flatMap((dLat) => WHOLE_DEGREES.map((dLon) => [dLat, dLon])).filter(([dLat, dLon]) => {
    const moved = path.map(([lat, lon]) => [lat + dLat, lon + dLon]);
    return counties.every((county) => within(moved, county, MATCH.surveyMiles));
  });
}

function flagConflict(tornado, missed, entered, report, state) {
  const named = missed.map(({ area }) => area.name).join(', ');
  // "St. Louis city" already says what it is.
  const areas = named.endsWith(' city') ? named : `${named} ${state.countyWords.one}`;
  report.add('location-conflict', {
    source: tornado.source, id: tornado.sourceId,
    reason: `drawn far from its official county ${named}; official codes kept, no cities assigned`,
    miles: missed.map(({ miles }) => miles), drawnIn: entered.map((area) => area.name),
    fittingShifts: wholeDegreeShifts(tornado.path, missed.map(({ area }) => area)),
  });
  return {
    ...tornado, counties: tornado.officialCounties.toSorted(), cities: [], locationConflict: true,
    // A reviewed record explains its own conflict.
    notes: tornado.isConflictExplained ? tornado.notes : [...(tornado.notes ?? []),
      `The mapped location is unreliable: it is far from ${areas}, which the source names. `
        + `Either the ${state.countyWords.one.toLowerCase()} or the location may be wrong, so no city is inferred.`],
  };
}

/** Whether a line proves a county the source leaves out. A straight line between two ends is too weak. */
function provesCounty({ geom, narrativeCounties = [] }, fips, miles) {
  if (geom !== 'survey') return false;
  return miles >= MATCH.surveyCountyMiles || (miles >= MATCH.namedCountyMiles && narrativeCounties.includes(fips));
}

/** Official county codes decide. The path decides only when there are none; a survey line can add to them. */
function countiesHit(tornado, official, entered, report) {
  if (official.size === 0) return { hit: new Set(entered.map(({ fips }) => fips)), added: [] };
  const added = [];
  for (const area of entered.filter(({ fips }) => !official.has(fips))) {
    const miles = milesInside(tornado.path, area.polygons);
    const isAdded = provesCounty(tornado, area.fips, miles);
    if (isAdded) added.push(area);
    report.add(isAdded ? 'county-added-by-survey' : 'county-path-only', {
      source: tornado.source, id: tornado.sourceId, county: area.name, milesInside: Number(miles.toFixed(2)),
      geom: tornado.geom, reason: `drawn line enters a county the source does not list; ${isAdded ? 'added' : 'not added'}`,
    });
  }
  return { hit: new Set([...official, ...added.map(({ fips }) => fips)]), added };
}

function noteAddedCounties(tornado, listed, added) {
  if (added.length === 0) return {};
  const names = (areas) => areas.map(({ name }) => name).join(', ');
  const note = `${tornado.source.toUpperCase()} lists only ${names(listed)}. The NWS survey line also crosses ${names(added)}.`;
  return { notes: [...(tornado.notes ?? []), note] };
}

/**
 * Cities whose limits lie within half the path width of the path, or on the path when no width
 * is known. A city outside every county that was hit is an artefact of the drawn line.
 */
function citiesHit(tornado, counties, places, report) {
  const reach = (tornado.widYd ?? 0) / 2 / YARDS_PER_MILE;
  return places.filter((place) => {
    if (!within(tornado.path, place, reach)) return false;
    if (!place.countyFips.isDisjointFrom(counties)) return true;
    report.add('city-dropped', {
      source: tornado.source, id: tornado.sourceId, reason: `${place.name} is in none of the counties hit`,
    });
    return false;
  }).map((place) => place.geoid);
}

/** Adds `counties` and `cities`; flags a record whose official county is far from its path. */
export function assignPlaces(tornado, { counties, places, state = ARKANSAS }, report) {
  const byFips = new Map(counties.map((county) => [county.fips, county]));
  const official = new Set(tornado.officialCounties);
  for (const fips of official) {
    if (!byFips.has(fips)) throw new Error(`${tornado.id} names an unknown county ${fips}`);
  }
  const entered = counties.filter((county) => within(tornado.path, county, 0));
  const missed = [...official].filter((fips) => !entered.includes(byFips.get(fips))).map((fips) => {
    const area = byFips.get(fips);
    return { area, miles: Number(pathToShapeMiles(tornado.path, area.polygons).toFixed(1)) };
  });
  if (missed.some(({ miles }) => miles > MATCH.locationConflictMiles)) {
    return flagConflict(tornado, missed, entered, report, state);
  }
  for (const { area, miles } of missed) {
    report.add('county-official-only', {
      source: tornado.source, id: tornado.sourceId, reason: 'official county the drawn path does not enter; kept',
      county: area.name, miles,
    });
  }
  const { hit, added } = countiesHit(tornado, official, entered, report);
  return {
    ...tornado, counties: [...hit].sort(), cities: citiesHit(tornado, hit, places, report),
    ...noteAddedCounties(tornado, [...official].map((fips) => byFips.get(fips)), added),
  };
}
