// The wiring: every panel gets the same view, and it changes only the way it should.
// The panels are stand-ins that remember what they were given.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { idsOf } from './helpers/load-core.mjs';
import { fakeDocument } from './helpers/fake-dom.mjs';

const elements = new Map();
function getElementById(id) {
  if (!elements.has(id)) {
    elements.set(id, fakeDocument.createElement('div'));
  }
  return elements.get(id);
}
globalThis.document = { ...fakeDocument, getElementById };
globalThis.location = { search: '' };
globalThis.matchMedia = () => ({ matches: false });
await import('../../assets/js/dom.js');
await import('../../assets/js/panel-guard.js');
await import('../../assets/js/tornado-view.js');
await import('../../assets/js/state-data.js');
await import('../../assets/js/roads-control.js');
await import('../../assets/js/scoped-panels.js');
const UI = globalThis.TornadoUI;

const options = {}; // what each panel was created with
const views = {}; // the last view each panel was shown
let wholeStateShown = 0;
for (const name of ['Legend', 'Map', 'Filters', 'PlaceChip', 'StatTiles', 'EmptyNotice', 'Ranking', 'YearChart',
  'MonthChart', 'TornadoList', 'SelectedPanel', 'LastNightPanel', 'RailOrder']) {
  UI[`create${name}`] = (given) => {
    options[name] = given;
    return { update(view) { views[name] = view; }, setTier() {}, showWholeState() { wholeStateShown += 1; }, zoomToTornado() {} };
  };
}
Object.assign(UI, { initTabs: () => () => {}, initPlaceSearch() {}, initTheme() {}, showFreshness() {}, showSources() {}, showStateWords() {}, initStatePicker() {} });
await import('../../assets/js/app.js');

const { tornadoes } = globalThis.TORNADO_DATA;
const everyPanelShows = (check) => Object.entries(views).forEach(([name, view]) => assert.ok(check(view), name));

test('the page opens with every tornado, nothing chosen, and warned areas off', () => {
  assert.equal(Object.keys(views).length, 13);
  everyPanelShows((view) => view.tornadoes.length === tornadoes.length && view.selected === null && view.showWarned === false);
});

test('warned areas appear only after their button is used, and go away again', () => {
  options.LastNightPanel.onToggleWarned();
  assert.equal(views.Map.showWarned, true);
  assert.equal(views.Legend.showWarned, true);
  assert.equal(views.Map.tornadoes.length, tornadoes.length);
  options.LastNightPanel.onToggleWarned();
  assert.equal(views.Map.showWarned, false);
});

test('a filter reaches every panel, and a chosen tornado it removes is let go', () => {
  options.Map.onChooseTornado(tornadoes.find(({ id }) => id === 'two-counties'));
  assert.equal(views.SelectedPanel.selected.id, 'two-counties');
  options.Filters.onChange({ minEf: 4 });
  everyPanelShows((view) => idsOf(view.tornadoes).join() === 'clark-ef4,split-known' && view.selected === null);
  options.Filters.onReset();
  everyPanelShows((view) => view.tornadoes.length === tornadoes.length);
});

test('a confirmed tornado hidden by the filters is shown by clearing them', () => {
  options.Filters.onChange({ minEf: 4 });
  options.LastNightPanel.onChooseTornado(tornadoes.find(({ id }) => id === 'two-counties'));
  assert.equal(views.SelectedPanel.selected.id, 'two-counties');
  assert.equal(views.Map.tornadoes.length, tornadoes.length);
});

test('a button that disappears hands keyboard focus to something that stays', () => {
  const focusAfter = (action, resetIsVisible) => {
    getElementById('reset').offsetParent = resetIsVisible ? {} : null;
    fakeDocument.activeElement = null;
    action();
    return [...elements].find(([, element]) => element === fakeDocument.activeElement)?.[0];
  };
  for (const action of [options.PlaceChip.onClear, options.Filters.onReset, options.EmptyNotice.onReset]) {
    assert.equal(focusAfter(action, true), 'reset');
    assert.equal(focusAfter(action, false), 'stats');
  }
  assert.equal(focusAfter(options.SelectedPanel.onClose, true), 'tab-selected');
});

test('reset brings the map back to the whole state', () => {
  wholeStateShown = 0;
  options.Filters.onReset();
  assert.equal(wholeStateShown, 1);
});
