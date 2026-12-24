// Code systems shared by the sources: state and county FIPS, EF ratings, checked numbers.

export const ARKANSAS = 'AR';
export const ARKANSAS_FIPS = '05';
export const UNRATED = -1;

/** Arkansas and its neighbours: the only states an Arkansas tornado can start in. */
const REGION = [
  ['05', 'AR', 'ARKANSAS'],
  ['22', 'LA', 'LOUISIANA'],
  ['28', 'MS', 'MISSISSIPPI'],
  ['29', 'MO', 'MISSOURI'],
  ['40', 'OK', 'OKLAHOMA'],
  ['47', 'TN', 'TENNESSEE'],
  ['48', 'TX', 'TEXAS'],
];

export const REGION_STATES = new Set(REGION.map(([, abbr]) => abbr));
export const NEIGHBOUR_FIPS = REGION.map(([fips]) => fips).filter((fips) => fips !== ARKANSAS_FIPS);

const BY_FIPS = new Map(REGION.map(([fips, abbr]) => [fips, abbr]));
const BY_NAME = new Map(REGION.map(([, abbr, name]) => [name, abbr]));

/** Two-letter code, or null for a state that does not touch Arkansas. */
export const stateFromFips = (fips) => BY_FIPS.get(fips) ?? null;
export const stateFromName = (name) => BY_NAME.get(name) ?? null;

/** Five-digit FIPS of an Arkansas county from its county number; null for 0, which means "none". */
export function arkansasCounty(code) {
  const number = checkedCount(code, 149, 'Arkansas county code');
  if (number === 0) return null;
  if (number % 2 === 0) throw new RangeError(`Arkansas county code is not odd: ${code}`);
  return ARKANSAS_FIPS + String(number).padStart(3, '0');
}

/** Rating from "EF3", "EFU", "UNKNOWN", "3" or "-9". Unknown becomes -1; anything else throws. */
export function parseRating(text) {
  const value = String(text).trim();
  if (value === 'EFU' || value === 'UNKNOWN' || value === '-9') return UNRATED;
  const rated = /^(?:E?F)?([0-5])$/.exec(value);
  if (!rated) throw new RangeError(`Unknown tornado rating: ${value}`);
  return Number(rated[1]);
}

/** Finite number inside [min, max]; blank, non-numeric or out-of-range values throw. */
export function checkedNumber(value, min, max, label) {
  const text = String(value ?? '').trim();
  const number = text === '' ? NaN : Number(text);
  if (!Number.isFinite(number) || number < min || number > max) {
    throw new RangeError(`${label} is not a number from ${min} to ${max}: ${JSON.stringify(value)}`);
  }
  return number;
}

export const checkedLat = (value) => checkedNumber(value, 15, 72, 'Latitude');
export const checkedLon = (value) => checkedNumber(value, -180, -60, 'Longitude');

export function checkedCount(value, max, label) {
  const number = checkedNumber(value, 0, max, label);
  if (!Number.isInteger(number)) throw new RangeError(`${label} is not a whole number: ${value}`);
  return number;
}

/** A source's own record number, which becomes part of a published id. */
export function checkedId(value, pattern, label) {
  const text = String(value ?? '');
  if (!pattern.test(text)) throw new RangeError(`${label} is malformed: ${JSON.stringify(text.slice(0, 40))}`);
  return text;
}

const CONTROL_CHARACTERS = /[\p{Cc}\p{Zl}\p{Zp}]+/gu;

/** Plain single-line text from a source, with control characters removed and length capped. */
export function cleanText(value, maxLength) {
  return String(value ?? '').replace(CONTROL_CHARACTERS, ' ').trim().slice(0, maxLength);
}
