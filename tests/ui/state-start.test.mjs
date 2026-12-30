// Opening another state: its file is loaded, checked, and only then shown. Arkansas's data is
// in the page as well and must never appear under the other name.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { fileOf, sampleFiles } from './helpers/all-states-sample.mjs';
import { Core, sampleData } from './helpers/load-core.mjs';
import { fakeDocument } from './helpers/fake-dom.mjs';
import { sampleFor } from './helpers/state-sample.mjs';

let elements;
let head;
let wentTo;
let started; // the data each panel was built from
const root = { dataset: {} };

function getElementById(id) {
  if (!elements.has(id)) elements.set(id, fakeDocument.createElement('div'));
  return elements.get(id);
}
globalThis.document = {
  ...fakeDocument,
  title: 'Arkansas tornado paths, 1977-2026',
  documentElement: root,
  head: { append: (node) => head.push(node) },
  getElementById,
  querySelectorAll: () => [],
};
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.addEventListener = () => {};
for (const file of ['dom', 'panel-guard', 'tornado-view', 'state-words', 'state-picker', 'state-data', 'loading-messages', 'state-focus', 'roads-control', 'scoped-panels']) {
  await import(`../../assets/js/${file}.js`);
}
const UI = globalThis.TornadoUI;
for (const name of ['Legend', 'Map', 'Filters', 'PlaceChip', 'StatTiles', 'EmptyNotice', 'Ranking', 'YearChart',
  'MonthChart', 'TornadoList', 'SelectedPanel', 'LastNightPanel', 'RailOrder']) {
  UI[`create${name}`] = () => ({ update({ scope }) { started.push(scope.data.tornadoes); }, showRoads() {} });
}
Object.assign(UI, { initTabs: () => () => {}, initPlaceSearch() {}, initTheme() {}, showFreshness() {}, showSources() {} });

beforeEach(() => {
  [elements, head, wentTo, started] = [new Map(), [], [], []];
  globalThis.TORNADO_DATA = sampleData(); // loaded by index.html, whatever the state
});

let visit = 0;
/** Runs app.js as a fresh page at this address would. */
async function openPage(search) {
  globalThis.location = { get search() { return search; }, set search(value) { wentTo.push(value); } };
  visit += 1;
  await import(`../../assets/js/app.js?visit=${visit}`);
  return head[0];
}
const finish = (script, event) => script.listeners.get(event)();
const isShown = (id) => getElementById(id).hidden === false;

function assertStartedWith(data) {
  assert.ok(started.length > 0);
  for (const tornadoes of started) assert.equal(tornadoes[0], data.tornadoes[0]);
}

function assertOnlyError(file, problem) {
  assert.ok(isShown('data-error') && !isShown('dashboard') && !isShown('state-loading'));
  assert.deepEqual(started, []);
  assert.equal(getElementById('data-error-file').textContent, file);
  assert.match(getElementById('data-error-list').textContent, problem);
}

test('while the file loads there is a message and no number at all', async () => {
  const script = await openPage('?state=TX');
  assert.equal(script.tagName, 'script');
  assert.equal(script.attributes.get('src'), 'assets/data/tornado-data-tx.js');
  assert.equal(globalThis.document.title, 'Texas tornado paths, 1977-2026');
  assert.ok(isShown('state-loading') && !isShown('dashboard'));
  assert.deepEqual(started, []);

  globalThis.TORNADO_DATA = sampleFor('TX');
  finish(script, 'load');
  assert.ok(isShown('dashboard') && !isShown('state-loading'));
  assertStartedWith(globalThis.TORNADO_DATA);
  globalThis.document.title = 'Arkansas tornado paths, 1977-2026';
});

test('Arkansas starts at once from the file in the page', async () => {
  assert.equal(await openPage('?state=nowhere'), undefined);
  assert.ok(isShown('dashboard') && !isShown('state-loading'));
  assertStartedWith(globalThis.TORNADO_DATA);
  assert.equal(globalThis.document.title, 'Arkansas tornado paths, 1977-2026');
});

