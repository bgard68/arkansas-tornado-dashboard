// The published file format: one assignment, one record per line, keys in a fixed order.

import { ARKANSAS } from './states.mjs';

const PREFIX = 'globalThis.TORNADO_DATA = ';
const SCHEMA_VERSION = 1;

/** Keeps the text safe in any HTML or script context. JSON.parse reads it back unchanged. */
export const toJson = (value) => JSON.stringify(value).replace(/[<\u2028\u2029]/g, (character) => (
  `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`));

function publicTornado(tornado, shareKey) {
  const { id, date, time, ef, inj, fat, lenMi, widYd, path, geom, counties, cities, startState, multiState } = tornado;
  return {
    id, date, time, year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)),
    ef, inj, fat, lenMi, widYd, path, point: path.length === 1, geom, counties, cities, startState, multiState,
    ...(multiState && { [shareKey]: tornado[shareKey] }),
    ...(tornado.locationConflict && { locationConflict: true }),
    ...(tornado.notes?.length > 0 && { notes: tornado.notes }),
    source: tornado.source, prelim: tornado.prelim,
  };
}

/**
 * The dataset exactly as published, without the fields only the build needs. Arkansas was the only
 * state at first, so its file names none; every other file says which state it holds.
 */
export function toPublic({ generatedAt, window, sources, tornadoes, counties, places, lastNight }, state = ARKANSAS) {
  return {
    schemaVersion: SCHEMA_VERSION, ...(state !== ARKANSAS && { state: state.code }), generatedAt, window, sources,
    tornadoes: tornadoes.map((tornado) => publicTornado(tornado, state.shareKey)),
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

const SUFFIX = ';\n';

/**
 * Reads back a file that is one assignment of plain JSON: the object between `prefix` and
 * the closing semicolon. `kind` names the file in the error, as in "Not a roads file".
 */
export function readAssignment(text, prefix, kind) {
  if (!text.startsWith(prefix) || !text.endsWith(SUFFIX)) throw new Error(`Not a ${kind} file`);
  return JSON.parse(text.slice(prefix.length, -SUFFIX.length));
}

/** Reads a published file back into an object. */
export function deserialize(text) {
  return readAssignment(text, PREFIX, 'tornado data');
}
