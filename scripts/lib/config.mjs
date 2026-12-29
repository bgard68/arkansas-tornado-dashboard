// Fixed settings: where data comes from, and the limits a refresh must respect.
import { INTERSTATE, STATE_HIGHWAY, US_HIGHWAY } from './road-classes.mjs';

/** The night shown as "last night" unless --night is given. */
export const DEFAULT_NIGHT = '2026-12-22';

/** The dashboard covers this many calendar years, ending with the night's year. */
export const YEARS_COVERED = 50;

/** Last year in SPC's published files; the current year follows it. See "Yearly rollover" in docs/DATA.md. */
export const SPC_LAST_YEAR = 2025;

/** About 11 metres. Paths and boundaries are rounded before any test, so the file reproduces it. */
export const COORDINATE_DECIMALS = 4;

/** The year of the Census road files. A year's files do not change once they are published. */
const TIGER_YEAR = 2025;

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
  /** One archive per state: this address, the state's two-digit FIPS number and "_prisecroads.zip". */
  roads: `https://www2.census.gov/geo/tiger/TIGER${TIGER_YEAR}/PRISECROADS/tl_${TIGER_YEAR}_`,
  /** One archive per county: this address, the county's five-digit FIPS number and "_roads.zip". */
  localRoads: `https://www2.census.gov/geo/tiger/TIGER${TIGER_YEAR}/ROADS/tl_${TIGER_YEAR}_`,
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

