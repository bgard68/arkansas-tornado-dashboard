// Roads on the map of one state: off until asked for, loaded once from the state's own file,
// drawn between the areas and the paths, and never drawn from a file that is not sound.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openPage } from './helpers/fake-map.mjs';
import { elementsIn } from './helpers/fake-dom.mjs';
import { SCRIPT_URL, sampleData } from './helpers/load-core.mjs';
import {
  BARE_BAR, CAUTION, Core, HIDDEN, ONLY_HIGHWAYS, ONLY_INTERSTATES, SHORT, createRoadsPage, failureText, isRoad, palette, roadKind, roadsFile,
} from './helpers/roads-sample.mjs';
import { sampleFor } from './helpers/state-sample.mjs';

const ARKANSAS = [33, -94, 36, -92]; // a view with every county of the sample in it
const FAILED = failureText('Arkansas');
const WHOLE_KEY = ['Interstates', 'U.S. highways', 'State highways and other main roads'];

/** The page that an address ending in `search` opens, as app.js starts it. */
function visit(search = '', { zoom = 6.2, view = ARKANSAS } = {}) {
  globalThis.location = { search }; // for any code that would look there
  const code = Core.stateFromQuery(search);
  Core.showState(code);
  const page = openPage({ zoom, view });
  const scope = Core.createScopes(code === 'AR' ? sampleData() : sampleFor(code))(Core.shownState());
  return { page, ...createRoadsPage(page, scope) };
}
/** The same with the box ticked and the file there. */
function visitWithRoads(options, code = 'AR') {
  const visited = visit(`?state=${code}`, options);
  visited.tick();
  visited.finish(visited.page.scripts[0], roadsFile(code));
  return visited;
}
const kindsShown = ({ roads }) => roads().map(roadKind).sort();

test('roads are off at the start: nothing is loaded, drawn or listened for', () => {
  const { page, box, note, key, statuses } = visit();
  const listening = page.map.listenerCount('moveend');
  page.moveTo(9);
  page.moveTo(11);
  assert.equal(box.checked, false);
  assert.deepEqual([page.scripts, page.drawOrder.filter(isRoad), statuses, note(), key()], [[], [], [], '', []]);
  assert.equal(page.map.listenerCount('moveend'), listening);
});

test('ticking the box loads the file of the shown state and no other', () => {
  for (const [search, path] of [['', 'assets/data/roads-ar.js'], ['?state=tx', 'assets/data/roads-tx.js'], ['?state=LA', 'assets/data/roads-la.js']]) {
    const { paths, tick, note, said } = visit(search);
    tick();
    assert.deepEqual(paths(), [path]);
    assert.equal(path, Core.roadsPath(Core.shownState().code));
    assert.equal(note(), `Loading roads for ${Core.shownState().name}.`);
    assert.deepEqual(said, [note()]);
  }
});

test('the file never comes from the address of the page', () => {
  const hostile = ['../../evil', 'https://example.com/roads', '//example.com/x', 'TX/../../x', 'tx%2F..%2Fevil', 'AR.js?x=', SCRIPT_URL,
    '<img src=x onerror=alert(1)>', '__proto__', 'ALL/../x'];
  for (const value of hostile) {
    for (const search of [`?state=${value}`, `?state=${encodeURIComponent(value)}`, `?state=AR&focus=${value}`, `?focus=${encodeURIComponent(value)}`]) {
      const { paths, tick } = visit(search);
      tick();
      assert.deepEqual(paths(), ['assets/data/roads-ar.js'], search);
    }
  }
});

test('a sound file is drawn as one layer for each kind of road, in the color of interstates or of the rest', () => {
  const visited = visitWithRoads({ zoom: 9 });
  const { roads, note, key, said } = visited;
  assert.deepEqual(kindsShown(visited), [1, 2, 3, 4]);
  for (const road of roads()) {
    const { options, points } = road;
    assert.equal(options.color, roadKind(road) === 1 ? 'interstate color' : 'road gray');
    assert.equal(options.opacity, 1);
    for (const line of points) assert.deepEqual(line, Core.decodeRoadLine(SHORT), 'only what readRoads() gave');
  }
  assert.equal(note(), '');
  assert.deepEqual(key(), WHOLE_KEY);
  assert.deepEqual(said, ['Loading roads for Arkansas.']);
  assert.equal(globalThis.TORNADO_ROADS, null, 'the file is not left for another state to take');
});

