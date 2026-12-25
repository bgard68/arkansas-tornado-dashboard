// What the map files hand to Leaflet: safe tooltips, only the wanted paths, and warned areas
// that cannot be taken for tornadoes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, idsOf, sampleData } from './helpers/load-core.mjs';
import { FakeElement, fakeDocument } from './helpers/fake-dom.mjs';
import { createFakeLeaflet, fakeLayer, tooltips } from './helpers/fake-leaflet.mjs';

const leaflet = createFakeLeaflet();
globalThis.document = fakeDocument;
globalThis.L = leaflet.L;
await import('../../assets/js/dom.js');
await import('../../assets/js/tornado-view.js');
await import('../../assets/js/map-areas.js');
await import('../../assets/js/map-paths.js');
await import('../../assets/js/map-legend.js');
const UI = globalThis.TornadoUI;

const data = sampleData();
const index = Core.buildPlaceIndex(data);
const map = fakeLayer('map');
map.getZoom = () => 7;
const shared = { map, renderer: {}, getPalette: () => ({ ef: () => 'red', warned: 'violet' }) };
const areas = UI.createAreaLayers({
  ...shared, index, warnings: data.lastNight.warnings, onSelectPlace() {},
});
const paths = UI.createPathLayer({ ...shared, tornadoes: data.tornadoes, onChoose() {} });
const [counties, cities, warned, , pathGroup] = leaflet.groups;

// Leaflet writes a tooltip given as a string straight into the page as markup
// (CVE-2025-69993, versions up to 1.9.4).
test('every map tooltip is a DOM node, never a string', () => {
  // Choosing a tornado and a city draws more layers, which must not add tooltips either.
  paths.select(data.tornadoes[0]);
  areas.choose(index.cities[0], 10);
  paths.show(data.tornadoes);
  assert.equal(tooltips.length, 4, 'counties, cities, warned areas and paths');
  for (const { content, layers } of tooltips) {
    assert.ok(layers.size > 0);
    for (const layer of layers) assert.ok(content(layer) instanceof FakeElement);
  }
  paths.select(null);
  areas.choose(null, null);
});

test('the map draws exactly the tornadoes it is given', () => {
  const drawn = () => idsOf([...pathGroup.children].map(({ tornado }) => tornado)).sort();
  paths.show(data.tornadoes);
  assert.deepEqual(drawn(), idsOf(data.tornadoes).sort());
  paths.show(data.tornadoes.slice(0, 2));
  assert.deepEqual(drawn(), idsOf(data.tornadoes.slice(0, 2)).sort());
  paths.show([]);
  assert.deepEqual(drawn(), []);
});

test('warned areas are off until asked for, dashed, and the only dashed thing on the map', () => {
  assert.equal(warned.onMap, false);
  areas.showWarned(true);
  assert.equal(warned.onMap, true);
  areas.showWarned(false);
  assert.equal(warned.onMap, false);
  paths.show(data.tornadoes);
  for (const { options } of warned.children) assert.match(options.dashArray, /^[1-9][0-9]* [1-9][0-9]*$/);
  for (const group of [counties, cities, pathGroup]) {
    for (const { options } of group.children) assert.equal(options.dashArray, undefined);
  }
});

test('a warned area is named as one in its tooltip and, while shown, in the legend', () => {
  for (const layer of warned.children) assert.match(warned.tip(layer).textContent, /^Warned area, not a tornado path/);
  const container = fakeDocument.createElement('div');
  const legend = UI.createLegend(container);
  assert.doesNotMatch(container.textContent, /Warned/);
  legend.update({ showWarned: true });
  assert.match(container.textContent, /Warned area, not a tornado path/);
  legend.update({ showWarned: false });
  assert.doesNotMatch(container.textContent, /Warned/);
});

test('a path belongs to the record that was shown last, so a click gives that one', () => {
  const [first, ...others] = data.tornadoes;
  const ofOtherState = { ...first, inj: 99 };
  paths.show([ofOtherState, ...others]);
  const drawn = [...pathGroup.children].map(({ tornado }) => tornado);
  assert.equal(drawn.length, data.tornadoes.length);
  assert.ok(drawn.includes(ofOtherState) && !drawn.includes(first));
  paths.show(data.tornadoes);
  assert.ok([...pathGroup.children].some(({ tornado }) => tornado === first));
});

test('the tip of a path goes when other tornadoes are shown', (t) => {
  const close = t.mock.fn();
  pathGroup.closeTooltip = close;
  paths.show(data.tornadoes.slice(0, 1));
  assert.equal(close.mock.callCount(), 1);
  paths.show(data.tornadoes);
});
