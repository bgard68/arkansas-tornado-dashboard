// Every text follows the shown state. Louisiana is used because it also has parishes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';
import { fakeDocument } from './helpers/fake-dom.mjs';
import { sampleFor } from './helpers/state-sample.mjs';

globalThis.document = fakeDocument;
for (const file of ['dom', 'tornado-view', 'stat-tiles', 'charts', 'ranking', 'tornado-list', 'selected-panel',
  'last-night-panel', 'data-note', 'place-search']) {
  await import(`../../assets/js/${file}.js`);
}
const UI = globalThis.TornadoUI;

// Set before anything is built, as app.js does.
Core.showState('LA');
const data = sampleFor('LA');
const index = Core.buildPlaceIndex(data);
const { tornadoes } = data;
const find = (id) => tornadoes.find((tornado) => tornado.id === id);
const view = { tornadoes, filters: Core.defaultFilters(data.window), place: null, selected: null, preliminaryYears: [2026] };

const tables = []; // the settings each table was created with
UI.createSortableTable = (settings) => {
  tables.push(settings);
  return { element: fakeDocument.createElement('div'), setRows() {} };
};
const charts = [];
UI.createBarChart = () => ({ update: (model) => charts.push(model) });

/** Builds a panel and returns everything it says. */
function textOf(build) {
  const container = fakeDocument.createElement('div');
  build(container)?.update?.(view);
  return container.textContent;
}

function assertAboutLouisiana(text) {
  assert.match(text, /Louisiana|[Pp]arish/);
  assert.doesNotMatch(text, /Arkansas|\bcount(?:y|ies)\b/i);
}

test('totals and shares use the figures of the shown state', () => {
  assert.equal(Core.inState(find('split-known')), find('split-known').la);
  assert.equal(Core.describeShare(find('split-known'), 'fat', Core.formatNumber), '2 in Louisiana, 8 on the whole track');
  assert.equal(Core.lacksStateSplit(find('split-unknown')), true);
  assert.equal(Core.lacksStateSplit(find('split-known')), false);
});

test('parishes keep their word in labels and lose it in tables', () => {
  assert.equal(index.get('22019').label, 'Clark Parish');
  assert.equal(index.get('22019').detail, 'Parish');
  assert.equal(Core.countyLabel('Acadia Parish'), 'Acadia Parish');
  assert.equal(Core.shortCountyName('Acadia Parish'), 'Acadia');
  assert.equal(Core.searchPlaces(index, 'clark parish')[0].label, 'Clark Parish');
  assert.equal(Core.searchPlaces(index, 'arkadelphia')[0].detail, 'City in Clark Parish');
});

test('the scope sentence, tiles and charts name the state', () => {
  assert.equal(Core.describeScope(2, view.filters, null), 'tornadoes touched Louisiana, 1977-2026');
  assertAboutLouisiana(textOf(UI.createStatTiles));
  textOf((container) => UI.createYearChart({ container }));
  textOf(UI.createMonthChart);
  assert.equal(charts.length, 2);
  for (const { table, rows } of charts) {
    assertAboutLouisiana(table.textContent);
    assertAboutLouisiana(rows[0].lines.join(' '));
  }
});

test('the rankings and the list name the state and its parishes', () => {
  textOf((container) => UI.createRanking({ container, type: 'county', index }));
  textOf((container) => UI.createRanking({ container, type: 'city', index }));
  textOf((container) => UI.createTornadoList({ container, index }));
  const [parishes, cities, list] = tables;
  assert.equal(parishes.caption, 'Louisiana parishes ranked by tornadoes');
  assert.equal(parishes.columns[0].label, 'Parish');
  assert.match(parishes.emptyText, /any of the parishes/);
  assert.equal(cities.caption, 'Louisiana cities ranked by tornadoes');
  assert.ok(list.columns.some(({ label }) => label === 'Parishes'));
});

test('a city keeps its whole name in its ranking, even one that ends in County', () => {
  const cities = tables.find(({ caption }) => /cities/.test(caption));
  assert.equal(cities.columns[0].content({ label: 'Lynchburg, Moore County' }), 'Lynchburg, Moore County');
});

test('the selected tornado and the source notes name the state', () => {
  const panel = (id) => textOf((container) => {
    UI.createSelectedPanel({ container, index, sources: data.sources, onClose() {} }).update({ selected: find(id) });
  });
  assertAboutLouisiana(panel('split-known'));
  assert.match(panel('split-known'), /recorded for each parish/);
  assert.match(panel('split-unknown'), /gives no Louisiana split/);
  const sources = textOf((container) => UI.showSources(container, data, index));
  assertAboutLouisiana(sources);
  assert.match(sources, /count in full in the Louisiana totals/);
});

test('the last-night card names the state', () => {
  const card = (night) => textOf((container) => UI.createLastNightPanel({
    container, night, tornadoes, index, now: 0, onToggleWarned() {}, onChooseTornado() {},
  }));
  const text = card(data.lastNight);
  assertAboutLouisiana(text);
  for (const part of ['No confirmed Louisiana tornado', '2 tornado warnings touched Louisiana', 'Parishes under a tornado warning',
    'Storm reports in Louisiana', 'Johnson Parish']) assert.ok(text.includes(part), part);
  assert.match(card({ ...data.lastNight, warnings: [], confirmedTornadoes: 2 }), /2 confirmed Louisiana tornadoes.*No tornado warning touched Louisiana/);
});

test('a search without a match names the state', () => {
  const input = Object.assign(fakeDocument.createElement('input'), { value: 'zzz' });
  const list = fakeDocument.createElement('ul');
  UI.initPlaceSearch({ input, list, search: () => [], onSelectPlace() {} });
  input.listeners.get('input')();
  assert.equal(list.textContent, 'No Louisiana parish or city matches');
});
