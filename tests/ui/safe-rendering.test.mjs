// Text from the data must never become markup, and one broken panel must not take
// down the others.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Core, SCRIPT_URL, sampleData } from './helpers/load-core.mjs';
import { elementsIn, fakeDocument } from './helpers/fake-dom.mjs';

globalThis.document = fakeDocument;
await import('../../assets/js/dom.js');
await import('../../assets/js/panel-guard.js');
await import('../../assets/js/tornado-view.js');
await import('../../assets/js/selected-panel.js');
await import('../../assets/js/last-night-panel.js');
await import('../../assets/js/data-note.js');
const UI = globalThis.TornadoUI;

const HOSTILE = '<img src=x onerror=alert(1)><script>alert(2)</script>';
const ROOT = new URL('../../', import.meta.url);

function hostileData() {
  const data = sampleData();
  for (const county of data.counties) county.name = HOSTILE;
  for (const place of data.places) place.name = HOSTILE;
  data.tornadoes[0].notes = [HOSTILE];
  data.sources[0].name = HOSTILE;
  data.sources[0].coverage = HOSTILE;
  Object.assign(data.lastNight.warnings[0], { office: HOSTILE, basis: HOSTILE });
  Object.assign(data.lastNight.reports[0], { type: HOSTILE, place: HOSTILE, county: HOSTILE, remark: HOSTILE });
  return data;
}

function assertOnlyText(root) {
  const tags = elementsIn(root).map(({ tagName }) => tagName);
  assert.ok(!tags.includes('img') && !tags.includes('script'), `unexpected element in ${tags}`);
  assert.ok(root.textContent.includes(HOSTILE), 'the hostile text should still be shown as text');
}

test('hostile names and notes in the selected tornado panel stay text', () => {
  const data = hostileData();
  const container = fakeDocument.createElement('div');
  UI.createSelectedPanel({ container, index: Core.buildPlaceIndex(data), sources: data.sources, onClose() {} })
    .update({ selected: data.tornadoes[0] });
  assertOnlyText(container);
});

test('hostile text in the last-night panel stays text', () => {
  const data = hostileData();
  const container = fakeDocument.createElement('div');
  UI.createLastNightPanel({
    container,
    night: data.lastNight,
    tornadoes: data.tornadoes,
    index: Core.buildPlaceIndex(data),
    now: 0,
    onToggleWarned() {},
    onChooseTornado() {},
  });
  assertOnlyText(container);
});

test('hostile source text stays text, and an unsafe link is dropped', () => {
  const data = hostileData();
  data.sources[0].url = SCRIPT_URL;
  const sources = fakeDocument.createElement('ul');
  UI.showSources(sources, data, Core.buildPlaceIndex(data));
  assertOnlyText(sources);
  assert.ok(!elementsIn(sources).some(({ tagName }) => tagName === 'a'));
});

test('attributes that could run code are refused', () => {
  for (const name of ['onclick', 'ONERROR', 'style', 'srcdoc']) {
    assert.throws(() => UI.el('div', { [name]: 'x' }), /Attribute not allowed/);
  }
});

test('page code contains no way to turn a string into markup or code', async () => {
  const folder = new URL('assets/js/', ROOT);
  // Leaflet writes a popup's or tooltip's string as markup (CVE-2025-69993). The page opens
  // no popups, and map-tips.test.mjs checks that every tooltip is a node.
  const banned = /bindPopup|openPopup|setContent|setTooltipContent|innerHTML|outerHTML|insertAdjacentHTML|setHTMLUnsafe|document\.write|\beval\(|new Function|srcdoc=/;
  for (const file of await readdir(folder)) {
    assert.doesNotMatch(await readFile(new URL(file, folder), 'utf8'), banned, file);
  }
});

test('the page has a strict content policy and no inline script or style', async () => {
  const html = await readFile(new URL('index.html', ROOT), 'utf8');
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(policy, /default-src 'none'/);
  // One outside address, for the street map's pictures only. Any other change to the policy fails here.
  assert.equal(policy, "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https://tile.openstreetmap.org; base-uri 'none'; form-action 'none'");
  assert.doesNotMatch(policy, /unsafe|\*|http:|data:|blob:/);
  assert.equal(policy.match(/https:/g).length, 1, 'one outside address and no more');
  assert.doesNotMatch(html, /<style|\sstyle=|\son[a-z]+=/i);
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)/i);
  for (const [, address] of html.matchAll(/(?:src|<link[^>]*href)="([^"]+)"/g)) {
    assert.doesNotMatch(address, /^(?:[a-z]+:|\/)/i, `${address} must be relative`);
  }
  for (const [link] of html.matchAll(/<a [^>]*href="https[^>]*>/g)) assert.match(link, /rel="noopener noreferrer"/);
});

test('a panel that fails shows an error, logs it, and leaves later panels alone', (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const broken = fakeDocument.createElement('div');
  const updates = [];
  const withBroken = UI.guardPanel('The map', broken, () => ({ update() { throw new Error('boom'); } }));
  const withWorking = UI.guardPanel('The totals', fakeDocument.createElement('div'), () => ({ update: () => updates.push(1) }));
  for (const withPanel of [withBroken, withWorking, withBroken]) withPanel((panel) => panel.update());
  assert.deepEqual(updates, [1]);
  assert.match(broken.textContent, /The map could not be shown/);
  assert.equal(log.mock.callCount(), 1);
  assert.equal(log.mock.calls[0].arguments[1].message, 'boom');
});

test('a part can name what the page must undo when it fails: told once, after the error shows, and never on success', (t) => {
  t.mock.method(console, 'error', () => {});
  const container = fakeDocument.createElement('div');
  const told = [];
  const part = { go(fails) { if (fails) throw new Error('boom'); } };
  const withPart = UI.guardPanel('The roads', container, () => part, () => told.push(container.textContent));
  withPart((made) => made.go(false));
  assert.deepEqual(told, []);
  withPart((made) => made.go(true));
  withPart((made) => made.go(true)); // after a failure nothing runs, so nothing fails again
  assert.deepEqual(told, ['The roads could not be shown. The rest of the page still works.']);
  const unbuilt = [];
  UI.guardPanel('The roads', fakeDocument.createElement('div'), () => { throw new Error('boom'); }, () => unbuilt.push(1));
  assert.deepEqual(unbuilt, [1], 'a part that cannot be built says so too');
});

test('a part that cannot be built shows the error too, even if it was hidden', (t) => {
  t.mock.method(console, 'error', () => {});
  const container = fakeDocument.createElement('div');
  container.hidden = true;
  UI.guardPanel('The chosen place', container, () => { throw new Error('boom'); })(() => assert.fail('no part to update'));
  assert.equal(container.hidden, false);
  assert.match(container.textContent, /could not be shown/);
});

test('a state-line tornado without an Arkansas split is named with its figures', () => {
  const data = sampleData();
  const container = fakeDocument.createElement('div');
  UI.showSources(container, data, Core.buildPlaceIndex(data));
  assert.match(container.textContent, /Clark County, Apr 25, 2011: 10 injuries and 1 death on the whole track, with no Arkansas-only split/);
});
