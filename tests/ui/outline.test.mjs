// The line around a state is made of the county borders that no neighbor shares.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';

const square = (lat, lon) => [[lat, lon], [lat + 1, lon], [lat + 1, lon + 1], [lat, lon + 1], [lat, lon]];
const edgesOf = (lines) => lines.flatMap((line) => line.slice(1).map((point, i) => [line[i], point].map(String).sort().join(' to '))).sort();
const isClosed = (line) => String(line[0]) === String(line.at(-1));

test('two neighbors have one line around both, without the border between them', () => {
  const lines = Core.outlineOf([[square(30, -90)], [square(30, -89)]]);
  assert.equal(lines.length, 1);
  assert.ok(isClosed(lines[0]));
  assert.equal(lines[0].length, 7);
  assert.ok(!edgesOf(lines).includes('30,-89 to 31,-89'));
});

test('islands and holes get lines of their own, a filled hole gets none', () => {
  assert.equal(Core.outlineOf([[square(30, -90)], [square(40, -90)]]).length, 2);
  const around = [[29, -91], [32, -91], [32, -88], [29, -88], [29, -91]];
  assert.equal(Core.outlineOf([[around, square(30, -90)]]).length, 2);
  assert.deepEqual(edgesOf(Core.outlineOf([[around, square(30, -90)], [square(30, -90)]])), edgesOf([around]));
});

test('squares that touch at a corner lose no edge, and nothing gives nothing', () => {
  const corners = [square(30, -90), square(31, -89)];
  const lines = Core.outlineOf(corners.map((ring) => [ring]));
  assert.ok(lines.every(isClosed));
  assert.deepEqual(edgesOf(lines), edgesOf(corners));
  assert.deepEqual(Core.outlineOf([]), []);
});
