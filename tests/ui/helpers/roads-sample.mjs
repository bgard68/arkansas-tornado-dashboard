// A made-up roads file, and a page with the real map, road and switch code on the stand-in map.
import './fake-map.mjs';
import { Core } from './load-core.mjs';
import { fakeDocument } from './fake-dom.mjs';
import { fakeShape } from './fake-map.mjs';

// Without state-data.js: the roads are loaded without the tornado loader.
for (const file of ['dom', 'panel-guard', 'tornado-view', 'map-areas', 'map-state-lines', 'road-files', 'map-route-numbers', 'map-street-names', 'map-roads', 'map-county-roads', 'map-all-roads', 'roads-control', 'map']) {
  await import(`../../../assets/js/${file}.js`);
}
const UI = globalThis.TornadoUI;

/** Two points in Arkansas, packed as scripts/lib/roads.mjs packs them. */
export const SHORT = 'qseT~oiw@gEoK';

/** A sound file with one interstate, two U.S. highways, three state highways and four other roads. */
export const roadsFile = (code, lines = [1, 2, 2, 3, 3, 3, 4, 4, 4, 4].map((kind) => [kind, SHORT])) => ({
  schemaVersion: 1, state: code, source: { name: 'made up' }, lines,
});

/** The same file with route numbers, each [kind, number, lat, lon] as scripts/lib/roads.mjs writes them. */
export const roadsFileWithNumbers = (code, labels) => ({ ...roadsFile(code), labels });

export const palette = {
  land: 'land', border: 'border', stateLine: 'line', stateHighlight: 'bright', city: 'city', cityBorder: 'city border',
  accent: 'accent', warned: 'warned', road: 'road gray', interstate: 'interstate color', dimmed: { land: 'dim land', border: 'dim border', stateLine: 'dim line' },
};
Object.assign(UI, {
  // One path, put on top again whenever the list changes, as the real paths are.
  createPathLayer() {
    const path = fakeShape('path');
    return { show() { path.remove().addTo(); }, select() {}, setTier() {}, restyle() {} };
  },
  // No names, so they take no room. A test of the names loads map-labels.js after this file.
  createLabels: () => ({
    focusOn() {}, setChosen() {}, setSelected() {},
    layout: () => ({ view: { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity }, taken: [], path: [], clearance: 0 }),
  }),
  readPalette: () => ({ ...palette }),
});

/** A road layer holds many lines; a state's border is one line, and has `fill` set. */
export const isRoad = ({ kind, options }) => kind === 'line' && !('fill' in options);
/** The kind of road a layer holds: roadsFile() gives kind 1 one line, kind 2 two, and so on. */
export const roadKind = ({ points }) => points.length;

export const failureText = (names) => `Roads for ${names} could not be loaded. Switch Roads off and on to try again.`;
export const ONLY_INTERSTATES = 'Interstates only at this zoom. Zoom in for more roads.';
export const ONLY_HIGHWAYS = 'Interstates and U.S. highways only at this zoom. Zoom in for more roads.';
export const CAUTION = 'Paths are approximate: do not read them to the street.';
export const HIDDEN = 'Roads are hidden this close: paths are not exact to the street.';
/** The elements of the Roads bar while no road is on the map: the box in its label, then the key and two notes. */
export const BARE_BAR = ['div', 'label', 'input', 'div', 'ul', 'p', 'p'];

/**
 * The map of `scope` on the stand-in page `page`, with the real Roads switch wired as app.js
 * wires it: the box and the roads on the map share one guard. `said` gets every announcement,
 * `statuses` every status the map reported.
 */
export function createRoadsPage(page, scope) {
  const said = [];
  const statuses = [];
  const container = fakeDocument.createElement('div');
  const dashboardMap = UI.createMap({
    container: { addEventListener() {}, classList: { add() {}, remove() {} } },
    index: scope.index,
    tornadoes: scope.data.tornadoes,
    warnings: scope.data.lastNight.warnings,
    onSelectPlace() {}, onChooseTornado() {}, onTierChange() {}, onStreetStatus() {},
    onRoadsStatus(status) {
      statuses.push(status);
      withRoads((control) => control.show(status));
    },
    guardRoads: (work) => withRoads(() => work()),
  });
  const withRoads = UI.guardPanel('The roads', container, () => UI.createRoadsControl({
    container, onToggle: (on) => dashboardMap.showRoads(on), announce: (text) => said.push(text),
  }));
  const [label, words] = container.children;
  const [box] = label.children;
  const [key, failure, note] = words.children;
  const show = (next, rest = {}) => dashboardMap.update({
    scope: next, tornadoes: next.data.tornadoes, place: null, radiusMiles: null, selected: null, showWarned: false, ...rest,
  });
  show(scope);
  return {
    dashboardMap, container, box, said, statuses, show,
    /** The notes as the reader meets them: a failure first, then what the zoom does. */
    note: () => [failure.textContent, note.textContent].filter(Boolean).join(' '),
    /** The key beside the box: the name of each entry, or nothing while the list is hidden. */
    key: () => (key.hidden ? [] : key.children.map((entry) => entry.textContent)),
    /** As the reader does: the box changes, then the page hears of it. */
    tick(on = true) {
      box.checked = on;
      box.listeners.get('change')();
    },
    roads: () => page.drawOrder.filter(isRoad),
    paths: () => page.scripts.map((script) => script.attributes.get('src')),
    /** The browser has run the script: `file` is what it left behind, or nothing at all. */
    finish(script, file) {
      if (file !== undefined) globalThis.TORNADO_ROADS = file;
      script.listeners.get('load')();
    },
    fail: (script) => script.listeners.get('error')(),
  };
}

export { Core, UI };
