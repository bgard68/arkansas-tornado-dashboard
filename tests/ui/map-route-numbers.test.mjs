// Route numbers on the map, each on a road sign: shown with the roads they name and gone with
// them, kind by kind and state by state, only where the names and the selected path leave room,
// and always as text.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openPage } from './helpers/fake-map.mjs';
import { elementsIn } from './helpers/fake-dom.mjs';
import { sampleData } from './helpers/load-core.mjs';
import { sampleFiles } from './helpers/all-states-sample.mjs';
import { Core, ONLY_INTERSTATES, UI, createRoadsPage, failureText, roadKind, roadsFile, roadsFileWithNumbers } from './helpers/roads-sample.mjs';

// The real names on the map: roads-sample.mjs put a stand-in in their place, this puts them back.
await import('../../assets/js/map-labels.js');

const SCALE = 300; // pixels for a degree
const ARKANSAS = [33, -94, 36, -92]; // every county of the sample: a map of 600 by 900 pixels
const HOME = Core.STATES.find(({ code }) => code === 'AR');
const HOSTILE = '<img src=x onerror=alert(1)><script>alert(2)</script>';
const GONE = 'The roads could not be shown. The rest of the page still works.';
// In the order of a file, the most important first. All stand clear of every name of the sample.
const I40 = [1, 40, 35, -92.9];
const US67 = [2, 67, 35.5, -92.4];
const I30 = [1, 30, 34.4, -92.8];
const US65 = [2, 65, 33.5, -92.5];
const HWY7 = [3, 7, 34.9, -93.3];
const HWY112 = [3, 112, 33.5, -93.5];
const NUMBERS = [I40, US67, I30, US65];
const ALL_FOUR = ['I-40', 'US 67', 'I-30', 'US 65'];
/** A path straight through the number I-40. */
const THROUGH_I40 = { ef: 4, path: [[35, -93.5], [35, -92.5]] };

const textsIn = (pane) => (pane?.children ?? []).map(({ textContent }) => textContent);
/** Each sign as its shape and what stands on it, such as "interstate 40" or "state long 112". */
const signsIn = (pane) => (pane?.children ?? []).map((node) => `${node.attributes.get('class')} ${node.textContent}`.replace('route-sign ', ''));
const KIND_OF_SHAPE = { interstate: 1, us: 2, state: 3 };
/** Each sign as the route a traveler reads from it: the shape tells the kind of road, the text the number. */
const routesIn = (pane) => signsIn(pane).map((sign) => {
  const [shape, number] = sign.replace(' long', '').split(' ');
  return Core.routeLabelText(KIND_OF_SHAPE[shape], Number(number));
});
/** What the page shows: `numbers()` the routes that have a sign, `names()` the county and city names. */
const withPanes = (page, visited) => ({
  page, ...visited, numbers: () => routesIn(page.pane('routes')), signs: () => signsIn(page.pane('routes')), names: () => textsIn(page.pane('labels')),
});

/** The page of Arkansas as app.js starts it, with the real names on the map. */
function visit({ zoom = 9, view = ARKANSAS } = {}) {
  globalThis.location = { search: '' };
  Core.showState('AR');
  const page = openPage({ zoom, view, scale: SCALE });
  const scope = Core.createScopes(sampleData())(Core.shownState());
  return { scope, ...withPanes(page, createRoadsPage(page, scope)) };
}
/** The same with the box ticked and a file with these numbers there. */
function visitWithNumbers(labels = NUMBERS, options) {
  const visited = visit(options);
  visited.tick();
  visited.finish(visited.page.scripts[0], roadsFileWithNumbers('AR', labels));
  return visited;
}

