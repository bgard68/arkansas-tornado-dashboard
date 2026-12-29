// A stand-in for Leaflet's map with one shared canvas: it keeps the order in which the layers
// would be drawn, so tests can see what lies above what, and every script added to the page.
// One page at a time: openPage() starts afresh.
import { fakeDocument } from './fake-dom.mjs';

let page;

/** One drawn thing. `kind` is 'area' for a polygon and 'line' for a line, or what the test says. */
export function fakeShape(kind, points = [], options = {}) {
  const layer = {
    kind, points, options: { ...options }, onMap: false, tip: null, handlers: new Map(),
    addTo() {
      if (!layer.onMap) page.drawOrder.push(layer);
      layer.onMap = true;
      return layer;
    },
    remove() {
      page.drawOrder = page.drawOrder.filter((other) => other !== layer);
      layer.onMap = false;
      return layer;
    },
    bringToBack() {
      if (layer.onMap) page.drawOrder = [layer, ...page.drawOrder.filter((other) => other !== layer)];
      return layer;
    },
    bringToFront() {
      if (layer.onMap) page.drawOrder = [...page.drawOrder.filter((other) => other !== layer), layer];
      return layer;
    },
    setStyle(style) { Object.assign(layer.options, style); return layer; },
    on(type, listener) { layer.handlers.set(type, listener); return layer; },
    bindTooltip(content) { layer.tip = content; return layer; },
    closeTooltip: () => layer,
  };
  return layer;
}

/** A group passes everything on to its members, in the order they were added, as Leaflet's does. */
function fakeGroup(members = []) {
  const children = new Set(members);
  const each = (action) => { children.forEach(action); return group; };
  const group = {
    kind: 'group', children, onMap: false, tip: null, handlers: new Map(),
    addTo() { group.onMap = true; return each((child) => child.addTo()); },
    remove() { group.onMap = false; return each((child) => child.remove()); },
    addLayer(child) {
      children.add(child);
      if (group.onMap) child.addTo();
      return group;
    },
    clearLayers() {
      each((child) => child.remove());
      children.clear();
      return group;
    },
    eachLayer: each,
    bringToBack: () => each((child) => child.bringToBack()),
    bringToFront: () => each((child) => child.bringToFront()),
    setStyle: (style) => each((child) => child.setStyle(style)),
    getBounds: () => ({ pad: () => ({}), isValid: () => children.size > 0 }),
    on(type, listener) { group.handlers.set(type, listener); return group; },
    bindTooltip(content) { group.tip = content; return group; },
    closeTooltip: () => group,
  };
  return group;
}

/** A pane for names over the map: an element that keeps the classes it was given. */
function fakePane() {
  const pane = fakeDocument.createElement('div');
  pane.classes = [];
  pane.classList = { add: (...names) => pane.classes.push(...names) };
  return pane;
}

/** Stands in for the canvas that measures a text: every character is seven pixels wide. */
const fakeCanvas = { getContext: () => ({ measureText: (text) => ({ width: text.length * 7 }) }) };
const box = (left, top, right, bottom) => ({ getBoundingClientRect: () => ({ left, top, right, bottom }) });

/**
 * The map as a rectangle of pixels: the view's top left corner is at 0, 0 and one degree is
 * `page.scale` pixels each way. The zoom buttons stand at the bottom right, as on the page.
 */
const pixels = {
  createPane(name) {
    page.panes.set(name, fakePane());
    return page.panes.get(name);
  },
  latLngToLayerPoint([lat, lon]) {
    const [, west, north] = page.view;
    return { x: (lon - west) * page.scale, y: (north - lat) * page.scale };
  },
  containerPointToLayerPoint: ([x, y]) => ({ x, y }),
  getContainer() {
    const [south, west, north, east] = page.view;
    const [width, height] = [(east - west) * page.scale, (north - south) * page.scale];
    return {
      ...box(0, 0, width, height),
      querySelector: () => box(width - 50, height - 100, width - 10, height - 20),
      /** What is put over the map can be taken out again, as in the browser. */
      append(node) {
        node.remove = () => { page.overMap = page.overMap.filter((other) => other !== node); };
        node.remove();
        page.overMap.push(node);
      },
    };
  },
};

/**
 * A layer of pictures under everything else. The page keeps every one that was asked for, with
 * the address and the options it was given; `fire(type)` does what Leaflet does when, say, a
 * picture does not come.
 */
