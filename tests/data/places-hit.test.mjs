import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceMiles } from '../../scripts/lib/geometry.mjs';
import { assignPlaces, wholeDegreeShifts } from '../../scripts/lib/places-hit.mjs';
import { createReport } from '../../scripts/lib/report.mjs';
import { addStruckTowns, removeTownsOutside, STRUCK_TOWNS, TOWNS_OUTSIDE } from '../../scripts/lib/struck-towns.mjs';
import { ofKind, tornadoRecord } from './helpers/fixtures.mjs';
import { createWorld } from './helpers/world.mjs';

// On is crossed by the line at 34.1; Near starts 0.0007 degrees (0.048 miles) north of it.
const ON = { geoid: '0500001', name: 'On', south: 34.09, west: -93.88 };
const NEAR = { geoid: '0500002', name: 'Near', south: 34.1007, west: -93.84 };
const EAST = { geoid: '0500003', name: 'East', south: 34.09, west: -93.78 };
const world = createWorld([ON, NEAR, EAST]);

function assign(changes) {
  const report = createReport();
  return { ...assignPlaces(tornadoRecord(changes), world, report), report };
}

const LINE = [[34.1, -93.9], [34.1, -93.82]];
/** From county 1 well into county 3, through East. */
const LONG = [[34.1, -93.9], [34.1, -93.7]];

test('official counties decide; a drawn line through another county does not add it', () => {
  const { counties, report } = assign({ path: LONG, officialCounties: ['05001'] });
  assert.deepEqual(counties, ['05001']);
  assert.deepEqual(ofKind(report, 'county-path-only').map(({ county }) => county), ['County 3']);
});

test('a surveyed line well inside another county adds it to the official ones, with a note', () => {
  const { counties, notes } = assign({ path: LONG, geom: 'survey', officialCounties: ['05001'] });
  assert.deepEqual(counties, ['05001', '05003']);
  assert.equal(notes.length, 1);
  assert.match(notes[0], /County 3\b/);
});

/** A survey line from county 1 that ends this many miles inside county 3. */
function surveyEnding(miles, changes = {}) {
  const milesPerDegree = distanceMiles([34.1, -93.8], [34.1, -92.8]);
  const path = [[34.1, -93.9], [34.1, -93.8 + miles / milesPerDegree]];
  const { counties, notes = [], report } = assign({ path, geom: 'survey', officialCounties: ['05001'], ...changes });
  return { isAdded: counties.includes('05003'), notes: notes.filter((note) => /County 3\b/.test(note)), counties, report };
}
const NAMED = { narrativeCounties: ['05003'] };

test('a survey line adds a county on its own from half a mile inside, and not just under', () => {
  assert.equal(surveyEnding(0.49).isAdded, false);
  assert.equal(surveyEnding(0.500001).isAdded, true);
  assert.equal(surveyEnding(0.51).isAdded, true);
});

test('between 0.1 and 0.5 miles the NCEI narrative must name that county', () => {
  for (const miles of [0.11, 0.3, 0.49]) {
    assert.equal(surveyEnding(miles).isAdded, false, `${miles} miles, not named`);
    assert.equal(surveyEnding(miles, { narrativeCounties: ['05005'] }).isAdded, false, `${miles} miles, another county named`);
    assert.equal(surveyEnding(miles, NAMED).isAdded, true, `${miles} miles, named`);
  }
});

test('under 0.1 miles a survey line never adds a county, named or not', () => {
  for (const miles of [0.02, 0.09]) {
    assert.equal(surveyEnding(miles).isAdded, false, `${miles} miles`);
    assert.equal(surveyEnding(miles, NAMED).isAdded, false, `${miles} miles, named`);
  }
});

test('the narrative alone never adds a county, neither one the survey misses nor for a drawn line', () => {
  assert.deepEqual(surveyEnding(1, { narrativeCounties: ['05007'] }).counties, ['05001', '05003']);
  for (const geom of ['line', 'segments']) assert.deepEqual(surveyEnding(1, { ...NAMED, geom }).counties, ['05001'], geom);
});

test('every county a survey adds has its own note, and one that is not added has none', () => {
  for (const miles of [0.05, 0.3, 0.49, 0.51, 3]) {
    for (const changes of [{}, NAMED]) {
      const { isAdded, notes } = surveyEnding(miles, { notes: ['Earlier note.'], ...changes });
      assert.equal(notes.length, isAdded ? 1 : 0, `${miles} miles ${JSON.stringify(changes)}`);
    }
  }
  const { counties, notes } = assign({
    path: [[34.1, -93.9], [34.1, -93.5]], geom: 'survey', officialCounties: ['05001'], notes: ['Earlier note.'],
  });
  assert.deepEqual(counties, ['05001', '05003', '05005']);
  assert.equal(notes[0], 'Earlier note.');
  for (const name of [/County 3\b/, /County 5\b/]) assert.ok(notes.some((note) => name.test(note)), String(name));
});

