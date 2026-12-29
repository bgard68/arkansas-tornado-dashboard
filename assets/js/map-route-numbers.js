// Route numbers on the map: each on a small road sign whose shape tells the kind of road, a
// shield for an interstate or a U.S. highway and an oval for a state highway. They take no click
// and no hover, and the county and city names come first: a sign is shown only where it touches
// none of them. Which ones are shown is decided in route-numbers.js; map.css draws the signs.
(() => {
  'use strict';
  const L = globalThis.L;
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  const FONT = '700 11px system-ui, sans-serif'; // as in map.css
  // The shape comes from this list alone, never from a text of the file.
  const SIGN_CLASSES = new Map([[1, 'interstate'], [2, 'us'], [3, 'state']]);
  const LONG_NUMBER = 100; // from three digits on, an oval would be stretched: map.css makes it a pill

  /**
   * `getLayout()` gives what the names on the map left free: { view, taken, path, clearance },
   * as map-labels.js describes it.
   */
  function createRouteNumbers({ map, getLayout }) {
    const pane = map.createPane('routes');
    pane.classList.add('map-labels', 'leaflet-zoom-hide');
    const ruler = document.createElement('canvas').getContext('2d');
    ruler.font = FONT;
    let shown = [];
    const widths = new Map(); // by number: the roads of a state share a few hundred

    function widthOf(number) {
      const text = String(number);
      if (!widths.has(text)) widths.set(text, ruler.measureText(text).width + text.length * 0.5);
      return widths.get(text);
    }

    /** The number becomes a text node: it is never read as markup. */
    function signNode({ classId, number, point }) {
      const shape = `${SIGN_CLASSES.get(classId)}${number >= LONG_NUMBER ? ' long' : ''}`;
      const node = UI.el('div', { class: `route-sign ${shape}` }, UI.el('span', {}, number));
      L.DomUtil.setPosition(node, point);
      return node;
    }

    return {
      /**
       * Shows the signs of the roads on the map now. `lists` holds one list for each state, of
       * { classId, number, text, position: [lat, lon] }, the most important first. Only those in
       * view are measured.
       */
      show(lists) {
        const inView = UI.viewBounds(map);
        const candidates = Core.inTurn(lists).filter(({ position }) => Core.pointInBounds(position, inView))
          .map(({ classId, number, text, position }) => ({
            classId, number, text, ...Core.routeSignSize(classId, widthOf(number)), point: map.latLngToLayerPoint(position),
          }));
        shown = Core.chooseRouteNumbers({ candidates, ...getLayout() });
        pane.replaceChildren(...shown.map(signNode));
      },
      /** The boxes that the signs on the map take, for what has to fit in around them. */
      taken: () => shown.map((sign) => Core.roomAround(sign, sign.point)),
      /** Takes every sign off the map. It asks nothing of the rest of the code, so it works after a failure too. */
      clear() {
        shown = [];
        pane.replaceChildren();
      },
    };
  }

  Object.assign(UI, { createRouteNumbers });
})();
