// The line around the state the page shows, or around each when it shows all. The one in focus stands out.
(() => {
  'use strict';
  const L = globalThis.L;
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  function createStateLines({ map, renderer, index, getPalette }) {
    const states = Core.showsAllStates() ? Core.STATES : [Core.shownState()];
    let highlighted = null;

    function styleOf(state) {
      const { stateLine, stateHighlight, dimmed } = getPalette();
      if (highlighted === null) return { color: stateLine, weight: 1.5 };
      return state === highlighted ? { color: stateHighlight, weight: 4 } : { color: dimmed.stateLine, weight: 1.5 };
    }

    const lines = new Map(states.map((state) => {
      const polygons = index.counties.filter(({ id }) => Core.stateOfPlace(id) === state).flatMap((county) => county.polygons);
      return [state, L.polyline(Core.outlineOf(polygons), { renderer, fill: false, interactive: false, ...styleOf(state) })];
    }));
    const group = L.featureGroup([...lines.values()]).addTo(map);

    /** Above the paths: with thousands of them, a line below would not be seen. */
    function bringToFront() {
      group.bringToFront();
      lines.get(highlighted)?.bringToFront(); // neighbors share a border, and theirs would cover it
    }
    function restyle() {
      for (const [state, line] of lines) line.setStyle(styleOf(state));
    }
    return {
      bringToFront,
      restyle,
      /** `state` is one of Core.STATES, or null for none. */
      highlight(state) {
        highlighted = state;
        restyle();
        bringToFront();
      },
    };
  }

  Object.assign(UI, { createStateLines });
})();