test('a file that does not load, is empty, or is about another state shows an error', async (t) => {
  t.mock.method(console, 'error', () => {}); // the page logs these on purpose
  const file = 'assets/data/tornado-data-ok.js';
  finish(await openPage('?state=ok'), 'error');
  assertOnlyError(file, /could not be loaded/);

  [elements, head] = [new Map(), []];
  finish(await openPage('?state=OK'), 'load'); // nothing was set, and Arkansas's data must not be used
  assertOnlyError(file, /did not load/);

  for (const [data, problem] of [[sampleFor('TX'), /about Texas/], [sampleData(), /about Arkansas/]]) {
    [elements, head] = [new Map(), []];
    const script = await openPage('?state=OK');
    globalThis.TORNADO_DATA = data;
    finish(script, 'load');
    assertOnlyError(file, problem);
  }
});

test('the State menu works while loading and after a failure, and leads to the right address', async (t) => {
  t.mock.method(console, 'error', () => {});
  finish(await openPage('?state=MO'), 'error');
  const menu = getElementById('state');
  assert.equal(menu.value, 'MO');
  for (const code of ['TX', 'AR']) {
    menu.value = code;
    menu.listeners.get('change')();
  }
  assert.deepEqual(wentTo, ['?state=TX', '']);
});

/** Opens the page with all states and returns a function that lets one file arrive. */
async function openAll(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.document.title = 'Arkansas tornado paths, 1977-2026';
  const files = sampleFiles();
  globalThis.TORNADO_DATA = files[0];
  await openPage('?state=ALL');
  return function arrive(code, data = fileOf(files, code)) {
    globalThis.TORNADO_DATA = data ?? null;
    finish(head.find((script) => script.attributes.get('src') === Core.stateDataPath(code)), 'load');
  };
}
const OTHERS = ['LA', 'MS', 'MO', 'OK', 'TN', 'TX'];

test('all states: nothing is shown before the last file, whatever the order', async (t) => {
  const arrive = await openAll(t);
  assert.deepEqual(head.map((script) => script.attributes.get('src')), OTHERS.map(Core.stateDataPath));
  assert.equal(globalThis.document.title, 'Seven-state tornado paths, 1977-2026');
  const order = [...OTHERS].reverse();
  for (const [i, code] of order.entries()) {
    assert.equal(getElementById('state-loading').textContent, `Loading all states: ${i + 1} of 7 files`);
    assert.ok(isShown('state-loading') && !isShown('dashboard'));
    arrive(code);
    t.mock.timers.tick(i === order.length - 1 ? 0 : 1000);
    assert.deepEqual(started, []);
  }
  assert.equal(getElementById('state-loading').textContent, 'Drawing the map of all states');
  t.mock.timers.tick(1000);
  assert.ok(isShown('dashboard') && !isShown('state-loading'));
  assert.ok(started.length > 0);
  for (const tornadoes of started) assert.equal(tornadoes.length, 42);
});

test('all states: one missing, empty, wrong or damaged file is an error, never a part of the total', async (t) => {
  t.mock.method(console, 'error', () => {});
  const failures = [
    [() => finish(head.find((script) => /-ok/.test(script.attributes.get('src'))), 'error'), /could not be loaded/],
    [(arrive) => arrive('OK', null), /did not load/],
    [(arrive) => arrive('OK', sampleFor('TX')), /about Texas/],
    [(arrive) => arrive('OK', { ...sampleFor('OK'), tornadoes: [{}] }), /tornadoes row 1/],
  ];
  for (const [fail, problem] of failures) {
    [elements, head, started] = [new Map(), [], []];
    const arrive = await openAll(t);
    arrive('LA');
    fail(arrive);
    for (const code of ['MS', 'MO', 'TN', 'TX']) arrive(code);
    t.mock.timers.tick(1000);
    assertOnlyError('assets/data/tornado-data-ok.js', problem);
    t.mock.timers.reset();
  }
});

test('all states: a file that sets nothing is not taken for the one before it', async (t) => {
  t.mock.method(console, 'error', () => {});
  const arrive = await openAll(t);
  arrive('TX');
  finish(head.find((script) => /-ok/.test(script.attributes.get('src'))), 'load');
  assertOnlyError('assets/data/tornado-data-ok.js', /did not load/);
});

