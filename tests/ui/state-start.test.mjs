// Opening another state: its file is loaded, checked, and only then shown. Arkansas's data is
// in the page as well and must never appear under the other name.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { sampleData } from './helpers/load-core.mjs';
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
for (const file of ['dom', 'panel-guard', 'tornado-view', 'state-words', 'state-picker', 'state-data']) {
  await import(`../../assets/js/${file}.js`);
}
const UI = globalThis.TornadoUI;
for (const name of ['Legend', 'Map', 'Filters', 'PlaceChip', 'StatTiles', 'EmptyNotice', 'Ranking', 'YearChart',
  'MonthChart', 'TornadoList', 'SelectedPanel', 'LastNightPanel', 'RailOrder']) {
  UI[`create${name}`] = () => ({ update({ tornadoes }) { started.push(tornadoes); } });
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
