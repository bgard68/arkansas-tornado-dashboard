// Code systems shared by the sources: state and county FIPS, EF ratings, checked numbers.

export const UNRATED = -1;

/** The seven states of the dashboard and every state that borders one of them. */
const US_STATES = new Map([
  ['AL', ['01', 'Alabama']], ['AR', ['05', 'Arkansas']], ['CO', ['08', 'Colorado']], ['GA', ['13', 'Georgia']],
  ['IL', ['17', 'Illinois']], ['IA', ['19', 'Iowa']], ['KS', ['20', 'Kansas']], ['KY', ['21', 'Kentucky']],
  ['LA', ['22', 'Louisiana']], ['MS', ['28', 'Mississippi']], ['MO', ['29', 'Missouri']], ['NE', ['31', 'Nebraska']],
  ['NM', ['35', 'New Mexico']], ['NC', ['37', 'North Carolina']], ['OK', ['40', 'Oklahoma']], ['TN', ['47', 'Tennessee']],
  ['TX', ['48', 'Texas']], ['VA', ['51', 'Virginia']],
]);

/**
 * The codes of one state and its neighbours, the only states its tornadoes can start in.
 * County numbers are odd up to `lastCounty`, except the ones in `otherCounties`.
 */
export function createStateCodes({ code, neighbours, lastCounty, otherCounties = [] }) {
  const [fips, name] = US_STATES.get(code);
  const region = [code, ...neighbours].map((abbr) => [abbr, ...US_STATES.get(abbr)]);
  const byFips = new Map(region.map(([abbr, stateFips]) => [stateFips, abbr]));
  const byName = new Map(region.map(([abbr, , stateName]) => [stateName.toUpperCase(), abbr]));
  const isCounty = (number) => (number % 2 === 1 && number <= lastCounty) || otherCounties.includes(number);
  return {
    code, fips, name,
    regionStates: new Set(byFips.values()),
    neighbourFips: neighbours.map((abbr) => US_STATES.get(abbr)[0]).sort(),
    /** Two-letter code, or null for a state that does not touch this one. */
    stateFromFips: (value) => byFips.get(value) ?? null,
    stateFromName: (value) => byName.get(value) ?? null,
    /** Five-digit FIPS from a county number; null for 0, which means "none". */
    countyFips(value) {
      const number = checkedCount(value, 999, `${name} county code`);
      if (number === 0) return null;
      if (!isCounty(number)) throw new RangeError(`${name} has no county with code ${value}`);
      return fips + String(number).padStart(3, '0');
    },
    /** All counties numbered from `first` to `last`, as NWS warnings write a range. */
    countyRange: (first, last) => Array.from({ length: last - first + 1 }, (_, index) => first + index)
      .filter(isCounty).map((number) => fips + String(number).padStart(3, '0')),
  };
}

export const ARKANSAS_CODES = createStateCodes({
  code: 'AR', neighbours: ['LA', 'MS', 'MO', 'OK', 'TN', 'TX'], lastCounty: 149,
});
/** The same functions for Arkansas alone, for the tests of its codes. */
export const { stateFromFips, stateFromName, countyFips: arkansasCounty } = ARKANSAS_CODES;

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