// Closer than zoom 13 the roads of the state go. In Arkansas they stay until the files of the
// counties in view are there, which do not come here: map-county-roads.test.mjs has those.
const LOADING_LOCAL = `Loading local roads. ${CAUTION}`;
for (const [code, name, CLOSE, closeKinds, countyFiles] of [['LA', 'Louisiana', HIDDEN, [], 0], ['AR', 'Arkansas', LOADING_LOCAL, [1, 2, 3, 4], 3]]) test(`${name}: each kind of road shows from its zoom on, up to the zoom of a town search, and the words beside the box follow`, () => {
  const visited = visitWithRoads({}, code);
  const { page, note, key, said } = visited;
  const far = [[], 'Zoom in to see roads.', []];
  const interstates = [[1], ONLY_INTERSTATES, ['Interstates']];
  const highways = [[1, 2], ONLY_HIGHWAYS, ['Interstates', 'U.S. highways']];
  const all = [[1, 2, 3, 4], '', WHOLE_KEY];
  const allWithCaution = [[1, 2, 3, 4], CAUTION, WHOLE_KEY];
  const tooClose = [closeKinds, CLOSE, closeKinds.length > 0 ? WHOLE_KEY : []];
  const expected = [
    [3.9, far], [39 * 0.1, far], [4, interstates], [6.4, interstates], [64 * 0.1, interstates], [6.5, highways], [65 * 0.1, highways], [8.4, highways], [8.5, all], [10.9, all],
    [11, allWithCaution], [110 * 0.1, allWithCaution], [13, allWithCaution], [130 * 0.1, allWithCaution],
    [13.1, tooClose], [131 * 0.1, tooClose], [14, tooClose], [9, all], [3, far],
  ];
  for (const [zoom, [kinds, text, entries]] of expected) {
    page.moveTo(zoom);
    assert.deepEqual(kindsShown(visited), kinds, `zoom ${zoom}`);
    assert.equal(note(), text, `zoom ${zoom}`);
    assert.deepEqual(key(), entries, `zoom ${zoom}`);
  }
  assert.equal(page.scripts.length, 1 + countyFiles, 'each file is loaded once, however often the map moves');
  assert.deepEqual(said, [`Loading roads for ${name}.`, ONLY_INTERSTATES, 'Zoom in to see roads.', ONLY_INTERSTATES, ONLY_HIGHWAYS, CAUTION, CLOSE, 'Zoom in to see roads.'],
    'each note is read out when it comes, and not again while it stays');
});

test('a chosen town is framed no closer than the roads go: they are still there, with the caution', () => {
  const visited = visitWithRoads({ zoom: 7.2 });
  const { page, show, note } = visited;
  const scope = Core.createScopes(sampleData())(Core.shownState());
  show(scope, { place: scope.index.cities.find(({ polygons }) => polygons.length > 0) });
  const closest = page.fits.at(-1).maxZoom; // how close the map may go to frame the town
  assert.ok(closest >= Core.ROADS_CAUTION_ZOOM && closest <= Core.ROADS_MAX_ZOOM, `framed up to zoom ${closest}`);
  page.moveTo(closest); // the stand-in map does not zoom by itself
  assert.deepEqual(kindsShown(visited), [1, 2, 3, 4]);
  assert.equal(note(), CAUTION);
});

