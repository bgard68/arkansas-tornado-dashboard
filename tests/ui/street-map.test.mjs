// Where the street map's pictures come from: one fixed address, which nothing can change, and
// no other address anywhere in the page's scripts.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import '../../assets/js/street-map.js';

const Core = globalThis.TornadoCore;
const SCRIPTS = new URL('../../assets/js/', import.meta.url);

const EXPECTED = {
  tiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  maxZoom: 17,
  referrerPolicy: 'strict-origin',
  credit: { text: '\u00A9 OpenStreetMap contributors', href: 'https://www.openstreetmap.org/copyright' },
};
const HOSTILE = 'https://evil.example/{z}/{x}/{y}.png';
const SCRIPT_URL = ['javascript', 'alert(1)'].join(':');
const MARKUP = '<img src=x onerror=alert(1)>';

test('the address, the closest zoom, what the server is told and the credit are exactly these', () => {
  assert.deepEqual(Core.STREET_MAP, EXPECTED);
  assert.equal(Core.STREET_MAP.credit.text.codePointAt(0), 0xA9, 'the copyright sign');
  assert.deepEqual(Core.STREET_MAP.tiles.match(/\{[^}]*\}/g), ['{z}', '{x}', '{y}'], 'no {s}: one server name, not several');
});

test('the list cannot be changed, and no other can be put in its place', () => {
  const { STREET_MAP } = Core;
  assert.ok(Object.isFrozen(STREET_MAP));
  assert.ok(Object.isFrozen(STREET_MAP.credit));
  const attempts = [
    () => { STREET_MAP.tiles = HOSTILE; },
    () => { STREET_MAP.maxZoom = 99; },
    () => { STREET_MAP.referrerPolicy = 'unsafe-url'; },
    () => { STREET_MAP.errorTileUrl = HOSTILE; },
    () => { delete STREET_MAP.tiles; },
    () => { Object.defineProperty(STREET_MAP, 'tiles', { value: HOSTILE }); },
    () => { Object.setPrototypeOf(STREET_MAP, { errorTileUrl: HOSTILE }); },
    () => { STREET_MAP.credit = { text: MARKUP, href: SCRIPT_URL }; },
    () => { STREET_MAP.credit.href = SCRIPT_URL; },
    () => { STREET_MAP.credit.text = MARKUP; },
    () => { STREET_MAP.credit.title = MARKUP; },
    () => { delete STREET_MAP.credit.href; },
    () => { Core.STREET_MAP = { ...EXPECTED, tiles: HOSTILE }; },
    () => { Object.assign(Core, { STREET_MAP: { ...EXPECTED, tiles: HOSTILE } }); },
    () => { delete Core.STREET_MAP; },
    () => { Object.defineProperty(Core, 'STREET_MAP', { value: { ...EXPECTED, tiles: HOSTILE } }); },
  ];
  for (const attempt of attempts) assert.throws(attempt, TypeError, String(attempt));
  assert.equal(Core.STREET_MAP, STREET_MAP);
  assert.deepEqual(Core.STREET_MAP, EXPECTED);
});

test('the street map is for pages that came over the web, not for one opened from a folder', () => {
  const protocol = (name) => `${name}:`; // 'https:', as location.protocol gives it
  for (const name of ['https', 'http']) assert.equal(Core.streetMapAvailable(protocol(name)), true, name);
  const others = [
    ...['file', 'javascript', 'data', 'blob', 'about', 'ftp', 'ws', 'wss', 'chrome-extension', 'HTTPS', 'Http', 'https:', ' https', 'xhttps'].map(protocol),
    '', null, undefined, 'https', 'http', 'https://', `${protocol('https')}//evil.example/`, `${protocol('file')}${protocol('https')}`,
    true, 1, [protocol('https')], { toString: () => protocol('https') }, HOSTILE, SCRIPT_URL,
  ];
  for (const value of others) assert.equal(Core.streetMapAvailable(value), false, String(value));
});

test('the file is plain logic: it loads where there is no page and no map library, and leaves nothing else behind', () => {
  const context = createContext({});
  runInContext(readFileSync(new URL('street-map.js', SCRIPTS), 'utf8'), context);
  assert.deepEqual(Object.keys(context), ['TornadoCore']);
  assert.deepEqual(Object.keys(context.TornadoCore).sort(), ['STREET_MAP', 'streetMapAvailable']);
  assert.equal(JSON.stringify(context.TornadoCore.STREET_MAP), JSON.stringify(EXPECTED));
});

/** Every web address written in the page's scripts, comments included, as "file address". */
function addressesInScripts() {
  const names = readdirSync(SCRIPTS, { recursive: true }).map((name) => name.replaceAll('\\', '/')).filter((name) => name.endsWith('.js'));
  return names.sort().flatMap((name) => {
    const text = readFileSync(new URL(name, SCRIPTS), 'utf8');
    return [...text.matchAll(/https?:\/\/[^\s'"`]*/gi)].map(([address]) => `${name} ${address}`);
  });
}

test('the scripts of the page name no web address but these: of them, only the pictures are ever asked for', () => {
  assert.deepEqual(addressesInScripts(), [
    'dom.js http://www.w3.org/2000/svg', // the name of the SVG language, which is never fetched
    'states.js https://localhost/', // a stand-in for parsing the page's address, never fetched
    'states.js https://localhost/',
    `street-map.js ${EXPECTED.tiles}`,
    `street-map.js ${EXPECTED.credit.href}`,
  ]);
});
