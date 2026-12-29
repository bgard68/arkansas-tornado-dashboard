// Street names along their streets: where a name stands, that it is never upside down, and that
// it touches nothing that was there before it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';

const VIEW = { left: 0, right: 1000, top: 0, bottom: 800 };
const line = (...points) => points.map(([x, y]) => ({ x, y }));
const degrees = ({ angle }) => Math.round((angle * 180) / Math.PI);
const street = (name, points, { width = 60, classId = 5 } = {}) => ({ name, width, classId, ...Core.straightStretch(points, VIEW) });
const choose = (candidates, rest = {}) => (
  Core.chooseStreetNames({ candidates, view: VIEW, taken: [], path: [], clearance: 0, ...rest }).map(({ name }) => name));

test('a name goes to the middle of the longest straight stretch', () => {
  // 100 pixels east, then 300 south.
  const { length, point } = Core.straightStretch(line([100, 100], [200, 100], [200, 400]), VIEW);
  assert.deepEqual([length, point], [300, { x: 200, y: 250 }]);
  // A bend of 2 pixels is still straight, one of 10 is not.
  assert.equal(Math.round(Core.straightStretch(line([100, 100], [200, 102], [300, 100]), VIEW).length), 200);
  assert.equal(Math.round(Core.straightStretch(line([100, 100], [200, 110], [300, 100]), VIEW).length), 100);
  // A street that comes back to its start is not one long stretch.
  assert.ok(Core.straightStretch(line([100, 100], [200, 100], [200, 200], [100, 200], [100, 100]), VIEW).length <= 100);
});

test('only the part of a street that is in view counts, also when both its ends are outside', () => {
  assert.deepEqual(Core.straightStretch(line([-500, 400], [1500, 400]), VIEW), { length: 1000, point: { x: 500, y: 400 }, angle: 0 });
  assert.equal(Core.straightStretch(line([-500, 900], [1500, 900]), VIEW), null);
  assert.equal(Core.straightStretch(line([-10, 5], [-20, 700]), VIEW), null);
  assert.equal(Core.straightStretch(line([50, 50], [50, 50]), VIEW), null, 'a line of no length');
  // Out of view and back in is two stretches, not one through the outside.
  assert.equal(Core.straightStretch(line([100, 100], [100, -50], [130, -50], [130, 100]), VIEW).length, 100);
});

test('no name is upside down, and names on streets that run north and south all read upward', () => {
  const at = (dx, dy) => degrees(Core.straightStretch(line([500, 400], [500 + dx, 400 + dy]), VIEW));
  assert.deepEqual([at(100, 0), at(-100, 0), at(100, 100), at(-100, -100), at(100, -100)], [0, 0, 45, 45, -45]);
  assert.deepEqual([at(0, 100), at(0, -100)], [-90, -90]);
  // Leaning a little to one side or the other makes no difference to the way it reads.
  assert.deepEqual([at(5, 100), at(-5, 100), at(5, -100), at(-5, -100)], [-93, -87, -87, -93]);
  for (let turn = 0; turn < 360; turn += 1) {
    const angle = at(100 * Math.cos((turn * Math.PI) / 180), 100 * Math.sin((turn * Math.PI) / 180));
    assert.ok(angle >= -106 && angle <= 76, `a street at ${turn} degrees has its name at ${angle}`);
  }
});

test('main roads are named before local ones, then the longest stretch, and a name must fit its street', () => {
  const across = (y, length) => line([100, y], [100 + length, y]);
  assert.deepEqual(choose([street('Short St', across(100, 80)), street('Long St', across(200, 300)), street('Main Rd', across(300, 90), { classId: 4 })]),
    ['Main Rd', 'Long St', 'Short St']);
  assert.deepEqual(choose([street('Fits', across(100, 68)), street('Too long for it', across(200, 67))]), ['Fits']);
});

test('a name touches no box, no other name and not the selected path, and is not cut off', () => {
  const across = line([400, 400], [600, 400]);
  const name = street('Oak St', across);
  assert.deepEqual(choose([name]), ['Oak St']);
  assert.deepEqual(choose([name], { taken: [{ left: 525, right: 560, top: 390, bottom: 410 }] }), []);
  assert.deepEqual(choose([name], { taken: [{ left: 540, right: 560, top: 390, bottom: 410 }] }), ['Oak St'], 'beside the name there is room');
  const path = line([500, 300], [500, 500]);
  assert.deepEqual(choose([name], { path, clearance: 5 }), []);
  assert.deepEqual(choose([name], { path: line([400, 420], [600, 420]), clearance: 5 }), ['Oak St']);
  assert.deepEqual(choose([name], { path: line([400, 420], [600, 420]), clearance: 12 }), []);
  assert.deepEqual(choose([name, street('Elm St', line([500, 300], [500, 480]))]), ['Oak St'], 'the shorter one crosses it');
  assert.deepEqual(choose([street('Edge St', line([400, 5], [600, 5]))]), []);
  // A slanted name takes the room along its street, not the whole box around it.
  const slanted = street('Hill Rd', line([400, 400], [600, 600]), { width: 200 });
  assert.deepEqual(choose([slanted], { taken: [{ left: 560, right: 590, top: 420, bottom: 450 }] }), ['Hill Rd']);
  assert.deepEqual(choose([slanted], { taken: [{ left: 540, right: 570, top: 540, bottom: 570 }] }), []);
});

test('the same name is not written twice side by side, and a map holds only so many', () => {
  const piece = (x, y) => street('Oak St', line([x, y], [x + 100, y]));
  assert.equal(choose([piece(100, 100), piece(100 + Core.SAME_NAME_APART - 1, 100)]).length, 1);
  assert.equal(choose([piece(100, 100), piece(100 + Core.SAME_NAME_APART, 100)]).length, 2);
  const many = Array.from({ length: 300 }, (_, i) => street(`Street ${i}`, line([10 + (i % 10) * 98, 15 + Math.floor(i / 10) * 25], [100 + (i % 10) * 98, 15 + Math.floor(i / 10) * 25])));
  assert.equal(choose(many).length, Core.MOST_STREET_NAMES);
  assert.equal(choose(many, { view: { ...VIEW, right: 320, bottom: 300 } }).length, 8, 'a phone gets fewer');
  assert.equal(Core.mostStreetNames({ left: 0, right: 320, top: 0, bottom: 300 }), 8);
});
