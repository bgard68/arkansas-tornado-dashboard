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
    /** One polygon per item, all in one style, with a hover tip built from the item. */
    function polygonGroup(items, style, tipFor) {
      const group = L.featureGroup();
      for (const item of items.filter(({ polygons }) => polygons.length > 0)) {
        const layer = L.polygon(item.polygons, { renderer, ...style(getPalette()) });
        layer.item = item;
        group.addLayer(layer);
      }
      return group.bindTooltip(({ item }) => tipFor(item), TIP);
    }

    const placeTip = ({ label }) => UI.mapTip(label, 'Click to select');
    function warnedTip(warning) {
      const { times, basis } = Core.describeWarning(warning, index);
      return UI.mapTip('Warned area, not a tornado path', times, basis);
    }

    function selectOnClick(group) {
      group.on('click', ({ layer: { item } }) => onSelectPlace({ type: item.type, id: item.id }));
    }
    function cityGroup(cities) {
      const group = polygonGroup(cities, cityStyle, placeTip);
      selectOnClick(group);
      return group;
    }
    /** The cities of one of several states: hundreds of outlines, only made once the state comes into view. */
    function citiesOf(state) {
      const isInState = ({ id }) => Core.stateOfPlace(id) === state;
      const [south, west, north, east] = Core.boundingBox(index.counties.filter(isInState).flatMap(({ polygons }) => polygons));
      let group = null;
      return {
        isNear: (view) => view.intersects([[south, west], [north, east]]),
        made: () => group,
        make: () => { group ??= cityGroup(index.cities.filter(isInState)); return group; },
      };
    }
    function citiesOfOnlyState() {
      const group = cityGroup(index.cities);
      return { isNear: () => true, made: () => group, make: () => group };
    }

    const counties = polygonGroup(index.counties, countyStyle, placeTip).addTo(map);
    const cities = Core.showsAllStates() ? Core.STATES.map(citiesOf) : [citiesOfOnlyState()];
    const warned = polygonGroup(warnings, warnedStyle, warnedTip);
    const chosen = L.featureGroup().addTo(map);
    function toggle(group, on) {
      if (on) group.addTo(map);
      else group.remove();
    }
    selectOnClick(counties);
    const cityGroups = () => cities.map(({ made }) => made()).filter((group) => group !== null);

    return {
      stateBounds: counties.getBounds(),
      warnedBounds: warned.getBounds(),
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
      restyle() {
        const palette = getPalette();
        counties.setStyle(countyStyle(palette));
        for (const group of cityGroups()) group.setStyle(cityStyle(palette));
        warned.setStyle(warnedStyle(palette));
        chosen.setStyle({ color: palette.accent, fillColor: palette.accent });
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
