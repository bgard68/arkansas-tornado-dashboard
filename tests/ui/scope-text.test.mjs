// The sentence beside the headline number must name every active filter.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, sampleData } from './helpers/load-core.mjs';

const data = sampleData();
const index = Core.buildPlaceIndex(data);
const defaults = Core.defaultFilters(data.window);
const city = { type: 'city', id: '0541000' };

function describe(patch = {}, count = 2) {
  const filters = { ...defaults, ...patch };
  return Core.describeScope(count, filters, filters.place === null ? null : index.get(filters.place.id));
}

test('with no filter it names the state and the years', () => {
  assert.equal(describe(), 'tornadoes touched Arkansas, 1977-2026');
  assert.equal(describe({}, 1), 'tornado touched Arkansas, 1977-2026');
  assert.equal(describe({ fromYear: 2011, toYear: 2011 }), 'tornadoes touched Arkansas, 2011');
});

test('a place says how the tornadoes relate to it', () => {
  assert.match(describe({ place: { type: 'county', id: '05119' } }), /^tornadoes recorded in Pulaski County, /);
  assert.match(describe({ place: city }), /^tornadoes listed for Little Rock, /);
  assert.match(describe({ place: city, cityScope: 10 }), /^tornadoes passed within 10 miles of the center of Little Rock, /);
});

test('rating and season or month are added when set', () => {
  assert.equal(describe({ minEf: 2 }), 'tornadoes touched Arkansas, 1977-2026, EF2 or stronger');
  assert.equal(describe({ minEf: 5, period: '4' }), 'tornadoes touched Arkansas, 1977-2026, EF5, April');
  const [season] = Core.SEASONS;
  assert.ok(describe({ period: season.id }).endsWith(', ' + season.label));
});

test('filters count as active only when they change the result', () => {
  const opening = Core.openingFilters(data.window);
  assert.deepEqual(opening, { ...defaults, fromYear: 2024 }, 'the page opens on the last three years');
  assert.equal(Core.openingFilters({ startYear: 2025, endYear: 2026 }).fromYear, 2025, 'never before the data starts');
  assert.equal(Core.hasActiveFilters(opening, data.window), false);
  assert.equal(Core.hasActiveFilters({ ...opening, cityScope: 10 }, data.window), false);
  assert.equal(Core.hasActiveFilters(defaults, data.window), true, 'every year is a choice, and Reset undoes it');
  for (const patch of [{ place: city }, { fromYear: 1990 }, { toYear: 2000 }, { minEf: 0 }, { period: '4' }]) {
    assert.equal(Core.hasActiveFilters({ ...opening, ...patch }, data.window), true, JSON.stringify(patch));
  }
});

test('preliminary rows are counted and their years listed', () => {
  assert.equal(Core.summarize(data.tornadoes).preliminary, 1);
  assert.deepEqual(Core.preliminaryYears(data.tornadoes), [2026]);
  assert.deepEqual(Core.preliminaryYears([]), []);
});
