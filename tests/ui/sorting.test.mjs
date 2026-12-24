import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';

const rows = [{ n: 10, s: 'b' }, { n: 9, s: 'a' }, { n: null, s: 'c' }, { n: 100, s: 'd' }];
const numbers = (list) => list.map(({ n }) => n);

test('numbers sort by value in both directions, and missing values stay last', () => {
  assert.deepEqual(numbers(Core.sortRows(rows, ({ n }) => n, 'ascending')), [9, 10, 100, null]);
  assert.deepEqual(numbers(Core.sortRows(rows, ({ n }) => n, 'descending')), [100, 10, 9, null]);
});

test('text sorts alphabetically and the input is left alone', () => {
  const before = structuredClone(rows);
  assert.deepEqual(Core.sortRows(rows, ({ s }) => s, 'ascending').map(({ s }) => s), ['a', 'b', 'c', 'd']);
  assert.deepEqual(rows, before);
});

test('rows with equal values keep their order', () => {
  const tied = [{ k: 1, id: 'x' }, { k: 1, id: 'y' }, { k: 0, id: 'z' }];
  assert.deepEqual(Core.sortRows(tied, ({ k }) => k, 'descending').map(({ id }) => id), ['x', 'y', 'z']);
});

test('paging returns the asked page and clamps pages that do not exist', () => {
  const list = [1, 2, 3, 4, 5];
  assert.deepEqual(Core.paginate(list, 2, 2), { rows: [3, 4], page: 2, pages: 3, first: 2 });
  assert.deepEqual(Core.paginate(list, 99, 2).rows, [5]);
  assert.equal(Core.paginate(list, 0, 2).page, 1);
  assert.deepEqual(Core.paginate([], 1, 2), { rows: [], page: 1, pages: 1, first: 0 });
});

test('numbers inside text sort by value', () => {
  const sorted = Core.sortRows([{ s: 'Unit 10' }, { s: 'Unit 9' }], ({ s }) => s, 'ascending');
  assert.deepEqual(sorted.map(({ s }) => s), ['Unit 9', 'Unit 10']);
});
