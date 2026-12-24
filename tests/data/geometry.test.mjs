import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceMiles, pathLengthMiles, pathToShapeMiles, pointInShape, pointToPathMiles, roundPath, samplePath, shapesOverlap } from '../../scripts/lib/geometry.mjs';

const ring = (south, west, north, east) => [[south, west], [south, east], [north, east], [north, west], [south, west]];
const SQUARE = [[ring(34, -94, 34.2, -93.8)]];
/** A square ring road: the middle is a hole. */
const WITH_HOLE = [[ring(34, -94, 34.2, -93.8), ring(34.05, -93.95, 34.15, -93.85)]];

const near = (actual, expected, tolerance) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not ${expected}`);

test('distances match known ones', () => {
  // Little Rock (34.7465, -92.2896) to Fayetteville (36.0822, -94.1719): 141 miles great-circle.
  near(distanceMiles([34.7465, -92.2896], [36.0822, -94.1719]), 141, 1);
  near(distanceMiles([34, -93], [35, -93]), 68.9, 0.2);
  near(distanceMiles([35, -93], [35, -92]), 56.7, 0.2);
  assert.equal(distanceMiles([35, -93], [35, -93]), 0);
  near(pathLengthMiles([[34, -93], [34.5, -93], [35, -93]]), 68.9, 0.2);
  assert.equal(pathLengthMiles([[34, -93]]), 0);
});

test('points inside, outside and in a hole are told apart', () => {
  assert.equal(pointInShape([34.02, -93.98], SQUARE), true);
  assert.equal(pointInShape([34.3, -93.9], SQUARE), false);
  assert.equal(pointInShape([34.02, -93.98], WITH_HOLE), true);
  assert.equal(pointInShape([34.1, -93.9], WITH_HOLE), false);
});

test('a path that only passes through a shape touches it, even with both ends outside', () => {
  assert.equal(pathToShapeMiles([[34.1, -94.5], [34.1, -93.5]], SQUARE), 0);
  assert.equal(pathToShapeMiles([[34.1, -93.9]], SQUARE), 0);
  assert.equal(pathToShapeMiles([[34.08, -93.9], [34.12, -93.9]], SQUARE), 0);
});

test('the distance to a shape is to its nearest edge', () => {
  near(pathToShapeMiles([[34.3, -93.9]], SQUARE), 6.9, 0.05);
  near(pathToShapeMiles([[34.3, -94.2], [34.3, -93.6]], SQUARE), 6.9, 0.05);
  near(pathToShapeMiles([[34.1, -93.9]], WITH_HOLE), 2.9, 0.1);
  near(pointToPathMiles([34.1, -93.9], [[34, -94], [34, -93.8]]), 6.9, 0.05);
});

test('shapes overlap when they cross or one holds the other, not when they are apart', () => {
  assert.equal(shapesOverlap(SQUARE, [[ring(34.1, -93.9, 34.3, -93.7)]]), true);
  assert.equal(shapesOverlap(SQUARE, [[ring(34.08, -93.92, 34.1, -93.9)]]), true);
  assert.equal(shapesOverlap([[ring(34.08, -93.92, 34.1, -93.9)]], SQUARE), true);
  assert.equal(shapesOverlap(SQUARE, [[ring(35, -93, 35.1, -92.9)]]), false);
});

test('samples along a path keep both ends and are never too far apart', () => {
  const path = [[34, -94], [34.1, -93.9], [34.1, -93.9001]];
  const samples = samplePath(path, 0.05);
  assert.deepEqual([samples[0], samples.at(-1)], [path[0], path.at(-1)]);
  for (let index = 1; index < samples.length; index += 1) {
    assert.ok(distanceMiles(samples[index - 1], samples[index]) <= 0.0501);
  }
  assert.ok(samplePath([[34, -94]], 0.05).every((point) => String(point) === '34,-94'));
});

test('rounding drops repeated points but never the last one left', () => {
  assert.deepEqual(roundPath([[34.00001, -94], [34.00002, -94], [34.1, -94]], 4), [[34, -94], [34.1, -94]]);
  assert.deepEqual(roundPath([[34.00001, -94], [34.00002, -94]], 4), [[34, -94]]);
});
