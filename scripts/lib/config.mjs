// Fixed settings: where data comes from, and the limits a refresh must respect.

/** The night shown as "last night" unless --night is given. */
export const DEFAULT_NIGHT = '2026-12-22';

/** The dashboard covers this many calendar years, ending with the night's year. */
export const YEARS_COVERED = 50;

/** Last year in SPC's published files; the current year follows it. See "Yearly rollover" in docs/DATA.md. */
export const SPC_LAST_YEAR = 2025;

/** About 11 metres. Paths and boundaries are rounded before any test, so the file reproduces it. */
export const COORDINATE_DECIMALS = 4;

const SPC_DATA = 'https://www.spc.noaa.gov/wcm/data';
const TIGERWEB = 'https://tigerweb.geo.census.gov/arcgis/rest/services/Generalized_ACS2024';

export const URLS = {
  spcTornadoes: `${SPC_DATA}/1950-${SPC_LAST_YEAR}_actual_tornadoes.csv`,
  spcSegments: `${SPC_DATA}/1950-${SPC_LAST_YEAR}_all_tornadoes.csv`,
  nceiIndex: 'https://www.ncei.noaa.gov/pub/data/swdi/stormevents/csvfiles/',
  datLines: 'https://services.dat.noaa.gov/arcgis/rest/services/nws_damageassessmenttoolkit/DamageViewer/FeatureServer/1',
  iem: 'https://mesonet.agron.iastate.edu/geojson',
  iemText: 'https://mesonet.agron.iastate.edu/api/1/nwstext/',
  states: `${TIGERWEB}/State_County/MapServer/7`,
  counties: `${TIGERWEB}/State_County/MapServer/11`,
  places: `${TIGERWEB}/Places_CouSub_ConCity_SubMCD/MapServer/10`,
  /** One file per state: this address, the state's FIPS number without a leading zero, and ".csv". */
  population: 'https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/cities/totals/sub-est2024_',
};

export const ALLOWED_HOSTS = new Set(Object.values(URLS).map((url) => new URL(url).host));

const MB = 1024 * 1024;

export const DOWNLOAD_LIMITS = {
  timeoutMs: 120_000,
  attempts: 8,
  backoffMs: 1_000,
  maxBackoffMs: 30_000,
  maxBytes: 40 * MB,
  maxUnzippedBytes: 250 * MB,
};

/** Tolerances used when records from different sources are compared. */
export const MATCH = {
  /** NCEI county segments join when one ends where the next begins. */
  segmentJoinDeg: 0.002,
  segmentJoinMinutes: 1,
  /** So do rows of two different counties, which offices often place apart by a few hundredths of a mile. */
  countyJoinMiles: 0.5,
  /** A survey line matches a tornado when the time and both ends agree. */
  surveyMinutes: 15,
  surveyMiles: 1,
  /** Both ends this close, up to three days apart: the same tornado, with a wrong survey date. */
  sameTrackMiles: 0.2,
  sameTrackMinutes: 3 * 24 * 60,
  /** Two survey lines that start this close together overlap: one is a part of the other, not its continuation. */
  sameStartMiles: 0.01,
  /** A listed tornado this close to a survey that was reviewed as missing from the lists needs a new review. */
  reviewedSurveyMiles: 3,
  reviewedSurveyMinutes: 24 * 60,
  /** County rows of older records, whose positions are rounded to 0.01 degree. */
  countyLineDeg: 0.021,
  countyLineMinutes: 180,
  /** The next county row must begin within the time a slow tornado needs for this one, plus slack. */
  countyLineMinutesPerMile: 3,
  countyLineSlackMinutes: 10,
  /** Extra length a line through county rows may have over the recorded length and still be believed. */
  countyLineExtraMiles: 2,
  countyLineExtraShare: 0.25,
  /** Storm report against survey track. */
  reportMinutes: 30,
  reportMiles: 5,
  /** SPC whole-track start against the start of its own state segments. */
  spcStartMiles: 1.5,
  /** A survey line this far inside a county adds it to the counties the source lists. */
  surveyCountyMiles: 0.5,
  /** From here up to that, only if the NCEI account names the county; less is boundary error. */
  namedCountyMiles: 0.1,
  /** An official county farther than this from the path means code and position contradict. */
  locationConflictMiles: 10,
};

/**
 * A refresh stops when a source falls below these, because it is then broken or cut short.
 * The counts are Arkansas's; scripts/lib/states.mjs has those of the other states.
 */
export const SANITY = {
  spcRows: 70_000,
  nceiRows: 10_000,
  counties: 75,
  places: 490,
  placesWithPopulation: 0.95,
  tornadoes: 1_600,
  surveyLines: 700,
  stormReports: 1_000,
  /**
   * Most tornadoes each part may lose against the existing file, counted year by year. The moved
   * parts apply only to a year that SPC takes over from the preliminary sources: SPC's final list
   * may differ from the preliminary one by a few tornadoes, and so may the surveys that fit them.
   * Detailed paths follow a survey or county-line points; without those they become straight lines.
   * Lost surveys have limits of their own, so this one is for paths that lose county-line points.
   */
  maxLost: { spc: 5, currentYear: 0, surveyed: 0, detailedPaths: 0, movedYear: 5, movedYearSurveyed: 5 },
};
