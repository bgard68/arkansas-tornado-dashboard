// The seven data files side by side, as the page for all states joins them. It fails when one
// state was refreshed without the others, because that page would then show an error.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Core } from '../ui/helpers/load-core.mjs';
import { deserialize } from '../../scripts/lib/serialize.mjs';
import { STATE_CODES, stateProfile } from '../../scripts/lib/states.mjs';

const files = STATE_CODES.map((code) => (
  { code, own: stateProfile(code).shareKey, data: deserialize(readFileSync(new URL(`../../${stateProfile(code).output}`, import.meta.url), 'utf8')) }));
const joined = Core.joinStates(files.map(({ data }) => data));
Core.showState('ALL');

/** Counted again from the files, without the page's code: one entry per tornado, its shares added up. */
function recount() {
  const byId = new Map();
  for (const { own, data } of files) {
    for (const tornado of data.tornadoes) {
      const entry = byId.get(tornado.id) ?? { tornado, shares: [] };
      if (tornado.multiState) entry.shares.push(tornado[own]);
      byId.set(tornado.id, entry);
    }
  }
  const total = { count: byId.size, strong: 0, deaths: 0, injuries: 0 };
  for (const { tornado, shares } of byId.values()) {
    const isWhole = shares.length === 0 || shares.includes(null);
    const add = (field) => (isWhole ? tornado[field] : Math.min(tornado[field], shares.reduce((sum, part) => sum + part[field], 0)));
    total.strong += tornado.ef >= 2 ? 1 : 0;
    total.deaths += add('fat');
    total.injuries += add('inj');
  }
  return total;
}

/** SPC tornadoes of each state, with their entries of counties and of cities. SPC's list only changes once a year. */
const SPC_COUNTS = {
  AR: [1664, 1993, 710],
  LA: [2008, 2222, 587],
  MS: [2321, 2801, 721],
  MO: [1972, 2270, 721],
  OK: [3102, 3462, 1055],
  TN: [1184, 1387, 606],
  TX: [6796, 7182, 1800],
};
/** SPC tornadoes that are in more than one file. */
const SPC_SHARED = {
  'AR+LA': 13,
  'AR+OK': 30,
  'AR+OK+TX': 1,
  'AR+TX': 4,
  'AR+MO': 13,
  'AR+TN': 5,
  'AR+MS': 5,
  'AR+MO+TN': 1,
  'LA+TX': 19,
  'LA+MS': 18,
  'MS+TN': 6,
  'MO+OK': 6,
  'MO+TN': 2,
  'OK+TX': 30,
};

test('no SPC tornado, county or city is missing from any file, nor a border tornado from one of its files', () => {
  const statesOf = new Map();
  const counts = {};
  for (const { code, data } of files) {
    const listed = data.tornadoes.filter(({ source }) => source === 'spc');
    const entries = (field) => listed.reduce((total, tornado) => total + tornado[field].length, 0);
    counts[code] = [listed.length, entries('counties'), entries('cities')];
    for (const { id } of listed) statesOf.set(id, [...(statesOf.get(id) ?? []), code]);
  }
  assert.deepEqual(counts, SPC_COUNTS);
  const shared = Object.groupBy([...statesOf.values()].filter((codes) => codes.length > 1), (codes) => codes.join('+'));
  assert.deepEqual(Object.fromEntries(Object.entries(shared).map(([codes, { length }]) => [codes, length])), SPC_SHARED);
});

test('the totals of all states equal a separate count from the files', () => {
  const { count, strong, deaths, injuries } = Core.summarize(joined.tornadoes);
  assert.deepEqual({ count, strong, deaths, injuries }, recount());
  assert.ok(count < files.reduce((sum, { data }) => sum + data.tornadoes.length, 0), 'some tornadoes are in two files');
});

test('no county or place is lost or doubled, and every reference leads to one', () => {
  const ids = [...joined.counties.map(({ fips }) => fips), ...joined.places.map(({ geoid }) => geoid)];
  assert.equal(ids.length, files.reduce((sum, { data }) => sum + data.counties.length + data.places.length, 0));
  const known = new Set(ids);
  assert.equal(known.size, ids.length);
  assert.ok(joined.tornadoes.every(({ counties, cities }) => [...counties, ...cities].every((id) => known.has(id))));
  assert.ok(ids.every((id) => Core.stateOfPlace(id)));
});

test('with its state, no two counties have the same name', () => {
  const labels = Core.buildPlaceIndex(joined).counties.map(({ label }) => label);
  assert.equal(new Set(labels).size, labels.length);
});

test('the borders of each state form closed lines', () => {
  for (const { code, data } of files) {
    const lines = Core.outlineOf(data.counties.flatMap(({ polygons }) => polygons));
    assert.ok(lines.length > 0 && lines.every((line) => String(line[0]) === String(line.at(-1))), code);
  }
});

// The joined records would not do: they count harm on both sides of the border.
test('a state in focus on the page with all states has the figures of its own file', () => {
  const open = Core.createScopes(joined, new Map(Core.STATES.map((state) => [state, files.find(({ code }) => code === state.code).data])));
  for (const state of Core.STATES) {
    const { own, data } = files.find(({ code }) => code === state.code);
    const scope = open(state);
    const { count, strong, deaths, injuries } = Core.summarize(scope.data.tornadoes);
    const total = (field) => data.tornadoes.reduce((sum, tornado) => {
      const part = tornado.multiState && tornado[own] !== null ? tornado[own] : tornado;
      return sum + part[field];
    }, 0);
    assert.deepEqual([count, strong, deaths, injuries],
      [data.tornadoes.length, data.tornadoes.filter(({ ef }) => ef >= 2).length, total('fat'), total('inj')], state.code);
    assert.ok(data.tornadoes.every(({ id }) => scope.recordOf({ id })), state.code);
  }
  Core.showState('ALL');
  assert.equal(Core.summarize(open(Core.ALL_STATES).data.tornadoes).count, joined.tornadoes.length);
});
