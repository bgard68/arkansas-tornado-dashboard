// One state in focus on the page with all states: everything the page says is then what the
// state's own page says, and going back gives the first page again.
// The panels are the real ones. Only the map, the bars and the paging of tables are stand-ins.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { Core } from './helpers/load-core.mjs';
import { addCrossing, fileOf, sampleFiles, share } from './helpers/all-states-sample.mjs';
import { elementsIn, fakeDocument } from './helpers/fake-dom.mjs';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const MARKED = /<(\w+)([^>]*\sdata-(state-name|area-word|home-state-only|other-states)\b(?:="([^"]*)")?[^>]*)>([^<]*)<\/\1>/g;

/** Two tornadoes that crossed state lines, with other figures, cities and notes in every file. */
function madeUpFiles() {
  const files = addCrossing(sampleFiles(), { inj: 30, fat: 9 }, {
    AR: { share: share(3, 1), cities: ['0501870'], notes: ['Seen from Arkansas.'] },
    LA: { share: share(9, 2), cities: [] },
    TX: { share: share(12, 5), cities: ['4801870'], notes: ['Seen from Texas.'] },
  });
  addCrossing(files, { id: 'crossing-2', inj: 7, fat: 2 }, { MS: { share: share(2, 0) }, TN: { share: null }, MO: { share: share(1, 1) } });
  fileOf(files, 'TN').lastNight.warnings = [];
  return files;
}
const files = madeUpFiles();
const fileMap = new Map(Core.STATES.map((state) => [state, fileOf(files, state.code)]));

/** What one opened page holds. */
let page;
const windowListeners = [];
const pageListeners = [];
const resizeWatchers = [];

/** The value of an attribute that index.html gives the element with this id. */
const inPage = (id, name) => html.match(new RegExp(`<[^>]*\\sid="${id}"[^>]*>`))?.[0].match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

function makeElement(id) {
  const element = fakeDocument.createElement(id === 'state' ? 'select' : 'div');
  element.placeholder = inPage(id, 'placeholder');
  if (inPage(id, 'aria-label') !== undefined) element.setAttribute('aria-label', inPage(id, 'aria-label'));
  const classes = new Set();
  Object.assign(element, { id, hidden: html.includes(`id="${id}"`) && html.split(`id="${id}"`)[1].split('>')[0].endsWith(' hidden'), value: '', dataset: {}, isConnected: true });
  element.classList = { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)), has: (name) => classes.has(name) };
  return element;
}
function getElementById(id) {
  if (!page.elements.has(id)) page.elements.set(id, makeElement(id));
  return page.elements.get(id);
}
Object.assign(globalThis, {
  document: {
    ...fakeDocument,
    get title() { return page.title; },
    set title(text) { page.title = text; },
    get documentElement() { return page.root; },
    get activeElement() { return fakeDocument.activeElement; },
    getElementById,
    querySelectorAll: (selector) => page.marked.filter(({ kind }) => selector === `[data-${kind}]`),
    addEventListener: (type, listener) => pageListeners.push({ type, listener }),
  },
  addEventListener: (type, listener) => windowListeners.push({ type, listener, page }),
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  ResizeObserver: class {
    constructor(callback) { resizeWatchers.push(callback); }
    observe() {}
  },
  CSS: { supports: () => true },
  history: {
    pushState(_state, _title, address) {
      if (page.refusesAddresses) throw Object.assign(new Error('not allowed'), { name: page.refusesAddresses });
      page.visited.push(address);
      page.search = address;
    },
  },
  location: { get search() { return page.search; }, set search(value) { page.left.push(value); } },
});

