// The roads of single counties on the page: loaded only for counties in view and only when the
// zoom asks for them, below the roads of the state, with their names, and gone when they should be.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn } from './helpers/fake-dom.mjs';
import { openPage } from './helpers/fake-map.mjs';
import { sampleData } from './helpers/load-core.mjs';
import { CAUTION, Core, UI, createRoadsPage, isRoad, roadsFile, roadsFileWithNumbers } from './helpers/roads-sample.mjs';
import { sampleFor } from './helpers/state-sample.mjs';

await import('../../assets/js/map-street.js');

// The counties of the sample: Clark 05019, Johnson 05071 and Pulaski 05119.
const CLARK = [33.9, -93.3, 34, -93.2];
const PULASKI = [34.7, -92.4, 34.8, -92.3];
const BOTH = [34, -93.1, 34.7, -92.5];
const LOCAL = 'local-roads/';

/** Packs hundred-thousandths of a degree, as scripts/lib/roads.mjs does. */
const packed = (points) => {
  let [text, lat, lon] = ['', 0, 0];
  for (const point of points) {
    for (const change of [point[0] - lat, point[1] - lon]) {
      let rest = change < 0 ? -2 * change - 1 : 2 * change;
      for (; rest >= 32; rest = Math.floor(rest / 32)) text += String.fromCharCode((rest % 32) + 95);
      text += String.fromCharCode(rest + 63);
    }
    [lat, lon] = point;
  }
  return text;
};
/** A street from west to east through the middle of a view of a tenth of a degree. */
const across = (lat, lon) => packed([[lat, lon], [lat, lon + 8_000]]);
const countyFile = (county, at = [3_475_000, -9_239_000]) => ({
  schemaVersion: 1, county, source: { name: 'made up' }, names: ['Main St', 'Oak Dr', 'State Hwy 5'],
  lines: [[1, 0, across(at[0] + 2_000, at[1])], [3, 3, across(at[0] - 2_000, at[1])], [4, 1, across(...at)], [5, 2, across(at[0] + 1_000, at[1])], [5, 0, across(at[0] - 1_000, at[1])]],
});

function visit({ search = '', zoom = 12, view = PULASKI, scale = 5000, stateFile = roadsFile('AR'), data = sampleData() } = {}) {
  globalThis.location = { search };
  const code = Core.stateFromQuery(search);
  Core.showState(code);
  const page = openPage({ zoom, view, scale });
  const scope = Core.createScopes(code === 'AR' ? data : sampleFor(code))(Core.shownState());
  const visited = createRoadsPage(page, scope);
  visited.tick();
  const [first] = page.scripts;
  if (stateFile !== null && first?.attributes.get('src') === 'assets/data/roads-ar.js') visited.finish(first, stateFile);
  const local = () => page.scripts.filter((script) => script.attributes.get('src').includes(LOCAL));
  return {
    ...visited, page, scope, local,
    localPaths: () => local().map((script) => script.attributes.get('src')),
    /** The browser has run a county's script: `file` is what it left behind. */
    arrive(script, file) {
      globalThis.TORNADO_LOCAL_ROADS = file;
      script.listeners.get('load')();
    },
    streets: () => elementsIn(page.pane('streets')).filter(({ tagName }) => tagName === 'span').map(({ textContent }) => textContent),
    weights: () => visited.roads().map(({ options }) => options.weight),
  };
}
/** The same with the file of Pulaski County there. */
function visitWithCounty(options) {
  const visited = visit(options);
  visited.arrive(visited.local()[0], countyFile('05119'));
  return visited;
}

