// Which route signs are shown on the map: the first in the list that fits wins its place, names
// and the selected path come before any sign, a road is not a row of signs, and nothing but the
// order of the list ranks one road before another.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const VIEW = { left: 0, right: 1000, top: 0, bottom: 800 };
const [WIDE, HIGH] = [38, 22]; // a sign such as the shield of I-530
const [ROOM_WIDE, ROOM_HIGH] = [44, 28]; // with the air around it
/** A sign as the map hands it over: the name of its route, its kind of road, its size and its point. */
const at = (text, x, y, { classId = 1, width = WIDE, height = HIGH } = {}) => ({ classId, text, width, height, point: { x, y } });
const choose = (candidates, rest = {}) => Core.chooseRouteNumbers({ candidates, view: VIEW, taken: [], path: [], clearance: 0, ...rest });
const texts = (chosen) => chosen.map(({ text }) => text);

test('the size of a sign is the one map.css gives it: a shield or an oval around the number, and a little air', () => {
  const css = read('assets/css/map.css');
  /** The declarations of the rule that starts with this selector, as a Map. */
  const rule = (selector) => {
    const from = css.indexOf(`\n${selector} {\n`);
    assert.notEqual(from, -1, selector);
    const body = css.slice(css.indexOf('{', from) + 1, css.indexOf('}', from));
    return new Map([...body.matchAll(/\n {2}([\w-]+): ([^;]+);/g)].map(([, name, value]) => [name, value]));
  };
  const sign = rule('.route-sign span');
  const state = rule('.route-sign.state span');
  assert.deepEqual(['min-width', 'height', 'padding', 'box-sizing', 'transform'].map((name) => sign.get(name)),
    ['22px', '22px', '0 5px', 'border-box', 'translate(-50%, -50%)'], 'a shield: the outline lies inside its size, and it is centered on its point');
  assert.deepEqual(['min-width', 'height', 'padding', 'border'].map((name) => state.get(name)),
    ['28px', '20px', '0 6px', '1px solid var(--sign-ink)'], 'an oval, with its border inside its size');
  for (const kind of [1, 2]) {
    assert.deepEqual(Core.routeSignSize(kind, 4), { width: 22, height: 22 }, 'one digit: the least width');
    assert.deepEqual(Core.routeSignSize(kind, 12), { width: 22, height: 22 });
    assert.deepEqual(Core.routeSignSize(kind, 12.5), { width: 22.5, height: 22 });
    assert.deepEqual(Core.routeSignSize(kind, 26), { width: 36, height: 22 }, 'four digits: the number and 5 pixels on each side');
  }
  assert.deepEqual(Core.routeSignSize(3, 4), { width: 28, height: 20 });
  assert.deepEqual(Core.routeSignSize(3, 14), { width: 28, height: 20 });
  assert.deepEqual(Core.routeSignSize(3, 26), { width: 40, height: 20 }, 'the number, 6 pixels and the border on each side');
  assert.throws(() => Core.routeSignSize(4, 10), TypeError, 'the other main roads have no sign');
  // The room it takes is worked out as for a name: centered on its point, with 3 pixels of air.
  assert.deepEqual(Core.roomAround({ width: 38, height: 22 }, { x: 100, y: 50 }), { left: 78, right: 122, top: 36, bottom: 64 });
  assert.deepEqual(Core.roomAround({ width: 28, height: 20 }, { x: 0, y: 0 }), { left: -17, right: 17, top: -13, bottom: 13 });
  assert.equal(Core.routeSignBox, undefined, 'one way to work out the room, not two');
  for (const file of ['route-numbers', 'map-labels']) {
    assert.doesNotMatch(read(`assets/js/${file}.js`), /const (GAP|grow|steady)\b/, `${file}.js has no copy of what geo.js and road-look.js hold`);
  }
  // The map measures the number in the font that map.css writes it in.
  const font = `${sign.get('font-weight')} ${sign.get('font-size')} system-ui, sans-serif`;
  assert.equal(font, '700 11px system-ui, sans-serif');
  assert.ok(read('assets/js/map-route-numbers.js').includes(`const FONT = '${font}';`));
});

