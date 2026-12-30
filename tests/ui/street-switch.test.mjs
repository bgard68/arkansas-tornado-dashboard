// The Street map switch: a second box in the Roads bar that only the reader ticks. Nothing is
// asked of the street map's server before that, whatever the page address, the storage or a
// data file say. While it is ticked the map makes room for the streets, and gives all of it
// back when the box is unticked or a picture does not come. app.js, map.js and map-street.js
// are the real ones here, on the stand-in map.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { openPage } from './helpers/fake-map.mjs';
import { elementsIn, fakeDocument } from './helpers/fake-dom.mjs';
import { sampleData } from './helpers/load-core.mjs';
import { CAUTION, Core, UI, isRoad, roadsFileWithNumbers } from './helpers/roads-sample.mjs';

// The real names on the map, and the rest of what app.js needs.
for (const file of ['map-labels', 'state-data', 'loading-messages', 'scoped-panels', 'map-street', 'street-control']) {
  await import(`../../assets/js/${file}.js`);
}
const realParts = { createMap: UI.createMap };
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

const SOURCE = 'Street map loads images from OpenStreetMap, which sees your internet address and the area you view.';
const STREETS = 'Paths are approximate. A line over a street or building does not mean it was hit.';
const INSTEAD = 'The street map has its own roads, so those of the Roads box are not drawn.';
const FAILED = 'The street map could not be loaded.';
const GONE = 'The roads could not be shown. The rest of the page still works.';
const HOSTILE = '<img src=x onerror=alert(1)>';
const ELSEWHERE = '//tiles.example/{z}/{x}/{y}.png';
/** The Roads bar with both boxes and nothing said: each box in its label, then the key, two notes for the roads and two for the street map. */
const BARE_BAR = ['div', 'label', 'input', 'label', 'input', 'div', 'ul', 'p', 'p', 'p', 'p'];
const ARKANSAS = [33, -94, 36, -92];
const NUMBERS = [[1, 40, 35, -92.9], [2, 67, 35.5, -92.4]];

/** The parts of a bar that both controls have filled. */
function partsOf(container) {
  const [roadsLabel, label, words] = container.children;
  const [key, roadsFailure, roadsNote, failure, note] = words.children;
  return { roadsLabel, roadsBox: roadsLabel.children[0], label, box: label.children[0], words, key, roadsFailure, roadsNote, failure, note };
}
/** The switch alone, in a bar that the Roads switch has made. */
function makeSwitch() {
  const container = fakeDocument.createElement('div');
  const [toggled, said] = [[], []];
  UI.createRoadsControl({ container, onToggle() {}, announce() {} });
  const control = UI.createStreetControl({ container, onToggle: (on) => toggled.push(on), announce: (text) => said.push(text) });
  return { container, control, ...partsOf(container), toggled, said };
}
const street = (rest = {}) => ({ on: true, failed: false, zoom: 9, ...rest });

test('the notes say who is asked for the pictures, what a path over a street does not say, and that the Roads lines gave way', () => {
  const notes = (status, roadsTicked = false) => Core.streetMapNotes({ ...street(status), roadsTicked });
  const nothing = { failure: '', source: '', roads: '', caution: '' };
  assert.deepEqual(notes({ on: false }), nothing);
  assert.deepEqual(notes({ on: false, zoom: 16 }, true), nothing, 'off: nothing, whatever the zoom and the Roads box');
  assert.deepEqual(notes({}), { ...nothing, source: SOURCE });
  assert.deepEqual(notes({}, true), { ...nothing, source: SOURCE, roads: INSTEAD });
  for (const [zoom, caution] of [[10.9, ''], [10.994, ''], [10.999999999999998, STREETS], [11, STREETS], [11.000000000000002, STREETS], [17, STREETS]]) {
    assert.deepEqual(notes({ zoom }), { ...nothing, source: SOURCE, caution }, `zoom ${zoom}`);
  }
  assert.deepEqual(notes({ on: false, failed: true, zoom: 16 }), { ...nothing, failure: FAILED });
});