test('a county is loaded when it is in view and the zoom asks for local roads, and only then', () => {
  const { page, localPaths } = visit({ zoom: 11.4 });
  assert.deepEqual(localPaths(), []);
  page.moveTo(11.5);
  assert.deepEqual(localPaths(), ['assets/local-roads/05119.js']);
  page.moveTo(12, CLARK);
  assert.deepEqual(localPaths(), ['assets/local-roads/05119.js', 'assets/local-roads/05019.js']);
  page.moveTo(14, BOTH);
  assert.equal(localPaths().length, 2, 'no file is asked for twice');
  page.moveTo(12, [30, -80, 31, -79]);
  assert.equal(localPaths().length, 2, 'no county there');
});

test('nothing is loaded for another state, nor with the box unticked', () => {
  assert.deepEqual(visit({ search: '?state=TX', view: [25, -107, 37, -93] }).localPaths(), []);
  const visited = visit({ zoom: 9 });
  visited.tick(false);
  visited.page.moveTo(14);
  assert.deepEqual(visited.localPaths(), []);
});

test('up to zoom 13 the local roads lie below the main roads of the state; closer, all come from the county', () => {
  const visited = visitWithCounty({ zoom: 12 });
  const { page, roads, key, note } = visited;
  const colors = () => roads().map(({ options, points }) => [options.color, points.length]);
  assert.deepEqual(colors()[0], ['road gray', 2], 'the two local roads first: they are the lowest');
  assert.equal(colors().length, 5);
  assert.deepEqual(key(), ['Interstates', 'U.S. highways', 'State highways and other main roads', 'Local roads']);
  assert.equal(note(), CAUTION);
  const kinds = page.drawOrder.map((layer) => (isRoad(layer) ? 'road' : layer.kind));
  assert.ok(kinds.lastIndexOf('area') < kinds.indexOf('road') && kinds.lastIndexOf('road') < kinds.indexOf('path'), 'above the areas, below the paths');

  page.moveTo(13.1);
  assert.deepEqual(colors().map(([, lines]) => lines), [2, 1, 1, 1], 'the four kinds of the county, the local roads lowest');
  assert.equal(colors().filter(([color]) => color === 'interstate color').length, 1);
  assert.deepEqual(roads().at(-1).points[0].map(([lat]) => lat), [34.77, 34.77], 'five decimals of a degree, unpacked');
  assert.equal(note(), CAUTION, 'the caution stays');
  page.moveTo(13);
  assert.equal(colors().length, 5);
  page.moveTo(11);
  assert.equal(colors().length, 4, 'the local roads are gone');
  assert.equal(visited.local().length, 1);
});

test('lines get thicker as the map comes closer', () => {
  const { page, weights } = visitWithCounty({ zoom: 12 });
  const local = () => weights()[0];
  const seen = [12, 13.5, 15].map((zoom) => { page.moveTo(zoom); return local(); });
  assert.deepEqual(seen, [12, 13.5, 15].map((zoom) => Core.localRoadWidth(Core.LOCAL_ROAD, zoom)));
  assert.equal(new Set(seen).size, 3);
});

test('names are written from zoom 14 on, for streets and roads without a sign, as text and not as markup', () => {
  assert.equal(Core.STREET_NAMES_FROM_ZOOM, 14);
  const { page, streets, arrive, local } = visit({ zoom: 14 });
  assert.deepEqual(streets(), []);
  assert.equal(page.pane('streets').attributes.get('aria-hidden'), 'true');
  const hostile = '<img src=x onerror=alert(1)>';
  arrive(local()[0], { ...countyFile('05119'), names: ['Main St', hostile, 'State Hwy 5'] });
  assert.deepEqual(streets(), ['Main St', hostile], 'the state highway has a sign for its number');
  const [node] = page.pane('streets').children;
  assert.match(node.children[0].style.transform, /^translate\(-50%, -50%\) rotate\(-?\d\.\d{3}rad\)$/);
  assert.equal(elementsIn(page.pane('streets')).some(({ tagName }) => tagName === 'img'), false);
  page.moveTo(13.9);
  assert.deepEqual(streets(), []);
  page.moveTo(14);
  assert.equal(streets().length, 2);
});

