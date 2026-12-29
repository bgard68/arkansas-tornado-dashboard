// Roads on the map with all states: only the states in view are loaded, each once, and a state
// in focus shows its own roads with none left over from the state before.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openPage } from './helpers/fake-map.mjs';
import { sampleFiles } from './helpers/all-states-sample.mjs';
import { Core, ONLY_INTERSTATES, createRoadsPage, failureText, isRoad, roadsFile, roadsFileWithNumbers } from './helpers/roads-sample.mjs';

await import('../../assets/js/map-street.js');

// The states are set side by side, ten degrees apart, so that a view can hold one and not the next.
const files = sampleFiles();
const shift = (item, by) => (Array.isArray(item[0]) ? item.map((part) => shift(part, by)) : [item[0], item[1] + by]);
for (const [at, { counties }] of files.entries()) {
  for (const county of counties) county.polygons = county.polygons.map((polygon) => shift(polygon, at * 10));
}
const stateOf = (code) => Core.STATES.find((state) => state.code === code);
/** A view with all of these states' counties in it, and no other state's. */
function viewOf(...codes) {
  const places = codes.map((code) => Core.STATES.indexOf(stateOf(code)));
  return [33, -94 + 10 * Math.min(...places), 36, -92 + 10 * Math.max(...places)];
}
const pathOf = (code) => `assets/data/roads-${code.toLowerCase()}.js`;

/** The page with all states at an address ending in `search`, as app.js starts it. */
function visit(search = '?state=ALL', { zoom = 3.9, view = viewOf('AR', 'TX') } = {}) {
  globalThis.location = { search }; // for any code that would look there
  Core.showState(Core.stateFromQuery(search));
  assert.equal(Core.shownState(), Core.ALL_STATES);
  const page = openPage({ zoom, view });
  const open = Core.createScopes(Core.joinStates(files), new Map(Core.STATES.map((state, at) => [state, files[at]])));
  const visited = createRoadsPage(page, open(Core.ALL_STATES));
  const focus = (state) => visited.show(open(state));
  focus(Core.focusFromQuery(search));
  /** The browser has run the script of this state's roads file. */
  const arrive = (code) => visited.finish(page.scripts.findLast((script) => script.attributes.get('src') === pathOf(code)), roadsFile(code));
  /** The states whose roads are on the map now. A road's layer is told by its lines' state, set below. */
  const shown = () => [...new Set(page.drawOrder.filter(isRoad).map(({ options }) => options.state))].sort();
  return { page, focus, arrive, shown, ...visited };
}

// Every made-up file holds the same lines, so a test cannot tell Texas's roads from Louisiana's.
// The stand-in line layer notes which state's file was being read when it was made.
const polyline = globalThis.L.polyline;
let reading = null;
globalThis.L.polyline = (points, options) => polyline(points, 'fill' in options ? options : { ...options, state: reading });
const arriveIn = (visited, ...codes) => {
  for (const code of codes) {
    reading = code;
    visited.arrive(code);
  }
  reading = null;
};

test('further out than any road is drawn, ticking the box loads no file at all', () => {
  const { page, tick, note, said } = visit();
  tick();
  assert.deepEqual(page.scripts, []);
  assert.equal(note(), 'Zoom in to see roads.');
  assert.deepEqual(said, [note()]);
  page.moveTo(3, viewOf('AR', 'TX'));
  assert.deepEqual(page.scripts, []);
});

test('at the zoom the page starts with, every state brings its interstates and no other road', () => {
  const everyState = Core.STATES.map(({ code }) => code);
  const visited = visit('?state=ALL', { zoom: 4.8, view: viewOf(...everyState) });
  const { page, tick, paths, shown, key, note } = visited;
  tick();
  assert.deepEqual(paths(), everyState.map(pathOf), 'each file once');
  arriveIn(visited, ...everyState);
  assert.deepEqual(shown(), [...everyState].sort());
  assert.deepEqual([page.drawOrder.filter(isRoad).length, key(), note()], [everyState.length, ['Interstates'], ONLY_INTERSTATES]);
});

test('only the states in view are loaded, and each of them once', () => {
  const visited = visit();
  const { page, tick, paths, shown, note } = visited;
  tick();
  page.moveTo(6.2, viewOf('LA', 'MS'));
  assert.deepEqual(paths(), [pathOf('LA'), pathOf('MS')]);
  assert.equal(note(), 'Loading roads for Louisiana and Mississippi.');
  arriveIn(visited, 'LA');
  assert.equal(note(), 'Loading roads for Mississippi.');
  arriveIn(visited, 'MS');
  assert.deepEqual([shown(), note()], [['LA', 'MS'], ONLY_INTERSTATES]);

  page.moveTo(6.2, viewOf('TX'));
  assert.deepEqual(paths(), [pathOf('LA'), pathOf('MS'), pathOf('TX')]);
  assert.deepEqual(shown(), [], 'roads of states out of view are off the map');
  arriveIn(visited, 'TX');
  assert.deepEqual(shown(), ['TX']);

  page.moveTo(9, viewOf('LA', 'MS'));
  page.moveTo(9, viewOf('MS', 'TX'));
  assert.deepEqual(paths().sort(), ['LA', 'MO', 'MS', 'OK', 'TN', 'TX'].map(pathOf).sort(), 'three more came into view, none a second time');
  assert.deepEqual(shown(), ['MS', 'TX']);
});

