// Which roads show at a zoom level, how thick they are, and what the words beside the switch say.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';

const kindsAt = (zoom) => Core.roadClassesAt(zoom).map(({ id }) => id);
const kind = (wanted) => Core.ROAD_CLASSES.find(({ id }) => id === wanted);
// Every tier a zoom level can fall in, found by asking: a tier added to path-width.js is one more here.
const TIERS = [...new Set([...Array.from({ length: 401 }, (_, at) => at * 0.05), Number.MAX_VALUE].map(Core.zoomTier))];

test('interstates show from zoom 4, U.S. highways from 6.5, every road from 8.5, and none closer than 13', () => {
  const expected = [[3.9, []], [4, [1]], [6.4, [1]], [6.5, [1, 2]], [8.4, [1, 2]], [8.5, [1, 2, 3, 4]], [10.5, [1, 2, 3, 4]], [11, [1, 2, 3, 4]],
    [13, [1, 2, 3, 4]], [13.1, []], [14, []]];
  for (const [zoom, kinds] of expected) assert.deepEqual(kindsAt(zoom), kinds, `zoom ${zoom}`);
  assert.deepEqual([3, 3.9, 4, 8.4, 11, 13, 13.1, 14].map(Core.roadsRange), ['far', 'far', 'shown', 'shown', 'shown', 'shown', 'close', 'close']);
});

test('a zoom level worked out in steps of 0.1 counts as the level it stands for', () => {
  // What Leaflet hands over with zoomSnap 0.1: a count of steps times 0.1.
  const stepped = (tenths) => tenths * 0.1;
  assert.deepEqual([stepped(66), stepped(111), stepped(131)], [6.6000000000000005, 11.100000000000001, 13.100000000000001], 'not 6.6, 11.1 and 13.1');
  const expected = [[39, []], [40, [1]], [64, [1]], [65, [1, 2]], [84, [1, 2]], [85, [1, 2, 3, 4]], [130, [1, 2, 3, 4]], [131, []]];
  for (const [tenths, kinds] of expected) assert.deepEqual(kindsAt(stepped(tenths)), kinds, `${tenths} steps`);
  assert.deepEqual([39, 40, 130, 131].map((tenths) => Core.roadsRange(stepped(tenths))), ['far', 'shown', 'shown', 'close']);
  // A hair off a limit, either way, is the limit: the same error would otherwise hide a kind of road at its own zoom.
  const hair = 4e-15;
  for (const { id, fromZoom } of Core.ROAD_CLASSES) assert.ok(kindsAt(fromZoom - hair).includes(id), `kind ${id}`);
  assert.equal(Core.roadsRange(Core.ROADS_MAX_ZOOM + hair), 'shown');
  assert.deepEqual(kindsAt(Core.ROADS_MAX_ZOOM + hair), [1, 2, 3, 4]);
  const hint = (zoom) => Core.roadsNotes({ on: true, zoom, loading: [], failed: [] }).hint;
  assert.equal(hint(Core.ROADS_CAUTION_ZOOM - hair), hint(Core.ROADS_CAUTION_ZOOM));
  assert.notEqual(hint(Core.ROADS_CAUTION_ZOOM), '');
});

test('the limits are those of the list of roads, not a second copy of them', () => {
  const first = Math.min(...Core.ROAD_CLASSES.map(({ fromZoom }) => fromZoom));
  assert.equal(Core.roadsRange(first), 'shown');
  assert.equal(Core.roadsRange(first - 0.1), 'far');
  assert.equal(Core.roadsRange(Core.ROADS_MAX_ZOOM), 'shown');
  assert.equal(Core.roadsRange(Core.ROADS_MAX_ZOOM + 0.1), 'close');
  for (const { id, fromZoom } of Core.ROAD_CLASSES) {
    assert.ok(kindsAt(fromZoom).includes(id) && !kindsAt(fromZoom - 0.1).includes(id), `kind ${id}`);
  }
});

test('in every zoom tier a road is thinner than the thinnest path, and a main road wider than the rest', () => {
  assert.ok(TIERS.length >= 4, `tiers ${TIERS}`);
  for (const tier of TIERS) {
    const thinnest = Math.min(...Core.EF_LEVELS.map((ef) => Core.pathWidth(ef, tier)));
    const [major, other] = [Core.roadWidth(true, tier), Core.roadWidth(false, tier)];
    assert.ok(Number.isFinite(major) && Number.isFinite(other), `tier ${tier} has widths`);
    assert.ok(major < thinnest, `tier ${tier}: ${major} against ${thinnest}`);
    assert.ok(other > 0 && other < major, `tier ${tier}`);
  }
  assert.equal(Core.roadWidth(true), Core.roadWidth(true, 1));
});

test('the widths are those of the design review: as strong as a path allows from far, wider when closer', () => {
  assert.deepEqual(TIERS.map((tier) => [Core.roadWidth(true, tier), Core.roadWidth(false, tier)]), [[0.7, 0.25], [1.2, 0.75], [1.75, 1], [2.5, 1.25]]);
  // The map of Arkansas opens in the second tier on a desktop. All states and small screens open in the
  // first, where the thinnest path is 0.75 pixels wide and a road has to stay below that.
  assert.equal(Core.zoomTier(Math.min(...Core.ROAD_CLASSES.map(({ fromZoom }) => fromZoom))), 0);
  assert.ok(Core.roadWidth(true, 1) >= 1, 'an interstate is a whole pixel wide where the map of Arkansas opens');
  assert.ok(Core.roadWidth(true, 0) >= 0.7, 'and close to it from further out');
});