test('the numbers of a sound file are shown when its roads are drawn: each a sign with the number alone, on its point', () => {
  const visited = visit();
  const { page, tick, finish, numbers, signs, roads, said } = visited;
  assert.deepEqual([page.pane('routes'), numbers()], [undefined, []], 'nothing is set up for them before the box is ticked');
  tick();
  assert.deepEqual(numbers(), [], 'the file is not there yet');
  finish(page.scripts[0], roadsFileWithNumbers('AR', NUMBERS));
  assert.equal(roads().length, 4);
  assert.deepEqual(numbers(), ALL_FOUR, 'in the order of the file');
  assert.deepEqual(signs(), ['interstate 40', 'us 67', 'interstate 30', 'us 65'], 'the shape says the kind of road, so the number stands alone');
  const pane = page.pane('routes');
  assert.deepEqual(pane.classes, ['map-labels', 'leaflet-zoom-hide'], 'as the names: the mouse goes through, and they hide while the map zooms');
  for (const [at, node] of pane.children.entries()) {
    const [kind, number, lat, lon] = NUMBERS[at];
    assert.deepEqual(node.position, page.map.latLngToLayerPoint([lat, lon]));
    assert.deepEqual(elementsIn(node).map(({ tagName }) => tagName), ['div', 'span']);
    assert.deepEqual([...node.attributes], [['class', `route-sign ${kind === 1 ? 'interstate' : 'us'}`]]);
    const [box] = node.children;
    assert.deepEqual([box.attributes.size, box.children.length, box.textContent], [0, 1, String(number)]);
    // No click, no hover, no key, and nothing a screen reader is told beyond the text: as the names.
    for (const element of [node, box]) assert.equal(element.listeners.size, 0);
  }
  assert.deepEqual(said, ['Loading roads for Arkansas.'], 'the words beside the box are as before');
});

test('a number is on the map only while the lines of its kind are: interstates from zoom 4, U.S. highways from 6.5, and past 13 with the roads that stay', () => {
  const visited = visitWithNumbers([I40, HWY7, US67, I30, HWY112, US65], { zoom: 6.2 });
  const { page, numbers, roads } = visited;
  const interstates = ['I-40', 'I-30'];
  const withState = ['I-40', 'Hwy 7', 'US 67', 'I-30', 'Hwy 112', 'US 65'];
  for (const [zoom, expected] of [[6.2, interstates], [3.9, []], [4, interstates], [6.4, interstates], [6.5, ALL_FOUR], [8.5, ALL_FOUR], [9.9, ALL_FOUR],
    [10, withState], [100 * 0.1, withState], [11, withState], [13, withState], [13.1, withState], [14, withState], [9, ALL_FOUR], [3, []], [40 * 0.1, interstates]]) {
    page.moveTo(zoom);
    assert.deepEqual(numbers(), expected, `zoom ${zoom}`);
    const kinds = roads().map(roadKind);
    assert.deepEqual([expected.some((text) => text.startsWith('I-')), expected.some((text) => text.startsWith('US '))],
      [kinds.includes(1), kinds.includes(2)], `zoom ${zoom}: numbers only of the kinds whose lines are drawn`);
    if (expected.some((text) => text.startsWith('Hwy '))) assert.ok(kinds.includes(3), `zoom ${zoom}`);
  }
  assert.equal(page.scripts.length, 4, 'the file of the state and those of three counties, each once');
});

test('the shape of a sign tells the kind of road: a shield for an interstate or a U.S. highway, an oval or a pill for a state highway', () => {
  const column = (lon, entries) => entries.map(([kind, number], at) => [kind, number, 35.8 - 0.2 * at, lon]);
  const { signs, numbers } = visitWithNumbers([
    ...column(-92.9, [[1, 5], [1, 40], [1, 630], [2, 9]]), ...column(-92.4, [[2, 67], [2, 412], [3, 7], [3, 16]]),
    [3, 112, 34.2, -92.6], [3, 3132, 34.2, -92.3],
  ], { zoom: 10 });
  assert.deepEqual(signs(), ['interstate 5', 'interstate 40', 'interstate long 630', 'us 9', 'us 67', 'us long 412', 'state 7', 'state 16',
    'state long 112', 'state long 3132']);
  assert.deepEqual(numbers(), ['I-5', 'I-40', 'I-630', 'US 9', 'US 67', 'US 412', 'Hwy 7', 'Hwy 16', 'Hwy 112', 'Hwy 3132']);
});