test('the note names only the states the map is asking for, not one still loading out of view or out of focus', () => {
  const visited = visit('?state=ALL', { zoom: 8.6, view: viewOf('OK') });
  const { page, tick, focus, note, key, shown } = visited;
  tick();
  assert.equal(note(), 'Loading roads for Oklahoma.');
  page.moveTo(8.6, viewOf('AR'));
  assert.equal(note(), 'Loading roads for Arkansas.', 'Oklahoma is still loading, but the reader has left it');
  focus(stateOf('TX')); // Texas is not in view, so nothing is asked for
  assert.equal(note(), '');
  page.moveTo(8.6, viewOf('AR', 'TX'));
  assert.equal(note(), 'Loading roads for Texas.', 'Arkansas and Oklahoma are still loading, out of focus');
  assert.equal(page.scripts.length, 3);
  arriveIn(visited, 'OK', 'AR');
  assert.deepEqual([note(), shown(), key()], ['Loading roads for Texas.', [], []]);
  arriveIn(visited, 'TX');
  assert.deepEqual([note(), shown()], ['', ['TX']]);
  assert.deepEqual(key(), ['Interstates', 'U.S. highways', 'State highways and other main roads']);
});

test('a file that arrives after its state left the view is kept but not drawn', () => {
  const visited = visit();
  const { page, tick, shown, paths } = visited;
  tick();
  page.moveTo(8.6, viewOf('OK'));
  page.moveTo(8.6, viewOf('AR'));
  arriveIn(visited, 'OK', 'AR');
  assert.deepEqual(shown(), ['AR']);
  page.moveTo(8.6, viewOf('OK'));
  assert.deepEqual(shown(), ['OK']);
  assert.deepEqual(paths(), [pathOf('OK'), pathOf('AR')]);
});

test('a state in focus shows its own roads, and none of the state before are left', () => {
  const visited = visit('?state=ALL', { zoom: 8.6, view: viewOf('AR', 'TX') });
  const { page, tick, focus, shown, paths, box, note } = visited;
  focus(stateOf('TX'));
  tick();
  assert.deepEqual(paths(), [pathOf('TX')], 'the other six are in view as dim outlines, and are not loaded');
  arriveIn(visited, 'TX');
  assert.deepEqual(shown(), ['TX']);

  focus(stateOf('LA')); // the stand-in map does not move, so this is the change of state alone
  assert.deepEqual(shown(), [], 'the roads of Texas went with it');
  assert.deepEqual(paths(), [pathOf('TX'), pathOf('LA')]);
  assert.equal(note(), 'Loading roads for Louisiana.');
  arriveIn(visited, 'LA');
  assert.deepEqual(shown(), ['LA']);

  focus(Core.ALL_STATES);
  assert.equal(box.checked, true);
  assert.deepEqual(shown(), ['LA', 'TX']);
  assert.deepEqual(paths().slice(2).sort(), ['AR', 'MO', 'MS', 'OK', 'TN'].map(pathOf).sort(), 'the two that are there are not loaded again');
  focus(stateOf('TX'));
  assert.deepEqual(shown(), ['TX']);
  assert.equal(page.scripts.length, 7);
});

test('roads lie below the paths and the state lines, also after the focus changes', () => {
  const visited = visit('?state=ALL&focus=TX', { zoom: 8.6 });
  const { page, tick, focus } = visited;
  tick();
  arriveIn(visited, 'TX');
  const kinds = () => page.drawOrder.map((layer) => (isRoad(layer) ? 'road' : layer.kind));
  const assertOrder = () => {
    const [firstRoad, lastRoad] = [kinds().indexOf('road'), kinds().lastIndexOf('road')];
    assert.ok(firstRoad > kinds().lastIndexOf('area') && lastRoad < kinds().indexOf('path') && lastRoad < kinds().indexOf('line'), kinds().join());
    assert.equal(lastRoad - firstRoad + 1, kinds().filter((kind) => kind === 'road').length);
  };
  assertOrder();
  focus(stateOf('LA'));
  arriveIn(visited, 'LA');
  assertOrder();
  focus(Core.ALL_STATES);
  assertOrder();
});

test('a focus named in the address is one of the seven states or none, whatever the text', () => {
  for (const value of ['../../evil', 'https://example.com/x', '<img src=x onerror=alert(1)>', 'TX/../x', '__proto__', 'tx%2F..']) {
    const { page, tick, paths } = visit(`?state=ALL&focus=${value}`, { zoom: 8.6, view: viewOf('MO') });
    tick();
    assert.deepEqual(paths(), [pathOf('MO')], value);
    page.moveTo(8.6, viewOf('AR', 'TX'));
    assert.deepEqual(paths().sort(), Core.STATES.map(({ code }) => Core.roadsPath(code)).sort(), value);
  }
  const { tick, paths } = visit('?state=ALL&focus=tx', { zoom: 8.6 });
  tick();
  assert.deepEqual(paths(), [pathOf('TX')]);
});