test('all states: files that contradict each other are an error with the reason', async (t) => {
  t.mock.method(console, 'error', () => {});
  const arrive = await openAll(t);
  for (const code of OTHERS) {
    const data = fileOf(sampleFiles(), code);
    if (code === 'TX') data.lastNight.nightOf = '2026-12-21';
    arrive(code, data);
  }
  t.mock.timers.tick(1000);
  assertOnlyError('one of the seven data files', /disagree on nightOf/);
});

test('all states: the page also gets the data of every single state', async (t) => {
  const load = UI.loadStateData;
  let given = null;
  UI.loadStateData = (state, handlers) => load(state, {
    ...handlers, onReady(data, files) { given = files; handlers.onReady(data, files); },
  });
  const arrive = await openAll(t);
  for (const code of OTHERS) arrive(code);
  t.mock.timers.tick(1000);
  UI.loadStateData = load;
  assert.equal(given.size, 7);
  for (const state of Core.STATES) assert.equal(Core.stateOfData(given.get(state)), state);
});

const SLOW_MS = 10_000;
const SLOW = 'This is taking longer than usual. You can keep waiting, or reload the page.';
const loadingText = () => getElementById('state-loading').textContent;
/** Opens the page of one state with a clock that only moves when told to. */
function openWithClock(t, search) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  return openPage(search);
}

test('a file that takes long is said to be slow, never to have failed, and still opens the page', async (t) => {
  const script = await openWithClock(t, '?state=TX');
  t.mock.timers.tick(SLOW_MS - 1);
  assert.equal(loadingText(), 'Loading Texas tornadoes');
  t.mock.timers.tick(1);
  assert.equal(loadingText(), `Loading Texas tornadoes. ${SLOW}`);
  t.mock.timers.tick(100 * SLOW_MS);
  assert.ok(isShown('state-loading') && !isShown('dashboard') && !isShown('data-error'));
  assert.deepEqual(started, []);

  globalThis.TORNADO_DATA = sampleFor('TX');
  finish(script, 'load');
  assert.ok(isShown('dashboard') && !isShown('state-loading') && !isShown('data-error'));
  assertStartedWith(globalThis.TORNADO_DATA);
});

test('all states: the note on a slow file stays while others arrive, and goes with the last one', async (t) => {
  const arrive = await openAll(t);
  arrive('TX');
  t.mock.timers.tick(SLOW_MS);
  assert.equal(loadingText(), `Loading all states: 2 of 7 files. ${SLOW}`);
  const [last, ...others] = OTHERS.filter((code) => code !== 'TX');
  others.forEach((code, i) => {
    arrive(code);
    assert.equal(loadingText(), `Loading all states: ${i + 3} of 7 files. ${SLOW}`);
  });
  arrive(last);
  assert.equal(loadingText(), 'Drawing the map of all states');
  t.mock.timers.tick(1000);
  assert.ok(isShown('dashboard') && !isShown('state-loading'));
});

test('all states: the last file ends the wait, also when it comes just before the note would', async (t) => {
  const arrive = await openAll(t);
  t.mock.timers.tick(SLOW_MS - 1);
  for (const code of OTHERS) arrive(code);
  t.mock.timers.tick(1); // the note would be due now, while the map is about to be drawn
  assert.equal(loadingText(), 'Drawing the map of all states');
});

