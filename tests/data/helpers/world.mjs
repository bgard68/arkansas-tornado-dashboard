// A made-up Arkansas: 75 square counties of 0.2 degrees in 5 rows of 15, from 34 N 94 W.
// 05001 is the south-west corner, 05003 lies east of it, 05031 north of it. Oklahoma lies
// directly west of the whole block. Squares make every distance easy to check by hand.
import { createStateLookup, linkCounties, normaliseCounties, normalisePlaces, normaliseStates } from '../../../scripts/lib/boundaries.mjs';
import { createReport } from '../../../scripts/lib/report.mjs';
import { csvOf } from './fixtures.mjs';

export const COUNTY_SIZE = 0.2;
const COLUMNS = 15;

const box = (south, west, height, width = height) => ({
  type: 'Polygon',
  coordinates: [[
    [west, south], [west + width, south], [west + width, south + height], [west, south + height], [west, south],
  ]],
});

export function countyFeatures() {
  return Array.from({ length: 75 }, (_, index) => ({
    properties: { GEOID: `05${String(index * 2 + 1).padStart(3, '0')}`, BASENAME: `County ${index * 2 + 1}` },
    geometry: box(34 + Math.floor(index / COLUMNS) * COUNTY_SIZE, -94 + (index % COLUMNS) * COUNTY_SIZE, COUNTY_SIZE),
  }));
}

export const stateFeatures = () => [{ properties: { GEOID: '40' }, geometry: box(33, -97, 3) }];

export const placeFeature = ({ geoid, name, south, west, size = 0.02, kind = '25' }) => ({
  properties: { GEOID: geoid, BASENAME: name, LSADC: kind, INTPTLAT: String(south), INTPTLON: String(west) },
  geometry: box(south, west, size),
});

export const populationRow = (geoid, people = '1200') => (
  { SUMLEV: '162', STATE: '05', PLACE: geoid.slice(2), POPESTIMATE2024: people });

/** The whole map, with the given places on it. */
export function createWorld(places = []) {
  const counties = normaliseCounties(countyFeatures());
  const population = csvOf([populationRow('0599999'), ...places.map(({ geoid }) => populationRow(geoid))]);
  return {
    counties,
    places: linkCounties(normalisePlaces(places.map(placeFeature), population, createReport()), counties),
    stateLookup: createStateLookup(counties, normaliseStates(stateFeatures())),
  };
}
