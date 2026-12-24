import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, sampleData } from './helpers/load-core.mjs';

const index = Core.buildPlaceIndex(sampleData());
const search = (text, limit) => Core.searchPlaces(index, text, limit).map(({ label, detail }) => `${label} | ${detail}`);

test('a county and a city with similar names are told apart', () => {
  assert.deepEqual(search('clark'), ['Clark County | County', 'Clarksville | City in Johnson County']);
});

test('an exact name comes first', () => {
  assert.equal(search('Clarksville')[0], 'Clarksville | City in Johnson County');
  assert.equal(search('clark county')[0], 'Clark County | County');
});

test('search ignores case, punctuation and extra spaces', () => {
  assert.deepEqual(search('  LITTLE   rock. '), ['Little Rock | City in Pulaski County']);
});

test('later words and inner text also match, after better matches', () => {
  assert.deepEqual(search('rock'), ['Little Rock | City in Pulaski County']);
  assert.deepEqual(search('delph'), ['Arkadelphia | City in Clark County']);
});

test('an empty search offers the largest cities', () => {
  assert.deepEqual(search('', 2), ['Little Rock | City in Pulaski County', 'Arkadelphia | City in Clark County']);
});

test('nothing matches unknown text, and text is not treated as a pattern', () => {
  assert.deepEqual(search('zzz'), []);
  assert.deepEqual(search('.*(['), search(''));
});

test('a town is called a town', () => {
  assert.deepEqual(search('small'), ['Smalltown | Town in Clark County']);
});

test('a county name that already ends in County is not doubled', () => {
  const data = sampleData();
  data.counties[0].name = 'Clark County';
  assert.equal(Core.buildPlaceIndex(data).get('05019').label, 'Clark County');
});

test('better matches come first even when they are smaller, then larger cities', () => {
  const data = sampleData();
  const names = { '0501870': ['Lakeview', 10], '0514140': ['Lake City', 500], '0541000': ['Salt Lake', 9000], '0549999': ['Blakely', 99999] };
  for (const place of data.places) [place.name, place.pop] = names[place.geoid];
  const found = Core.searchPlaces(Core.buildPlaceIndex(data), 'lake').map(({ label }) => label);
  assert.deepEqual(found, ['Lake City', 'Lakeview', 'Salt Lake', 'Blakely']);
});