function fakeTiles(address, options) {
  const listeners = new Map();
  const layer = {
    address, options, onMap: false,
    addTo() { layer.onMap = true; return layer; },
    remove() { layer.onMap = false; return layer; },
    on(type, listener) { listeners.set(type, listener); return layer; },
    fire(type) { listeners.get(type)?.({ type }); },
  };
  page.tiles.push(layer);
  return layer;
}

function fakeMap() {
  const listeners = new Map();
  const map = {
    ...pixels,
    fitBounds(bounds, options) {
      page.framed.push(bounds);
      page.fits.push(options);
      return map;
    },
    setMaxBounds() {},
    /**
     * Only the limit is kept. Leaflet would also bring a closer map back to it, but animated, and
     * not while another zoom is under way: here that never happens, so the page cannot lean on it.
     */
    setMaxZoom(zoom) {
      page.maxZoom = zoom;
      return map;
    },
    /** The page moves the map itself: `zooms` keeps the options of each such move. */
    setZoom(zoom, options) {
      page.zooms.push(options);
      page.zoom = zoom;
      map.fire('zoomend');
      map.fire('moveend');
      return map;
    },
    invalidateSize() {},
    getZoom: () => page.zoom,
    getBounds() {
      const [south, west, north, east] = page.view;
      return { getSouth: () => south, getWest: () => west, getNorth: () => north, getEast: () => east, intersects: () => true };
    },
    on(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
      return map;
    },
    off(type, listener) { listeners.get(type)?.delete(listener); return map; },
    hasLayer: ({ onMap }) => onMap,
    listenerCount: (type) => listeners.get(type)?.size ?? 0,
    fire(type) { for (const listener of [...(listeners.get(type) ?? [])]) listener({}); },
  };
  return map;
}

const EVERYWHERE = [-90, -180, 90, 180];

/**
 * A fresh page: `drawOrder` from the bottom up, `scripts` added to the head, `zoom` and `view`
 * as [south, west, north, east], which the test sets with moveTo(). `framed` holds what the map
 * was asked to frame, and `fits` the options that went with each. `scale` is how many pixels a
 * degree takes, for what is placed by the pixel; `pane(name)` is a pane of names over the map.
 */
export function openPage({ zoom = 5, view = EVERYWHERE, scale = 200 } = {}) {
  page = { drawOrder: [], scripts: [], framed: [], fits: [], zoom, view, scale, panes: new Map(), tiles: [], overMap: [], maxZoom: null, zooms: [] };
  page.map = fakeMap();
  return {
    map: page.map,
    pane: (name) => page.panes.get(name),
    /** Every layer of pictures that was asked for, what was put over the map, and the last zoom limit that was set. */
    get tiles() { return page.tiles; },
    get overMap() { return page.overMap; },
    get maxZoom() { return page.maxZoom; },
    get zooms() { return page.zooms; },
    get drawOrder() { return page.drawOrder; },
    get scripts() { return page.scripts; },
    get framed() { return page.framed; },
    get fits() { return page.fits; },
    /** What the reader does with the map: Leaflet says so with these two events. */
    moveTo(nextZoom, nextView = page.view) {
      Object.assign(page, { zoom: nextZoom, view: nextView });
      page.map.fire('zoomend');
      page.map.fire('moveend');
    },
  };
}

Object.assign(globalThis, {
  document: {
    ...fakeDocument,
    head: { append: (node) => page.scripts.push(node) },
    createElement: (tag) => (tag === 'canvas' ? fakeCanvas : fakeDocument.createElement(tag)),
  },
  matchMedia: () => ({ matches: false }),
  // Takes a callback as the browser's own does. Nothing is resized here, so it is never called.
  ResizeObserver: class {
    constructor(callback) { this.callback = callback; }
    observe() {}
  },
  L: {
    map: () => page.map,
    canvas: () => ({}),
    control: { zoom: () => ({ addTo() {} }) },
    polygon: (points, options) => fakeShape('area', points, options),
    polyline: (points, options) => fakeShape('line', points, options),
    featureGroup: (members) => fakeGroup(members),
    layerGroup: () => fakeGroup(),
    tileLayer: fakeTiles,
    latLngBounds: (points) => ({ points, getCenter: () => points[0] }),
    latLng: (point) => point,
    point: (x, y) => ({ x, y }),
    // Where a name was put, in the pixels of latLngToLayerPoint().
    DomUtil: { setPosition(node, point) { node.position = point; } },
  },
});
