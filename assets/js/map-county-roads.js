// The roads of single counties on the map, for close zooms: local roads, and closer than the
// state's own roads go, the main roads too, once every county in view is there. Only the
// counties in view are loaded. Which kinds show, and how thick, is decided in local-roads.js.
(() => {
  'use strict';
  const L = globalThis.L;
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  /** More counties than this are not kept in memory once they are out of view. */
  const MOST_KEPT = 16;

  /**
   * `getFocus()` gives the one state the map is about, or null when it is about all of them.
   * `guard(work)` runs `work`, and a failure in it takes the roads off the map. `onArrive()`
   * runs when a file came or could not be used: the map is then brought up to date.
   */
  function createCountyRoads({ map, renderer, index, getPalette, getFocus, guard, onArrive }) {
    const drawn = new Map(); // by county id: { layers: [{ kind, layer }], streets }
    const loading = new Set();
    const failed = new Set(); // not tried again until the switch is used again
    let on = false;

    const counties = index.counties.filter(({ id }) => Core.localRoadsPath(id) !== null)
      .map(({ id, name, polygons }) => ({ id, name, box: Core.boundingBox(polygons) }));

    /** The counties whose roads the zoom and view ask for, whether the switch is on or not. */
    function countiesInView() {
      const focus = getFocus();
      if ((focus !== null && !Core.hasLocalRoads(focus)) || Core.localClassesAt(map.getZoom()).length === 0) return [];
      const view = UI.viewBounds(map);
      return counties.filter(({ box }) => Core.boundsMeet(box, view));
    }
    const isMissing = ({ id }) => !drawn.has(id);

    const everyLayer = () => [...drawn.values()].flatMap(({ layers }) => layers);
    const look = (kind) => ({
      color: Core.isInterstate(kind) ? getPalette().interstate : getPalette().road,
      weight: Core.localRoadWidth(kind, map.getZoom()),
    });

    /** One layer for all lines of a kind, as for the roads of a state, and the streets that have a name. */
    function build({ id }, byClass) {
      const kinds = [...Core.ROAD_CLASSES, Core.LOCAL_ROAD].filter((kind) => byClass.get(kind.id).length > 0);
      const layers = kinds.map((kind) => ({
        kind, layer: L.polyline(byClass.get(kind.id).map(({ points }) => points), { renderer, interactive: false, opacity: 1, ...look(kind) }),
      }));
      // The kinds that carry a route sign have their number on that. Their street names are lines of their own.
      const streets = kinds.filter(({ id: classId }) => Core.isNamedOnMap(classId)).flatMap(({ id: classId }) => (
        byClass.get(classId).filter(({ name }) => name !== '').map(({ name, points }) => (
          { name, classId, points, box: Core.boundingBox([[points]]) }))));
      drawn.set(id, { layers, streets });
    }

    function load(county) {
      loading.add(county.id);
      UI.loadCountyRoads(county.id, (byClass) => guard(() => {
        loading.delete(county.id);
        if (byClass === null) failed.add(county.id);
        else build(county, byClass);
        onArrive();
      }));
    }

    function restyle() {
      for (const { kind, layer } of everyLayer()) layer.setStyle(look(kind));
    }

    /** The counties longest out of view go first: a county in view is put at the end of the list again. */
    function forgetFarCounties(ids) {
      for (const id of ids) {
        const county = drawn.get(id);
        if (county === undefined) continue;
        drawn.delete(id);
        drawn.set(id, county);
      }
      for (const [id] of drawn) {
        if (drawn.size <= Math.max(MOST_KEPT, ids.length)) return;
        drawn.delete(id); // none of its lines is on the map: update() has taken them away
      }
    }

    return {
      /** Whether a county in view is still loading or failed: the roads of the state then stand in for the main roads. */
      isIncomplete: () => countiesInView().some(isMissing),
      /**
       * Loads, adds and takes away what the zoom and view ask for. Returns whether lines were
       * added: they then lie above everything, until sendToBack().
       */
      update(next) {
        if (next && !on) failed.clear(); // using the switch again is how the reader asks for another try
        on = next;
        const inView = on ? countiesInView() : [];
        // Main roads from some counties and from the state in the others would lie side by side at each border.
        const kinds = inView.some(isMissing) ? [Core.LOCAL_ROAD] : Core.localClassesAt(map.getZoom());
        for (const county of inView) {
          if (!drawn.has(county.id) && !loading.has(county.id) && !failed.has(county.id)) load(county);
        }
        const ids = inView.map(({ id }) => id);
        let added = false;
        for (const [id, { layers }] of drawn) {
          for (const { kind, layer } of layers) {
            const show = ids.includes(id) && kinds.includes(kind);
            if (show && layer.options.weight !== look(kind).weight) layer.setStyle(look(kind));
            if (show === map.hasLayer(layer)) continue;
            if (show) layer.addTo(map);
            else layer.remove();
            added ||= show;
          }
        }
        forgetFarCounties(ids);
        return added;
      },
      /** The main roads above the local ones, and all of them below what else is on the map. */
      sendToBack() {
        const layers = everyLayer().filter(({ layer }) => map.hasLayer(layer));
        for (const { kind, layer } of layers) if (kind !== Core.LOCAL_ROAD) layer.bringToBack();
        for (const { kind, layer } of layers) if (kind === Core.LOCAL_ROAD) layer.bringToBack();
      },
      /** What the words beside the switch need: the kinds on the map, and the names of counties. */
      status() {
        const inView = on ? countiesInView() : [];
        const onMap = everyLayer().filter(({ layer }) => map.hasLayer(layer));
        const namesOf = (ids) => inView.filter(({ id }) => ids.has(id)).map(({ name }) => name);
        return {
          kinds: [...Core.ROAD_CLASSES, Core.LOCAL_ROAD].filter((kind) => onMap.some((entry) => entry.kind === kind)),
          inView: inView.length > 0, loading: namesOf(loading), failed: namesOf(failed),
        };
      },
      /** The streets of the counties on the map that can have their name written along them now. */
      streets: () => (Core.steadyZoom(map.getZoom()) < Core.STREET_NAMES_FROM_ZOOM ? []
        : (on ? countiesInView() : []).flatMap(({ id }) => drawn.get(id)?.streets ?? [])),
      restyle,
      clear() {
        everyLayer().forEach(({ layer }) => layer.remove());
      },
    };
  }

  Object.assign(UI, { createCountyRoads });
})();
