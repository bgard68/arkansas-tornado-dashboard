// The street map on the map: nothing is asked of its server until it is switched on, its
// pictures come from the one fixed address whatever the page is made to hold, its credit is
// plain text in a link, and a picture that does not come switches it off, once.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { elementsIn } from './helpers/fake-dom.mjs';
import { openStreetPage } from './helpers/fake-tiles.mjs';
import '../../assets/js/street-map.js';
import '../../assets/js/dom.js';
import '../../assets/js/map-street.js';

const Core = globalThis.TornadoCore;
const UI = globalThis.TornadoUI;

const ADDRESS = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const CREDIT = { text: '\u00A9 OpenStreetMap contributors', href: 'https://www.openstreetmap.org/copyright' };
const OPTIONS = { maxZoom: 17, referrerPolicy: 'strict-origin' };
const HOSTILE = 'https://evil.example/{z}/{x}/{y}.png';
const SCRIPT_URL = ['javascript', 'alert(1)'].join(':');
const MARKUP = '<img src=x onerror=alert(1)>';
const ON = { on: true, failed: false };
const OFF = { on: false, failed: false };
const FAILED = { on: false, failed: true };

/** A page with the street map made and not yet switched on. `statuses` is all that onStatus heard. */
function visit() {
  const page = openStreetPage();
  const statuses = [];
  const street = UI.createStreetMap({ map: page.map, onStatus: (status) => statuses.push(status) });
  return { page, statuses, street, credits: () => page.container.children };
}
/** The same, switched on. */
function visitSwitchedOn() {
  const visited = visit();
  visited.street.show(true);
  return { ...visited, layer: visited.page.made[0], credit: visited.credits()[0] };
}

test('a picture that is let go loses its address and is given no other, so nothing is asked that the page\'s policy refuses', (t) => {
  const { layer } = visitSwitchedOn();
  const written = []; // every address a picture was given after it was made
  const picture = (z, complete) => {
    const attributes = new Map([['src', `https://tile.openstreetmap.org/${z}/1/1.png`]]);
    const el = {
      complete,
      taken: false,
      set src(value) { written.push(value); },
      setAttribute(name, value) { written.push(value); attributes.set(name, value); },
      removeAttribute: (name) => attributes.delete(name),
      hasAttribute: (name) => attributes.has(name),
      remove() { el.taken = true; },
    };
    return { coords: { z }, el };
  };
  // Leaflet's own two methods, which the layer's hand on to.
  const handedOn = [];
  globalThis.L.GridLayer = {
    prototype: {
      _removeTile(key) { handedOn.push(['removed', key, this]); return 'gone'; },
      _tileReady(...given) { handedOn.push(['ready', this, ...given]); return 'heard'; },
    },
  };
  t.after(() => { delete globalThis.L.GridLayer; });
  const fired = [];
  const tiles = { now: picture(12, false), late: picture(11, false), there: picture(11, true) };
  const self = Object.assign(Object.create(layer), { _tiles: { ...tiles }, _tileZoom: 12, _map: {}, fire: (...given) => fired.push(given) });

  // The zoom changed: a picture of the old zoom that has not come is no longer wanted.
  self._abortLoading();
  assert.deepEqual(Object.keys(self._tiles), ['now', 'there'], 'the one of this zoom stays, and so does one that has come');
  assert.deepEqual([tiles.late.el.hasAttribute('src'), tiles.late.el.taken], [false, true]);
  assert.deepEqual([tiles.now.el.hasAttribute('src'), tiles.there.el.hasAttribute('src'), tiles.now.el.taken], [true, true, false]);
  assert.deepEqual(fired, [['tileabort', { tile: tiles.late.el, coords: { z: 11 } }]]);

  // A picture leaves the map.
  assert.equal(self._removeTile('there'), 'gone');
  assert.equal(tiles.there.el.hasAttribute('src'), false);
  assert.doesNotThrow(() => self._removeTile('never there'));
  assert.deepEqual(handedOn, [['removed', 'there', self], ['removed', 'never there', self]]);

  // What a picture that was let go still says is not heard: it must not count as a failure.
  handedOn.length = 0;
  const failure = new Error('did not come');
  assert.equal(self._tileReady({ z: 11 }, failure, tiles.late.el), undefined);
  assert.equal(self._tileReady({ z: 11 }, null, tiles.there.el), undefined);
  assert.deepEqual(handedOn, []);
  assert.equal(self._tileReady({ z: 12 }, failure, tiles.now.el), 'heard', 'a wanted picture that fails is heard');
  assert.equal(self._tileReady({ z: 12 }, null, undefined), 'heard');
  assert.deepEqual(handedOn, [['ready', self, { z: 12 }, failure, tiles.now.el], ['ready', self, { z: 12 }, null, undefined]]);
  self._map = null; // the layer is off the map
  assert.equal(self._tileReady({ z: 12 }, null, tiles.now.el), undefined);

  assert.deepEqual(written, [], 'no picture was given another address, empty or not');
});

