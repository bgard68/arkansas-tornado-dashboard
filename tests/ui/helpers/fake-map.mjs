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

function fakeMap() {
  const listeners = new Map();
  const map = {
    fitBounds(bounds, options) {
      page.framed.push(bounds);
      page.fits.push(options);
      return map;
    },
    setMaxBounds() {},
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
 * was asked to frame, and `fits` the options that went with each.
 */
export function openPage({ zoom = 5, view = EVERYWHERE } = {}) {
  page = { drawOrder: [], scripts: [], framed: [], fits: [], zoom, view };
  page.map = fakeMap();
  return {
    map: page.map,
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
  document: { ...fakeDocument, head: { append: (node) => page.scripts.push(node) } },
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
    latLngBounds: (points) => ({ points }),
  },
});