/** The roads drawn under the tornado paths: scripts/build-roads.mjs and scripts/lib/roads.mjs. */
export const ROADS = {
  vintage: `TIGER/Line ${TIGER_YEAR}`,
  /** The largest archive, Tennessee's, unpacks to 24.1 million bytes (23 MB here), in seven files. */
  maxZipEntries: 16,
  maxUnzippedBytes: 100 * MB,
  /**
   * No point of a road is left out unless it lies this close to the line that remains. Roads
   * show up to zoom 13, where one pixel is 14.5 metres in the north of Missouri, 15.7 at 35
   * degrees north and 17.2 in the south of Texas: so this is about one pixel there, and a
   * quarter of one at zoom 11. With the rounding of positions to about 11 metres, a road in
   * the published files lies at most 22 metres from where the source has it.
   */
  toleranceMetres: 15,
  /** Whoever looks at a state's roads downloads its whole file, so it stays under a megabyte. */
  maxFileBytes: 1_000_000,
  /**
   * The most steps that joining and thinning one state's roads may take: see
   * scripts/lib/work-limit.mjs. The 2025 files need 2.2 to 6.3 million (Tennessee the most),
   * so this is more than nine times the largest. A line drawn to be slow to thin, or
   * thousands of roads run into one point, would otherwise take minutes or hours.
   */
  maxWorkSteps: 60_000_000,
  /**
   * A build stops when a state has fewer lines, points or route numbers than these, because
   * the source is then broken or cut short. Each is about nine tenths of what the 2025 files give.
   */
  minimums: {
    AR: { lines: 3_200, points: 54_000, labels: 1_900 },
    LA: { lines: 5_500, points: 52_000, labels: 2_160 },
    MS: { lines: 2_200, points: 34_000, labels: 1_330 },
    MO: { lines: 2_750, points: 45_000, labels: 1_550 },
    OK: { lines: 2_350, points: 25_000, labels: 1_600 },
    TN: { lines: 3_800, points: 59_000, labels: 1_600 },
    TX: { lines: 7_900, points: 73_000, labels: 3_650 },
  },
  /** The route numbers on interstates, U.S. highways and state highways: scripts/lib/route-labels.mjs. */
  labels: {
    /**
     * For each class that carries numbers: a route has about one number for every stretch of
     * `everyMetres`, and no two numbers of one route are closer than `apartMetres`. At zoom
     * 13, the closest that shows roads, a map 1,300 pixels wide is about 20 kilometres
     * across, so it shows a number or two of an interstate or U.S. highway that crosses it.
     * State highways are many, so theirs are wider apart, which keeps the files small.
     * `apartMetres` is more than half of `everyMetres`, so that a place on one side of a
     * divided highway always has a number of the other side this close, and gets none of
     * its own.
     */
    spacing: new Map([
      [INTERSTATE, { everyMetres: 10_000, apartMetres: 6_000 }],
      [US_HIGHWAY, { everyMetres: 10_000, apartMetres: 6_000 }],
      [STATE_HIGHWAY, { everyMetres: 15_000, apartMetres: 9_000 }],
    ]),
    /**
     * The interstates and U.S. highways that carry their number in each state: see
     * listedRoutes in scripts/lib/route-number.mjs. The Census names include designations
     * that are stale or wrong, so a number is only written when it is listed here. A number
     * that is not listed is reported by the build and gets no label. State highways need no
     * list.
     *
     * Each list is the numbers that the 2025 Census file of the state names plainly, less
     * those that were not found when they were compared once, on December 28, 2026, with
     * Wikipedia's "List of Interstate Highways in <state>" and "List of U.S. Highways in
     * <state>": one source for each state, and every number not found was asked about twice.
     * Left off for that reason: U.S. 217 in Arkansas; U.S. 22 in Louisiana; U.S. 3, 25, 66,
     * 79 and 175 in Missouri; U.S. 17, 58, 66 and 94 in Oklahoma; Interstate 181 and U.S. 29
     * in Tennessee; Interstate 49 and U.S. 66, 100, 114 and 130 in Texas.
     */
    listed: {
      AR: {
        interstates: [30, 40, 49, 55, 430, 440, 530, 540, 555, 630],
        usHighways: [49, 59, 61, 62, 63, 64, 65, 67, 70, 71, 79, 82, 165, 167, 270, 271, 278, 371, 412, 425],
      },
      LA: {
        interstates: [10, 12, 20, 49, 55, 59, 110, 210, 220, 310, 510, 610],
        usHighways: [11, 51, 61, 63, 65, 71, 79, 80, 84, 90, 165, 167, 171, 190, 371, 425],
      },
      MS: {
        interstates: [10, 20, 22, 55, 59, 69, 110, 220, 269],
        usHighways: [11, 45, 49, 51, 61, 72, 78, 80, 82, 84, 90, 98, 278],
      },
      MO: {
        interstates: [29, 35, 44, 49, 55, 57, 64, 70, 72, 155, 170, 229, 255, 270, 435, 470, 635, 670],
        usHighways: [24, 36, 40, 50, 54, 56, 59, 60, 61, 62, 63, 65, 67, 69, 71, 136, 159, 160, 166, 169, 275, 412],
      },
      OK: {
        interstates: [35, 40, 44, 235, 240, 244, 335],
        usHighways: [54, 56, 59, 60, 62, 64, 69, 70, 75, 77, 81, 83, 169, 177, 183, 259, 266, 270, 271, 277, 281, 283, 287, 377, 385, 412],
      },
      TN: {
        interstates: [24, 26, 40, 55, 65, 75, 81, 140, 155, 240, 269, 275, 440, 640, 840],
        usHighways: [11, 19, 23, 25, 27, 31, 41, 43, 45, 51, 58, 61, 64, 70, 72, 74, 76, 78, 79, 127, 129, 231, 321, 411, 412, 421, 431, 441, 641],
      },
      TX: {
        interstates: [2, 10, 14, 20, 27, 30, 35, 37, 40, 44, 45, 69, 110, 169, 410, 610, 635, 820],
        usHighways: [54, 57, 59, 60, 62, 67, 69, 70, 71, 75, 77, 79, 80, 81, 82, 83, 84, 85, 87, 90, 96, 175, 180, 181, 183, 190, 259, 271, 277, 281, 283, 285, 287, 290, 377, 380, 385],
      },
    },
    /**
     * A route whose lines in a state are shorter than this together gets no number, and so
     * does a connected piece of a route that is shorter than this: so short a piece under a
     * route's name is more often a slip in the source than a road.
     */
    shortestMetres: 1_000,
    /** The classes whose passed-over short pieces the build lists one by one; the rest are only counted. */
    stubsListed: [INTERSTATE, US_HIGHWAY],
    /**
     * A number is moved from its route in the source onto the drawn line of its class, when
     * one runs this close. Thinning leaves a line within `toleranceMetres` of the source, so
     * the route's own line always does; the rest allows for the rounding of positions.
     */
    snapMetres: 25,
    /** A file is not written when a number in it lies farther than this from every road of its class. */
    onRoadMetres: 50,
    /**
     * The most steps that placing, ordering and checking one state's route numbers may take:
     * see scripts/lib/work-limit.mjs. The 2025 files need 1.2 to 2.8 million (Texas the most),
     * so this is more than ten times the largest. A state whose lists are empty needs less.
     */
    maxWorkSteps: 30_000_000,
  },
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

/** Every road of a county, for close zooms: scripts/build-local-roads.mjs and scripts/lib/local-roads.mjs. */
export const LOCAL_ROADS = {
  vintage: `TIGER/Line ${TIGER_YEAR}`,
  /**
   * Shown up to zoom 16, where one pixel is about two metres in Arkansas. With the rounding of
   * positions to about one metre, a road lies at most five metres from where the source has it.
   */
  toleranceMetres: 4,
  /** Benton County's, the largest, is about 0.7 million bytes. */
  maxFileBytes: 1_000_000,
  /** A build stops when the counties together have fewer lines than this, about nine tenths of the 2025 files. */
  fewestLines: 225_000,
  /** And when one of them has fewer. The 2025 files have 1,036 in the smallest county. */
  fewestInCounty: 500,
  /**
   * The most steps that thinning one county's roads may take, so that a line drawn to be slow is
   * refused. The 2025 files take at most 1.2 million, for Washington County.
   */
  maxWorkSteps: 12_000_000,
};