test('before the street map is switched on there is no picture layer, no credit and no word of it', () => {
  const { page, statuses, street, credits } = visit();
  assert.deepEqual(Object.keys(street), ['show']);
  street.show(false); // it is off already
  assert.deepEqual([page.made, page.onMap, credits(), statuses], [[], [], [], []]);
});

test('switching it on puts one layer on the map, with the fixed address and exactly two options', () => {
  const { page, statuses, layer } = visitSwitchedOn();
  assert.equal(page.made.length, 1);
  assert.deepEqual(page.onMap, [layer]);
  assert.equal(layer.addedTo, page.map);
  assert.equal(layer.given.length, 2, 'an address and options, nothing more');
  assert.equal(layer.address, ADDRESS);
  assert.equal(layer.address, Core.STREET_MAP.tiles);
  assert.deepEqual(layer.options, OPTIONS);
  // Unset, Leaflet keeps to one server name, writes no credit of its own as markup, asks for
  // no other picture when one fails, and puts the pictures in its lowest pane.
  for (const name of ['attribution', 'subdomains', 'crossOrigin', 'errorTileUrl', 'detectRetina', 'pane']) {
    assert.equal(name in layer.options, false, name);
  }
  assert.deepEqual(statuses, [ON]);
});

test('the credit is one link in the map, with its words as text and a fixed place to lead to', () => {
  const { page, credit, credits } = visitSwitchedOn();
  assert.equal(credits().length, 1);
  assert.deepEqual(elementsIn(page.container).map(({ tagName }) => tagName), ['div', 'a'], 'no element but the link');
  assert.deepEqual([...credit.attributes], [
    ['class', 'street-credit'], ['href', CREDIT.href], ['rel', 'noopener noreferrer'], ['target', '_blank'],
  ]);
  assert.equal(credit.children.length, 1);
  assert.deepEqual(elementsIn(credit.children[0]), [], 'the words are a text node, not an element');
  assert.equal(credit.textContent, CREDIT.text);
  assert.deepEqual([credit.style, credit.listeners.size], [{}, 0], 'styled by the stylesheet alone');
});

test('switching it off takes the layer and the credit away, and switching it on again brings the same ones back', () => {
  const { page, statuses, street, layer, credit, credits } = visitSwitchedOn();
  street.show(false);
  assert.deepEqual([page.onMap, credits(), layer.onMap], [[], [], false]);
  assert.deepEqual(statuses, [ON, OFF]);

  street.show(true);
  street.show(false);
  street.show(true);
  assert.equal(page.made.length, 1, 'the layer is made once');
  assert.deepEqual(page.onMap, [layer]);
  assert.deepEqual(credits(), [credit], 'and so is the credit');
  assert.equal(layer.listenerCount('tileerror'), 1, 'and it is listened to once');
  assert.deepEqual(statuses, [ON, OFF, ON, OFF, ON]);
});

test('asking twice for the same does nothing the second time', () => {
  const { page, statuses, street, credits } = visitSwitchedOn();
  street.show(true);
  street.show(true);
  assert.deepEqual([page.made.length, page.onMap.length, credits().length], [1, 1, 1]);
  assert.deepEqual(statuses, [ON]);
  street.show(false);
  street.show(false);
  assert.deepEqual(statuses, [ON, OFF]);
});