for (const file of ['dom', 'panel-guard', 'tornado-view', 'state-words', 'state-picker', 'loading-messages', 'state-focus', 'stat-tiles', 'bar-chart', 'charts',
  'ranking', 'tornado-list', 'selected-panel', 'last-night-panel', 'data-note', 'filters', 'place-chip', 'place-search', 'empty-notice',
  'map-legend', 'roads-control', 'scoped-panels']) {
  await import(`../../assets/js/${file}.js`);
}
const UI = globalThis.TornadoUI;
const textIn = (content) => (typeof content === 'object' && content !== null ? content.textContent : String(content ?? ''));
Object.assign(UI, {
  initTabs: () => () => {},
  initTheme() {},
  createRailOrder: () => ({ update() {} }),
  createMap(given) {
    return { update(view) { page.map = { given, view }; }, restyle() {}, showWholeState() {}, zoomToTornado() {}, showRoads(on) { page.roadsAsked.push([on, page.map.view.scope.state.code]); } };
  },
  // Shows every row, where the real one shows a page of them.
  createSortableTable({ caption, columns, emptyText, onActivate }) {
    const element = fakeDocument.createElement('table');
    return {
      element,
      setRows(rows, selectedId) {
        element.rows = rows;
        element.activate = onActivate;
        element.textContent = [caption, emptyText, selectedId, ...columns.map(({ label }) => label), ...rows.flatMap((row) => (
          columns.flatMap(({ content, tags }) => [content(row), ...(tags?.(row) ?? [])].map(textIn))))].join('|');
      },
    };
  },
  loadStateData(state, { onReady }) {
    if (state === Core.ALL_STATES) onReady(Core.joinStates(files), fileMap);
    else onReady(fileMap.get(state));
  },
});

const countOf = ({ length }) => (length === 1 ? '1 tornado' : `${length} tornadoes`);

let visit = 0;
async function openPage(search) {
  page = {
    search, elements: new Map(), visited: [], roadsAsked: [], left: [], root: { dataset: {} }, title: html.match(/<title>([^<]*)</)[1],
    marked: [...html.matchAll(MARKED)].map(([, , attributes, kind, value, text]) => ({
      kind, textContent: text, hidden: /\shidden\b/.test(attributes), dataset: { stateName: value, areaWord: value },
    })),
  };
  visit += 1;
  await import(`../../assets/js/app.js?focus=${visit}`);
  return page;
}

// Not about the state: the bar itself, and a message for screen readers that says what just happened.
const LEFT_OUT = new Set(['focus-bar', 'announcement', 'state-loading', 'state-go']);
/** Everything a reader can see, so two pages can be compared. */
function everything() {
  const { title, marked, root, elements, map: { view } } = page;
  const shown = [...elements].filter(([id]) => !LEFT_OUT.has(id)).map(([id, element]) => (
    [id, element.hidden === true, element.textContent, element.value, element.placeholder, element.attributes.get('aria-label')]));
  return {
    title, state: root.dataset.shownState, elements: Object.fromEntries(shown.map(([id, ...rest]) => [id, rest])),
    texts: marked.map(({ textContent, hidden }) => [textContent, hidden]),
    drawn: view.tornadoes, warned: view.scope.data.lastNight.warnings, selected: view.selected, showWarned: view.showWarned,
  };
}

function choose(code) {
  const menu = getElementById('state');
  menu.listeners.get('pointerdown')();
  menu.value = code;
  menu.listeners.get('change')();
}
/** Sends a key to the page's listeners in the order a browser would, after the element that has the focus. */
function press(key, { target = getElementById('state'), ...rest } = {}) {
  const event = { key, target, defaultPrevented: false, repeat: false, preventDefault() { this.defaultPrevented = true; }, ...rest };
  target.matches ??= () => false;
  target.listeners.get('keydown')?.(event);
  for (const { type, listener } of pageListeners) if (type === 'keydown') listener(event);
  for (const { type, listener, page: owner } of windowListeners) if (type === 'keydown' && owner === page) listener(event);
}
function goBackTo(search) {
  page.search = search;
  for (const { type, listener, page: owner } of windowListeners) if (type === 'popstate' && owner === page) listener({});
}
const said = () => getElementById('announcement').textContent;
const leaveButton = () => elementsIn(getElementById('focus-bar')).find(({ tagName }) => tagName === 'button');

beforeEach(() => { fakeDocument.activeElement = null; });

test('every state in focus says and draws exactly what its own page does', async () => {
  for (const { code, name } of Core.STATES) {
    await openPage(Core.queryForState(code));
    const own = everything();
    assert.ok(own.elements['tornado-list'][1].length > 100 && own.elements.stats[1].includes(name), code);
    await openPage('?state=ALL');
    choose(code);
    assert.deepEqual(everything(), own, code);
  }
});