test('two kinds of road may share a number: their signs may stand near each other, those of one route may not', () => {
  // 90 pixels apart, then 60 further: the third is the first route again, 150 pixels from its first sign.
  const { signs } = visitWithNumbers([[1, 49, 34, -92.6], [2, 49, 34, -92.3], [1, 49, 34, -92.1], [3, 49, 33.6, -92.6]], { zoom: 10 });
  assert.deepEqual(signs(), ['interstate 49', 'us 49', 'state 49']);
});

test('unticking the box takes the numbers away with the roads, and ticking brings both back without loading again', () => {
  const { page, tick, numbers, roads } = visitWithNumbers();
  tick(false);
  assert.deepEqual([numbers(), roads()], [[], []]);
  page.moveTo(10);
  assert.deepEqual(numbers(), [], 'moving the map brings none back');
  tick();
  assert.deepEqual(numbers(), ALL_FOUR);
  assert.equal(page.scripts.length, 1);
});

test('a file without route numbers draws its roads and writes none', () => {
  for (const file of [roadsFile('AR'), roadsFileWithNumbers('AR', []), roadsFileWithNumbers('AR', null)]) {
    const { page, tick, finish, numbers, roads, note } = visit();
    tick();
    finish(page.scripts[0], file);
    assert.deepEqual([roads().length, numbers(), note()], [4, [], '']);
  }
});

test('a file that is refused or missing writes no number, though the rest of its numbers are sound', (t) => {
  t.mock.method(console, 'warn', () => {});
  const refused = [
    roadsFileWithNumbers('AR', [I40, [1, HOSTILE, 34.4, -92.8]]), roadsFileWithNumbers('AR', [I40, [4, 7, 34.4, -92.8]]),
    roadsFileWithNumbers('AR', HOSTILE), roadsFileWithNumbers('TX', NUMBERS), { ...roadsFileWithNumbers('AR', NUMBERS), lines: [] }, undefined,
  ];
  for (const file of refused) {
    const { page, container, tick, finish, numbers, roads, note } = visit();
    tick();
    finish(page.scripts[0], file);
    assert.deepEqual([numbers(), roads(), note()], [[], [], failureText('Arkansas')]);
    assert.ok(!container.textContent.includes('<img'));
    page.moveTo(9.5);
    assert.deepEqual(numbers(), []);
  }
  const { page, tick, fail, finish, numbers } = visit();
  tick();
  fail(page.scripts[0]);
  assert.deepEqual(numbers(), []);
  tick(false);
  tick(); // another try, and this time the file is sound
  finish(page.scripts[1], roadsFileWithNumbers('AR', NUMBERS));
  assert.deepEqual(numbers(), ALL_FOUR);
});

