// Checks data/tornado-data.js itself: its shape, and known events against rows copied from the sources.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import '../../assets/js/core.js';
import '../../assets/js/states.js';
import '../../assets/js/validate.js';
import { distanceMiles, roundPath } from '../../scripts/lib/geometry.mjs';
import { OVERRIDES } from '../../scripts/lib/overrides.mjs';
import { deserialize, serialize } from '../../scripts/lib/serialize.mjs';
import { STRUCK_TOWNS, TOWNS_OUTSIDE } from '../../scripts/lib/struck-towns.mjs';
import { epochToCst } from '../../scripts/lib/time.mjs';
import { findRecordProblems } from '../../scripts/lib/validate.mjs';
import { KINGSLAND_ROWS, SPC_ROWS, SURVEY_COUNTY_ROWS, SURVEYS } from './fixtures/source-rows.mjs';

const text = readFileSync(new URL('../../data/tornado-data.js', import.meta.url), 'utf8');
const data = deserialize(text);
const { tornadoes, counties, places, lastNight, window } = data;

const offenders = (list, isGood) => list.filter((item) => !isGood(item)).map((item) => item.id ?? item.geoid ?? item.fips).slice(0, 5);
const all = (list, isGood, message) => assert.deepEqual(offenders(list, isGood), [], message);
const isUnique = (list) => new Set(list).size === list.length;
const figuresOf = ({ ef, inj, fat, lenMi, widYd }) => ({ ef, inj, fat, lenMi, widYd });

const byId = (id) => {
  const found = tornadoes.filter((tornado) => tornado.id === id);
  assert.equal(found.length, 1, `${id} must be listed once`);
  return found[0];
};
const namesOf = (geoids) => geoids.map((geoid) => places.find((place) => place.geoid === geoid).name);
const countyNames = (fipsCodes) => fipsCodes.map((fips) => counties.find((county) => county.fips === fips).name);

// --- The file ------------------------------------------------------------------

test('the page and the build both accept the file', () => {
  assert.deepEqual(globalThis.TornadoCore.validateData(data).problems, []);
  assert.deepEqual(findRecordProblems(data), []);
});

test('the file is in the exact format that the build writes, safe in a script tag and small enough to load', () => {
  assert.ok(serialize(data) === text, 'the file was edited by hand or written by another version');
  assert.doesNotMatch(text, /[<\u2028\u2029\r]/);
  assert.ok(Buffer.byteLength(text) < 3 * 1024 * 1024);
});

test('it covers 50 years with a plausible number of tornadoes in every one of them', () => {
  assert.equal(window.endYear - window.startYear, 49);
  assert.deepEqual([window.start, window.startYear], ['1977-01-01', 1977]);
  assert.ok(tornadoes.length >= 1_600);
  const years = Map.groupBy(tornadoes, ({ year }) => year);
  for (let year = window.startYear; year <= window.endYear; year += 1) assert.ok(years.has(year), `no tornado in ${year}`);
});

test('ids are unique, and records are in time order', () => {
  assert.ok(isUnique(tornadoes.map(({ id }) => id)));
  const moments = tornadoes.map(({ date, time }) => `${date} ${time}`);
  assert.deepEqual(moments, moments.toSorted());
});

test('dates, places and figures are possible', () => {
  all(tornadoes, ({ date, year, month }) => date >= window.start && date <= window.end
    && date.startsWith(`${year}-${String(month).padStart(2, '0')}-`)
    && new Date(`${date}T00:00:00Z`).toISOString().startsWith(date), 'date');
  all(tornadoes, ({ time }) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time), 'time');
  all(tornadoes, ({ path }) => path.every(([lat, lon]) => lat > 31 && lat < 39 && lon > -97 && lon < -87), 'path');
  all(tornadoes, ({ ef }) => Number.isInteger(ef) && ef >= -1 && ef <= 5, 'rating');
  all(tornadoes, ({ widYd }) => widYd === null || widYd > 0, 'width 0 means unknown and must be null');
  all(tornadoes, ({ path, point, geom }) => point === (path.length === 1) && point === (geom === 'point'), 'point');
  all(tornadoes, ({ path }) => path.flat().every((value) => value === Number(value.toFixed(4))), 'four decimals');
});