test('the switch is a real checkbox inside its visible label, after the Roads switch, and starts unticked with nothing said', () => {
  const { container, roadsLabel, roadsBox, label, box, words, failure, note, toggled, said } = makeSwitch();
  assert.deepEqual(elementsIn(container).map(({ tagName }) => tagName), BARE_BAR);
  assert.deepEqual(container.children, [roadsLabel, label, words], 'the Roads switch stays first, the words last');
  assert.deepEqual([roadsLabel.textContent, roadsBox.attributes.get('id'), roadsBox.checked], ['Roads', 'roads-switch', false], 'the Roads switch is as it was');
  assert.equal(box.attributes.get('type'), 'checkbox');
  assert.equal(label.textContent, 'Street map');
  assert.equal(label.attributes.get('class'), 'roads-switch street-switch', 'the size of the Roads switch, so a finger finds it as well');
  assert.equal(box.checked, false);
  assert.equal(box.attributes.get('autocomplete'), 'off', 'a reload must not tick it again');
  assert.equal(box.attributes.get('aria-describedby'), `${failure.attributes.get('id')} ${note.attributes.get('id')}`);
  assert.deepEqual([box.attributes.get('id'), failure.attributes.get('id'), note.attributes.get('id')], ['street-switch', 'street-failure', 'street-note']);
  assert.ok(!box.attributes.has('tabindex') && !box.attributes.has('disabled'), 'the keyboard reaches it as any checkbox');
  assert.deepEqual([failure.attributes.get('class'), note.attributes.get('class')], ['roads-failure', 'note']);
  assert.deepEqual([container.textContent, toggled, said], ['RoadsStreet map', [], []]);
});

test('ticking and unticking tell the page, each time once', () => {
  const { box, toggled } = makeSwitch();
  for (const on of [true, false, true]) {
    box.checked = on;
    box.listeners.get('change')();
  }
  assert.deepEqual(toggled, [true, false, true]);
});

test('the notes are shown as text and read out, each sentence once when it appears', () => {
  const { control, box, failure, note, said } = makeSwitch();
  const shown = () => [failure.textContent, note.textContent];
  control.show(street());
  control.show(street());
  assert.deepEqual([shown(), said, box.checked], [['', SOURCE], [SOURCE], true]);
  control.show(street({ zoom: 11 }));
  control.show(street({ zoom: 12.4 }));
  assert.deepEqual([shown(), said], [['', `${SOURCE} ${STREETS}`], [SOURCE, STREETS]], 'the first sentence is not read again');
  control.setRoadsTicked(true);
  assert.deepEqual([shown(), said.at(-1)], [['', `${SOURCE} ${INSTEAD} ${STREETS}`], INSTEAD]);
  control.setRoadsTicked(false);
  control.show(street({ zoom: 9 }));
  assert.deepEqual([shown(), said.length], [['', SOURCE], 3], 'nothing is read out when a note goes');
  control.show(street({ on: false }));
  assert.deepEqual([shown(), said.length, box.checked], [['', ''], 3, false]);
  control.setRoadsTicked(true);
  assert.deepEqual([shown(), said.length], [['', ''], 3], 'while the street map is off, the Roads box changes nothing here');
});

test('when the pictures do not come the box unticks itself and the bar says so once', () => {
  const { control, box, failure, note, said, toggled } = makeSwitch();
  box.checked = true;
  control.show(street());
  control.show(street({ on: false, failed: true }));
  control.show(street({ on: false, failed: true, zoom: 12 }));
  assert.deepEqual([failure.textContent, note.textContent, box.checked], [FAILED, '', false]);
  assert.deepEqual([said, toggled], [[SOURCE, FAILED], []], 'said once, and the page is asked for nothing: no second try');
  control.show(street({ on: false }));
  assert.equal(failure.textContent, '', 'the reader unticked and so cleared it');
  control.show(street());
  control.show(street({ on: false, failed: true }));
  assert.deepEqual(said.slice(2), [SOURCE, FAILED], 'a failure after another try is said again');
});

test('what the map says can only pick among the sentences written here: no text of its own reaches the bar', () => {
  const { container, control, failure, note } = makeSwitch();
  control.show({ on: HOSTILE, failed: HOSTILE, zoom: HOSTILE });
  control.setRoadsTicked(HOSTILE);
  assert.deepEqual(elementsIn(container).map(({ tagName }) => tagName), BARE_BAR);
  assert.deepEqual([failure.textContent, note.textContent], [FAILED, `${SOURCE} ${INSTEAD}`]);
  assert.doesNotMatch(container.textContent, /<|onerror/);
  assert.doesNotMatch(read('assets/js/street-control.js'), /location|Storage|search|hash|TORNADO|innerHTML/, 'the switch reads nothing of the page address, the storage or a data file');
});

