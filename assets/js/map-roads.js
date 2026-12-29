// Roads on the map, to find one's way: thin gray lines above the land and below the paths.
// They take no click and no hover. Nothing is loaded until the reader switches them on, and then
// only for the states in view. They share the paths' canvas: a canvas of their own would lie
// above or below all of it, never between the land and the paths.
(() => {
  'use strict';
  const L = globalThis.L;
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  /** Whether a [south, west, north, east] box and the map's view share any ground. */
  const meets = ([south, west, north, east], view) => (
    south <= view.getNorth() && north >= view.getSouth() && west <= view.getEast() && east >= view.getWest());

  /**
   * `getFocus()` gives the one state the map is about, or null when it is about all of them.
   * `afterAdd` runs when lines were added, so the map can put its areas below them again.
   * `onStatus({ on, zoom, kinds, loading, failed })` gets what the words beside the switch need:
   * `kinds` are the kinds of road on the map now, `loading` and `failed` are names of states.
   * `guard(work)` is the page's: it runs `work`, and a failure in it shows by the switch.
   */
  function createRoadLayers({ map, renderer, index, getPalette, getFocus, afterAdd, onStatus, guard }) {
    let on = false;
    let tier = Core.zoomTier(map.getZoom());
    const drawn = new Map(); // a state's lines, one layer for each kind of road, made once per visit
    const loading = new Set();
    const failed = new Set(); // not tried again until the switch is used again

    // A state is in view when one of its counties may be: its own box would reach far into its neighbors.
    const countyBoxes = new Map(Core.STATES.map((state) => [state, index.counties
      .filter(({ id }) => Core.stateOfPlace(id) === state).map(({ polygons }) => Core.boundingBox(polygons))]));
    const isInView = (state, view) => countyBoxes.get(state).some((box) => meets(box, view));

    const look = (kind) => ({ color: getPalette().road, weight: Core.roadWidth(kind.major, tier) });
    const everyLayer = () => [...drawn.values()].flat();

    /** One layer for all lines of a kind: thousands of single lines would slow every redraw. */
    function build(state, byClass) {
      const kinds = Core.ROAD_CLASSES.filter(({ id }) => byClass.get(id).length > 0);
      drawn.set(state, kinds.map((kind) => ({
        kind, layer: L.polyline(byClass.get(kind.id), { renderer, interactive: false, opacity: 1, ...look(kind) }),
      })));
    }

    /**
     * Roads work runs under the guard of the Roads switch, so a failure costs the roads and not
     * the map. After one, the lines come off the map: they would no longer follow the zoom.
     */
    function safely(work) {
      let finished = false;
      guard(() => {
        work();
        finished = true;
      });
      if (!finished) everyLayer().forEach(({ layer }) => layer.remove());
    }

    function load(state) {
      loading.add(state);
      UI.loadRoads(state, (byClass) => safely(() => {
        loading.delete(state);
        if (byClass === null) failed.add(state);
        else build(state, byClass);
        refresh();
      }));
    }

    function restyle() {
      for (const { kind, layer } of everyLayer()) layer.setStyle(look(kind));
    }

    /** Below everything but the areas, with the interstates on top of the other roads. */
    function sendToBack() {
      for (const { layer } of everyLayer()) {
        if (map.hasLayer(layer)) layer.bringToBack();
      }
      afterAdd();
    }

    /** Loads, adds and takes away whole layers, so that the map shows what the zoom and view ask for. */
    function refresh() {
      const zoom = map.getZoom();
      const kinds = on ? Core.roadClassesAt(zoom) : [];
      const asked = getFocus() === null ? Core.STATES : [getFocus()];
      const view = map.getBounds();
      const wanted = kinds.length === 0 ? [] : asked.filter((state) => isInView(state, view));
      for (const state of wanted) {
        if (!drawn.has(state) && !loading.has(state) && !failed.has(state)) load(state);
      }
      if (Core.zoomTier(zoom) !== tier) {
        tier = Core.zoomTier(zoom);
        restyle();
      }
      let added = false;
      for (const [state, layers] of drawn) {
        for (const { kind, layer } of layers) {
          const show = wanted.includes(state) && kinds.includes(kind);
          if (show === map.hasLayer(layer)) continue;
          if (show) layer.addTo(map);
          else layer.remove();
          added ||= show;
        }
      }
      if (added) sendToBack();
      const namesOf = (states) => states.map(({ name }) => name);
      const onMap = everyLayer().filter(({ layer }) => map.hasLayer(layer));
      onStatus({
        on,
        zoom,
        kinds: Core.ROAD_CLASSES.filter((kind) => onMap.some((entry) => entry.kind === kind)),
        loading: namesOf(wanted.filter((state) => loading.has(state))),
        failed: namesOf(asked.filter((state) => failed.has(state))),
      });
    }
    const refreshSafely = () => safely(refresh);

    /** Switching off takes every line off the map. What was loaded is kept for the next time. */
    function show(next) {
      if (next === on) return;
      on = next;
      failed.clear(); // using the switch again is how the reader asks for another try
      if (on) map.on('moveend', refreshSafely);
      else map.off('moveend', refreshSafely);
      refresh();
    }

    return { show: (next) => safely(() => show(next)), refresh: refreshSafely, restyle: () => safely(restyle) };
  }

  Object.assign(UI, { createRoadLayers });
})();
