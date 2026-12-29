// Which tornadoes match the current filters, including the chosen county or city.
// Pure code, no DOM.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  const SEASONS = [
    { id: 'spring', label: 'Spring (Mar-May)', months: [3, 4, 5] },
    { id: 'summer', label: 'Summer (Jun-Aug)', months: [6, 7, 8] },
    { id: 'fall', label: 'Fall (Sep-Nov)', months: [9, 10, 11] },
    { id: 'winter', label: 'Winter (Dec-Feb)', months: [12, 1, 2] },
  ];

  // 'limits' = the tornado is listed for the city; a number = miles from the city center.
  const CITY_SCOPES = ['limits', 5, 10, 25];

  /** Every tornado there is. */
  const defaultFilters = (window) => ({
    place: null,
    cityScope: 'limits',
    fromYear: window.startYear,
    toYear: window.endYear,
    minEf: null, // null = every rating, unknown included
    period: 'all', // 'all', a season id, or a month number as text
  });

  const OPENING_YEARS = 3;
  /** What the page opens with, and Reset goes back to: the last years only, so single paths can be made out. */
  const openingFilters = (window) => ({
    ...defaultFilters(window), fromYear: Math.max(window.startYear, window.endYear - OPENING_YEARS + 1),
  });

  /** Whether Reset would change anything. */
  function hasActiveFilters(filters, window) {
    const defaults = openingFilters(window);
    // The distance choice only matters while a city is chosen, so it does not count alone.
    return ['place', 'fromYear', 'toYear', 'minEf', 'period'].some((key) => filters[key] !== defaults[key]);
  }

  function monthsFor(period) {
    if (period === 'all') return null;
    const season = SEASONS.find(({ id }) => id === period);
    return season ? season.months : [Number(period)];
  }

  function hitsPlace(tornado, place, cityScope, index) {
    if (place.type === 'county') return tornado.counties.includes(place.id);
    if (cityScope === 'limits') return tornado.cities.includes(place.id);
    if (tornado.locationConflict) return false; // its drawn position cannot be trusted
    return Core.distanceToPathMiles(index.get(place.id).center, tornado.path) <= cityScope;
  }

  function filterTornadoes(tornadoes, filters, index) {
    const months = monthsFor(filters.period);
    return tornadoes.filter((t) => t.year >= filters.fromYear
      && t.year <= filters.toYear
      && (filters.minEf === null || t.ef >= filters.minEf)
      && (months === null || months.includes(t.month))
      && (filters.place === null || hitsPlace(t, filters.place, filters.cityScope, index)));
  }

  Object.assign(Core, { SEASONS, CITY_SCOPES, defaultFilters, openingFilters, hasActiveFilters, filterTornadoes });
})();
