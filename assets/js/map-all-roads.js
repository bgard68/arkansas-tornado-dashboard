// Everything the Roads switch puts on the map, in step: the roads of whole states, those of
// single counties, the route signs and the street names. Each has a file of its own; this one
// only decides what runs after what.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  /**
   * `getLayout()` gives what the names on the map left free, `sendAreasToBack()` puts the areas
   * below lines that were added. `onStatus(status)` gets what the words beside the switch need,
   * as map-roads.js describes it, with `local` from map-county-roads.js. `getTornadoes()` gives the
   * tornadoes on the map. `guard` is the page's.
   */
  function createAllRoads({ map, renderer, index, getPalette, getFocus, getLayout, getTornadoes, sendAreasToBack, onStatus, guard }) {
    /** After a failure in one of the parts all of them come off the map: none would follow the zoom any more. */
    function guarded(work) {
      let finished = false;
      guard(() => {
        work();
        finished = true;
      });
      if (finished) return;
      stateRoads.clear();
      countyRoads.clear();
      names.clear();
    }

    /** The order on the map, from the bottom: areas, the roads of counties, the roads of states. */
    function sendBelow() {
      countyRoads.sendToBack();
      sendAreasToBack();
    }

    /** Runs whenever the roads of states are up to date, with what they say of themselves. */
    function updateCounties({ tooClose, ...status }) {
      const before = signKinds().join();
      if (countyRoads.update(status.on)) stateRoads.sendToBack();
      if (signKinds().join() !== before) stateRoads.renumber();
      writeNames();
      const { kinds, ...local } = countyRoads.status();
      onStatus({ ...status, kinds: [...status.kinds, ...kinds], local: { ...local, isBesideOthers: tooClose.some((state) => !Core.hasLocalRoads(state)) } });
    }

    const signKinds = () => countyRoads.status().kinds.map(({ id }) => id);
    const writeNames = () => names.show(countyRoads.streets());

    const numbers = UI.createRouteNumbers({ map, getLayout });
    const names = UI.createStreetNames({
      map,
      getTornadoes,
      getLayout() {
        const layout = getLayout();
        return { ...layout, taken: [...layout.taken, ...numbers.taken()] };
      },
    });
    const countyRoads = UI.createCountyRoads({ map, renderer, index, getPalette, getFocus, guard: guarded, onArrive: () => stateRoads.refresh() });
    const stateRoads = UI.createRoadLayers({
      map, renderer, index, getPalette, getFocus, numbers, guard: guarded, afterAdd: sendBelow, onStatus: updateCounties,
      kindsDrawnCloser: (state) => (Core.hasLocalRoads(state) ? signKinds() : []),
      standsIn: (state) => Core.hasLocalRoads(state) && Core.roadsRange(map.getZoom()) === 'close' && countyRoads.isIncomplete(),
    });

    return {
      show: stateRoads.show,
      refresh: stateRoads.refresh,
      restyle() {
        stateRoads.restyle();
        guarded(countyRoads.restyle);
      },
      /** For when the names of places were written again: signs, then street names, go where there is room. */
      renumber() {
        stateRoads.renumber();
        guarded(writeNames);
      },
    };
  }

  Object.assign(UI, { createAllRoads });
})();
