// Damaged data: the page says so, in its one look, also for a visitor who once chose light colors.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('the error screen shows, and a color choice saved by an earlier version changes nothing', async (t) => {
  t.mock.method(console, 'error', () => {}); // the page logs the damaged data on purpose
  await import('../../assets/js/app.js');
  assert.equal(getElementById('dashboard').hidden, true);
  assert.equal(getElementById('data-error').hidden, false);
  assert.equal(root.dataset.theme, undefined);
  assert.deepEqual([...saved], [['arkansas-tornado-theme', 'light']], 'read by nobody, written by nobody');
});

test('the page has one look: no colors for a light one, and no menu to ask for it', () => {
  const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
  assert.doesNotMatch(read('index.html'), /id="theme/);
  for (const file of ['tokens', 'map', 'street-map', 'layout']) {
    assert.doesNotMatch(read(`assets/css/${file}.css`), /data-theme|prefers-color-scheme/, file);
  }
});
