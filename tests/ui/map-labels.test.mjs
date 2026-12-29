// Names on the map: there from the start, and never on top of the chosen path.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Core, sampleData } from './helpers/load-core.mjs';
import { fakeDocument } from './helpers/fake-dom.mjs';

const pane = Object.assign(fakeDocument.createElement('div'), { classList: { add() {} } });
globalThis.document = {
  ...fakeDocument,
  createElement: (tag) => (tag === 'canvas'
    ? { getContext: () => ({ measureText: (text) => ({ width: text.length * 7 }) }) }
    : fakeDocument.createElement(tag)),
};
globalThis.L = {
  latLng: (point) => point,
  point: (x, y) => ({ x, y }),
  latLngBounds: (points) => ({ getCenter: () => points[0] }),
  DomUtil: { setPosition(node, point) { node.at = point; } },
};
await import('../../assets/js/dom.js');
await import('../../assets/js/map-labels.js');

// One degree is 200 pixels, with 36.6 N, 94.7 W at the top left of an 1100 x 800 map.
const toPixel = ([lat, lon]) => ({ x: (lon + 94.7) * 200, y: (36.6 - lat) * 200 });
const box = (left, top, right, bottom) => ({ getBoundingClientRect: () => ({ left, top, right, bottom }) });
const map = {
  createPane: () => pane,
  getContainer: () => ({ ...box(0, 0, 1100, 800), querySelector: () => box(1050, 700, 1090, 780) }),
  containerPointToLayerPoint: ([x, y]) => ({ x, y }),
  latLngToLayerPoint: toPixel,
  getZoom: () => 7,
  on() {},
};
const isState = (node) => node.attributes.get('class').startsWith('map-label state');
const textOf = ({ textContent }) => textContent;
/** The places named on the map, and apart from them the states. */
const names = () => pane.children.filter((node) => !isState(node)).map(textOf);
const states = () => pane.children.filter(isState).map(textOf);

test('large cities are named as soon as the map is ready, and give way to the chosen path', () => {
  const data = sampleData();
  const labels = globalThis.TornadoUI.createLabels({ map, index: Core.buildPlaceIndex(data) });
  assert.deepEqual(names(), ['Little Rock']);
  labels.setSelected({ ef: 4, path: [[34.74, -92.9], [34.74, -91.9]] }); // straight through the name
  assert.deepEqual(names(), []);
  labels.setSelected({ ef: 4, path: [[35.5, -92.9], [35.5, -91.9]] });
  assert.deepEqual(names(), ['Little Rock']);
  labels.setSelected(null);
  assert.deepEqual(names(), ['Little Rock']);
});

test('with a state in focus only its places are named', () => {
  Core.showState('ALL');
  const labels = globalThis.TornadoUI.createLabels({ map, index: Core.buildPlaceIndex(sampleData()) });
  const { STATES } = Core;
  labels.focusOn(STATES.find(({ code }) => code === 'TX'));
  labels.setChosen(null);
  assert.deepEqual(names(), []);
  labels.focusOn(STATES.find(({ code }) => code === 'AR'));
  labels.setChosen(null);
  assert.equal(names().length, 1);
  labels.focusOn(null);
  labels.setChosen(null);
  assert.equal(names().length, 1);
  Core.showState('AR');
});

/** A map of its own, where one degree is `scale` pixels and the view starts at this corner. */
function openMap({ north, west, width, height, zoom, scale }) {
  return {
    ...map,
    getContainer: () => ({ ...box(0, 0, width, height), querySelector: () => box(width - 50, height - 100, width - 10, height - 20) }),
    latLngToLayerPoint: ([lat, lon]) => ({ x: (lon - west) * scale, y: (north - lat) * scale }),
    getZoom: () => zoom,
  };
}
const city = (id, name, pop, center) => ({ type: 'city', id, name, pop, center, polygons: [] });
const nodeOf = (name) => pane.children.find(({ textContent }) => textContent === name);
const classOf = (name) => nodeOf(name)?.attributes.get('class');
const markOf = (name) => nodeOf(name).children.slice(1).map(({ attributes }) => attributes.get('class'));

test('a capital has a star, another city a dot by its size, and a county or a state neither', () => {
  const index = {
    cities: [city('0541000', 'Little Rock', 204774, [34.7, -92.3]), city('0523290', 'Fayetteville', 99285, [36, -94.1]), city('0553390', 'Paragould', 30000, [36, -90.5])],
    counties: [{ type: 'county', id: '05000', name: 'Some', polygons: [[[[33.6, -91.4]]]] }],
  };
  globalThis.TornadoUI.createLabels({ map: openMap({ north: 36.8, west: -96, width: 1600, height: 900, zoom: 8, scale: 200 }), index });
  assert.deepEqual([markOf('Little Rock'), classOf('Little Rock')], [['star'], 'map-label capital']);
  assert.deepEqual([markOf('Fayetteville'), markOf('Paragould')], [['dot major'], ['dot']]);
  assert.deepEqual([markOf('Some'), classOf('Some')], [[], 'map-label county']);
  assert.deepEqual([markOf('MISSOURI'), classOf('MISSOURI')], [[], 'map-label state']);
});

