// A stand-in for Leaflet that remembers what the map files draw, so tests can check it.

/** Every tooltip bound on any layer, the map included, in the order it was bound. */
export const tooltips = [];

/** A layer that accepts every Leaflet call and records the ones the tests ask about. */
export function fakeLayer(kind, options = {}) {
  const record = { kind, options, children: new Set(), handlers: [], tip: null, onMap: false };
  const layer = new Proxy(record, {
    get(target, name) {
      return name in target ? target[name] : () => layer;
    },
  });
  Object.assign(record, {
    addLayer: (child) => record.children.add(child),
    clearLayers: () => record.children.clear(),
    addTo() {
      record.onMap = true;
      return layer;
    },
    remove: () => { record.onMap = false; },
    bindTooltip(content) {
      record.tip = content;
      tooltips.push({ content, layers: record.children });
      return layer;
    },
  });
  return layer;
}

/** `groups` lists every feature group in the order it was made. */
export function createFakeLeaflet() {
  const groups = [];
  const shape = (kind) => (_points, options) => fakeLayer(kind, options);
  return {
    groups,
    L: {
      Polyline: { extend: () => function FakePath(_points, options) { return fakeLayer('path', options); } },
      featureGroup() {
        groups.push(fakeLayer('group'));
        return groups.at(-1);
      },
      layerGroup: () => fakeLayer('group'),
      polygon: shape('polygon'),
      circle: shape('circle'),
      circleMarker: shape('dot'),
    },
  };
}