test('a state whose file is missing is named, the others are drawn, and the name goes with the state', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const visited = visit('?state=ALL', { zoom: 8.6, view: viewOf('OK', 'TX') });
  const { page, tick, fail, focus, shown, note, key, said } = visited;
  const failed = failureText;
  tick();
  fail(page.scripts[0]);
  fail(page.scripts[2]);
  arriveIn(visited, 'TN');
  assert.deepEqual(shown(), ['TN']);
  // One state is named. More are counted: the line has to stay short, see road-look.js.
  assert.equal(note(), failed('2 states'));
  assert.deepEqual(key(), ['Interstates', 'U.S. highways', 'State highways and other main roads'], 'the roads of Tennessee are there');
  assert.deepEqual(said, ['Loading roads for Oklahoma, Tennessee and Texas.', `${failed('Oklahoma')} Loading roads for Tennessee and Texas.`, `${failed('2 states')} Loading roads for Tennessee.`]);
  assert.equal(warn.mock.callCount(), 2);

  focus(stateOf('TN'));
  assert.equal(note(), '', 'Tennessee has its roads, and the others are not asked for');
  focus(stateOf('TX'));
  assert.equal(note(), failed('Texas'));
  assert.equal(page.scripts.length, 3, 'not tried again by itself');
  tick(false);
  tick();
  assert.equal(page.scripts.length, 4);
  arriveIn(visited, 'TX');
  assert.deepEqual([shown(), note()], [['TX'], '']);
});

test('local roads come for the counties of Arkansas in view, and not while another state is in focus', () => {
  const { page, focus, tick } = visit('?state=ALL', { zoom: 14, view: viewOf('AR') });
  tick();
  const local = () => page.scripts.map((script) => script.attributes.get('src')).filter((src) => src.includes('local-roads/'));
  const ofArkansas = files[0].counties.map(({ fips }) => `assets/local-roads/${fips}.js`);
  assert.deepEqual(local(), ofArkansas);
  page.moveTo(14, viewOf('TX'));
  assert.deepEqual(local(), ofArkansas, 'there are none for Texas');
  page.moveTo(17, viewOf('AR'));
  assert.equal(page.map.getZoom(), 16);
  focus(stateOf('TX'));
  assert.equal(page.maxZoom, 14, 'no closer than before where there are no local roads');
  focus(Core.ALL_STATES);
  assert.equal(page.maxZoom, 16);
});

test('beside Arkansas, the empty side of the border is explained, and signs of the other state do not stay', () => {
  const { page, arrive, tick, note } = visit('?state=ALL', { zoom: 13, view: viewOf('AR', 'TX') });
  tick();
  globalThis.TORNADO_ROADS = roadsFileWithNumbers('TX', [[2, 59, 34.5, -92.5]]);
  page.scripts.find((script) => script.attributes.get('src') === pathOf('TX')).listeners.get('load')();
  arrive('AR');
  const signs = () => page.pane('routes').children.length;
  assert.equal(signs(), 1);
  assert.doesNotMatch(note(), /Only Arkansas/);
  page.moveTo(13.1);
  assert.equal(signs(), 0);
  assert.match(note(), /Only Arkansas has roads this close\. Paths are approximate/);
  page.moveTo(13.1, viewOf('AR'));
  assert.doesNotMatch(note(), /Only Arkansas/);
});

test('another state in focus does not take the street map its zoom', () => {
  const { page, focus, dashboardMap } = visit('?state=ALL', { zoom: 9, view: viewOf('AR') });
  dashboardMap.showStreetMap(true);
  assert.equal(page.maxZoom, Core.STREET_MAP.maxZoom);
  focus(stateOf('TX'));
  assert.equal(page.maxZoom, Core.STREET_MAP.maxZoom);
  dashboardMap.showStreetMap(false);
  assert.equal(page.maxZoom, 14);
});

test('a sign of Texas does not stay because a county of Arkansas has roads of its kind', () => {
  const { page, arrive, tick } = visit('?state=ALL', { zoom: 13, view: viewOf('AR', 'TX') });
  tick();
  globalThis.TORNADO_ROADS = roadsFileWithNumbers('TX', [[2, 59, 34.5, -92.5]]);
  const pathOfScript = (script) => script.attributes.get('src');
  page.scripts.find((script) => pathOfScript(script) === pathOf('TX')).listeners.get('load')();
  arrive('AR');
  page.moveTo(13.1);
  const counties = page.scripts.filter((script) => pathOfScript(script).includes('local-roads/'));
  for (const script of counties) {
    globalThis.TORNADO_LOCAL_ROADS = { schemaVersion: 1, county: pathOfScript(script).slice(-8, -3), names: [], lines: [[2, 0, '_c`|E~nh`Qw@w@']] };
    script.listeners.get('load')();
  }
  assert.ok(counties.length > 0);
  assert.equal(page.drawOrder.filter(isRoad).length, counties.length, 'the U.S. highway of each county');
  assert.equal(page.pane('routes').children.length, 0);
});
