// County and city names on the map: more appear as you zoom in. None overlap, none are cut
// off, and none cover the selected path or the zoom buttons.
(() => {
  'use strict';
  const L = globalThis.L;
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  // [below this zoom, smallest city population that gets a label]
  const CITY_STEPS = [[7.5, 45000], [8.25, 15000], [9, 5000], [10, 1200]];
  const ALL_STATES_STEP = [6, 130000]; // seven states side by side leave room for few names
  const COUNTY_LABEL_ZOOM = 7.75;
  const LINE_HEIGHT = 16; // as in map.css
  const GAP = 3;
  const PATH_CLEARANCE = 6; // the selected path's halo, and a little air

  function minimumPopulation(zoom) {
    const steps = Core.showsAllStates() ? [ALL_STATES_STEP, ...CITY_STEPS] : CITY_STEPS;
    return steps.find(([below]) => zoom < below)?.[1] ?? 0;
  }

  // The room a name takes. map.css centers every name on its point.
  const boxAt = (width, point) => ({
    left: point.x - width / 2 - GAP,
    right: point.x + width / 2 + GAP,
    top: point.y - LINE_HEIGHT / 2 - GAP,
    bottom: point.y + LINE_HEIGHT / 2 + GAP,
  });

  const grow = ({ left, right, top, bottom }, by) => ({ left: left - by, right: right + by, top: top - by, bottom: bottom + by });

  function createLabels({ map, index }) {
    const pane = map.createPane('labels');
    pane.classList.add('map-labels', 'leaflet-zoom-hide');
    const ruler = document.createElement('canvas').getContext('2d');
    ruler.font = '600 12px system-ui, sans-serif';

    const toItem = (place, position) => ({ place, position, width: null });
    /** Measured when a name is first wanted: of the thousands, most never are. */
    function widthOf(item) {
      const { name } = item.place;
      item.width ??= ruler.measureText(name).width + name.length * 0.5 + 6;
      return item.width;
    }
    const everyCity = [...index.cities].sort((a, b) => b.pop - a.pop).map((city) => toItem(city, L.latLng(city.center)));
    const everyCounty = index.counties.map((county) => (
      toItem(county, L.latLngBounds(county.polygons.flatMap(([outer]) => outer)).getCenter())));
    let [cities, counties] = [everyCity, everyCounty]; // of the state in focus, or all
    let chosenId = null;
    let selected = null;

    // Most important first: the chosen place, then larger cities, then counties.
    function candidates(zoom) {
      const population = minimumPopulation(zoom);
      const isChosen = ({ place }) => place.id === chosenId;
      const shown = [
        ...cities.filter(({ place }) => place.pop >= population),
        ...(zoom >= COUNTY_LABEL_ZOOM ? counties : []),
      ];
      return [...[...cities, ...counties].filter(isChosen), ...shown.filter((item) => !isChosen(item))];
    }

    function labelNode(place, point) {
      const chosen = place.id === chosenId ? ' chosen' : '';
      const node = UI.el('div', { class: `map-label ${place.type}${chosen}` }, UI.el('span', {}, place.name)); // its state is plain from the map
      L.DomUtil.setPosition(node, point);
      return node;
    }

    /** An element over the map, or the map itself, as a box in the labels' own pixels. */
    function boxOf(element) {
      const map0 = map.getContainer().getBoundingClientRect();
      const { left, right, top, bottom } = element.getBoundingClientRect();
      const { x, y } = map.containerPointToLayerPoint([0, 0]);
      return { left: left - map0.left + x, right: right - map0.left + x, top: top - map0.top + y, bottom: bottom - map0.top + y };
    }

    function draw() {
      const view = boxOf(map.getContainer());
      const taken = [boxOf(map.getContainer().querySelector('.leaflet-control-zoom'))];
      const path = selected === null ? [] : selected.path.map((point) => map.latLngToLayerPoint(point));
      const clearance = selected === null ? 0
        : Core.pathWidth(selected.ef, Core.zoomTier(map.getZoom())) / 2 + PATH_CLEARANCE;
      const nodes = [];
      for (const item of candidates(map.getZoom())) {
        const point = map.latLngToLayerPoint(item.position);
        const box = boxAt(widthOf(item), point);
        if (!Core.boxInside(box, view) || taken.some((other) => Core.boxesOverlap(box, other))) continue;
        if (Core.pathMeetsBox(path, grow(box, clearance))) continue;
        taken.push(box);
        nodes.push(labelNode(item.place, point));
      }
      pane.replaceChildren(...nodes);
    }

    map.on('moveend', draw);
    draw(); // the map already has its first view
    return {
      /** `state` is one of Core.STATES, or null for all. The names are drawn again with the next view. */
      focusOn(state) {
        const isInFocus = ({ place }) => state === null || Core.stateOfPlace(place.id) === state;
        [cities, counties] = [everyCity.filter(isInFocus), everyCounty.filter(isInFocus)];
      },
      setChosen(id) {
        chosenId = id;
        draw();
      },
      setSelected(tornado) {
        if (tornado === selected) return;
        selected = tornado;
        draw();
      },
    };
  }

  Object.assign(UI, { createLabels });
})();