test('a survey line that stays in the official counties adds no note', () => {
  assert.deepEqual(assign({ path: LINE, geom: 'survey' }).notes ?? [], []);
});

test('miles inside a county are miles, however closely the survey points are spaced', () => {
  const milesPerDegree = distanceMiles([34.1, -93.8], [34.1, -92.8]);
  const at = (miles) => [34.1, -93.8 + miles / milesPerDegree];
  const dense = (from, to) => Array.from({ length: 101 }, (_, index) => at(from + ((to - from) * index) / 100));
  const added = (path) => assign({ path, geom: 'survey', officialCounties: ['05001'] }).counties.includes('05003');
  assert.equal(added([at(-6), ...dense(0, 0.3)]), false, '0.3 miles inside, many points there');
  assert.equal(added([...dense(-1, -0.01), at(0.6)]), true, '0.6 miles inside, many points outside');
  assert.equal(added([at(-0.435), at(0.485)]), false, '0.485 miles inside, a short line');
});

test('without official counties the line decides, crossed counties included', () => {
  const path = [[34.1, -93.9], [34.1, -93.5]];
  assert.deepEqual(assign({ path, geom: 'survey', officialCounties: [] }).counties, ['05001', '05003', '05005']);
  assert.deepEqual(assign({ path: [[34.1, -93.9]], geom: 'point', officialCounties: [] }).counties, ['05001']);
});

test('an official county the line misses by a little is kept and reported', () => {
  const { counties, report } = assign({ path: LINE, officialCounties: ['05003', '05001'] });
  assert.deepEqual(counties, ['05001', '05003']);
  assert.deepEqual(ofKind(report, 'county-official-only').map(({ county }) => county), ['County 3']);
});

test('a county code that does not exist stops the build', () => {
  assert.throws(() => assign({ officialCounties: ['05999'] }), /unknown county 05999/);
});

test('a city counts when its limits lie within half the recorded width of the path', () => {
  assert.deepEqual(assign({ path: LINE, widYd: 200 }).cities, ['0500001', '0500002'], '100 yards reach 0.057 miles');
  assert.deepEqual(assign({ path: LINE, widYd: 160 }).cities, ['0500001'], '80 yards reach 0.045 miles');
});

test('without a recorded width only a city the line touches counts', () => {
  assert.deepEqual(assign({ path: LINE, widYd: null }).cities, ['0500001']);
});

test('a tornado with one known location hits the city around that point', () => {
  const point = (lat, lon, widYd = null) => assign({ path: [[lat, lon]], geom: 'point', widYd }).cities;
  assert.deepEqual(point(34.1, -93.87), ['0500001']);
  assert.deepEqual(point(34.12, -93.87), []);
  assert.deepEqual(point(34.1, -93.83, 200), ['0500002']);
});

test('a city in none of the counties hit is left out and reported', () => {
  const { cities, report } = assign({ path: LONG, officialCounties: ['05001'], widYd: null });
  assert.deepEqual(cities, ['0500001']);
  assert.match(ofKind(report, 'city-dropped')[0].reason, /East/);
});

test('a record drawn far from its official county gets no cities, a flag and a note', () => {
  const record = assign({ path: LINE, officialCounties: ['05009'], widYd: 200, notes: ['Earlier note.'] });
  assert.equal(record.locationConflict, true);
  assert.deepEqual(record.cities, []);
  assert.deepEqual(record.counties, ['05009'], 'the official code is kept, not the county it is drawn in');
  assert.equal(record.notes[0], 'Earlier note.');
  assert.match(record.notes[1], /location is unreliable.*County 9/);
  assert.equal(ofKind(record.report, 'location-conflict').length, 1);
  assert.equal(assign({ path: LINE }).locationConflict, undefined);
});

test('a whole-degree typing error is recognised by the shift that fits every named county', () => {
  const [first, second] = world.counties;
  const path = [[36.1, -93.9], [36.1, -93.7]];
  assert.deepEqual(wholeDegreeShifts(path, [first, second]), [[-2, 0]]);
  assert.deepEqual(wholeDegreeShifts([[34.5, -90.5]], [first]), []);
});

// --- Towns named by an official account ----------------------------------------

const table = [{ id: 'spc-20260307-1', geoid: '0500003', name: 'East', evidence: 'Account of the event.' }];
const placed = (changes) => [{ ...tornadoRecord(), counties: ['05001', '05003'], cities: ['0500001'], ...changes }];

