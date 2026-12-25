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
