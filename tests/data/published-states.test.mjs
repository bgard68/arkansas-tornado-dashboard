// Checks the data files in assets/data/ themselves, one per state other than Arkansas.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import '../../assets/js/core.js';
import '../../assets/js/states.js';
import '../../assets/js/validate.js';
import { roundPath } from '../../scripts/lib/geometry.mjs';
import { deserialize, serialize } from '../../scripts/lib/serialize.mjs';
import { ARKANSAS, STATE_CODES, stateProfile } from '../../scripts/lib/states.mjs';
import { findRecordProblems } from '../../scripts/lib/validate.mjs';

const REPO = new URL('../../', import.meta.url);
const read = (state) => readFileSync(new URL(state.output, REPO), 'utf8');
const MB = 1024 * 1024;

/** Counties, places in the 2024 Census lists, and one place readers will look for. */
const EXPECTED = {
  LA: [64, 304, 'New Orleans'], MS: [82, 300, 'Jackson'], MO: [115, 948, 'St. Louis'],
  OK: [77, 599, 'Moore'], TN: [95, 345, 'Nashville'], TX: [254, 1228, 'Dallas'],
};

/** Tornadoes everyone knows: state, date, rating, deaths in the whole track, and a county hit. */
const KNOWN = [
  ['OK', '1999-05-03', 5, 36, 'Cleveland'], ['OK', '2013-05-20', 5, 24, 'Cleveland'], ['MO', '2011-05-22', 5, 158, 'Jasper'],
  ['TX', '1997-05-27', 5, 27, 'Williamson'], ['TX', '1979-04-10', 4, 42, 'Wichita'], ['TN', '2020-03-03', 4, 19, 'Putnam'],
  ['MS', '2011-04-27', 5, 23, 'Monroe'], ['MS', '2023-03-24', 4, 17, 'Sharkey'],
  ['MS', '2026-05-06', 3, 0, 'Lincoln'],
];

const files = new Map(STATE_CODES.filter((code) => code !== 'AR').map((code) => {
  const state = stateProfile(code);
  const text = read(state);
  return [code, { state, text, data: deserialize(text) }];
}));

test('there is one file per state, one roads file per state, and nothing else in the folder', () => {
  const tornadoFiles = [...files.values()].map(({ state }) => state.output.split('/').at(-1));
  const roadsFiles = STATE_CODES.map((code) => `roads-${code.toLowerCase()}.js`);
  assert.deepEqual(readdirSync(new URL('assets/data/', REPO)).sort(), [...tornadoFiles, ...roadsFiles].sort());
});