test('nothing is loaded while the zoom shows no road', () => {
  for (const [code, zoom] of [['AR', 3], ['AR', 3.9], ['LA', 3.9], ['LA', 13.1]]) {
    const { page, tick, note } = visit(`?state=${code}`, { zoom });
    tick();
    assert.deepEqual(page.scripts, [], `zoom ${zoom}`);
    assert.match(note(), zoom < 4 ? /^Zoom in/ : /^Roads are hidden this close/);
    page.moveTo(8.5);
    assert.equal(page.scripts.length, 1);
    assert.equal(note(), `Loading roads for ${Core.shownState().name}.`);
  }
  // In Arkansas this close, the files of the counties in view are asked for with the state's.
  const { page, tick, note, paths } = visit('', { zoom: 13.1 });
  tick();
  assert.deepEqual(paths(), ['assets/data/roads-ar.js', ...['05019', '05071', '05119'].map((id) => `assets/local-roads/${id}.js`)]);
  assert.equal(note(), LOADING_LOCAL);
  page.moveTo(8.5);
  assert.deepEqual([page.scripts.length, note()], [4, 'Loading roads for Arkansas.']);
});

test('roads lie above every area and below the paths, with the interstates on top of the other roads, and the state border is on top of all', () => {
  const visited = visitWithRoads({ zoom: 7.5 });
  const { page, show, dashboardMap } = visited;
  const order = () => page.drawOrder.map((layer) => (isRoad(layer) ? `road ${roadKind(layer)}` : layer.kind));
  const assertOrder = (roadsShown, why) => {
    const kinds = order();
    const areas = kinds.filter((kind) => kind === 'area');
    assert.ok(areas.length >= 3);
    assert.deepEqual(kinds, [...areas, ...roadsShown.map((kind) => `road ${kind}`), 'path', 'line'], why); // the line is the border of the state
  };
  assertOrder([2, 1], 'when the roads arrive');
  page.moveTo(8.5); // city outlines are added here, and two more kinds of road
  assert.ok(page.drawOrder.some(({ item }) => item?.type === 'city'));
  assertOrder([4, 3, 2, 1], 'with cities');
  const scope = Core.createScopes(sampleData())(Core.shownState());
  show(scope, { tornadoes: scope.data.tornadoes.slice(0, 2), place: scope.index.counties[0], showWarned: true });
  assertOrder([4, 3, 2, 1], 'after the paths, a chosen place and the warned areas were drawn again');
  dashboardMap.showRoads(false);
  dashboardMap.showRoads(true);
  assertOrder([4, 3, 2, 1], 'switched on again');
});

test('a road takes no click, no hover and no tooltip', () => {
  const { roads } = visitWithRoads({ zoom: 9 });
  for (const road of roads()) {
    assert.equal(road.options.interactive, false);
    assert.deepEqual([road.tip, road.handlers.size], [null, 0]);
  }
});

test('roads are thinner than the thinnest path at every zoom, and main roads a little wider than the rest', () => {
  const visited = visitWithRoads();
  for (const zoom of [7, 8.4, 8.5, 10.4, 10.5, 11, 13]) {
    visited.page.moveTo(zoom);
    const tier = Core.zoomTier(zoom);
    const thinnest = Math.min(...Core.EF_LEVELS.map((ef) => Core.pathWidth(ef, tier)));
    for (const { options, points } of visited.roads()) {
      const { major } = Core.ROAD_CLASSES.find(({ id }) => id === points.length);
      assert.equal(options.weight, Core.roadWidth(major, tier), `zoom ${zoom}`);
      assert.ok(options.weight < thinnest, `zoom ${zoom}`);
    }
  }
});

test('a file that is refused draws nothing, and the page says so in its own words', (t) => {
  const attack = '<img src=x onerror=alert(1)>';
  const refused = [
    roadsFile('TX'), roadsFile(attack), roadsFile('AR', [[1, SHORT], [1, 'qseT']]), roadsFile('AR', [[1, attack]]),
    roadsFile('AR', [[attack, SHORT]]), { ...roadsFile('AR'), schemaVersion: attack }, { ...roadsFile('AR'), lines: attack }, attack, undefined,
  ];
  for (const file of refused) {
    const warn = t.mock.method(console, 'warn', () => {});
    const { page, container, finish, tick, note, key, said, roads } = visit('', { zoom: 9 });
    tick();
    finish(page.scripts[0], file);
    assert.deepEqual(roads(), []);
    assert.equal(page.drawOrder.filter(isRoad).length, 0);
    assert.equal(note(), FAILED);
    assert.deepEqual(key(), [], 'no road is on the map, so the key names none');
    assert.deepEqual(said, ['Loading roads for Arkansas.', FAILED]);
    assert.deepEqual(elementsIn(container).map(({ tagName }) => tagName), BARE_BAR, 'no element was made from the file');
    assert.equal(warn.mock.callCount(), 1);
    assert.doesNotMatch(String(warn.mock.calls[0].arguments), /<img/);
    assert.equal(globalThis.TORNADO_ROADS, null);
    warn.mock.restore();
  }
});