test('a tick the browser put back by itself is taken away when the page is shown', () => {
  const { control, box, toggled } = makeSwitch();
  box.checked = true; // as a browser restores a form: no change is told
  control.pageShown(false);
  assert.deepEqual([box.checked, toggled], [false, []]);
  // The reader's own tick, made before the page had finished loading, stays.
  box.checked = true;
  box.listeners.get('change')();
  control.show(street());
  control.pageShown(false);
  assert.deepEqual([box.checked, toggled], [true, [true]]);
  // The whole page comes back from the browser's store with the street map on: it goes off.
  control.pageShown(true);
  assert.deepEqual([box.checked, toggled], [false, [true, false]]);
  control.show(street({ on: false }));
  control.pageShown(true);
  assert.deepEqual([box.checked, toggled], [false, [true, false]], 'off already: nothing to switch');
});

// app.js with stand-ins for every panel but the map and the two switches. Each test opens the page afresh.
const elements = new Map();
function getElementById(id) {
  if (!elements.has(id)) elements.set(id, fakeDocument.createElement('div'));
  return elements.get(id);
}
globalThis.document = { ...globalThis.document, getElementById };
let pageListeners = new Map();
globalThis.addEventListener = (type, listener) => pageListeners.set(type, listener);
let visits = 0;
const storageReads = [];
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem(key) { storageReads.push(key); return 'street'; }, setItem() {} } });
Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: globalThis.localStorage });

async function openApp({ protocol = 'https:', search = '', hash = '', zoom = 9, createMap = realParts.createMap } = {}) {
  elements.clear();
  pageListeners = new Map();
  globalThis.location = protocol === null ? { search, hash } : { search, protocol, hash }; // null: a page that does not say
  const page = openPage({ zoom, view: ARKANSAS, scale: 300 });
  for (const name of ['Legend', 'Filters', 'PlaceChip', 'StatTiles', 'EmptyNotice', 'Ranking', 'YearChart', 'MonthChart', 'TornadoList',
    'SelectedPanel', 'LastNightPanel', 'RailOrder']) {
    UI[`create${name}`] = () => ({ update() {}, setTier() {} });
  }
  Object.assign(UI, {
    createMap, initTabs: () => () => {}, initPlaceSearch() {}, initTheme() {}, showFreshness() {}, showSources() {}, showStateWords() {}, initStatePicker() {},
  });
  visits += 1;
  await import(`../../assets/js/app.js?street=${visits}`);
  const bar = getElementById('roads');
  const boxes = () => elementsIn(bar).filter(({ tagName }) => tagName === 'input');
  const use = (box, on) => {
    box.checked = on;
    box.listeners.get('change')();
  };
  const areas = () => page.drawOrder.filter(({ kind }) => kind === 'area');
  return {
    page, bar, boxes,
    tickRoads: (on = true) => use(boxes()[0], on),
    tickStreet: (on = true) => use(boxes()[1], on),
    /** The browser has run the roads script: `file` is what it left behind. */
    finishRoads(file) {
      globalThis.TORNADO_ROADS = file;
      page.scripts.at(-1).listeners.get('load')();
    },
    pageShown: (persisted) => pageListeners.get('pageshow')({ persisted }),
    said: () => getElementById('roads-announcement').textContent,
    /** What the map shows of ours: fills, names, road lines, signs, the zoom limit. */
    look: () => ({
      fills: [...new Set(areas().map(({ options }) => options.fillOpacity))],
      outlines: [...new Set(areas().map(({ options }) => options.weight))],
      names: (page.pane('labels')?.children ?? []).map(({ textContent }) => textContent),
      roads: page.drawOrder.filter(isRoad).length,
      signs: (page.pane('routes')?.children ?? []).map(({ textContent }) => textContent),
    }),
    /** The picture layers on the map now, and what stands over the map. */
    pictures: () => page.tiles.filter(({ onMap }) => onMap),
    credit: () => page.overMap.map(({ textContent }) => textContent),
  };
}

