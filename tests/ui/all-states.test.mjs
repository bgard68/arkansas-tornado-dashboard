// Joining the seven files: every tornado and warning once, nothing lost, and no silent choice
// when two files say different things.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';
import { addCrossing, fileOf, sampleFiles, share } from './helpers/all-states-sample.mjs';

const crossingIn = (files) => {
  const found = Core.joinStates(files).tornadoes.filter(({ id }) => id === 'crossing');
  assert.equal(found.length, 1);
  return found[0];
};

test('without a shared tornado the result is simply everything', () => {
  const files = sampleFiles();
  const joined = Core.joinStates(files);
  for (const list of ['tornadoes', 'counties', 'places']) {
    assert.equal(joined[list].length, files.reduce((total, file) => total + file[list].length, 0), list);
  }
  assert.equal(joined.sources.length, 1);
  assert.deepEqual(joined.parts.map(({ state }) => state), Core.STATES);
  const moments = joined.tornadoes.map(Core.momentKey);
  assert.deepEqual(moments, moments.toSorted());
});

test('a tornado in three files is one, with the counties, cities and notes of all', () => {
  const files = addCrossing(sampleFiles(), {}, {
    AR: { share: share(1, 0), cities: ['0501870'], notes: ['Same note.'] },
    TX: { share: share(2, 1), notes: ['Same note.', 'Texas note.'] },
    OK: { share: share(0, 0), cities: ['4001870'] },
  });
  const tornado = crossingIn(files);
  assert.deepEqual(tornado.counties, ['05019', '40019', '48019']);
  assert.deepEqual(tornado.cities, ['0501870', '4001870']);
  assert.deepEqual(tornado.notes, ['Same note.', 'Texas note.']);
  assert.equal('locationConflict' in tornado, false);
});

test('a location that one file calls unreliable is unreliable, so no city is listed', () => {
  const tornado = crossingIn(addCrossing(sampleFiles(), {}, {
    OK: { share: share(1, 0), cities: ['4001870'] }, TX: { share: share(1, 0), locationConflict: true },
  }));
  assert.equal(tornado.locationConflict, true);
  assert.deepEqual(tornado.cities, []);
});

test('the casualties are those of the listed states, never more than the whole track', () => {
  const allOf = (parts) => {
    const files = addCrossing(sampleFiles(), { inj: 40, fat: 8, lenMi: 60, widYd: 700, ef: 4 }, parts);
    return crossingIn(files).all;
  };
  // The rest happened in a state that is not listed.
  assert.deepEqual(allOf({ AR: { share: share(5, 2, { ef: 2 }) }, TX: { share: share(7, 1, { ef: 3, widYd: 300 }) } }),
    { ef: 3, inj: 12, fat: 3, lenMi: 20, widYd: 300 });
  assert.deepEqual(allOf({ AR: { share: share(5, 2) } }), share(5, 2));
  const tooMuch = allOf({ AR: { share: share(30, 5, { lenMi: 40 }) }, TX: { share: share(30, 5, { lenMi: 40 }) } });
  assert.deepEqual([tooMuch.inj, tooMuch.fat, tooMuch.lenMi], [40, 8, 60]);
  // One state without figures: the sum of the others would be too low.
  assert.equal(allOf({ AR: { share: share(5, 2) }, TX: { share: null } }), null);
});

test('files that disagree are an error that says where, not a choice', () => {
  const both = { AR: { share: share(1, 0) }, TX: { share: share(1, 0) } };
  for (const [field, value] of [['ef', 0], ['inj', 41], ['date', '2008-02-06'], ['time', null], ['path', [[34, -93], [35, -92]]],
    ['startState', 'TX'], ['prelim', true], ['source', 'dat'], ['multiState', false], ['somethingNew', 1]]) {
    const files = addCrossing(sampleFiles(), {}, { ...both, TX: { ...both.TX, [field]: value } });
    assert.throws(() => Core.joinStates(files), new RegExp(`crossing: the files disagree on ${field}`), field);
  }
  const files = sampleFiles();
  fileOf(files, 'TX').tornadoes[0] = { ...fileOf(files, 'AR').tornadoes[0] };
  assert.throws(() => Core.joinStates(files), /in 2 files, but not marked as crossing a state line/);
});

test('every state must be there once, for the same dates and the same night', () => {
  assert.throws(() => Core.joinStates(sampleFiles().slice(1)), /one file for each state/);
  assert.throws(() => Core.joinStates([...sampleFiles(), sampleFiles()[2]]), /one file for each state/);
  const otherDates = sampleFiles();
  otherDates[3].window.end = '2026-12-24';
  assert.throws(() => Core.joinStates(otherDates), /cover different dates/);
  const otherNight = sampleFiles();
  otherNight[3].lastNight.nightOf = '2026-12-23';
  assert.throws(() => Core.joinStates(otherNight), /last night: the files disagree on nightOf/);
});

test('a warning in two files counts once, with the counties of both', () => {
  const files = sampleFiles();
  const [warning] = fileOf(files, 'AR').lastNight.warnings;
  fileOf(files, 'TX').lastNight.warnings.push({ ...warning, counties: ['48019'] });
  const { warnings } = Core.joinStates(files).lastNight;
  assert.equal(warnings.length, 14);
  assert.deepEqual(warnings.find(({ id }) => id === warning.id).counties, ['05119', '48019']);
  fileOf(files, 'TX').lastNight.warnings.at(-1).office = 'SHV';
  assert.throws(() => Core.joinStates(files), /warning later-AR: the files disagree on office/);
});

test('a confirmed tornado of last night in two files counts once', () => {
  const night = { date: '2026-12-22', time: '21:00', year: 2026, month: 12, prelim: true };
  const files = addCrossing(sampleFiles(), night, { AR: { share: null }, TX: { share: null } });
  for (const code of ['AR', 'TX']) fileOf(files, code).lastNight.confirmedTornadoes = 1;
  fileOf(files, 'MO').lastNight.confirmedTornadoes = 1; // confirmed, with no path yet
  assert.equal(Core.joinStates(files).lastNight.confirmedTornadoes, 2);
});

test('times are the oldest, and a storm report knows its state', () => {
  const files = sampleFiles();
  fileOf(files, 'MO').generatedAt = '2026-12-20T00:00:00Z';
  fileOf(files, 'TN').lastNight.checkedAt = '2026-12-21T00:00:00Z';
  const { generatedAt, lastNight } = Core.joinStates(files);
  assert.deepEqual([generatedAt, lastNight.checkedAt], ['2026-12-20T00:00:00Z', '2026-12-21T00:00:00Z']);
  assert.deepEqual(lastNight.reports.map(({ state }) => state), Core.STATES.map(({ code }) => code));
});
