// Missouri has St. Louis County, the independent city of St. Louis, and the place St. Louis.
// They must stay apart. It also has villages.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';

const square = (lat, lon) => [[[[lat, lon], [lat + 1, lon], [lat + 1, lon + 1], [lat, lon + 1], [lat, lon]]]];

Core.showState('MO');
const index = Core.buildPlaceIndex({
  counties: [
    { fips: '29189', name: 'St. Louis', polygons: square(38, -92) },
    { fips: '29510', name: 'St. Louis city', polygons: square(38, -91) },
    { fips: '29186', name: 'Ste. Genevieve', polygons: square(37, -91) },
  ],
  places: [
    { geoid: '2965000', name: 'St. Louis', kind: 'city', pop: 280000, lat: 38.5, lon: -90.5, polygons: [] },
    { geoid: '2900001', name: 'Oakdale', kind: 'village', pop: 90, lat: 38.5, lon: -91.5, polygons: [] },
  ],
});
const search = (text) => Core.searchPlaces(index, text).map(({ label, detail }) => `${label} | ${detail}`);

test('the independent city is never called a county', () => {
  assert.equal(index.get('29510').label, 'St. Louis city');
  assert.equal(index.get('29510').detail, 'Independent city');
  assert.equal(Core.shortCountyName('St. Louis city'), 'St. Louis city');
  assert.equal(Core.describeScope(2, { fromYear: 1977, toYear: 2026, minEf: null, period: 'all', cityScope: 'limits' }, index.get('29510')),
    'tornadoes recorded in St. Louis city, 1977-2026');
});

test('a search tells the three apart, under both spellings', () => {
  const expected = ['St. Louis | City', 'St. Louis County | County', 'St. Louis city | Independent city'];
  assert.deepEqual(search('St. Louis'), expected);
  assert.deepEqual(search('saint louis'), expected);
  assert.equal(search('st louis city')[0], 'St. Louis city | Independent city');
});

test('Ste. is also found as Sainte', () => {
  assert.deepEqual(search('sainte genevieve'), ['Ste. Genevieve County | County']);
});

test('a village is called a village', () => {
  assert.deepEqual(search('oakdale'), ['Oakdale | Village in St. Louis County']);
});
