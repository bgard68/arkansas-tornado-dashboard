// County codes (UGC line) in the text of an NWS warning: the counties NWS officially warned.
import { ARKANSAS } from './states.mjs';

/**
 * FIPS codes of the state's counties named in a warning.
 * The line looks like "ARC033-047-OKC001-230600-": a state and "C" for county start a run of
 * numbers, "101>105" is a range, and the last group is the expiry day and time.
 */
export function countiesInWarning(text, target = ARKANSAS) {
  const codes = /^([A-Z]{2}C\d{3}[-\dA-Z>\r\n]*?-)\d{6}-\s*$/m.exec(text);
  if (!codes) throw new Error('Warning text has no county line');
  const counties = new Set();
  let state = '';
  for (const part of codes[1].replace(/\s/g, '').split('-').filter(Boolean)) {
    const group = /^(?:([A-Z]{2})C)?(\d{3})(?:>(\d{3}))?$/.exec(part);
    if (!group) throw new Error(`Unexpected county code in a warning: ${part}`);
    const [, newState, first, last = first] = group;
    state = newState ?? state;
    if (state !== target.code) continue;
    const named = first === last ? [target.countyFips(first)] : target.countyRange(Number(first), Number(last));
    for (const fips of named) counties.add(fips);
  }
  return [...counties].sort();
}