test('the numbers of a kind of road show with its lines, but those of state highways only from zoom 10', () => {
  const labels = [[1, 40], [3, 7], [2, 67], [3, 10], [1, 30], [2, 65]].map(([classId, number]) => ({ classId, number }));
  const shown = (kindIds, zoom) => Core.routeNumbersAt(labels, kindIds, zoom).map(({ number }) => number);
  assert.deepEqual(shown([1], 7), [40, 30]);
  assert.deepEqual(shown([1, 2, 3, 4], 8.5), [40, 67, 30, 65], 'the lines of the state highways are there, their numbers are not yet');
  assert.deepEqual(shown([1, 2, 3, 4], 9.9), [40, 67, 30, 65]);
  for (const zoom of [10, 100 * 0.1, 9.999999999999998, 10.000000000000002, 11, 13]) {
    assert.deepEqual(shown([1, 2, 3, 4], zoom), [40, 7, 67, 10, 30, 65], `zoom ${zoom}: all of them, in the order of the list`);
  }
  assert.deepEqual(shown([3], 12), [7, 10]);
  assert.deepEqual(shown([3], 9), []);
  assert.deepEqual(shown([2, 3], 12), [7, 67, 10, 65]);
  assert.deepEqual(shown([], 12), [], 'no lines on the map, no numbers');
  assert.deepEqual(shown([4], 12), []);
});

test('signs are taken in the order of the list, and the result keeps that order', () => {
  const [first, second, third] = [at('I-40', 100, 100), at('US 67', 105, 104, { classId: 2 }), at('I-30', 500, 400)];
  assert.deepEqual(choose([first, second, third]), [first, third], 'the second would lie on the first');
  assert.deepEqual(choose([second, first, third]), [second, third], 'the other way round the other one wins');
  assert.deepEqual(choose([third, second, first]), [third, second]);
  assert.deepEqual(choose([]), []);
});

test('a sign never touches another sign: side by side is fine, the air between them is kept', () => {
  const first = at('I-40', 100, 100);
  for (const [dx, dy, fits] of [[ROOM_WIDE, 0, true], [ROOM_WIDE - 1, 0, false], [-ROOM_WIDE, 0, true], [1 - ROOM_WIDE, 0, false],
    [0, ROOM_HIGH, true], [0, ROOM_HIGH - 1, false], [0, -ROOM_HIGH, true], [0, 1 - ROOM_HIGH, false],
    [ROOM_WIDE - 1, ROOM_HIGH - 1, false], [ROOM_WIDE - 1, ROOM_HIGH, true]]) {
    assert.equal(choose([first, at('US 67', 100 + dx, 100 + dy, { classId: 2 })]).length, fits ? 2 : 1, `${dx}, ${dy}`);
  }
  assert.equal(choose([first, at('US 167', 100 + ROOM_WIDE, 100, { width: 46 })]).length, 1, 'a wider sign takes more room');
  assert.equal(choose([first, at('Hwy 7', 100, 100 + ROOM_HIGH - 1, { classId: 3, height: 20 })]).length, 2, 'a lower one takes less');
  assert.equal(choose([first, at('Hwy 7', 100, 100 + ROOM_HIGH - 2, { classId: 3, height: 20 })]).length, 1);
});

test('a sign never touches what is already there: a name or the zoom buttons', () => {
  const name = { left: 300, right: 400, top: 200, bottom: 222 };
  const buttons = { left: 950, right: 990, top: 700, bottom: 780 };
  const taken = [buttons, name];
  const before = structuredClone(taken);
  const on = [at('I-40', 350, 211), at('I-30', 279, 187), at('I-55', 421, 235), at('US 71', 960, 740), at('US 65', 929, 687)];
  const free = [at('I-49', 422, 211), at('I-430', 278, 211), at('US 64', 350, 186), at('US 62', 350, 236), at('US 63', 900, 740)];
  assert.deepEqual(choose([...on, ...free], { taken }), free);
  assert.deepEqual(choose(on), on, 'with nothing there, all of them fit');
  assert.deepEqual(taken, before, 'the list of what is there is not changed');
});