test('a failure in the roads code takes the numbers off the map with the lines, and they stay off', (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const real = { roadWidth: Core.roadWidth, chooseRouteNumbers: Core.chooseRouteNumbers, inTurn: Core.inTurn };
  const breakIt = (name) => { Core[name] = () => { throw new Error(`${name} broke`); }; };
  try {
    // The lines fail while the map moves.
    const moved = visitWithNumbers();
    assert.deepEqual(moved.numbers(), ALL_FOUR);
    breakIt('roadWidth');
    assert.doesNotThrow(() => moved.page.moveTo(10.5));
    assert.deepEqual([moved.container.textContent, moved.numbers(), moved.roads()], [GONE, [], []]);
    Object.assign(Core, real);
    assert.doesNotThrow(() => {
      moved.page.moveTo(9);
      moved.show(moved.scope, { selected: THROUGH_I40 });
      moved.dashboardMap.showRoads(false);
      moved.dashboardMap.showRoads(true);
    });
    assert.deepEqual([moved.numbers(), moved.roads()], [[], []], 'what failed once is not tried again');
    assert.equal(errors.mock.callCount(), 1);

    // The numbers themselves fail: when the file arrives, when the map moves, and when the names are written again.
    const arriving = visit();
    arriving.tick();
    breakIt('chooseRouteNumbers');
    assert.doesNotThrow(() => arriving.finish(arriving.page.scripts[0], roadsFileWithNumbers('AR', NUMBERS)));
    assert.deepEqual([arriving.container.textContent, arriving.numbers(), arriving.roads()], [GONE, [], []]);
    Object.assign(Core, real);

    const moving = visitWithNumbers();
    moving.page.moveTo(9.2); // the city outlines come with the first move
    const others = moving.page.drawOrder.filter((layer) => !moving.roads().includes(layer));
    breakIt('inTurn');
    assert.doesNotThrow(() => moving.page.moveTo(9));
    assert.deepEqual([moving.container.textContent, moving.numbers(), moving.roads()], [GONE, [], []]);
    assert.deepEqual(moving.page.drawOrder, others, 'the areas and the path are as they were');
    assert.ok(moving.names().includes('Little Rock'), 'and so are the names');
    Object.assign(Core, real);

    const selecting = visitWithNumbers();
    breakIt('chooseRouteNumbers');
    assert.doesNotThrow(() => selecting.show(selecting.scope, { selected: THROUGH_I40 }));
    assert.deepEqual([selecting.container.textContent, selecting.numbers(), selecting.roads()], [GONE, [], []]);
    assert.equal(errors.mock.callCount(), 4);
  } finally {
    Object.assign(Core, real);
  }
});

test('names come first: a number is not written on a name or the zoom buttons, at the edge, or on a number before it', () => {
  const onLittleRock = [1, 630, 34.74, -92.33];
  const cutAtTheTop = [1, 49, 35.98, -93];
  const onTheButtons = [2, 82, 33.2, -92.1];
  const onI40 = [1, 440, 35, -92.85];
  const { numbers, names, page } = visitWithNumbers([onLittleRock, cutAtTheTop, onTheButtons, I40, onI40, US67]);
  assert.ok(names().includes('Little Rock'));
  assert.deepEqual(numbers(), ['I-40', 'US 67']);
  page.moveTo(9, [33, -94, 36.5, -92]); // the top edge is further up now
  assert.deepEqual(numbers(), ['I-49', 'I-40', 'US 67']);
  // On a wider map the buttons are further right. Alone there, each is written, but for the one on the name.
  for (const alone of [onLittleRock, onTheButtons, onI40]) {
    const wider = visitWithNumbers([alone], { view: [33, -94, 36, -91] });
    assert.ok(wider.names().includes('Little Rock'));
    assert.equal(wider.numbers().length, alone === onLittleRock ? 0 : 1, String(alone));
  }
});

test('a name that appears takes the place of a number, and the number comes back when the name goes', () => {
  const onArkadelphia = [1, 30, 34.1, -93.1];
  const visited = visitWithNumbers([I40, onArkadelphia], { zoom: 6.2 }); // too far out for the name of a small city
  const { scope, show, numbers, names } = visited;
  const arkadelphia = scope.index.cities.find(({ name }) => name === 'Arkadelphia');
  assert.deepEqual([names(), numbers()], [['Little Rock'], ['I-40', 'I-30']]);
  show(scope, { place: arkadelphia }); // the chosen place is always named
  assert.deepEqual([names(), numbers()], [['Arkadelphia', 'Little Rock'], ['I-40']]);
  show(scope, { place: null });
  assert.deepEqual([names(), numbers()], [['Little Rock'], ['I-40', 'I-30']]);
});

test('a number keeps clear of the selected path, and comes back when another path or none is selected', () => {
  const { scope, show, numbers, page } = visitWithNumbers();
  show(scope, { selected: THROUGH_I40 });
  assert.deepEqual(numbers(), ['US 67', 'I-30', 'US 65']);
  page.moveTo(9.5);
  assert.deepEqual(numbers(), ['US 67', 'I-30', 'US 65'], 'also after the map moved');
  show(scope, { selected: { ef: 4, path: [[33.5, -93.5], [33.5, -92.2]] } }); // through US 65
  assert.deepEqual(numbers(), ['I-40', 'US 67', 'I-30']);
  show(scope, { selected: null });
  assert.deepEqual(numbers(), ALL_FOUR);
});

