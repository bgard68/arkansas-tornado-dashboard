// Every text of the page with all states. Names repeat between states, so each says which one,
// and the times say which state they are about.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';
import { addCrossing, fileOf, sampleFiles, share } from './helpers/all-states-sample.mjs';
import { elementsIn, fakeDocument } from './helpers/fake-dom.mjs';

globalThis.document = fakeDocument;
for (const file of ['dom', 'tornado-view', 'stat-tiles', 'charts', 'ranking', 'tornado-list', 'selected-panel',
  'last-night-panel', 'data-note', 'place-search']) {
  await import(`../../assets/js/${file}.js`);
}
const UI = globalThis.TornadoUI;

Core.showState('ALL');
const files = addCrossing(sampleFiles(), {}, { AR: { share: share(1, 1) }, LA: { share: share(2, 1) } });
for (const file of files.slice(1)) Object.assign(file, { generatedAt: '2026-12-25T11:21:00Z', lastNight: { ...file.lastNight, checkedAt: '2026-12-25T10:43:00Z' } });
const data = Core.joinStates(files);
const index = Core.buildPlaceIndex(data);
const { tornadoes, parts } = data;
const view = { tornadoes, filters: Core.defaultFilters(data.window), place: null, selected: null };
const crossing = tornadoes.find(({ id }) => id === 'crossing');

const tables = [];
UI.createSortableTable = (settings) => {
  tables.push(settings);
  return { element: fakeDocument.createElement('div'), setRows() {} };
};

function render(build) {
  const container = fakeDocument.createElement('div');
  build(container)?.update?.(view);
  return container;
}

test('a county, a parish and a city are named with their state', () => {
  assert.equal(index.get('05019').label, 'Clark County, AR');
  assert.equal(index.get('22019').label, 'Clark Parish, LA');
  assert.equal(index.get('4801870').label, 'Arkadelphia, TX');
  assert.deepEqual([index.get('22019').detail, index.get('05019').detail], ['Parish', 'County']);
  assert.equal(Core.shortCountyName('Clark Parish, LA'), 'Clark, LA');
  assert.equal(Core.shortCountyName('Clark County, AR'), 'Clark, AR');
  assert.equal(Core.joinLabels(index.labels(crossing.counties)), 'Clark County, AR; Clark Parish, LA');
});

test('the search finds a place by its name alone or with its state', () => {
  const first = (query) => Core.searchPlaces(index, query)[0]?.label;
  for (const query of ['arkadelphia tx', 'Arkadelphia, TX', 'arkadelphia texas']) assert.equal(first(query), 'Arkadelphia, TX', query);
  assert.equal(first('clark parish'), 'Clark Parish, LA');
  assert.equal(first('clark county mo'), 'Clark County, MO');
  const all = Core.searchPlaces(index, 'arkadelphia', 10).map(({ label }) => label);
  assert.equal(all.length, 7);
  assert.equal(new Set(all).size, 7);
});

test('totals, the sentence beside them and the selected tornado say seven states', () => {
  assert.equal(Core.describeScope(2, view.filters, null), 'tornadoes touched the seven states, 1977-2026');
  const tiles = render(UI.createStatTiles).textContent;
  assert.match(tiles, /in the seven states/);
  assert.match(tiles, /give no split by state/);
  assert.equal(Core.describeShare(crossing, 'inj', Core.formatNumber), '3 in the seven states, 40 on the whole track');
  const panel = render((container) => {
    UI.createSelectedPanel({ container, index, sources: data.sources, onClose() {} }).update({ selected: crossing });
  }).textContent;
  assert.match(panel, /Clark County, AR; Clark Parish, LA/);
  assert.match(panel, /2 in the seven states, 8 on the whole track/);
});

test('the rankings and the list have a heading for counties and parishes', () => {
  render((container) => UI.createRanking({ container, type: 'county', index }));
  render((container) => UI.createTornadoList({ container, index }));
  const [ranking, list] = tables;
  assert.equal(ranking.columns[0].label, 'County or parish');
  assert.equal(ranking.caption, 'Seven-state counties and parishes ranked by tornadoes');
  assert.ok(list.columns.some(({ label }) => label === 'Counties and parishes'));
});

test('last night has a time for each state, one count, and names with their state', () => {
  const night = { ...data.lastNight, confirmedTornadoes: 2 };
  const card = (shown) => render((container) => UI.createLastNightPanel({
    container, night: shown, parts, tornadoes, index, now: 0, onToggleWarned() {}, onChooseTornado() {},
  })).textContent;
  const text = card(night);
  for (const part of ['2 confirmed tornadoes in the seven states', '14 tornado warnings touched the seven states',
    'As of Dec 23, 2026, 11:45 AM CST for Arkansas; Dec 25, 2026, 4:43 AM CST for Louisiana, Mississippi, Missouri, Oklahoma, Tennessee, and Texas.',
    'Johnson Parish, LA', 'Johnson County, TX']) assert.ok(text.includes(part), part);
  assert.match(card(data.lastNight), /No confirmed tornado in the seven states/);
});

test('the header line has the oldest time and says so', () => {
  const line = Object.assign(fakeDocument.createElement('p'), { classList: { toggle() {} } });
  UI.showFreshness(line, data, Date.parse('2026-12-25T12:00:00Z'));
  assert.equal(line.textContent, 'Oldest data as of Dec 23, 2026, 11:45 AM CST');
});

test('a source is listed once, and what differs is said by state', () => {
  const list = (change) => {
    const copies = sampleFiles();
    change(copies);
    const joined = Core.joinStates(copies);
    return render((container) => UI.showSources(container, joined, Core.buildPlaceIndex(joined)));
  };
  const links = (node) => elementsIn(node).filter(({ tagName }) => tagName === 'a').map(({ attributes }) => attributes.get('href'));
  const same = list(() => {});
  assert.equal(same.textContent.split('Sample source').length, 2);
  assert.match(same.textContent, /Sample source: Sample rows [(]retrieved Dec 23, 2026[)]/);

  const named = list((copies) => copies.forEach((file, i) => { file.sources[0].coverage = `${Core.STATES[i].name} part of the rows`; }));
  assert.match(named.textContent, /Sample source: Each state's part of the rows/);

  const later = list((copies) => { fileOf(copies, 'TX').sources[0].retrieved = '2026-12-25'; });
  assert.match(later.textContent, /Oklahoma, and Tennessee: Sample rows [(]retrieved Dec 23, 2026[)]Texas: Sample rows [(]retrieved Dec 25, 2026[)]/);
  assert.equal(links(later).length, 1);

  const elsewhere = list((copies) => { fileOf(copies, 'TX').sources[0].url = 'https://example.com/tx'; });
  assert.deepEqual([links(elsewhere).length, links(elsewhere).at(-1)], [7, 'https://example.com/tx']);
});

test('a search without a match names all three kinds of place', () => {
  const input = Object.assign(fakeDocument.createElement('input'), { value: 'zzz' });
  const list = fakeDocument.createElement('ul');
  UI.initPlaceSearch({ input, list, search: () => [], onSelectPlace() {} });
  input.listeners.get('input')();
  assert.equal(list.textContent, 'No county, parish or city matches');
});