test('the figures are those of the state, not those of the joined tornadoes', async () => {
  await openPage('?state=ALL');
  getElementById('from-year').value = '1977'; // the page opens on the last three years, and this one is older
  getElementById('from-year').listeners.get('change')();
  choose('TX');
  const list = getElementById('tornado-list').children[0].rows;
  assert.deepEqual(list.find(({ id }) => id === 'crossing').tx, share(12, 5));
  assert.equal(page.map.view.tornadoes, list);
  assert.match(getElementById('stats').textContent, /in Texas/);
});

test('with a filter and a selected tornado it is still the same as on the own page', async () => {
  const narrow = () => {
    getElementById('from-year').value = '2000';
    getElementById('from-year').listeners.get('change')();
  };
  const select = () => page.map.given.onChooseTornado(page.map.view.tornadoes.find(({ id }) => id === 'crossing'));
  await openPage('?state=TX');
  narrow();
  select();
  const own = everything();
  assert.match(own.elements['selected-tornado'][1], /12 in Texas, 30 on the whole track.*Seen from Texas/);
  await openPage('?state=ALL');
  narrow();
  select();
  assert.match(getElementById('selected-tornado').textContent, /Seen from Arkansas.*Seen from Texas/);
  choose('TX');
  assert.deepEqual(everything(), own);
});

test('from state to state and back, the page for all states is as it was', async () => {
  await openPage('?state=ALL');
  const first = everything();
  for (const code of ['TX', 'AR', 'LA', 'AR', 'ALL']) choose(code);
  assert.deepEqual(everything(), first);
  assert.deepEqual(page.visited, ['?state=ALL&focus=TX', '?state=ALL&focus=AR', '?state=ALL&focus=LA', '?state=ALL&focus=AR', '?state=ALL']);
  assert.deepEqual(page.left, [], 'the page was never left');
});

test('the bar names the state, and its button, Escape and the menu lead back', async () => {
  await openPage('?state=ALL');
  const bar = getElementById('focus-bar');
  assert.equal(bar.hidden, true);
  for (const leave of [() => leaveButton().listeners.get('click')(), () => press('Escape'), () => choose('ALL')]) {
    choose('TX');
    assert.equal(bar.hidden, false);
    assert.match(bar.textContent, /^Showing Texas only/);
    assert.equal(getElementById('state').value, 'TX');
    assert.equal(said(), `Showing Texas only. ${countOf(page.map.view.tornadoes)}.`);
    leave();
    assert.equal(bar.hidden, true);
    assert.equal(getElementById('state').value, 'ALL');
    assert.equal(page.map.view.scope.state, Core.ALL_STATES);
    assert.match(said(), /^Showing all seven states\. \d+ tornadoes\.$/);
  }
  choose('TX');
  press('Escape');
  assert.equal(fakeDocument.activeElement, getElementById('state'), 'the button is gone, so the menu gets the focus');
});

test('Escape first closes what is nearer, and only then leaves the state', async () => {
  await openPage('?state=ALL');
  choose('TX');
  const inFocus = () => page.map.view.scope.state.code;
  const input = getElementById('place-input');
  input.value = 'clark';
  input.listeners.get('input')();
  assert.equal(getElementById('place-list').hidden, false);
  press('Escape', { target: input });
  assert.deepEqual([getElementById('place-list').hidden, input.value, inFocus()], [true, 'clark', 'TX']);
  press('Escape', { target: input });
  assert.deepEqual([input.value, inFocus()], ['', 'TX']);

  const [tip] = elementsIn(getElementById('year-chart')).filter(({ attributes }) => attributes.get('class') === 'chart-tip');
  tip.hidden = false;
  press('Escape', { target: input });
  assert.deepEqual([tip.hidden, inFocus()], [true, 'TX']);

  const menu = getElementById('state');
  menu.listeners.get('keydown')({ key: 'ArrowDown', preventDefault() {} });
  menu.value = 'LA';
  menu.listeners.get('change')();
  assert.equal(getElementById('state-go').textContent, 'Show Louisiana');
  press('Escape');
  assert.deepEqual([menu.value, getElementById('state-go').hidden, inFocus()], ['TX', true, 'TX']);

  menu.matches = (selector) => selector === 'select:open';
  press('Escape');
  assert.equal(inFocus(), 'TX', 'it closed the opened menu');
  menu.matches = () => false;
  press('Escape', { repeat: true });
  assert.equal(inFocus(), 'TX', 'a key held down is one press');
  press('Enter');
  assert.equal(inFocus(), 'TX');
  press('Escape', { target: input });
  assert.equal(inFocus(), 'ALL');
});