test('the names say what room they took, each time they are written', () => {
  Core.showState('AR');
  const page = openPage({ zoom: 9, view: ARKANSAS, scale: SCALE });
  let draws = 0;
  const labels = UI.createLabels({ map: page.map, index: Core.buildPlaceIndex(sampleData()), onDraw: () => { draws += 1; } });
  assert.equal(draws, 1, 'the first time when the map is ready');
  const { view, taken, path, clearance } = labels.layout();
  assert.deepEqual(view, { left: 0, right: 600, top: 0, bottom: 900 });
  assert.deepEqual(taken[0], { left: 550, right: 590, top: 800, bottom: 880 }, 'the zoom buttons');
  const names = textsIn(page.pane('labels'));
  assert.ok(names.length >= 4 && taken.length === names.length + 1, 'and one box for each name');
  assert.deepEqual([path, clearance], [[], 0]);
  labels.setSelected(THROUGH_I40);
  assert.equal(draws, 2);
  assert.deepEqual(labels.layout().path, [{ x: 150, y: 300 }, { x: 450, y: 300 }]);
  assert.equal(labels.layout().clearance, Core.pathWidth(4, Core.zoomTier(9)) / 2 + 6);
  page.moveTo(9.5);
  labels.setChosen(null);
  assert.equal(draws, 4);
  assert.doesNotThrow(() => UI.createLabels({ map: page.map, index: Core.buildPlaceIndex(sampleData()) }), 'nobody has to listen');
});

test('only the numbers in view are measured, and each text once', (t) => {
  const measured = [];
  const createElement = globalThis.document.createElement;
  t.after(() => { globalThis.document.createElement = createElement; });
  globalThis.document.createElement = (tag) => {
    const element = createElement(tag);
    if (tag !== 'canvas') return element;
    const ruler = element.getContext('2d');
    return { getContext: () => ({ measureText(text) { measured.push(text); return ruler.measureText(text); } }) };
  };
  const routes = () => measured.filter((text) => /^\d+$/.test(text)); // the names are measured as well
  const farEast = [1, 55, 35.5, -90.2];
  const farEastToo = [1, 55, 34.5, -90.3];
  const again = [1, 40, 34, -93.6]; // the same route as I40, far enough from it to be signed as well
  const sameNumber = [2, 40, 33.3, -93]; // another kind of road with a number already measured
  const { page, numbers } = visitWithNumbers([farEast, ...NUMBERS, farEastToo, again, sameNumber]);
  assert.deepEqual(numbers(), [...ALL_FOUR, 'I-40', 'US 40']);
  assert.deepEqual(routes(), ['40', '67', '30', '65']);
  page.moveTo(9.5);
  page.moveTo(10);
  assert.deepEqual(routes(), ['40', '67', '30', '65'], 'not again when the map moves');
  page.moveTo(10, [33, -92.5, 36, -90]);
  assert.deepEqual(numbers(), ['I-55', 'US 67', 'I-55']);
  assert.deepEqual(routes(), ['40', '67', '30', '65', '55']);
});

