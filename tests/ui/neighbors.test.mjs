// The names of states on the map stand outside the state they surround, by the real borders.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';

/** The counties and cities of every state as published. The files hand them over as the page gets them. */
const published = new Map();
for (const { code } of Core.STATES) {
  await import(`../../${Core.stateDataPath(code)}`);
  published.set(code, globalThis.TORNADO_DATA);
}

test('each name stands outside the states the map is about, and none names one of them', () => {
  for (const state of Core.STATE_CHOICES) {
    const about = state === Core.ALL_STATES ? Core.STATES : [state];
    const names = Core.stateNamesOn(state);
    assert.ok(names.length >= 3, state.name);
    assert.equal(new Set(names.map(({ name }) => name)).size, names.length, 'no name twice');
    for (const { name, position, drop } of names) {
      assert.ok(!about.some((shown) => shown.name === name), `${name} on the map of ${state.name}`);
      if (drop !== 0) continue; // on the border itself: the drop takes the name off it
      for (const { code } of about) {
        for (const county of published.get(code).counties) {
          assert.equal(Core.pointInPolygons(position, county.polygons), false, `${name} would stand in ${county.name}, ${code}`);
        }
      }
    }
  }
});

test('a name on a border is dropped away from the state, not into it', () => {
  const SMALL = 0.25; // degrees: well inside the first counties along the border
  for (const state of Core.STATES) {
    const { counties } = published.get(state.code);
    const isInside = (point) => counties.some(({ polygons }) => Core.pointInPolygons(point, polygons));
    for (const { name, position: [lat, lon], drop } of Core.stateNamesOn(state)) {
      if (drop === 0) continue;
      const outward = -Math.sign(drop) * SMALL; // pixels count down, degrees up
      assert.deepEqual([isInside([lat + outward, lon]), isInside([lat - outward, lon])], [false, true], `${name} on the map of ${state.name}`);
    }
  }
});

test('the capital of every state is a city of its data', () => {
  const capitals = Core.STATES.map(({ code, capital }) => {
    const found = published.get(code).places.find(({ geoid }) => geoid === capital);
    assert.ok(Core.isCapital(capital) && Core.stateOfPlace(capital).code === code, code);
    return found?.name;
  });
  assert.deepEqual(capitals, ['Little Rock', 'Baton Rouge', 'Jackson', 'Jefferson City', 'Oklahoma City', 'Nashville', 'Austin']);
  for (const other of ['0523290', '', '05', undefined]) assert.equal(Core.isCapital(other), false);
});
