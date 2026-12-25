import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';

const { distanceToPathMiles, pointInPolygons } = Core;
const near = (actual, expected, tolerance) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);
};

/** Great-circle distance, computed a different way from the code under test. */
function haversineMiles([latA, lonA], [latB, lonB]) {
  const rad = Math.PI / 180;
  const h = Math.sin(((latB - latA) * rad) / 2) ** 2
    + Math.cos(latA * rad) * Math.cos(latB * rad) * Math.sin(((lonB - lonA) * rad) / 2) ** 2;
  return 2 * 3958.7613 * Math.asin(Math.sqrt(h));
}

test('distance to a single point matches the great-circle distance', () => {
  const center = [34.74, -92.33];
  for (const point of [[34.84, -92.33], [34.74, -92.0], [35.05, -92.1]]) {
    near(distanceToPathMiles(center, [point]), haversineMiles(center, point), 0.05);
  }
});

test('distance is to the nearest part of the line, not to its ends', () => {
  // The path runs east-west 0.1 degrees north of the point: 6.91 miles away at its closest.
  near(distanceToPathMiles([35, -93], [[35.1, -94], [35.1, -92]]), 6.91, 0.02);
});

test('past the end of a path the distance is to the end point', () => {
  const point = [35, -93];
  const end = [35, -92.8];
  near(distanceToPathMiles(point, [end, [35, -92]]), haversineMiles(point, end), 0.02);
});

test('every segment of a bent path counts', () => {
  assert.equal(distanceToPathMiles([35, -93], [[36, -94], [35, -93], [34, -90]]), 0);
});

test('a path whose points are all the same is treated as one point', () => {
  near(distanceToPathMiles([35, -93], [[35.1, -93], [35.1, -93]]), 6.91, 0.02);
});

test('a point in a hole is outside, and any polygon of several can contain it', () => {
  const box = (low, high) => [[low, low], [high, low], [high, high], [low, high], [low, low]];
  const polygons = [[box(0, 10), box(4, 6)], [box(20, 30)]];
  assert.equal(pointInPolygons([2, 2], polygons), true);
  assert.equal(pointInPolygons([5, 5], polygons), false);
  assert.equal(pointInPolygons([25, 25], polygons), true);
  assert.equal(pointInPolygons([15, 15], polygons), false);
});

test('the bounding box covers every polygon and includes its own edge', () => {
  const square = (south, west) => [[[south, west], [south + 1, west], [south + 1, west + 1], [south, west + 1], [south, west]]];
  const box = Core.boundingBox([square(30, -95), square(33, -91)]);
  assert.deepEqual(box, [30, -95, 34, -90]);
  assert.equal(Core.pointInBounds([32, -92.5], box), true); // between the two, which only the exact test can tell
  assert.equal(Core.pointInBounds([30, -95], box), true);
  for (const outside of [[29.9, -92], [34.1, -92], [32, -95.1], [32, -89.9]]) assert.equal(Core.pointInBounds(outside, box), false);
});

test('a path meets a box it crosses, starts in or touches, and misses one it passes beside', () => {
  const box = { left: 10, right: 20, top: 10, bottom: 20 };
  const meets = (...points) => Core.pathMeetsBox(points.map(([x, y]) => ({ x, y })), box);
  assert.equal(meets([0, 0], [30, 30]), true); // straight through, with neither end inside
  assert.equal(meets([15, 15], [90, 90]), true);
  assert.equal(meets([15, 15]), true);
  assert.equal(meets([0, 0], [5, 5], [30, 14]), true); // only the second part
  assert.equal(meets([0, 15], [9, 15]), false); // stops short
  assert.equal(meets([0, 25], [30, 25]), false); // runs below
  assert.equal(meets([0, 12], [12, 0]), false); // cuts the corner outside
  assert.equal(meets([25, 15]), false);
  assert.equal(meets(), false);
});

test('a box counts as inside only when no edge sticks out', () => {
  const view = { left: 0, right: 100, top: 0, bottom: 50 };
  assert.equal(Core.boxInside({ left: 0, right: 100, top: 0, bottom: 50 }, view), true);
  for (const edge of [{ left: -1 }, { right: 101 }, { top: -1 }, { bottom: 51 }]) {
    assert.equal(Core.boxInside({ left: 10, right: 20, top: 10, bottom: 20, ...edge }, view), false);
  }
});
