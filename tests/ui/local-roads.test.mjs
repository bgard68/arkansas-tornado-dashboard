// The files with every road of a county: which path is asked for, what shows at which zoom, and
// that a damaged or hostile file is refused as a whole.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, SCRIPT_URL } from './helpers/load-core.mjs';

const HOME = '05143';
const file = (changes = {}) => ({
  schemaVersion: 1, county: HOME, source: { name: 'made up' }, names: ['Main St', 'Oak Dr'],
  lines: [[1, 0, SHORT], [4, 1, SHORT], [5, 2, SHORT], [5, 0, SHORT]], ...changes,
});
/** Packs whole hundred-thousandths of a degree, as scripts/lib/roads.mjs does. */
function pack(points) {
  let text = '';
  let [lat, lon] = [0, 0];
  for (const point of points) {
    for (const change of [point[0] - lat, point[1] - lon]) {
      let rest = change < 0 ? -2 * change - 1 : 2 * change;
      while (rest >= 32) {
        text += String.fromCharCode((rest % 32) + 32 + 63);
        rest = Math.floor(rest / 32);
      }
      text += String.fromCharCode(rest + 63);
    }
    [lat, lon] = point;
  }
  return text;
}
const SHORT = pack([[3_600_000, -9_400_000], [3_600_123, -9_400_456]]);
const zigzag = (length) => pack(Array.from({ length }, (_, i) => [3_600_000 + (i % 2) * 50, -9_400_000 + i]));
const refused = (data) => Core.readLocalRoads(data, HOME);

test('a sound file is unpacked by kind of road, with five decimals and the name of each road', () => {
  const { ok, byClass } = Core.readLocalRoads(file({ lines: [[4, 1, SHORT], [5, 2, SHORT], [5, 0, SHORT]] }), HOME);
  assert.equal(ok, true);
  assert.deepEqual([...byClass].map(([id, lines]) => [id, lines.length]), [[1, 0], [2, 0], [3, 0], [4, 1], [5, 2]]);
  assert.deepEqual(byClass.get(5).map(({ name }) => name), ['Oak Dr', '']);
  assert.deepEqual(byClass.get(4), [{ name: 'Main St', points: [[36, -94], [36.00123, -94.00456]] }]);
});

test('a file that is damaged, hostile or about another county is refused as a whole', () => {
  const outside = pack([[4_000_000, -9_400_000], [3_600_000, -9_400_000]]);
  const cases = [
    [null, /did not load/], ['text', /did not load/], [file({ schemaVersion: 2 }), /unknown format/],
    [file({ county: '05007' }), /another county/], [file({ county: undefined }), /another county/],
    [file({ names: 'Main St' }), /no list of names/], [file({ names: Array(20_001).fill('A') }), /no list of names/],
    [file({ names: ['Main St', 7] }), /name 2 is damaged/], [file({ names: ['', 'Oak Dr'] }), /name 1 is damaged/],
    [file({ names: ['x'.repeat(81), 'Oak Dr'] }), /name 1 is damaged/], [file({ names: ['Main\nSt', 'Oak Dr'] }), /name 1 is damaged/],
    [file({ names: ['Main \u202ESt', 'Oak Dr'] }), /name 1 is damaged/], [file({ names: [{ toString: () => 'Main St' }, 'Oak Dr'] }), /name 1 is damaged/],
    [file({ lines: [] }), /no list of roads/], [file({ lines: 'x' }), /no list of roads/], [file({ lines: Array(50_001).fill([5, 0, SHORT]) }), /no list of roads/],
    [file({ lines: [[5, 0, SHORT], [6, 0, SHORT]] }), /road 2 is damaged/], [file({ lines: [['5', 0, SHORT]] }), /road 1 is damaged/],
    [file({ lines: [[5, 3, SHORT]] }), /road 1 is damaged/], [file({ lines: [[5, -1, SHORT]] }), /road 1 is damaged/],
    [file({ lines: [[5, 0.5, SHORT]] }), /road 1 is damaged/], [file({ lines: [[5, '__proto__', SHORT]] }), /road 1 is damaged/],
    [file({ lines: [[5, 0, '']] }), /road 1 is damaged/], [file({ lines: [[5, 0, `${SHORT}~`]] }), /road 1 is damaged/],
    [file({ lines: [[5, 0, 42]] }), /road 1 is damaged/], [file({ lines: [null] }), /road 1 is damaged/], [file({ lines: [[5, 0, outside]] }), /road 1 is damaged/],
    [file({ lines: [[5, 0, pack([[3_600_000, -9_400_000], [4_000_000, -9_400_000]])]] }), /road 1 is damaged/], [file({ lines: [[5, 0, zigzag(5_001)]] }), /road 1 is damaged/],
  ];
  for (const [data, reason] of cases) {
    const result = refused(data);
    assert.deepEqual([result.ok, 'byClass' in result], [false, false], String(reason));
    assert.match(result.problem, reason);
  }
  assert.equal(refused(file({ lines: [[5, 0, zigzag(5_000)]] })).ok, true, 'as long as a road may be');
  assert.equal(refused(file()).ok, true, 'the file that the cases were made from is sound');
});

