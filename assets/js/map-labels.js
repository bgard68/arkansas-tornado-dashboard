// County and city names on the map, a dot for each city and a star for a capital, and the names
// of states: more appear as you zoom in. None overlap, none are cut
// off, and none cover the selected path or the zoom buttons.
(() => {
  'use strict';
  const L = globalThis.L;
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  // [below this zoom, smallest city population that gets a label]
  const CITY_STEPS = [[6, 100000], [7.5, 26000], [8.25, 15000], [9, 5000], [10, 1200]];
  const ALL_STATES_STEP = [6, 130000]; // seven states side by side leave room for few names
  const COUNTY_LABEL_ZOOM = 7.75;
  const MAJOR_CITY = 45000; // people: from here on a city has the larger dot
  /**
   * The room a name takes, by kind, as map.css draws it: its font, line and the room beside its
   * letters in pixels. A city's name starts `gap` pixels beside its place, where its mark
   * stands, which reaches `mark` pixels to the other side. Other names are centered on their place.
   */
  const LOOKS = {
    capital: { font: '700 17px system-ui, sans-serif', height: 16, letterSpace: 0, gap: 13, mark: 10 },
    city: { font: '700 13px system-ui, sans-serif', height: 16, letterSpace: 0, gap: 8, mark: 5 },
    county: { font: '600 12px system-ui, sans-serif', height: 16, letterSpace: 0.5 },
    state: { font: '400 16px Georgia, serif', height: 8, letterSpace: 2.3 }, // capitals only, 11 pixels high: the air around makes up the rest
  };
  const AIR = 6; // around a name's letters, both sides together
  const PATH_CLEARANCE = 6; // the selected path's halo, and a little air

  function minimumPopulation(zoom) {
    const steps = Core.showsAllStates() ? [ALL_STATES_STEP, ...CITY_STEPS] : CITY_STEPS;
    return steps.find(([below]) => zoom < below)?.[1] ?? 0;
  }

  /** `onDraw()` runs each time the names were written again, for what has to fit in around them. */
  function createLabels({ map, index, onDraw = () => {} }) {
    const pane = map.createPane('labels');
    pane.classList.add('map-labels', 'leaflet-zoom-hide');
    const ruler = document.createElement('canvas').getContext('2d');

    const lookOf = ({ type, id }) => (type === 'city' && Core.isCapital(id) ? 'capital' : type);
    const toItem = (place, position) => ({ place, position, look: lookOf(place), width: null });
    /** Measured when a name is first wanted: of the thousands, most never are. */
    function widthOf(item) {
      if (item.width === null) {
        const { name } = item.place;
        const { font, letterSpace } = LOOKS[item.look];
        ruler.font = font;
        item.width = ruler.measureText(name).width + name.length * letterSpace + AIR;
      }
      return item.width;
    }
    /** Where a name may go, best first: a city's is right of its mark, or left of it. Each is { box, side }. */
    function placesFor(item, { x, y }) {
      const { height, gap = null, mark } = LOOKS[item.look];
      const width = widthOf(item);
      if (gap === null) return [{ box: Core.roomAround({ width, height }, { x, y }), side: '' }];
      const shift = (gap + width - mark) / 2;
      return [[shift, ''], [-shift, ' left']].map(([by, side]) => (
        { box: Core.roomAround({ width: mark + gap + width, height }, { x: x + by, y }), side }));
    }
    const everyCity = [...index.cities].sort((a, b) => b.pop - a.pop).map((city) => toItem(city, L.latLng(city.center)));
    const everyCounty = index.counties.map((county) => (
      toItem(county, L.latLngBounds(county.polygons.flatMap(([outer]) => outer)).getCenter())));
    const stateNames = (state) => Core.stateNamesOn(state).map(({ name, position, drop }) => (
      { ...toItem({ type: 'state', id: `state ${name}`, name: name.toUpperCase() }, L.latLng(position)), drop }));
    let states = stateNames(Core.shownState());
    let [cities, counties] = [everyCity, everyCounty]; // of the state in focus, or all
    let chosenId = null;
    let selected = null;
    let layout = null; // what the last drawing took, see layout() below

    // Most important first: the chosen place, the capital, larger cities, counties, states.
    function candidates(zoom) {
      const population = minimumPopulation(zoom);
      const isChosen = ({ place }) => place.id === chosenId;
      // In the order of the states, so that the home state's capital is never the one without room.
      const capitals = Core.STATES.flatMap(({ capital }) => cities.filter(({ place }) => place.id === capital));
      const shown = [
        ...capitals,
        ...cities.filter(({ look, place }) => look !== 'capital' && place.pop >= population),
        ...(zoom >= COUNTY_LABEL_ZOOM ? counties : []),
        ...states,
      ];
      return [...[...cities, ...counties].filter(isChosen), ...shown.filter((item) => !isChosen(item))];
    }

    /** A star for a capital, a dot for another city, nothing for the rest. */
    function markOf({ look, place }) {
      if (look === 'capital') return [UI.el('i', { class: 'star' })];
      if (look === 'city') return [UI.el('i', { class: place.pop >= MAJOR_CITY ? 'dot major' : 'dot' })];
      return [];
    }
    function labelNode(item, point, side) {
      const { place, look } = item;
      const chosen = place.id === chosenId ? ' chosen' : '';
      const node = UI.el('div', { class: `map-label ${look}${side}${chosen}` }, UI.el('span', {}, place.name), ...markOf(item)); // its state is plain from the map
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
        const { x, y } = map.latLngToLayerPoint(item.position);
        const point = L.point(x, y + (item.drop ?? 0));
        const place = placesFor(item, point).find(({ box }) => Core.hasRoom(box, { view, taken, path, clearance }));
        if (place === undefined) continue;
        taken.push(place.box);
        nodes.push(labelNode(item, point, place.side));
      }
      pane.replaceChildren(...nodes);
      layout = { view, taken, path, clearance };
      onDraw();
    }

    map.on('moveend', draw);
    draw(); // the map already has its first view
    return {
      /**
       * What the names take, in the labels' own pixels: `view` is the map, `taken` the boxes of
       * the zoom buttons and of every name, `path` the selected path, which nothing may come
       * nearer than `clearance`.
       */
      layout: () => layout,
      /** `state` is one of Core.STATES, or null for all. The names are drawn again with the next view. */
      focusOn(state) {
        const isInFocus = ({ place }) => state === null || Core.stateOfPlace(place.id) === state;
        [cities, counties] = [everyCity.filter(isInFocus), everyCounty.filter(isInFocus)];
        states = stateNames(state ?? Core.ALL_STATES);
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