test('a route sign stays when the map is closer than the roads of the state go, and no name covers it', () => {
  const stateFile = roadsFileWithNumbers('AR', [[3, 5, 34.75, -92.35]]);
  const visited = visit({ zoom: 13, stateFile });
  const signs = () => visited.page.pane('routes').children.length;
  assert.equal(signs(), 1);
  visited.page.moveTo(14);
  assert.equal(signs(), 1, 'its road stays until the county is there');
  visited.arrive(visited.local()[0], countyFile('05119'));
  assert.equal(signs(), 1);
  assert.deepEqual(visited.streets(), ['Oak Dr'], 'the sign stands on Main St');
  visited.tick(false);
  assert.equal(signs(), 0, 'and it goes with the switch');
  visited.page.moveTo(10);
  assert.equal(signs(), 0);
  visited.tick();
  assert.equal(signs(), 1);
  visited.page.moveTo(14);
  visited.dashboardMap.showStreetMap(true);
  assert.deepEqual([signs(), visited.streets(), visited.roads()], [0, [], []], 'nor does it stand on the street map');
});

test('a file that is missing, damaged or about another county is said beside the box, and tried again only with the switch', (t) => {
  const warnings = t.mock.method(console, 'warn', () => {});
  const FAILED = 'Local roads for Pulaski County could not be loaded. Switch Roads off and on to try again.';
  for (const end of [
    ({ fail, local }) => fail(local()[0]), ({ arrive, local }) => arrive(local()[0], undefined),
    ({ arrive, local }) => arrive(local()[0], countyFile('05019')), ({ arrive, local }) => arrive(local()[0], { ...countyFile('05119'), lines: [[5, 0, 'x~']] }),
  ]) {
    const visited = visit({ zoom: 12 });
    end(visited);
    assert.equal(visited.note(), `${FAILED} ${CAUTION}`);
    assert.equal(visited.roads().length, 4, 'the roads of the state are still there');
    visited.page.moveTo(14);
    assert.equal(visited.roads().length, 4, 'and stay when the map is closer than they otherwise go');
    assert.equal(visited.roads()[0].options.weight, Core.localRoadWidth(Core.ROAD_CLASSES[3], 14), 'as thick as those they stand in for');
    assert.equal(visited.note(), `${FAILED} ${CAUTION}`);
    visited.page.moveTo(12);
    assert.equal(visited.local().length, 1);
    visited.tick(false);
    visited.tick();
    assert.equal(visited.local().length, 2);
    visited.arrive(visited.local()[1], countyFile('05119'));
    assert.deepEqual([visited.note(), visited.roads().length], [CAUTION, 5]);
  }
  assert.equal(warnings.mock.callCount(), 4);
});

test('two counties that come one after the other are not mixed up, and what a file left is taken away', () => {
  const visited = visit({ zoom: 14, view: BOTH });
  assert.deepEqual(visited.localPaths(), ['assets/local-roads/05019.js', 'assets/local-roads/05119.js']);
  const [clark, pulaski] = visited.local();
  visited.arrive(pulaski, countyFile('05119'));
  assert.equal(globalThis.TORNADO_LOCAL_ROADS, null);
  assert.equal(visited.note(), `Loading local roads. ${CAUTION}`);
  assert.equal(visited.roads().length, 5, 'main roads of the state, local roads of the one county: no main road is there twice');
  visited.arrive(clark, countyFile('05019', [3_400_000, -9_305_000]));
  assert.equal(visited.note(), CAUTION);
  assert.equal(visited.roads().length, 8);
  visited.page.moveTo(14, CLARK);
  assert.equal(visited.roads().length, 4, 'the county out of view is off the map');
});

