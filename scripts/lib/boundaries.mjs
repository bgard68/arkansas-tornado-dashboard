// Census boundaries and population, normalised to [lat, lon] shapes with a bounding box.
import { COORDINATE_DECIMALS } from './config.mjs';
import { checkedCount, checkedLat, checkedLon, cleanText } from './codes.mjs';
import { parseCsv } from './csv.mjs';
import { boundsOf, gridInside, pointInShape, roundPath, samplePath, shapesOverlap } from './geometry.mjs';
import { ARKANSAS } from './states.mjs';

/** Census legal descriptions of incorporated places. The last two are cities merged with their county. */
const PLACE_KINDS = new Map([['25', 'city'], ['43', 'town'], ['47', 'village'], ['MG', 'city'], ['00', 'city']]);
/** The Census names these three Tennessee cities after their merged governments; readers know them as here. */
const EVERYDAY_NAMES = new Map([['4732742', 'Hartsville'], ['4744140', 'Lynchburg'], ['4752006', 'Nashville']]);
/** Legal description of a city that is a county of its own, such as St. Louis. */
const INDEPENDENT_CITY = '25';

function shapeOf({ type, coordinates }) {
  const polygons = { Polygon: [coordinates], MultiPolygon: coordinates }[type];
  if (!polygons) throw new Error(`Unexpected boundary geometry: ${type}`);
  return polygons.map((rings) => rings.map((ring) => {
    if (ring.length < 4) throw new Error('Boundary ring has fewer than four points');
    return roundPath(ring.map(([lon, lat]) => [checkedLat(lat), checkedLon(lon)]), COORDINATE_DECIMALS);
  }));
}

function areaOf(feature) {
  const polygons = shapeOf(feature.geometry);
  return { polygons, bounds: boundsOf(polygons.flat(2)) };
}

function geoidOf({ GEOID }, digits) {
  if (!new RegExp(`^\\d{${digits}}$`).test(GEOID)) throw new Error(`Unexpected Census GEOID: ${GEOID}`);
  return GEOID;
}

const byKey = (key) => (a, b) => (a[key] < b[key] ? -1 : Number(a[key] > b[key]));

export function normaliseCounties(features) {
  return features
    .map((feature) => ({
      fips: geoidOf(feature.properties, 5),
      name: cleanText(feature.properties.BASENAME, 60) + (feature.properties.LSADC === INDEPENDENT_CITY ? ' city' : ''),
      ...areaOf(feature),
    }))
    .sort(byKey('fips'));
}

export function normaliseStates(features, { stateFromFips } = ARKANSAS) {
  return features.map((feature) => {
    const state = stateFromFips(geoidOf(feature.properties, 2));
    if (!state) throw new Error(`Unexpected state boundary: ${feature.properties.GEOID}`);
    return { state, ...areaOf(feature) };
  });
}

/** 2024 population estimate per place GEOID (summary level 162 = a whole incorporated place). */
function populationByPlace(csvText, report, state) {
  const { rows } = parseCsv(csvText, {
    required: ['SUMLEV', 'STATE', 'PLACE', 'POPESTIMATE2024'],
    keep: (row) => row.SUMLEV === '162' && row.STATE === state.fips,
    onBadRow: (line, reason) => report.add('rejected-row', { source: 'population', id: `line ${line}`, reason }),
  });
  return new Map(rows.map((row) => [
    row.STATE + row.PLACE,
    checkedCount(row.POPESTIMATE2024, 10_000_000, 'Population'),
  ]));
}

export function normalisePlaces(features, populationCsv, report, state = ARKANSAS) {
  const population = populationByPlace(populationCsv, report, state);
  return features
    .map((feature) => {
      const { properties } = feature;
      const geoid = geoidOf(properties, 7);
      const kind = PLACE_KINDS.get(properties.LSADC);
      if (!kind) throw new Error(`Unexpected kind of place ${properties.LSADC}: ${geoid}`);
      if (!population.has(geoid)) {
        report.add('no-population', { source: 'population', id: geoid, reason: 'no 2024 estimate for this place' });
      }
      return {
        geoid,
        name: EVERYDAY_NAMES.get(geoid) ?? cleanText(properties.BASENAME, 80),
        kind,
        pop: population.get(geoid) ?? null,
        lat: checkedLat(properties.INTPTLAT),
        lon: checkedLon(properties.INTPTLON),
        ...areaOf(feature),
      };
    })
    .sort(byKey('geoid'));
}

const boxesMeet = (a, b) => a.south <= b.north && a.north >= b.south && a.west <= b.east && a.east >= b.west;

/**
 * A smaller share of a place in a county is taken for a sliver between generalized boundaries.
 * This also drops four real parts that the Census lists: Horseshoe Bend in Sharp and Fulton,
 * Jennette in St. Francis and Big Flat in Searcy County. No Arkansas tornado is affected; the
 * other states have not been looked through for such parts.
 */
const MIN_COUNTY_SHARE = 0.02;

const OUTLINE_MILES = 0.01;

/** Points that stand for a place's area; its outline when it is too thin for the grid. */
function samplesOf(place) {
  const inside = gridInside(place);
  return inside.length > 0 ? inside : place.polygons.flatMap(([outer]) => samplePath(outer, OUTLINE_MILES));
}

/** Adds to each place the FIPS codes of the counties that hold a real part of its area. */
export const linkCounties = (places, counties) => places.map((place) => {
  const touching = counties.filter((county) => (
    boxesMeet(place.bounds, county.bounds) && shapesOverlap(place.polygons, county.polygons)));
  const samples = touching.length > 1 ? samplesOf(place) : [];
  const shareIn = (county) => samples.filter((point) => pointInShape(point, county.polygons)).length / samples.length;
  const holding = touching.length > 1 ? touching.filter((county) => shareIn(county) >= MIN_COUNTY_SHARE) : touching;
  if (holding.length === 0) throw new Error(`${place.name} (${place.geoid}) lies in no county of its state`);
  return { ...place, countyFips: new Set(holding.map((county) => county.fips)) };
});

/** The state as the union of its counties, plus the lookup of the state holding a point. */
export function createStateLookup(counties, neighbours, { code } = ARKANSAS) {
  const within = ([lat, lon], { bounds }) => lat >= bounds.south && lat <= bounds.north
    && lon >= bounds.west && lon <= bounds.east;
  const holds = (point) => (area) => within(point, area) && pointInShape(point, area.polygons);
  const inState = (point) => counties.some(holds(point));
  return {
    inState,
    stateAt: (point) => (inState(point) ? code : neighbours.find(holds(point))?.state ?? null),
  };
}