test('nothing is asked of the street map before its box is ticked, whatever the address, the storage or a data file say', async (t) => {
  const search = `?street=1&streetmap=on&roads=street&street-switch=on&tiles=${encodeURIComponent(ELSEWHERE)}`;
  const data = globalThis.TORNADO_DATA;
  t.after(() => { globalThis.TORNADO_DATA = data; });
  globalThis.TORNADO_DATA = { ...sampleData(), streetMap: true, street: 'on', tiles: ELSEWHERE };
  const visited = await openApp({ search, hash: '#street-map=on' });
  const { page, bar, boxes } = visited;
  page.moveTo(12, ARKANSAS);
  page.moveTo(9, ARKANSAS);
  visited.pageShown(false);
  if (boxes().length === 2) { // the page took the data file; otherwise it shows the file's problems and no map at all
    visited.finishRoads({ ...roadsFileWithNumbers('AR', NUMBERS), streetMap: true, tiles: ELSEWHERE });
    assert.deepEqual(boxes().map(({ checked }) => checked), [true, false]);
  }
  assert.deepEqual([page.tiles, page.overMap, page.maxZoom], [[], [], null]);
  assert.doesNotMatch(bar.textContent, /OpenStreetMap/);
  assert.deepEqual(storageReads, [], 'the storage is not even read');

  // With a sound file, the reader's own tick is the first and only thing that asks.
  globalThis.TORNADO_DATA = data;
  const plain = await openApp({ search, hash: '#street-map=on' });
  assert.deepEqual([plain.boxes().map(({ checked }) => checked), plain.page.tiles], [[true, false], []]);
  plain.finishRoads(roadsFileWithNumbers('AR', NUMBERS));
  assert.deepEqual(plain.page.tiles, []);
  plain.tickStreet();
  assert.equal(plain.page.tiles.length, 1);
  const [{ address, options }] = plain.page.tiles;
  assert.equal(address, Core.STREET_MAP.tiles, 'the one address of street-map.js, not the one in the page address');
  assert.deepEqual(options, { maxZoom: Core.STREET_MAP.maxZoom, referrerPolicy: Core.STREET_MAP.referrerPolicy });
  assert.deepEqual(plain.credit(), [Core.STREET_MAP.credit.text]);
});

test('the choice is off at the start, also when the browser ticked the box again by itself', async () => {
  const { page, boxes, pageShown, pictures } = await openApp();
  assert.deepEqual(boxes().map(({ checked }) => checked), [true, false]);
  boxes()[1].checked = true; // restored by the browser: no change is told
  pageShown(false);
  assert.deepEqual([boxes()[1].checked, page.tiles, pictures()], [false, [], []]);
  pageShown(true);
  assert.deepEqual([boxes()[1].checked, page.tiles], [false, []]);
});

test('ticked, the map makes room for the streets; unticked, everything is as it was', async () => {
  const visited = await openApp();
  const { page, bar, boxes, look, pictures, credit, said } = visited;
  page.moveTo(9.2, ARKANSAS); // city outlines come with the first move
  visited.tickRoads();
  visited.finishRoads(roadsFileWithNumbers('AR', NUMBERS));
  const before = look();
  const scripts = page.scripts.length;
  const barBefore = bar.textContent;
  assert.deepEqual([before.fills, before.signs, before.roads > 0, before.names.length > 0, page.maxZoom], [[1], ['40', '67'], true, true, null]);

  visited.tickStreet();
  assert.deepEqual([pictures().length, credit()], [1, [Core.STREET_MAP.credit.text]]);
  assert.deepEqual(look(), { ...before, fills: [0], roads: 0, signs: [] }, 'outlines and names stay, fills and our roads go');
  assert.equal(page.maxZoom, Core.STREET_MAP.maxZoom);
  assert.deepEqual(boxes().map(({ checked }) => checked), [true, true], 'the Roads box keeps the tick the reader gave it');
  assert.ok(!boxes()[0].attributes.has('disabled'));
  assert.equal(bar.textContent, `RoadsStreet map${SOURCE} ${INSTEAD}`);
  assert.equal(said(), `${SOURCE} ${INSTEAD}`);
  // Moving about, also closer than the map otherwise goes, brings nothing of ours back.
  page.moveTo(17, ARKANSAS);
  const closer = look();
  assert.deepEqual(closer, { ...before, fills: [0], names: closer.names, roads: 0, signs: [] });
  assert.ok(before.names.every((name) => closer.names.includes(name)), 'the names stay when the map is closer, too');
  assert.equal(bar.textContent, `RoadsStreet map${SOURCE} ${INSTEAD} ${STREETS}`);
  assert.equal(said(), STREETS);
  // The Roads box can still be used: its roads wait for the street map to go.
  visited.tickRoads(false);
  assert.equal(bar.textContent, `RoadsStreet map${SOURCE} ${STREETS}`);
  visited.tickRoads();
  assert.deepEqual([look().roads, look().signs], [0, []]);

  visited.tickStreet(false);
  assert.deepEqual([pictures(), credit(), page.tiles.length], [[], [], 1]);
  assert.deepEqual([page.maxZoom, page.map.getZoom()], [16, 16], 'the limit is back, and so is the map, which was closer');
  assert.deepEqual(page.zooms, [{ animate: false }], 'at once: an animated move can be ignored by the map');
  // A zoom that was still under way when the street map went may end too close: it is put right as it ends.
  page.moveTo(16.4, ARKANSAS);
  assert.deepEqual([page.map.getZoom(), page.zooms], [16, [{ animate: false }, { animate: false }]]);
  page.moveTo(16, ARKANSAS);
  assert.equal(page.zooms.length, 2, 'at the limit itself nothing is moved');
  page.moveTo(9.2, ARKANSAS);
  assert.deepEqual(look(), before);
  assert.equal(bar.textContent, barBefore);
  assert.equal(page.scripts.length, scripts + 3, 'the roads were kept: only the three counties were asked for, at the limit');
  assert.deepEqual(boxes().map(({ checked }) => checked), [true, false]);
});