test('unticking the box takes roads, signs and names away, also when a file comes later', () => {
  const visited = visit({ zoom: 14, view: [34, -93.1, 34.8, -92.3] });
  const [clark, pulaski] = visited.local();
  visited.arrive(pulaski, countyFile('05119'));
  assert.ok(visited.roads().length > 0);
  visited.tick(false);
  assert.deepEqual([visited.roads(), visited.streets(), visited.note(), visited.key()], [[], [], '', []]);
  visited.arrive(clark, countyFile('05019'));
  assert.deepEqual([visited.roads(), visited.streets()], [[], []]);
});

test('a failure in one part takes all roads off the map and leaves the map standing', (t) => {
  t.mock.method(console, 'error', () => {});
  const visited = visitWithCounty({ zoom: 12 });
  const broken = t.mock.method(Core, 'chooseStreetNames', () => { throw new Error('a failure in the names'); });
  assert.doesNotThrow(() => visited.page.moveTo(12.5));
  assert.equal(visited.roads().length, 5, 'no names at this zoom, so nothing failed');
  assert.doesNotThrow(() => visited.page.moveTo(14));
  broken.mock.restore();
  assert.deepEqual([visited.roads(), visited.streets()], [[], []]);
  assert.match(visited.container.textContent, /could not be shown/);
  assert.doesNotThrow(() => visited.page.moveTo(12));
  assert.deepEqual(visited.roads(), []);
});

test('other colors reach the roads of a county too', (t) => {
  const visited = visitWithCounty({ zoom: 14 });
  const read = UI.readPalette;
  t.after(() => { UI.readPalette = read; });
  UI.readPalette = () => ({ ...read(), road: 'other gray', interstate: 'other orange' });
  visited.dashboardMap.restyle();
  assert.deepEqual(new Set(visited.roads().map(({ options }) => options.color)), new Set(['other gray', 'other orange']));
});

test('the map goes closer where every road is there, and no closer than before elsewhere', () => {
  assert.equal(Core.LOCAL_ROADS_MAX_ZOOM, 16);
  const { page } = visit({ zoom: 12 });
  page.moveTo(17);
  assert.equal(page.map.getZoom(), 16);
  const texas = visit({ search: '?state=TX', view: [31, -99, 31.1, -98.9] });
  texas.page.moveTo(17);
  assert.equal(texas.page.map.getZoom(), 14);
});

test('names that are on the map go when a part fails', (t) => {
  t.mock.method(console, 'error', () => {});
  const visited = visitWithCounty({ zoom: 14 });
  assert.equal(visited.streets().length, 2);
  t.mock.method(Core, 'chooseStreetNames', () => { throw new Error('a failure in the names'); });
  visited.page.moveTo(14.1);
  assert.deepEqual([visited.streets(), visited.roads()], [[], []]);
});

test('no street name is written over a tornado path, also when the filters bring another one', () => {
  const visited = visitWithCounty({ zoom: 14 });
  const { scope, show, streets } = visited;
  const [sample] = scope.data.tornadoes;
  const tornado = (...path) => ({ ...sample, ef: 2, path, point: path.length === 1 });
  assert.deepEqual(streets(), ['Main St', 'Oak Dr']);
  show(scope, { tornadoes: [tornado([34.75, -92.39], [34.75, -92.31])] });
  assert.deepEqual(streets(), ['Oak Dr'], 'this one runs along Main St');
  show(scope, { tornadoes: [tornado([34.75, -92.39], [34.75, -92.31]), tornado([34.76, -92.35])] });
  assert.deepEqual(streets(), [], 'and a tornado with one known place lies on Oak Dr');
  show(scope, { tornadoes: [] });
  assert.deepEqual(streets(), ['Main St', 'Oak Dr']);
});

test('a name that is longer than its street is not written', () => {
  const visited = visit({ zoom: 14 });
  visited.arrive(visited.local()[0], { ...countyFile('05119'), names: ['x'.repeat(60), 'Oak Dr', 'State Hwy 5'] });
  assert.deepEqual(visited.streets(), ['Oak Dr'], '60 letters take 420 pixels, the street is 400 long');
});