for (const [code, { state, text, data }] of files) {
  const { tornadoes, counties, places, window } = data;
  const own = state.shareKey;
  const offenders = (list, isGood) => list.filter((item) => !isGood(item)).map(({ id }) => id).slice(0, 5);
  const all = (isGood, message) => assert.deepEqual(offenders(tornadoes, isGood), [], message);

  test(`${state.name}: the page and the build both accept the file, which names its state`, () => {
    assert.equal(data.state, code);
    assert.deepEqual(globalThis.TornadoCore.validateData(data).problems, []);
    assert.deepEqual(findRecordProblems(data, state), []);
  });

  test(`${state.name}: the file is as the build writes it, safe in a script and small enough to load`, () => {
    assert.ok(serialize(data) === text, 'the file was edited by hand or written by another version');
    assert.doesNotMatch(text, /[<\u2028\u2029\r]/);
    assert.ok(Buffer.byteLength(text) < (code === 'TX' ? 7 : 3) * MB);
  });

  test(`${state.name}: every county and place is there, and every reference leads to one`, () => {
    const [countyCount, placeCount, city] = EXPECTED[code];
    assert.deepEqual([counties.length, places.length], [countyCount, placeCount]);
    assert.equal(new Set(counties.map(({ name }) => name)).size, countyCount, 'county names differ');
    assert.ok(places.some(({ name }) => name === city), city);
    const known = new Set([...counties.map(({ fips }) => fips), ...places.map(({ geoid }) => geoid)]);
    all((tornado) => tornado.counties.length > 0 && [...tornado.counties, ...tornado.cities].every((id) => known.has(id)), 'references');
  });

  test(`${state.name}: 50 years without a gap, in time order, each tornado once`, () => {
    assert.deepEqual([window.startYear, window.endYear], [1977, 2026]);
    assert.equal(new Set(tornadoes.map(({ year }) => year)).size, 50);
    assert.equal(new Set(tornadoes.map(({ id }) => id)).size, tornadoes.length);
    const moments = tornadoes.map(({ date, time }) => `${date} ${time}`);
    assert.deepEqual(moments, moments.toSorted());
    assert.ok(tornadoes.length >= state.minimums.tornadoes);
  });

  test(`${state.name}: its own share stands under its own code and never exceeds the whole`, () => {
    all((tornado) => (own in tornado) === tornado.multiState && !('ar' in tornado), 'field');
    all((tornado) => tornado.startState === code || tornado.multiState, 'start state');
    all(({ inj, fat, [own]: share }) => !share || (share.inj <= inj && share.fat <= fat), 'casualties');
  });

  test(`${state.name}: an unreliable location has a note and no cities, and only 2026 is preliminary`, () => {
    all(({ locationConflict, cities, notes }) => !locationConflict || (cities.length === 0 && notes.length > 0), 'conflict');
    all(({ prelim, source, year }) => prelim === (year === 2026) && (source === 'spc') === (year < 2026), 'preliminary');
  });

  for (const { id, field, sourceValue, value, note } of state.overrides) {
    test(`${state.name}: ${id} ${field} has its reviewed value and note`, () => {
      const tornado = tornadoes.find((entry) => entry.id === id);
      assert.ok(tornado, 'missing');
      if (field === 'officialCounties') {
        for (const fips of value) assert.ok(tornado.counties.includes(fips), `${fips} is missing`);
        for (const fips of sourceValue.filter((entry) => !value.includes(entry))) assert.ok(!tornado.counties.includes(fips), fips);
      } else {
        assert.deepEqual(tornado[field], field === 'path' ? roundPath(value, 4) : value);
      }
      if (note) assert.ok(tornado.notes?.includes(note), 'note missing');
    });
  }
}

for (const [code, date, ef, deaths, county] of KNOWN) {
  test(`${code} ${date}: the EF${ef} with ${deaths} deaths is there, in ${county}`, () => {
    const { data } = files.get(code);
    const { fips } = data.counties.find(({ name }) => name === county);
    const found = data.tornadoes.filter((entry) => entry.date === date && entry.ef === ef && entry.fat === deaths && entry.counties.includes(fips));
    assert.equal(found.length, 1);
  });
}

test('county rows of 2026 that belong together are one tornado, and a separate one stays separate', () => {
  const find = (code, id) => files.get(code).data.tornadoes.find((entry) => entry.id === id);
  const long = find('MS', 'ncei-1343968');
  assert.deepEqual([long.ef, long.inj, long.lenMi, long.counties.length], [3, 23, 79.86, 5]);
  assert.deepEqual(find('TN', 'ncei-1374933').counties, ['47007', '47035']);
  assert.ok(find('MS', 'ncei-1324378') && find('MS', 'ncei-1324386'));
  assert.deepEqual(find('MS', 'spc-20200624-2006241141-01').counties, ['28047']);
});

test('a tornado that crossed a border has the same figures in the file of every state it hit', () => {
  const seen = new Map();
  let shared = 0;
  const every = [...files.values(), { data: deserialize(read(ARKANSAS)) }];
  for (const { data } of every) {
    for (const { id, date, time, ef, inj, fat, lenMi, widYd, startState } of data.tornadoes.filter((entry) => entry.multiState)) {
      const facts = { date, time, ef, inj, fat, lenMi, widYd, startState };
      if (seen.has(id)) {
        shared += 1;
        assert.deepEqual(facts, seen.get(id), id);
      }
      seen.set(id, facts);
    }
  }
  assert.ok(shared > 100, `only ${shared} records were compared`);
});
