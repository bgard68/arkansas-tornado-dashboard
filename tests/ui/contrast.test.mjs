// A path's color is its rating, so it has to be seen on every kind of land.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(new URL('../../assets/css/tokens.css', import.meta.url), 'utf8');
const block = (start) => {
  const from = css.indexOf(start);
  assert.notEqual(from, -1, start);
  return new Map([...css.slice(from, css.indexOf('}', from)).matchAll(/(--[\w-]+): (#[0-9a-f]{6});/g)].map(([, name, color]) => [name, color]));
};
const RULES = { dark: ':root {', light: ':root[data-theme="light"] {' };
const DARK = block(RULES.dark);
// The light theme sets its own colors over those of the dark one.
const LIGHT = new Map([...DARK, ...block(RULES.light)]);
const THEMES = { dark: DARK, light: LIGHT };
// Each theme has the gray chosen for it in a design review.
const ROAD_GRAY = { dark: '#616161', light: '#858585' };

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
    assert.equal(road, ROAD_GRAY[theme], 'the gray chosen in the design review');
    // Seen: the gray before this one reached 2.25 on plain land and could not be made out as
    // lines one pixel wide. The floor lies above that.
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
    // The designer measured 2.01 for these colors; no less than 1.7 will do.
    const unknown = contrast(colors.get('--ef-unknown'), road);
    assert.ok(unknown >= 1.7, `unknown rating against a road is ${unknown.toFixed(2)}`);
    for (const rating of [0, 1, 2, 3, 4, 5]) {
      const color = colors.get(`--ef-${rating}`);
      assert.ok(spread(color) >= 60, `EF${rating} has a color of its own (${spread(color)})`);
    }
    globalThis.getComputedStyle = () => ({ getPropertyValue: (name) => colors.get(name) ?? '' });
    assert.equal(globalThis.TornadoUI.readPalette().road, road, 'the map draws roads in this color');
  });

  test(`${theme}: an interstate is seen on the land, weaker there than a path of any rating, and never in the color of one`, () => {
    const interstate = colors.get('--map-interstate');
    for (const land of ['--map-land', '--map-dim-land', '--map-city']) {
      const onLand = (color) => contrast(color, colors.get(land));
      assert.ok(onLand(interstate) >= 2.3, `interstate on ${land} is ${onLand(interstate).toFixed(2)}`);
      for (const rating of ['unknown', 0, 1, 2, 3, 4, 5]) assert.ok(onLand(interstate) < onLand(colors.get(`--ef-${rating}`)), `EF ${rating} on ${land}`);
    }
    // Paths are orange on the dark map, so its interstates are as gray as the other roads. On the
    // light one interstates are orange and paths purple: more blue than green, where orange has less.
    if (theme === 'dark') assert.equal(interstate, colors.get('--map-road'));
    else {
      const blueOverGreen = (color) => parseInt(color.slice(5, 7), 16) - parseInt(color.slice(3, 5), 16);
      assert.ok(blueOverGreen(interstate) < 0);
      for (const rating of [0, 1, 2, 3, 4, 5]) assert.ok(blueOverGreen(colors.get(`--ef-${rating}`)) >= 50, `EF${rating}`);
    }
    globalThis.getComputedStyle = () => ({ getPropertyValue: (name) => colors.get(name) ?? '' });
    assert.equal(globalThis.TornadoUI.readPalette().interstate, interstate, 'the map draws interstates in this color');
  });

  test(`${theme}: words read on every surface of the page, and the names of states on the map`, () => {
    for (const surface of ['--page', '--surface', '--raised']) {
      for (const ink of ['--ink', '--ink-2', '--accent', '--error']) {
        const seen = contrast(colors.get(ink), colors.get(surface));
        assert.ok(seen >= 4.5, `${ink} on ${surface} is ${seen.toFixed(2)}`);
      }
    }
    for (const ground of ['--map-outside', '--map-name-halo']) {
      const seen = contrast(colors.get('--map-state-name'), colors.get(ground));
      assert.ok(seen >= 4.5, `the name of a state on ${ground} is ${seen.toFixed(2)}`);
    }
  });

  test(`${theme}: a route number is read on its sign, and the sign is seen on every kind of land`, () => {
    const mapCss = readFileSync(new URL('../../assets/css/map.css', import.meta.url), 'utf8');
    /** The declarations of the rule for exactly these selectors, one to a line as in the file. */
    const rule = (...selectors) => {
      const start = `\n${selectors.join(',\n')} {\n`;
      const from = mapCss.indexOf(start);
      assert.notEqual(from, -1, selectors.join(', '));
      return mapCss.slice(from + start.length - 1, mapCss.indexOf('}', from));
    };
    const set = Object.fromEntries(['white', 'ink', 'interstate', 'interstate-band'].map((name) => [name, colors.get(`--sign-${name}`)]));
    assert.deepEqual(set, { white: '#ffffff', ink: '#111111', interstate: '#1f4e9c', 'interstate-band': '#c4202f' });
    // On the dark map a sign is dimmed, so that the paths stay the brightest marks.
    const brightnessIn = (start) => {
      const from = css.indexOf(start);
      return [...css.slice(from, css.indexOf('}', from)).matchAll(/--sign-brightness: ([\d.]+);/g)].map(([, value]) => value);
    };
    const signBrightness = brightnessIn(RULES[theme]);
    assert.deepEqual(signBrightness, [{ dark: '0.82', light: '1' }[theme]]);
    assert.match(rule('.route-sign'), /\n {2}filter: brightness\(var\(--sign-brightness\)\);\n/);
    /** A color as the browser paints it under that filter: each part of it times the brightness. */
    const brightness = Number(signBrightness[0]);
    const dimmed = (color) => `#${[1, 3, 5].map((at) => Math.round(parseInt(color.slice(at, at + 2), 16) * brightness).toString(16).padStart(2, '0')).join('')}`;
    const sign = Object.fromEntries(Object.entries(set).map(([name, color]) => [name, dimmed(color)]));
    if (theme === 'dark') {
      assert.equal(sign.white, '#d1d1d1');
      assert.ok(luminance(sign.white) <= 0.65, 'a white sign is no brighter than a light gray');
    }

    // What the number is read against, kind by kind, as map.css paints it.
    assert.match(rule('.route-sign span'), /\n {2}color: var\(--sign-ink\);\n/);
    assert.match(rule('.route-sign.interstate span::before', '.route-sign.us span::before'), /\n {2}background: var\(--sign-white\);\n/);
    assert.match(rule('.route-sign.state span'), /\n {2}background: var\(--sign-white\);\n/);
    assert.match(rule('.route-sign.interstate span'), /\n {2}color: var\(--sign-white\);\n/);
    assert.match(rule('.route-sign.interstate span::before'),
      /\n {2}background: linear-gradient\(var\(--sign-interstate-band\) 0 5px, var\(--sign-white\) 5px 6px, var\(--sign-interstate\) 6px\);\n/);
    const read = (number, ground) => contrast(sign[number], sign[ground]);
    assert.ok(read('ink', 'white') >= 4.5, `black on a white sign is ${read('ink', 'white').toFixed(2)}`);
    assert.ok(read('white', 'interstate') >= 4.5, `white on the blue of an interstate is ${read('white', 'interstate').toFixed(2)}`);
    // The number stands below the red band. Should a digit reach it, it is still read there.
    assert.ok(read('white', 'interstate-band') >= 4.5, `white on the red band is ${read('white', 'interstate-band').toFixed(2)}`);

    // Seen on the land: where the sign itself is close to the land in brightness, its outline is not.
    assert.match(rule('.route-sign.interstate span', '.route-sign.us span'), /\n {2}background: var\(--sign-ink\);\n/, 'the outline of a white shield');
    assert.match(rule('.route-sign.state span'), /\n {2}border: 1px solid var\(--sign-ink\);\n/, 'the outline of an oval');
    assert.match(rule('.route-sign.interstate span'), /\n {2}background: var\(--sign-white\);\n/, 'the outline of an interstate shield');
    for (const land of ['--map-land', '--map-dim-land', '--map-city', '--map-outside']) {
      for (const [name, body, outline] of [['a white sign', 'white', 'ink'], ['an interstate sign', 'interstate', 'white']]) {
        const seen = Math.max(contrast(sign[body], colors.get(land)), contrast(sign[outline], colors.get(land)));
        assert.ok(seen >= 3, `${name} on ${land} is ${seen.toFixed(2)}`);
      }
    }
  });

  test(`${theme}: the border of the state in focus stands out from the land and from the other borders`, () => {
    const highlight = colors.get('--map-state-highlight');
    for (const land of ['--map-land', '--map-dim-land', '--map-outside']) assert.ok(contrast(highlight, colors.get(land)) >= 7, land);
    assert.ok(contrast(highlight, colors.get('--map-border')) >= 3);
  });

  test(`${theme}: a browser's automatic dark mode may not repaint the page`, () => {
    const from = css.indexOf(RULES[theme]);
    const schemes = [...css.slice(from, css.indexOf('}', from)).matchAll(/\n {2}color-scheme: ([^;]+);/g)].map(([, scheme]) => scheme);
    assert.deepEqual(schemes, [`only ${theme}`], 'without "only", Chrome turned the names white on a white map');
  });

  test(`${theme}: a place name has a soft halo and no outline, and reads on that halo`, () => {
    const names = readFileSync(new URL('../../assets/css/map.css', import.meta.url), 'utf8');
    const start = '\n.map-label span {\n';
    const from = names.indexOf(start);
    assert.notEqual(from, -1, 'the rule for a name');
    const look = names.slice(from, names.indexOf('}', from));
    assert.doesNotMatch(look, /text-stroke|paint-order/, 'an outline fills the gaps in small letters and smears the name');
    const halo = [...look.matchAll(/\n {4}(-?\d+(?:px)?) (-?\d+(?:px)?) (\d+px) var\((--[\w-]+)\)[,;]/g)];
    assert.equal(halo.length, 6, 'six layers, from tight to wide');
    assert.deepEqual([...new Set(halo.map(([, , , , color]) => color))], ['--map-name-halo'], 'every layer in the one halo color');
    assert.ok(halo.every(([, , , blur]) => parseInt(blur, 10) <= 6), 'a halo, not a glow that hides the paths around the name');
    for (const ink of ['--ink', '--ink-2', '--accent']) {
      const seen = contrast(colors.get(ink), colors.get('--map-name-halo'));
      assert.ok(seen >= 4.5, `${ink} on the halo is ${seen.toFixed(2)}`);
    }
  });
}

test('light: no large area is near white, so the page does not glare', () => {
  for (const area of ['--page', '--surface', '--raised', '--map-outside', '--map-land', '--map-dim-land', '--map-city']) {
    const seen = luminance(LIGHT.get(area));
    assert.ok(seen <= 0.85, `${area} is ${seen.toFixed(2)} of white`);
  }
});

test('the light theme sets every color of the page again: none is left over from the dark one', () => {
  const signs = /^--sign-/; // a road sign has the same colors by day and by night
  const own = block(RULES.light);
  assert.deepEqual([...DARK.keys()].filter((name) => !signs.test(name) && !own.has(name)), []);
  assert.deepEqual([...own.keys()].filter((name) => !DARK.has(name)), []);
});