test('there are 75 counties, at least 490 cities and towns, and every reference leads to one', () => {
  const odd = Array.from({ length: 75 }, (_, index) => `05${String(index * 2 + 1).padStart(3, '0')}`);
  assert.deepEqual(counties.map(({ fips }) => fips), odd);
  assert.ok(isUnique(counties.map(({ name }) => name)));
  assert.ok(places.length >= 490 && isUnique(places.map(({ geoid }) => geoid)));
  const fipsCodes = new Set(odd);
  const geoids = new Set(places.map(({ geoid }) => geoid));
  all(tornadoes, (tornado) => tornado.counties.length > 0 && tornado.counties.every((fips) => fipsCodes.has(fips)), 'counties');
  all(tornadoes, (tornado) => tornado.cities.every((geoid) => geoids.has(geoid)), 'cities');
  all(tornadoes, (tornado) => isUnique(tornado.counties) && isUnique(tornado.cities), 'repeats');
  all(counties, ({ polygons }) => polygons.flat(2).every(([lat, lon]) => lat > 32.9 && lat < 36.6 && lon > -94.7 && lon < -89.6), 'outline');
});

test('Arkansas figures appear only where a tornado crossed a border, and never exceed the whole', () => {
  all(tornadoes, (tornado) => ('ar' in tornado) === tornado.multiState, 'ar');
  all(tornadoes, ({ startState, multiState }) => startState === 'AR' || multiState, 'start state');
  const split = tornadoes.filter(({ ar }) => ar);
  assert.ok(split.length > 50);
  all(split, ({ ar, inj, fat }) => ar.inj <= inj && ar.fat <= fat, 'casualties');
});

test('a record with an unreliable location has a note and no cities', () => {
  const conflicts = tornadoes.filter(({ locationConflict }) => locationConflict);
  all(conflicts, ({ cities, notes }) => cities.length === 0 && notes.length > 0);
});

test('only the current year is preliminary, and only it comes from NCEI or surveys', () => {
  all(tornadoes, ({ year, prelim }) => prelim === (year === window.endYear), 'preliminary');
  all(tornadoes, ({ year, source }) => (source === 'spc') === (year < window.endYear), 'source');
});