test('only a county of Arkansas has a file, whatever is asked for', () => {
  assert.equal(Core.localRoadsPath('05143'), 'assets/local-roads/05143.js');
  for (const id of ['48001', '5143', '051433', '05143.js', '../05143', '05/../x', 'https://example.com', SCRIPT_URL, '', '05 43', '05143\n']) {
    assert.equal(Core.localRoadsPath(id), null, id);
  }
  const state = (code) => Core.STATES.find((each) => each.code === code);
  assert.deepEqual([Core.hasLocalRoads(state('AR')), Core.hasLocalRoads(Core.ALL_STATES), Core.hasLocalRoads(state('TX'))], [true, true, false]);
});

test('local roads show from zoom 11.5, and closer than zoom 13 the main roads come from the same file', () => {
  const kinds = (zoom) => Core.localClassesAt(zoom).map(({ id }) => id);
  for (const [zoom, expected] of [[11.4, []], [11.5, [5]], [115 * 0.1, [5]], [13, [5]], [130 * 0.1, [5]], [13.1, [1, 2, 3, 4, 5]], [16, [1, 2, 3, 4, 5]], [16.1, []]]) {
    assert.deepEqual(kinds(zoom), expected, `zoom ${zoom}`);
    // At no zoom does a main road come from both files or, in a county with a file, from none.
    if (zoom >= 11.5 && zoom <= 16) assert.equal(Core.roadClassesAt(zoom).length + kinds(zoom).length, 5, `zoom ${zoom}`);
  }
});

test('every road is thinner than the thinnest path this close, and a local road the thinnest of all', () => {
  const thinnest = Math.min(...Core.EF_LEVELS.map((ef) => Core.pathWidth(ef, Core.zoomTier(12))));
  for (const zoom of [11.5, 12.9, 13.1, 14.5, 16]) {
    const [interstate, highway, state, other, local] = [...Core.ROAD_CLASSES, Core.LOCAL_ROAD].map((kind) => Core.localRoadWidth(kind, zoom));
    assert.ok(thinnest > interstate && interstate === highway && highway > state && state === other && other > local, `zoom ${zoom}`);
  }
});

test('the words beside the box say what is missing, and always that paths are approximate', () => {
  const CAUTION = 'Paths are approximate: do not read them to the street.';
  const notes = (local, zoom = 14, failed = []) => Core.roadsNotes({ on: true, zoom, loading: [], failed, local: { inView: true, loading: [], failed: [], ...local } });
  assert.deepEqual(notes({}), { failure: '', hint: CAUTION });
  assert.deepEqual(notes({}, 12), { failure: '', hint: CAUTION });
  assert.equal(notes({ loading: ['Benton County'] }).hint, `Loading local roads. ${CAUTION}`);
  assert.equal(notes({ loading: ['Benton County'] }, 12).hint, CAUTION, 'the main roads are there: nothing seems to be missing');
  assert.equal(notes({ isBesideOthers: true }).hint, `Only Arkansas has roads this close. ${CAUTION}`);
  assert.equal(notes({ inView: false }).hint, 'Roads are hidden this close: paths are not exact to the street.');
  const AGAIN = 'could not be loaded. Switch Roads off and on to try again.';
  assert.equal(notes({ failed: ['Benton County'] }).failure, `Local roads for Benton County ${AGAIN}`);
  assert.equal(notes({ failed: ['Benton County', 'Washington County'] }).failure, `Local roads for 2 counties ${AGAIN}`);
  assert.equal(notes({ failed: ['Benton County'] }, 12, ['Arkansas']).failure, `Roads for Arkansas ${AGAIN}`, 'the larger loss is the one that is said');
  const key = Core.roadsKey([...Core.ROAD_CLASSES, Core.LOCAL_ROAD], 3, 14);
  assert.deepEqual(key.map(({ text, height }) => [text, height]),
    [['Interstates', 2.5], ['U.S. highways', 2.5], ['State highways and other main roads', 2], ['Local roads', 1]]);
});