const notes = (status) => Core.roadsNotes({ on: true, zoom: 9, loading: [], failed: [], ...status });
const CAUTION = 'Paths are approximate: do not read them to the street.';
const HIDDEN = 'Roads are hidden this close: paths are not exact to the street.';

test('the note says what the zoom does to the roads, and nothing when every road is simply there or the switch is off', () => {
  assert.deepEqual(notes({}), { failure: '', hint: '' });
  const expected = [
    [3, 'Zoom in to see roads.'], [3.9, 'Zoom in to see roads.'],
    [4, 'Interstates only at this zoom. Zoom in for more roads.'], [6.4, 'Interstates only at this zoom. Zoom in for more roads.'],
    [6.5, 'Interstates and U.S. highways only at this zoom. Zoom in for more roads.'], [8.4, 'Interstates and U.S. highways only at this zoom. Zoom in for more roads.'],
    [8.5, ''], [10.9, ''], [11, CAUTION], [12, CAUTION], [13, CAUTION], [13.1, HIDDEN], [14, HIDDEN],
  ];
  for (const [zoom, hint] of expected) assert.deepEqual(notes({ zoom }), { failure: '', hint }, `zoom ${zoom}`);
  assert.deepEqual(Core.roadsNotes({ on: false, zoom: 6, loading: ['Texas'], failed: ['Texas'] }), { failure: '', hint: '' });
});

test('the note about fewer roads names the kinds that the list of roads gives at that zoom', () => {
  const [, usHighway, stateHighway] = Core.ROAD_CLASSES;
  const before = [usHighway.fromZoom, stateHighway.fromZoom];
  try {
    usHighway.fromZoom = 7;
    assert.equal(notes({ zoom: 7.5 }).hint, 'Interstates and U.S. highways only at this zoom. Zoom in for more roads.');
    stateHighway.fromZoom = 7.5;
    assert.equal(notes({ zoom: 7.5 }).hint, 'Interstates, U.S. highways and state highways only at this zoom. Zoom in for more roads.');
    // A kind that starts closer than the caution does: both notes are true, and both are said.
    stateHighway.fromZoom = 12;
    assert.equal(notes({ zoom: 11.5 }).hint, `Interstates, U.S. highways and other main roads only at this zoom. Zoom in for more roads. ${CAUTION}`);
  } finally {
    [usHighway.fromZoom, stateHighway.fromZoom] = before;
  }
  assert.equal(notes({ zoom: 6 }).hint, 'Interstates only at this zoom. Zoom in for more roads.');
});

test('the note names the states that are loading, and a failure the one state that failed, or how many', () => {
  assert.equal(notes({ loading: ['Texas'] }).hint, 'Loading roads for Texas.');
  assert.equal(notes({ loading: ['Texas', 'Oklahoma'] }).hint, 'Loading roads for Texas and Oklahoma.');
  assert.equal(notes({ loading: ['Texas', 'Oklahoma', 'Louisiana'] }).hint, 'Loading roads for Texas, Oklahoma and Louisiana.');
  assert.equal(notes({ loading: ['Texas', 'Oklahoma', 'Louisiana', 'Missouri'] }).hint, 'Loading roads for 4 states.');
  assert.equal(notes({ zoom: 12, loading: ['Texas'] }).hint, 'Loading roads for Texas.', 'first the loading, then the caution');
  assert.equal(notes({ zoom: 3.9, loading: ['Texas'] }).hint, 'Zoom in to see roads.');
  assert.equal(notes({ zoom: 13.1, loading: ['Texas'] }).hint, HIDDEN);
  const failure = (names) => `Roads for ${names} could not be loaded. Switch Roads off and on to try again.`;
  assert.equal(notes({ failed: ['Oklahoma'] }).failure, failure('Oklahoma'));
  assert.equal(notes({ failed: ['Texas', 'Tennessee'] }).failure, failure('2 states'));
  assert.equal(notes({ failed: Core.STATES.map(({ name }) => name) }).failure, failure('7 states'));
  assert.deepEqual(notes({ zoom: 13.1, failed: ['Texas'] }), { failure: failure('Texas'), hint: HIDDEN });
  assert.deepEqual(notes({ zoom: 12, failed: ['Texas'] }), { failure: failure('Texas'), hint: CAUTION });
});

test('the key names the kinds of road on the map, one entry for each look, with a sample that can be seen', () => {
  const all = Core.ROAD_CLASSES;
  assert.deepEqual(Core.roadsKey(all, 2), [
    { text: 'Interstates', height: 1.75, interstate: true }, { text: 'U.S. highways', height: 1.75, interstate: false },
    { text: 'State highways and other main roads', height: 1, interstate: false },
  ]);
  assert.deepEqual(Core.roadsKey(all, 3).map(({ height }) => height), [2.5, 2.5, 1.25]);
  assert.deepEqual(Core.roadsKey([kind(1)], 1), [{ text: 'Interstates', height: 1.2, interstate: true }]);
  assert.deepEqual(Core.roadsKey([kind(2), kind(4)], 1), [{ text: 'U.S. highways', height: 1.2, interstate: false }, { text: 'Other main roads', height: 1, interstate: false }]);
  assert.deepEqual(Core.roadsKey([kind(3)], 2), [{ text: 'State highways', height: 1, interstate: false }]);
  assert.deepEqual(Core.roadsKey([], 2), []);
  for (const tier of TIERS) {
    for (const { height } of Core.roadsKey(all, tier)) assert.ok(height >= 1, `tier ${tier}: a sample ${height} pixels high`);
    assert.deepEqual(Core.roadsKey(all, tier).map(({ height }) => height), [true, true, false].map((major) => Math.max(1, Core.roadWidth(major, tier))));
  }
});