test('a cited town is added to its tornado and reported with the evidence', () => {
  const report = createReport();
  const [tornado] = addStruckTowns(placed(), world.places, report, table);
  assert.deepEqual(tornado.cities, ['0500001', '0500003']);
  assert.deepEqual(ofKind(report, 'city-added').map(({ city, reason }) => [city, reason]), [['East', 'Account of the event.']]);
});

test('a row of the town table that no longer fits stops the build', () => {
  const add = (tornadoes, rows) => () => addStruckTowns(tornadoes, world.places, createReport(), rows);
  assert.throws(add(placed({ id: 'spc-20260307-2' }), table), /unknown/);
  assert.throws(add(placed(), [{ ...table[0], name: 'Easton' }]), /unknown/);
  assert.throws(add(placed(), [{ ...table[0], geoid: '0599999' }]), /unknown/);
  assert.throws(add(placed({ cities: ['0500003'] }), table), /already hits East/);
  assert.throws(add(placed({ counties: ['05001'] }), table), /in no county hit/);
});

test('the note of a cited town follows the earlier notes, word for word', () => {
  const [tornado] = addStruckTowns(
    placed({ notes: ['Earlier note.'] }), world.places, createReport(), [{ ...table[0], note: 'The account names East.' }]);
  assert.deepEqual(tornado.notes, ['Earlier note.', 'The account names East.']);
});

test('two rows for one tornado add both towns, and a wrong second row stops the build', () => {
  const near = { ...table[0], geoid: '0500002', name: 'Near' };
  const [tornado] = addStruckTowns(placed(), world.places, createReport(), [table[0], near]);
  assert.deepEqual(tornado.cities, ['0500001', '0500002', '0500003']);
  assert.throws(() => addStruckTowns(placed(), world.places, createReport(), [table[0], { ...near, name: 'Nearby' }]), /unknown.*Nearby/);
  assert.throws(() => addStruckTowns(placed(), world.places, createReport(), [table[0], table[0]]), /already hits East/);
});

test('a town the account puts outside the track is removed, reported and explained', () => {
  const report = createReport();
  const row = { ...table[0], note: 'The account says it missed East.' };
  const hit = placed({ cities: ['0500001', '0500003'], notes: ['Earlier note.'] });
  const other = { ...hit[0], id: 'spc-20260307-2', notes: [] };
  const [tornado, untouched] = removeTownsOutside([hit[0], other], world.places, report, [row]);
  assert.deepEqual(tornado.cities, ['0500001']);
  assert.deepEqual(tornado.notes, ['Earlier note.', 'The account says it missed East.']);
  assert.deepEqual(untouched, other);
  assert.deepEqual(ofKind(report, 'city-removed').map(({ city, reason }) => [city, reason]), [['East', 'Account of the event.']]);
});

test('a row about a town outside the track that no longer fits stops the build', () => {
  const remove = (tornadoes, row) => () => removeTownsOutside(tornadoes, world.places, createReport(), [row]);
  assert.throws(remove(placed(), table[0]), /already misses East/);
  assert.throws(remove(placed({ id: 'spc-20260307-2' }), table[0]), /unknown/);
  assert.throws(remove(placed({ cities: ['0500003'] }), { ...table[0], name: 'Easton' }), /unknown/);
});

test('every row about a town outside the track cites its evidence, explains itself and contradicts no other row', () => {
  const struck = new Set(STRUCK_TOWNS.map(({ id, geoid }) => `${id} ${geoid}`));
  for (const { id, geoid, name, evidence, note } of TOWNS_OUTSIDE) {
    assert.match(geoid, /^05\d{5}$/, id);
    assert.ok(evidence.trim().length >= 20, `${id} ${name} needs a source`);
    assert.ok(note.trim() !== '' && note.length <= 500 && note.includes(name), `${id} ${name} needs a note`);
    assert.ok(!struck.has(`${id} ${geoid}`), `${id} ${name} is in both tables`);
  }
});

test('every row of the real town table has a note short enough for the page', () => {
  assert.ok(STRUCK_TOWNS.length > 0);
  for (const { id, name, note } of STRUCK_TOWNS) {
    assert.ok(typeof note === 'string' && note.trim() !== '' && note.length <= 500, `${id} ${name}`);
  }
});

test('every row of the real town table cites its evidence', () => {
  for (const row of STRUCK_TOWNS) {
    assert.match(row.geoid, /^05\d{5}$/, row.id);
    assert.ok(row.evidence.trim().length >= 20, `${row.id} ${row.name} needs a source`);
  }
});