test('Back, Forward and a copied address show the state they name', async () => {
  await openPage('?state=ALL');
  choose('TX');
  goBackTo('?state=ALL');
  assert.equal(getElementById('state').value, 'ALL');
  goBackTo('?state=ALL&focus=TX');
  assert.equal(getElementById('state').value, 'TX');
  assert.deepEqual(page.visited, ['?state=ALL&focus=TX'], 'going back adds no address');
  const there = everything();
  await openPage('?state=ALL&focus=tx');
  assert.deepEqual(everything(), there);
  assert.deepEqual(page.visited, []);
});

test('an address that names no known state shows all, and never another text', () => {
  for (const wrong of ['ZZ', 'ALL', '<b>', '__proto__', 'constructor', '', 'TX&focus=']) {
    const expected = wrong.startsWith('TX') ? 'TX' : 'ALL';
    assert.equal(Core.focusFromQuery(`?state=ALL&focus=${wrong}`).code, expected, wrong);
  }
  for (const search of ['?state=TX&focus=LA', '?focus=LA', '', '?state=ZZ&focus=LA']) assert.equal(Core.focusFromQuery(search), Core.ALL_STATES, search);
  for (const state of [...Core.STATES, Core.ALL_STATES]) assert.equal(Core.focusFromQuery(Core.queryForFocus(state)), state);
});

test('a browser that refuses the new address still shows the state; any other error is not hidden', async (t) => {
  t.mock.method(console, 'info', () => {});
  await openPage('?state=ALL');
  page.refusesAddresses = 'SecurityError';
  choose('TX');
  assert.equal(page.map.view.scope.state.code, 'TX');
  goBackTo('?state=ALL'); // a link inside the page fires the same event
  assert.equal(page.map.view.scope.state.code, 'TX');
  page.refusesAddresses = 'TypeError';
  assert.throws(() => choose('LA'), /not allowed/);
});

test('a chosen place stays only where it is in the state, and years, rating and month always stay', async () => {
  await openPage('?state=ALL');
  getElementById('min-rating').value = '1';
  getElementById('min-rating').listeners.get('change')();
  page.map.given.onSelectPlace({ type: 'county', id: '48019' });
  choose('TX');
  assert.equal(page.map.view.place.label, 'Clark County');
  choose('LA');
  assert.equal(page.map.view.place, null);
  assert.equal(page.map.view.filters.minEf, 1);
  assert.equal(getElementById('min-rating').value, '1');
  page.map.given.onSelectPlace({ type: 'county', id: '22019' });
  choose('ALL');
  assert.equal(page.map.view.place.label, 'Clark Parish, LA');
});

test('a tornado that is not in the new state is let go, and warned areas are off', async () => {
  await openPage('?state=ALL');
  const { given } = page.map;
  given.onChooseTornado(page.map.view.tornadoes.find(({ id }) => id === 'crossing'));
  elementsIn(getElementById('last-night')).find(({ attributes }) => attributes.has('aria-pressed')).listeners.get('click')();
  assert.equal(page.map.view.showWarned, true);
  choose('TN'); // which has no warning, so no button to switch them off
  assert.deepEqual([page.map.view.selected, page.map.view.showWarned], [null, false]);
});

test('focus inside a panel that is built again goes to the State menu', async () => {
  await openPage('?state=ALL');
  globalThis.document.body = fakeDocument.createElement('body');
  fakeDocument.activeElement = fakeDocument.createElement('button');
  const replace = UI.createTornadoList;
  // A browser gives the focus to the body when the focused node goes.
  UI.createTornadoList = (given) => { fakeDocument.activeElement = globalThis.document.body; return replace(given); };
  goBackTo('?state=ALL&focus=TX');
  UI.createTornadoList = replace;
  assert.equal(fakeDocument.activeElement, getElementById('state'));
  delete globalThis.document.body;
});

test('changing the state many times adds no listener to the page', async () => {
  await openPage('?state=ALL');
  const count = () => [windowListeners.length, pageListeners.length, resizeWatchers.length];
  const before = count();
  for (let i = 0; i < 20; i += 1) choose(i % 2 === 0 ? 'TX' : 'ALL');
  assert.deepEqual(count(), before);
});

