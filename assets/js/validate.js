// Checks the data file at the boundary, before anything else reads it.
// Pure code, no DOM.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  const MAX_REPORTED = 8;
  const MAX_NOTES = 5;
  const MAX_NOTE_LENGTH = 500;
  const SOURCES = new Set(['spc', 'ncei', 'dat']);
  const GEOMETRIES = new Set(['survey', 'segments', 'line', 'point']);
  const ISO_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
  const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
  const FIPS = /^05\d{3}$/;
  const GEOID = /^05\d{5}$/;

  const isText = (value) => typeof value === 'string' && value.trim() !== '';
  const isCount = (value) => Number.isInteger(value) && value >= 0;
  const isAmount = (value) => Number.isFinite(value) && value >= 0;
  const isDate = (value) => typeof value === 'string' && ISO_DATE.test(value);
  const isInstant = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value));
  const isLat = (value) => Number.isFinite(value) && value >= 20 && value <= 55;
  const isLon = (value) => Number.isFinite(value) && value >= -130 && value <= -60;
  const isPoint = (value) => Array.isArray(value) && value.length === 2 && isLat(value[0]) && isLon(value[1]);
  const isRing = (value) => Array.isArray(value) && value.length >= 3 && value.every(isPoint);
  const isPolygonList = (value) => Array.isArray(value)
    && value.every((polygon) => Array.isArray(polygon) && polygon.length > 0 && polygon.every(isRing));

  /** Returns the address only when it is a well-formed https link, otherwise null. */
  function safeHttpsUrl(value) {
    if (typeof value !== 'string' || !URL.canParse(value)) return null;
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  }

  // Each rule is [field, test]. A row's problems are the rules it fails.
  const COUNTY_RULES = [
    ['fips', (c) => FIPS.test(c.fips)],
    ['name', (c) => isText(c.name)],
    ['polygons', (c) => isPolygonList(c.polygons) && c.polygons.length > 0],
  ];
  const PLACE_RULES = [
    ['geoid', (p) => GEOID.test(p.geoid)],
    ['name', (p) => isText(p.name)],
    ['kind', (p) => isText(p.kind)],
    ['pop', (p) => p.pop === null || isCount(p.pop)],
    ['lat/lon', (p) => isLat(p.lat) && isLon(p.lon)],
    ['polygons', (p) => isPolygonList(p.polygons)],
  ];
  const SOURCE_RULES = [
    ['id', (s) => isText(s.id)],
    ['name', (s) => isText(s.name)],
    ['url', (s) => safeHttpsUrl(s.url) !== null],
    ['retrieved', (s) => isDate(s.retrieved)],
    ['coverage', (s) => isText(s.coverage)],
  ];
  const REPORT_RULES = [
    ['time', (r) => isInstant(r.time)],
    ['type', (r) => isText(r.type)],
    ['lat/lon', (r) => isLat(r.lat) && isLon(r.lon)],
  ];

  // The same five figures describe a whole track and its Arkansas part.
  const FIGURE_RULES = [
    ['ef', (f) => Number.isInteger(f.ef) && f.ef >= -1 && f.ef <= 5],
    ['inj', (f) => isCount(f.inj)],
    ['fat', (f) => isCount(f.fat)],
    ['lenMi', (f) => isAmount(f.lenMi)],
    ['widYd', (f) => f.widYd === null || isAmount(f.widYd)],
  ];

  // Notes are shown to readers, so their number and length are bounded.
  const hasValidNotes = ({ notes }) => notes === undefined || (Array.isArray(notes) && notes.length <= MAX_NOTES
    && notes.every((note) => isText(note) && note.length <= MAX_NOTE_LENGTH));

  /** Multi-state tornadoes must say `ar` (figures, or null for "no split"); others must not have figures. */
  function hasValidArkansasPart({ multiState, ar }) {
    if (ar === null) return true;
    if (ar === undefined) return !multiState;
    return multiState === true && typeof ar === 'object' && FIGURE_RULES.every(([, passes]) => passes(ar));
  }

  const tornadoRules = (window, fipsSet, geoidSet) => [
    ['id', (t) => isText(t.id)],
    ['date', (t) => isDate(t.date) && t.date >= window.start && t.date <= window.end],
    ['time', (t) => t.time === null || CLOCK.test(t.time)],
    ['year/month', (t) => isDate(t.date)
      && t.year === Number(t.date.slice(0, 4)) && t.month === Number(t.date.slice(5, 7))],
    ...FIGURE_RULES,
    ['ar', hasValidArkansasPart],
    ['notes', hasValidNotes],
    ['locationConflict', (t) => t.locationConflict === undefined || typeof t.locationConflict === 'boolean'],
    ['geom', (t) => GEOMETRIES.has(t.geom) && (t.geom === 'point') === t.point],
    ['path', (t) => Array.isArray(t.path) && t.path.length > 0 && t.path.every(isPoint)],
    ['point', (t) => typeof t.point === 'boolean'],
    ['counties', (t) => Array.isArray(t.counties) && t.counties.every((fips) => fipsSet.has(fips))],
    ['cities', (t) => Array.isArray(t.cities) && t.cities.every((geoid) => geoidSet.has(geoid))],
    ['startState', (t) => /^[A-Z]{2}$/.test(t.startState)],
    ['multiState', (t) => typeof t.multiState === 'boolean'],
    ['source', (t) => SOURCES.has(t.source)],
    ['prelim', (t) => typeof t.prelim === 'boolean'],
  ];
  const warningRules = (fipsSet) => [
    ['id', (w) => isText(w.id)],
    ['office', (w) => isText(w.office)],
    ['issued', (w) => isInstant(w.issued)],
    ['expires', (w) => isInstant(w.expires)],
    ['basis', (w) => isText(w.basis)],
    ['polygons', (w) => isPolygonList(w.polygons) && w.polygons.length > 0],
    ['counties', (w) => Array.isArray(w.counties) && w.counties.every((fips) => fipsSet.has(fips))],
  ];

  function checkRows(label, rows, rules, key) {
    if (!Array.isArray(rows)) return [`${label}: list is missing`];
    const problems = [];
    const seen = new Set();
    rows.forEach((row, index) => {
      const name = `${label} row ${index + 1}`;
      if (row === null || typeof row !== 'object') {
        problems.push(`${name}: not a record`);
        return;
      }
      const failed = rules.filter(([, passes]) => !passes(row)).map(([field]) => field);
      if (failed.length > 0) problems.push(`${name}: bad ${failed.join(', ')}`);
      if (key && seen.has(row[key])) problems.push(`${name}: repeated ${key}`);
      if (key) seen.add(row[key]);
    });
    return problems;
  }

  function checkLastNight(night, fipsSet) {
    if (night === null || typeof night !== 'object') return ['lastNight: section is missing'];
    const problems = [];
    if (!isDate(night.nightOf)) problems.push('lastNight: bad nightOf');
    for (const field of ['windowStart', 'windowEnd', 'checkedAt']) {
      if (!isInstant(night[field])) problems.push(`lastNight: bad ${field}`);
    }
    if (!isCount(night.confirmedTornadoes)) problems.push('lastNight: bad confirmedTornadoes');
    return problems.concat(
      checkRows('warnings', night.warnings, warningRules(fipsSet), 'id'),
      checkRows('storm reports', night.reports, REPORT_RULES),
    );
  }

  const isWindow = (window) => window !== null && typeof window === 'object'
    && isDate(window.start) && isDate(window.end)
    && Number.isInteger(window.startYear) && Number.isInteger(window.endYear)
    && window.startYear <= window.endYear;

  function findProblems(data) {
    if (data === null || typeof data !== 'object') return ['the data file did not load'];
    if (data.schemaVersion !== 1) return ['the data file has an unexpected schema version'];
    if (!isWindow(data.window ?? null)) return ['the date window is missing or malformed'];
    const problems = isInstant(data.generatedAt) ? [] : ['bad generatedAt'];
    problems.push(
      ...checkRows('sources', data.sources, SOURCE_RULES, 'id'),
      ...checkRows('counties', data.counties, COUNTY_RULES, 'fips'),
      ...checkRows('places', data.places, PLACE_RULES, 'geoid'),
    );
    // Later checks look up counties and places, so stop here if those lists are unusable.
    if (problems.length > 0) return problems;
    const fipsSet = new Set(data.counties.map((c) => c.fips));
    const geoidSet = new Set(data.places.map((p) => p.geoid));
    return [
      ...checkRows('tornadoes', data.tornadoes, tornadoRules(data.window, fipsSet, geoidSet), 'id'),
      ...checkLastNight(data.lastNight ?? null, fipsSet),
    ];
  }

  /** `problems` is capped for display; `total` is the full count. */
  function validateData(data) {
    const problems = findProblems(data ?? null);
    return { ok: problems.length === 0, total: problems.length, problems: problems.slice(0, MAX_REPORTED) };
  }

  Object.assign(Core, { validateData, safeHttpsUrl });
})();
