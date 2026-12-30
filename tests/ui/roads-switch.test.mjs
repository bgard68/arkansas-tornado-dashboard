// The Roads switch as the reader meets it: a labelled box that the page ticks when it opens, the key to the
// lines and the notes beside it, which are also read out, and the wiring in app.js.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';
import { elementsIn, fakeDocument } from './helpers/fake-dom.mjs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const elements = new Map();
function getElementById(id) {
  if (!elements.has(id)) elements.set(id, fakeDocument.createElement('div'));
  return elements.get(id);
}
globalThis.document = { ...fakeDocument, getElementById };
globalThis.location = { search: '' };
globalThis.matchMedia = () => ({ matches: false });
for (const file of ['dom', 'panel-guard', 'tornado-view', 'state-data', 'loading-messages', 'map-legend', 'roads-control', 'scoped-panels']) {
  await import(`../../assets/js/${file}.js`);
}
const UI = globalThis.TornadoUI;
const { createLegend } = UI; // the real one: app.js below gets a stand-in

const BARE_BAR = ['div', 'label', 'input', 'div', 'ul', 'p', 'p'];
const CAUTION = 'Paths are approximate: do not read them to the street.';
const HIDDEN = 'Roads are hidden this close: paths are not exact to the street.';
const FAILED = 'Roads for Texas could not be loaded. Switch Roads off and on to try again.';
const kind = (wanted) => Core.ROAD_CLASSES.find(({ id }) => id === wanted);
/** What map-roads.js reports: here every road is on the map at zoom 9, unless the test says otherwise. */
const status = (rest = {}) => ({ on: true, zoom: 9, kinds: Core.ROAD_CLASSES, loading: [], failed: [], ...rest });
const partsOf = (container) => {
  const [label, words] = container.children;
  const [key, failure, note] = words.children;
  return { label, words, key, failure, note, box: label.children[0] };
};
function makeControl() {
  const container = fakeDocument.createElement('div');
  const [toggled, said] = [[], []];
  const control = UI.createRoadsControl({ container, onToggle: (on) => toggled.push(on), announce: (text) => said.push(text) });
  return { container, control, ...partsOf(container), toggled, said };
}

test('the switch is a real checkbox inside its visible label, and starts unticked with nothing beside it', () => {
  const { container, label, key, failure, note, box, toggled } = makeControl();
  assert.deepEqual(elementsIn(container).map(({ tagName }) => tagName), BARE_BAR);
  assert.equal(elementsIn(container)[1], label, 'the label comes first, so words that come and go do not move it');
  assert.equal(box.attributes.get('type'), 'checkbox');
  assert.equal(label.textContent, 'Roads');
  assert.equal(box.checked, false);
  assert.equal(box.attributes.get('autocomplete'), 'off', 'a reload must not tick it again');
  assert.equal(box.attributes.get('aria-describedby'), `${failure.attributes.get('id')} ${note.attributes.get('id')}`);
  assert.ok(!box.attributes.has('tabindex') && !box.attributes.has('disabled'), 'the keyboard reaches it as any checkbox');
  assert.deepEqual([key.hidden, key.children.length, failure.textContent, note.textContent, toggled], [true, 0, '', '', []]);
});

test('ticking and unticking tell the page, each time once', () => {
  const { box, toggled } = makeControl();
  for (const on of [true, false, true]) {
    box.checked = on;
    box.listeners.get('change')();
  }
  assert.deepEqual(toggled, [true, false, true]);
});

