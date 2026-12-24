import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../../scripts/lib/csv.mjs';

function parse(text, options = {}) {
  const bad = [];
  const { rows, total } = parseCsv(text, { required: [], onBadRow: (line, reason) => bad.push([line, reason]), ...options });
  return { rows, total, bad };
}

test('quoted fields keep commas, doubled quotes and line breaks', () => {
  const { rows, bad } = parse('a,b\n"x, ""y""","one\ntwo\r\nthree"\n');
  assert.deepEqual(rows, [{ a: 'x, "y"', b: 'one\ntwo\r\nthree' }]);
  assert.deepEqual(bad, []);
});

test('a byte order mark does not become part of the first column name', () => {
  assert.deepEqual(parse('\ufeffa,b\n1,2\n', { required: ['a'] }).rows, [{ a: '1', b: '2' }]);
  assert.deepEqual(parse('\ufeff"a",b\n1,2\n', { required: ['a'] }).rows, [{ a: '1', b: '2' }]);
});

test('Windows and Unix line ends give the same rows, with or without a final one', () => {
  const expected = [{ a: '1', b: '' }, { a: '', b: '4' }];
  for (const text of ['a,b\r\n1,\r\n,4\r\n', 'a,b\n1,\n,4\n', 'a,b\n1,\n,4']) {
    assert.deepEqual(parse(text).rows, expected, JSON.stringify(text));
  }
});

test('empty fields at the end of the text are kept', () => {
  assert.deepEqual(parse('a,b,c\n1,,').rows, [{ a: '1', b: '', c: '' }]);
});

test('short and long rows are reported with their line and never returned', () => {
  const { rows, total, bad } = parse('a,b\n1,2\nshort\n1,2,3\n5,6\n');
  assert.deepEqual(rows, [{ a: '1', b: '2' }, { a: '5', b: '6' }]);
  assert.equal(total, 4);
  assert.deepEqual(bad.map(([line]) => line), [3, 4]);
  assert.match(bad[0][1], /1 fields, expected 2/);
});

test('line numbers stay right after a field that holds line breaks', () => {
  assert.deepEqual(parse('a,b\n"x\ny\nz",2\nshort\n').bad.map(([line]) => line), [5]);
});

test('blank lines are not rows', () => {
  const { rows, total, bad } = parse('a,b\n\n1,2\n\r\n');
  assert.equal(rows.length, 1);
  assert.equal(total, 1);
  assert.deepEqual(bad, []);
});

test('a file cut off inside a quoted field stops the build', () => {
  assert.throws(() => parse('a,b\n1,"cut off'), /line 2 is never closed/);
});

test('an empty file and a missing column stop the build', () => {
  assert.throws(() => parse(''), /empty/);
  assert.throws(() => parse('a,b\n1,2\n', { required: ['a', 'c', 'd'] }), /missing columns: c, d/);
});

test('rows that are filtered out still count towards the total', () => {
  const { rows, total } = parse('a\n1\n2\n3\n', { keep: (row) => row.a === '2' });
  assert.deepEqual(rows, [{ a: '2' }]);
  assert.equal(total, 3);
});
