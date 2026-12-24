// The published file format: one assignment, one record per line, keys in a fixed order.

const PREFIX = 'globalThis.TORNADO_DATA = ';
const SCHEMA_VERSION = 1;

/** Keeps the text safe in any HTML or script context. JSON.parse reads it back unchanged. */
const toJson = (value) => JSON.stringify(value).replace(/[<\u2028\u2029]/g, (character) => (
  `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`));

function publicTornado(tornado) {
  const { id, date, time, ef, inj, fat, lenMi, widYd, path, geom, counties, cities, startState, multiState } = tornado;
  return {
    id, date, time, year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)),
    ef, inj, fat, lenMi, widYd, path, point: path.length === 1, geom, counties, cities, startState, multiState,
    ...(multiState && { ar: tornado.ar }),
    ...(tornado.locationConflict && { locationConflict: true }),
    ...(tornado.notes?.length > 0 && { notes: tornado.notes }),
    source: tornado.source, prelim: tornado.prelim,
  };
}

/** The dataset exactly as published, without the fields only the build needs. */
export function toPublic({ generatedAt, window, sources, tornadoes, counties, places, lastNight }) {
  return {
    schemaVersion: SCHEMA_VERSION, generatedAt, window, sources,
    tornadoes: tornadoes.map(publicTornado),
    counties: counties.map(({ fips, name, polygons }) => ({ fips, name, polygons })),
    places: places.map(({ geoid, name, kind, pop, lat, lon, polygons }) => (
      { geoid, name, kind, pop, lat, lon, polygons })),
    lastNight,
  };
}

const listByLine = (items) => (items.length === 0 ? '[]' : `[\n${items.map(toJson).join(',\n')}\n]`);

export function serialize(dataset) {
  const { lastNight, ...rest } = dataset;
  const { warnings, reports, ...night } = lastNight;
  const nightLines = [
    ...Object.entries(night).map(([key, value]) => `"${key}":${toJson(value)}`),
    `"warnings":${listByLine(warnings)}`, `"reports":${listByLine(reports)}`,
  ];
  const lines = Object.entries(rest).map(([key, value]) => (
    `"${key}":${Array.isArray(value) ? listByLine(value) : toJson(value)}`));
  return `${PREFIX}{\n${[...lines, `"lastNight":{\n${nightLines.join(',\n')}\n}`].join(',\n')}\n};\n`;
}

/** Reads a published file back into an object. */
export function deserialize(text) {
  if (!text.startsWith(PREFIX) || !text.endsWith(';\n')) throw new Error('Not a tornado data file');
  return JSON.parse(text.slice(PREFIX.length, -2));
}
