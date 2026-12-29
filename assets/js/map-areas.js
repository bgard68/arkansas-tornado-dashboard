// Areas under the paths: counties, city limits, the chosen place, and warned areas.
(() => {
  'use strict';
  const L = globalThis.L;
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  const METERS_PER_MILE = 1609.344;
  const CITY_ZOOM = 8; // further out, hundreds of tiny outlines only blur the map
  const TIP = { sticky: true, className: 'map-tip' };

  const countyStyle = (palette) => ({ color: palette.border, weight: 1, fillColor: palette.land, fillOpacity: 1 });
  const cityStyle = (palette) => ({ color: palette.cityBorder, weight: 0.75, fillColor: palette.city, fillOpacity: 1 });
  const chosenStyle = (palette) => ({ color: palette.accent, weight: 2.5, fillColor: palette.accent, fillOpacity: 0.08 });
  // Dashes mean "warned area" and nothing else on this page.
  const warnedStyle = (palette) => ({
    color: palette.warned, weight: 1.5, dashArray: '6 4', lineCap: 'butt', lineJoin: 'miter', fillColor: palette.warned, fillOpacity: 0.1,
  });

  function createAreaLayers({ map, renderer, index, warnings, getPalette, onSelectPlace }) {
    // One of Core.STATES, or null when everything on the map counts; and the place names to use.
    let focus = { state: null, index };
    const isInFocus = ({ id }) => focus.state === null || Core.stateOfPlace(id) === focus.state;

    // Over the street map a county or a city is its outline alone: a fill would cover the streets.
    let seeThrough = false;
    const overStreets = (look) => (seeThrough ? { ...look, fillOpacity: 0 } : look);

    /** Beside the state in focus a county is only a dim outline: no tip, no click. */
    function countyLook(county) {
      const inFocus = isInFocus(county);
      return { ...overStreets(countyStyle(inFocus ? getPalette() : getPalette().dimmed)), interactive: inFocus };
    }
    const cityLook = () => overStreets(cityStyle(getPalette()));
    const warnedLook = () => warnedStyle(getPalette());

    /** Adds one polygon per item to the group, in the style that `lookOf` gives it. */
    function fill(group, items, lookOf) {
      for (const item of items.filter(({ polygons }) => polygons.length > 0)) {
        const layer = L.polygon(item.polygons, { renderer, ...lookOf(item) });
        layer.item = item;
        group.addLayer(layer);
      }
    }
    /** The same in a new group, with a hover tip built from the item. */
    function polygonGroup(items, lookOf, tipFor) {
      const group = L.featureGroup();
      fill(group, items, lookOf);
      return group.bindTooltip(({ item }) => tipFor(item), TIP);
    }

    const placeTip = ({ id }) => UI.mapTip(focus.index.get(id).label, 'Click to select');
    function warnedTip(warning) {
      const { times, basis } = Core.describeWarning(warning, focus.index);
      return UI.mapTip('Warned area, not a tornado path', times, basis);
    }

    function selectOnClick(group) {
      group.on('click', ({ layer: { item } }) => onSelectPlace({ type: item.type, id: item.id }));
    }
    function cityGroup(cities) {
      const group = polygonGroup(cities, cityLook, placeTip);
      selectOnClick(group);
      return group;
    }
    function boundsOf(places) {
      const [south, west, north, east] = Core.boundingBox(places.flatMap(({ polygons }) => polygons));
      return [[south, west], [north, east]];
    }
    /** The cities of one of several states: hundreds of outlines, only made once the state comes into view. */
    function citiesOf(state) {
      const isInState = ({ id }) => Core.stateOfPlace(id) === state;
      const bounds = boundsOf(index.counties.filter(isInState));
      let group = null;
      return {
        isNear: (view) => (focus.state ?? state) === state && view.intersects(bounds),
        made: () => group,
        make: () => { group ??= cityGroup(index.cities.filter(isInState)); return group; },
      };
    }
    function citiesOfOnlyState() {
      const group = cityGroup(index.cities);
      return { isNear: () => true, made: () => group, make: () => group };
    }

    const counties = polygonGroup(index.counties, countyLook, placeTip).addTo(map);
    const cities = Core.showsAllStates() ? Core.STATES.map(citiesOf) : [citiesOfOnlyState()];
    const warned = polygonGroup(warnings, warnedLook, warnedTip);
    const chosen = L.featureGroup().addTo(map);
    function toggle(group, on) {
      if (on) group.addTo(map);
      else group.remove();
    }
    selectOnClick(counties);
    const cityGroups = () => cities.map(({ made }) => made()).filter((group) => group !== null);
    const restyleCounties = () => counties.eachLayer((layer) => layer.setStyle(countyLook(layer.item)));

    return {
      stateBounds: counties.getBounds(),
      /** The state in focus, or all there is. */
      focusBounds: () => boundsOf(index.counties.filter(isInFocus)),
      warnedBounds: () => warned.getBounds(),
      /** Everything shares one canvas, so the order is restored whenever a layer is added. */
      sendToBack() {
        for (const group of [warned, chosen, ...cityGroups(), counties]) {
          if (map.hasLayer(group)) group.bringToBack();
        }
      },
      /** `radiusMiles` draws the search circle around a city center, or null for none. */
      choose(place, radiusMiles) {
        chosen.clearLayers();
        if (place === null) return;
        const style = { renderer, interactive: false, ...chosenStyle(getPalette()) };
        if (place.polygons.length > 0) chosen.addLayer(L.polygon(place.polygons, style));
        if (radiusMiles !== null) {
          chosen.addLayer(L.circle(place.center, { ...style, radius: radiusMiles * METERS_PER_MILE, weight: 1.5 }));
        }
      },
      showWarned: (on) => toggle(warned, on),
      /** Shows city outlines when `view` is close enough. Returns whether it added any. */
      showCities(zoom, view) {
        let added = false;
        for (const { isNear, made, make } of cities) {
          const wanted = zoom >= CITY_ZOOM && isNear(view);
          const group = wanted ? make() : made();
          if (group === null || wanted === map.hasLayer(group)) continue;
          toggle(group, wanted);
          added ||= wanted;
        }
        return added;
      },
      /** `state` is one of Core.STATES, or null for all; `names` its place index and `list` its warnings. */
      focusOn(state, names, list) {
        focus = { state, index: names };
        counties.closeTooltip();
        restyleCounties();
        warned.clearLayers();
        fill(warned, list, warnedLook);
      },
      /** Counties and cities without their fills, for the street map, or with them again. They take a click either way. */
      setSeeThrough(on) {
        seeThrough = on;
        restyleCounties();
        for (const group of cityGroups()) group.setStyle(cityLook());
      },
      restyle() {
        const { accent } = getPalette();
        restyleCounties();
        for (const group of cityGroups()) group.setStyle(cityLook());
        warned.setStyle(warnedLook());
        chosen.setStyle({ color: accent, fillColor: accent });
      },
    };
  }

  /** The map area to zoom to for a chosen place. */
  function boundsOfPlace(place, radiusMiles) {
    if (radiusMiles !== null) return L.latLng(place.center).toBounds(2 * radiusMiles * METERS_PER_MILE);
    if (place.polygons.length > 0) return L.latLngBounds(place.polygons.flatMap(([outer]) => outer));
    return L.latLng(place.center).toBounds(METERS_PER_MILE);
  }

  Object.assign(UI, { createAreaLayers, boundsOfPlace });
})();