test('the notes are shown as text and read out, once for each thing that is new', () => {
  const { control, failure, note, said } = makeControl();
  const shown = () => [failure.textContent, note.textContent];
  control.show(status({ zoom: 3.9, kinds: [] }));
  control.show(status({ zoom: 3.9, kinds: [] }));
  assert.deepEqual([shown(), said], [['', 'Zoom in to see roads.'], ['Zoom in to see roads.']]);
  control.show(status({ kinds: [], loading: ['Texas'] }));
  control.show(status({ kinds: [], failed: ['Texas'] }));
  control.show(status({ kinds: [], failed: ['Texas'] }));
  assert.deepEqual(shown(), [FAILED, '']);
  control.show(status({ kinds: [], failed: ['Texas'], zoom: 13.1 }));
  assert.deepEqual(shown(), [FAILED, HIDDEN]);
  control.show(status({ kinds: [], failed: ['Texas'] }));
  assert.deepEqual(shown(), [FAILED, '']);
  assert.deepEqual(said, ['Zoom in to see roads.', 'Loading roads for Texas.', FAILED, HIDDEN]);
  control.show(status());
  control.show(status({ on: false, kinds: [] }));
  assert.deepEqual(shown(), ['', '']);
  assert.equal(said.length, 4, 'nothing is read out when the notes empty');
  control.show(status({ kinds: [], failed: ['Texas'] }));
  assert.equal(said.at(-1), FAILED, 'a new failure after another try is said again');
  control.show(status({ zoom: 12 }));
  assert.deepEqual([shown(), said.at(-1)], [['', CAUTION], CAUTION]);
});

