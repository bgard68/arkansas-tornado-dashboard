// The lines around the states, on the map that shows all of them.
(() => {
  'use strict';
  const L = globalThis.L;
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  const lineStyle = ({ stateLine }) => ({ color: stateLine, weight: 1.5, fill: false, interactive: false });

  function createStateLines({ map, renderer, index, getPalette }) {
    const group = L.featureGroup(Core.STATES.map((state) => {
      const polygons = index.counties.filter(({ id }) => Core.stateOfPlace(id) === state).flatMap((county) => county.polygons);
      return L.polyline(Core.outlineOf(polygons), { renderer, ...lineStyle(getPalette()) });
    })).addTo(map);
    return {
      /** Above the paths: with thousands of them, a line below would not be seen. */
      bringToFront: () => group.bringToFront(),
      restyle: () => group.setStyle(lineStyle(getPalette())),
    };
  }

  Object.assign(UI, { createStateLines });
})();
