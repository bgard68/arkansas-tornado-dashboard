// One state in focus on the map with all states: it stands out and fills the map, and beside it
// there are only dim outlines that cannot be clicked.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { Core } from './helpers/load-core.mjs';
import { addCrossing, sampleFiles, share } from './helpers/all-states-sample.mjs';
import { fakeDocument } from './helpers/fake-dom.mjs';

/** A map layer that notes its style and, in `calls`, every move to the front. */
const calls = [];
function layerOf(name, options = {}, children = new Set()) {
  const layer = {
    name, options: { ...options }, children, handlers: new Map(), tip: null, onMap: false,
    addTo() { layer.onMap = true; return layer; },
    remove() { layer.onMap = false; },
    on(type, listener) { layer.handlers.set(type, listener); return layer; },
    bindTooltip(content) { layer.tip = content; return layer; },
    addLayer: (child) => children.add(child),
    clearLayers: () => children.clear(),
    closeTooltip: () => calls.push(`${name} tip closed`),
    eachLayer: (visit) => children.forEach(visit),
    setStyle(style) { Object.assign(layer.options, style); children.forEach((child) => child.setStyle(style)); },
    getBounds: () => ({ pad: () => ({}), isValid: () => children.size > 0 }),
    bringToFront: () => calls.push(`${name} to front`),
    bringToBack() {},
  };
  return layer;
}
const groups = [];
const lines = [];
const framed = [];
const mapEvents = new Map();
let zoom = 5;
const map = {
  fitBounds: (bounds) => framed.push(bounds),
  setMaxBounds() {}, setMaxZoom() {}, invalidateSize() {}, getZoom: () => zoom, getBounds: () => ({ intersects: () => true }),
  on(type, listener) { mapEvents.set(type, listener); return map; },
  hasLayer: ({ onMap }) => onMap,
};
Object.assign(globalThis, {
  document: fakeDocument,
  matchMedia: () => ({ matches: false }),
  // Takes a callback as the browser's own does. Nothing is resized here, so it is never called.
  ResizeObserver: class {
    constructor(callback) { this.callback = callback; }
    observe() {}
  },
  L: {
    map: () => map,
    canvas: () => ({}),
    control: { zoom: () => ({ addTo() {} }) },
    polygon: (_points, options) => layerOf('area', options),
    polyline(_points, options) { lines.push(layerOf(`line ${lines.length}`, options)); return lines.at(-1); },
    featureGroup(children) { groups.push(layerOf(children === undefined ? 'areas' : 'lines', {}, new Set(children))); return groups.at(-1); },
  },
});
for (const file of ['dom', 'tornado-view', 'map-areas', 'map-state-lines', 'map']) await import(`../../assets/js/${file}.js`);
const UI = globalThis.TornadoUI;

const palette = {
  land: 'land', border: 'border', stateLine: 'line', stateHighlight: 'bright', city: 'city', cityBorder: 'city border', accent: 'accent', warned: 'warned',
  dimmed: { land: 'dim land', border: 'dim border', stateLine: 'dim line' },
};
const named = []; // the states whose names were asked for
Object.assign(UI, {
  createPathLayer: () => ({ show: () => calls.push('paths shown'), select: () => calls.push('selected path drawn'), setTier() {}, restyle() {} }),
  createLabels: () => ({ focusOn: (state) => named.push(state), setChosen() {}, setSelected() {} }),
  readPalette: () => ({ ...palette }),
});

const files = addCrossing(sampleFiles(), {}, { AR: { share: share(3, 1) }, TX: { share: share(12, 5) } });
// The states are set side by side, so that the frame of one differs from that of the others.
const shift = (item, by) => (Array.isArray(item[0]) ? item.map((part) => shift(part, by)) : [item[0], item[1] + by]);
for (const [at, { counties }] of files.entries()) {
  for (const county of counties) county.polygons = county.polygons.map((polygon) => shift(polygon, at * 10));
}
Core.showState('ALL');
const open = Core.createScopes(Core.joinStates(files), new Map(Core.STATES.map((state, at) => [state, files[at]])));
const everything = open(Core.ALL_STATES);
const container = { addEventListener() {}, classList: { add() {}, remove() {} } };
const dashboardMap = UI.createMap({
  container,
  index: everything.index,
  tornadoes: everything.data.tornadoes,
  warnings: everything.data.lastNight.warnings,
  onSelectPlace() {}, onChooseTornado() {}, onTierChange() {},
});
const [counties] = groups;
const warned = groups.find(({ children }) => [...children].some(({ options }) => options.dashArray));

const stateOf = (code) => Core.STATES.find((state) => state.code === code);
function show(state, rest = {}) {
  const scope = open(state);
  dashboardMap.update({ scope, tornadoes: scope.data.tornadoes, place: null, radiusMiles: null, selected: null, showWarned: false, ...rest });
}
const lineLooks = () => lines.map(({ options }) => `${options.color} ${options.weight}`);
const codeOf = ({ item }) => Core.stateOfPlace(item.id).code;