test('once the page is open or has failed, the note on a slow file never comes', async (t) => {
  t.mock.method(console, 'error', () => {});
  const before = 'Loading Oklahoma tornadoes';
  const ends = [
    ['dashboard', sampleFor('OK'), 'load'],
    ['data-error', null, 'error'],
    ['data-error', { ...sampleFor('OK'), tornadoes: [{}] }, 'load'],
  ];
  for (const [shown, data, event] of ends) {
    [elements, head] = [new Map(), []];
    const script = await openWithClock(t, '?state=OK');
    globalThis.TORNADO_DATA = data;
    finish(script, event);
    t.mock.timers.tick(2 * SLOW_MS);
    assert.equal(loadingText(), before);
    assert.deepEqual(['dashboard', 'data-error', 'state-loading'].filter(isShown), [shown]);
    t.mock.timers.reset();
  }

  [elements, head] = [new Map(), []];
  globalThis.TORNADO_DATA = sampleData();
  await openWithClock(t, '');
  t.mock.timers.tick(2 * SLOW_MS);
  assert.doesNotMatch(loadingText(), /longer than usual/, 'the data of Arkansas is there from the start');
  assert.ok(isShown('dashboard'));
});

test('a failure after the note leaves only the error', async (t) => {
  t.mock.method(console, 'error', () => {});
  const script = await openWithClock(t, '?state=OK');
  t.mock.timers.tick(SLOW_MS);
  finish(script, 'error');
  assertOnlyError('assets/data/tornado-data-ok.js', /could not be loaded/);
});

test('the error says in full what is wrong, and whose data it is about', async (t) => {
  t.mock.method(console, 'error', () => {});
  const cases = [
    ['', 'Arkansas', 'data/tornado-data.js', () => {}],
    ['?state=OK', 'Oklahoma', 'assets/data/tornado-data-ok.js', () => finish(head[0], 'error')],
    ['?state=ALL', 'seven-state', 'assets/data/tornado-data-la.js', () => finish(head[0], 'error')],
  ];
  for (const [search, name, file, fail] of cases) {
    [elements, head] = [new Map(), []];
    globalThis.TORNADO_DATA = search === '' ? {} : sampleData();
    await openPage(search);
    fail();
    const [heading, sentence, list] = getElementById('data-error').children;
    assert.deepEqual([heading, sentence, list].map(({ tagName }) => tagName), ['h2', 'p', 'div']); // the stand-in page makes every element with an id a div
    assert.equal(heading.textContent, `The ${name} tornado data could not be loaded`);
    assert.equal(sentence.textContent, `Missing or damaged: ${file}. Nothing is shown rather than something wrong. Problems found:`);
    assert.equal(list, getElementById('data-error-list'));
    assert.ok(list.children.length > 0);
  }
});

/** Calls `onShow` at the moment the page shows this element. */
function whenShown(id, onShow) {
  let hidden = true;
  Object.defineProperty(getElementById(id), 'hidden', {
    get: () => hidden,
    set(value) {
      hidden = value;
      if (!value) onShow();
    },
  });
}

test('the error is written before it appears, because a screen reader reads it out at that moment', async (t) => {
  t.mock.method(console, 'error', () => {});
  const read = [];
  whenShown('data-error', () => read.push(getElementById('data-error').textContent));
  finish(await openPage('?state=OK'), 'error');
  assert.equal(read.length, 1);
  assert.match(read[0], /^The Oklahoma tornado data could not be loaded.*Problems found:the file could not be loaded$/);
});

test('every problem is listed, and the console gets them too', async (t) => {
  const logged = t.mock.method(console, 'error', () => {});
  const script = await openPage('?state=OK');
  globalThis.TORNADO_DATA = { ...sampleFor('OK'), tornadoes: [{}, {}] };
  const { total, problems } = Core.validateData(globalThis.TORNADO_DATA);
  assert.ok(problems.length > 1);
  finish(script, 'load');
  assert.deepEqual(getElementById('data-error-list').children.map(({ textContent }) => textContent), problems);
  assert.deepEqual(logged.mock.calls.map((call) => call.arguments), [[`The data file has ${total} problem(s)`, problems]]);
});

test('the dashboard is on screen before its panels are built, because the map measures its place', async (t) => {
  const seen = [];
  const { createMap } = UI;
  t.after(() => { UI.createMap = createMap; });
  UI.createMap = (options) => {
    seen.push(isShown('dashboard'));
    return createMap(options);
  };
  const script = await openPage('?state=TX');
  globalThis.TORNADO_DATA = sampleFor('TX');
  finish(script, 'load');
  assert.deepEqual(seen, [true]);
});
