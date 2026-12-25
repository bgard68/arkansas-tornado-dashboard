// Counties and cities: lookup by id, display names, and text search.
// Pure code, no DOM. A "place reference" elsewhere is { type: 'county' | 'city', id }.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  const normalize = (text) => text
    .normalize('NFD')
    .replace(/[^\p{Letter}\p{Number}\s]/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

  // The other common way to write a word that place names use. St. is already "st" by now.
  const OTHER_SPELLING = { fort: 'ft', mount: 'mt', st: 'saint', ste: 'sainte' };

  /** Every way a name may be typed: "Fort Smith" is also found as "ft smith". */
  function searchKeys(name) {
    const key = normalize(name);
    const other = key.replace(/\b(?:fort|mount|ste?)\b/g, (word) => OTHER_SPELLING[word]);
    return other === key ? [key] : [key, other];
  }

  const LARGE_CITY = 10_000; // people; cities this big are listed above counties that match as well

  const KIND_NAMES = new Map([['town', 'Town'], ['village', 'Village']]); // every other kind is a city

  // St. Louis belongs to no county. The data lists it with the counties, as "St. Louis city".
  const isIndependentCity = (name) => / city$/i.test(name);

  /** "Clark County", "Caddo Parish" or "St. Louis city", whether or not the name already says so. */
  const countyLabel = (name) => (/\b(?:county|parish)$/i.test(name) || isIndependentCity(name)
    ? name : `${name} ${Core.shownState().area.One}`);

  /** For places under a heading that already says county or parish. */
  const shortCountyName = (label) => label.replace(/ (?:County|Parish)$/, '');

  function countyEntry(county) {
    const label = countyLabel(county.name);
    return {
      type: 'county',
      id: county.fips,
      label,
      detail: isIndependentCity(label) ? 'Independent city' : Core.shownState().area.One,
      polygons: county.polygons,
      pop: 0,
      keys: searchKeys(label),
    };
  }

  /** Returns a function that finds the county a point is in; Texas asks it 1,200 times. */
  function countyFinder(counties) {
    const boxed = counties.map((county) => ({ county, bounds: Core.boundingBox(county.polygons) }));
    return (point) => boxed.find(({ county, bounds }) => (
      Core.pointInBounds(point, bounds) && Core.pointInPolygons(point, county.polygons)))?.county;
  }

  function cityEntry(place, countyAt) {
    const center = [place.lat, place.lon];
    const home = countyAt(center);
    const kind = KIND_NAMES.get(place.kind) ?? 'City';
    return {
      type: 'city',
      id: place.geoid,
      label: place.name,
      detail: home && !isIndependentCity(home.label) ? `${kind} in ${home.label}` : kind,
      center,
      polygons: place.polygons,
      pop: place.pop ?? 0,
      keys: searchKeys(place.name),
    };
  }

  function buildPlaceIndex(data) {
    const counties = data.counties.map(countyEntry);
    const countyAt = countyFinder(counties);
    const cities = data.places.map((place) => cityEntry(place, countyAt));
    const byId = new Map([...counties, ...cities].map((entry) => [entry.id, entry]));
    return {
      counties,
      cities,
      get: (id) => byId.get(id),
      labels: (ids) => ids.map((id) => byId.get(id).label),
    };
  }

  // Lower is better; Infinity means no match.
  function keyRank(key, query) {
    if (key === query) return 0;
    if (key === `${query} ${Core.shownState().area.one}`) return 1;
    if (key.startsWith(query)) return 2;
    if (key.includes(` ${query}`)) return 3;
    return key.includes(query) ? 4 : Infinity;
  }

  const matchRank = ({ keys }, query) => Math.min(...keys.map((key) => keyRank(key, query)));

  /** Among equally good matches: large cities, then counties, then smaller places. */
  function sizeRank({ type, pop }) {
    if (type === 'county') return 1;
    return pop >= LARGE_CITY ? 0 : 2;
  }

  /** Best matches first; with an empty query, the largest cities. */
  function searchPlaces(index, text, limit = 10) {
    const query = normalize(text);
    if (query === '') return [...index.cities].sort((a, b) => b.pop - a.pop).slice(0, limit);
    return [...index.counties, ...index.cities]
      .map((entry) => ({ entry, rank: matchRank(entry, query) }))
      .filter(({ rank }) => rank !== Infinity)
      .sort((a, b) => a.rank - b.rank
        || sizeRank(a.entry) - sizeRank(b.entry)
        || b.entry.pop - a.entry.pop
        || a.entry.label.localeCompare(b.entry.label))
      .slice(0, limit)
      .map(({ entry }) => entry);
  }

  Object.assign(Core, { buildPlaceIndex, searchPlaces, countyLabel, shortCountyName });
})();