test('only a plain yes switches it on: any other value means off', () => {
  for (const value of ['true', 'on', 1, {}, [], [true], HOSTILE, { url: HOSTILE }, () => true, undefined, null]) {
    const { page, statuses, street, credits } = visit();
    street.show(value);
    assert.deepEqual([page.made, credits(), statuses], [[], [], []], String(value));
    street.show(true);
    street.show(value);
    assert.deepEqual([page.onMap, credits(), statuses], [[], [], [ON, OFF]], String(value));
  }
});

/** Stands in for something a visitor can fill. Every look at it is written down in `looks`. */
const watched = (name, target, looks) => new Proxy(target, {
  get(inner, key) {
    looks.push(`${name}.${String(key)}`);
    return Reflect.get(inner, key);
  },
});

test('the address stays the fixed one whatever the page address, its storage, a data file or a caller holds', (t) => {
  const looks = [];
  const planted = {
    location: watched('location', {
      search: `?tiles=${encodeURIComponent(HOSTILE)}&street=${encodeURIComponent(HOSTILE)}&url=${HOSTILE}`,
      hash: `#${HOSTILE}`, href: `${HOSTILE}?tiles=${HOSTILE}#${HOSTILE}`, protocol: 'https:',
    }, looks),
    localStorage: watched('localStorage', { length: 1, key: () => 'tiles', getItem: () => HOSTILE }, looks),
    TORNADO_ROADS: watched('TORNADO_ROADS', {
      tiles: HOSTILE, url: HOSTILE, STREET_MAP: { tiles: HOSTILE }, credit: { text: MARKUP, href: SCRIPT_URL },
    }, looks),
  };
  for (const [name, value] of Object.entries(planted)) Object.defineProperty(globalThis, name, { value, configurable: true });
  t.after(() => { for (const name of Object.keys(planted)) delete globalThis[name]; });

  const page = openStreetPage();
  const statuses = [];
  const everyOption = { ...OPTIONS, attribution: MARKUP, errorTileUrl: HOSTILE, subdomains: ['evil'], crossOrigin: true, detectRetina: true, pane: 'popupPane' };
  const given = watched('given', {
    map: page.map, onStatus: (status) => statuses.push(status),
    tiles: HOSTILE, url: HOSTILE, urlTemplate: HOSTILE, address: HOSTILE, options: everyOption, ...everyOption,
    credit: { text: MARKUP, href: SCRIPT_URL }, attributionText: MARKUP, STREET_MAP: { tiles: HOSTILE },
  }, looks);
  const street = UI.createStreetMap(given, HOSTILE, { tiles: HOSTILE, options: everyOption });
  street.show(true, HOSTILE, { tiles: HOSTILE, url: HOSTILE, options: everyOption });

  const [layer] = page.made;
  const [credit] = page.container.children;
  assert.equal(page.made.length, 1);
  assert.deepEqual(layer.given, [ADDRESS, OPTIONS]);
  assert.deepEqual([...credit.attributes], [
    ['class', 'street-credit'], ['href', CREDIT.href], ['rel', 'noopener noreferrer'], ['target', '_blank'],
  ]);
  assert.equal(credit.textContent, CREDIT.text);
  assert.deepEqual(elementsIn(page.container).map(({ tagName }) => tagName), ['div', 'a']);
  assert.deepEqual(statuses, [ON]);
  assert.deepEqual(looks, ['given.map', 'given.onStatus'], 'nothing else was so much as looked at');

  street.show(false, HOSTILE);
  street.show(true, { tiles: HOSTILE });
  assert.equal(page.made.length, 1);
  assert.deepEqual(page.onMap.map(({ address }) => address), [ADDRESS]);
});

test('a picture that does not come switches the street map off: it is said once, and nothing is asked for again', () => {
  const { page, statuses, layer, credits } = visitSwitchedOn();
  layer.fire('tileerror');
  assert.deepEqual(statuses, [ON, FAILED]);
  assert.deepEqual([page.onMap, credits(), layer.onMap], [[], [], false]);
  for (let more = 0; more < 20; more += 1) layer.fire('tileerror'); // every picture of the view fails by itself
  assert.deepEqual(statuses, [ON, FAILED], 'said once');
  assert.deepEqual([page.onMap, credits()], [[], []], 'no other try');
  assert.equal(page.made.length, 1, 'and no other layer');
});

