// A path's color is its rating, so it has to be seen on every kind of land, in dark and light.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(new URL('../../assets/css/tokens.css', import.meta.url), 'utf8');
const block = (start) => {
  const from = css.indexOf(start);
  assert.notEqual(from, -1, start);
  return new Map([...css.slice(from, css.indexOf('}', from)).matchAll(/(--[\w-]+): (#[0-9a-f]{6});/g)].map(([, name, color]) => [name, color]));
};
const THEMES = { dark: block(':root {'), light: block(':root[data-theme="light"] {') };

Object.assign(globalThis, {
  document: { documentElement: { dataset: {} } }, location: { search: '' }, matchMedia: () => ({ matches: false }),
});
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null } });
await import('../../assets/js/theme.js');

/** Relative luminance and contrast as WCAG 2 defines them. */
function luminance(color) {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255)
    .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
function contrast(one, other) {
  const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

for (const [theme, colors] of Object.entries(THEMES)) {
  test(`${theme}: every color the map asks for exists`, () => {
    globalThis.getComputedStyle = (element) => {
      assert.equal(element, globalThis.document.documentElement);
      return { getPropertyValue: (name) => colors.get(name) ?? '' };
    };
    const { ef, dimmed, ...plain } = globalThis.TornadoUI.readPalette();
    const asked = { ...plain, ...Object.fromEntries(Object.entries(dimmed).map(([name, color]) => [`dimmed ${name}`, color])) };
    for (const level of [-1, 0, 1, 2, 3, 4, 5]) asked[`EF ${level}`] = ef(level);
    for (const [name, color] of Object.entries(asked)) assert.match(color, /^#[0-9a-f]{6}$/, name);
    assert.equal(dimmed.land, colors.get('--map-dim-land'));
  });

  test(`${theme}: paths of every rating stand out from the land, also beside a state in focus`, () => {
    for (const land of ['--map-land', '--map-dim-land']) {
      for (const rating of ['unknown', 0, 1, 2, 3, 4, 5]) {
        const ratio = contrast(colors.get(`--ef-${rating}`), colors.get(land));
        assert.ok(ratio >= 3, `EF ${rating} on ${land} is ${ratio.toFixed(2)}`);
      }
    }
  });

  test(`${theme}: the border of the state in focus stands out from the land and from the other borders`, () => {
    const highlight = colors.get('--map-state-highlight');
    for (const land of ['--map-land', '--map-dim-land', '--map-outside']) assert.ok(contrast(highlight, colors.get(land)) >= 7, land);
    assert.ok(contrast(highlight, colors.get('--map-border')) >= 3);
  });
}