test('a failure is not set as a caption: it has its own place, before the note', () => {
  const { failure, note, words } = makeControl();
  assert.deepEqual(words.children.slice(1), [failure, note]);
  assert.equal(failure.attributes.get('class'), 'roads-failure');
  assert.equal(note.attributes.get('class'), 'note');
  assert.match(read('assets/css/map.css'), /\.roads-failure \{\s*color: var\(--ink\);/);
});

test('a state name with markup in it would be shown as text', () => {
  const { container, control, failure } = makeControl();
  control.show(status({ kinds: [], failed: ['<img src=x onerror=alert(1)>'] }));
  assert.match(failure.textContent, /^Roads for <img src=x onerror=alert\(1\)> could not be loaded/);
  assert.deepEqual(elementsIn(container).map(({ tagName }) => tagName), BARE_BAR);
});

test('the key beside the box names the roads that are on the map now, and goes when they go', () => {
  const { control, key } = makeControl();
  const entries = () => key.children.map((entry) => entry.textContent);
  const samples = () => key.children.map((entry) => entry.children[0]);
  control.show(status({ zoom: 3.9, kinds: [] }));
  assert.deepEqual([key.hidden, entries()], [true, []], 'ticked, but no road is drawn this far out');
  control.show(status({ zoom: 7.2, kinds: [kind(1)] }));
  assert.deepEqual([key.hidden, entries()], [false, ['Interstates']]);
  assert.deepEqual(samples().map(({ style }) => style.height), ['1.2px']);
  control.show(status());
  assert.deepEqual(entries(), ['Interstates', 'U.S. highways', 'State highways and other main roads']);
  assert.deepEqual(samples().map(({ style }) => style.height), ['1.75px', '1.75px', '1px']);
  for (const [at, sample] of samples().entries()) {
    assert.equal(sample.attributes.get('class'), at === 0 ? 'sample road-sample interstate' : 'sample road-sample', 'an interstate has a color of its own');
    assert.equal(sample.attributes.get('aria-hidden'), 'true', 'the words beside it say what it is');
  }
  for (const entry of key.children) assert.deepEqual(elementsIn(entry).map(({ tagName }) => tagName), ['li', 'span']);
  control.show(status({ zoom: 12 }));
  assert.deepEqual(samples().map(({ style }) => style.height), ['2.5px', '2.5px', '1.25px'], 'as thick as the map draws them now');
  control.show(status({ zoom: 13.5, kinds: [] }));
  assert.deepEqual([key.hidden, entries()], [true, []]);
  control.show(status());
  control.show(status({ on: false, kinds: [] }));
  assert.deepEqual([key.hidden, entries()], [true, []]);
});

test('the legend under the map says nothing about roads: their key is beside the switch', () => {
  const container = fakeDocument.createElement('div');
  const legend = createLegend(container);
  legend.setTier(2);
  legend.update({ showWarned: true });
  assert.doesNotMatch(container.textContent, /road|interstate|highway/i);
  assert.deepEqual(Object.keys(legend).sort(), ['setTier', 'update']);
});

// app.js with stand-ins for every panel but the switch. Each test opens the page afresh.
let given = {};
let calls = [];
let visits = 0;
async function openApp({ map = {}, createMap = null } = {}) {
  given = {};
  calls = [];
  elements.clear();
  for (const name of ['Legend', 'Map', 'Filters', 'PlaceChip', 'StatTiles', 'EmptyNotice', 'Ranking', 'YearChart',
    'MonthChart', 'TornadoList', 'SelectedPanel', 'LastNightPanel', 'RailOrder']) {
    UI[`create${name}`] = (options) => {
      given[name] = options;
      const part = { update() {}, setTier() {}, showWholeState() {}, zoomToTornado() {} };
      return name === 'Map' ? { ...part, showRoads: (on) => calls.push(`map roads ${on}`), ...map } : part;
    };
  }
  if (createMap !== null) UI.createMap = createMap;
  Object.assign(UI, { initTabs: () => () => {}, initPlaceSearch() {}, initTheme() {}, showFreshness() {}, showSources() {}, showStateWords() {}, initStatePicker() {} });
  visits += 1;
  await import(`../../assets/js/app.js?roads=${visits}`);
}
const pageBox = () => elementsIn(getElementById('roads')).find(({ tagName }) => tagName === 'input');
function tickPageBox(on = true) {
  pageBox().checked = on;
  pageBox().listeners.get('change')();
}
const announced = () => getElementById('announcement').textContent;
const roadsSaid = () => getElementById('roads-announcement').textContent;

test('the page opens with roads on: the box is ticked and the map told once', async () => {
  await openApp();
  assert.equal(pageBox().checked, true);
  assert.deepEqual(calls, ['map roads true']);
  assert.equal(getElementById('roads').textContent, 'Roads');
  assert.notEqual(getElementById('roads').hidden, true);
});

test('the box switches the roads of the map, and the map answers to the words beside the box and to screen readers', async () => {
  await openApp();
  const opened = announced();
  tickPageBox(false);
  tickPageBox();
  assert.deepEqual(calls, ['map roads true', 'map roads false', 'map roads true']);
  given.Map.onRoadsStatus(status({ zoom: 3.9, kinds: [] }));
  assert.equal(getElementById('roads').textContent, 'RoadsZoom in to see roads.');
  assert.equal(roadsSaid(), 'Zoom in to see roads.');
  assert.equal(announced(), opened, 'what the page said stays');
  given.Map.onRoadsStatus(status({ zoom: 6.2, kinds: [kind(1)] }));
  assert.equal(getElementById('roads').textContent, 'RoadsInterstatesInterstates only at this zoom. Zoom in for more roads.');
  tickPageBox(false);
  given.Map.onRoadsStatus(status({ on: false, kinds: [] }));
  assert.deepEqual(calls.slice(-2), ['map roads true', 'map roads false']);
  assert.equal(getElementById('roads').textContent, 'Roads');
  assert.doesNotMatch(getElementById('legend').textContent, /could not be shown/, 'the legend is not asked anything about roads');
});

test('the page and the roads each have a place to speak in, so that neither writes over the other', async () => {
  const duringUpdate = [];
  await openApp({ map: { update() { duringUpdate.shift()?.(); } } });
  const shownText = /^\d+ tornado(es)? shown\.$/;
  // As when another state comes into focus with roads on: the map reports on its roads while the page updates.
  duringUpdate.push(() => given.Map.onRoadsStatus(status({ kinds: [], loading: ['Texas'] })));
  given.Filters.onChange({ minEf: 1 });
  assert.match(announced(), shownText);
  assert.equal(roadsSaid(), 'Loading roads for Texas.');
  // The other way round: the page first, then the roads.
  given.Filters.onChange({ minEf: 2 });
  const afterFilter = announced();
  given.Map.onRoadsStatus(status({ zoom: 12 }));
  assert.deepEqual([announced(), roadsSaid()], [afterFilter, CAUTION]);
  given.Map.onRoadsStatus(status({ zoom: 13.5, kinds: [] }));
  given.Filters.onChange({ minEf: 3 });
  assert.match(announced(), shownText);
  assert.equal(roadsSaid(), HIDDEN);
  // Both places are in the page from the start, out of sight, and read out when the reader is not busy.
  for (const id of ['announcement', 'roads-announcement']) {
    assert.ok(read('index.html').includes(`<p id="${id}" class="visually-hidden" role="status"></p>`), id);
  }
});

test('without the map the Roads box is not shown, from the start or once the map has failed', async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  await openApp({ createMap() { throw new Error('no map'); } });
  assert.equal(getElementById('roads').hidden, true);
  assert.match(getElementById('map').textContent, /^The map could not be shown/);

  let broken = false;
  await openApp({ map: { update() { if (broken) throw new Error('the map broke'); } } });
  assert.notEqual(getElementById('roads').hidden, true);
  broken = true;
  given.Filters.onChange({ minEf: 1 });
  assert.equal(getElementById('roads').hidden, true, 'after a failure while the page updates');

  await openApp({ map: { showRoads() { throw new Error('the map broke'); } } });
  assert.equal(getElementById('roads').hidden, true, 'after a failure as roads are switched on: never a box that does nothing');

  let asked = 0;
  await openApp({ map: { showRoads() { asked += 1; if (asked > 1) throw new Error('the map broke'); } } });
  assert.notEqual(getElementById('roads').hidden, true);
  tickPageBox(false);
  assert.equal(getElementById('roads').hidden, true, 'after a failure when the reader uses the box');
  assert.equal(errors.mock.callCount(), 4);
});

