// A stand-in for the part of Leaflet that shows a map made of pictures, and for the element
// the map lives in. It keeps every picture layer that was asked for, with all it was given,
// and what is on the map now. It has nothing else of Leaflet: code that reaches for more fails.
// One page at a time: openStreetPage() starts afresh.
import { FakeElement, fakeDocument } from './fake-dom.mjs';

let page;

/** An element that can be taken out of where it was put, as the browser's can. */
class PlacedElement extends FakeElement {
  parent = null;

  /** As in the browser, an element that is put somewhere leaves where it was. */
  append(...nodes) {
    for (const node of nodes) {
      if (!(node instanceof PlacedElement)) continue;
      node.remove();
      node.parent = this;
    }
    super.append(...nodes);
  }

  remove() {
    if (this.parent === null) return;
    this.parent.children = this.parent.children.filter((child) => child !== this);
    this.parent = null;
  }
}

/**
 * One picture layer. `given` is everything L.tileLayer() was called with, `address` and
 * `options` its first two. `fire(type)` does what Leaflet does when, say, a picture fails.
 */
function fakeTileLayer(...given) {
  const listeners = new Map();
  const layer = {
    given, address: given[0], options: given[1], onMap: false, addedTo: null,
    addTo(map) {
      if (!layer.onMap) page.onMap.push(layer);
      Object.assign(layer, { onMap: true, addedTo: map });
      return layer;
    },
    remove() {
      page.onMap = page.onMap.filter((other) => other !== layer);
      layer.onMap = false;
      return layer;
    },
    on(type, listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
      return layer;
    },
    listenerCount: (type) => listeners.get(type)?.length ?? 0,
    fire(type) { for (const listener of listeners.get(type) ?? []) listener({ type }); },
  };
  page.made.push(layer);
  return layer;
}

/**
 * A fresh page: `map` to hand to the code, `container` the element the map lives in, `made`
 * every picture layer ever asked for, and `onMap` the ones on the map now.
 */
export function openStreetPage() {
  page = { made: [], onMap: [], container: new PlacedElement('div') };
  return {
    map: { getContainer: () => page.container },
    container: page.container,
    get made() { return page.made; },
    get onMap() { return page.onMap; },
  };
}

Object.assign(globalThis, {
  document: { ...fakeDocument, createElement: (tag) => new PlacedElement(tag) },
  L: { tileLayer: fakeTileLayer },
});