test('what another file left behind is never taken for the roads of this state', (t) => {
  t.mock.method(console, 'warn', () => {});
  globalThis.TORNADO_ROADS = roadsFile('AR'); // sound, but not what this try loaded
  const { page, tick, finish, roads, note } = visit('', { zoom: 9 });
  tick();
  finish(page.scripts[0]); // the script ran and set nothing
  assert.deepEqual(roads(), []);
  assert.equal(note(), FAILED);
});

test('a missing file is said once, the map stays as it was, and using the box again tries again', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const visited = visit('', { zoom: 9 });
  const { page, tick, fail, finish, note, said, paths, box } = visited;
  const before = [...page.drawOrder];
  tick();
  fail(page.scripts[0]);
  page.moveTo(9.5);
  page.moveTo(3);
  assert.equal(note(), `${FAILED} Zoom in to see roads.`);
  page.moveTo(9);
  assert.equal(note(), FAILED);
  assert.deepEqual(said, ['Loading roads for Arkansas.', FAILED, 'Zoom in to see roads.'], 'the failure is said once, however the map moves');
  assert.equal(page.scripts.length, 1, 'no try after try while the map moves');
  assert.equal(warn.mock.callCount(), 1);
  assert.deepEqual(page.drawOrder.filter(isRoad), []);
  for (const layer of before) assert.ok(page.drawOrder.includes(layer), 'the areas and the path are still there');
  assert.equal(box.checked, true);

  tick(false);
  assert.equal(note(), '');
  tick();
  assert.deepEqual(paths(), ['assets/data/roads-ar.js', 'assets/data/roads-ar.js']);
  assert.equal(note(), 'Loading roads for Arkansas.');
  finish(page.scripts[1], roadsFile('AR'));
  assert.deepEqual(kindsShown(visited), [1, 2, 3, 4]);
  assert.equal(note(), '');
});

test('unticking takes every road off the map and stops listening; ticking again loads nothing', () => {
  const visited = visitWithRoads({ zoom: 9 });
  const { page, tick, roads, note, statuses } = visited;
  const layers = roads();
  const listening = page.map.listenerCount('moveend');
  tick(false);
  assert.deepEqual(page.drawOrder.filter(isRoad), []);
  assert.ok(layers.every(({ onMap }) => !onMap));
  assert.equal(page.map.listenerCount('moveend'), listening - 1);
  assert.deepEqual([statuses.at(-1).on, note()], [false, '']);
  page.moveTo(10);
  assert.deepEqual(page.drawOrder.filter(isRoad), []);

  tick();
  assert.deepEqual(new Set(roads()), new Set(layers), 'the same layers, not made again');
  assert.equal(page.scripts.length, 1);
  assert.equal(page.map.listenerCount('moveend'), listening);
});

test('a file that arrives after the box was unticked is kept but not drawn', () => {
  const visited = visit('', { zoom: 9 });
  const { page, tick, finish, roads } = visited;
  tick();
  tick(false);
  finish(page.scripts[0], roadsFile('AR'));
  assert.deepEqual(roads(), []);
  tick();
  assert.deepEqual(kindsShown(visited), [1, 2, 3, 4]);
  assert.equal(page.scripts.length, 1);
});

test('other colors repaint the roads, on the map or not', () => {
  const visited = visitWithRoads({ zoom: 9 });
  const { page, dashboardMap, roads } = visited;
  const layers = roads();
  const colors = () => layers.map((road) => [roadKind(road), road.options.color]).sort();
  page.moveTo(6); // only the interstates stay on the map
  Object.assign(palette, { road: 'other gray', interstate: 'other color' });
  dashboardMap.restyle();
  Object.assign(palette, { road: 'road gray', interstate: 'interstate color' });
  assert.deepEqual(colors(), [[1, 'other color'], [2, 'other gray'], [3, 'other gray'], [4, 'other gray']]);
  dashboardMap.restyle();
  assert.deepEqual(colors(), [[1, 'interstate color'], [2, 'road gray'], [3, 'road gray'], [4, 'road gray']]);
});

