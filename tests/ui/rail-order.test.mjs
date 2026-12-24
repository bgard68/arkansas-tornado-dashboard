// The cards swap only in one column, and only while a tornado is chosen.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeDocument } from './helpers/fake-dom.mjs';

globalThis.document = { ...fakeDocument, activeElement: { focus() {} } };
await import('../../assets/js/rail-order.js');

function createCards(matches) {
  const order = [];
  const card = (name) => {
    const node = {
      name,
      get nextElementSibling() { return order[order.indexOf(node) + 1]; },
      after(other) {
        order.splice(order.indexOf(other), 1);
        order.splice(order.indexOf(node) + 1, 0, other);
      },
    };
    order.push(node);
    return node;
  };
  const query = { matches, addEventListener(_type, listener) { this.change = listener; } };
  const cards = globalThis.TornadoUI.createRailOrder({ nightCard: card('night'), sidePanel: card('details'), isOneColumn: query });
  return { cards, query, names: () => order.map(({ name }) => name) };
}

test('in one column the details move up while a tornado is chosen', () => {
  const { cards, names } = createCards(true);
  cards.update({ selected: null });
  assert.deepEqual(names(), ['night', 'details']);
  cards.update({ selected: {} });
  assert.deepEqual(names(), ['details', 'night']);
  cards.update({ selected: null });
  assert.deepEqual(names(), ['night', 'details']);
});

test('on a wide screen the cards never swap, also after the window is widened', () => {
  const wide = createCards(false);
  wide.cards.update({ selected: {} });
  assert.deepEqual(wide.names(), ['night', 'details']);

  const { cards, query, names } = createCards(true);
  cards.update({ selected: {} });
  query.matches = false;
  query.change();
  assert.deepEqual(names(), ['night', 'details']);
});
