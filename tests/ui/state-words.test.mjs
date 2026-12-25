// The texts in index.html: written for Arkansas, and changed by state-words.js for the others.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';
import { fakeDocument } from './helpers/fake-dom.mjs';

const html = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
const MARKED = /<(\w+)([^>]*\sdata-(state-name|area-word|home-state-only|other-states)\b(?:="([^"]*)")?[^>]*)>([^<]*)<\/\1>/g;
const marked = [...html.matchAll(MARKED)].map(([, , attributes, kind, value, text]) => (
  { kind, value, text, hidden: /\shidden\b/.test(attributes) }));
const areaOf = (code) => Core.STATES.find((state) => state.code === code).area;

/** index.html as far as state-words.js looks at it. */
function page() {
  const nodes = marked.map(({ kind, value, text, hidden }) => ({ kind, textContent: text, hidden, dataset: { areaWord: value } }));
  const byId = { 'place-input': {}, 'place-list': fakeDocument.createElement('ul') };
  const root = { dataset: { statePending: 'true' } };
  globalThis.document = {
    ...fakeDocument,
    title: html.match(/<title>([^<]*)</)[1],
    documentElement: root,
    getElementById: (id) => byId[id],
    querySelectorAll: (selector) => nodes.filter(({ kind }) => selector === `[data-${kind}]`),
  };
  const shown = () => nodes.filter(({ hidden }) => !hidden).map(({ textContent }) => textContent).join(' ');
  return { byId, root, shown };
}
await import('../../assets/js/state-words.js');
const show = (code) => globalThis.TornadoUI.showStateWords(Core.STATES.find((state) => state.code === code), Core.HOME_STATE);

test('index.html has no Arkansas or county word that would stay behind', () => {
  const body = html.slice(html.indexOf('<body>')).replace(MARKED, ' ');
  assert.doesNotMatch(body.replace(/<[^>]*>/g, ' '), /Arkansas|\bcount(?:y|ies)\b/i);
  // Attributes with such words, all of which state-words.js or CSS handles by id.
  const inAttributes = [...body.matchAll(/\s(?:aria-label|placeholder|title|alt)="([^"]*)"/g)].map(([, text]) => text)
    .filter((text) => /Arkansas|\bcount(?:y|ies)\b/i.test(text));
  assert.deepEqual(inAttributes, ['Search, such as Clark County', 'Counties and cities']);
});

test('the marked texts are right for Arkansas as they stand', () => {
  assert.ok(marked.length > 10);
  for (const { kind, value, text, hidden } of marked) {
    if (kind === 'state-name') assert.equal(text, 'Arkansas');
    if (kind === 'area-word') assert.equal(text, areaOf('AR')[value]);
    assert.equal(hidden, kind === 'other-states', text);
  }
});

test('the Arkansas page is left alone', () => {
  const { shown, root } = page();
  const before = shown();
  show('AR');
  assert.equal(shown(), before);
  assert.equal(globalThis.document.title, 'Arkansas tornado paths, 1977-2026');
  assert.equal('statePending' in root.dataset, false);
});

test('another state gets its own words, and only what is true for it', () => {
  const { byId, root, shown } = page();
  show('LA');
  assert.doesNotMatch(shown(), /Arkansas|\bcount(?:y|ies)\b|official account/i);
  assert.match(shown(), /Louisiana.*Parish.*not checked against written accounts/);
  assert.equal(globalThis.document.title, 'Louisiana tornado paths, 1977-2026');
  assert.equal(byId['place-input'].placeholder, 'Search, such as Caddo Parish');
  assert.equal(byId['place-list'].attributes.get('aria-label'), 'Parishes and cities');
  assert.equal('statePending' in root.dataset, false);
});

test('all states get words that fit seven, and say that only Arkansas had the closer review', () => {
  const { byId, shown } = page();
  // The other tests need no form of the name; here index.html says which one it wants.
  const forms = marked.filter(({ kind }) => kind === 'state-name').map(({ value }) => value);
  globalThis.document.querySelectorAll('[data-state-name]').forEach((node, i) => { node.dataset.stateName = forms[i]; });
  globalThis.TornadoUI.showStateWords(Core.ALL_STATES, Core.HOME_STATE);
  assert.match(shown(), /Seven-state.*seven-state.*County, parish.*Only the lists for Arkansas were checked/);
  assert.doesNotMatch(shown(), /undefined|official account/);
  assert.equal(globalThis.document.title, 'Seven-state tornado paths, 1977-2026');
  assert.equal(byId['place-input'].placeholder, 'Search, such as Dallas, TX');
  assert.equal(byId['place-list'].attributes.get('aria-label'), 'Counties, parishes and cities');
});

test('theme.js hides the Arkansas heading only when the address asks for a state', async () => {
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } });
  for (const [search, pending] of [['', undefined], ['?x=1', undefined], ['?state=TX', 'true'], ['?x=1&state=tx', 'true']]) {
    const { root } = page();
    delete root.dataset.statePending;
    globalThis.location = { search };
    await import(`../../assets/js/theme.js?${encodeURIComponent(search)}`);
    assert.equal(root.dataset.statePending, pending, search);
  }
});