test('a failure in the roads code costs the roads and not the map: it is said by the box, and the lines come off', (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const breakable = ['roadWidth', 'roadClassesAt', 'stateOfPlace'];
  const real = Object.fromEntries(breakable.map((name) => [name, Core[name]]));
  const breakIt = (name) => { Core[name] = () => { throw new Error(`${name} broke`); }; };
  const scope = () => Core.createScopes(sampleData())(Core.shownState());
  const gone = 'The roads could not be shown. The rest of the page still works.';
  try {
    // While the map moves: the lines are restyled for the new zoom, and that fails.
    const moved = visitWithRoads({ zoom: 9 });
    moved.page.moveTo(9.2); // the city outlines come with the first move
    const others = moved.page.drawOrder.filter((layer) => !isRoad(layer));
    assert.equal(moved.roads().length, 4);
    breakIt('roadWidth');
    assert.doesNotThrow(() => moved.page.moveTo(10.5));
    assert.equal(moved.container.textContent, gone);
    assert.deepEqual(moved.roads(), [], 'no line is left behind at a zoom it no longer follows');
    assert.deepEqual(moved.page.drawOrder, others, 'the areas and the path are as they were');
    assert.doesNotThrow(() => {
      moved.page.moveTo(12);
      moved.show(scope());
      moved.dashboardMap.restyle();
      moved.dashboardMap.showRoads(false);
    });
    assert.deepEqual(moved.roads(), []);
    assert.equal(errors.mock.callCount(), 1, 'said once');
    Object.assign(Core, real);

    // At the tick itself, be it while the roads are set up or while they are first shown,
    // at the arrival of the file, and when the colors change.
    const setUp = visit('', { zoom: 9 });
    breakIt('stateOfPlace');
    assert.doesNotThrow(() => setUp.tick());
    assert.equal(setUp.container.textContent, gone);
    Object.assign(Core, real);
    assert.doesNotThrow(() => setUp.page.moveTo(9.5));
    assert.deepEqual([setUp.roads(), setUp.page.scripts], [[], []]);

    const ticked = visit('', { zoom: 9 });
    breakIt('roadClassesAt');
    assert.doesNotThrow(() => ticked.tick());
    assert.equal(ticked.container.textContent, gone);
    Object.assign(Core, real);

    const arriving = visit('', { zoom: 9 });
    arriving.tick();
    breakIt('roadWidth');
    assert.doesNotThrow(() => arriving.finish(arriving.page.scripts[0], roadsFile('AR')));
    assert.deepEqual([arriving.container.textContent, arriving.roads()], [gone, []]);
    Object.assign(Core, real);

    const recolored = visitWithRoads({ zoom: 9 });
    breakIt('roadWidth');
    assert.doesNotThrow(() => recolored.dashboardMap.restyle());
    assert.deepEqual([recolored.container.textContent, recolored.roads()], [gone, []]);
    assert.equal(errors.mock.callCount(), 5);
  } finally {
    Object.assign(Core, real);
  }
});

test('a state with no county in view has no roads loaded or drawn', () => {
  const visited = visit('', { zoom: 9, view: [30, -80, 31, -79] });
  const { page, tick, finish, note } = visited;
  tick();
  assert.deepEqual([page.scripts.length, note()], [0, '']);
  page.moveTo(9, [34.3, -92.9, 34.5, -92.7]); // between the sample's counties
  assert.equal(page.scripts.length, 0);
  page.moveTo(9, [34.9, -92.2, 36, -91]); // the corner of one county
  assert.equal(page.scripts.length, 1);
  finish(page.scripts[0], roadsFile('AR'));
  assert.deepEqual(kindsShown(visited), [1, 2, 3, 4]);
  page.moveTo(9, [30, -80, 31, -79]);
  assert.deepEqual(kindsShown(visited), []);
});
