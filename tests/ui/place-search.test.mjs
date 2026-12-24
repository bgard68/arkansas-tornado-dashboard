// The search box by keyboard.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, sampleData } from './helpers/load-core.mjs';
import { fakeDocument } from './helpers/fake-dom.mjs';

globalThis.document = fakeDocument;
await import('../../assets/js/dom.js');
await import('../../assets/js/place-search.js');

const index = Core.buildPlaceIndex(sampleData());

function openSearch(text) {
  const input = fakeDocument.createElement('input');
  const list = fakeDocument.createElement('ul');
  const chosen = [];
  list.hidden = true;
  globalThis.TornadoUI.initPlaceSearch({
    input, list, search: (query) => Core.searchPlaces(index, query), onSelectPlace: (place) => chosen.push(place),
  });
  input.value = text;
  input.listeners.get('input')();
  return {
    list,
    chosen,
    press: (key) => input.listeners.get('keydown')({ key, preventDefault() {} }),
    active: () => list.children.find((option) => option.attributes.get('aria-selected') === 'true')?.children[0].textContent,
  };
}

test('typing marks the best match, and the arrow keys move and wrap', () => {
  const { press, active } = openSearch('clark');
  assert.equal(active(), 'Clark County');
  press('ArrowDown');
  assert.equal(active(), 'Clarksville');
  press('ArrowDown');
  assert.equal(active(), 'Clark County');
});

test('after Escape, the down arrow opens the list on the best match, not past it', () => {
  const { list, press, active } = openSearch('clark');
  press('Escape');
  assert.equal(list.hidden, true);
  press('ArrowDown');
  assert.equal(list.hidden, false);
  assert.equal(active(), 'Clark County');
});

test('Enter chooses the marked place and closes the list', () => {
  const { list, chosen, press } = openSearch('clark');
  press('Enter');
  assert.deepEqual(chosen, [{ type: 'county', id: '05019' }]);
  assert.equal(list.hidden, true);
});
