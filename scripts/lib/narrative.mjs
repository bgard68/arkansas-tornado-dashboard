// Which counties an NCEI account names as places the tornado was in.

/** After "X County" these make it the name of a road or an agency, not of a place that was hit. */
const NOT_A_PLACE = '(?!\\s+(?:road|rd|highway|hwy|emergency|em|sheriff|courthouse|airport|office)\\b)';

/** About twice the longest real account. The search slows down with the square of the length. */
const MAX_ACCOUNT_LENGTH = 20_000;

/** What the state calls its counties, and how an account writes it. */
export const COUNTY_WORDS = { one: 'County', many: 'Counties', pattern: 'count(?:y|ies)' };
export const PARISH_WORDS = { one: 'Parish', many: 'Parishes', pattern: 'parish(?:es)?' };

const escapeForRegExp = (text) => text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');

/**
 * FIPS codes of the counties named in `text`, as "Clay County", "Clay and Greene Counties" or
 * "Clay-Greene County". The bare word is not enough: Clay, White and Union are ordinary words.
 */
export function countiesNamed(text, counties, { pattern } = COUNTY_WORDS) {
  if (text.length > MAX_ACCOUNT_LENGTH) {
    throw new RangeError(`NCEI account of ${text.length} characters; the limit is ${MAX_ACCOUNT_LENGTH}`);
  }
  const names = counties.map(({ name }) => escapeForRegExp(name)).join('|');
  const list = new RegExp(`\\b(?:${names})(?:(?:\\s*[-/,&]\\s*|,?\\s+and\\s+)(?:${names}))*\\s+${pattern}\\b${NOT_A_PLACE}`, 'gi');
  const found = (text.match(list) ?? []).join(' ');
  return counties.filter(({ name }) => new RegExp(`\\b${escapeForRegExp(name)}\\b`, 'i').test(found)).map(({ fips }) => fips);
}

/** The same for all county rows of a tornado, each read by itself. */
export function countiesInAccounts(accounts, counties, words = COUNTY_WORDS) {
  const named = new Set([...new Set(accounts)].flatMap((account) => countiesNamed(account, counties, words)));
  return counties.map(({ fips }) => fips).filter((fips) => named.has(fips));
}
