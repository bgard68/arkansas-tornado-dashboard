import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, idsOf, sampleData } from './helpers/load-core.mjs';

const data = sampleData();
const index = Core.buildPlaceIndex(data);

function filtered(patch) {
  const filters = { ...Core.defaultFilters(data.window), ...patch };
  return idsOf(Core.filterTornadoes(data.tornadoes, filters, index));
}

test('the default filters keep every tornado, unknown ratings included', () => {
  assert.deepEqual(filtered({}), idsOf(data.tornadoes));
});

test('the year range includes both ends', () => {
  assert.deepEqual(filtered({ fromYear: 1999, toYear: 2008 }), ['pulaski-dot', 'split-known']);
});

test('a minimum rating drops weaker and unknown tornadoes', () => {
  assert.deepEqual(filtered({ minEf: 0 }), ['clark-ef4', 'pulaski-dot', 'split-known', 'split-unknown', 'two-counties']);
  assert.deepEqual(filtered({ minEf: 3 }), ['clark-ef4', 'split-known', 'split-unknown']);
});

test('the rating filter uses the whole-track rating, not the Arkansas part', () => {
  assert.ok(filtered({ minEf: 4 }).includes('split-known'));
});

test('a single month or a season can be chosen', () => {
  assert.deepEqual(filtered({ period: '6' }), ['johnson-unknown']);
  assert.deepEqual(filtered({ period: 'winter' }), ['pulaski-dot', 'split-known']);
  assert.deepEqual(filtered({ period: 'spring' }), ['clark-ef4', 'split-unknown', 'two-counties']);
});

test('a county keeps the tornadoes that hit it, including ones that crossed two counties', () => {
  assert.deepEqual(filtered({ place: { type: 'county', id: '05019' } }), ['clark-ef4', 'split-unknown', 'two-counties']);
  assert.deepEqual(filtered({ place: { type: 'county', id: '05119' } }), ['pulaski-dot', 'split-known', 'two-counties']);
});

test('a city defaults to tornadoes that crossed its limits', () => {
  const place = { type: 'city', id: '0501870' };
  assert.deepEqual(filtered({ place }), ['clark-ef4']);
});

test('a city radius measures from the center to the nearest part of the path', () => {
  // The Johnson County path starts about 6.9 miles south of the Clarksville center.
  const place = { type: 'city', id: '0514140' };
  assert.deepEqual(filtered({ place, cityScope: 'limits' }), []);
  assert.deepEqual(filtered({ place, cityScope: 5 }), []);
  assert.deepEqual(filtered({ place, cityScope: 10 }), ['johnson-unknown']);
});

test('filters combine', () => {
  assert.deepEqual(filtered({ place: { type: 'county', id: '05019' }, minEf: 3, fromYear: 2000 }), ['split-unknown']);
});

test('a tornado whose mapped location is unreliable never counts as near a city, but stays in its county', () => {
  const unreliable = data.tornadoes.map((t) => (t.id === 'johnson-unknown' ? { ...t, locationConflict: true } : t));
  const idsFor = (patch) => idsOf(Core.filterTornadoes(unreliable, { ...Core.defaultFilters(data.window), ...patch }, index));
  assert.deepEqual(idsFor({ place: { type: 'city', id: '0514140' }, cityScope: 10 }), []);
  assert.deepEqual(idsFor({ place: { type: 'county', id: '05071' } }), ['johnson-unknown']);
});