test('an address with a state in focus asks for roads once, when the state is already shown: the others are never loaded', async () => {
  await openPage('?state=ALL&focus=TX');
  assert.deepEqual(page.roadsAsked, [[true, 'TX']]);
  await openPage('?state=ALL');
  assert.deepEqual(page.roadsAsked, [[true, 'ALL']]);
});

test('the Roads box is not built again when the state changes, so it stays as the reader left it', async () => {
  await openPage('?state=ALL');
  const box = () => elementsIn(getElementById('roads')).find(({ tagName }) => tagName === 'input');
  const first = box();
  assert.equal(first.checked, true);
  first.checked = false;
  choose('TX');
  choose('LA');
  goBackTo('?state=ALL');
  goBackTo('?state=ALL&focus=TX');
  assert.equal(box(), first);
  assert.equal(first.checked, false);
});

test('with roads on, a change of state reads out the state and what the roads say: neither is lost', async () => {
  await openPage('?state=ALL');
  const roadsSaid = () => getElementById('roads-announcement').textContent;
  // The real map reports on its roads while the page changes state. The stand-in is made to do the same.
  let shown = page.map;
  let whileUpdating = null;
  Object.defineProperty(page, 'map', {
    get: () => shown,
    set(next) {
      shown = next;
      whileUpdating?.(next.given);
    },
  });
  const roads = (rest) => ({ on: true, zoom: 8.6, kinds: [], loading: [], failed: [], ...rest });
  whileUpdating = ({ onRoadsStatus }) => onRoadsStatus(roads({ loading: ['Louisiana'] }));
  choose('LA');
  const showing = `Showing Louisiana only. ${countOf(page.map.view.tornadoes)}.`;
  assert.deepEqual([said(), roadsSaid()], [showing, 'Loading roads for Louisiana.']);
  whileUpdating = null;
  // Later the roads speak alone, and then the page: each leaves what the other said.
  page.map.given.onRoadsStatus(roads({ zoom: 12 }));
  assert.deepEqual([said(), roadsSaid()], [showing, 'Paths are approximate: do not read them to the street.']);
  choose('ALL');
  assert.match(said(), /^Showing all seven states\. \d+ tornadoes\.$/);
  assert.equal(roadsSaid(), 'Paths are approximate: do not read them to the street.');
});

test('the focus code gets its announcer and the State menu from app.js, and looks up no element itself', () => {
  const read = (name) => readFileSync(new URL(`../../assets/js/${name}`, import.meta.url), 'utf8');
  assert.doesNotMatch(read('state-focus.js'), /getElementById|querySelector/);
  // One announcer, in app.js: the only code that writes what screen readers are told.
  for (const name of ['state-focus.js', 'roads-control.js', 'map-roads.js', 'map.js']) assert.doesNotMatch(read(name), /announcement/, name);
  assert.equal(read('app.js').match(/textContent = text/g).length, 1);
  assert.doesNotMatch(read('app.js'), /byId\('(roads-)?announcement'\)/, 'only through the announcer');
});

test('the page of one state has no bar, and its menu opens other pages as before', async () => {
  await openPage('?state=TX');
  assert.equal(page.elements.has('focus-bar'), false);
  assert.match(html, /<div id="focus-bar" class="focus-bar" hidden><\/div>/);
  choose('LA');
  assert.deepEqual([page.left, page.visited], [['?state=LA'], []]);
});

test('the search offers only places of the shown state, also when its list was open before', async () => {
  await openPage('?state=ALL');
  const [input, list] = [getElementById('place-input'), getElementById('place-list')];
  const type = (text) => { input.value = text; input.listeners.get('input')(); };
  type('clark county, ar');
  assert.match(list.textContent, /Clark County, AR/);
  goBackTo('?state=ALL&focus=TX'); // Forward, with the list still open
  assert.equal(list.hidden, true);
  press('Enter', { target: input });
  assert.equal(page.map.view.place, null);
  type('little rock'); // every made-up file has one
  assert.equal(list.children.length, 1);
  press('Enter', { target: input });
  assert.equal(Core.stateOfPlace(page.map.view.place.id).code, 'TX');
});
