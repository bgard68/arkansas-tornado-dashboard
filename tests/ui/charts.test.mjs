// The charts must plot the number of tornadoes, and mark years that are not final.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, sampleData } from './helpers/load-core.mjs';
import { fakeDocument } from './helpers/fake-dom.mjs';

globalThis.document = fakeDocument;
await import('../../assets/js/dom.js');
await import('../../assets/js/charts.js');
const UI = globalThis.TornadoUI;

let model = null;
UI.createBarChart = () => ({ update(next) { model = next; } });
const { tornadoes, window } = sampleData();
const view = { tornadoes, filters: Core.defaultFilters(window) };
const container = () => fakeDocument.createElement('div');

test('each yearly bar is that year\'s number of tornadoes', () => {
  UI.createYearChart({ container: container(), preliminaryYears: [2026] }).update(view);
  const bars = Object.fromEntries(model.rows.map(({ title, value }) => [title, value]));
  assert.equal(model.rows.length, 50);
  assert.equal(bars['2014'], 1); // a tornado of unknown rating counts too
  assert.equal(bars['2026, preliminary'], 1);
  assert.equal(bars['2013'], 0);
  assert.equal(model.rows.reduce((sum, { value }) => sum + value, 0), tornadoes.length);
  assert.deepEqual(model.rows.filter(({ partial }) => partial).map(({ title }) => title), ['2026, preliminary']);
});

test('each monthly bar is that month\'s number of tornadoes', () => {
  UI.createMonthChart(container()).update(view);
  assert.deepEqual(model.rows.map(({ value }) => value), [1, 1, 1, 2, 0, 1, 0, 0, 0, 0, 0, 0]);
});