test('every source has an https address and the day it was fetched', () => {
  for (const id of ['spc', 'ncei', 'dat', 'iem', 'census-boundaries', 'census-population']) {
    const source = data.sources.find((entry) => entry.id === id);
    assert.ok(source, id);
    assert.match(source.url, /^https:\/\//);
    assert.match(source.retrieved, /^2\d{3}-\d{2}-\d{2}$/);
  }
});

test('the last-night section counts only tornadoes on the list', () => {
  const start = Date.parse(`${lastNight.nightOf}T18:00:00Z`);
  assert.equal(Date.parse(lastNight.windowStart), start);
  assert.equal(Date.parse(lastNight.windowEnd), start + 24 * 3_600_000);
  const inNight = tornadoes.filter(({ date, time }) => {
    const epoch = Date.parse(`${date}T${time}:00-06:00`);
    return epoch >= start && epoch < start + 24 * 3_600_000;
  });
  assert.equal(lastNight.confirmedTornadoes, inNight.length);
  all(lastNight.warnings, ({ counties: named }) => named.length > 0 && named.every((fips) => /^05\d{3}$/.test(fips)));
  assert.ok(Date.parse(lastNight.checkedAt) > start);
});

// --- Known events against the sources' own rows -----------------------------------

const [header, ...lines] = SPC_ROWS.trim().split('\n').map((line) => line.split(','));
const spcRows = lines.map((fields) => Object.fromEntries(header.map((name, index) => [name, fields[index]])));
const spcId = ({ date, om }) => `spc-${date.replaceAll('-', '')}-${om}`;
const spcFigures = (row) => (
  { ef: row.mag === '-9' ? -1 : Number(row.mag), inj: Number(row.inj), fat: Number(row.fat), lenMi: Number(row.len), widYd: Number(row.wid) });

for (const row of spcRows.filter(({ sg }) => sg === '1')) {
  test(`${row.date} ${row.time.slice(0, 5)} is published as SPC records it`, () => {
    const tornado = byId(spcId(row));
    assert.deepEqual([tornado.date, tornado.time, tornado.source], [row.date, row.time.slice(0, 5), 'spc']);
    assert.deepEqual(figuresOf(tornado), spcFigures(row));
    // A survey line may start a little off the recorded point.
    assert.ok(distanceMiles(tornado.path[0], [Number(row.slat), Number(row.slon)]) < 1);
    assert.ok(distanceMiles(tornado.path.at(-1), [Number(row.elat), Number(row.elon)]) < 1);
    const codes = [row.f1, row.f2, row.f3, row.f4].filter((code) => code !== '0').map((code) => `05${code.padStart(3, '0')}`);
    for (const fips of codes) assert.ok(tornado.counties.includes(fips), fips);
  });
}

// --- Reviewed corrections. The tables are read from the code, so a new row is checked at once
// and a data file older than the tables fails. ------------------------------------

/** Published fields that hold a reviewed value; the official counties are checked on their own. */
const REVIEWED_FIELDS = ['date', 'time', 'ef', 'inj', 'fat', 'lenMi', 'widYd', 'path', 'startState', 'ar'];

for (const { id, field, geom, sourceValue, value, note } of OVERRIDES) {
  test(`reviewed: ${id} ${field} has its reviewed value and note`, () => {
    const tornado = byId(id);
    if (field === 'officialCounties') {
      const dropped = sourceValue.filter((fips) => !value.includes(fips));
      for (const fips of value) assert.ok(tornado.counties.includes(fips), `${fips} is missing`);
      for (const fips of dropped) assert.ok(!tornado.counties.includes(fips), `${fips} is still listed`);
    } else {
      assert.ok(REVIEWED_FIELDS.includes(field), `${field} is new: check it here too`);
      assert.deepEqual(tornado[field], field === 'path' ? roundPath(value, 4) : value);
    }
    if (geom) assert.equal(tornado.geom, geom);
    if (note) assert.ok(tornado.notes?.includes(note), `note missing: ${note}`);
  });
}

for (const { id, geoid, name, note } of STRUCK_TOWNS) {
  test(`reviewed: ${id} lists ${name}, with the note that says why`, () => {
    const tornado = byId(id);
    assert.ok(tornado.cities.includes(geoid), `${name} is not listed`);
    assert.deepEqual(namesOf([geoid]), [name]);
    assert.ok(tornado.notes?.includes(note), `note missing: ${note}`);
  });
}

for (const { id, geoid, name, note } of TOWNS_OUTSIDE) {
  test(`reviewed: ${id} does not list ${name}, with the note that says why`, () => {
    const tornado = byId(id);
    assert.deepEqual(namesOf([geoid]), [name]);
    assert.ok(!tornado.cities.includes(geoid), `${name} is still listed`);
    assert.ok(tornado.notes?.includes(note), `note missing: ${note}`);
  });
}

const [surveyHeader,...surveyLines] = SURVEY_COUNTY_ROWS.trim().split('\n').map((line) => line.split(','));
const surveyRows = surveyLines.map((fields) => Object.fromEntries(surveyHeader.map((name, index) => [name, fields[index]])));

for (const rows of Map.groupBy(surveyRows, ({ om }) => om.split('-')[0]).values()) {
  const id = spcId(rows[0]);
  test(`reviewed: ${id} has a county from its survey line, and the note says so`, () => {
    const codes = rows.flatMap((row) => [row.f1, row.f2, row.f3, row.f4]).filter((code) => code !== '0');
    const listed = codes.map((code) => `05${code.padStart(3, '0')}`);
    const tornado = byId(id);
    const added = tornado.counties.filter((fips) => !listed.includes(fips));
    assert.equal(tornado.geom, 'survey');
    assert.ok(added.length > 0, 'no county was added');
    const note = tornado.notes?.find((text) => text.includes('The NWS survey line also crosses')) ?? '';
    for (const name of countyNames(added)) assert.ok(note.includes(name), `${name} has no note`);
  });
}

test('a note about a county from a survey line accounts for exactly the counties published', () => {
  const pattern = /^(?:SPC|NCEI) lists only (.+)\. The NWS survey line also crosses (.+)\.$/;
  const noted = tornadoes.flatMap((tornado) => (tornado.notes ?? [])
    .filter((note) => note.includes('survey line also crosses')).map((note) => ({ tornado, note })));
  assert.ok(noted.length > 0, 'no published note names a county added by a survey line');
  for (const { tornado, note } of noted) {
    const [, listed, added] = note.match(pattern) ?? assert.fail(`${tornado.id}: ${note}`);
    assert.equal(tornado.geom, 'survey', tornado.id);
    assert.deepEqual([...listed.split(', '), ...added.split(', ')].sort(), countyNames(tornado.counties).sort(), tornado.id);
  }
});

test('2014-04-27: the EF4 with 16 deaths hit Mayflower and Vilonia', () => {
  const tornado = byId('spc-20140427-1404271806-01');
  assert.deepEqual([tornado.ef, tornado.fat], [4, 16]);
  assert.deepEqual(countyNames(tornado.counties), ['Faulkner', 'Pulaski', 'White']);
  const cities = namesOf(tornado.cities);
  assert.ok(cities.includes('Mayflower') && cities.includes('Vilonia'), cities.join());
});

test('2021-12-10: 8 deaths on the whole track, 2 of them in Arkansas', () => {
  const [whole, segment] = spcRows.filter(({ om }) => om.startsWith('2112101907'));
  const tornado = byId(spcId(whole));
  assert.equal(tornado.multiState, true);
  assert.deepEqual([tornado.fat, tornado.ar.fat], [8, 2]);
  assert.deepEqual(tornado.ar, spcFigures(segment));
  assert.deepEqual(countyNames(tornado.counties), ['Craighead', 'Mississippi']);
  assert.equal(tornadoes.filter(({ date, fat }) => date === '2021-12-10' && fat > 0).length, 1);
});

test('2026-12-06: the EF3 at Siloam Springs came from Oklahoma, injured 36 and killed nobody', () => {
  const survey = SURVEYS.siloamSprings;
  const tornado = byId(`dat-${survey.objectid}`);
  const { date, time } = epochToCst(survey.starttime);
  assert.deepEqual([date, time], ['2026-12-06', '00:25']);
  assert.deepEqual([tornado.date, tornado.time, tornado.source, tornado.prelim], [date, time, 'dat', true]);
  assert.deepEqual(figuresOf(tornado), { ef: 3, inj: 36, fat: 0, lenMi: survey.length, widYd: survey.width });
  assert.deepEqual([tornado.startState, tornado.multiState, tornado.ar], ['OK', true, null]);
  assert.deepEqual(countyNames(tornado.counties), ['Benton']);
  assert.ok(namesOf(tornado.cities).includes('Siloam Springs'));
  assert.ok(distanceMiles(tornado.path[0], [survey.startlat, survey.startlon]) < 0.1);
  assert.ok(distanceMiles(tornado.path.at(-1), [survey.endlat, survey.endlon]) < 0.1);
});

test('2026-03-11: Kingsland is one tornado at 05:57 CST, the time of its survey, not NCEI\'s 07:57', () => {
  const survey = SURVEYS.kingsland;
  const tornado = byId(`ncei-${KINGSLAND_ROWS[0].EVENT_ID}`);
  assert.deepEqual(epochToCst(survey.starttime), { date: '2026-03-11', time: '05:57' });
  assert.deepEqual([tornado.date, tornado.time], ['2026-03-11', '05:57']);
  const miles = KINGSLAND_ROWS.reduce((sum, row) => sum + Number(row.TOR_LENGTH), 0);
  assert.deepEqual(figuresOf(tornado), { ef: 1, inj: 0, fat: 0, lenMi: Number(miles.toFixed(2)), widYd: 200 });
  assert.deepEqual(tornado.counties, KINGSLAND_ROWS.map((row) => `05${row.CZ_FIPS.padStart(3, '0')}`).toSorted());
  assert.match(tornado.notes.join(' '), /07:57/);
  for (const row of KINGSLAND_ROWS.slice(1)) assert.ok(!tornadoes.some(({ id }) => id === `ncei-${row.EVENT_ID}`));
  const near = tornadoes.filter(({ date, path }) => date === '2026-03-11' && distanceMiles(path[0], [survey.startlat, survey.startlon]) < 5);
  assert.equal(near.length, 1, 'the survey must not appear as a second tornado');
});
