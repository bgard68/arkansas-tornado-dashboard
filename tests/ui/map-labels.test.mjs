// Names on the map: there from the start, and never on top of the chosen path.
import assert from 'node:assert/strict';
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
  latLngBounds: (points) => ({ getCenter: () => points[0] }),
  DomUtil: { setPosition() {} },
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
const names = () => pane.children.map(({ textContent }) => textContent);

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
