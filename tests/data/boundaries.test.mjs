import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkCounties, normaliseCounties, normalisePlaces, normaliseStates } from '../../scripts/lib/boundaries.mjs';
import { createReport } from '../../scripts/lib/report.mjs';
import { csvOf, ofKind } from './helpers/fixtures.mjs';
import { countyFeatures, createWorld, placeFeature, populationRow } from './helpers/world.mjs';

const TOWN = { geoid: '0500010', name: 'Town', south: 34.05, west: -93.95, kind: '43' };

test('counties come out sorted, as [lat, lon] rings with four decimals', () => {
  const [feature] = countyFeatures();
  feature.geometry.coordinates[0][0] = [-94.000012, 34.000049];
  const counties = normaliseCounties([countyFeatures()[1], feature]);
  assert.deepEqual(counties.map(({ fips }) => fips), ['05001', '05003']);
  assert.deepEqual(counties[0].polygons[0][0][0], [34, -94]);
  assert.deepEqual(counties[0].bounds, { south: 34, west: -94, north: 34.2, east: -93.8 });
});

test('a county in several parts keeps all of them', () => {
  const [feature] = countyFeatures();
  const parts = [feature.geometry.coordinates, countyFeatures()[7].geometry.coordinates];
  const [county] = normaliseCounties([{ ...feature, geometry: { type: 'MultiPolygon', coordinates: parts } }]);
  assert.equal(county.polygons.length, 2);
});

test('boundaries that are not what was asked for stop the build', () => {
  const [feature] = countyFeatures();
  const broken = [
    { ...feature, properties: { ...feature.properties, GEOID: '5001' } },
    { ...feature, geometry: { type: 'Point', coordinates: [-94, 34] } },
    { ...feature, geometry: { type: 'Polygon', coordinates: [[[-94, 34], [-93, 34], [-94, 34]]] } },
    { ...feature, geometry: { type: 'Polygon', coordinates: [[[34, -94], [34, -93], [35, -93], [34, -94]]] } },
  ];
  for (const bad of broken) assert.throws(() => normaliseCounties([bad]), undefined, JSON.stringify(bad).slice(0, 90));
  assert.throws(() => normaliseStates([{ ...feature, properties: { GEOID: '20' } }]), /Unexpected state/);
});

test('places get their kind and 2024 population from the whole-place row', () => {
  const rows = [
    populationRow(TOWN.geoid, '321'), { ...populationRow(TOWN.geoid, '99'), SUMLEV: '157' },
    { ...populationRow(TOWN.geoid, '88'), STATE: '40' },
  ];
  const [place] = normalisePlaces([placeFeature(TOWN)], csvOf(rows), createReport());
  assert.deepEqual([place.geoid, place.name, place.kind, place.pop], ['0500010', 'Town', 'town', 321]);
});

test('a place without an estimate has no population, never 0, and is reported', () => {
  const report = createReport();
  const [place] = normalisePlaces([placeFeature(TOWN)], csvOf([populationRow('0500099')]), report);
  assert.equal(place.pop, null);
  assert.deepEqual(ofKind(report, 'no-population').map(({ id }) => id), ['0500010']);
});

test('an unknown kind of place and a broken estimate stop the build', () => {
  const population = csvOf([populationRow(TOWN.geoid)]);
  assert.throws(() => normalisePlaces([placeFeature({ ...TOWN, kind: '57' })], population, createReport()), /kind of place 57/);
  const broken = csvOf([populationRow(TOWN.geoid, '-5')]);
  assert.throws(() => normalisePlaces([placeFeature(TOWN)], broken, createReport()), /Population/);
});

test('a place on a county line belongs to both counties, others to one', () => {
  const { places } = createWorld([TOWN, { geoid: '0500011', name: 'Line', south: 34.05, west: -93.81 }]);
  assert.deepEqual(places.map(({ countyFips }) => [...countyFips]), [['05001'], ['05001', '05003']]);
});

test('a place that only touches a county, or overlaps it by a sliver, does not belong to it', () => {
  const { places } = createWorld([
    { geoid: '0500012', name: 'Touching', south: 34.05, west: -93.82 },
    { geoid: '0500013', name: 'Sliver', south: 34.05, west: -93.8199 },
    { geoid: '0500014', name: 'Real part', south: 34.05, west: -93.818 },
  ]);
  assert.deepEqual(places.map(({ countyFips }) => [...countyFips]), [['05001'], ['05001'], ['05001', '05003']]);
});

/** Counties of a place with this outline, given as [lat, lon] points. */
function countiesOf(outline) {
  const feature = placeFeature({ geoid: '0500015', name: 'Shape', south: outline[0][0], west: outline[0][1] });
  feature.geometry.coordinates = [[...outline, outline[0]].map(([lat, lon]) => [lon, lat])];
  const [place] = normalisePlaces([feature], csvOf([populationRow('0500015')]), createReport());
  return [...linkCounties([place], normaliseCounties(countyFeatures()))[0].countyFips];
}

test('a place whose box, but not whose shape, reaches into a county does not belong to it', () => {
  // A triangle that passes just north-east of the corner where 05001, 05003, 05031 and 05033 meet.
  assert.deepEqual(countiesOf([[34.192, -93.788], [34.212, -93.788], [34.212, -93.808]]), ['05003', '05031', '05033']);
});

test('a place too thin for any sample point still belongs to the county it lies in, and only there', () => {
  // An L of strips 0.0002 degrees wide: a grid over its box finds no point inside it.
  const thin = (west, east) => [
    [34.05, west], [34.05, east], [34.0502, east], [34.0502, west + 0.0002], [34.07, west + 0.0002], [34.07, west]];
  assert.deepEqual(countiesOf(thin(-93.9, -93.88)), ['05001']);
  assert.deepEqual(countiesOf(thin(-93.82, -93.8)), ['05001'], 'touches the county line');
  assert.deepEqual(countiesOf(thin(-93.8, -93.78)), ['05003'], 'touches it from the other side');
});

test('a place in no county stops the build', () => {
  assert.throws(() => countiesOf([[35.5, -92], [35.5, -91.9], [35.6, -91.9]]), /0500015|Shape/);
  // Just outside the state's north-east corner: only the box reaches into the corner county.
  assert.throws(() => countiesOf([[34.992, -90.988], [35.012, -90.988], [35.012, -91.008]]), /0500015|Shape/);
});

test('a point is placed in Arkansas, in a neighbour, or nowhere', () => {
  const { stateLookup } = createWorld();
  assert.equal(stateLookup.stateAt([34.1, -93.9]), 'AR');
  assert.equal(stateLookup.stateAt([34.1, -94.1]), 'OK');
  assert.equal(stateLookup.stateAt([40, -80]), null);
});
