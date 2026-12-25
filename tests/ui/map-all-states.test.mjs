// The map with all states: a line around each, and city outlines made only where the reader looks.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';
import { sampleFiles } from './helpers/all-states-sample.mjs';
import { fakeDocument } from './helpers/fake-dom.mjs';
import { createFakeLeaflet, fakeLayer } from './helpers/fake-leaflet.mjs';

const leaflet = createFakeLeaflet();
const outlines = [];
const stateLines = fakeLayer('group');
globalThis.document = fakeDocument;
globalThis.L = { ...leaflet.L, polyline: (points, options) => { outlines.push({ points, options }); return fakeLayer('line', options); } };
for (const file of ['dom', 'tornado-view', 'map-areas', 'map-state-lines']) await import(`../../assets/js/${file}.js`);
const UI = globalThis.TornadoUI;

Core.showState('ALL');
const files = sampleFiles();
// Texas is moved away from the others, so that a view can hold one without the rest.
const move = (item) => (Array.isArray(item[0]) ? item.map(move) : [item[0], item[1] - 20]);
for (const county of files.at(-1).counties) county.polygons = county.polygons.map(move);
const data = Core.joinStates(files);
const index = Core.buildPlaceIndex(data);
const shared = { map: { ...stateLines, hasLayer: ({ onMap }) => onMap }, renderer: {}, index, getPalette: () => ({ stateLine: 'white' }) };

test('each state has a line of its own that a click goes through', () => {
  UI.createStateLines(shared);
  assert.equal(outlines.length, 7);
  for (const { points, options } of outlines) {
    assert.ok(points.length > 0);
    assert.deepEqual([options.color, options.interactive], ['white', false]);
  }
});

test('city outlines are made once, close up, and only for a state in view', () => {
  const areas = UI.createAreaLayers({ ...shared, warnings: [], onSelectPlace() {} });
  const before = leaflet.groups.length;
  const texas = { intersects: ([[, west]]) => west < -110 };
  assert.equal(areas.showCities(7.9, texas), false);
  assert.equal(leaflet.groups.length, before);

  assert.equal(areas.showCities(8, texas), true);
  assert.equal(leaflet.groups.length, before + 1);
  const cities = leaflet.groups.at(-1);
  assert.ok(cities.onMap && cities.children.size > 0);
  for (const { item } of cities.children) assert.equal(Core.stateOfPlace(item.id).code, 'TX');

  assert.equal(areas.showCities(9, texas), false, 'nothing new');
  areas.showCities(7, texas);
  assert.equal(cities.onMap, false);
  assert.equal(areas.showCities(8, texas), true);
  assert.equal(leaflet.groups.length, before + 1);
  assert.equal(areas.showCities(8, { intersects: () => true }), true);
  assert.equal(leaflet.groups.length, before + 7);
});
