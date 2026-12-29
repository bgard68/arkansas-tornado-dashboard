// Street names on the map, written along their streets. They take no click and no hover, and
// everything else that is written on the map comes first. Which ones are shown is decided in
// street-names.js; map.css draws them.
(() => {
  'use strict';
  const L = globalThis.L;
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  const FONT = '600 11px system-ui, sans-serif'; // as in map.css

  const PATH_AIR = 3; // pixels between a name and a tornado path

  /**
   * `getLayout()` gives what was left free: { view, taken, path, clearance }, as map-labels.js
   * describes it. `getTornadoes()` gives the tornadoes on the map: no name is written over a path.
   */
  function createStreetNames({ map, getLayout, getTornadoes }) {
    const pane = map.createPane('streets');
    pane.classList.add('map-labels', 'leaflet-zoom-hide');
    pane.setAttribute('aria-hidden', 'true'); // dozens of loose street names mean nothing read out one by one
    const ruler = document.createElement('canvas').getContext('2d');
    ruler.font = FONT;
    const widths = new Map(); // by name, measured when a street first comes into view

    function widthOf(name) {
      if (!widths.has(name)) widths.set(name, ruler.measureText(name).width);
      return widths.get(name);
    }

    const toPixels = (points) => points.map((point) => map.latLngToLayerPoint(point));
    /** The paths near the view in pixels, each with the room it wants on both sides. */
    function pathsNear([south, west, north, east]) {
      const near = [south - 0.02, west - 0.02, north + 0.02, east + 0.02];
      const tier = Core.zoomTier(map.getZoom());
      return getTornadoes().filter(({ path }) => Core.boundsMeet(Core.boundingBox([[path]]), near))
        .map(({ path, ef }) => ({ points: toPixels(path), clearance: Core.pathWidth(ef, tier) + PATH_AIR })); // the whole width: a tornado with one known place is a dot that large
    }

    /** The name becomes a text node: it is never read as markup. */
    function nameNode({ name, point, angle }) {
      const text = UI.el('span', {}, name);
      text.style.transform = `translate(-50%, -50%) rotate(${angle.toFixed(3)}rad)`;
      const node = UI.el('div', { class: 'map-label street' }, text);
      L.DomUtil.setPosition(node, L.point(point.x, point.y));
      return node;
    }

    return {
      /** Writes the names of the `streets` in view, each { name, classId, points, box }. An empty list clears them. */
      show(streets) {
        if (streets.length === 0) {
          pane.replaceChildren();
          return;
        }
        const layout = getLayout();
        const inView = UI.viewBounds(map);
        const candidates = streets.filter(({ box }) => Core.boundsMeet(box, inView)).flatMap(({ name, classId, points }) => {
          const stretch = Core.straightStretch(toPixels(points), layout.view);
          return stretch === null ? [] : [{ name, classId, width: widthOf(name), ...stretch }];
        });
        pane.replaceChildren(...Core.chooseStreetNames({ candidates, paths: pathsNear(inView), ...layout }).map(nameNode));
      },
      /** Takes every name off the map. It asks nothing of the rest of the code, so it works after a failure too. */
      clear() {
        pane.replaceChildren();
      },
    };
  }

  Object.assign(UI, { createStreetNames });
})();
