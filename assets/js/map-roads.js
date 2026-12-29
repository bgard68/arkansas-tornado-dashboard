// Roads on the map, to find one's way: thin lines above the land and below the paths.
// They take no click and no hover. Nothing is loaded while they are off, and then only for the
// states in view. They share the paths' canvas: a canvas of their own would lie
// above or below all of it, never between the land and the paths.
(() => {
  'use strict';
  const L = globalThis.L;
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  /**
   * `getFocus()` gives the one state the map is about, or null when it is about all of them.
   * `afterAdd` runs when lines were added, so the map can put its areas below them again.
   * `onStatus({ on, zoom, kinds, loading, failed, tooClose })` gets what the words beside the switch need:
   * `kinds` are the kinds of road on the map now, `loading` and `failed` are names of states, and
   * `tooClose` are the states in view whose roads do not go this close.
   * `guard(work)` is the page's: it runs `work`, and a failure in it shows by the switch.
   * `numbers` writes the route numbers: `show(lists)` those of the roads on the map, `clear()` none.
   * `kindsDrawnCloser(state)` gives the ids of the kinds of road that are on the map from the
   * files of the state's counties: their numbers stay when the lines here give way to those. While
   * `standsIn(state)` holds, those files are not all there: the lines here stay in their place.
   */
  function createRoadLayers({ map, renderer, index, getPalette, getFocus, afterAdd, onStatus, guard, numbers, kindsDrawnCloser, standsIn }) {
    let on = false;
    let tier = Core.zoomTier(map.getZoom());
    let isClose = false; // closer than these roads go: they are then as thick as those they stand in for
    const drawn = new Map(); // a state's lines, one layer for each kind of road, made once per visit
    const routeLabels = new Map(); // a state's route numbers, in the order of its file
    const loading = new Set();
    const failed = new Set(); // not tried again until the switch is used again

    // A state is in view when one of its counties may be: its own box would reach far into its neighbors.
    const countyBoxes = new Map(Core.STATES.map((state) => [state, index.counties
      .filter(({ id }) => Core.stateOfPlace(id) === state).map(({ polygons }) => Core.boundingBox(polygons))]));
    const isInView = (state, view) => countyBoxes.get(state).some((box) => Core.boundsMeet(box, view));

    const look = (kind) => ({
      color: Core.isInterstate(kind) ? getPalette().interstate : getPalette().road,
      weight: isClose ? Core.localRoadWidth(kind, map.getZoom()) : Core.roadWidth(kind.major, tier),
    });
    const everyLayer = () => [...drawn.values()].flat();

    /** One layer for all lines of a kind: thousands of single lines would slow every redraw. */
    function build(state, byClass, labels) {
      const kinds = Core.ROAD_CLASSES.filter(({ id }) => byClass.get(id).length > 0);
      drawn.set(state, kinds.map((kind) => ({
        kind, layer: L.polyline(byClass.get(kind.id), { renderer, interactive: false, opacity: 1, ...look(kind) }),
      })));
      routeLabels.set(state, labels);
    }

    /** A road's number is shown only while the lines of its kind and state are on the map. */
    function showNumbers() {
      if (!on) {
        numbers.clear();
        return;
      }
      numbers.show([...drawn].map(([state, layers]) => {
        const kinds = layers.filter(({ layer }) => map.hasLayer(layer)).map(({ kind }) => kind.id);
        return Core.routeNumbersAt(routeLabels.get(state), [...kinds, ...kindsDrawnCloser(state)], map.getZoom());
      }));
    }

    /**
     * Roads work runs under the guard of the Roads switch, so a failure costs the roads and not
     * the map. After one, the lines and their numbers come off the map: they would no longer
     * follow the zoom.
     */
    function safely(work) {
      let finished = false;
      guard(() => {
        work();
        finished = true;
      });
      if (!finished) clear();
    }
    function clear() {
      everyLayer().forEach(({ layer }) => layer.remove());
      numbers.clear();
    }

    function load(state) {
      loading.add(state);
      UI.loadRoads(state, (byClass, labels) => safely(() => {
        loading.delete(state);
        if (byClass === null) failed.add(state);
        else build(state, byClass, labels);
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
      const asked = getFocus() === null ? Core.STATES : [getFocus()];
      const view = UI.viewBounds(map);
      const inView = on ? asked.filter((state) => isInView(state, view)) : [];
      const kindsOf = new Map(inView.map((state) => [state, standsIn(state) ? Core.ROAD_CLASSES : Core.roadClassesAt(zoom)]));
      const wanted = inView.filter((state) => kindsOf.get(state).length > 0);
      for (const state of wanted) {
        if (!drawn.has(state) && !loading.has(state) && !failed.has(state)) load(state);
      }
      const close = Core.roadsRange(zoom) === 'close';
      if (Core.zoomTier(zoom) !== tier || close !== isClose) {
        tier = Core.zoomTier(zoom);
        isClose = close;
        restyle();
      }
      let added = false;
      for (const [state, layers] of drawn) {
        for (const { kind, layer } of layers) {
          const show = kindsOf.get(state)?.includes(kind) ?? false;
          if (show === map.hasLayer(layer)) continue;
          if (show) layer.addTo(map);
          else layer.remove();
          added ||= show;
        }
      }
      if (added) sendToBack();
      showNumbers();
      const namesOf = (states) => states.map(({ name }) => name);
      const onMap = everyLayer().filter(({ layer }) => map.hasLayer(layer));
      onStatus({
        on,
        zoom,
        kinds: Core.ROAD_CLASSES.filter((kind) => onMap.some((entry) => entry.kind === kind)),
        loading: namesOf(wanted.filter((state) => loading.has(state))),
        failed: namesOf(asked.filter((state) => failed.has(state))),
        tooClose: close ? inView.filter((state) => !wanted.includes(state)) : [],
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

    return {
      show: (next) => safely(() => show(next)),
      refresh: refreshSafely,
      restyle: () => safely(restyle),
      /** For the parts that share the switch: what they add is put below these lines, and a failure in them ends these too. */
      sendToBack,
      clear,
      /** For when the names on the map were written again: the numbers go where they left room. */
      renumber() {
        if (on) safely(showNumbers);
      },
    };
  }

  Object.assign(UI, { createRoadLayers });
})();