test('a sign is never cut off at the edge of the map', () => {
  const inside = [at('I-40', 22, 14), at('I-30', 978, 786), at('I-55', 500, 14), at('US 67', 22, 400)];
  const cut = [at('I-49', 21, 14), at('I-49', 22, 13), at('I-49', 979, 786), at('I-49', 978, 787), at('I-49', -50, 400), at('I-49', 500, 900)];
  assert.deepEqual(choose([...cut, ...inside]), inside);
  const moved = { left: 100, right: 1100, top: 50, bottom: 850 }; // the map was dragged: its pixels no longer start at 0
  assert.deepEqual(texts(choose([at('I-30', 121, 64), at('I-40', 122, 64), at('I-55', 1078, 836), at('US 67', 22, 14)], { view: moved })), ['I-40', 'I-55']);
});

test('the same route is not signed twice within 200 pixels, so a road is not a row of signs', () => {
  assert.equal(Core.SAME_ROUTE_NUMBER_APART, 200);
  const first = at('I-49', 300, 300);
  for (const [dx, dy, fits] of [[199, 0, false], [200, 0, true], [-199, 0, false], [0, 199, false], [0, -200, true],
    [141, 141, false], [142, 142, true], [120, 160, true], [119, 160, false]]) {
    assert.equal(choose([first, at('I-49', 300 + dx, 300 + dy)]).length, fits ? 2 : 1, `${dx}, ${dy}`);
    assert.equal(choose([first, at('I-30', 300 + dx, 300 + dy)]).length, 2, 'another route may stand there');
    assert.equal(choose([first, at('US 49', 300 + dx, 300 + dy, { classId: 2 })]).length, 2, 'also one with the same number on another kind of road');
  }
  // Along one road every ten pixels: the first wins, then the next that is far enough from all before.
  const row = Array.from({ length: 61 }, (_, i) => at('US 67', 100 + 10 * i, 400, { classId: 2 }));
  assert.deepEqual(choose(row).map(({ point }) => point.x), [100, 300, 500, 700]);
  // In the order of importance the far ones come first, and what lies between them stays out.
  const spread = [row[60], row[0], row[30], row[15], row[45], row[40]];
  assert.deepEqual(choose(spread).map(({ point }) => point.x), [700, 100, 400]);
  // A sign left out for another reason keeps no one away.
  const blocked = { left: 280, right: 320, top: 280, bottom: 320 };
  assert.deepEqual(choose([first, at('I-49', 400, 300)], { taken: [blocked] }).map(({ point }) => point.x), [400]);
});

test('no more than 30 signs are shown, and fewer on a small map: one for every 12,000 square pixels', () => {
  assert.equal(Core.MOST_ROUTE_NUMBERS, 30);
  const map = (width, height) => ({ left: 40, right: 40 + width, top: -20, bottom: height - 20 });
  for (const [width, height, most] of [[1000, 800, 30], [819, 523, 30], [600, 600, 30], [600, 599, 29], [351, 351, 10], [300, 200, 5],
    [120, 100, 1], [119, 100, 0], [0, 0, 0], [Infinity, Infinity, 30]]) {
    assert.equal(Core.mostRouteNumbers(map(width, height)), most, `${width} by ${height}`);
  }
  const grid = Array.from({ length: 80 }, (_, i) => at(`US ${i + 1}`, 60 + 100 * (i % 9), 40 + 80 * Math.floor(i / 9), { classId: 2 }));
  assert.deepEqual(choose(grid), grid.slice(0, 30), 'the first 30 that fit');
  assert.deepEqual(choose(grid.slice(0, 29)), grid.slice(0, 29));
  const cut = at('I-49', 5, 5);
  assert.deepEqual(choose([cut, ...grid]), grid.slice(0, 30), 'one that does not fit does not count');
  const phone = { left: 0, right: 351, top: 0, bottom: 351 };
  assert.deepEqual(choose(grid, { view: phone }), grid.filter(({ point }) => point.x <= 329 && point.y <= 337).slice(0, 10));
  assert.deepEqual(choose(grid, { view: { left: 0, right: 100, top: 0, bottom: 100 } }), [], 'a map too small for one');
});

