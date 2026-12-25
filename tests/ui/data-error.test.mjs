// Damaged data: the page says so, and the Colors menu still works and shows the saved choice.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/load-core.mjs';
import { fakeDocument } from './helpers/fake-dom.mjs';

const elements = new Map();
function getElementById(id) {
  if (!elements.has(id)) elements.set(id, fakeDocument.createElement('div'));
  return elements.get(id);
}
const root = { dataset: {} };
const saved = new Map([['arkansas-tornado-theme', 'light']]);
globalThis.document = { ...fakeDocument, getElementById, documentElement: root };
globalThis.location = { search: '' };
globalThis.addEventListener = () => {};
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true, value: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) },
});
globalThis.TORNADO_DATA = {};
await import('../../assets/js/theme.js');
await import('../../assets/js/dom.js');
await import('../../assets/js/panel-guard.js');
await import('../../assets/js/state-words.js');
await import('../../assets/js/state-picker.js');
await import('../../assets/js/state-data.js');

test('the error screen shows the saved colors in the menu, and changing them works', async (t) => {
  t.mock.method(console, 'error', () => {}); // the page logs the damaged data on purpose
  await import('../../assets/js/app.js');
  assert.equal(getElementById('dashboard').hidden, true);
  assert.equal(getElementById('data-error').hidden, false);

  const menu = getElementById('theme');
  assert.equal(root.dataset.theme, 'light');
  assert.equal(menu.value, 'light');
  menu.value = 'dark';
  menu.listeners.get('change')();
  assert.equal(root.dataset.theme, 'dark');
  assert.equal(saved.get('arkansas-tornado-theme'), 'dark');
});
