// Place search the way people type: short forms, and large cities before counties.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, sampleData } from './helpers/load-core.mjs';

/** Searches the sample counties and these cities, given as { name: population }. */
function searchAmong(cities, text) {
  const data = sampleData();
  data.places = Object.entries(cities).map(([name, pop], i) => ({ ...data.places[0], geoid: String(i), name, pop }));
  data.counties.push({ ...data.counties[0], fips: '05057', name: 'Little River' }, { ...data.counties[0], fips: '05123', name: 'St. Francis' });
  return Core.searchPlaces(Core.buildPlaceIndex(data), text).map(({ label }) => label);
}

test('Fort, Mount and Saint are found in their short and long forms, while typing too', () => {
  const cities = { 'Fort Smith': 90000, 'Mount Ida': 900, 'St. Charles': 200 };
  for (const text of ['ft smith', 'Ft. Smith', 'ft s', 'fort smith']) assert.deepEqual(searchAmong(cities, text), ['Fort Smith']);
  for (const text of ['mt ida', 'Mt. Ida', 'mt', 'mount ida']) assert.deepEqual(searchAmong(cities, text), ['Mount Ida']);
  for (const text of ['st charles', 'St. Charles', 'saint charles', 'saint c']) assert.deepEqual(searchAmong(cities, text), ['St. Charles']);
  for (const text of ['st', 'sain', 'saint']) assert.deepEqual(searchAmong(cities, text), ['St. Francis County', 'St. Charles']);
});

test('only whole words have a second form', () => {
  assert.deepEqual(searchAmong({ Mountainburg: 500, Stamps: 1200, Fortville: 100 }, 'mt'), []);
  assert.deepEqual(searchAmong({ Mountainburg: 500, Stamps: 1200, Fortville: 100 }, 'saint'), ['St. Francis County']);
});

test('a large city comes before a county that matches as well, and a small town after it', () => {
  const cities = { 'Little Flock': 3000, 'Little Rock': 200000 };
  assert.deepEqual(searchAmong(cities, 'little r'), ['Little Rock', 'Little River County']);
  assert.deepEqual(searchAmong(cities, 'little'), ['Little Rock', 'Little River County', 'Little Flock']);
});

test('the name of a county finds that county before a large city that only starts with it', () => {
  assert.deepEqual(searchAmong({ Clarksburg: 50000 }, 'clark'), ['Clark County', 'Clarksburg']);
});
