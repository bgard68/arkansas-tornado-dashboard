import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, sampleData } from './helpers/load-core.mjs';

const data = sampleData();
const index = Core.buildPlaceIndex(data);
const byId = (id) => data.tornadoes.find((tornado) => tornado.id === id);

test('totals count the Arkansas part of a multi-state tornado when it is known', () => {
  const summary = Core.summarize([byId('split-known')]);
  assert.equal(summary.deaths, 2);
  assert.equal(summary.injuries, 5);
  assert.equal(summary.withoutSplit, 0);
});

test('totals fall back to the whole track when there is no split, and say how many did', () => {
  const summary = Core.summarize([byId('split-unknown'), byId('clark-ef4')]);
  assert.equal(summary.deaths, 7);
  assert.equal(summary.injuries, 110);
  assert.equal(summary.withoutSplit, 1);
});

test('the summary covers every tornado and uses whole-track ratings', () => {
  const summary = Core.summarize(data.tornadoes);
  assert.equal(summary.count, 6);
  assert.equal(summary.strong, 4);
  assert.equal(summary.deaths, 6 + 0 + 2 + 1);
  assert.equal(summary.injuries, 100 + 3 + 5 + 10);
  assert.equal(summary.latest.id, 'two-counties');
});

test('when two tornadoes share the top rating the more recent one is shown', () => {
  assert.equal(Core.summarize(data.tornadoes).strongest.id, 'split-known');
});

test('an empty selection and one with only unknown ratings have no strongest tornado', () => {
  assert.deepEqual(Core.summarize([]), {
    count: 0, strong: 0, deaths: 0, injuries: 0, latest: null, strongest: null, withoutSplit: 0, preliminary: 0,
  });
  assert.equal(Core.summarize([byId('johnson-unknown')]).strongest, null);
});

test('yearly counts include years with no tornadoes', () => {
  const rows = Core.countByYear(data.tornadoes, 1996, 1999);
  assert.deepEqual(rows.map(({ year, count }) => [year, count]), [[1996, 0], [1997, 1], [1998, 0], [1999, 1]]);
});

test('monthly counts cover all twelve months and add up', () => {
  const rows = Core.countByMonth(data.tornadoes);
  assert.equal(rows.length, 12);
  assert.equal(rows.reduce((sum, { count }) => sum + count, 0), data.tornadoes.length);
  assert.equal(rows[3].count, 2);
});

test('a county ranking counts a tornado once in each county it hit', () => {
  const rows = Core.rankPlaces(data.tornadoes, 'counties', index);
  const clark = rows.find(({ id }) => id === '05019');
  assert.deepEqual(clark, {
    id: '05019', label: 'Clark County', count: 3, strong: 2, deaths: 7, injuries: 110,
  });
  const pulaski = rows.find(({ id }) => id === '05119');
  assert.equal(pulaski.count, 3);
  assert.equal(pulaski.deaths, 2);
});

test('a city ranking leaves out cities that were not hit', () => {
  const rows = Core.rankPlaces(data.tornadoes, 'cities', index);
  assert.deepEqual(rows.map(({ label }) => label).sort(), ['Arkadelphia', 'Little Rock']);
});

test('the later tornado wins a rating tie in either list order', () => {
  const pair = [byId('clark-ef4'), byId('split-known')];
  assert.equal(Core.summarize(pair).strongest.id, 'split-known');
  assert.equal(Core.summarize([...pair].reverse()).strongest.id, 'split-known');
});

test('on one date the later time is the most recent, in either list order', () => {
  const early = { ...byId('two-counties'), id: 'early', time: '03:10' };
  const late = { ...early, id: 'late', time: '21:05' };
  assert.equal(Core.summarize([early, late]).latest.id, 'late');
  assert.equal(Core.summarize([late, early]).latest.id, 'late');
});
