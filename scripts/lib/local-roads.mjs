// The files with every road of a county, for close zooms: which records of the Census archive
// are drawn, thinning and packing them, and the checks a file must pass before it is written.
// assets/js/local-roads.js reads the files. Pure: the archive's bytes in, text out.
import { LOCAL_ROADS, URLS } from './config.mjs';
import { simplifyLine } from './line-simplify.mjs';
import { openRoadArchive, PRIMARY, roadClass, SECONDARY } from './road-source.mjs';
import { packLine } from './roads.mjs';
import { readAssignment, toJson } from './serialize.mjs';
import { workLimit } from './work-limit.mjs';

const PREFIX = 'globalThis.TORNADO_LOCAL_ROADS = ';
const SUFFIX = ';\n';
const SCHEMA_VERSION = 1;

const LOCAL_ROAD = 5; // tests/data/local-roads.test.mjs holds it together with the page's
/** Census feature classes drawn as local roads: neighborhood and rural roads, ramps, service roads. */
const LOCAL = new Set(['S1400', 'S1630', 'S1640']);
/**
 * Left out, as no way to find one's place: tracks for four-wheel drive, walkways, stairs, alleys,
 * private roads, internal Census lines, parking lots, winter trails, bridle paths and bike paths.
 */
const LEFT_OUT = new Set(['S1500', 'S1710', 'S1720', 'S1730', 'S1740', 'S1750', 'S1780', 'S1810', 'S1820', 'S1830']);

/** Five decimals of a degree, about a meter. simplifyLine() counts in four, so it gets tenths. */
const UNITS_PER_DEGREE = 1e5;
const TENTHS = 10;
/** How far a road may reach out of its county's box, in degrees: a road along a border is in both files. */
const BORDER = 0.02;

/** Where one county's archive is, the name its files share, and how the file cites it. */
export function localRoadArchive(fips) {
  if (!/^05\d{3}$/.test(fips)) throw new Error(`Not a county of Arkansas: ${JSON.stringify(fips)}`);
  return {
    baseName: `${URLS.localRoads.split('/').at(-1)}${fips}_roads`,
    url: `${URLS.localRoads}${fips}_roads.zip`,
    name: 'U.S. Census Bureau TIGER/Line Shapefiles, all roads',
    vintage: LOCAL_ROADS.vintage,
  };
}

function classOf({ RTTYP, MTFCC }, where) {
  if (MTFCC === PRIMARY || MTFCC === SECONDARY) return roadClass({ RTTYP, MTFCC });
  if (LOCAL.has(MTFCC)) return LOCAL_ROAD;
  if (LEFT_OUT.has(MTFCC)) return null;
  throw new Error(`${where} has an unknown kind of road: ${JSON.stringify(MTFCC)}`);
}

/**
 * The drawn roads of one archive, each { classId, name, points } with points as [lat, lon] in
 * whole hundred-thousandths of a degree, and how many records were left out by kind.
 */
export function readLocalSource(archive, baseName) {
  const { rows, records } = openRoadArchive(archive, baseName);
  const leftOut = new Map();
  const roads = [];
  for (const [index, parts] of records.entries()) {
    const row = rows[index];
    const classId = classOf(row, `${baseName}.dbf row ${index + 1}`);
    if (classId === null) {
      leftOut.set(row.MTFCC, (leftOut.get(row.MTFCC) ?? 0) + 1);
      continue;
    }
    for (const part of parts) {
      roads.push({ classId, name: row.FULLNAME, points: part.map(([lon, lat]) => [Math.round(lat * UNITS_PER_DEGREE), Math.round(lon * UNITS_PER_DEGREE)]) });
    }
  }
  return { roads, leftOut };
}

function thin(points, work) {
  const whole = new Map(points.map((point) => [point.map((value) => value / TENTHS), point]));
  const { points: kept, movedMetres } = simplifyLine([...whole.keys()], LOCAL_ROADS.toleranceMetres, [], work);
  return { points: kept.map((point) => whole.get(point)), movedMetres };
}

const isOnePoint = (points) => points.every(([lat, lon]) => lat === points[0][0] && lon === points[0][1]);
const inOrder = (a, b) => (a < b ? -1 : Number(a > b));

/** The names and packed lines of a file, in a fixed order whatever the order of the source. */
export function packLocalRoads(roads, work = workLimit(LOCAL_ROADS.maxWorkSteps, 'These roads')) {
  const packed = new Map();
  let [movedMetres, points] = [0, 0];
  for (const { classId, name, points: source } of roads) {
    const thinned = thin(source, work);
    if (isOnePoint(thinned.points)) continue;
    const text = packLine(thinned.points);
    const key = `${classId}|${name}|${text}`;
    if (packed.has(key)) continue;
    packed.set(key, { classId, name, text });
    points += thinned.points.length;
    movedMetres = Math.max(movedMetres, thinned.movedMetres);
  }
  const sorted = [...packed.values()].sort((a, b) => a.classId - b.classId || inOrder(a.name, b.name) || inOrder(a.text, b.text));
  const names = [...new Set(sorted.map(({ name }) => name))].filter((name) => name !== '').sort(inOrder);
  const placeOf = new Map([['', 0], ...names.map((name, index) => [name, index + 1])]);
  return { names, lines: sorted.map(({ classId, name, text }) => [classId, placeOf.get(name), text]), counts: { points, movedMetres } };
}

/** One assignment of plain JSON, one road per line, so that a change shows as a short diff. */
export const serializeLocalRoads = ({ county, source, names, lines }) => (
  `${PREFIX}{\n"schemaVersion":${SCHEMA_VERSION},\n"county":${toJson(county)},\n"source":${toJson(source)},\n"names":${toJson(names)},\n`
  + `"lines":[\n${lines.map(toJson).join(',\n')}\n]\n}${SUFFIX}`);

/** Reads a published file back into an object. */
export const deserializeLocalRoads = (text) => readAssignment(text, PREFIX, 'local roads');

/**
 * Why a file must not be published; an empty list when it is sound. `readLocalRoads` is the
 * page's own reader. `box` is the county as [south, west, north, east] in degrees.
 */
export function findLocalProblems({ text, county, box, counts, lineCount, readLocalRoads }) {
  const read = readLocalRoads(deserializeLocalRoads(text), county);
  if (!read.ok) return [`The page would refuse the file: ${read.problem}`];
  const problems = [];
  const lines = [...read.byClass.values()].flat();
  const points = lines.flatMap((line) => line.points);
  if (lines.length !== lineCount || points.length !== counts.points) problems.push(`The file reads back as ${lines.length} lines and ${points.length} points, not ${lineCount} and ${counts.points}`);
  if (lineCount < LOCAL_ROADS.fewestInCounty) problems.push(`Only ${lineCount} lines; at least ${LOCAL_ROADS.fewestInCounty} are expected`);
  const [south, west, north, east] = box;
  const astray = points.filter(([lat, lon]) => lat < south - BORDER || lat > north + BORDER || lon < west - BORDER || lon > east + BORDER);
  if (astray.length > 0) problems.push(`${astray.length} points lie outside the county, the first at ${astray[0].join(', ')}`);
  const bytes = Buffer.byteLength(text);
  if (bytes > LOCAL_ROADS.maxFileBytes) problems.push(`The file would be ${bytes} bytes; the limit is ${LOCAL_ROADS.maxFileBytes}`);
  return problems;
}
