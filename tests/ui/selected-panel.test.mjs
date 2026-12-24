// What the reader is told about one tornado, above all when the record is uncertain.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, sampleData } from './helpers/load-core.mjs';
import { elementsIn, fakeDocument } from './helpers/fake-dom.mjs';

globalThis.document = fakeDocument;
await import('../../assets/js/dom.js');
await import('../../assets/js/tornado-view.js');
await import('../../assets/js/selected-panel.js');
const UI = globalThis.TornadoUI;

const data = sampleData();
data.sources.push({ ...data.sources[0], id: 'ncei' }, { ...data.sources[0], id: 'dat' });
const container = fakeDocument.createElement('div');
const panel = UI.createSelectedPanel({ container, index: Core.buildPlaceIndex(data), sources: data.sources, onClose() {} });

function show(id, changes = {}) {
  panel.update({ selected: id === null ? null : { ...data.tornadoes.find((row) => row.id === id), ...changes } });
  return container.textContent;
}

test('nothing chosen explains what to do', () => {
  assert.equal(show(null), 'Choose a path on the map or a row in the list.');
});

test('an unreliable location is said outright and cities read Not determined', () => {
  const text = show('johnson-unknown', { locationConflict: true });
  assert.match(text, /The mapped location is unreliable/);
  assert.match(text, /Cities listedNot determined/);
  assert.match(text, /Made-up note about this record[.]/);
  assert.ok(elementsIn(container).some(({ attributes }) => attributes.get('class')?.includes('uncertain')));
});

test('a reliable record without cities reads None, with no record notes', () => {
  const text = show('split-known');
  assert.match(text, /Cities listedNone/);
  assert.doesNotMatch(text, /About this record|unreliable/);
});

test('each kind of line is explained', () => {
  assert.match(show('two-counties'), /Surveyed damage line/);
  assert.match(show('clark-ef4'), /Straight line between recorded points/);
  assert.match(show('split-known'), /Straight lines between the points recorded for each county/);
  assert.match(show('pulaski-dot'), /Only one location recorded/);
});

test('old ratings read F, preliminary records say so, and both state-line parts are shown', () => {
  assert.match(show('clark-ef4'), /F4 tornado/);
  assert.doesNotMatch(show('clark-ef4'), /EF4/);
  assert.match(show('two-counties'), /Preliminary/);
  assert.match(show('split-known'), /Deaths22 in Arkansas, 8 on the whole track/);
  assert.match(show('johnson-unknown'), /WidthNot recorded/);
});

test('a state-line tornado without an Arkansas split says so exactly once', () => {
  const text = show('split-unknown');
  assert.equal(text.split('The source gives no Arkansas split.').length, 2);
  assert.match(text, /All figures are for the whole track[.]/);
  assert.doesNotMatch(show('split-known'), /no Arkansas split/);
  assert.doesNotMatch(show('clark-ef4'), /no Arkansas split/);
});

test('cities are never said to be crossed, because some are listed from an official account', () => {
  const text = show('clark-ef4', { notes: ['Listed although the drawn line misses it.'] });
  assert.match(text, /Cities listedArkadelphia/);
  assert.match(text, /although the drawn line misses it/);
  assert.doesNotMatch(text, /cross/i);
});

test('a state-line tornado shows the split only for the figure that differs', () => {
  const { ar } = data.tornadoes.find(({ id }) => id === 'split-known');
  const casualties = (whole, arkansas) => {
    show('split-known', { ...whole, ar: { ...ar, ...arkansas } });
    return elementsIn(container).filter(({ attributes }) => attributes.get('class') === 'casualty').map(({ textContent }) => textContent);
  };
  assert.deepEqual(casualties({ fat: 0, inj: 1 }, { fat: 0, inj: 0 }), ['Deaths0', 'Injuries00 in Arkansas, 1 on the whole track']);
  assert.deepEqual(casualties({ fat: 3, inj: 5 }, { fat: 1, inj: 5 }), ['Deaths11 in Arkansas, 3 on the whole track', 'Injuries5']);
  assert.deepEqual(casualties({ fat: 2, inj: 9 }, { fat: 2, inj: 9 }), ['Deaths2', 'Injuries9']);
});