test('areas that come onto the map while the street map shows have no fill either, and get it back', async () => {
  const visited = await openApp({ zoom: 7 });
  const { page, look } = visited;
  const counties = look().fills.length;
  visited.tickStreet();
  page.moveTo(9.2, ARKANSAS); // now the cities are made
  assert.deepEqual(look().fills, [0]);
  visited.tickStreet(false);
  assert.deepEqual([look().fills, counties], [[1], 1]);
});

test('when a picture does not come the street map goes, the box unticks itself, and all is as it was: once, with no second try', async () => {
  const visited = await openApp();
  const { page, bar, boxes, look, pictures, credit, said } = visited;
  page.moveTo(9.2, ARKANSAS);
  visited.tickRoads();
  visited.finishRoads(roadsFileWithNumbers('AR', NUMBERS));
  const before = look();
  const barBefore = bar.textContent;
  visited.tickStreet();
  page.moveTo(17, ARKANSAS);
  page.tiles[0].fire('tileerror');
  assert.deepEqual([pictures(), credit(), boxes().map(({ checked }) => checked)], [[], [], [true, false]]);
  assert.deepEqual([page.maxZoom, page.map.getZoom()], [16, 16]);
  assert.equal(said(), FAILED);
  getElementById('roads-announcement').textContent = '';
  page.tiles[0].fire('tileerror'); // every picture that fails says so
  page.moveTo(9.2, ARKANSAS);
  assert.deepEqual([page.tiles.length, pictures(), said()], [1, [], ''], 'nothing is asked for again, and nothing is said again');
  assert.deepEqual(look(), before);
  assert.equal(bar.textContent, `${barBefore}${FAILED}`, 'the roads and their words are back, and the failure stays to be read');
  assert.doesNotMatch(barBefore, new RegExp(CAUTION), 'at this zoom the roads have no caution of their own');
  // Only the reader tries again: the same layer, and the failure is cleared.
  visited.tickStreet();
  assert.deepEqual([page.tiles.length, pictures().length, bar.textContent.includes(FAILED)], [1, 1, false]);
});

test('a failure in what the page does on a picture that did not come shows by the boxes, and the map carries on', async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const visited = await openApp();
  visited.tickStreet();
  visited.page.map.setMaxZoom = () => { throw new Error('the map broke'); };
  assert.doesNotThrow(() => visited.page.tiles[0].fire('tileerror'), 'Leaflet called from outside the guard');
  assert.equal(visited.bar.textContent, GONE);
  assert.equal(errors.mock.callCount(), 1);
  assert.doesNotMatch(getElementById('map').textContent, /could not be shown/);
});

test('when the bar with the boxes fails while the street map shows, the street map goes with it and the map is as it was', async (t) => {
  t.mock.method(console, 'error', () => {});
  const visited = await openApp();
  const { page, bar, look, pictures, credit } = visited;
  page.moveTo(9.2, ARKANSAS);
  const before = look();
  visited.tickStreet();
  assert.deepEqual([pictures().length, look().fills, page.maxZoom], [1, [0], Core.STREET_MAP.maxZoom]);
  // The bar fails for a reason of its own: here the words beside the switch, as the map tells them of a zoom.
  const notes = t.mock.method(Core, 'streetMapNotes', () => { throw new Error('a failure in the bar'); });
  page.moveTo(17, ARKANSAS);
  notes.mock.restore();
  assert.equal(bar.textContent, GONE);
  assert.deepEqual([pictures(), credit()], [[], []], 'no box is left to switch it off, so it is off');
  assert.deepEqual([page.maxZoom, page.map.getZoom()], [16, 16], 'the limit is back, and so is the map');
  page.moveTo(9.2, ARKANSAS);
  assert.deepEqual(look(), before, 'fills and names are back');
  // Nothing that comes later brings it back, or fails.
  assert.doesNotThrow(() => page.tiles[0].fire('tileerror'));
  assert.doesNotThrow(() => visited.pageShown(true));
  page.moveTo(12, ARKANSAS);
  assert.deepEqual([pictures(), page.tiles.length, look().fills], [[], 1, [1]]);
  assert.doesNotMatch(getElementById('map').textContent, /could not be shown/);
});