test('a failure in the roads shows in the Roads bar, and the map carries on', async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const views = [];
  await openApp({ map: { update: (view) => views.push(view) } });
  const ran = [];
  given.Map.guardRoads(() => ran.push('roads work'));
  assert.deepEqual(ran, ['roads work']);
  assert.doesNotThrow(() => given.Map.guardRoads(() => { throw new Error('a road broke'); }));
  assert.equal(getElementById('roads').textContent, 'The roads could not be shown. The rest of the page still works.');
  assert.equal(errors.mock.callCount(), 1);
  given.Map.guardRoads(() => ran.push('more roads work'));
  assert.deepEqual(ran, ['roads work'], 'no roads work after the failure');
  const before = views.length;
  given.Filters.onChange({ minEf: 2 });
  assert.equal(views.length, before + 1, 'the map is still updated');
  assert.doesNotMatch(getElementById('map').textContent, /could not be shown/);
  assert.notEqual(getElementById('roads').hidden, true);
});

test('the box stands by the legend, is big enough to tap, and the words beside it have room that is always kept', () => {
  assert.match(read('index.html'), /<div id="legend" class="legend-bar"><\/div>\s*<div id="roads" class="roads-bar"><\/div>\s*<\/section>/);
  const css = read('assets/css/map.css');
  assert.match(css, /\.roads-switch \{[^}]*?min-height: var\(--switch-height\);/);
  const heights = [...css.matchAll(/--switch-height: (\d+px|var\(--control-height\));/g)].map(([, height]) => height);
  assert.deepEqual(heights, ['28px', 'var(--control-height)'], 'a mouse gets 28 pixels, a finger a whole control');
  // Kept from 600 pixels on, and fixed beside the rail, where a taller bar would take from the map.
  const wide = css.slice(css.indexOf('@media (min-width: 600px)'), css.indexOf('@media (min-width: 1024px)'));
  assert.match(wide, /\.roads-words \{[^}]*--room: calc\(\(var\(--switch-height\) - 16px\) \/ 2 \+ 48px\);[^}]*min-height: var\(--room\);/);
  assert.match(css.slice(css.indexOf('@media (min-width: 1024px)')), /\.roads-words \{\s*height: var\(--room\);\s*overflow-y: auto;/);
});
