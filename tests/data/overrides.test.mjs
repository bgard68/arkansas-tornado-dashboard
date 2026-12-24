import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyOverrides, OVERRIDES } from '../../scripts/lib/overrides.mjs';
import { createReport } from '../../scripts/lib/report.mjs';
import { ofKind, tornadoRecord } from './helpers/fixtures.mjs';

/** The tornadoes the real table expects, each with exactly the source values it was reviewed against. */
function reviewedTornadoes() {
  return [...Map.groupBy(OVERRIDES, (row) => row.id)].map(([id, rows]) => tornadoRecord({
    id, sourceId: id, source: id.split('-')[0], ...Object.fromEntries(rows.map(({ field, sourceValue }) => [field, sourceValue])),
  }));
}

/** Another value of the same type, as if the source had been corrected. */
function changed(value) {
  if (typeof value === 'number') return value + 1;
  if (typeof value === 'string') return `${value.slice(0, -1)}${value.endsWith('0') ? '1' : '0'}`;
  if (Array.isArray(value)) return value.slice(1);
  return { ...value, inj: value.inj + 1 };
}

const row = { id: 'spc-20260307-1', field: 'time', sourceValue: '12:00', value: '10:00', evidence: 'Survey.', note: 'Shown as 10:00.' };

test('a correction replaces the value, moves the clock, adds its note and is reported', () => {
  const report = createReport();
  const other = tornadoRecord({ id: 'spc-20260307-2' });
  const [tornado, untouched] = applyOverrides([tornadoRecord({ notes: ['Before.'] }), other], report, [row]);
  assert.equal(tornado.time, '10:00');
  assert.equal(tornado.epoch, Date.UTC(2026, 2, 7, 16));
  assert.deepEqual(tornado.notes, ['Before.', 'Shown as 10:00.']);
  assert.deepEqual(untouched, other);
  const [entry] = ofKind(report, 'overridden');
  assert.deepEqual([entry.reason, entry.field, entry.sourceValue, entry.value], ['Survey.', 'time', '12:00', '10:00']);
});

test('a value kept after review only adds its note', () => {
  const report = createReport();
  const [tornado] = applyOverrides([tornadoRecord()], report, [{ ...row, value: '12:00' }]);
  assert.equal(tornado.time, '12:00');
  assert.deepEqual(tornado.notes, ['Shown as 10:00.']);
  assert.equal(ofKind(report, 'kept-after-review').length, 1);
  assert.equal(ofKind(report, 'overridden').length, 0);
});

test('two corrections of one tornado both apply', () => {
  const second = { id: row.id, field: 'ef', sourceValue: 1, value: 2, evidence: 'Survey.' };
  const [tornado] = applyOverrides([tornadoRecord()], createReport(), [row, second]);
  assert.deepEqual([tornado.time, tornado.ef], ['10:00', 2]);
});

test('a correction whose tornado is gone stops the build and names it', () => {
  assert.throws(() => applyOverrides([tornadoRecord({ id: 'other' })], createReport(), [row]), /spc-20260307-1/);
});

test('the real table applies to the values it was reviewed against', () => {
  const report = createReport();
  const result = new Map(applyOverrides(reviewedTornadoes(), report).map((tornado) => [tornado.id, tornado]));
  for (const { id, field, value } of OVERRIDES) assert.deepEqual(result.get(id)[field], value, `${id} ${field}`);
  assert.equal(report.entries.length, OVERRIDES.length);
});

for (const { id, field, sourceValue } of OVERRIDES) {
  test(`the build stops when the source changes ${field} of ${id}`, () => {
    const tornadoes = reviewedTornadoes().map((tornado) => (
      tornado.id === id ? { ...tornado, [field]: changed(sourceValue) } : tornado));
    assert.throws(() => applyOverrides(tornadoes, createReport()), (error) => {
      assert.ok(error.message.includes(id) && error.message.includes(field), error.message);
      return true;
    });
  });
}

test('every row gives its evidence, and a changed value is explained to readers', () => {
  for (const { id, field, evidence } of OVERRIDES) assert.ok(evidence?.trim().length >= 10, `${id} ${field}`);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const [id, rows] of Map.groupBy(OVERRIDES, (entry) => entry.id)) {
    if (rows.every(({ sourceValue, value }) => same(sourceValue, value))) continue;
    assert.ok(rows.some(({ note }) => note), `${id} is changed without a note`);
  }
});

test('Kingsland is moved from 07:57 to 05:57 CST', () => {
  const kingsland = OVERRIDES.find(({ id, field }) => id === 'ncei-1326477' && field === 'time');
  assert.deepEqual([kingsland.sourceValue, kingsland.value], ['07:57', '05:57']);
});
