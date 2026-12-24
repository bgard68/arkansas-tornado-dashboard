import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, SCRIPT_URL, sampleData } from './helpers/load-core.mjs';

function problemsAfter(change) {
  const data = sampleData();
  change(data);
  return Core.validateData(data);
}

test('the sample data is valid', () => {
  assert.deepEqual(Core.validateData(sampleData()), { ok: true, total: 0, problems: [] });
});

test('missing data is reported instead of throwing', () => {
  for (const nothing of [undefined, null, 'text', 7]) {
    assert.deepEqual(Core.validateData(nothing).problems, ['the data file did not load']);
  }
  assert.equal(Core.validateData({}).ok, false);
  assert.equal(Core.validateData({ schemaVersion: 1 }).ok, false);
});

test('each kind of bad tornado value is caught and names the row and field', () => {
  const cases = {
    id: '', date: '2026-13-01', time: '25:00', ef: 6, inj: -1, fat: 1.5, lenMi: '3', widYd: '9', geom: 'curve', locationConflict: 'yes',
    path: [[34, 200]], point: 'yes', counties: ['05999'], cities: ['nope'], startState: 'ar',
    multiState: null, source: 'blog', prelim: 1,
  };
  for (const [field, value] of Object.entries(cases)) {
    const { ok, problems } = problemsAfter((data) => { data.tornadoes[0][field] = value; });
    assert.equal(ok, false, field);
    assert.match(problems[0], new RegExp(`^tornadoes row 1: bad .*${field}`), field);
  }
});

test('the date must fall in the window and agree with year and month', () => {
  assert.equal(problemsAfter((data) => { data.tornadoes[0].date = '1976-12-31'; }).ok, false);
  assert.match(problemsAfter((data) => { data.tornadoes[0].year = 1998; }).problems[0], /year\/month/);
});

test('repeated ids are rejected', () => {
  assert.match(problemsAfter((data) => { data.tornadoes[1].id = data.tornadoes[0].id; }).problems[0], /repeated id/);
});

test('the Arkansas part may be figures or null for a multi-state tornado', () => {
  assert.equal(problemsAfter((data) => { data.tornadoes[2].ar = null; }).ok, true);
  assert.match(problemsAfter((data) => { delete data.tornadoes[2].ar; }).problems[0], /bad ar/);
  assert.match(problemsAfter((data) => { data.tornadoes[2].ar.fat = -2; }).problems[0], /bad ar/);
  assert.match(problemsAfter((data) => { data.tornadoes[2].ar = 'x'; }).problems[0], /bad ar/);
});

test('a tornado that stayed in Arkansas must not carry separate Arkansas figures', () => {
  assert.equal(problemsAfter((data) => { data.tornadoes[0].ar = null; }).ok, true);
  assert.match(problemsAfter((data) => { data.tornadoes[0].ar = data.tornadoes[2].ar; }).problems[0], /bad ar/);
});

test('last night needs a count, times and well-formed warnings', () => {
  assert.match(problemsAfter((data) => { delete data.lastNight; }).problems[0], /lastNight/);
  assert.match(problemsAfter((data) => { data.lastNight.confirmedTornadoes = -1; }).problems[0], /confirmedTornadoes/);
  assert.match(problemsAfter((data) => { data.lastNight.checkedAt = 'noon'; }).problems[0], /checkedAt/);
  assert.match(problemsAfter((data) => { data.lastNight.warnings[0].polygons = []; }).problems[0], /warnings row 1: bad polygons/);
});

test('the full count is kept even though the shown list is capped', () => {
  const { total, problems } = problemsAfter((data) => {
    data.tornadoes = Array.from({ length: 50 }, (_, i) => ({ ...data.tornadoes[0], id: `t${i}`, ef: 9 }));
  });
  assert.equal(total, 50);
  assert.equal(problems.length, 8);
});

test('only https links are accepted', () => {
  assert.equal(Core.safeHttpsUrl('https://example.com/a'), 'https://example.com/a');
  for (const bad of [SCRIPT_URL, 'http://example.com', 'data:text/html,x', '//example.com', '', null]) {
    assert.equal(Core.safeHttpsUrl(bad), null, String(bad));
  }
  assert.match(problemsAfter((data) => { data.sources[0].url = SCRIPT_URL; }).problems[0], /sources row 1: bad url/);
});

test('a width that was not recorded may be null, in Arkansas too', () => {
  assert.equal(problemsAfter((data) => {
    data.tornadoes[0].widYd = null;
    data.tornadoes[2].ar.widYd = null;
  }).ok, true);
  assert.match(problemsAfter((data) => { data.tornadoes[2].ar.widYd = -1; }).problems[0], /bad ar/);
});

test('notes are optional short texts', () => {
  const withNotes = (notes) => problemsAfter((data) => { data.tornadoes[0].notes = notes; });
  assert.equal(withNotes(['One.', 'Two.']).ok, true);
  assert.equal(withNotes([]).ok, true);
  for (const bad of ['text', [7], [''], ['x'.repeat(501)], Array(6).fill('x'), null]) {
    assert.match(withNotes(bad).problems[0], /bad notes/, JSON.stringify(bad));
  }
});

test('the kind of line must agree with whether there is only one location', () => {
  assert.match(problemsAfter((data) => { data.tornadoes[0].geom = 'point'; }).problems[0], /bad geom/);
  assert.match(problemsAfter((data) => { data.tornadoes[1].geom = 'line'; }).problems[0], /bad geom/);
  assert.match(problemsAfter((data) => { delete data.tornadoes[0].geom; }).problems[0], /bad geom/);
});

test('a date after the data window and a latitude off the globe are caught', () => {
  const late = problemsAfter((data) => { Object.assign(data.tornadoes[5], { date: '2026-12-24', month: 12 }); });
  assert.match(late.problems[0], /bad date/);
  assert.match(problemsAfter((data) => { data.tornadoes[0].path[0] = [95, -92]; }).problems[0], /bad path/);
});
