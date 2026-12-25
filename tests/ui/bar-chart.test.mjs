// The chart tooltip: shown for a bar, and closed again with Escape.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/load-core.mjs';
import { elementsIn, fakeDocument } from './helpers/fake-dom.mjs';

const pageKeys = [];
globalThis.document = { ...fakeDocument, addEventListener: (type, listener) => { if (type === 'keydown') pageKeys.push(listener); } };
// Takes a callback as the browser's own does. Nothing is resized here, so it is never called.
globalThis.ResizeObserver = class {
  constructor(callback) { this.callback = callback; }
  observe() {}
};
await import('../../assets/js/dom.js');
await import('../../assets/js/bar-chart.js');

const press = (key) => pageKeys.forEach((listener) => listener({ key, preventDefault() {} }));
const withClass = (node, name) => elementsIn(node).filter(({ attributes }) => attributes.get('class') === name);

function createChart() {
  const container = fakeDocument.createElement('div');
  const chart = globalThis.TornadoUI.createBarChart(container, { labelRoom: 30 });
  const rows = ['2025', '2026'].map((title, i) => ({ value: i + 1, title, lines: [], tick: () => null, partial: false }));
  chart.update({ label: 'Per year', rows, table: fakeDocument.createElement('table') });
  return { bars: withClass(container, 'bar'), tip: withClass(container, 'chart-tip')[0] };
}

test('Escape closes the tooltip, however it was opened, and other keys leave it', () => {
  const { bars, tip } = createChart();
  assert.equal(tip.hidden, true);
  for (const opened of ['pointerenter', 'focus']) {
    bars[0].listeners.get(opened)();
    assert.equal(tip.hidden, false);
    assert.equal(tip.textContent, '2025');
    press('a');
    assert.equal(tip.hidden, false);
    press('Escape');
    assert.equal(tip.hidden, true);
  }
  bars[1].listeners.get('pointerenter')(); // the next bar shows its own tooltip again
  assert.equal(tip.hidden, false);
  assert.equal(tip.textContent, '2026');
});

test('the bars make room for numbers of four digits on the axis', () => {
  const container = fakeDocument.createElement('div');
  const chart = globalThis.TornadoUI.createBarChart(container, { labelRoom: 30 });
  withClass(container, 'chart-stage')[0].clientWidth = 400;
  const startOf = (value) => {
    chart.update({ label: 'Per month', rows: [{ value, title: 'May', lines: [], tick: () => null }], table: fakeDocument.createElement('table') });
    return elementsIn(container).find(({ tagName }) => tagName === 'line').attributes.get('x1');
  };
  assert.ok(startOf(5145) > startOf(640));
});
