// The Leaflet map itself: its options, the view, and which layers are updated when.
// What is drawn lives in map-areas.js, map-paths.js and map-labels.js.
(() => {
  'use strict';
  const L = globalThis.L;
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  // Not animated: Leaflet ignores a move that starts while another is still animating.
  const FIT = { padding: [12, 12], animate: false };

  function createLeafletMap(container) {
    const motion = !UI.prefersReducedMotion();
    const map = L.map(container, {
      attributionControl: false, // Leaflet is credited in "About the data"
      zoomControl: false,
      zoomSnap: 0.1, // fine steps, so the state fills the frame at any size
      minZoom: Core.showsAllStates() ? 4 : 5, // all seven states, or all of Texas, still fit a phone 320 pixels wide
      maxZoom: 14,
      scrollWheelZoom: false,
      zoomAnimation: motion,
      fadeAnimation: motion,
      inertia: motion,
    });
    // Bottom right is outside every state when it is framed, or at most at its very edge.
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    // Wheel zoom only while the map has focus, so scrolling the page never gets stuck on it.
    container.addEventListener('focusin', () => map.scrollWheelZoom.enable());
    container.addEventListener('focusout', () => map.scrollWheelZoom.disable());
    // Leaflet focuses the map on a mouse press; the focus ring is for keyboard use.
    container.addEventListener('pointerdown', () => container.classList.add('pointer-used'), { capture: true });
    for (const type of ['keydown', 'focusout']) {
      container.addEventListener(type, () => container.classList.remove('pointer-used'));
    }
    return map;
  }

  function createMap({ container, index, tornadoes, warnings, onSelectPlace, onChooseTornado, onTierChange, onRoadsStatus, guardRoads }) {
    const map = createLeafletMap(container);
    // One canvas for everything: separate canvases would block each other's mouse events.
    const renderer = L.canvas({ padding: 0.3, tolerance: matchMedia('(pointer: coarse)').matches ? 12 : 5 });
    let palette = UI.readPalette();
    const getPalette = () => palette;

    // Frames an area, and frames it again when the page is resized, until the reader moves the map.
    let refit = null;
    function frame(bounds, options = {}) {
      map.fitBounds(bounds, { ...FIT, ...options });
      refit = () => frame(bounds, options);
    }
    map.on('movestart', () => { refit = null; });
    new ResizeObserver(() => {
      map.invalidateSize();
      refit?.();
    }).observe(container);

    // Canvas layers need a view before they are added. With the final one, no outline is drawn twice.
    const [south, west, north, east] = Core.boundingBox(index.counties.flatMap(({ polygons }) => polygons));
    frame([[south, west], [north, east]]);
    const areas = UI.createAreaLayers({ map, renderer, index, warnings, getPalette, onSelectPlace });
    map.setMaxBounds(areas.stateBounds.pad(0.6));
    frame(areas.stateBounds);
    const paths = UI.createPathLayer({ map, renderer, tornadoes, getPalette, onChoose: onChooseTornado });
    // One state needs no line around it: there is nothing beside it.
    const stateLines = Core.showsAllStates() ? UI.createStateLines({ map, renderer, index, getPalette }) : null;
    const labels = UI.createLabels({ map, index });
    let roads = null; // made when the reader first switches roads on, see showRoads()

    let tier = Core.zoomTier(map.getZoom());
    onTierChange(tier);
    map.on('zoomend', () => {
      const next = Core.zoomTier(map.getZoom());
      if (next === tier) return;
      tier = next;
      paths.setTier(tier);
      onTierChange(tier);
    });

    map.on('moveend', () => {
      if (areas.showCities(map.getZoom(), map.getBounds())) areas.sendToBack();
    });

    // What is on the map now, so an update only redraws and moves what changed.
    const shown = { state: Core.shownState(), tornadoes: null, placeKey: '', warned: false };
    let wholeView = areas.stateBounds;

    function moveToPlace(place, radiusMiles) {
      const key = place === null ? '' : `${place.id}:${radiusMiles}`;
      if (key === shown.placeKey) return;
      shown.placeKey = key;
      areas.choose(place, radiusMiles);
      labels.setChosen(place?.id ?? null);
      const bounds = place === null ? wholeView : UI.boundsOfPlace(place, radiusMiles);
      frame(bounds, { maxZoom: 13 });
    }

    function toggleWarned(on) {
      if (on === shown.warned) return;
      shown.warned = on;
      areas.showWarned(on);
      if (on && areas.warnedBounds().isValid()) frame(areas.warnedBounds());
    }

    /** On the map with all states: one of them, with the others as dim outlines, or all again. */
    function focusOn({ state, index: names, data }) {
      if (state === shown.state) return;
      shown.state = state;
      const only = state === Core.ALL_STATES ? null : state;
      areas.focusOn(only, names, data.lastNight.warnings);
      labels.focusOn(only);
      stateLines.highlight(only);
      wholeView = areas.focusBounds();
      frame(wholeView);
      roads?.refresh(); // also when the frame did not move: the roads of the state before must go
    }

    return {
      update({ scope, tornadoes: list, place, radiusMiles, selected, showWarned }) {
        focusOn(scope);
        if (list !== shown.tornadoes) {
          shown.tornadoes = list;
          paths.show(list);
          stateLines?.bringToFront();
        }
        moveToPlace(place, radiusMiles);
        toggleWarned(showWarned);
        paths.select(selected); // after the state lines, so the selected path stays on top of them
        labels.setSelected(selected);
        areas.sendToBack();
      },
      zoomToTornado(tornado) {
        frame(L.latLngBounds(tornado.path), { padding: [50, 50], maxZoom: 11 });
      },
      showWholeState: () => frame(wholeView),
      /**
       * Roads to find one's way, above the areas and below the paths. `onRoadsStatus` hears how it
       * went. All of it runs under `guardRoads`, so a failure in the roads leaves the map standing.
       */
      showRoads(on) {
        guardRoads(() => {
          roads ??= UI.createRoadLayers({
            map, renderer, index, getPalette, afterAdd: areas.sendToBack, onStatus: onRoadsStatus, guard: guardRoads,
            getFocus: () => (shown.state === Core.ALL_STATES ? null : shown.state),
          });
        });
        roads?.show(on);
      },
      restyle() {
        palette = UI.readPalette();
        areas.restyle();
        paths.restyle();
        stateLines?.restyle();
        roads?.restyle();
      },
    };
  }

  Object.assign(UI, { createMap });
})();