test('hostile text in a number stays text, and a hostile kind of road gives no sign: no element or class is made from either', () => {
  const page = openPage({ zoom: 9, view: ARKANSAS, scale: SCALE });
  const everywhere = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
  const numbers = UI.createRouteNumbers({ map: page.map, getLayout: () => ({ view: everywhere, taken: [], path: [], clearance: 0 }) });
  // The reader of the file lets neither through. This is what the map does if one came all the same.
  numbers.show([[
    { classId: 1, number: HOSTILE, text: HOSTILE, position: [35, -93] }, { classId: 3, number: `112 ${HOSTILE}`, text: 'Hwy 112', position: [34.5, -93] },
    { classId: 2, number: 67, text: 'US 67', position: [34, -93] },
  ]]);
  const pane = page.pane('routes');
  assert.deepEqual(elementsIn(pane).map(({ tagName }) => tagName), ['div', 'div', 'span', 'div', 'span', 'div', 'span']);
  assert.deepEqual(textsIn(pane), [HOSTILE, `112 ${HOSTILE}`, '67'], 'it is shown as the text it is');
  assert.deepEqual(pane.children.map((node) => [...node.attributes]),
    [[['class', 'route-sign interstate']], [['class', 'route-sign state']], [['class', 'route-sign us']]], 'the class is the page\'s own');
  for (const { children: [box] } of pane.children) assert.equal(box.attributes.size, 0);
  for (const classId of [HOSTILE, 'interstate" onclick="alert(1)', 4, 0, undefined, '1']) {
    assert.throws(() => numbers.show([[{ classId, number: 40, text: 'I-40', position: [35, -93] }]]), TypeError, String(classId));
  }
  assert.deepEqual(textsIn(pane), [HOSTILE, `112 ${HOSTILE}`, '67'], 'nothing was shown of them');
  numbers.clear();
  assert.deepEqual(elementsIn(pane).length, 1);
  numbers.show([]);
  assert.deepEqual(textsIn(pane), []);
});

test('loadRoads hands on the lines and the route numbers of a sound file, and nothing of a refused one', (t) => {
  t.mock.method(console, 'warn', () => {});
  const page = openPage();
  const calls = [];
  const load = (file) => {
    UI.loadRoads(HOME, (...given) => calls.push(given));
    globalThis.TORNADO_ROADS = file;
    page.scripts.at(-1).listeners.get('load')();
    return calls.at(-1);
  };
  const [byClass, labels, ...more] = load(roadsFileWithNumbers('AR', NUMBERS));
  assert.deepEqual([...byClass.keys()], [1, 2, 3, 4]);
  assert.deepEqual(byClass.get(2), Core.readRoads(roadsFile('AR'), HOME).byClass.get(2));
  assert.deepEqual(labels, [
    { classId: 1, number: 40, text: 'I-40', position: [35, -92.9] }, { classId: 2, number: 67, text: 'US 67', position: [35.5, -92.4] },
    { classId: 1, number: 30, text: 'I-30', position: [34.4, -92.8] }, { classId: 2, number: 65, text: 'US 65', position: [33.5, -92.5] },
  ]);
  assert.equal(labels, calls.at(-1)[1]);
  assert.deepEqual(more, []);
  assert.deepEqual(load(roadsFile('AR'))[1], [], 'a file from before there were route numbers');
  assert.deepEqual(load(roadsFileWithNumbers('AR', [I40, [1, HOSTILE, 35, -92]])), [null]);
  assert.deepEqual(load(roadsFileWithNumbers('TX', NUMBERS)), [null]);
  UI.loadRoads(HOME, (...given) => calls.push(given));
  page.scripts.at(-1).listeners.get('error')();
  assert.deepEqual(calls.at(-1), [null]);
  assert.equal(calls.length, 5);
});

// The page with all states. The states are set side by side, two and a half degrees apart, so
// that a view can hold one and not the next.
const files = sampleFiles();
const shift = (item, by) => (Array.isArray(item[0]) ? item.map((part) => shift(part, by)) : [item[0], item[1] + by]);
for (const [at, { counties }] of files.entries()) {
  for (const county of counties) county.polygons = county.polygons.map((polygon) => shift(polygon, at * 2.5));
}
const BOTH = [33, -94, 36, -89.5]; // Arkansas and Louisiana, and no county of another state
const ONLY_ARKANSAS = [33, -94, 36, -91.9];
const pathOf = (code) => `assets/data/roads-${code.toLowerCase()}.js`;
const stateOf = (wanted) => Core.STATES.find(({ code }) => code === wanted);
// Louisiana's first number would stand on Arkansas's second, and its second is on Arkansas's ground.
const OF_ARKANSAS = [I40, I30];
const OF_LOUISIANA = [[1, 20, 34.4, -92.75], [1, 10, 35, -90.4], [1, 12, 33.5, -93]];

