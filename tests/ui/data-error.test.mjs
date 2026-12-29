// The colors a visitor chose, and the page with damaged data, where the Colors menu still works.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import './helpers/load-core.mjs';
import { fakeDocument } from './helpers/fake-dom.mjs';

const KEY = 'arkansas-tornado-theme';
const elements = new Map();
function getElementById(id) {
  if (!elements.has(id)) elements.set(id, fakeDocument.createElement('div'));
  return elements.get(id);
}
const root = { dataset: {} };
const saved = new Map([[KEY, 'dark']]);
globalThis.document = { ...fakeDocument, getElementById, documentElement: root };
globalThis.location = { search: '' };
globalThis.addEventListener = () => {};
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
const storage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => storage });
globalThis.TORNADO_DATA = {};
await import('../../assets/js/theme.js');
await import('../../assets/js/dom.js');
await import('../../assets/js/panel-guard.js');
await import('../../assets/js/state-words.js');
await import('../../assets/js/state-picker.js');
await import('../../assets/js/state-data.js');

let loads = 0;
/** Loads theme.js as a new visit does, before the page is drawn. */
async function visitAgain() {
  delete root.dataset.theme;
  loads += 1;
  await import(`../../assets/js/theme.js?visit=${loads}`);
  return root.dataset.theme;
}
function choose(select, value) {
  select.value = value;
  select.listeners.get('change')();
}

test('the error screen shows, and its Colors menu works and is remembered', async (t) => {
  t.mock.method(console, 'error', () => {}); // the page logs the damaged data on purpose
  assert.equal(root.dataset.theme, 'dark', 'the saved choice, before anything is drawn');
  await import('../../assets/js/app.js');
  assert.equal(getElementById('dashboard').hidden, true);
  assert.equal(getElementById('data-error').hidden, false);
  const select = getElementById('theme');
  assert.equal(select.value, 'dark');
  choose(select, 'light');
  assert.deepEqual([root.dataset.theme, saved.get(KEY)], ['light', 'light']);
  choose(select, 'dark');
  assert.deepEqual([root.dataset.theme, saved.get(KEY)], ['dark', 'dark']);
});

test('without a saved choice the page is light, and a stored value that is no choice counts as none', async () => {
  saved.delete(KEY);
  assert.equal(await visitAgain(), 'light');
  for (const value of ['auto', '', 'DARK', 'dark ', '__proto__', '"><img src=x onerror=alert(1)>', 'light"] body { display: none }']) {
    saved.set(KEY, value);
    assert.equal(await visitAgain(), 'light', JSON.stringify(value));
  }
  for (const value of ['light', 'dark']) {
    saved.set(KEY, value);
    assert.equal(await visitAgain(), value);
  }
});

test('a browser that blocks storage still shows the page, and a choice holds for the visit', async (t) => {
  const info = t.mock.method(console, 'info', () => {});
  const refuse = () => { throw new DOMException('denied', 'SecurityError'); };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: refuse });
  t.after(() => Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => storage }));
  assert.equal(await visitAgain(), 'light');
  const select = fakeDocument.createElement('select');
  let changes = 0;
  globalThis.TornadoUI.initTheme(select, () => { changes += 1; });
  choose(select, 'dark');
  assert.deepEqual([root.dataset.theme, changes], ['dark', 1]);
  choose(select, '<script>');
  assert.deepEqual([root.dataset.theme, changes], ['light', 2], 'only a value of the menu is ever written to the page');
  assert.ok(info.mock.callCount() >= 3, 'each refusal is noted in the console');
});

test('the Colors menu offers exactly the two themes', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const menu = html.match(/<select id="theme">([\s\S]*?)<\/select>/)[1];
  assert.deepEqual([...menu.matchAll(/<option value="(\w+)">(\w+)<\/option>/g)].map(([, value, text]) => [value, text]), [['light', 'Light'], ['dark', 'Dark']]);
  assert.match(html, /<label for="theme">Colors<\/label>/);
});
