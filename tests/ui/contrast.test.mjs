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

  test(`${theme}: a road is a gray with no color in it, seen on the land but weaker there than a path of any rating`, () => {
    const road = colors.get('--map-road');
    const channels = (color) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
    const spread = (color) => Math.max(...channels(color)) - Math.min(...channels(color));
    assert.equal(spread(road), 0, 'red, green and blue are equal');
    assert.equal(road, { dark: '#616161', light: '#a0a0a0' }[theme], 'the gray chosen in the design review');
    // Seen: the grays before these reached 2.25 (dark) and 2.13 (light) on plain land and could
    // not be made out as lines one pixel wide. These reach 2.39 at least. The floor lies between.
    const SEEN = 2.3;
    for (const land of ['--map-land', '--map-dim-land', '--map-city']) {
      const onLand = (name) => contrast(colors.get(name), colors.get(land));
      const ratio = onLand('--map-road');
      assert.ok(ratio >= SEEN, `road on ${land} is ${ratio.toFixed(2)}`);
      for (const rating of ['unknown', 0, 1, 2, 3, 4, 5]) {
        assert.ok(ratio < onLand(`--ef-${rating}`), `road (${ratio.toFixed(2)}) against EF ${rating} (${onLand(`--ef-${rating}`).toFixed(2)}) on ${land}`);
      }
    }
    // A path of unknown rating is gray as well, so it has to stand out from a road it crosses.
    // The designer measured 2.01 (dark) and 1.73 (light) for these colors; no less than 1.7 will do.
    const unknown = contrast(colors.get('--ef-unknown'), road);
    assert.ok(unknown >= 1.7, `unknown rating against a road is ${unknown.toFixed(2)}`);
    for (const rating of [0, 1, 2, 3, 4, 5]) {
      const color = colors.get(`--ef-${rating}`);
      assert.ok(spread(color) >= 60, `EF${rating} has a color of its own (${spread(color)})`);
    }
    globalThis.getComputedStyle = () => ({ getPropertyValue: (name) => colors.get(name) ?? '' });
    assert.equal(globalThis.TornadoUI.readPalette().road, road, 'the map draws roads in this color');
  });

  test(`${theme}: the border of the state in focus stands out from the land and from the other borders`, () => {
    const highlight = colors.get('--map-state-highlight');
    for (const land of ['--map-land', '--map-dim-land', '--map-outside']) assert.ok(contrast(highlight, colors.get(land)) >= 7, land);
    assert.ok(contrast(highlight, colors.get('--map-border')) >= 3);
  });
}