test('after a failure the next use of the switch counts: off clears the failure, on tries again with the same layer', () => {
  const cleared = visitSwitchedOn();
  cleared.layer.fire('tileerror');
  cleared.street.show(false); // the box was left ticked, and the reader unticks it
  assert.deepEqual(cleared.statuses, [ON, FAILED, OFF]);
  cleared.street.show(false);
  assert.deepEqual(cleared.statuses, [ON, FAILED, OFF], 'cleared once');
  assert.deepEqual([cleared.page.onMap, cleared.credits()], [[], []]);

  const again = visitSwitchedOn();
  again.layer.fire('tileerror');
  again.street.show(true); // the box was unticked for the reader, who ticks it again
  assert.deepEqual(again.statuses, [ON, FAILED, ON]);
  assert.deepEqual([again.page.made, again.page.onMap, again.credits()], [[again.layer], [again.layer], [again.credit]]);
  again.layer.fire('tileerror');
  again.layer.fire('tileerror');
  assert.deepEqual(again.statuses, [ON, FAILED, ON, FAILED], 'the second failure is said once as well');
  assert.deepEqual([again.page.onMap, again.credits()], [[], []]);
});

test('a failure that is heard of after the street map was switched off says nothing', () => {
  const { page, statuses, street, layer } = visitSwitchedOn();
  street.show(false);
  layer.fire('tileerror');
  assert.deepEqual(statuses, [ON, OFF]);
  street.show(true);
  assert.deepEqual(page.onMap, [layer], 'and the switch still works');
  assert.deepEqual(statuses, [ON, OFF, ON]);
});

/** The declarations of the one rule in the stylesheet whose selector is exactly `selector`. */
function declarationsOf(css, selector) {
  const rules = [...css.replaceAll(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, found]) => found.trim() === selector);
  assert.equal(rules.length, 1, `one rule for ${selector}`);
  const [rule] = rules;
  return rule[2].split(';').map((declaration) => declaration.trim()).filter((declaration) => declaration !== '');
}

test('the stylesheet styles the credit this file makes, grays the pictures, and makes them dark in the dark theme', () => {
  const css = readFileSync(new URL('../../assets/css/street-map.css', import.meta.url), 'utf8');
  const { credit } = visitSwitchedOn();
  const look = declarationsOf(css, `.leaflet-container .${credit.attributes.get('class')}`);
  for (const declaration of ['position: absolute', 'bottom: 0', 'left: 0', 'font-size: 11px', 'white-space: nowrap']) {
    assert.ok(look.includes(declaration), declaration);
  }
  const layer = Number(/^z-index: (\d+)$/.exec(look.find((declaration) => declaration.startsWith('z-index')))?.[1]);
  assert.ok(layer > 400 && layer < 1000, 'above what the map draws, below its buttons');
  assert.deepEqual(declarationsOf(css, '.leaflet-tile-pane'), ['filter: invert(1) hue-rotate(180deg) grayscale(0.8) brightness(0.85)'], 'dark, as tokens.css starts');
  assert.deepEqual(declarationsOf(css, ':root[data-theme="light"] .leaflet-tile-pane'), ['filter: grayscale(0.8) brightness(0.95)'], 'light, as the pictures come, and a little dimmed');
  // Under that filter Leaflet's own blending leaves a hairline between two pictures.
  assert.deepEqual(declarationsOf(css, '.leaflet-container img.leaflet-tile'), ['mix-blend-mode: normal']);
  assert.match(readFileSync(new URL('../../vendor/leaflet/leaflet.css', import.meta.url), 'utf8'), /\.leaflet-container img\.leaflet-tile \{[^}]*mix-blend-mode: plus-lighter;/,
    'the rule this one answers, by the same selector');
  assert.doesNotMatch(css, /url\(|@import|:\/\//, 'the stylesheet fetches nothing');
});
