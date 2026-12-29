// Reads one state's roads from the Census archive: a ZIP holding a shapefile of the primary
// and secondary roads. Pure: the archive's bytes in, roads with a class each out.
import { COORDINATE_DECIMALS, ROADS, URLS } from './config.mjs';
import { INTERSTATE, OTHER_MAIN_ROAD, STATE_HIGHWAY, US_HIGHWAY } from './road-classes.mjs';
import { readDbfRows, readShpLines } from './shapefile.mjs';
import { openZip } from './zip.mjs';

const UNITS_PER_DEGREE = 10 ** COORDINATE_DECIMALS;

/** The Census route types: county, interstate, common name, other, state, U.S., or none given. */
const ROUTE_TYPES = new Set(['C', 'I', 'M', 'O', 'S', 'U', '']);
/** The Census feature classes in this file: S1100 is a primary road, S1200 a secondary one. */
const PRIMARY = 'S1100';
const SECONDARY = 'S1200';

/**
 * The page's class for a road. An "interstate" that is only a secondary road is a business
 * loop or spur through a town, on ordinary streets, so it is not drawn as an interstate.
 * County roads, roads known by a name alone and other routes are all "other main roads".
 */
export function roadClass({ RTTYP, MTFCC }) {
  if (RTTYP === 'I') return MTFCC === PRIMARY ? INTERSTATE : OTHER_MAIN_ROAD;
  if (RTTYP === 'U') return US_HIGHWAY;
  return RTTYP === 'S' ? STATE_HIGHWAY : OTHER_MAIN_ROAD;
}

/** Where one state's archive is, the name its files share, and how the roads file cites it. */
export function roadArchive(state) {
  const baseName = `${URLS.roads.split('/').at(-1)}${state.fips}_prisecroads`;
  return {
    baseName,
    url: `${URLS.roads}${state.fips}_prisecroads.zip`,
    name: 'U.S. Census Bureau TIGER/Line Shapefiles, primary and secondary roads',
    vintage: ROADS.vintage,
  };
}

const toUnits = ([lon, lat]) => [Math.round(lat * UNITS_PER_DEGREE), Math.round(lon * UNITS_PER_DEGREE)];

/**
 * The roads in one archive, each with its class and its points as [lat, lon] in whole
 * ten-thousandths of a degree, and how many source records there are of each kind.
 * `baseName` is the name the files share, such as "tl_2025_05_prisecroads".
 * @param {Buffer} archive
 * @param {string} baseName
 * @returns {{roads: {classId: number, points: number[][]}[], kinds: Map<string, number>}}
 */
export function readRoadSource(archive, baseName) {
  const zip = openZip(archive, { label: `${baseName}.zip`, maxEntries: ROADS.maxZipEntries, maxBytes: ROADS.maxUnzippedBytes });
  const projection = zip.read(`${baseName}.prj`).toString('latin1');
  // Degrees on the North American datum of 1983, which is within about a metre of GPS positions.
  if (!projection.startsWith('GEOGCS["GCS_North_American_1983"')) throw new Error(`${baseName}.prj is not in degrees of latitude and longitude`);
  const rows = readDbfRows(zip.read(`${baseName}.dbf`), `${baseName}.dbf`, ['RTTYP', 'MTFCC']);
  const records = readShpLines(zip.read(`${baseName}.shp`), `${baseName}.shp`);
  if (rows.length !== records.length) throw new Error(`${baseName}.dbf has ${rows.length} rows for the ${records.length} lines of ${baseName}.shp`);

  const kinds = new Map();
  const roads = records.flatMap((parts, index) => {
    const row = rows[index];
    if (!ROUTE_TYPES.has(row.RTTYP) || (row.MTFCC !== PRIMARY && row.MTFCC !== SECONDARY)) {
      throw new Error(`${baseName}.dbf has an unknown kind of road in row ${index + 1}: ${JSON.stringify(row)}`);
    }
    const kind = `${row.RTTYP || '-'} ${row.MTFCC}`;
    kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    return parts.map((part) => ({ classId: roadClass(row), points: part.map(toUnits) }));
  });
  return { roads, kinds: new Map([...kinds].sort(([a], [b]) => (a < b ? -1 : 1))) };
}
