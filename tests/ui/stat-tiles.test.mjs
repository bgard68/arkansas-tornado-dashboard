// Each total must show its own number, and the line under them must say which figures are
// not Arkansas-only without suggesting that every casualty comes from those tornadoes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, sampleData } from './helpers/load-core.mjs';
import { fakeDocument } from './helpers/fake-dom.mjs';

globalThis.document = fakeDocument;
await import('../../assets/js/dom.js');
await import('../../assets/js/stat-tiles.js');

const data = sampleData();
const unsplit = data.tornadoes.find(({ id }) => id === 'split-unknown');

function render(tornadoes) {
  const container = fakeDocument.createElement('section');
  const filters = Core.defaultFilters(data.window);
  globalThis.TornadoUI.createStatTiles(container).update({ tornadoes, filters, place: null });
  return container.children;
}
const noteFor = (tornadoes) => render(tornadoes)[1];

test('every tile shows its own figure', () => {
  const [tiles] = render(data.tornadoes);
  const shown = tiles.children.map(({ children: [label, value] }) => [label.textContent, value.textContent]);
  assert.deepEqual(shown, [
    ['Tornadoes', '6'], ['EF2 or stronger', '4'], ['Deaths', '9'], ['Injuries', '118'],
    ['Strongest', 'EF4'], ['Most recent', 'Apr 2, 2026'],
  ]);
});

test('one or more tornadoes without an Arkansas split are explained under the totals', () => {
  assert.equal(noteFor(data.tornadoes).textContent,
    'Totals include whole-track deaths and injuries for 1 state-line tornado, because its source gives no Arkansas split.');
  assert.equal(noteFor([unsplit, unsplit]).textContent,
    'Totals include whole-track deaths and injuries for 2 state-line tornadoes, because their sources give no Arkansas split.');
});

test('the line is hidden when every figure is Arkansas-only', () => {
  assert.equal(noteFor([data.tornadoes[0]]).hidden, true);
});