test('a city is named on the right of its mark, on the left where the right is taken, and not at all where neither is free', () => {
  const at = (lon) => [35, lon];
  const label = (...cities) => {
    globalThis.TornadoUI.createLabels({ map: openMap({ north: 36, west: -94, width: 800, height: 400, zoom: 9, scale: 200 }), index: { cities, counties: [] } });
    return cities.map(({ name }) => classOf(name));
  };
  assert.deepEqual(label(city('0500001', 'Alone', 9000, at(-92))), ['map-label city']);
  assert.deepEqual(label(city('0500001', 'First', 9000, at(-92)), city('0500002', 'Second', 8000, at(-92.15))), ['map-label city', 'map-label city left']);
  assert.deepEqual(label(city('0500001', 'At the edge', 9000, at(-90.1))), ['map-label city left'], 'the right would be cut off');
  assert.deepEqual(label(city('0500001', 'First', 9000, at(-92)), city('0500002', 'Second', 8000, at(-92))), ['map-label city', undefined]);
});

test('with all states every capital is named before larger cities, the one of the home state first', () => {
  Core.showState('ALL');
  const cities = Core.STATES.map(({ capital, name }, at) => city(capital, `Capital of ${name}`, 100 + at, [35, -92]));
  globalThis.TornadoUI.createLabels({
    map: openMap({ north: 36, west: -94, width: 800, height: 400, zoom: 4.8, scale: 200 }),
    index: { cities: [...cities, city('4835000', 'Houston', 2300000, [35, -92])], counties: [] },
  });
  assert.deepEqual(names(), ['Capital of Arkansas'], 'all stand on one spot, so only the first has room');
  Core.showState('AR');
});

test('the states around are named: those of the page, and of the state in focus where all are shown', () => {
  const index = { cities: [], counties: [] };
  const wide = openMap({ north: 42, west: -110, width: 3000, height: 1700, zoom: 6, scale: 100 });
  const expected = (state) => Core.stateNamesOn(state).map(({ name }) => name.toUpperCase());
  const { STATES, ALL_STATES } = Core;
  for (const state of STATES) {
    Core.showState(state.code);
    globalThis.TornadoUI.createLabels({ map: wide, index });
    assert.deepEqual(states(), expected(state), state.name);
  }
  Core.showState('ALL');
  const labels = globalThis.TornadoUI.createLabels({ map: wide, index });
  assert.deepEqual(states(), expected(ALL_STATES));
  labels.focusOn(STATES.find(({ code }) => code === 'TX'));
  labels.setChosen(null);
  assert.deepEqual(states(), expected(STATES.find(({ code }) => code === 'TX')));
  labels.focusOn(null);
  labels.setChosen(null);
  assert.deepEqual(states(), expected(ALL_STATES));
  Core.showState('AR');
});

test('the name of a state on a border stands off the line by its drop, at every zoom', () => {
  const index = { cities: [], counties: [] };
  const [north, west] = [42, -110];
  for (const [zoom, scale] of [[6, 100], [8, 400]]) {
    globalThis.TornadoUI.createLabels({ map: openMap({ north, west, width: 30 * scale, height: 17 * scale, zoom, scale }), index });
    const arkansas = Core.stateNamesOn(Core.shownState());
    assert.ok(arkansas.some(({ drop }) => drop < 0) && arkansas.some(({ drop }) => drop > 0));
    for (const { name, position: [lat, lon], drop } of arkansas) {
      assert.deepEqual(nodeOf(name.toUpperCase()).at, { x: (lon - west) * scale, y: (north - lat) * scale + drop }, `${name} at zoom ${zoom}`);
    }
  }
});

test('the stylesheet draws a city and a capital in the room this code keeps for them', () => {
  const read = (path) => readFileSync(new URL(`../../assets/${path}`, import.meta.url), 'utf8');
  const [code, css] = [read('js/map-labels.js'), read('css/map.css')];
  const ruleOf = (selector) => css.split(`\n${selector} {`)[1]?.split('}')[0] ?? '';
  for (const kind of ['city', 'capital']) {
    const [, size, gap] = code.match(new RegExp(`${kind}: \\{ font: '700 (\\d+)px [^}]*gap: (\\d+)`));
    const right = ruleOf(`.map-label.${kind} span`);
    assert.ok(right.includes(`transform: translate(${gap}px, -50%);`), `${kind}, right of its mark`);
    assert.ok(right.includes(`font-size: ${size}px;`) && right.includes('font-weight: 700;'), `${kind}, its letters`);
    assert.ok(ruleOf(`.map-label.${kind}.left span`).includes(`transform: translate(calc(-100% - ${gap}px), -50%);`), `${kind}, left of its mark`);
  }
});