test('when the bar fails at the very moment the box is ticked, the street map does not stay', async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const visited = await openApp();
  const { page, bar, look, pictures, credit } = visited;
  page.moveTo(9.2, ARKANSAS);
  const before = look();
  // The map has put the pictures on and tells the bar, whose words fail.
  const notes = t.mock.method(Core, 'streetMapNotes', () => { throw new Error('a failure in the bar'); });
  assert.doesNotThrow(() => visited.tickStreet());
  notes.mock.restore();
  assert.equal(bar.textContent, GONE);
  assert.equal(errors.mock.callCount(), 1, 'one failure, shown once');
  assert.deepEqual([pictures(), credit(), page.maxZoom], [[], [], 16]);
  assert.deepEqual(look(), before);
  assert.doesNotMatch(getElementById('map').textContent, /could not be shown/);
});

test('on a page opened from a folder, or with no map, the Street map box is not offered', async (t) => {
  for (const protocol of ['file:', 'ftp:', 'HTTPS:', '', null, 'data:', 'blob:']) {
    const { page, bar, boxes } = await openApp({ protocol });
    assert.deepEqual([boxes().map(({ attributes }) => attributes.get('id')), bar.textContent], [['roads-switch'], 'RoadsLoading roads for Arkansas.'], String(protocol));
    assert.equal(pageListeners.size, 0);
    assert.deepEqual(page.tiles, []);
  }
  for (const protocol of ['https:', 'http:']) {
    const { boxes } = await openApp({ protocol });
    assert.deepEqual(boxes().map(({ attributes }) => attributes.get('id')), ['roads-switch', 'street-switch'], protocol);
  }
  const errors = t.mock.method(console, 'error', () => {});
  const broken = await openApp({ createMap() { throw new Error('no map'); } });
  assert.equal(broken.bar.hidden, true, 'the whole bar goes with the map');
  const failing = await openApp({
    createMap: (options) => ({ ...realParts.createMap(options), showStreetMap() { throw new Error('the map broke'); } }),
  });
  failing.tickStreet();
  assert.equal(failing.bar.hidden, true, 'after a failure at the tick itself: never a box that does nothing');
  assert.deepEqual([failing.page.tiles, errors.mock.callCount()], [[], 2]);
});

test('the two switches stand in one row, so the bar is no taller for the second', () => {
  const css = read('assets/css/map.css');
  const added = css.slice(css.indexOf('/* The Street map switch'));
  assert.match(added, /\.roads-bar:has\(\.street-switch\) \{\s*grid-template-columns: auto minmax\(0, 1fr\);\s*column-gap: 14px;\s*\}/);
  assert.match(added, /\.roads-bar:has\(\.street-switch\) \.roads-words \{\s*grid-column: 1 \/ -1;\s*\}/, 'on a phone the words go below both');
  const wide = added.slice(added.indexOf('@media (min-width: 600px)'));
  assert.match(wide, /\.roads-bar:has\(\.street-switch\) \{\s*grid-template-columns: auto auto minmax\(0, 1fr\);\s*\}/);
  assert.match(wide, /\.roads-bar:has\(\.street-switch\) \.roads-words \{\s*grid-column: auto;\s*\}/);
  // Its scripts and its styles are on the page, the pure one among the pure ones.
  const html = read('index.html');
  for (const tag of ['<link rel="stylesheet" href="assets/css/street-map.css">', '<script defer src="assets/js/street-map.js"></script>',
    '<script defer src="assets/js/map-street.js"></script>', '<script defer src="assets/js/street-control.js"></script>']) {
    assert.ok(html.includes(tag), tag);
  }
  const at = (name) => html.indexOf(`assets/js/${name}.js`);
  assert.ok(at('street-map') < at('dom') && at('roads-control') < at('street-control') && at('map-street') < at('map.js'.replace('.js', '')));
});
