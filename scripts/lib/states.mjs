// Everything the build has to know about one state. The rules themselves are the same for all.
import { SANITY } from './config.mjs';
import { ARKANSAS_CODES, createStateCodes } from './codes.mjs';
import { COUNTY_WORDS, PARISH_WORDS } from './narrative.mjs';
import { NCEI_FIXES, NEIGHBOUR_OVERRIDES, SPC_FIXES } from './neighbour-overrides.mjs';
import { OVERRIDES } from './overrides.mjs';
import { STRUCK_TOWNS, TOWNS_OUTSIDE } from './struck-towns.mjs';
import { SURVEYED_TORNADOES } from './surveyed-tornadoes.mjs';

/** How NCEI writes a time zone, older files without the number, and the hours to add for CST. */
const CENTRAL = [['CST', 0], ['CST-6', 0]];
const CENTRAL_DAYLIGHT = [['CDT', -1], ['CDT-5', -1]];
const EASTERN = [['EST', -1], ['EST-5', -1], ['EDT', -2], ['EDT-4', -2]];
const MOUNTAIN = [['MST', 1], ['MST-7', 1], ['MDT', 0], ['MDT-6', 0]];

/** One search box, as west,south,east,north, for the damage surveys of all states but Arkansas. */
const REGION_SURVEYS = { box: '-106.7,25.8,-81.6,40.7', name: 'region' };

function createProfile(codes, details) {
  const isArkansas = codes === ARKANSAS_CODES;
  return {
    ...codes,
    slug: codes.name.toLowerCase(),
    /** The field with the state's own part of a tornado that crossed its border. */
    shareKey: codes.code.toLowerCase(),
    countyWords: COUNTY_WORDS,
    overrides: NEIGHBOUR_OVERRIDES[codes.code] ?? [],
    spcFixes: SPC_FIXES[codes.code] ?? [],
    nceiFixes: NCEI_FIXES[codes.code] ?? [],
    /** One table for all states; each row names the states it touches. */
    surveyedTornadoes: SURVEYED_TORNADOES,
    // Only Arkansas's towns have been compared with the written accounts, one by one.
    struckTowns: [],
    townsOutside: [],
    surveys: REGION_SURVEYS,
    hasReportsByOffice: true,
    zones: new Map([...CENTRAL, ...CENTRAL_DAYLIGHT, ...EASTERN, ...MOUNTAIN]),
    /** The name of a cached download or report that differs from state to state. */
    fileName: (name) => (isArkansas ? name : name.replace(/(?=\.[a-z]+$)/, `-${codes.code}`)),
    output: isArkansas ? 'data/tornado-data.js' : `assets/data/tornado-data-${codes.code.toLowerCase()}.js`,
    ...details,
  };
}

export const ARKANSAS = createProfile(ARKANSAS_CODES, {
  offices: ['LZK', 'TSA', 'SHV', 'MEG', 'JAN'],
  region: { south: 31, north: 39, west: -97, east: -87 },
  surveys: { box: '-95.2,32.6,-89.2,36.9' },
  hasReportsByOffice: false,
  zones: new Map(CENTRAL),
  overrides: OVERRIDES,
  struckTowns: STRUCK_TOWNS,
  townsOutside: TOWNS_OUTSIDE,
  minimums: SANITY,
});

const LOUISIANA = createProfile(createStateCodes({
  code: 'LA', neighbours: ['AR', 'MS', 'TX'], lastCounty: 127,
}), {
  offices: ['LIX', 'SHV', 'LCH', 'JAN'],
  region: { south: 28, north: 36, west: -97, east: -86 },
  countyWords: PARISH_WORDS,
  minimums: { counties: 64, places: 300, tornadoes: 2_000, surveyLines: 8_000, stormReports: 1_000 },
});

const MISSISSIPPI = createProfile(createStateCodes({
  code: 'MS', neighbours: ['AL', 'AR', 'LA', 'TN'], lastCounty: 163,
}), {
  offices: ['JAN', 'MEG', 'LIX', 'MOB'],
  region: { south: 29, north: 38, west: -95, east: -85 },
  minimums: { counties: 82, places: 295, tornadoes: 2_350, surveyLines: 8_000, stormReports: 1_000 },
});

const MISSOURI = createProfile(createStateCodes({
  code: 'MO', neighbours: ['AR', 'IA', 'IL', 'KS', 'KY', 'NE', 'OK', 'TN'], lastCounty: 229,
  // Ste. Genevieve County and the city of St. Louis.
  otherCounties: [186, 510],
}), {
  offices: ['EAX', 'SGF', 'LSX', 'PAH', 'MEG', 'DVN'],
  region: { south: 34, north: 43, west: -98, east: -86 },
  minimums: { counties: 115, places: 940, tornadoes: 1_980, surveyLines: 8_000, stormReports: 1_000 },
});

const OKLAHOMA = createProfile(createStateCodes({
  code: 'OK', neighbours: ['AR', 'CO', 'KS', 'MO', 'NM', 'TX'], lastCounty: 153,
}), {
  offices: ['OUN', 'TSA', 'AMA', 'SHV'],
  region: { south: 31, north: 40, west: -105, east: -92 },
  minimums: { counties: 77, places: 590, tornadoes: 3_100, surveyLines: 8_000, stormReports: 1_000 },
});

const TENNESSEE = createProfile(createStateCodes({
  code: 'TN', neighbours: ['AL', 'AR', 'GA', 'KY', 'MO', 'MS', 'NC', 'VA'], lastCounty: 189,
}), {
  offices: ['OHX', 'MEG', 'MRX', 'HUN'],
  region: { south: 33, north: 39, west: -93, east: -79 },
  minimums: { counties: 95, places: 340, tornadoes: 1_180, surveyLines: 8_000, stormReports: 1_000 },
});

const TEXAS = createProfile(createStateCodes({
  code: 'TX', neighbours: ['AR', 'LA', 'NM', 'OK'], lastCounty: 507,
}), {
  offices: ['FWD', 'EWX', 'HGX', 'CRP', 'BRO', 'SJT', 'MAF', 'LUB', 'AMA', 'OUN', 'SHV', 'LCH', 'EPZ'],
  region: { south: 25, north: 39, west: -108, east: -91 },
  minimums: { counties: 254, places: 1_215, tornadoes: 6_750, surveyLines: 8_000, stormReports: 1_000 },
});

const PROFILES = new Map([ARKANSAS, LOUISIANA, MISSISSIPPI, MISSOURI, OKLAHOMA, TENNESSEE, TEXAS]
  .map((profile) => [profile.code, profile]));

export const STATE_CODES = [...PROFILES.keys()];

/** The profile for a two-letter code from the command line. */
export function stateProfile(code) {
  const profile = PROFILES.get(code);
  if (!profile) throw new RangeError(`Unknown state ${JSON.stringify(code)}; use one of ${STATE_CODES.join(', ')}`);
  return profile;
}