function visitAll({ zoom = 6.2, view = BOTH } = {}) {
  globalThis.location = { search: '?state=ALL' };
  Core.showState('ALL');
  const page = openPage({ zoom, view, scale: SCALE });
  const open = Core.createScopes(Core.joinStates(files), new Map(Core.STATES.map((state, at) => [state, files[at]])));
  const visited = createRoadsPage(page, open(Core.ALL_STATES));
  const script = (code) => page.scripts.findLast((entry) => entry.attributes.get('src') === pathOf(code));
  return {
    ...withPanes(page, visited),
    focus: (state) => visited.show(open(state)),
    arrive: (code, labels) => visited.finish(script(code), roadsFileWithNumbers(code, labels)),
    refuse: (code) => visited.finish(script(code), roadsFileWithNumbers(code, [[9, 9, 9, 9]])),
  };
}

test('with all states, each state in view brings its own numbers, taken in turn, and a refused file brings none', (t) => {
  t.mock.method(console, 'warn', () => {});
  const { page, tick, arrive, numbers } = visitAll();
  tick();
  assert.deepEqual(page.scripts.map((script) => script.attributes.get('src')), [pathOf('AR'), pathOf('LA')]);
  arrive('AR', OF_ARKANSAS);
  assert.deepEqual(numbers(), ['I-40', 'I-30']);
  arrive('LA', OF_LOUISIANA);
  assert.deepEqual(numbers(), ['I-40', 'I-20', 'I-10', 'I-12'], 'the first of Louisiana comes before the second of Arkansas, and takes its place');
  page.moveTo(6.2, ONLY_ARKANSAS);
  assert.deepEqual(numbers(), ['I-40', 'I-30'], 'the lines of Louisiana are off the map, and so are its numbers, also the ones in view');
  page.moveTo(6.2, BOTH);
  assert.deepEqual(numbers(), ['I-40', 'I-20', 'I-10', 'I-12']);

  const other = visitAll(); // the stand-in map shows one page at a time: the first is done with
  other.tick();
  other.arrive('AR', OF_ARKANSAS);
  other.refuse('LA');
  assert.deepEqual(other.numbers(), ['I-40', 'I-30']);
  assert.equal(other.note(), `${failureText('Louisiana')} ${ONLY_INTERSTATES}`);
});

test('with a state in focus only its numbers are written, and all of them again without one', () => {
  const { tick, arrive, focus, numbers, roads } = visitAll();
  tick();
  arrive('AR', OF_ARKANSAS);
  arrive('LA', OF_LOUISIANA);
  focus(stateOf('LA'));
  assert.deepEqual(numbers(), ['I-20', 'I-10', 'I-12']);
  assert.equal(roads().length, 1, 'the interstates of Louisiana alone');
  focus(stateOf('AR'));
  assert.deepEqual(numbers(), ['I-40', 'I-30']);
  focus(stateOf('MS')); // its roads are not there: it has no county in view
  assert.deepEqual([numbers(), roads()], [[], []]);
  focus(Core.ALL_STATES);
  assert.deepEqual(numbers(), ['I-40', 'I-20', 'I-10', 'I-12']);
});

test('the room that signs take is that of the signs on the map now, and none after they were taken away', () => {
  openPage({ zoom: 10, view: ARKANSAS, scale: SCALE });
  const map = globalThis.L.map();
  const layout = { view: { left: 0, right: 600, top: 0, bottom: 900 }, taken: [], path: [], clearance: 0 };
  const numbers = UI.createRouteNumbers({ map, getLayout: () => layout });
  assert.deepEqual(numbers.taken(), []);
  numbers.show([[{ classId: 1, number: 40, text: 'I-40', position: [35, -93] }]]);
  assert.deepEqual(numbers.taken(), [{ left: 284.5, right: 315.5, top: 286, bottom: 314 }]);
  numbers.clear();
  assert.deepEqual(numbers.taken(), []);
});