test('the order of the list alone says which road comes first: no kind of road is held back or put ahead', () => {
  const state = Array.from({ length: 40 }, (_, i) => at(`Hwy ${i + 1}`, 60 + 100 * (i % 9), 40 + 60 * Math.floor(i / 9), { classId: 3, height: 20 }));
  const main = Array.from({ length: 18 }, (_, i) => at(i % 2 ? `US ${i}` : `I-${i}`, 60 + 100 * (i % 9), 440 + 60 * Math.floor(i / 9), { classId: 1 + (i % 2) }));
  assert.deepEqual(choose(state), state.slice(0, 30), 'state highways alone take every place');
  assert.deepEqual(choose([...state, ...main]), state.slice(0, 30), 'and all of them when the list puts them first');
  assert.deepEqual(choose([...main, ...state]), [...main, ...state.slice(0, 12)], 'as the main roads do when the list puts those first');
  // The kind of road is not even looked at: the same places without it.
  const bare = [...main, ...state].map(({ text, width, height, point }) => ({ text, width, height, point }));
  assert.deepEqual(choose(bare), bare.slice(0, 30));
});

test('a sign keeps clear of the selected path', () => {
  const path = [{ x: 200, y: 300 }, { x: 600, y: 300 }];
  // On the path, just below it, a pixel further below, just past its end, and well clear of it.
  const signs = [at('I-40', 400, 300), at('I-30', 300, 319), at('I-55', 500, 321), at('US 67', 625, 300), at('US 65', 171, 300), at('US 71', 400, 400)];
  assert.deepEqual(texts(choose(signs, { path, clearance: 6 })), ['I-55', 'US 65', 'US 71']);
  assert.deepEqual(texts(choose(signs, { path, clearance: 0 })), ['I-30', 'I-55', 'US 67', 'US 65', 'US 71'], 'a thinner path asks for less');
  assert.deepEqual(texts(choose(signs, { path: [], clearance: 6 })), texts(signs), 'no path is selected');
  assert.deepEqual(texts(choose(signs, { path: [{ x: 400, y: 300 }], clearance: 6 })), texts(signs).slice(1), 'a path of one point');
});

test('the numbers of several states are taken in turn', () => {
  assert.deepEqual(Core.inTurn([['a1', 'a2', 'a3'], ['b1'], [], ['c1', 'c2']]), ['a1', 'b1', 'c1', 'a2', 'c2', 'a3']);
  assert.deepEqual(Core.inTurn([['a1', 'a2']]), ['a1', 'a2']);
  assert.deepEqual(Core.inTurn([]), []);
  assert.deepEqual(Core.inTurn([[], []]), []);
  const lists = [['a1'], ['b1', 'b2']];
  Core.inTurn(lists);
  assert.deepEqual(lists, [['a1'], ['b1', 'b2']]);
});

test('of as many signs as two states of Texas hold, the chosen touch nothing', () => {
  // 10,000 signs of 300 routes all over a map of 1280 by 800 pixels, with 60 names in the way.
  const candidates = Array.from({ length: 10000 }, (_, i) => {
    const classId = 1 + (i % 3);
    return at(`${classId}: ${i % 100}`, (i * 7919) % 1280, (i * 104729) % 800, { classId, width: 22 + (i % 5) * 4, height: classId === 3 ? 20 : 22 });
  });
  const taken = Array.from({ length: 60 }, (_, i) => ({ left: (i * 211) % 1200, right: (i * 211) % 1200 + 80, top: (i * 97) % 780, bottom: (i * 97) % 780 + 22 }));
  const chosen = choose(candidates, { taken, view: { left: 0, right: 1280, top: 0, bottom: 800 } });
  assert.equal(chosen.length, 30);
  const boxes = chosen.map((sign) => Core.roomAround(sign, sign.point));
  for (const [i, box] of boxes.entries()) {
    assert.ok(!taken.some((other) => Core.boxesOverlap(box, other)));
    assert.ok(!boxes.some((other, j) => j !== i && Core.boxesOverlap(box, other)));
  }
});