beforeEach(() => {
  zoom = 5;
  show(Core.ALL_STATES);
  for (const list of [calls, framed, named]) list.length = 0;
});

test('without a focus every state looks alike and every county can be clicked', () => {
  assert.deepEqual(new Set(lineLooks()), new Set(['line 1.5']));
  assert.equal(new Set([...counties.children].map(codeOf)).size, 7);
  for (const { options } of counties.children) assert.deepEqual([options.fillColor, options.interactive], ['land', true]);
});

test('every state in focus has the bright border, and the others are dim and cannot be clicked', () => {
  for (const [at, state] of Core.STATES.entries()) {
    show(state);
    assert.deepEqual(lineLooks(), Core.STATES.map((_, other) => (other === at ? 'bright 4' : 'dim line 1.5')), state.name);
    for (const county of counties.children) {
      const own = codeOf(county) === state.code;
      assert.deepEqual([county.options.fillColor, county.options.interactive], own ? ['land', true] : ['dim land', false], state.name);
    }
    assert.equal(calls.filter((call) => call.startsWith('line ')).at(-1), `line ${at} to front`, 'its border is not covered by a neighbor');
    assert.equal(named.at(-1), state);
    assert.ok(calls.includes('areas tip closed'));
  }
});

test('the map goes to the state, stays there for Reset, and goes back to all', () => {
  show(stateOf('TX'));
  const texas = framed.at(-1);
  const at = Core.STATES.indexOf(stateOf('TX'));
  const [south, west, north, east] = Core.boundingBox(files[at].counties.flatMap(({ polygons }) => polygons));
  assert.deepEqual(texas, [[south, west], [north, east]]);
  framed.length = 0;
  show(stateOf('TX'), { showWarned: false });
  assert.deepEqual(framed, [], 'nothing changed, so the map stays where the reader put it');
  dashboardMap.showWholeState();
  assert.deepEqual(framed.at(-1), texas);
  show(Core.ALL_STATES);
  const [[, allWest], [, allEast]] = framed.at(-1);
  assert.ok(allWest < west || allEast > east);
});

test('close up, only the cities of the state in focus have outlines', () => {
  zoom = 8;
  const cities = () => groups.filter(({ onMap, children }) => onMap && [...children].some(({ item }) => item?.type === 'city')).flatMap(({ children }) => [...children]);
  show(stateOf('TX'));
  mapEvents.get('moveend')();
  assert.deepEqual(new Set(cities().map(codeOf)), new Set(['TX']));
  show(stateOf('MO'));
  mapEvents.get('moveend')();
  assert.deepEqual(new Set(cities().map(codeOf)), new Set(['MO']));
  show(Core.ALL_STATES);
  mapEvents.get('moveend')();
  assert.equal(new Set(cities().map(codeOf)).size, 7);
});

test('names on the map are those of the shown page: with the state only when all are shown', () => {
  const texan = [...counties.children].find((county) => codeOf(county) === 'TX');
  assert.match(counties.tip(texan).textContent, /, TX/);
  show(stateOf('TX'));
  assert.doesNotMatch(counties.tip(texan).textContent, /, TX/);
});

test('warned areas are those of the state in focus', () => {
  const ids = () => [...warned.children].map(({ item }) => item.id).sort();
  const all = ids();
  show(stateOf('LA'), { showWarned: true });
  assert.deepEqual(ids(), files[Core.STATES.indexOf(stateOf('LA'))].lastNight.warnings.map(({ id }) => id).sort());
  assert.ok(ids().length > 0 && ids().length < all.length);
  show(Core.ALL_STATES);
  assert.deepEqual(ids(), all);
});

test('the selected path stays above the borders', () => {
  show(stateOf('TN'));
  const order = ['paths shown', 'lines to front', `line ${Core.STATES.indexOf(stateOf('TN'))} to front`, 'selected path drawn'].map((call) => calls.lastIndexOf(call));
  assert.ok(!order.includes(-1), calls.join());
  assert.deepEqual(order, order.toSorted((a, b) => a - b), calls.join());
});

test('other colors keep the focus', () => {
  show(stateOf('OK'));
  Object.assign(palette, { stateHighlight: 'other bright', dimmed: { ...palette.dimmed, land: 'other dim land' } });
  dashboardMap.restyle();
  assert.equal(lineLooks()[Core.STATES.indexOf(stateOf('OK'))], 'other bright 4');
  for (const county of counties.children) {
    const own = codeOf(county) === 'OK';
    assert.deepEqual([county.options.fillColor, county.options.interactive], own ? ['land', true] : ['other dim land', false]);
  }
});