test('street names are fitted in again when the names of places are written again', (t) => {
  let redraw;
  let taken = [];
  const { createLabels } = UI;
  t.after(() => { UI.createLabels = createLabels; });
  UI.createLabels = (options) => {
    redraw = options.onDraw;
    const labels = createLabels(options);
    return { ...labels, layout: () => ({ ...labels.layout(), taken }) };
  };
  const visited = visitWithCounty({ zoom: 14 });
  assert.equal(visited.streets().length, 2);
  taken = [{ left: 0, right: 500, top: 245, bottom: 255 }]; // a place name now lies along Main St
  redraw();
  assert.deepEqual(visited.streets(), ['Oak Dr']);
});

test('counties long out of view are forgotten and asked for again; those in view never are', () => {
  const data = sampleData();
  // Eighteen counties side by side, a quarter of a degree wide.
  const ids = Array.from({ length: 18 }, (_, i) => `05${String(201 + 2 * i)}`);
  const west = (i) => -94.5 + i * 0.25;
  data.counties = ids.map((fips, i) => ({ fips, name: `Made up ${i}`, polygons: [[[[34, west(i)], [35, west(i)], [35, west(i) + 0.2], [34, west(i) + 0.2], [34, west(i)]]]] }));
  data.places = [];
  const over = (first, last = first) => [34.4, west(first) + 0.05, 34.5, west(last) + 0.15];
  const visited = visit({ data, view: over(0), scale: 1000 });
  const asked = (i) => visited.localPaths().filter((path) => path.includes(ids[i])).length;
  const waiting = (i) => asked(i) > arrived[i];
  const arrived = ids.map(() => 0);
  const arrive = (i) => { arrived[i] += 1; visited.arrive(visited.local().findLast((script) => script.attributes.get('src').includes(ids[i])), countyFile(ids[i], [3_445_000, Math.round(west(i) * 1e5)])); };
  arrive(0);
  for (let i = 1; i < 16; i += 1) {
    visited.page.moveTo(12, over(i));
    arrive(i);
  }
  visited.page.moveTo(12, over(0)); // sixteen are kept, and this one was now seen last
  assert.equal(asked(0), 1);
  visited.page.moveTo(12, over(16));
  arrive(16);
  visited.page.moveTo(12, over(0));
  visited.page.moveTo(12, over(2));
  assert.deepEqual([asked(0), asked(2)], [1, 1], 'still there');
  visited.page.moveTo(12, over(1));
  assert.equal(asked(1), 2, 'the one longest out of view had to go');
  arrive(1);
  visited.page.moveTo(12, over(0, 17));
  for (let i = 0; i < 18; i += 1) if (waiting(i)) arrive(i);
  visited.page.moveTo(12, over(0, 17));
  const before = visited.local().length;
  visited.page.moveTo(12, over(0, 17));
  assert.equal(visited.local().length, before, 'more in view than are kept otherwise: none is asked for again');
  assert.equal(visited.roads().length, 4 + 18);
  visited.page.moveTo(12, [30, -80, 31, -79]);
  assert.equal(visited.roads().length, 0, 'no line is left behind');
});

test('a street name also keeps a little room beside a tornado path', () => {
  const { scope, show, streets } = visitWithCounty({ zoom: 14 });
  const [sample] = scope.data.tornadoes;
  const PIXEL = 1 / 5000; // of a degree, at the scale of these tests
  const halfName = Core.roomAround({ width: 13, height: 13 }, { x: 0, y: 0 }).bottom;
  const beside = (pixels) => {
    const lat = 34.75 - (halfName + Core.pathWidth(5, Core.zoomTier(14)) + pixels) * PIXEL;
    show(scope, { tornadoes: [{ ...sample, ef: 5, path: [[lat, -92.39], [lat, -92.31]], point: false }] });
    return streets().includes('Main St');
  };
  assert.deepEqual([beside(1.5), beside(5)], [false, true]);
});
