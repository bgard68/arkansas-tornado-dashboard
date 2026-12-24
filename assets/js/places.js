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

  const countyLabel = (name) => (/\bcounty$/i.test(name) ? name : `${name} County`);

  /** For places under a heading that already says county. */
  const shortCountyName = (label) => label.replace(/ County$/, '');

  function countyEntry(county) {
    const label = countyLabel(county.name);
    return {
      type: 'county', id: county.fips, label, detail: 'County', polygons: county.polygons, pop: 0, key: normalize(label),
    };
  }

  function cityEntry(place, counties) {
    const center = [place.lat, place.lon];
    const home = counties.find((county) => Core.pointInPolygons(center, county.polygons));
    const kind = place.kind === 'town' ? 'Town' : 'City';
    return {
      type: 'city',
      id: place.geoid,
      label: place.name,
      detail: home ? `${kind} in ${home.label}` : kind,
      center,
      polygons: place.polygons,
      pop: place.pop ?? 0,
      key: normalize(place.name),
    };
  }

  function buildPlaceIndex(data) {
    const counties = data.counties.map(countyEntry);
    const cities = data.places.map((place) => cityEntry(place, counties));
    const byId = new Map([...counties, ...cities].map((entry) => [entry.id, entry]));
    return {
      counties,
      cities,
      get: (id) => byId.get(id),
      labels: (ids) => ids.map((id) => byId.get(id).label),
    };
  }

  // Lower is better; null means no match.
  function matchRank(entry, query) {
    if (entry.key === query) return 0;
    if (entry.key.startsWith(query)) return 1;
    if (entry.key.includes(` ${query}`)) return 2;
    return entry.key.includes(query) ? 3 : null;
  }

  /** Best matches first; with an empty query, the largest cities. */
  function searchPlaces(index, text, limit = 10) {
    const query = normalize(text);
    if (query === '') return [...index.cities].sort((a, b) => b.pop - a.pop).slice(0, limit);
    return [...index.counties, ...index.cities]
      .map((entry) => ({ entry, rank: matchRank(entry, query) }))
      .filter(({ rank }) => rank !== null)
      .sort((a, b) => a.rank - b.rank
        || Number(a.entry.type === 'city') - Number(b.entry.type === 'city')
        || b.entry.pop - a.entry.pop
        || a.entry.label.localeCompare(b.entry.label))
      .slice(0, limit)
      .map(({ entry }) => entry);
  }

  Object.assign(Core, { buildPlaceIndex, searchPlaces, shortCountyName });
})();
